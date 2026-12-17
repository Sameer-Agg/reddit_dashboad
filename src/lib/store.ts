import { promises as fs } from "node:fs";
import path from "node:path";
import type { RedditAccount } from "./reddit";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "accounts.json");

function getSupabaseCreds(): { url: string; key: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  if (!url || !key || url.includes("your-project") || key.includes("your_supabase")) {
    return null;
  }
  return { url, key };
}

export function hasSupabaseConfig(): boolean {
  return getSupabaseCreds() !== null;
}

function sbHeaders(key: string): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
}

export async function loadAccounts(): Promise<RedditAccount[]> {
  const sb = getSupabaseCreds();
  if (sb) {
    try {
      const res = await fetch(`${sb.url}/rest/v1/reddit_accounts?select=*&order=added_at.asc`, {
        headers: sbHeaders(sb.key),
        cache: "no-store",
      });
      if (res.ok) {
        return (await res.json()) as RedditAccount[];
      }
    } catch {
      // Fall back to local JSON if Supabase table isn't created yet
    }
  }

  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RedditAccount[]) : [];
  } catch {
    return [];
  }
}

export async function saveAccounts(accounts: RedditAccount[]): Promise<void> {
  const sb = getSupabaseCreds();
  if (sb) {
    try {
      if (accounts.length > 0) {
        const allKeys = Array.from(new Set(accounts.flatMap((a) => Object.keys(a))));
        const normalized = accounts.map((a) => {
          const obj: Record<string, unknown> = {};
          for (const k of allKeys) obj[k] = (a as unknown as Record<string, unknown>)[k] ?? null;
          return obj;
        });
        const up = await fetch(`${sb.url}/rest/v1/reddit_accounts?on_conflict=username`, {
          method: "POST",
          headers: {
            ...sbHeaders(sb.key),
            Prefer: "resolution=merge-duplicates",
          },
          body: JSON.stringify(normalized),
        });
        if (!up.ok) {
          throw new Error(`Supabase save failed (${up.status})`);
        }
      }
      const existing = await loadAccounts();
      const keep = new Set(accounts.map((a) => a.username.toLowerCase()));
      for (const row of existing) {
        if (!keep.has(row.username.toLowerCase())) {
          await fetch(
            `${sb.url}/rest/v1/reddit_accounts?username=eq.${encodeURIComponent(row.username)}`,
            { method: "DELETE", headers: sbHeaders(sb.key) }
          );
        }
      }
      return;
    } catch {
      // Fall back to local JSON if Supabase table isn't created yet
    }
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(accounts, null, 2) + "\n", "utf-8");
}

export function findAccountIndex(accounts: RedditAccount[], username: string): number {
  const target = username.toLowerCase();
  return accounts.findIndex((a) => a.username.toLowerCase() === target);
}
