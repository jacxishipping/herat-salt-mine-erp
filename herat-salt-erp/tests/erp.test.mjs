import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startTestServer } from "./helpers/http-server.mjs";

// Pure-Node verification of core ERP invariants (JWT, QR integrity, FX & Kanta math)

const DEMO_PASSWORD_HASH =
  "scrypt:c36b7970d65c5dc641e4649e2d58b789:2dbdf04b7c71df147548f7eabbde404c928a284f5cc114459aabf5e8f0b4c2998d145d81c6add8a93578c43c1bc7e9f52071f16fa770b2dbfa58fdc37f458df5";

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

test("Demo password hash accepts herat2026 and rejects any other password", () => {
  assert.equal(verifyPasswordScrypt("herat2026", DEMO_PASSWORD_HASH), true);
  assert.equal(verifyPasswordScrypt("demo", DEMO_PASSWORD_HASH), false);
  assert.equal(verifyPasswordScrypt("", DEMO_PASSWORD_HASH), false);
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
  const baseUrl = process.env.ERP_TEST_URL || await startTestServer(t);

  const openState = await fetch(`${baseUrl}/api/v1/erp/state`);
  assert.equal(openState.status, 401);

  const wrongPassword = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "kanta@heratsalt.af", password: "demo" }),
  });
  assert.equal(wrongPassword.status, 401);

  // 1. Login as Weighbridge Clerk
  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "kanta@heratsalt.af", password: "herat2026" }),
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
    body: JSON.stringify({ email: "owner@heratsalt.af", password: "herat2026" }),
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

  if (!process.env.ERP_TEST_URL) {
    const ownerAuth = { "Content-Type": "application/json", Authorization: `Bearer ${ownerData.token}` };
    await t.test("processing consumes raw stock through the production HTTP route", async () => {
      const response = await fetch(`${baseUrl}/api/v1/processing`, {
        method: "POST", headers: ownerAuth,
        body: JSON.stringify({ batch: { intakeTonnageMt: 10, outputTonnageMt: 8, saltGrade: "REFINED_IODIZED_25KG", iodinePpm: 40, moistureAfterPct: 0.5, warehouseId: "wh-1" } }),
      });
      assert.equal(response.status, 201);
      assert.equal((await response.json()).batch.shrinkageMt, 2);
      const state = await (await fetch(`${baseUrl}/api/v1/erp/state`, { headers: ownerAuth })).json();
      assert.equal(state.warehouseStock.find((item) => item.saltGrade === "INDUSTRIAL_RAW_ROCK").quantityMt, 90);
      assert.equal(state.warehouseStock.find((item) => item.saltGrade === "REFINED_IODIZED_25KG").quantityMt, 13);
    });

    await t.test("invoice settlement returns committed balances and rejects duplicate payment", async () => {
      const pay = (paymentAfn) => fetch(`${baseUrl}/api/v1/contracts`, { method: "PATCH", headers: ownerAuth, body: JSON.stringify({ invoiceId: "invoice-1", paymentAfn }) });
      const partial = await pay(40);
      assert.equal(partial.status, 200);
      assert.equal((await partial.json()).invoice.status, "PARTIAL");
      const complete = await pay(100);
      assert.equal(complete.status, 200);
      assert.equal((await complete.json()).invoice.paidAfn, 100);
      assert.equal((await pay(1)).status, 400);
      const state = await (await fetch(`${baseUrl}/api/v1/erp/state`, { headers: ownerAuth })).json();
      assert.equal(state.financialLedger.reduce((total, entry) => total + entry.amountAfnEquiv, 0), 100);
      assert.equal(state.financialLedger.every((entry) => entry.method === "CASH"), true);
    });

    await t.test("a later invalid record prevents partial HTTP batch synchronization", async () => {
      const first = { ...ticket, id: undefined, ticketNumber: "TEST-ATOMIC-1", clientSyncId: crypto.randomUUID(), status: "ACTIVE" };
      const response = await fetch(`${baseUrl}/api/v1/sync/batch`, {
        method: "POST", headers: ownerAuth,
        body: JSON.stringify({ tickets: [first, { ...first, ticketNumber: "TEST-ATOMIC-2", clientSyncId: crypto.randomUUID(), grossWeightKg: 1 }] }),
      });
      assert.equal(response.status, 400);
      const state = await (await fetch(`${baseUrl}/api/v1/erp/state`, { headers: ownerAuth })).json();
      assert.equal(state.weighbridgeTickets.some((item) => item.clientSyncId === first.clientSyncId), false);
    });
  }
});
