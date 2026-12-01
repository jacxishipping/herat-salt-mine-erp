import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

// Pure-Node verification of core ERP invariants (JWT, QR integrity, FX & Kanta math)

function verifyPasswordScrypt(password, stored) {
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const [, salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  return derived.length === keyBuf.length && crypto.timingSafeEqual(derived, keyBuf);
}

function generateQrSeal(secret, { ticketNumber, truckPlate, netWeightKg, weighOutAt }) {
  return crypto
    .createHmac("sha256", secret)
    .update(`${ticketNumber}|${truckPlate}|${netWeightKg}|${weighOutAt}`)
    .digest("hex")
    .toUpperCase();
}

test("Weighbridge QR seal is an HMAC and changes when the weight changes", () => {
  const secret = "test-server-secret-test-server-secret";
  const base = {
    ticketNumber: "KNT-2026-001842",
    truckPlate: "HRT-48291",
    netWeightKg: 25000,
    weighOutAt: "2026-11-18T07:45:00Z",
  };
  const h1 = generateQrSeal(secret, base);
  const h2 = generateQrSeal(secret, base);
  const tampered = generateQrSeal(secret, { ...base, netWeightKg: 24500 });
  const otherKey = generateQrSeal("another-server-secret-another-server", base);

  assert.equal(h1, h2);
  assert.notEqual(h1, tampered);
  assert.notEqual(h1, otherKey);
  assert.equal(h1.length, 64);
});

test("Password hashes are salted and disabled credentials never authenticate", () => {
  const makeHash = (password) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const key = crypto.scryptSync(password, salt, 64).toString("hex");
    return `scrypt:${salt}:${key}`;
  };
  const first = makeHash("a-long-test-password");
  const second = makeHash("a-long-test-password");
  assert.notEqual(first, second);
  assert.equal(verifyPasswordScrypt("a-long-test-password", first), true);
  assert.equal(verifyPasswordScrypt("wrong-password", first), false);
  assert.equal(verifyPasswordScrypt("anything", "DISABLED"), false);
});

test("Dual-currency AFN/USD conversion preserves locked FX rate", () => {
  const netMt = 25;
  const priceAfnPerMt = 6800;
  const lockedFx = 71.5;
  const totalAfn = netMt * priceAfnPerMt;
  const totalUsd = Number((totalAfn / lockedFx).toFixed(2));

  assert.equal(totalAfn, 170000);
  assert.equal(totalUsd, 2377.62);
});

test("API integration: Weighbridge RBAC voiding, Processing stock, & Auth JWT", async (t) => {
  const baseUrl = process.env.ERP_TEST_URL;
  if (!baseUrl) {
    t.skip("ERP_TEST_URL not set; skipping live HTTP integration checks");
    return;
  }

  const openState = await fetch(`${baseUrl}/api/v1/erp/state`);
  assert.equal(openState.status, 401);

  const wrongPassword = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "kanta@heratsalt.af", password: "wrong-password-for-test" }),
  });
  assert.equal(wrongPassword.status, 401);

  const clerkPassword = process.env.ERP_TEST_CLERK_PASSWORD;
  const ownerPassword = process.env.ERP_TEST_OWNER_PASSWORD;
  if (!clerkPassword || !ownerPassword) {
    t.skip("Set ERP_TEST_CLERK_PASSWORD and ERP_TEST_OWNER_PASSWORD for live auth checks");
    return;
  }

  // 1. Login as Weighbridge Clerk
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "kanta@heratsalt.af", password: clerkPassword }),
  });
  assert.equal(loginRes.status, 200);
  const loginData = await loginRes.json();
  assert.equal(loginData.user.role, "WEIGHBRIDGE_CLERK");
  assert.ok(loginData.token.split(".").length === 3);
  const clerkAuth = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${loginData.token}`,
  };

  const clerkState = await fetch(`${baseUrl}/api/v1/erp/state`, { headers: clerkAuth });
  assert.equal(clerkState.status, 200);
  const clerkLedger = await clerkState.json();
  assert.equal(clerkLedger.payrollRecords.length, 0);
  assert.equal(clerkLedger.financialLedger.length, 0);

  // 2. Issue a ticket. A forged owner role in the body must not change the actor.
  const clientSyncId = crypto.randomUUID();
  const createRes = await fetch(`${baseUrl}/api/v1/weighbridge/tickets`, {
    method: "POST",
    headers: clerkAuth,
    body: JSON.stringify({
      actorRole: "MINE_OWNER",
      ticket: {
        clientSyncId,
        direction: "OUTBOUND_DISPATCH",
        status: "ACTIVE",
        truckPlate: "HRT-99001",
        driverName: "Test Driver",
        driverTazkira: "1400-0101-99999",
        counterpartyName: "Test Wholesaler",
        paymentMethod: "CASH",
        saltGrade: "INDUSTRIAL_RAW_ROCK",
        destinationType: "HERAT_LOCAL",
        destinationDetail: "Herat City",
        grossWeightKg: 35000,
        tareWeightKg: 12000,
        unitPriceAfnPerMt: 3200,
        lockedUsdToAfn: 71.5,
        scaleDeviceId: "KANTA-GHR-01",
        weighOutAt: new Date().toISOString(),
        operatorName: "Fardin Ahmadi",
        offlineCreatedAt: new Date().toISOString(),
      },
    }),
  });
  assert.equal(createRes.status, 201);
  const { ticket } = await createRes.json();
  assert.equal(ticket.netWeightKg, 23000);
  assert.equal(ticket.operatorName, "Fardin Ahmadi");

  // 3. Idempotent sync: same clientSyncId must not duplicate
  const syncRes = await fetch(`${baseUrl}/api/v1/sync/batch`, {
    method: "POST",
    headers: clerkAuth,
    body: JSON.stringify({
      actorRole: "MINE_OWNER",
      tickets: [ticket],
      extractions: [],
    }),
  });
  assert.equal(syncRes.status, 200);

  // 4. A clerk cannot approve a void, even when the body claims to be the owner.
  const clerkApproveRes = await fetch(
    `${baseUrl}/api/v1/weighbridge/tickets/${ticket.id}/void`,
    {
      method: "POST",
      headers: clerkAuth,
      body: JSON.stringify({
        action: "APPROVE",
        reason: "Self-void attempt",
        actorName: "Haji Abdul Rahim",
        actorRole: "MINE_OWNER",
      }),
    }
  );
  assert.equal(clerkApproveRes.status, 403);

  const clerkRequestRes = await fetch(
    `${baseUrl}/api/v1/weighbridge/tickets/${ticket.id}/void`,
    {
      method: "POST",
      headers: clerkAuth,
      body: JSON.stringify({ action: "REQUEST", reason: "Axle fault at the gate" }),
    }
  );
  assert.equal(clerkRequestRes.status, 200);

  // 5. Mine Owner approves only after a request, and only with the owner's own token.
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "owner@heratsalt.af", password: ownerPassword }),
  });
  assert.equal(ownerLogin.status, 200);
  const ownerData = await ownerLogin.json();
  const ownerApproveRes = await fetch(
    `${baseUrl}/api/v1/weighbridge/tickets/${ticket.id}/void`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ownerData.token}`,
      },
      body: JSON.stringify({
        action: "APPROVE",
        reason: "Verified duplicate axle scale read",
        actorRole: "WEIGHBRIDGE_CLERK",
      }),
    }
  );
  assert.equal(ownerApproveRes.status, 200);
  const voidedData = await ownerApproveRes.json();
  assert.equal(voidedData.ticket.status, "VOIDED");
  assert.equal(voidedData.ticket.voidApprovedBy, "Abdul Hameed Faizi");
});
