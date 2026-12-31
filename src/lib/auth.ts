import { cookies } from "next/headers";
import crypto from "node:crypto";

const COOKIE_NAME = "student_feedback_session";
const MAX_AGE = 60 * 60 * 12;

type Session = {
  role: "admin" | "student";
  email: string;
  studentId?: string;
  name?: string;
  exp: number;
};

function secret() {
  const configuredSecret = process.env.SESSION_SECRET;
  if (configuredSecret) return configuredSecret;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be configured in production.");
  return "development-only-session-secret";
}

function encode(value: string) {
  return Buffer.from(value).toString("base64url");
}

function decode(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(value: string) {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

export function createSession(input: Omit<Session, "exp">) {
  const payload = encode(JSON.stringify({ ...input, exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  return `${payload}.${sign(payload)}`;
}

export function readSession(): Session | null {
  const token = cookies().get(COOKIE_NAME)?.value;
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature || sign(payload) !== signature) return null;
  try {
    const session = JSON.parse(decode(payload)) as Session;
    if (!session.exp || session.exp < Math.floor(Date.now() / 1000)) return null;
    return session;
  } catch {
    return null;
  }
}

export function setSession(session: Omit<Session, "exp">) {
  cookies().set(COOKIE_NAME, createSession(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE
  });
}

export function clearSession() {
  cookies().set(COOKIE_NAME, "", { httpOnly: true, expires: new Date(0), path: "/" });
}

/**
 * STUDENT_EMAIL_DOMAINS is a comma-separated list such as "example.edu".
 * Subdomains are accepted too. When it is empty, any email address is allowed.
 */
export function isAllowedStudentEmail(email: string) {
  const domain = email.trim().toLowerCase().match(/^[^\s@]+@([^\s@]+)$/)?.[1];
  if (!domain) return false;
  const allowed = (process.env.STUDENT_EMAIL_DOMAINS || "").toLowerCase().split(",").map((item) => item.trim()).filter(Boolean);
  return !allowed.length || allowed.some((item) => domain === item || domain.endsWith(`.${item}`));
}

export function safeEqual(input: string, expected: string) {
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64).toString("hex");
  return safeEqual(actual, expected);
}

export { COOKIE_NAME };
