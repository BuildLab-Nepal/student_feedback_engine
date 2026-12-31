import { NextResponse } from "next/server";

export function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function requireFields(payload: Record<string, unknown>, fields: string[]) {
  const missing = fields.filter((field) => !String(payload[field] ?? "").trim());
  return missing.length ? `Missing required fields: ${missing.join(", ")}` : null;
}
