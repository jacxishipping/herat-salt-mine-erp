"""Read the Abdul Hameed Faizi workbooks and emit ledger JSON.

Monthly roll-up sheets are skipped. Those files only total the detail books
in the same folder, and loading both would count every afghani twice.
"""

import hashlib
import json
import os
import re
import sys
import uuid
from datetime import datetime, timedelta, timezone
from openpyxl import load_workbook

NS = uuid.UUID("8c6b1e2a-4f3d-4a1b-9c20-7d5e6f708192")
KABUL = timezone(timedelta(hours=4, minutes=30))
DIGIT_MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
ROLLUP_NAMES = {
    "مصارف برج سوم.xlsx",
    "مصارف برج پنجم.xlsx",
    "مجموع مصارف برج ۶.xlsx",
    "مصارف برچ شیشم.xlsx",
    "لست مصارف برچ دوم.xlsx",
    "15 روز مصارف.xlsx",
    "لست مصارف عمومی شرکت فیضی.xlsx",
}


def clean(value):
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value).replace("\n", " ")).strip()


def digits(value):
    return clean(value).translate(DIGIT_MAP)


def number(value):
    text = digits(value).replace(",", "").replace("٬", "").replace(" ", "")
    if not text or text in {"#VALUE!", "#REF!", "-"}:
        return None
    match = re.fullmatch(r"-?\d+(?:\.\d+)?", text)
    if not match:
        return None
    return float(match.group(0))


def jalali_to_gregorian(jy, jm, jd):
    jy += 1595
    days = -355668 + (365 * jy) + (jy // 33) * 8 + ((jy % 33) + 3) // 4 + jd
    if jm < 7:
        days += (jm - 1) * 31
    else:
        days += (jm - 7) * 30 + 186
    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    leap = gy % 4 == 0 and (gy % 100 != 0 or gy % 400 == 0)
    months = [0, 31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    gm = 1
    while gm <= 12 and gd > months[gm]:
        gd -= months[gm]
        gm += 1
    return gy, gm, gd


def parse_date(value):
    text = digits(value)
    match = re.search(r"(14\d{2})[/-](\d{1,2})(?:[/-](\d{1,2}))?", text)
    if not match:
        return None
    jy, jm, jd = (int(match.group(1)), int(match.group(2)), int(match.group(3) or 1))
    if not (1 <= jm <= 12 and 1 <= jd <= 31):
        return None
    gy, gm, gd = jalali_to_gregorian(jy, jm, jd)
    hour, minute, second = 12, 0, 0
    clock = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", text)
    if clock and "14" not in clock.group(0):
        hour = min(int(clock.group(1)), 23)
        minute = min(int(clock.group(2)), 59)
        second = min(int(clock.group(3) or 0), 59)
    local = datetime(gy, gm, gd, hour, minute, second, tzinfo=KABUL)
    return local.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def parse_clock(value, iso_date):
    text = digits(value)
    clock = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", text)
    if not clock or not iso_date:
        return iso_date
    hour = min(int(clock.group(1)), 23)
    minute = min(int(clock.group(2)), 59)
    second = min(int(clock.group(3) or 0), 59)
    base = datetime.strptime(iso_date, "%Y-%m-%dT%H:%M:%S.000Z").replace(tzinfo=timezone.utc)
    # The date was stored at 12:00 Kabul when the time cell was separate.
    kabul_noon = base.astimezone(KABUL).replace(hour=hour, minute=minute, second=second)
    return kabul_noon.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def sid(key):
    return str(uuid.uuid5(NS, key))


def find_col(header, needles, used=None):
    used = used or set()
    for index, cell in enumerate(header):
        if index in used:
            continue
        text = clean(cell)
        if any(needle in text for needle in needles):
            return index
    return None


def sheet_matrix(ws):
    return [list(row) for row in ws.iter_rows(values_only=True)]


def header_index(rows):
    for index, row in enumerate(rows[:25]):
        joined = " ".join(clean(cell) for cell in row)
        if "شماره" in joined or "نمبر" in joined:
            return index
    return None


def salt_grade(product):
    text = clean(product)
    if any(word in text for word in ("حیوان", "مواشی", "بلاک")):
        return "LIVESTOCK_SALT_BLOCK"
    if "کیلو" in text and ("1" in digits(text) or "۱" in text):
        return "REFINED_IODIZED_1KG"
    if any(word in text for word in ("آیودین", "آیود", "یودین", "خوراکی")):
        return "REFINED_IODIZED_25KG"
    return "INDUSTRIAL_RAW_ROCK"


def canonical_name(value):
    return clean(value).replace("حایج", "حاجی")


def canonical_serial(value):
    text = re.sub(r"\s+", "", digits(value)).upper()
    match = re.fullmatch(r"(3AG2W|23AG2W|32A2W)-(\d+)", text)
    if match:
        return f"32AG2W-{match.group(2)}"
    return text


def real_tazkira(value):
    text = re.sub(r"\D", "", digits(value))
    return text[:40] if len(text) >= 10 else ""


def destination(address):
    text = clean(address)
    if any(word in text for word in ("اسلام قلعه", "ایران", "مشهد")):
        return "ISLAM_QALA_EXPORT"
    if "تورغند" in text or "ترکمن" in text:
        return "TORGHUNDI_EXPORT"
    if "هرات" in text or "غوریان" in text or "غوريان" in text:
        return "HERAT_LOCAL"
    return "DOMESTIC_PROVINCE"


def customer_type(address):
    return "EXPORT_BUYER" if destination(address) in {"ISLAM_QALA_EXPORT", "TORGHUNDI_EXPORT"} else "WHOLESALER"


def phone_of(value):
    match = re.search(r"\d{7,12}", digits(value))
    return match.group(0) if match else ""


def kind_of(path, sheet_name):
    text = f"{path} {sheet_name}"
    name = os.path.basename(path)
    if name.startswith("رسید"):
        return "SKIP", "5000"
    if "راپور معاش" in text:
        return "PAYROLL", "2200"
    if "معاش کارگران" in name or "معاش کارگران" in sheet_name:
        return "WORKERS", "2200"
    if "کارمندان" in name:
        return "ADVANCES", "2200"
    if "صرافی" in text or "حواله" in name or "حواله" in sheet_name:
        return "HAWALA", "1020"
    if any(word in text for word in ("دیزل", "تیل", "پطرول", "پطذول")):
        return "DIESEL_GENERATOR", "5000"
    if "صحی" in text:
        return "MEDICAL", "5000"
    if "غذا" in text:
        return "CREW_FOOD_CAMP", "5000"
    if "کرایه" in text:
        return "ROAD_TRANSPORT", "5000"
    if "مبایل" in text or "موبایل" in text:
        return "MOBILE_AIRTIME", "5000"
    if "هدیه" in text:
        return "STAFF_WELFARE", "5000"
    if "تعرفه" in text or "بانک" in text:
        return "BANK_CHARGE", "1000"
    if "تجهیز" in text or "فاکتور" in text:
        return "EQUIPMENT_REPAIR", "5100"
    if "دفتر" in text:
        return "OFFICE_ADMIN", "5000"
    if "ازافه" in text or "اضافه" in text:
        return "OVERTIME", "5000"
    return "CONTRACTOR_PAYMENT", "5000"


def parse_sales(rows, header_at, source):
    header = rows[header_at]
    columns = {
        "seq": find_col(header, ["شماره"]),
        "address": find_col(header, ["نام و آدرس", "آدرس"]),
        "customer": find_col(header, ["نام مشتری"]),
        "phone": find_col(header, ["شماره تماس", "تماس"]),
        "driver": find_col(header, ["راننده"]),
        "truck": find_col(header, ["نوع  موتر", "نوع موتر"]),
        "plate": find_col(header, ["پلت", "نمبر موتر"]),
        "date": find_col(header, ["تاریخ"]),
        "time": find_col(header, ["زمان"]),
        "scale": find_col(header, ["ترازو"]),
        "serial": find_col(header, ["مسلسل"]),
        "product": find_col(header, ["نوع محصول", "محصول"]),
        "tare": find_col(header, ["وزن خالی"]),
        "gross": find_col(header, ["وزن مع بار", "وزن با بار"]),
        "receipt": find_col(header, ["مبلغ رسید", "رسید"]),
        "price": find_col(header, ["فی"]),
    }
    if columns["gross"] is None or columns["tare"] is None:
        return []
    tickets = []
    for row in rows[header_at + 1 :]:
        serial = clean(row[columns["serial"]]) if columns["serial"] is not None and columns["serial"] < len(row) else ""
        gross = number(row[columns["gross"]]) if columns["gross"] < len(row) else None
        tare = number(row[columns["tare"]]) if columns["tare"] < len(row) else None
        if gross is None or tare is None:
            continue
        if tare > gross:
            gross, tare = tare, gross
        if tare <= 0 or gross <= tare or gross - tare > 80000:
            continue
        if not re.search(r"\d", serial):
            seq = clean(row[columns["seq"]]) if columns["seq"] is not None else ""
            serial = ""
            if not seq.isdigit():
                continue
        def cell(key):
            index = columns[key]
            if index is None or index >= len(row):
                return ""
            return row[index]

        address = clean(cell("address"))
        customer = canonical_name(cell("customer") or address)
        if not customer:
            continue
        when = parse_date(cell("date")) or parse_date(source)
        when = parse_clock(cell("time"), when) if when else None
        if not when:
            continue
        price = number(cell("price")) or 0
        receipt = number(cell("receipt")) or 0
        plate = digits(cell("plate")) or serial or "NA"
        driver = clean(cell("driver")) or "Unknown"
        if phone_of(driver) and not phone_of(cell("phone")):
            if re.fullmatch(r"\d{7,12}", digits(driver)):
                driver = "Unknown"
        raw_serial = serial
        serial = canonical_serial(serial) if serial else serial
        ticket_number = serial if serial and len(serial) <= 32 else sid(f"{source}|{raw_serial}|{when}")[:32]
        detail = address
        truck = clean(cell("truck"))
        if truck:
            detail = f"{address} · {truck}" if address else truck
        tickets.append(
            {
                "ticketNumber": ticket_number[:32],
                "rawTicketNumber": (raw_serial or ticket_number)[:32],
                "clientSyncId": sid(f"ticket|{raw_serial or ticket_number}"),
                "customer": customer[:160],
                "address": address[:200],
                "detail": detail[:200],
                "phone": phone_of(cell("phone"))[:30],
                "driver": driver[:120],
                "plate": plate[:30],
                "product": clean(cell("product"))[:120],
                "saltGrade": salt_grade(cell("product")),
                "destinationType": destination(address or customer),
                "gross": round(gross, 2),
                "tare": round(tare, 2),
                "price": round(price, 2) if 0 < price < 100000 else 0,
                "receipt": round(receipt, 2) if receipt > 0 else 0,
                "weighOutAt": when,
                "scale": (clean(cell("scale")) or "32AG2")[:40],
            }
        )
    return tickets


def parse_people(rows, header_at, source, people_kind):
    header = rows[header_at]
    name_col = find_col(header, ["شهرت", "اسم"])
    role_col = find_col(header, ["وظیفه"])
    tazkira_col = find_col(header, ["تذکره"])
    base_col = find_col(header, ["اصلی معاش"])
    advance_col = find_col(header, ["پیش معاش", "پیش"])
    payable_col = find_col(header, ["قابل پرداخت"])
    amount_col = find_col(header, ["مبلغ"])
    date_col = find_col(header, ["تاریخ"])
    note_col = find_col(header, ["بابت", "تشریح", "ملاحظات"])
    group_col = find_col(header, ["گروه"])
    records = []
    for row in rows[header_at + 1 :]:
        seq = number(row[0]) if row else None
        if seq is None:
            continue
        name = canonical_name(row[name_col]) if name_col is not None and name_col < len(row) else ""
        if not name or name in {"اسم", "ولد"}:
            continue
        when = parse_date(row[date_col]) if date_col is not None and date_col < len(row) else None
        when = when or parse_date(" ".join(clean(cell) for cell in rows[:header_at])) or parse_date(source)
        note = clean(row[note_col]) if note_col is not None and note_col < len(row) else ""
        role = clean(row[role_col]) if role_col is not None and role_col < len(row) else ""
        group = clean(row[group_col]) if group_col is not None and group_col < len(row) else ""
        tazkira = real_tazkira(row[tazkira_col]) if tazkira_col is not None and tazkira_col < len(row) else ""
        if people_kind == "WORKERS":
            amount = number(row[amount_col]) if amount_col is not None and amount_col < len(row) else None
            if not amount or amount <= 0:
                continue
            day_match = re.search(r"(\d+)\s*روز", digits(note))
            days = int(day_match.group(1)) if day_match else 1
            records.append(
                {
                    "name": name[:140],
                    "role": (role or group or "Mine worker")[:80],
                    "tazkira": tazkira[:40],
                    "days": days,
                    "daily": round(amount / days, 2),
                    "advances": 0,
                    "net": 0,
                    "paid": True,
                    "paidAt": when,
                    "source": source,
                }
            )
        elif people_kind == "ADVANCES":
            amount = number(row[amount_col]) if amount_col is not None and amount_col < len(row) else None
            if not amount or amount <= 0:
                continue
            records.append({"name": name[:140], "amount": round(amount, 2), "role": (role or "Staff")[:80], "paidAt": when})
        else:
            base = number(row[base_col]) if base_col is not None and base_col < len(row) else None
            advance = number(row[advance_col]) if advance_col is not None and advance_col < len(row) else 0
            payable = number(row[payable_col]) if payable_col is not None and payable_col < len(row) else None
            if base is None and payable is None:
                continue
            base = base or 0
            advance = advance or 0
            net = payable if payable is not None and payable > 0 else 0
            records.append(
                {
                    "name": name[:140],
                    "role": (role or "Staff")[:80],
                    "tazkira": tazkira,
                    "days": 30 if base else 1,
                    "daily": round(base / 30, 2) if base else round(max(net, 0), 2),
                    "advances": round(max(advance, 0), 2),
                    "net": round(net, 2),
                    "paid": net <= 0,
                    "paidAt": when,
                    "source": source,
                }
            )
    return records


def parse_money_rows(rows, header_at, source, category, account):
    header = rows[header_at]
    joined = " ".join(clean(cell) for cell in header)
    if "مجموعه مصارف" in joined or "مجموع مصارف" in joined:
        return []
    amount_col = find_col(header, ["مبلغ"])
    date_col = find_col(header, ["تاریخ"])
    by_col = find_col(header, ["توسط", "تحویل گیرنده", "تحویل"])
    saraf_col = find_col(header, ["صرافی"])
    code_col = find_col(header, ["نمبر حواله", "حواله"])
    desc_cols = []
    for needle in ("بابت", "بردگی", "نوع جنس", "نوعیت", "تشریح", "آدرس", "شهرت"):
        found = find_col(header, [needle])
        if found is not None:
            desc_cols.append(found)
    if amount_col is None:
        return []
    items = []
    for offset, row in enumerate(rows[header_at + 1 :], start=1):
        if amount_col >= len(row):
            continue
        amount = number(row[amount_col])
        if amount is None or amount <= 0 or amount > 100000000:
            continue
        description = " — ".join(clean(row[index]) for index in desc_cols if index < len(row) and clean(row[index]))
        description = description[:240]
        payee = clean(row[by_col]) if by_col is not None and by_col < len(row) else ""
        saraf = clean(row[saraf_col])[:120] if saraf_col is not None and saraf_col < len(row) else ""
        if saraf.startswith("رسید"):
            saraf = ""
        if category == "HAWALA" and not description:
            description = payee or saraf or "Hawala"
        if not description or description in {"0", "اسم"}:
            continue
        when = parse_date(row[date_col]) if date_col is not None and date_col < len(row) else None
        when = when or parse_date(" ".join(clean(cell) for cell in rows[: header_at + 1]))
        raw_code = clean(row[code_col]) if code_col is not None and code_col < len(row) else ""
        code = "" if not raw_code or re.search(r"[A-Za-z\u0600-\u06FF]", raw_code) else raw_code[:60]
        if category == "HAWALA":
            items.append(
                {
                    "clientSyncId": sid(f"hawala|{source}|{offset}|{amount}|{description}"),
                    "counterparty": (payee or description)[:160],
                    "saraf": saraf,
                    "code": code,
                    "amount": round(amount, 2),
                    "recordedAt": when,
                    "source": os.path.basename(source),
                }
            )
        else:
            items.append(
                {
                    "code": "WX" + hashlib.sha1(f"exp|{source}|{offset}|{amount}|{description}".encode("utf-8")).hexdigest()[:10].upper(),
                    "category": category[:40],
                    "description": description,
                    "payee": (payee or "شرکت عبدالحمید فیضی")[:140],
                    "amount": round(amount, 2),
                    "account": account,
                    "recordedAt": when,
                    "source": os.path.basename(source),
                }
            )
    return items


def parse_workbook(path, records):
    source = path
    try:
        workbook = load_workbook(path, data_only=True, read_only=True)
    except Exception as exc:
        records["errors"].append(f"{os.path.basename(path)}: {exc}")
        return
    sales = "Salt Sales Department" in path
    for sheet in workbook.worksheets:
        rows = sheet_matrix(sheet)
        header_at = header_index(rows)
        if header_at is None:
            continue
        if sales:
            records["tickets"].extend(parse_sales(rows, header_at, source))
            continue
        category, account = kind_of(path, sheet.title)
        if category == "SKIP":
            continue
        if category in {"PAYROLL", "WORKERS", "ADVANCES"}:
            records[category.lower() if category != "PAYROLL" else "payroll"].extend(
                parse_people(rows, header_at, source, category)
            )
            continue
        bucket = "hawala" if category == "HAWALA" else "expenses"
        records[bucket].extend(parse_money_rows(rows, header_at, source, category, account))
    workbook.close()


def dedupe_tickets(tickets):
    seen = set()
    kept = []
    for ticket in tickets:
        if ticket["ticketNumber"] in seen:
            continue
        seen.add(ticket["ticketNumber"])
        kept.append(ticket)
    return kept


def latest_people(rows):
    by_name = {}
    for row in rows:
        key = re.sub(r"\s+", " ", row["name"]).strip()
        current = by_name.get(key)
        if current is None or (row.get("paidAt") or "") >= (current.get("paidAt") or ""):
            by_name[key] = row
    people = []
    for name, row in by_name.items():
        code = "EMP-W-" + hashlib.sha1(name.encode("utf-8")).hexdigest()[:8].upper()
        people.append(
            {
                "employeeCode": code,
                "fullName": name,
                "tazkiraNo": row.get("tazkira") or "",
                "roleTitle": row.get("role") or "Staff",
                "daysWorked": int(row.get("days") or 1),
                "dailyWageAfn": row.get("daily") or 0,
                "advancesDeductionAfn": row.get("advances") or 0,
                "netPayableAfn": 0 if row.get("paid") else row.get("net") or 0,
                "salaryStatus": "PAID" if row.get("paid") else "UNPAID",
                "paidAt": row.get("paidAt"),
            }
        )
    return people


def apply_advances(people, advances):
    by_name = {person["fullName"]: person for person in people}
    for row in advances:
        person = by_name.get(row["name"])
        if person is None:
            code = "EMP-W-" + hashlib.sha1(row["name"].encode("utf-8")).hexdigest()[:8].upper()
            person = {
                "employeeCode": code,
                "fullName": row["name"],
                "tazkiraNo": code,
                "roleTitle": row.get("role") or "Staff",
                "daysWorked": 0,
                "dailyWageAfn": 0,
                "advancesDeductionAfn": 0,
                "netPayableAfn": 0,
                "salaryStatus": "UNPAID",
                "paidAt": row.get("paidAt"),
            }
            people.append(person)
            by_name[row["name"]] = person
        elif person["advancesDeductionAfn"] <= 0:
            person["advancesDeductionAfn"] = round(person["advancesDeductionAfn"] + row["amount"], 2)


def build_customers(tickets):
    grouped = {}
    for ticket in tickets:
        grouped.setdefault(ticket["customer"], []).append(ticket)
    customers = []
    payments = []
    for name, loads in grouped.items():
        billed = 0
        paid = 0
        phone = ""
        address = ""
        exported = False
        for ticket in loads:
            net_mt = (ticket["gross"] - ticket["tare"]) / 1000
            billed += net_mt * ticket["price"]
            paid += min(ticket["receipt"], net_mt * ticket["price"]) if ticket["price"] else 0
            phone = phone or ticket["phone"]
            address = address or ticket["address"]
            exported = exported or ticket["destinationType"] in {"ISLAM_QALA_EXPORT", "TORGHUNDI_EXPORT"}
            if ticket["receipt"] > 0:
                payments.append(
                    {
                        "clientSyncId": sid(f"receipt|{ticket.get('rawTicketNumber') or ticket['ticketNumber']}"),
                        "counterparty": name,
                        "amount": ticket["receipt"],
                        "recordedAt": ticket["weighOutAt"],
                        "reference": ticket["ticketNumber"],
                    }
                )
        outstanding = round(max(billed - paid, 0), 2)
        customers.append(
            {
                "code": "CUS-W-" + hashlib.sha1(name.encode("utf-8")).hexdigest()[:8].upper(),
                "companyName": name,
                "customerType": "EXPORT_BUYER" if exported else customer_type(address),
                "phone": phone,
                "address": address,
                "creditLimitAfn": 0,
                "outstandingAfn": outstanding,
            }
        )
    return customers, payments


def main():
    root = sys.argv[1]
    out_path = sys.argv[2]
    seen_hash = {}
    records = {
        "tickets": [],
        "payroll": [],
        "workers": [],
        "advances": [],
        "hawala": [],
        "expenses": [],
        "errors": [],
        "skippedDuplicates": [],
        "skippedRollups": [],
    }
    for dirpath, _, files in os.walk(root):
        for name in files:
            if not name.endswith(".xlsx") or name.startswith("~$"):
                continue
            path = os.path.join(dirpath, name)
            if name in ROLLUP_NAMES:
                records["skippedRollups"].append(name)
                continue
            digest = hashlib.sha256(open(path, "rb").read()).hexdigest()
            if digest in seen_hash:
                records["skippedDuplicates"].append(name)
                continue
            seen_hash[digest] = path
            parse_workbook(path, records)
    records["tickets"] = dedupe_tickets(records["tickets"])
    customers, payments = build_customers(records["tickets"])
    people = latest_people(records["payroll"] + records["workers"])
    apply_advances(people, records["advances"])
    payload = {
        "customers": customers,
        "tickets": records["tickets"],
        "payments": payments,
        "hawala": records["hawala"],
        "expenses": records["expenses"],
        "payroll": people,
        "skippedRollups": records["skippedRollups"],
        "skippedDuplicates": records["skippedDuplicates"],
        "errors": records["errors"],
    }
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False)
    print(
        json.dumps(
            {
                "customers": len(customers),
                "tickets": len(records["tickets"]),
                "payments": len(payments),
                "hawala": len(records["hawala"]),
                "expenses": len(records["expenses"]),
                "payroll": len(people),
                "rollups": len(records["skippedRollups"]),
                "duplicates": len(records["skippedDuplicates"]),
                "errors": records["errors"][:5],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
