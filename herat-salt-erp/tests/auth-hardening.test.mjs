import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { loadSources } from "./helpers/source-loader.mjs";

// Regression coverage for the auth and deployment hardening work.

const sources = loadSources();
const { signJwt, verifyJwt } = sources.load("lib/auth.ts");
const throttle = sources.load("lib/login-throttle.ts");

const SECRET = "isolated-regression-test-secret-at-least-32-characters";
const claims = {
  sub: "user-1",
  email: "owner@example.test",
  fullName: "Test Owner",
  role: "MINE_OWNER",
};

function forge(payload) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value))
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const body = encode(payload);
  const signature = crypto
    .createHmac("sha256", SECRET)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${body}.${signature}`;
}

test("a freshly signed token round-trips and carries issuer and audience claims", () => {
  const token = signJwt(claims);
  const decoded = verifyJwt(token);

  assert.equal(decoded.sub, claims.sub);
  assert.equal(decoded.role, claims.role);
  assert.equal(decoded.iss, "herat-salt-erp");
  assert.equal(decoded.aud, "herat-salt-erp-web");
  assert.ok(decoded.exp > decoded.iat);
});

test("tokens signed for another service are rejected", () => {
  const now = Math.floor(Date.now() / 1000);
  const base = { ...claims, iat: now, nbf: now, exp: now + 600 };

  assert.throws(() => verifyJwt(forge({ ...base, iss: "someone-else", aud: "herat-salt-erp-web" })), /not issued for this service/);
  assert.throws(() => verifyJwt(forge({ ...base, iss: "herat-salt-erp", aud: "another-app" })), /not issued for this service/);
});

test("expired and not-yet-valid tokens are rejected", () => {
  const now = Math.floor(Date.now() / 1000);
  const base = { ...claims, iss: "herat-salt-erp", aud: "herat-salt-erp-web" };

  assert.throws(() => verifyJwt(forge({ ...base, iat: now - 7200, nbf: now - 7200, exp: now - 60 })), /expired/);
  assert.throws(() => verifyJwt(forge({ ...base, iat: now, nbf: now + 600, exp: now + 7200 })), /not valid yet/);
});

test("a tampered payload fails the signature check", () => {
  const token = signJwt(claims);
  const [header, , signature] = token.split(".");
  const forgedBody = Buffer.from(JSON.stringify({ ...claims, role: "MINE_OWNER", sub: "attacker" }))
    .toString("base64")
    .replace(/=/g, "");

  assert.throws(() => verifyJwt(`${header}.${forgedBody}.${signature}`), /Invalid JWT signature/);
});

test("signing for an unknown role is refused", () => {
  assert.throws(() => signJwt({ ...claims, role: "SUPERUSER" }), /unknown role/);
});

test("the login throttle blocks an email after five attempts and an address after twenty", () => {
  throttle.resetLoginThrottle();
  const attempt = { email: "clerk@example.test", address: "10.0.0.5" };

  for (let i = 0; i < 5; i += 1) {
    assert.equal(throttle.checkLoginThrottle(attempt).allowed, true, `attempt ${i + 1} should be allowed`);
  }
  const blocked = throttle.checkLoginThrottle(attempt);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 15 * 60);

  // Rotating the email does not help once the address budget is spent.
  throttle.resetLoginThrottle();
  for (let i = 0; i < 20; i += 1) {
    throttle.checkLoginThrottle({ email: `user${i}@example.test`, address: "10.0.0.9" });
  }
  assert.equal(throttle.checkLoginThrottle({ email: "fresh@example.test", address: "10.0.0.9" }).allowed, false);
});

test("a successful login clears the counters for that email and address", () => {
  throttle.resetLoginThrottle();
  const attempt = { email: "clerk@example.test", address: "10.0.0.5" };

  for (let i = 0; i < 5; i += 1) throttle.checkLoginThrottle(attempt);
  assert.equal(throttle.checkLoginThrottle(attempt).allowed, false);

  throttle.clearLoginThrottle(attempt);
  assert.equal(throttle.checkLoginThrottle(attempt).allowed, true);
});

test("the client address prefers the first forwarded hop and falls back safely", () => {
  const withForwarded = new Request("http://localhost/api/v1/auth/login", {
    headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1", "x-real-ip": "10.0.0.2" },
  });
  assert.equal(throttle.clientAddress(withForwarded), "203.0.113.7");

  const withRealIp = new Request("http://localhost/api/v1/auth/login", {
    headers: { "x-real-ip": "10.0.0.2" },
  });
  assert.equal(throttle.clientAddress(withRealIp), "10.0.0.2");

  assert.equal(throttle.clientAddress(new Request("http://localhost/api/v1/auth/login")), "unknown");
});
