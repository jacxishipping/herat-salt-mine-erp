import crypto from "node:crypto";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
const email = process.env.ERP_BOOTSTRAP_EMAIL?.trim().toLowerCase();
const password = process.env.ERP_BOOTSTRAP_PASSWORD;

if (!databaseUrl || !email || !password) {
  throw new Error("Set DATABASE_URL, ERP_BOOTSTRAP_EMAIL, and ERP_BOOTSTRAP_PASSWORD.");
}
if (password.length < 14) {
  throw new Error("The bootstrap password must be at least 14 characters.");
}

const salt = crypto.randomBytes(16).toString("hex");
const key = crypto.scryptSync(password, salt, 64).toString("hex");
const passwordHash = `scrypt:${salt}:${key}`;
const pool = new Pool({ connectionString: databaseUrl, max: 1 });

try {
  const result = await pool.query(
    `UPDATE users
     SET password_hash = $1, updated_at = NOW()
     WHERE lower(email) = $2 AND role = 'MINE_OWNER'
       AND password_hash = 'DISABLED' AND is_active = TRUE
     RETURNING id`,
    [passwordHash, email]
  );
  if (result.rowCount !== 1) {
    throw new Error("No active, uninitialized mine-owner account matched that email.");
  }
  console.log("Mine-owner password initialized.");
} finally {
  await pool.end();
}
