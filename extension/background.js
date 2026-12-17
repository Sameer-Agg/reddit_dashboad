// Background service worker: forwards read-only DOM status reports to local Next.js dashboard.
chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.type !== "REDDIT_DOM_STATUS") return;

  fetch("http://127.0.0.1:3000/api/extension/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(msg.payload),
  }).catch(() => {
    // Dashboard server may not be running; fail silently.
  });
});
