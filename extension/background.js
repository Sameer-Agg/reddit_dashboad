// Background service worker: forwards read-only DOM status reports to live Vercel dashboard.
chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.type !== "REDDIT_DOM_STATUS") return;

  fetch("https://reddit-dashboad.vercel.app/api/extension/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(msg.payload),
  }).catch(() => {
    // Fail silently if offline.
  });
});
