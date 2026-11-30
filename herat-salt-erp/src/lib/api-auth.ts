import { NextResponse } from "next/server";
import { StoreActor } from "@/lib/actor";
import { verifyJwt } from "@/lib/auth";
import { ROLE_PERMISSIONS, RolePermissions } from "@/lib/rbac";
import { UserRole } from "@/types/erp";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The signed token is the only actor. Body fields cannot choose a role. */
export function requireActor(request: Request): StoreActor {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    throw new HttpError(401, "UNAUTHORIZED: Valid Bearer JWT required.");
  }
  let payload;
  try {
    payload = verifyJwt(authHeader.slice(7).trim());
  } catch {
    throw new HttpError(401, "UNAUTHORIZED: Valid Bearer JWT required.");
  }
  return {
    id: payload.sub,
    email: payload.email,
    name: payload.fullName,
    role: payload.role,
  };
}

export function assertPermission(role: UserRole, key: keyof RolePermissions) {
  if (!ROLE_PERMISSIONS[role][key]) {
    throw new HttpError(403, "RBAC: This role cannot perform that action.");
  }
}

export function jsonError(err: unknown, fallback = "Request failed") {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : fallback;
  const status = message.startsWith("UNAUTHORIZED")
    ? 401
    : message.startsWith("RBAC") || message.startsWith("SECURITY")
      ? 403
      : 400;
  return NextResponse.json({ error: message }, { status });
}
