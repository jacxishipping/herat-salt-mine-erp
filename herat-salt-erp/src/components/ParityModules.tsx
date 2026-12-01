"use client";


import React, { useState } from "react";
import { DataTable } from "@/components/DataTable";
import {
  ConsumableItem,
  CustomerAccount,
  EmployeePayrollRecord,
  ExportShipment,
  GlAccount,
  GovernmentObligation,
  InvoiceRecord,
  JournalRecord,
  MineExpense,
  MineZone,
  WeighbridgeTicket,
  QcLabTest,
  SupplierBill,
  TonnageContract,
} from "@/types/erp";

export const PARITY_TABS = [
  "sales",
  "customers",
  "qc",
  "stores",
  "exports",
  "accounting",
  "expenses",
  "suppliers",
  "obligations",
] as const;

export type ParityTab =
  | "sales"
  | "customers"
  | "qc"
  | "stores"
  | "exports"
  | "accounting"
  | "expenses"
  | "suppliers"
  | "obligations";

export function isParityTab(tab: string): tab is ParityTab {
  return (PARITY_TABS as readonly string[]).includes(tab);
}

const GRADES = [
  "INDUSTRIAL_RAW_ROCK",
  "REFINED_IODIZED_25KG",
  "REFINED_IODIZED_50KG",
  "REFINED_IODIZED_1KG",
  "LIVESTOCK_SALT_BLOCK",
  "DEICING_CHEMICAL",
];

const EXPENSE_CATEGORIES = [
  "EQUIPMENT_REPAIR",
  "CONTRACTOR_PAYMENT",
  "OFFICE_ADMIN",
  "ROAD_TRANSPORT",
  "DIESEL_GENERATOR",
  "CREW_FOOD_CAMP",
  "MOBILE_AIRTIME",
  "MEDICAL",
  "OVERTIME",
  "BANK_CHARGE",
  "STAFF_WELFARE",
  "ROAD_TOLL_CUSTOMS",
  "OFFICE_UTILITIES",
  "OTHER_OPEX",
];

interface ParityProps {
  tab: ParityTab;
  canFinance: boolean;
  canProcess: boolean;
  canInventory: boolean;
  canExport: boolean;
  customers: CustomerAccount[];
  contracts: TonnageContract[];
  invoices: InvoiceRecord[];
  tickets: WeighbridgeTicket[];
  zones: MineZone[];
  glAccounts: GlAccount[];
  journals: JournalRecord[];
  supplierBills: SupplierBill[];
  qcLabTests: QcLabTest[];
  exportShipments: ExportShipment[];
  consumables: ConsumableItem[];
  governmentObligations: GovernmentObligation[];
  mineExpenses: MineExpense[];
  onRun: (action: string, body: Record<string, unknown>) => Promise<void>;
}

export function ParityPage(props: ParityProps) {
  if (props.tab === "sales") return <SalesPage {...props} />;
  if (props.tab === "customers") return <CustomersPage {...props} />;
  if (props.tab === "qc") return <QcPage {...props} />;
  if (props.tab === "stores") return <StoresPage {...props} />;
  if (props.tab === "exports") return <ExportsPage {...props} />;
  if (props.tab === "accounting") return <AccountingPage {...props} />;
  if (props.tab === "expenses") return <ExpensesPage {...props} />;
  if (props.tab === "suppliers") return <SuppliersPage {...props} />;
  return <ObligationsPage {...props} />;
}

export function LaborDesk({
  records,
  zones = [],
  canPayroll,
  canFinance,
  onRun,
}: {
  records: EmployeePayrollRecord[];
  zones: MineZone[];
  canPayroll: boolean;
  canFinance: boolean;
  onRun: (action: string, body: Record<string, unknown>) => Promise<void>;
}) {
  const [fullName, setFullName] = useState("");
  const [roleTitle, setRoleTitle] = useState("Pit Laborer");
  const [siteZone, setSiteZone] = useState(zones[0]?.code || "");
  const [dailyWageAfn, setDailyWageAfn] = useState("");
  const [daysWorked, setDaysWorked] = useState("");
  const [tonBonusAfn, setTonBonusAfn] = useState("");
  const [tazkiraNo, setTazkiraNo] = useState("");
  const [busy, setBusy] = useState(false);
  const unpaid = records.filter((row) => row.salaryStatus !== "PAID");
  return (
    <section className="surface p-4 space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
        Register a laborer
      </h3>
      {canPayroll ? (
        <form
          className="grid grid-cols-1 md:grid-cols-6 gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            try {
              await onRun("labor", { fullName, roleTitle, siteZone, dailyWageAfn: Number(dailyWageAfn), daysWorked: Number(daysWorked), tonBonusAfn: Number(tonBonusAfn), tazkiraNo });
              setFullName("");
              setTazkiraNo("");
            } catch {
              /* The shell shows the message. */
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Name" value={fullName} onChange={setFullName} />
          <Field label="Role" value={roleTitle} onChange={setRoleTitle} list="labor-roles" />
          <datalist id="labor-roles">
            {["Pit Laborer", "Driver", "Loader", "Plant Operator", "Cook", "Guard"].map((role) => <option key={role} value={role} />)}
          </datalist>
          <Select label="Zone" value={siteZone} options={zones.map((zone) => zone.code)} onChange={setSiteZone} />
          <Field label="Daily wage AFN" value={dailyWageAfn} onChange={setDailyWageAfn} type="number" />
          <Field label="Days" value={daysWorked} onChange={setDaysWorked} type="number" />
          <Field label="Ton bonus AFN" value={tonBonusAfn} onChange={setTonBonusAfn} type="number" />
          <Field label="Tazkira" value={tazkiraNo} onChange={setTazkiraNo} />
          <button className="btn btn-primary self-end" disabled={busy}>Add laborer</button>
        </form>
      ) : (
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Payroll access is required to register a worker.</p>
      )}
      {canFinance ? (
        <button className="btn" disabled={busy || unpaid.length === 0} onClick={async () => { setBusy(true); try { await onRun("pay-all", {}); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>
          Pay all unpaid salaries ({unpaid.length})
        </button>
      ) : null}
      <div className="overflow-auto">
        <DataTable tableId="labor-payments" name="Labor and salary payments" numericColumns={[1, 2]} actionColumns={[4]} className="w-full text-xs">
          <thead>
            <tr className="text-left" style={{ color: "var(--text-secondary)" }}>
              <th className="py-1 pr-3">Worker</th>
              <th className="py-1 pr-3">Days</th>
              <th className="py-1 pr-3">Net AFN</th>
              <th className="py-1 pr-3">Status</th>
              <th className="py-1"></th>
            </tr>
          </thead>
          <tbody>
            {records.map((row) => (
              <tr key={row.employeeCode} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="py-1.5 pr-3">{row.fullName}<div className="mono text-[10px]" style={{ color: "var(--text-muted)" }}>{row.employeeCode}</div></td>
                <td className="py-1.5 pr-3">{row.daysWorked}</td>
                <td data-value={row.netPayableAfn} className="py-1.5 pr-3">{money(row.netPayableAfn)}</td>
                <td className="py-1.5 pr-3">{row.salaryStatus || "UNPAID"}</td>
                <td className="py-1.5 text-right space-x-1">
                  {canFinance && row.salaryStatus !== "PAID" ? (
                    <>
                      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("advance", { employeeCode: row.employeeCode }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>Advance 2,000</button>
                      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("pay-salary", { employeeCode: row.employeeCode }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>Pay</button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </section>
  );
}

function SalesPage({ canFinance, customers, contracts, invoices, tickets = [], onRun }: ParityProps) {
  const [customerName, setCustomerName] = useState("");
  const [saltGrade, setSaltGrade] = useState(GRADES[0]);
  const [quantityMt, setQuantityMt] = useState("");
  const [unitPriceAfn, setUnitPriceAfn] = useState("");
  const [payment, setPayment] = useState("CASH");
  const [hawalaRef, setHawalaRef] = useState("");
  const [ticketNumber, setTicketNumber] = useState("");
  const openTickets = tickets.filter((ticket) => ticket.status === "ACTIVE");
  const buyer = customers.find((item) => item.companyName === customerName);
  const total = (Number(quantityMt) || 0) * (Number(unitPriceAfn) || 0);

  function priceFor(name: string, grade: string) {
    const contract = contracts.find(
      (item) => item.customerName === name && item.saltGrade === grade && item.status === "ACTIVE"
    );
    if (contract) setUnitPriceAfn(String(contract.tierPriceAfnPerMt));
  }

  function chooseTicket(number: string) {
    setTicketNumber(number);
    const ticket = openTickets.find((item) => item.ticketNumber === number);
    if (!ticket) return;
    setCustomerName(ticket.counterpartyName);
    setSaltGrade(ticket.saltGrade);
    setQuantityMt((ticket.netWeightKg / 1000).toFixed(3));
    if (ticket.unitPriceAfnPerMt > 0) setUnitPriceAfn(String(ticket.unitPriceAfnPerMt));
    else priceFor(ticket.counterpartyName, ticket.saltGrade);
    setPayment(ticket.paymentMethod || "CREDIT");
    setHawalaRef(ticket.hawalaRef || "");
  }

  return (
    <Page title="Sales and spot orders" subtitle="Pick a buyer or a kanta ticket. The contract price fills in when one exists. Cash, bank, and hawala mark the invoice paid.">
      {canFinance ? (
        <Form
          onSubmit={() => onRun("sale", { customerName, saltGrade, quantityMt: Number(quantityMt), unitPriceAfn: Number(unitPriceAfn), payment, hawalaRef, ticketNumber })}
        >
          <Select label="Kanta ticket" value={ticketNumber} options={["", ...openTickets.map((ticket) => ticket.ticketNumber)]} onChange={chooseTicket} />
          <Select label="Buyer" value={customerName} options={customers.map((item) => item.companyName)} onChange={(name) => { setCustomerName(name); priceFor(name, saltGrade); }} />
          <Select label="Grade" value={saltGrade} options={GRADES} onChange={(grade) => { setSaltGrade(grade); priceFor(customerName, grade); }} />
          <Field label="Tons" value={quantityMt} onChange={setQuantityMt} type="number" />
          <Field label="Price AFN / MT" value={unitPriceAfn} onChange={setUnitPriceAfn} type="number" />
          <Select label="Payment" value={payment} options={["CASH", "CREDIT", "BANK_TRANSFER", "HAWALA"]} onChange={setPayment} />
          {payment === "HAWALA" ? <Field label="Hawala reference" value={hawalaRef} onChange={setHawalaRef} /> : null}
          <div className="text-xs self-end space-y-1">
            <div>Line total {money(total)}</div>
            {buyer ? <div style={{ color: "var(--text-secondary)" }}>Balance due {money(buyer.outstandingAfn)}</div> : null}
          </div>
          <button className="btn btn-primary self-end">Record sale</button>
        </Form>
      ) : <Locked />}
      <Rows
        tableId="sales-invoices" name="Sales invoices" numericColumns={[2, 3]}
        headers={["Invoice", "Buyer", "Tons", "Total", "Status"]}
        rows={invoices.map((row) => [row.invoiceNumber, row.customerName, row.quantityMt, moneyCell(row.totalAfn), row.status])}
      />
    </Page>
  );
}

function CustomersPage({ canFinance, customers, contracts, onRun }: ParityProps) {
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [customerType, setCustomerType] = useState("WHOLESALER");
  const [creditLimitAfn, setCreditLimitAfn] = useState("");
  const [contractCustomer, setContractCustomer] = useState(customers[0]?.companyName || "");
  const [saltGrade, setSaltGrade] = useState(GRADES[0]);
  const [contractedMt, setContractedMt] = useState("");
  const [tierPriceAfnPerMt, setTierPriceAfnPerMt] = useState("");
  const [validUntil, setValidUntil] = useState("");
  return (
    <Page title="Customers and contracts" subtitle="New buyers start with a zero balance. A contract tracks tons still to deliver.">
      {canFinance ? (
        <>
          <Form onSubmit={() => onRun("customer", { companyName, contactName, phone, address, customerType, creditLimitAfn: Number(creditLimitAfn) })}>
            <Field label="Buyer name" value={companyName} onChange={setCompanyName} />
            <Field label="Contact person" value={contactName} onChange={setContactName} />
            <Field label="Phone" value={phone} onChange={setPhone} type="tel" />
            <Field label="Herat address" value={address} onChange={setAddress} />
            <Select label="Type" value={customerType} options={["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"]} onChange={setCustomerType} />
            <Field label="Credit limit AFN" value={creditLimitAfn} onChange={setCreditLimitAfn} type="number" />
            <button className="btn btn-primary self-end">Add buyer</button>
          </Form>
          <Form onSubmit={() => onRun("contract", { customerName: contractCustomer, saltGrade, contractedMt: Number(contractedMt), tierPriceAfnPerMt: Number(tierPriceAfnPerMt), validUntil })}>
            <Select label="Buyer" value={contractCustomer} options={customers.map((item) => item.companyName)} onChange={setContractCustomer} />
            <Select label="Grade" value={saltGrade} options={GRADES} onChange={setSaltGrade} />
            <Field label="Contracted MT" value={contractedMt} onChange={setContractedMt} type="number" />
            <Field label="Price AFN / MT" value={tierPriceAfnPerMt} onChange={setTierPriceAfnPerMt} type="number" />
            <Field label="Valid until" value={validUntil} onChange={setValidUntil} type="date" />
            <button className="btn btn-primary self-end">Open contract</button>
          </Form>
        </>
      ) : <Locked />}
      <Rows
        tableId="buyer-accounts" name="Buyer accounts" numericColumns={[3, 4]}
        headers={["Code", "Buyer", "Type", "Credit limit", "Outstanding"]}
        rows={customers.map((row) => [row.code, row.companyName, row.customerType, moneyCell(row.creditLimitAfn), moneyCell(row.outstandingAfn)])}
      />
      <Rows
        tableId="tonnage-contracts" name="Tonnage contracts" numericColumns={[3, 4, 5]}
        headers={["Contract", "Buyer", "Grade", "Contracted", "Delivered", "Price"]}
        rows={contracts.map((row) => [row.contractCode, row.customerName, row.saltGrade, row.contractedMt, row.deliveredMt, moneyCell(row.tierPriceAfnPerMt)])}
      />
    </Page>
  );
}

function QcPage({ canProcess, qcLabTests, onRun }: ParityProps) {
  const [batchCode, setBatchCode] = useState("");
  const [saltGrade, setSaltGrade] = useState(GRADES[0]);
  const [naClPurityPct, setNaCl] = useState("");
  const [moisturePct, setMoisture] = useState("");
  const [iodinePpm, setIodine] = useState("0");
  const [insolublePct, setInsoluble] = useState("0");
  return (
    <Page title="QC lab and certificates" subtitle="Iodized grades pass when NaCl is at least 97, moisture is at most 3, and iodine is 30 to 60 ppm. Other grades pass at 92 percent NaCl.">
      {canProcess ? (
        <Form onSubmit={() => onRun("qc", { batchCode, saltGrade, naClPurityPct: Number(naClPurityPct), moisturePct: Number(moisturePct), iodinePpm: Number(iodinePpm), insolublePct: Number(insolublePct) })}>
          <Field label="Batch" value={batchCode} onChange={setBatchCode} />
          <Select label="Grade" value={saltGrade} options={GRADES} onChange={setSaltGrade} />
          <Field label="NaCl %" value={naClPurityPct} onChange={setNaCl} type="number" />
          <Field label="Moisture %" value={moisturePct} onChange={setMoisture} type="number" />
          <Field label="Iodine ppm" value={iodinePpm} onChange={setIodine} type="number" />
          <Field label="Insoluble %" value={insolublePct} onChange={setInsoluble} type="number" />
          <button className="btn btn-primary self-end">Log test</button>
        </Form>
      ) : <Locked />}
      <Rows
        tableId="quality-lab" name="QC lab tests" numericColumns={[3, 4, 5]}
        headers={["Test", "Batch", "Grade", "NaCl", "Moisture", "Iodine", "Result"]}
        rows={qcLabTests.map((row) => [row.testCode, row.batchCode, row.saltGrade, row.naClPurityPct, row.moisturePct, row.iodinePpm, row.status])}
      />
    </Page>
  );
}

function StoresPage({ canInventory, consumables, onRun }: ParityProps) {
  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState("SPARE_PARTS");
  const [unit, setUnit] = useState("Units");
  const [stockQty, setStockQty] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("0");
  const [unitCostAfn, setUnitCostAfn] = useState("0");
  const [busy, setBusy] = useState(false);
  return (
    <Page title="Consumables and spare parts" subtitle="Restock of bags or iodate posts to processing. Other restocks post to extraction cost. Issue only reduces the quantity.">
      {canInventory ? (
        <Form onSubmit={() => onRun("consumable", { itemName, category, unit, stockQty: Number(stockQty), reorderLevel: Number(reorderLevel), unitCostAfn: Number(unitCostAfn) })}>
          <Field label="Item" value={itemName} onChange={setItemName} />
          <Select label="Category" value={category} options={["PACKAGING_BAGS", "POTASSIUM_IODATE", "DIESEL", "SPARE_PARTS", "OTHER"]} onChange={setCategory} />
          <Select label="Unit" value={unit} options={["Units", "Bags", "Liters", "Kg"]} onChange={setUnit} />
          <Field label="On hand" value={stockQty} onChange={setStockQty} type="number" />
          <Field label="Reorder at" value={reorderLevel} onChange={setReorderLevel} type="number" />
          <Field label="Unit cost AFN" value={unitCostAfn} onChange={setUnitCostAfn} type="number" />
          <button className="btn btn-primary self-end">Add item</button>
        </Form>
      ) : <Locked />}
      <div className="overflow-auto">
        <DataTable tableId="consumables" name="Consumables and spare parts" numericColumns={[2, 3]} actionColumns={[4]} className="w-full text-xs">
          <thead>
            <tr className="text-left" style={{ color: "var(--text-secondary)" }}>
              <th className="py-1 pr-3">SKU</th>
              <th className="py-1 pr-3">Item</th>
              <th className="py-1 pr-3">On hand</th>
              <th className="py-1 pr-3">Reorder</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {consumables.map((row) => (
              <tr key={row.skuCode} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="py-1.5 pr-3 mono">{row.skuCode}</td>
                <td className="py-1.5 pr-3">{row.itemName}</td>
                <td data-value={row.stockQty} className="py-1.5 pr-3" style={{ color: row.stockQty <= row.reorderLevel ? "var(--danger, #f43f5e)" : undefined }}>{row.stockQty} {row.unit}</td>
                <td className="py-1.5 pr-3">{row.reorderLevel}</td>
                <td className="py-1.5 text-right space-x-1">
                  {canInventory ? (
                    <>
                      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("consumable-adjust", { skuCode: row.skuCode, direction: "restock" }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>Restock</button>
                      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("consumable-adjust", { skuCode: row.skuCode, direction: "issue" }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>Issue</button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </Page>
  );
}

function ExportsPage({ canExport, customers, tickets = [], exportShipments, onRun }: ParityProps) {
  const [buyerName, setBuyerName] = useState("");
  const [customsDeclNo, setCustoms] = useState("");
  const [truckPlate, setPlate] = useState("");
  const [borderPost, setBorder] = useState("ISLAM_QALA");
  const [tonnageMt, setTons] = useState("");
  const [freightAfn, setFreight] = useState("0");
  const [busy, setBusy] = useState(false);
  return (
    <Page title="Export customs and logistics" subtitle="A shipment moves from the mine, onto the road, through the border, then to delivery. Freight posts when the border clears.">
      {canExport ? (
      <Form onSubmit={() => onRun("export", { buyerName, customsDeclNo, truckPlate, borderPost, tonnageMt: Number(tonnageMt), freightAfn: Number(freightAfn) })}>
        <Select label="Buyer" value={buyerName} options={customers.map((item) => item.companyName)} onChange={setBuyerName} />
        <Field label="Customs declaration" value={customsDeclNo} onChange={setCustoms} />
        <Field label="Truck plate" value={truckPlate} onChange={setPlate} list="export-plates" />
        <datalist id="export-plates">
          {[...new Set(tickets.map((ticket) => ticket.truckPlate).filter(Boolean))].slice(0, 40).map((plate) => <option key={plate} value={plate} />)}
        </datalist>
        <Select label="Border" value={borderPost} options={["ISLAM_QALA", "TORGHUNDI"]} onChange={setBorder} />
        <Field label="Tons" value={tonnageMt} onChange={setTons} type="number" />
        <Field label="Freight AFN" value={freightAfn} onChange={setFreight} type="number" />
        <button className="btn btn-primary self-end">Create shipment</button>
      </Form>
      ) : <Locked />}
      <div className="overflow-auto">
        <DataTable tableId="export-shipments" name="Export shipments" numericColumns={[2]} actionColumns={[4]} className="w-full text-xs">
          <thead>
            <tr className="text-left" style={{ color: "var(--text-secondary)" }}>
              <th className="py-1 pr-3">Shipment</th>
              <th className="py-1 pr-3">Border</th>
              <th className="py-1 pr-3">Tons</th>
              <th className="py-1 pr-3">Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {exportShipments.map((row) => (
              <tr key={row.shipmentCode} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="py-1.5 pr-3">{row.shipmentCode}<div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{row.buyerName} · {row.truckPlate}</div></td>
                <td className="py-1.5 pr-3">{row.borderPost}</td>
                <td className="py-1.5 pr-3">{row.tonnageMt}</td>
                <td className="py-1.5 pr-3">{row.status}</td>
                <td className="py-1.5 text-right">
                  {canExport && row.status !== "DELIVERED" ? (
                    <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("export-advance", { shipmentCode: row.shipmentCode }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>Advance</button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </Page>
  );
}

function AccountingPage({ canFinance, glAccounts, journals, onRun }: ParityProps) {
  const codes = glAccounts.map((row) => row.code);
  const [debitAccountCode, setDebit] = useState(codes[0] || "5000");
  const [creditAccountCode, setCredit] = useState(codes.find((code) => code !== debitAccountCode) || "1000");
  const [amountAfn, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const assets = glAccounts.filter((row) => row.accountType === "ASSET").reduce((sum, row) => sum + row.debitAfn - row.creditAfn, 0);
  const liabilities = glAccounts.filter((row) => row.accountType === "LIABILITY").reduce((sum, row) => sum + row.creditAfn - row.debitAfn, 0);
  const equity = glAccounts.filter((row) => row.accountType === "EQUITY").reduce((sum, row) => sum + row.creditAfn - row.debitAfn, 0);
  const revenue = glAccounts.filter((row) => row.accountType === "REVENUE").reduce((sum, row) => sum + row.creditAfn - row.debitAfn, 0);
  const expense = glAccounts.filter((row) => row.accountType === "EXPENSE").reduce((sum, row) => sum + row.debitAfn - row.creditAfn, 0);
  return (
    <Page title="Accounting and general ledger" subtitle="Each journal needs two different accounts and an amount above zero. Balances come from posted lines.">
      {canFinance ? (
        <Form onSubmit={() => onRun("journal", { debitAccountCode, creditAccountCode, amountAfn: Number(amountAfn), memo })}>
          <Select label="Debit" value={debitAccountCode} options={accountOptions(glAccounts)} onChange={setDebit} />
          <Select label="Credit" value={creditAccountCode} options={accountOptions(glAccounts)} onChange={setCredit} />
          <Field label="Amount AFN" value={amountAfn} onChange={setAmount} type="number" />
          <Field label="Memo" value={memo} onChange={setMemo} />
          <button className="btn btn-primary self-end">Post journal</button>
        </Form>
      ) : <Locked />}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
        <Stat label="Assets" value={money(assets)} />
        <Stat label="Liabilities" value={money(liabilities)} />
        <Stat label="Equity" value={money(equity)} />
        <Stat label="Revenue" value={money(revenue)} />
        <Stat label="Expenses" value={money(expense)} />
      </div>
      <Rows
        tableId="chart-of-accounts" name="Chart of accounts" numericColumns={[3, 4]}
        headers={["Account", "Name", "Type", "Debit", "Credit"]}
        rows={glAccounts.map((row) => [row.code, row.name, row.accountType, moneyCell(row.debitAfn), moneyCell(row.creditAfn)])}
      />
      <Rows
        tableId="journal-entries" name="Journal entries" numericColumns={[3]}
        headers={["Journal", "Debit", "Credit", "Amount", "Memo"]}
        rows={journals.map((row) => [row.entryNumber, row.debitAccountCode, row.creditAccountCode, moneyCell(row.amountAfn), row.memo])}
      />
    </Page>
  );
}

function ExpensesPage({ canFinance, glAccounts, mineExpenses, onRun }: ParityProps) {
  const payees = [...new Set(mineExpenses.map((row) => row.payee).filter(Boolean))].slice(0, 40);
  const payAccounts = glAccounts.filter((row) => ["1000", "1010", "1020"].includes(row.code)).map((row) => row.code);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [payee, setPayee] = useState("");
  const [amountAfn, setAmount] = useState("");
  const [paymentAccountCode, setAccount] = useState(payAccounts[0] || "1000");
  const [receiptRef, setReceipt] = useState("");
  return (
    <Page title="Mine expenses and petty cash" subtitle="The category chooses the expense account. Cash, bank, and hawala choose how it was paid.">
      {canFinance ? (
        <Form onSubmit={() => onRun("expense", { category, description, payee, amountAfn: Number(amountAfn), paymentAccountCode, receiptRef })}>
          <Select label="Category" value={category} options={EXPENSE_CATEGORIES} onChange={setCategory} />
          <Field label="Description" value={description} onChange={setDescription} />
          <Field label="Payee" value={payee} onChange={setPayee} list="expense-payees" />
          <datalist id="expense-payees">
            {payees.map((name) => <option key={name} value={name} />)}
          </datalist>
          <Field label="Amount AFN" value={amountAfn} onChange={setAmount} type="number" />
          <Select label="Paid from" value={paymentAccountCode} options={payAccounts.length ? payAccounts : ["1000", "1010", "1020"]} onChange={setAccount} />
          <Field label="Receipt" value={receiptRef} onChange={setReceipt} />
          <button className="btn btn-primary self-end">Record expense</button>
        </Form>
      ) : <Locked />}
      <Rows
        tableId="mine-expenses" name="Mine expenses" numericColumns={[3]}
        headers={["Code", "Category", "Payee", "Amount", "Account"]}
        rows={mineExpenses.map((row) => [row.expenseCode, row.category, row.payee, moneyCell(row.amountAfn), row.paymentAccountCode])}
      />
    </Page>
  );
}

function SuppliersPage({ canFinance, supplierBills, onRun }: ParityProps) {
  const [supplierName, setSupplier] = useState("");
  const [category, setCategory] = useState("SPARE_PARTS");
  const [amountAfn, setAmount] = useState("");
  const [dueDate, setDue] = useState("");
  const [paymentRef, setRef] = useState("");
  const [billNumber, setBill] = useState(supplierBills.find((row) => row.status === "UNPAID")?.billNumber || "");
  return (
    <Page title="Suppliers and accounts payable" subtitle="A new bill stays unpaid and credits accounts payable. Paying it uses hawala and clears that balance.">
      {canFinance ? (
        <>
          <Form onSubmit={() => onRun("bill", { supplierName, category, amountAfn: Number(amountAfn), dueDate })}>
            <Field label="Supplier" value={supplierName} onChange={setSupplier} />
            <Select label="Category" value={category} options={["PACKAGING_BAGS", "POTASSIUM_IODATE", "DIESEL_FUEL", "SPARE_PARTS", "OTHER"]} onChange={setCategory} />
            <Field label="Amount AFN" value={amountAfn} onChange={setAmount} type="number" />
            <Field label="Due date" value={dueDate} onChange={setDue} type="date" />
            <button className="btn btn-primary self-end">Add bill</button>
          </Form>
          <Form onSubmit={() => onRun("pay-bill", { billNumber, paymentRef })}>
            <Select label="Unpaid bill" value={billNumber} options={supplierBills.filter((row) => row.status === "UNPAID").map((row) => row.billNumber)} onChange={setBill} />
            <Field label="Hawala reference" value={paymentRef} onChange={setRef} />
            <button className="btn btn-primary self-end">Pay by hawala</button>
          </Form>
        </>
      ) : <Locked />}
      <div className="overflow-auto">
        <DataTable tableId="supplier-bills" name="Supplier bills" numericColumns={[2]} className="w-full text-xs">
          <thead>
            <tr className="text-left" style={{ color: "var(--text-secondary)" }}>
              <th className="py-1 pr-3">Bill</th>
              <th className="py-1 pr-3">Supplier</th>
              <th className="py-1 pr-3">Amount</th>
              <th className="py-1 pr-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {supplierBills.map((row) => (
              <tr key={row.billNumber} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="py-1.5 pr-3 mono">{row.billNumber}</td>
                <td className="py-1.5 pr-3">{row.supplierName}</td>
                <td data-value={row.amountAfn} className="py-1.5 pr-3">{money(row.amountAfn)}</td>
                <td className="py-1.5 pr-3">{row.status}{row.paymentRef ? ` · ${row.paymentRef}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </Page>
  );
}

function ObligationsPage({ canFinance, glAccounts, governmentObligations, onRun }: ParityProps) {
  const payAccounts = glAccounts.filter((row) => ["1000", "1010", "1020"].includes(row.code)).map((row) => row.code);
  const [title, setTitle] = useState("");
  const [obligationType, setType] = useState("CASH_PAYMENT");
  const [category, setCategory] = useState("CSR");
  const [ministryOrAgency, setMinistry] = useState("MoMP");
  const [budgetOrDueAfn, setBudget] = useState("");
  const [dueDate, setDue] = useState("");
  const [amountAfn, setAmount] = useState("");
  const [paymentAccountCode, setAccount] = useState(payAccounts[0] || "1000");
  const [busy, setBusy] = useState(false);
  return (
    <Page title="Government obligations and CSR builds" subtitle="Cash payments and build projects keep a budget and the amount already spent.">
      {canFinance ? (
        <Form onSubmit={() => onRun("gov", { title, obligationType, category, ministryOrAgency, budgetOrDueAfn: Number(budgetOrDueAfn), dueDate })}>
          <Field label="Title" value={title} onChange={setTitle} />
          <Select label="Type" value={obligationType} options={["CASH_PAYMENT", "BUILD_PROJECT"]} onChange={setType} />
          <Select label="Category" value={category} options={["ROYALTY", "CSR", "ROAD", "CLINIC", "OTHER_GOV"]} onChange={setCategory} />
          <Field label="Ministry" value={ministryOrAgency} onChange={setMinistry} />
          <Field label="Budget AFN" value={budgetOrDueAfn} onChange={setBudget} type="number" />
          <Field label="Due date" value={dueDate} onChange={setDue} type="date" />
          <button className="btn btn-primary self-end">Add obligation</button>
        </Form>
      ) : <Locked />}
      <div className="overflow-auto">
        <DataTable tableId="government-obligations" name="Government obligations" numericColumns={[2, 3]} actionColumns={[5]} className="w-full text-xs">
          <thead>
            <tr className="text-left" style={{ color: "var(--text-secondary)" }}>
              <th className="py-1 pr-3">Code</th>
              <th className="py-1 pr-3">Title</th>
              <th className="py-1 pr-3">Budget</th>
              <th className="py-1 pr-3">Spent</th>
              <th className="py-1 pr-3">Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {governmentObligations.map((row) => (
              <tr key={row.obligationCode} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="py-1.5 pr-3 mono">{row.obligationCode}</td>
                <td className="py-1.5 pr-3">{row.title}<div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{row.ministryOrAgency}</div></td>
                <td data-value={row.budgetOrDueAfn} className="py-1.5 pr-3">{money(row.budgetOrDueAfn)}</td>
                <td data-value={row.paidOrSpentAfn} className="py-1.5 pr-3">{money(row.paidOrSpentAfn)}</td>
                <td className="py-1.5 pr-3">{row.status}</td>
                <td className="py-1.5 text-right">
                  {canFinance && row.status !== "COMPLETED" ? (
                    <span className="inline-flex gap-1 items-center">
                      <input className="field text-xs w-24" value={amountAfn} placeholder="AFN" onChange={(event) => setAmount(event.target.value)} />
                      <select className="field text-xs" value={paymentAccountCode} onChange={(event) => setAccount(event.target.value)}>
                        {(payAccounts.length ? payAccounts : ["1000"]).map((code) => <option key={code}>{code}</option>)}
                      </select>
                      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onRun("gov-pay", { obligationCode: row.obligationCode, amountAfn: Number(amountAfn), paymentAccountCode }); } catch { /* shown by the shell */ } finally { setBusy(false); } }}>Record spend</button>
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </Page>
  );
}

function Page({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 anim-enter">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight">{title}</h2>
        <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

function Form({ children, onSubmit }: { children: React.ReactNode; onSubmit: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="surface p-4 grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          await onSubmit();
        } catch {
          /* The shell shows the message. */
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {busy ? <span className="text-[11px] self-end" style={{ color: "var(--text-muted)" }}>Saving…</span> : null}
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  list,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  list?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{label}</span>
      <input
        className="field w-full text-xs"
        type={type}
        value={value}
        list={list}
        step={type === "number" ? "any" : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{label}</span>
      <select className="field w-full text-xs" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.length === 0 ? <option value="">None yet</option> : null}
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

type ReportCell = string | number | { value: number; display: string };

function Rows({ tableId, name, headers, rows, numericColumns }: { tableId: string; name: string; headers: string[]; rows: ReportCell[][]; numericColumns: number[] }) {
  return (
    <div className="surface overflow-auto">
      <DataTable tableId={tableId} name={name} numericColumns={numericColumns} className="w-full text-xs">
        <thead>
          <tr className="text-left" style={{ color: "var(--text-secondary)" }}>
            {headers.map((header) => <th key={header} className="px-3 py-2 font-medium">{header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[0])} className="border-t" style={{ borderColor: "var(--border)" }}>
              {row.map((cell, cellIndex) => <td key={cellIndex} data-value={typeof cell === "object" ? cell.value : cell} className="px-3 py-1.5">{typeof cell === "object" ? cell.display : cell}</td>)}
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="surface p-3">
      <div className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{label}</div>
      <div className="mt-1 font-medium">{value}</div>
    </div>
  );
}

function Locked() {
  return <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Your role cannot change this page.</p>;
}

function accountOptions(accounts: GlAccount[]) {
  return accounts.map((row) => row.code);
}

function money(value: number) {
  return `${Math.round(value).toLocaleString("en-US")} ؋`;
}

function moneyCell(value: number) {
  return { value, display: money(value) };
}
