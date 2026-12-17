// Vibe Gaming ID measurement hook. Cookie-free and off by default.
// To enable: set <meta name="vibegaming-goatcounter" content="https://NAME.goatcounter.com/count">
// on index.html, kreator.html, and review.html. GoatCounter then counts page views
// automatically, and vibegamingTrack() records outbound play clicks as events.
// Event paths: main/<game-id> for third-party games, main-internal/<game-id> for in-house games
// (Pesangon), so creator handoffs are counted separately from our own game.
(() => {
  const rawEndpoint = document.querySelector('meta[name="vibegaming-goatcounter"]')?.content?.trim() || "";
  const endpoint = /^https:\/\/[\w.-]+\/count$/.test(rawEndpoint) ? rawEndpoint : "";
  const maxQueue = 50;
  const queue = [];
  window.vibegamingEvents = [];

  const canCount = () => typeof window.goatcounter?.count === "function";

  function drain() {
    if (!endpoint) return;
    while (queue.length && canCount()) {
      window.goatcounter.count(queue.shift());
    }
  }

  if (endpoint) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://gc.zgo.at/count.js";
    script.dataset.goatcounter = endpoint;
    script.addEventListener("load", drain);
    script.onerror = () => {
      // Analytics failed to load; drop queued events instead of growing forever.
      queue.length = 0;
    };
    document.head.append(script);
  }

  function send(payload) {
    if (!endpoint) return;
    if (canCount()) {
      window.goatcounter.count(payload);
      drain();
      return;
    }
    queue.push(payload);
    if (queue.length > maxQueue) queue.splice(0, queue.length - maxQueue);
  }

  window.vibegamingTrack = (event, data = {}) => {
    const detail = { event, ...data, at: new Date().toISOString() };
    window.vibegamingEvents.push(detail);
    window.dispatchEvent(new CustomEvent("vibegaming:track", { detail }));
    if (!endpoint) return;
    const path = data.game ? `${event}/${data.game}` : event;
    send({ path, title: [data.title, data.source].filter(Boolean).join(" · "), event: true });
  };
})();
