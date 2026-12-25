import type { IncomingMessage, ServerResponse } from "http";
import { TLSSocket } from "tls";

const COOKIE_NAME = "fiber-api-key";
/**
 * Marks a browser whose key cookie already carries the Secure flag. Holds no
 * key; it only tells refreshApiKeyCookie that there is nothing left to upgrade.
 */
const UPGRADED_COOKIE_NAME = "fiber-api-key-secure";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
const COOKIE_BASE_ATTRIBUTES = "Path=/; HttpOnly; SameSite=Lax";

/**
 * True when this request reached the server over HTTPS — directly (TLS
 * socket) or via a reverse proxy that sets x-forwarded-proto. The cookie's
 * Secure flag follows the request rather than being hardcoded so that a
 * plain-HTTP localhost run keeps working; browsers refuse Secure cookies
 * over plain HTTP. The trade-off: on a plain-HTTP deployment the key still
 * travels unencrypted on the network path, so serve OpenFiber over HTTPS
 * (pentest PF-62 / FIB-23423).
 */
function requestIsHttps(req: IncomingMessage): boolean {
  if (req.socket instanceof TLSSocket && req.socket.encrypted) return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  return typeof forwardedProto === "string" && forwardedProto.split(",")[0]?.trim() === "https";
}

function readCookie(req: IncomingMessage, name: string): string {
  const cookieHeader = req.headers.cookie ?? "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));

  return match ? decodeURIComponent(match.split("=")[1] ?? "") : "";
}

export function getApiKeyFromRequest(req: IncomingMessage): string {
  const cookieKey = readCookie(req, COOKIE_NAME);
  if (cookieKey) return cookieKey;

  // Falls back to FIBER_API_KEY only when the visitor hasn't set their own key via
  // /setup — keeps single-tenant self-hosted deployments working without a cookie.
  return process.env.FIBER_API_KEY ?? "";
}

export function setApiKeyCookie(req: IncomingMessage, res: ServerResponse, apiKey: string) {
  const keyCookie = `${COOKIE_NAME}=${encodeURIComponent(apiKey)}; ${COOKIE_BASE_ATTRIBUTES}; Max-Age=${COOKIE_MAX_AGE_SECONDS}`;
  if (!requestIsHttps(req)) {
    res.setHeader("Set-Cookie", keyCookie);
    return;
  }
  res.setHeader("Set-Cookie", [
    `${keyCookie}; Secure`,
    `${UPGRADED_COOKIE_NAME}=1; ${COOKIE_BASE_ATTRIBUTES}; Max-Age=${COOKIE_MAX_AGE_SECONDS}; Secure`,
  ]);
}

/**
 * Clears both the legacy (no Secure flag) and the Secure variant of the
 * cookie: browsers identify cookies by name/domain/path, but a Set-Cookie
 * whose attributes don't match the stored cookie does not reliably replace
 * or delete it, so both forms are sent to make sign-out deterministic.
 * The upgraded marker goes too, so a key saved later over plain HTTP can still
 * be upgraded.
 */
export function clearApiKeyCookie(res: ServerResponse) {
  res.setHeader("Set-Cookie", [
    `${COOKIE_NAME}=; ${COOKIE_BASE_ATTRIBUTES}; Max-Age=0`,
    `${COOKIE_NAME}=; ${COOKIE_BASE_ATTRIBUTES}; Secure; Max-Age=0`,
    `${UPGRADED_COOKIE_NAME}=; ${COOKIE_BASE_ATTRIBUTES}; Secure; Max-Age=0`,
  ]);
}

/**
 * Cookies issued before the Secure flag was added keep their old attributes
 * until they expire (up to a year), so re-issue the cookie with its current
 * value whenever an existing session makes its next request over HTTPS — the
 * upgrade lands on first use instead of at expiry. No-op on plain HTTP
 * (browsers refuse Secure cookies there) and when no cookie is set (the
 * environment fallback never writes one).
 *
 * Runs once per browser: the marker cookie stops every later call. Rewriting on
 * each request would let a slow request that started with an old key overwrite
 * a key the visitor saved in the meantime.
 */
export function refreshApiKeyCookie(req: IncomingMessage, res: ServerResponse): void {
  if (!requestIsHttps(req)) return;
  if (readCookie(req, UPGRADED_COOKIE_NAME)) return;
  const cookieKey = readCookie(req, COOKIE_NAME);
  if (!cookieKey) return;
  setApiKeyCookie(req, res, cookieKey);
}
