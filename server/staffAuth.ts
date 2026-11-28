// Auth for the staff-only charger lookup tool (api/staff/chargers.ts). The site has no
// real user-account system anywhere else, so this is a single shared passcode (one
// secret for all staff, set in Vercel's env vars — never in the repo) backing a
// self-contained, server-signed session cookie. Vercel functions are stateless/ephemeral
// between invocations, so the cookie carries its own expiry + HMAC signature rather than
// pointing at a server-side session store — anyone with STAFF_SESSION_SECRET can verify
// it, nobody without it can forge one.
import { createHmac, timingSafeEqual } from "crypto";
import { getSupabase } from "./supabase.js";

export const STAFF_SESSION_COOKIE = "staff_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days — Tomi shouldn't have to re-login constantly on his phone

function sessionSecret(): string {
  const secret = process.env.STAFF_SESSION_SECRET;
  if (!secret) throw new Error("STAFF_SESSION_SECRET must be set");
  return secret;
}

function sign(value: string): string {
  return createHmac("sha256", sessionSecret()).update(value).digest("hex");
}

// Constant-time string compare — a plain `===` on a login secret leaks timing
// information about how many leading characters matched. Both inputs are hashed to a
// fixed length first so timingSafeEqual (which requires equal-length buffers) never
// throws on a length mismatch instead of just returning false.
function safeEqual(a: string, b: string): boolean {
  const bufA = createHmac("sha256", "cmp").update(a).digest();
  const bufB = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(bufA, bufB);
}

export function verifyPasscode(candidate: string): boolean {
  const real = process.env.STAFF_CHARGERS_PASSCODE;
  if (!real) throw new Error("STAFF_CHARGERS_PASSCODE must be set");
  return safeEqual(candidate, real);
}

export function createSessionCookieValue(): string {
  const expiresAt = Date.now() + SESSION_DURATION_MS;
  const payload = String(expiresAt);
  return `${payload}.${sign(payload)}`;
}

export function isValidSessionCookie(value: string | null | undefined): boolean {
  if (!value) return false;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return false;
  if (!safeEqual(signature, sign(payload))) return false;
  const expiresAt = Number(payload);
  if (!Number.isFinite(expiresAt)) return false;
  return Date.now() < expiresAt;
}

export function parseCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function sessionCookieHeader(value: string, maxAgeSeconds: number): string {
  return `${STAFF_SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearSessionCookieHeader(): string {
  return `${STAFF_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

export function isAuthenticated(request: Request): boolean {
  return isValidSessionCookie(parseCookie(request, STAFF_SESSION_COOKIE));
}

const WINDOW_MINUTES = 15;
const MAX_ATTEMPTS = 5;

// Mirrors server/rateLimit.ts's allowCheckoutAttempt — same fail-open philosophy (a
// broken rate limiter must never be the reason Tomi gets locked out), backed by its own
// table (staff_login_attempts) rather than reusing checkout_attempts, since mixing
// customer-checkout abuse-prevention with staff-login security is its own footgun.
export async function allowStaffLoginAttempt(ip: string): Promise<boolean> {
  const supabase = getSupabase();
  const windowStart = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();

  const { count, error: countError } = await supabase
    .from("staff_login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip_address", ip)
    .gte("created_at", windowStart);
  if (countError) {
    console.error("Staff login rate-limit check failed — allowing request", countError);
    return true;
  }
  if ((count ?? 0) >= MAX_ATTEMPTS) return false;

  const { error: insertError } = await supabase.from("staff_login_attempts").insert({ ip_address: ip });
  if (insertError) console.error("Failed to record staff login attempt", insertError);
  return true;
}
