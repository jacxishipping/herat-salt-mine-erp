import crypto from "crypto";
import fs from "fs";
import path from "path";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { UserRole } from "@/types/erp";

export interface JwtPayload {
  sub: string;
  email: string;
  fullName: string;
  role: UserRole;
  iss: string;
  aud: string;
  iat: number;
  nbf: number;
  exp: number;
}

const JWT_ISSUER = "herat-salt-erp";
const JWT_AUDIENCE = "herat-salt-erp-web";
// Small allowance for clock drift between the signing and verifying process.
const CLOCK_SKEW_SECONDS = 30;

const BLOCKED_SECRETS = new Set([
  "herat-salt-erp-dev-secret-change-in-prod",
  "replace-with-64-char-random-secret",
  "change_me_strong_password",
]);

function isUsableSecret(value: string | undefined): value is string {
  const trimmed = value?.trim() ?? "";
  return trimmed.length >= 32 && !BLOCKED_SECRETS.has(trimmed);
}

function loadOrCreateDevSecret(): string {
  const file = path.join(process.cwd(), "data", "dev-jwt-secret");
  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (isUsableSecret(existing)) return existing;
  } catch {
    // First local boot creates a secret that is not committed.
  }
  const created = crypto.randomBytes(32).toString("hex");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, created, { mode: 0o600 });
  return created;
}

export function getSecret(): string {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (isUsableSecret(fromEnv)) return fromEnv;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be a unique value of at least 32 characters.");
  }
  const globalForSecret = globalThis as unknown as { heratDevJwtSecret?: string };
  if (!globalForSecret.heratDevJwtSecret) {
    globalForSecret.heratDevJwtSecret = loadOrCreateDevSecret();
  }
  return globalForSecret.heratDevJwtSecret;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(padded, "base64").toString("utf8");
}

export function signJwt(
  payload: Omit<JwtPayload, "iat" | "nbf" | "exp" | "iss" | "aud">,
  ttlSeconds = 60 * 60 * 12
): string {
  if (!ROLE_PERMISSIONS[payload.role]) {
    throw new Error("Refusing to sign a token for an unknown role.");
  }
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    iat: now,
    nbf: now,
    exp: now + ttlSeconds,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = base64UrlEncode(
    crypto.createHmac("sha256", getSecret()).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}

export function verifyJwt(token: string): JwtPayload {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed JWT");
  const [header, body, sig] = parts;

  const expectedSig = base64UrlEncode(
    crypto.createHmac("sha256", getSecret()).update(`${header}.${body}`).digest()
  );

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("Invalid JWT signature");
  }

  const parsed = JSON.parse(base64UrlDecode(body)) as JwtPayload;
  const now = Math.floor(Date.now() / 1000);
  if (parsed.iss !== JWT_ISSUER || parsed.aud !== JWT_AUDIENCE) {
    throw new Error("JWT was not issued for this service");
  }
  if (typeof parsed.nbf === "number" && parsed.nbf > now + CLOCK_SKEW_SECONDS) {
    throw new Error("JWT is not valid yet");
  }
  if (parsed.exp < now) {
    throw new Error("JWT expired");
  }
  if (!parsed.sub || !parsed.email || !ROLE_PERMISSIONS[parsed.role]) {
    throw new Error("JWT claims are incomplete");
  }
  return parsed;
}
