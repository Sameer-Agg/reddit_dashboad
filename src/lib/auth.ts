export const SESSION_COOKIE = "rad_session";

export function getAuthConfig(): { username: string; password: string } | null {
  const username = (process.env.AUTH_USERNAME || "").trim();
  const password = (process.env.AUTH_PASSWORD || "").trim();
  if (!username || !password) return null;
  return { username, password };
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getSigningSecret(): string {
  const cfg = getAuthConfig();
  return (
    process.env.AUTH_SECRET ||
    (cfg ? `rad-auth::${cfg.username}::${cfg.password}` : "rad-dev-secret")
  );
}

export async function createSessionToken(username: string): Promise<string> {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
  const payload = `${username}|${exp}`;
  const sig = await hmacSign(payload, getSigningSecret());
  return `${payload}|${sig}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const cfg = getAuthConfig();
  if (!cfg) return true; // Auth disabled if env vars are blank
  if (!token) return false;

  const parts = token.split("|");
  if (parts.length !== 3) return false;
  const [user, expStr, sig] = parts;
  if (user !== cfg.username) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expected = await hmacSign(`${user}|${expStr}`, getSigningSecret());
  return sig === expected;
}
