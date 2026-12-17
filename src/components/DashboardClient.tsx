"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { RedditAccount } from "@/lib/reddit";

type FilterType = "all" | "active" | "deactivated" | "flagged";

interface Props {
  initialAccounts: RedditAccount[];
  initialSupabaseConfigured: boolean;
}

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
    if (days >= 365) return `${(days / 365).toFixed(1)}y`;
    if (days >= 30) return `${Math.floor(days / 30)}mo`;
    return `${days}d`;
  }
  return redditAge || "—";
}

function formatProxyShort(proxy?: string): { hostPort: string; session: string; full: string } {
  if (!proxy) return { hostPort: "—", session: "", full: "" };
  try {
    const u = new URL(proxy);
    const user = u.username || "";
    const sess = user.includes("_s_") ? user.split("_s_")[1] : user;
    return {
      hostPort: `${u.hostname}:${u.port || "80"}`,
      session: sess ? `s:${sess}` : "",
      full: proxy,
    };
  } catch {
    return { hostPort: proxy, session: "", full: proxy };
  }
}

export default function DashboardClient({ initialAccounts, initialSupabaseConfigured }: Props) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<RedditAccount[]>(initialAccounts);
  const [supabaseConfigured, setSupabaseConfigured] = useState(initialSupabaseConfigured);
  const [accountInput, setAccountInput] = useState("");
  const [proxyInput, setProxyInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [batchFilter, setBatchFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [busy, setBusy] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [editingAcct, setEditingAcct] = useState<RedditAccount | null>(null);
  const [editProxy, setEditProxy] = useState("");
  const [editBatch, setEditBatch] = useState("");
  const [editCc, setEditCc] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  async function refreshAccounts() {
    const res = await fetch("/api/accounts", { cache: "no-store" });
    const data = await res.json();
    if (res.ok) {
      setAccounts(data.accounts ?? []);
      setSupabaseConfigured(Boolean(data.supabase_configured));
    }
  }

  useEffect(() => {
    const timer = setInterval(() => {
      refreshAccounts().catch(() => {});
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!accountInput.trim() || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: accountInput,
          proxy: proxyInput,
          notes: notesInput,
          is_active: true,
          check_now: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to add account");
      setAccountInput("");
      setProxyInput("");
      setNotesInput("");
      setToastMsg(`Added u/${data.username}`);
      await refreshAccounts();
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : "Error adding account");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(username: string, nextState: boolean) {
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(username)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextState }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Update failed");
      setToastMsg(`u/${username} marked ${nextState ? "Active" : "Deactivated"}`);
      await refreshAccounts();
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : "Error updating account");
    }
  }

  function openEditModal(acct: RedditAccount) {
    setEditingAcct(acct);
    setEditProxy(acct.proxy ?? "");
    setEditBatch(acct.batch ?? "");
    setEditCc(acct.cc ?? "");
    setEditNotes(acct.notes ?? "");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAcct) return;
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(editingAcct.username)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proxy: editProxy,
          batch: editBatch,
          cc: editCc,
          notes: editNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Save failed");
      setEditingAcct(null);
      setToastMsg(`Updated u/${data.username}`);
      await refreshAccounts();
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : "Error saving changes");
    }
  }

  async function handleRemove(username: string) {
    if (!window.confirm(`Remove u/${username} from the dashboard?`)) return;
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(username)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Delete failed");
      setToastMsg(`Removed u/${username}`);
      await refreshAccounts();
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : "Error removing account");
    }
  }

  async function handleBulkImport() {
    const items = bulkText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!items.length) return;
    try {
      const res = await fetch("/api/accounts/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, is_active: true, check_now: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Bulk import failed");
      setBulkOpen(false);
      setBulkText("");
      setToastMsg(`Added ${data.added.length}, skipped ${data.skipped.length}`);
      await refreshAccounts();
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : "Bulk import error");
    }
  }

  const batchOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of accounts) {
      if (a.batch) set.add(a.batch);
    }
    return Array.from(set);
  }, [accounts]);

  const stats = useMemo(() => {
    const total = accounts.length;
    const active = accounts.filter((a) => a.is_active).length;
    const deactivated = total - active;
    const flagged = accounts.filter(
      (a) =>
        ["suspended", "not_found"].includes(a.reddit_status) ||
        ["locked", "suspended", "blocked", "not_found"].includes(a.dom_status ?? "")
    ).length;
    return { total, active, deactivated, flagged };
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (filter === "active" && !a.is_active) return false;
      if (filter === "deactivated" && a.is_active) return false;
      if (
        filter === "flagged" &&
        !["suspended", "not_found"].includes(a.reddit_status) &&
        !["locked", "suspended", "blocked", "not_found"].includes(a.dom_status ?? "")
      ) {
        return false;
      }
      if (batchFilter !== "all" && (a.batch || "") !== batchFilter) return false;
      if (q) {
        const hay = `${a.username} ${a.notes || ""} ${a.batch || ""} ${a.cc || ""} ${a.proxy || ""} ${a.profile_url}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, filter, batchFilter, search]);

  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedAccounts = useMemo(() => {
    if (pageSize === 0) return filtered;
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, pageSize, safePage]);

  useEffect(() => {
    setPage(1);
  }, [search, filter, batchFilter, pageSize]);

  const startIdx = filtered.length === 0 ? 0 : pageSize === 0 ? 1 : (safePage - 1) * pageSize + 1;
  const endIdx = pageSize === 0 ? filtered.length : Math.min(safePage * pageSize, filtered.length);

  return (
    <div className="container">
      <header>
        <div className="brand">
          <div className="logo">R</div>
          <div>
            <h1>Reddit Account Detector</h1>
            <div className="sub">Accounts, assigned proxies, active/deactivated status &amp; live extension DOM monitor</div>
          </div>
        </div>
        <div className="actions">
          <div className={`oauth-pill ${supabaseConfigured ? "ok" : ""}`}>
            {supabaseConfigured ? "Supabase Backend Connected" : "Local JSON (Add Supabase in .env)"}
          </div>
          <button
            type="button"
            className="btn-sm"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              router.push("/login");
              router.refresh();
            }}
          >
            Sign Out
          </button>
        </div>
      </header>

      <section className="stats">
        <div className="card">
          <div className="stat-label">Total Accounts</div>
          <div className="stat-value">{stats.total}</div>
        </div>
        <div className="card">
          <div className="stat-label">Dashboard Active</div>
          <div className="stat-value" style={{ color: "var(--green)" }}>{stats.active}</div>
        </div>
        <div className="card">
          <div className="stat-label">Deactivated</div>
          <div className="stat-value" style={{ color: "var(--slate)" }}>{stats.deactivated}</div>
        </div>
        <div className="card">
          <div className="stat-label">Flagged / Locked / Banned</div>
          <div className="stat-value" style={{ color: "var(--red)" }}>{stats.flagged}</div>
        </div>
      </section>

      <section className="card">
        <form onSubmit={handleAdd} className="add-form">
          <input
            className="grow"
            type="text"
            value={accountInput}
            onChange={(e) => setAccountInput(e.target.value)}
            placeholder="Username or Profile URL (e.g. Cravask)"
            required
          />
          <input
            className="notes-input"
            type="text"
            value={proxyInput}
            onChange={(e) => setProxyInput(e.target.value)}
            placeholder="Proxy URL (optional: http://user:pass@host:port)"
          />
          <input
            className="notes-input"
            type="text"
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="Notes / tag (optional)"
          />
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "Adding..." : "+ Add Account"}
          </button>
          <button type="button" onClick={() => setBulkOpen(true)}>
            Bulk Import
          </button>
        </form>
      </section>

      <div className="toolbar">
        <div className="filter-group">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search username, proxy, region..."
            style={{ minWidth: 210 }}
          />
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            aria-label="Filter by batch"
          >
            <option value="all">All Batches ({accounts.length})</option>
            {batchOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          {(
            [
              ["all", "All"],
              ["active", "Active"],
              ["deactivated", "Deactivated"],
              ["flagged", "Locked / Banned"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip ${filter === key ? "active" : ""}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="actions">
          <button type="button" onClick={refreshAccounts}>
            Refresh
          </button>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Batch</th>
              <th>Assigned Proxy</th>
              <th>Dashboard</th>
              <th>Reddit / DOM Status</th>
              <th>Karma / Age</th>
              <th>Active In / History</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pagedAccounts.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted" style={{ textAlign: "center", padding: 28 }}>
                  No matching accounts.
                </td>
              </tr>
            ) : (
              pagedAccounts.map((a) => {
                const p = formatProxyShort(a.proxy);
                const liveStatus = a.dom_status || a.reddit_status || "unchecked";
                const badgeClass =
                  liveStatus === "locked" || liveStatus === "logged_out"
                    ? "badge-suspended"
                    : `badge-${liveStatus}`;
                return (
                  <tr key={a.username} className={a.is_active ? "" : "row-deactivated"}>
                    <td>
                      <Link href={`/accounts/${encodeURIComponent(a.username)}`} className="acct-link">
                        u/{a.username}
                      </Link>
                      <br />
                      <span className="acct-url-text">reddit.com/user/{a.username}</span>
                    </td>
                    <td>
                      <span className="batch-pill">
                        <span>{a.batch || "—"}</span>
                        {a.cc ? <span className="cc-tag">{a.cc}</span> : null}
                      </span>
                    </td>
                    <td title={p.full}>
                      <div className="proxy-host">{p.hostPort}</div>
                      {p.session ? <div className="proxy-sess">{p.session}</div> : null}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`switch-btn ${a.is_active ? "switch-on" : "switch-off"}`}
                        onClick={() => handleToggleActive(a.username, !a.is_active)}
                      >
                        {a.is_active ? "Active" : "Deactivated"}
                      </button>
                    </td>
                    <td>
                      <span className={`badge ${badgeClass}`}>
                        {liveStatus.replace("_", " ")}
                      </span>
                      {a.dom_message ? (
                        <div className="muted" style={{ marginTop: 3 }}>{a.dom_message}</div>
                      ) : a.error ? (
                        <div className="muted" style={{ marginTop: 3 }}>{a.error}</div>
                      ) : null}
                      {a.dom_updated_at || a.last_checked ? (
                        <div className="muted" style={{ marginTop: 2 }}>
                          {fmtDate(a.dom_updated_at || a.last_checked, false)}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <div>{a.total_karma ?? "—"}</div>
                      <div className="muted">Age: {formatAge(a.created_utc, a.reddit_age)}</div>
                    </td>
                    <td>
                      {a.communities && a.communities.length > 0 ? (
                        <div className="comm-list">
                          {a.communities.slice(0, 4).map((c) => (
                            <span key={c} className="comm-tag">{c}</span>
                          ))}
                          {a.communities.length > 4 ? (
                            <span className="muted">+{a.communities.length - 4}</span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="muted">{a.notes || "—"}</span>
                      )}
                      {typeof a.history_count === "number" ? (
                        <div className="muted" style={{ marginTop: 3 }}>{a.history_count} recent items</div>
                      ) : null}
                    </td>
                    <td>
                      <div className="actions">
                        <button type="button" className="btn-sm" onClick={() => openEditModal(a)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() => handleRemove(a.username)}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile / Tablet Responsive Cards */}
      <div className="mobile-cards">
        {pagedAccounts.length === 0 ? (
          <div className="card muted" style={{ textAlign: "center", padding: 28 }}>
            No matching accounts.
          </div>
        ) : (
          pagedAccounts.map((a) => {
            const p = formatProxyShort(a.proxy);
            const liveStatus = a.dom_status || a.reddit_status || "unchecked";
            const badgeClass =
              liveStatus === "locked" || liveStatus === "logged_out"
                ? "badge-suspended"
                : `badge-${liveStatus}`;
            return (
              <div key={a.username} className={`m-card ${a.is_active ? "" : "row-deactivated"}`}>
                <div className="m-top">
                  <div>
                    <Link href={`/accounts/${encodeURIComponent(a.username)}`} className="acct-link">
                      u/{a.username}
                    </Link>
                    <br />
                    <span className="acct-url-text">reddit.com/user/{a.username}</span>
                  </div>
                  <button
                    type="button"
                    className={`switch-btn ${a.is_active ? "switch-on" : "switch-off"}`}
                    onClick={() => handleToggleActive(a.username, !a.is_active)}
                  >
                    {a.is_active ? "Active" : "Deactivated"}
                  </button>
                </div>

                <div className="m-meta">
                  <div>
                    <div className="muted">Batch / Region</div>
                    <div>
                      {a.batch || "—"} {a.cc ? `(${a.cc.toUpperCase()})` : ""}
                    </div>
                  </div>
                  <div>
                    <div className="muted">Karma / Age</div>
                    <div>{a.total_karma ?? "—"} · {formatAge(a.created_utc, a.reddit_age)}</div>
                  </div>
                  <div>
                    <div className="muted">Assigned Proxy</div>
                    <div className="proxy-host">{p.hostPort}</div>
                    {p.session ? <div className="proxy-sess">{p.session}</div> : null}
                  </div>
                  <div>
                    <div className="muted">Live Status</div>
                    <span className={`badge ${badgeClass}`}>{liveStatus.replace("_", " ")}</span>
                  </div>
                </div>
                {a.communities && a.communities.length > 0 ? (
                  <div className="comm-list">
                    {a.communities.slice(0, 5).map((c) => (
                      <span key={c} className="comm-tag">{c}</span>
                    ))}
                  </div>
                ) : null}

                <div className="m-actions">
                  <button type="button" className="btn-sm" onClick={() => openEditModal(a)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn-sm btn-danger"
                    onClick={() => handleRemove(a.username)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination Bar */}
      <div className="pagination-bar">
        <div className="muted">
          Showing {startIdx}–{endIdx} of {filtered.length} account(s)
        </div>
        <div className="page-controls">
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            aria-label="Rows per page"
          >
            <option value={10}>10 / page</option>
            <option value={20}>20 / page</option>
            <option value={50}>50 / page</option>
            <option value={0}>All</option>
          </select>
          <button
            type="button"
            className="page-btn"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Prev
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
            <button
              key={num}
              type="button"
              className={`page-btn ${num === safePage ? "active" : ""}`}
              onClick={() => setPage(num)}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            className="page-btn"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      </div>

      {editingAcct ? (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={handleSaveEdit}>
            <h2>Edit u/{editingAcct.username}</h2>
            <div className="muted" style={{ marginBottom: 12 }}>
              Manually update proxy, batch, region, or notes.
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              <label className="muted">
                Proxy URL
                <input
                  type="text"
                  style={{ width: "100%", marginTop: 4 }}
                  value={editProxy}
                  onChange={(e) => setEditProxy(e.target.value)}
                  placeholder="http://user:pass@host:port"
                />
              </label>
              <label className="muted">
                Batch
                <input
                  type="text"
                  style={{ width: "100%", marginTop: 4 }}
                  value={editBatch}
                  onChange={(e) => setEditBatch(e.target.value)}
                />
              </label>
              <label className="muted">
                Region (cc)
                <input
                  type="text"
                  style={{ width: "100%", marginTop: 4 }}
                  value={editCc}
                  onChange={(e) => setEditCc(e.target.value)}
                  placeholder="ca, gb, de, fr, be, us"
                />
              </label>
              <label className="muted">
                Notes
                <input
                  type="text"
                  style={{ width: "100%", marginTop: 4 }}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </label>
            </div>
            <div className="modal-actions" style={{ marginTop: 14 }}>
              <button type="button" onClick={() => setEditingAcct(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {bulkOpen ? (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Bulk Import Reddit Accounts</h2>
            <div className="muted">Paste usernames or profile URLs, one per line.</div>
            <textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Cravask\nhttps://www.reddit.com/user/CrispyLeaf\nFaludaLover"}
            />
            <div className="modal-actions">
              <button type="button" onClick={() => setBulkOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn-primary" onClick={handleBulkImport}>
                Import Accounts
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {toastMsg ? <div className="toast">{toastMsg}</div> : null}
    </div>
  );
}
