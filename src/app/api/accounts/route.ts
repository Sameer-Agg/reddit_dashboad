import { NextResponse } from "next/server";
import { checkRedditUser, normalizeAccount, type RedditAccount } from "@/lib/reddit";
import { findAccountIndex, hasSupabaseConfig, loadAccounts, saveAccounts } from "@/lib/store";

export async function GET() {
  const accounts = await loadAccounts();
  return NextResponse.json({
    accounts,
    supabase_configured: hasSupabaseConfig(),
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    account?: string;
    proxy?: string;
    cc?: string;
    batch?: string;
    notes?: string;
    is_active?: boolean;
    check_now?: boolean;
  };

  let username = "";
  let profileUrl = "";
  try {
    ({ username, profileUrl } = normalizeAccount(body.account ?? ""));
  } catch (err) {
    return NextResponse.json(
      { detail: err instanceof Error ? err.message : "Invalid account input" },
      { status: 400 }
    );
  }

  const accounts = await loadAccounts();
  if (findAccountIndex(accounts, username) !== -1) {
    return NextResponse.json(
      { detail: `Account "${username}" already exists.` },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  let record: RedditAccount = {
    username,
    profile_url: profileUrl,
    is_active: body.is_active ?? true,
    proxy: (body.proxy ?? "").trim(),
    cc: (body.cc ?? "").trim().toLowerCase(),
    batch: (body.batch ?? "").trim(),
    notes: (body.notes ?? "").trim(),
    reddit_status: "unchecked",
    dom_status: null,
    dom_message: null,
    dom_updated_at: null,
    total_karma: null,
    link_karma: null,
    comment_karma: null,
    created_utc: null,
    last_checked: null,
    error: null,
    added_at: now,
  };

  if (body.check_now === true) {
    const check = await checkRedditUser(username);
    record = { ...record, ...check };
  }

  accounts.push(record);
  await saveAccounts(accounts);
  return NextResponse.json(record, { status: 201 });
}
