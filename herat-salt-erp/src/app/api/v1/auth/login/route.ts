import { NextResponse } from "next/server";
import { signJwt } from "@/lib/auth";
import { isPostgresConfigured, verifyUserPasswordPg } from "@/lib/db";
import {
  checkLoginThrottle,
  clearLoginThrottle,
  clientAddress,
} from "@/lib/login-throttle";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }
  const email = String(body.email || "").toLowerCase().trim();
  const password = String(body.password || "");
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  const attempt = { email, address: clientAddress(request) };
  const throttle = checkLoginThrottle(attempt);
  if (!throttle.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(throttle.retryAfterSeconds) },
      }
    );
  }

  try {
    if (!isPostgresConfigured()) {
      return NextResponse.json(
        { error: "Authentication service unavailable" },
        { status: 503 }
      );
    }
    const user = await verifyUserPasswordPg(email, password);

    if (!user) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    clearLoginThrottle(attempt);

    const token = signJwt({
      sub: user.id,
      email,
      fullName: user.fullName,
      role: user.role,
    });

    return NextResponse.json({
      token,
      user,
      permissions: ROLE_PERMISSIONS[user.role],
    });
  } catch {
    return NextResponse.json(
      { error: "Authentication service unavailable" },
      { status: 503 }
    );
  }
}
