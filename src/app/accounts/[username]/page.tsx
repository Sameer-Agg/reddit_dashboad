import Link from "next/link";
import { notFound } from "next/navigation";
import { findAccountIndex, loadAccounts } from "@/lib/store";

export const dynamic = "force-dynamic";

function fmtDate(value: string | number | null | undefined, isEpoch = false): string {
  if (!value) return "—";
  const d = isEpoch ? new Date(Number(value) * 1000) : new Date(String(value));
  if (Number.isNaN(d.getTime())) return "—";
  return isEpoch
    ? d.toLocaleDateString()
    : `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function formatAge(createdUtc: number | null | undefined, redditAge?: string | null): string {
  if (createdUtc) {
    const days = Math.max(0, Math.floor((Date.now() / 1000 - createdUtc) / 86400));
    if (days >= 365) return `${(days / 365).toFixed(1)} years`;
    if (days >= 30) return `${Math.floor(days / 30)} months`;
    return `${days} days`;
  }
  return redditAge || "—";
}

function parseProxyDisplay(proxy?: string) {
  if (!proxy) return { hostPort: "—", username: "—", full: "—" };
  try {
    const u = new URL(proxy);
    return {
      hostPort: `${u.hostname}:${u.port || "80"}`,
      username: u.username || "—",
      full: proxy,
    };
  } catch {
    return { hostPort: proxy, username: "—", full: proxy };
  }
}

export default async function AccountDetailPage(props: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await props.params;
  const decoded = decodeURIComponent(username);
  const accounts = await loadAccounts();
  const idx = findAccountIndex(accounts, decoded);

  if (idx === -1) {
    notFound();
  }

  const acct = accounts[idx];
  const proxy = parseProxyDisplay(acct.proxy);
  const liveStatus = acct.dom_status || acct.reddit_status || "unchecked";
  const badgeClass =
    liveStatus === "locked" || liveStatus === "logged_out"
      ? "badge-suspended"
      : `badge-${liveStatus}`;

  return (
    <div className="container">
      <div className="detail-nav">
        <Link href="/" className="back-link">
          ← Back to Dashboard
        </Link>
      </div>

      <header style={{ marginBottom: 22 }}>
        <div className="brand">
          <div className="logo">{acct.username.slice(0, 1).toUpperCase()}</div>
          <div>
            <h1>u/{acct.username}</h1>
            <div className="acct-url-text">reddit.com/user/{acct.username}</div>
          </div>
        </div>
        <div className="actions">
          <span className={`switch-btn ${acct.is_active ? "switch-on" : "switch-off"}`}>
            {acct.is_active ? "Dashboard: Active" : "Dashboard: Deactivated"}
          </span>
          <span className={`badge ${badgeClass}`}>
            Reddit: {liveStatus.replace("_", " ")}
          </span>
        </div>
      </header>

      <section className="stats">
        <div className="card">
          <div className="stat-label">Total Karma</div>
          <div className="stat-value">{acct.total_karma ?? "—"}</div>
          {(acct.link_karma !== null || acct.comment_karma !== null) && (
            <div className="muted" style={{ marginTop: 4 }}>
              Post: {acct.link_karma ?? "—"} · Comment: {acct.comment_karma ?? "—"}
            </div>
          )}
        </div>
        <div className="card">
          <div className="stat-label">Account Age</div>
          <div className="stat-value">{formatAge(acct.created_utc, acct.reddit_age)}</div>
          <div className="muted" style={{ marginTop: 4 }}>
            Created: {fmtDate(acct.created_utc, true)}
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Batch &amp; Region</div>
          <div className="stat-value" style={{ fontSize: 20 }}>
            {acct.batch || "—"}
          </div>
          <div className="muted" style={{ marginTop: 4 }}>
            Region: {acct.cc ? acct.cc.toUpperCase() : "—"}
          </div>
        </div>
        <div className="card">
          <div className="stat-label">Activities / History</div>
          <div className="stat-value">{acct.history_count ?? "—"}</div>
          <div className="muted" style={{ marginTop: 4 }}>
            Last Update: {fmtDate(acct.dom_updated_at || acct.last_checked, false)}
          </div>
        </div>
      </section>

      <div className="detail-grid">
        <section className="card">
          <h2 className="detail-title">Assigned Proxy</h2>
          <div className="detail-kv">
            <div>
              <div className="muted">Host : Port</div>
              <div className="proxy-host">{proxy.hostPort}</div>
            </div>
            <div>
              <div className="muted">Proxy Username / Session</div>
              <div className="proxy-sess" style={{ fontSize: 12.5 }}>{proxy.username}</div>
            </div>
            <div>
              <div className="muted">Full Proxy URL</div>
              <div className="proxy-sess" style={{ wordBreak: "break-all", whiteSpace: "normal" }}>
                {proxy.full}
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <h2 className="detail-title">Extension &amp; Notes</h2>
          <div className="detail-kv">
            <div>
              <div className="muted">Live Extension Message</div>
              <div>{acct.dom_message || acct.error || "Waiting for browser visit"}</div>
            </div>
            <div>
              <div className="muted">Notes</div>
              <div>{acct.notes || "—"}</div>
            </div>
            <div>
              <div className="muted">Added to Dashboard</div>
              <div>{fmtDate(acct.added_at, false)}</div>
            </div>
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 className="detail-title">
          Joined / Active Communities ({acct.communities?.length ?? 0})
        </h2>
        {acct.communities && acct.communities.length > 0 ? (
          <div className="comm-list" style={{ maxWidth: "none", gap: 8 }}>
            {acct.communities.map((c) => (
              <span key={c} className="comm-tag" style={{ fontSize: 12.5, padding: "5px 10px" }}>
                {c}
              </span>
            ))}
          </div>
        ) : (
          <div className="muted">
            No communities captured yet. Open Reddit in this account&apos;s browser window so the extension reads its joined/active pages.
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 className="detail-title">
          Recent Activities ({acct.recent_activities?.length ?? 0})
        </h2>
        {acct.recent_activities && acct.recent_activities.length > 0 ? (
          <div className="activity-list">
            {acct.recent_activities.map((item, i) => (
              <div key={`${item.subreddit}-${i}`} className="activity-item">
                <div className="actions" style={{ marginBottom: 4 }}>
                  <span className="batch-pill">{item.kind || "post"}</span>
                  {item.subreddit ? <span className="comm-tag">{item.subreddit}</span> : null}
                </div>
                <div>{item.title || "—"}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="muted">
            No recent post/comment items captured yet. Visit the account&apos;s profile page in Chrome to capture its recent activity feed.
          </div>
        )}
      </section>
    </div>
  );
}
