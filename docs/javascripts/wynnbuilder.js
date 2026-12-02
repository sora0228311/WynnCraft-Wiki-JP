/* Add a copy control beside verified, explicitly marked build links. */
function initWynnBuilderLinks() {
  document.querySelectorAll("a.wynnbuilder-link").forEach(link => {
    if (link.dataset.copyReady) return;
    let url;
    try { url = new URL(link.href); } catch { return; }
    if (url.protocol !== "https:") return;
    link.dataset.copyReady = "true";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "md-button wynnbuilder-copy";
    button.textContent = "URLをコピー";
    const status = document.createElement("span");
    status.className = "wynnbuilder-copy-status";
    status.setAttribute("role", "status");
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url.href);
        status.textContent = "コピーしました";
      } catch {
        status.textContent = "コピーできませんでした。リンクを長押し、または右クリックしてコピーしてください。";
      }
    });
    link.after(button, status);
  });
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initWynnBuilderLinks);
} else {
  initWynnBuilderLinks();
}
