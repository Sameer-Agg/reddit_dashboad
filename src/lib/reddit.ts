export type RedditStatus =
  | "unchecked"
  | "active"
  | "suspended"
  | "not_found"
  | "blocked"
  | "rate_limited"
  | "error";

export interface RedditAccount {
  username: string;
  profile_url: string;
  is_active: boolean;
  proxy?: string;
  cc?: string;
  batch?: string;
  notes: string;
  reddit_status: RedditStatus;
  dom_status?: string | null;
  dom_message?: string | null;
  dom_updated_at?: string | null;
  total_karma: number | null;
  link_karma: number | null;
  comment_karma: number | null;
  created_utc: number | null;
  reddit_age?: string | null;
  communities?: string[];
  history_count?: number | null;
  recent_activities?: Array<{ title: string; subreddit: string; kind?: string }>;
  last_checked: string | null;
  error: string | null;
  added_at: string;
}

export interface CheckResult {
  reddit_status: RedditStatus;
  total_karma?: number | null;
  link_karma?: number | null;
  comment_karma?: number | null;
  created_utc?: number | null;
  reddit_age?: string | null;
  communities?: string[];
  history_count?: number | null;
  error: string | null;
  last_checked: string;
}

const DEFAULT_USER_AGENT = "reddit-account-detector/1.0 (by /u/account_detector)";

export function normalizeAccount(rawInput: string): { username: string; profileUrl: string } {
  const text = rawInput.trim();
  if (!text) {
    throw new Error("Username or profile URL cannot be empty.");
  }

  let username = "";
  if (text.includes("://") || text.startsWith("reddit.com") || text.startsWith("www.reddit.com")) {
    const urlStr = text.includes("://") ? text : `https://${text}`;
    const parsed = new URL(urlStr);
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2 && (parts[0].toLowerCase() === "u" || parts[0].toLowerCase() === "user")) {
      username = parts[1];
    } else if (parts.length === 1) {
      username = parts[0];
    } else {
      throw new Error(`Could not extract Reddit username from URL: ${rawInput}`);
    }
  } else {
    username = text.replace(/^@+/, "").replace(/^\/+|\/+$/g, "");
    if (username.toLowerCase().startsWith("u/")) {
      username = username.slice(2);
    } else if (username.toLowerCase().startsWith("user/")) {
      username = username.slice(5);
    }
  }

  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) {
    throw new Error(`Invalid Reddit username: "${username}"`);
  }

  return {
    username,
    profileUrl: `https://www.reddit.com/user/${username}`,
  };
}

export async function checkRedditUser(username: string): Promise<CheckResult> {
  const checkedAt = new Date().toISOString();
  const url = `https://www.reddit.com/user/${encodeURIComponent(username)}/about.json`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": DEFAULT_USER_AGENT },
      cache: "no-store",
    });
  } catch (err) {
    return {
      reddit_status: "error",
      error: err instanceof Error ? err.message : "Network error",
      last_checked: checkedAt,
    };
  }

  if (res.status === 404) {
    return {
      reddit_status: "not_found",
      error: "Account does not exist or was deleted (404)",
      last_checked: checkedAt,
    };
  }
  if (res.status === 403) {
    return {
      reddit_status: "blocked",
      error: "Reddit returned 403 (add OAuth creds in .env)",
      last_checked: checkedAt,
    };
  }
  if (res.status === 429) {
    return {
      reddit_status: "rate_limited",
      error: "Rate limited by Reddit (429) — add OAuth creds in .env",
      last_checked: checkedAt,
    };
  }
  if (!res.ok) {
    return {
      reddit_status: "error",
      error: `HTTP ${res.status}`,
      last_checked: checkedAt,
    };
  }

  try {
    const json = (await res.json()) as {
      data?: {
        is_suspended?: boolean;
        total_karma?: number;
        link_karma?: number;
        comment_karma?: number;
        created_utc?: number;
      };
    };
    const data = json.data ?? {};
    let communities: string[] = [];
    let historyCount: number | null = null;

    if (!data.is_suspended) {
      try {
        const ovRes = await fetch(
          `https://www.reddit.com/user/${encodeURIComponent(username)}/overview.json?limit=25`,
          { headers: { "User-Agent": DEFAULT_USER_AGENT }, cache: "no-store" }
        );
        if (ovRes.ok) {
          const ovJson = (await ovRes.json()) as {
            data?: { children?: Array<{ data?: { subreddit?: string } }> };
          };
          const children = ovJson.data?.children ?? [];
          historyCount = children.length;
          const subs = new Set<string>();
          for (const child of children) {
            const sub = child.data?.subreddit;
            if (sub && !sub.toLowerCase().startsWith("u_")) {
              subs.add(`r/${sub}`);
            }
          }
          communities = Array.from(subs).slice(0, 12);
        }
      } catch {
        // Optional overview fetch failed; keep primary about.json result
      }
    }

    return {
      reddit_status: data.is_suspended ? "suspended" : "active",
      total_karma: data.total_karma ?? null,
      link_karma: data.link_karma ?? null,
      comment_karma: data.comment_karma ?? null,
      created_utc: data.created_utc ?? null,
      communities,
      history_count: historyCount,
      error: null,
      last_checked: checkedAt,
    };
  } catch {
    return {
      reddit_status: "error",
      error: "Invalid JSON response from Reddit",
      last_checked: checkedAt,
    };
  }
}
