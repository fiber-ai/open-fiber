import type { CreateNextContextOptions } from "@trpc/server/adapters/next";
import { getApiKeyFromRequest, refreshApiKeyCookie } from "@/lib/api-key";

export async function createContext(opts: CreateNextContextOptions) {
  const apiKey = getApiKeyFromRequest(opts.req);
  // Upgrades cookies issued before the Secure flag existed (pentest PF-62 /
  // FIB-23423): the first tRPC request of an existing session re-issues the
  // cookie with Secure instead of letting the old one linger for a year. Happens
  // once per browser; later requests leave the cookie alone.
  refreshApiKeyCookie(opts.req, opts.res);
  return { apiKey, req: opts.req, res: opts.res };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
