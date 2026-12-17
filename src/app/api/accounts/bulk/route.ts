import { NextResponse } from "next/server";
import { checkRedditUser, normalizeAccount, type RedditAccount } from "@/lib/reddit";
import { findAccountIndex, loadAccounts, saveAccounts } from "@/lib/store";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    items?: string[];
    is_active?: boolean;
    check_now?: boolean;
  };

  const items = Array.isArray(body.items) ? body.items : [];
  const accounts = await loadAccounts();
  const added: string[] = [];
  const skipped: Array<{ input: string; reason: string }> = [];
  const now = new Date().toISOString();

  for (const rawItem of items) {
    const raw = (rawItem ?? "").trim();
    if (!raw) continue;

    let username = "";
    let profileUrl = "";
    try {
      ({ username, profileUrl } = normalizeAccount(raw));
    } catch (err) {
      skipped.push({
        input: raw,
        reason: err instanceof Error ? err.message : "Invalid input",
      });
      continue;
    }

    if (findAccountIndex(accounts, username) !== -1) {
      skipped.push({ input: raw, reason: "Already exists" });
      continue;
    }

    let record: RedditAccount = {
      username,
      profile_url: profileUrl,
      is_active: body.is_active ?? true,
      notes: "",
      reddit_status: "unchecked",
      total_karma: null,
      link_karma: null,
      comment_karma: null,
      created_utc: null,
      last_checked: null,
      error: null,
      added_at: now,
    };

    if (body.check_now) {
      const check = await checkRedditUser(username);
      record = { ...record, ...check };
    }

    accounts.push(record);
    added.push(username);
  }

  await saveAccounts(accounts);
  return NextResponse.json({ added, skipped });
}
