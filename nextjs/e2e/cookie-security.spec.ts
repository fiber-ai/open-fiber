import { test, expect } from "@playwright/test";

/**
 * HTTP-level checks of the fiber-api-key cookie (pentest PF-62 / FIB-23423, see
 * src/lib/api-key.ts). Plain fetch instead of a browser page, so each test controls
 * exactly which cookies are sent and reads the raw Set-Cookie headers back. The key
 * is fake: these tests are about the cookies, not about what the API answers.
 */
const BASE_URL = `http://localhost:${process.env.PORT ?? "3000"}`;
const FAKE_KEY = "sk_live_fake_cookie_test_key";
const KEY_COOKIE = `fiber-api-key=${FAKE_KEY}`;
const MARKER_COOKIE = "fiber-api-key-secure=1";
const BASE_ATTRIBUTES = "Path=/; HttpOnly; SameSite=Lax";
const ONE_YEAR = "Max-Age=31536000";

// What a TLS-terminating reverse proxy sends, i.e. "the visitor is on HTTPS".
const HTTPS = { "x-forwarded-proto": "https" };

const UPGRADED_COOKIES = [
  `${KEY_COOKIE}; ${BASE_ATTRIBUTES}; ${ONE_YEAR}; Secure`,
  `${MARKER_COOKIE}; ${BASE_ATTRIBUTES}; ${ONE_YEAR}; Secure`,
];

async function saveKey(apiKey: string, headers: Record<string, string> = {}): Promise<string[]> {
  const res = await fetch(`${BASE_URL}/api/set-api-key`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ apiKey }),
  });
  expect(res.status).toBe(200);
  return res.headers.getSetCookie();
}

async function requestData(headers: Record<string, string>): Promise<string[]> {
  const res = await fetch(`${BASE_URL}/api/trpc/utility.getCredits`, { headers });
  return res.headers.getSetCookie();
}

test.describe("API key cookie", () => {
  test("saving a key over HTTPS sets a Secure cookie and the upgraded marker", async () => {
    expect(await saveKey(FAKE_KEY, HTTPS)).toEqual(UPGRADED_COOKIES);
  });

  test("saving a key over plain HTTP sets neither Secure nor the marker", async () => {
    expect(await saveKey(FAKE_KEY)).toEqual([`${KEY_COOKIE}; ${BASE_ATTRIBUTES}; ${ONE_YEAR}`]);
  });

  test("an old cookie is upgraded on the next data request over HTTPS", async () => {
    expect(await requestData({ ...HTTPS, Cookie: KEY_COOKIE })).toEqual(UPGRADED_COOKIES);
  });

  test("an upgraded cookie is never rewritten, so a slow request cannot restore an old key", async () => {
    expect(await requestData({ ...HTTPS, Cookie: `${KEY_COOKIE}; ${MARKER_COOKIE}` })).toEqual([]);
  });

  test("data requests over plain HTTP leave the cookie alone", async () => {
    expect(await requestData({ Cookie: KEY_COOKIE })).toEqual([]);
  });

  test("clearing the key also clears the marker", async () => {
    expect(await saveKey("", HTTPS)).toEqual([
      `fiber-api-key=; ${BASE_ATTRIBUTES}; Max-Age=0`,
      `fiber-api-key=; ${BASE_ATTRIBUTES}; Secure; Max-Age=0`,
      `fiber-api-key-secure=; ${BASE_ATTRIBUTES}; Secure; Max-Age=0`,
    ]);
  });
});

test("pages tell the browser to stay on HTTPS for two years", async () => {
  const res = await fetch(`${BASE_URL}/setup`);
  expect(res.headers.get("strict-transport-security")).toBe("max-age=63072000");
});
