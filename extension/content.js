// Read-only content script: inspects loaded Reddit DOM (including Shadow DOM) without modifying anything.
(() => {
  let lastKey = "";

  function queryDeep(root, selector, out = []) {
    if (!root) return out;
    const nodes = root.querySelectorAll ? root.querySelectorAll(selector) : [];
    for (const n of nodes) out.push(n);
    const all = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const el of all) {
      if (el.shadowRoot) queryDeep(el.shadowRoot, selector, out);
    }
    return out;
  }

  function collectDeepText(root, chunks = []) {
    if (!root) return chunks;
    if (root.body && root.body.innerText) {
      chunks.push(root.body.innerText);
    } else if (root.host && root.host.innerText) {
      chunks.push(root.host.innerText);
    }
    const all = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const el of all) {
      if (el.shadowRoot) collectDeepText(el.shadowRoot, chunks);
    }
    return chunks;
  }

  function detectUsername() {
    // 1. Check Reddit app shell / header shadow DOM (never feed posts or ads)
    const app = document.querySelector("shreddit-app");
    const appUser = app && (app.getAttribute("user-name") || app.getAttribute("username"));
    if (appUser && /^[A-Za-z0-9_-]{3,20}$/.test(appUser)) {
      return appUser;
    }

    const headerRoots = document.querySelectorAll(
      "shreddit-header, reddit-header-large, reddit-header-small, header, #header"
    );
    for (const hr of headerRoots) {
      const links = queryDeep(hr, 'a[href*="/user/"]');
      for (const a of links) {
        const href = a.getAttribute("href") || "";
        const m = href.match(/\/user\/([A-Za-z0-9_-]{3,20})(?:\/|$|\?)/);
        if (m && !["me", "anonymous"].includes(m[1].toLowerCase())) {
          return m[1];
        }
      }
      if (hr.shadowRoot) {
        const shadowLinks = queryDeep(hr.shadowRoot, 'a[href*="/user/"]');
        for (const a of shadowLinks) {
          const href = a.getAttribute("href") || "";
          const m = href.match(/\/user\/([A-Za-z0-9_-]{3,20})(?:\/|$|\?)/);
          if (m && !["me", "anonymous"].includes(m[1].toLowerCase())) {
            return m[1];
          }
        }
      }
    }

    // 2. Own profile page (/user/<name> or SPA view with "Customize your profile")
    const urlMatch = window.location.pathname.match(/^\/user\/([A-Za-z0-9_-]{3,20})/);
    const pageText = collectDeepText(document).join("\n").slice(0, 6000);
    if (urlMatch && !["me", "anonymous"].includes(urlMatch[1].toLowerCase())) {
      if (pageText.includes("Customize your profile") || pageText.includes("Create Post")) {
        return urlMatch[1];
      }
    }
    if (pageText.includes("Customize your profile")) {
      const uMatch = pageText.match(/\bu\/([A-Za-z0-9_-]{3,20})\b/);
      if (uMatch && !["me", "anonymous"].includes(uMatch[1].toLowerCase())) {
        return uMatch[1];
      }
    }
    return "";
  }

  function detectCommunities() {
    const subs = new Set();
    const links = queryDeep(document, 'a[href*="/r/"]');
    for (const a of links) {
      const href = a.getAttribute("href") || "";
      const m = href.match(/\/r\/([A-Za-z0-9_]{2,24})(?:\/|$|\?)/);
      if (!m) continue;
      const name = m[1];
      if (["popular", "all", "mod", "random", "explore"].includes(name.toLowerCase())) continue;
      subs.add(`r/${name}`);
      if (subs.size >= 15) break;
    }
    return Array.from(subs);
  }

  function parseNumber(raw) {
    if (!raw) return null;
    const s = raw.replace(/,/g, "").trim().toUpperCase();
    const m = s.match(/^([\d.]+)\s*([KM])?$/);
    if (!m) return null;
    const n = parseFloat(m[1]);
    if (Number.isNaN(n)) return null;
    if (m[2] === "K") return Math.round(n * 1000);
    if (m[2] === "M") return Math.round(n * 1000000);
    return Math.round(n);
  }

  function detectKarma(text) {
    const m = text.match(/([\d,.]+\s*[KM]?)\s+Karma\b/i);
    return m ? parseNumber(m[1]) : null;
  }

  function detectContributions(text) {
    const m = text.match(/([\d,.]+\s*[KM]?)\s+Contributions\b/i);
    if (m) return parseNumber(m[1]);
    const items = queryDeep(document, "shreddit-post, shreddit-profile-comment");
    return items.length > 0 ? items.length : null;
  }

  function detectAge(text) {
    const m = text.match(/(\d+\s*[ydmwj](?:ears?|rs?|ahre|o|onths?|ois|ks?|ays?)?)\s+(?:Reddit[\s-]+Age|Reddit-Alter|Âge\s+(?:sur\s+)?Reddit)/i);
    return m ? m[1].trim() : null;
  }

  function detectActivities() {
    const out = [];
    const nodes = queryDeep(document, "shreddit-post, shreddit-profile-comment");
    for (const el of nodes) {
      const sub =
        el.getAttribute("subreddit-prefixed-name") ||
        el.getAttribute("subreddit-name") ||
        "";
      const title =
        el.getAttribute("post-title") ||
        (el.innerText || "").split("\n").map((s) => s.trim()).find((s) => s.length > 10) ||
        "";
      if (!title && !sub) continue;
      out.push({
        title: title.slice(0, 140),
        subreddit: sub ? (sub.startsWith("r/") ? sub : `r/${sub}`) : "",
        kind: el.tagName.toLowerCase().includes("comment") ? "comment" : "post",
      });
      if (out.length >= 10) break;
    }
    return out;
  }

  function inspectDom() {
    const fullText = collectDeepText(document).join("\n");
    const low = fullText.slice(0, 12000).toLowerCase();
    const username = detectUsername();

    let status = "unknown";
    let message = "";

    if (
      low.includes("we've locked your account") ||
      low.includes("locked your account after detecting some unusual activity")
    ) {
      status = "locked";
      message = "Security lock banner detected (Reset Password required)";
    } else if (
      low.includes("this account has been suspended") ||
      low.includes("account has been permanently banned") ||
      low.includes("your account has been suspended")
    ) {
      status = "suspended";
      message = "Account suspended / permanently banned banner detected";
    } else if (low.includes("whoa there") || low.includes("network policy")) {
      status = "blocked";
      message = "Reddit network-policy block page";
    } else if (
      low.includes("nobody on reddit goes by that name") ||
      low.includes("page not found")
    ) {
      status = "not_found";
      message = "Profile page not found / deleted";
    } else if (username) {
      status = "active";
      message = "Logged in (DOM OK)";
    } else if (low.includes("log in")) {
      status = "logged_out";
      message = "Logged out (no active session in header)";
    }

    if (!username && status === "unknown") return;

    const communities = detectCommunities();
    const redditAge = detectAge(fullText);
    const totalKarma = detectKarma(fullText);
    const historyCount = detectContributions(fullText);
    const recentActivities = detectActivities();

    const key = [
      username,
      status,
      message,
      totalKarma ?? "",
      redditAge ?? "",
      historyCount ?? "",
      communities.join(","),
      recentActivities.length,
    ].join("|");
    if (key === lastKey) return;
    lastKey = key;

    chrome.runtime.sendMessage({
      type: "REDDIT_DOM_STATUS",
      payload: {
        username: username || null,
        dom_status: status,
        dom_message: message,
        total_karma: totalKarma,
        reddit_age: redditAge,
        history_count: historyCount,
        communities,
        recent_activities: recentActivities,
        page_url: window.location.href,
      },
    });
  }

  setTimeout(inspectDom, 2500);
  setInterval(inspectDom, 5000);
})();
