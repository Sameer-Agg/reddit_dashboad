import { NextResponse } from "next/server";
import type { RedditAccount, RedditStatus } from "@/lib/reddit";
import { findAccountIndex, loadAccounts, saveAccounts } from "@/lib/store";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    username?: string | null;
    dom_status?: string;
    dom_message?: string;
    total_karma?: number | null;
    history_count?: number | null;
    communities?: string[];
    recent_activities?: Array<{ title: string; subreddit: string; kind?: string }>;
    reddit_age?: string | null;
    page_url?: string;
  };

  const username = (body.username ?? "").trim();
  if (!username) {
    return NextResponse.json({ ok: false, reason: "no_username" }, { status: 200 });
  }

  const accounts = await loadAccounts();
  let idx = findAccountIndex(accounts, username);
  const now = new Date().toISOString();

  // Auto-add account if it isn't in the dashboard yet
  if (idx === -1) {
    const initialStatus: RedditStatus =
      body.dom_status === "suspended"
        ? "suspended"
        : body.dom_status === "not_found"
        ? "not_found"
        : body.dom_status === "active"
        ? "active"
        : "unchecked";

    const created: RedditAccount = {
      username,
      profile_url: `https://www.reddit.com/user/${username}`,
      is_active: true,
      proxy: "",
      cc: "",
      batch: "Extension Auto-Added",
      notes: "Added automatically by extension",
      reddit_status: initialStatus,
      dom_status: body.dom_status ?? "unknown",
      dom_message: body.dom_message ?? "",
      dom_updated_at: now,
      total_karma: typeof body.total_karma === "number" ? body.total_karma : null,
      link_karma: null,
      comment_karma: null,
      created_utc: null,
      reddit_age: typeof body.reddit_age === "string" ? body.reddit_age.trim() : null,
      communities: Array.isArray(body.communities) ? body.communities.slice(0, 15) : [],
      recent_activities: Array.isArray(body.recent_activities) ? body.recent_activities.slice(0, 10) : [],
      history_count: typeof body.history_count === "number" ? body.history_count : null,
      last_checked: now,
      error: null,
      added_at: now,
    };
    accounts.push(created);
    await saveAccounts(accounts);
    return NextResponse.json({ ok: true, added: true, username: created.username, dom_status: created.dom_status });
  }

  accounts[idx].dom_status = body.dom_status ?? "unknown";
  accounts[idx].dom_message = body.dom_message ?? "";
  accounts[idx].dom_updated_at = now;

  if (typeof body.total_karma === "number") {
    accounts[idx].total_karma = body.total_karma;
  }
  if (typeof body.history_count === "number") {
    accounts[idx].history_count = body.history_count;
  }
  if (Array.isArray(body.communities) && body.communities.length > 0) {
    accounts[idx].communities = body.communities.slice(0, 15);
  }
  if (Array.isArray(body.recent_activities) && body.recent_activities.length > 0) {
    accounts[idx].recent_activities = body.recent_activities.slice(0, 10);
  }
  if (typeof body.reddit_age === "string" && body.reddit_age.trim()) {
    accounts[idx].reddit_age = body.reddit_age.trim();
  }

  if (body.dom_status === "suspended") {
    accounts[idx].reddit_status = "suspended";
    accounts[idx].error = body.dom_message ?? "Suspended (detected by extension)";
    accounts[idx].last_checked = now;
  } else if (body.dom_status === "not_found") {
    accounts[idx].reddit_status = "not_found";
    accounts[idx].error = body.dom_message ?? "Not found (detected by extension)";
    accounts[idx].last_checked = now;
  } else if (body.dom_status === "locked") {
    accounts[idx].error = body.dom_message ?? "Security lock (detected by extension)";
    accounts[idx].last_checked = now;
  } else if (body.dom_status === "active") {
    accounts[idx].reddit_status = "active";
    accounts[idx].error = null;
    accounts[idx].last_checked = now;
  }

  await saveAccounts(accounts);
  return NextResponse.json({ ok: true, username: accounts[idx].username, dom_status: accounts[idx].dom_status });
}
