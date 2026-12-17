// Vibe Gaming ID measurement hook. Cookie-free and off by default.
// To enable: set <meta name="vibegaming-goatcounter" content="https://NAME.goatcounter.com/count">
// on index.html and kreator.html. GoatCounter then counts page views automatically,
// and vibegamingTrack() records outbound play clicks as events.
// Event paths: main/<game-id> for third-party games, main-internal/<game-id> for in-house games
// (Pesangon), so creator handoffs are counted separately from our own game.
(() => {
  const endpoint = document.querySelector('meta[name="vibegaming-goatcounter"]')?.content.trim();
  const queue = [];
  window.vibegamingEvents = [];

  if (endpoint && /^https:\/\/[\w.-]+\/count$/.test(endpoint)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://gc.zgo.at/count.js";
    script.dataset.goatcounter = endpoint;
    script.addEventListener("load", () => {
      while (queue.length) send(queue.shift());
    });
    document.head.append(script);
  }

  function send(payload) {
    if (window.goatcounter?.count) window.goatcounter.count(payload);
    else if (endpoint) queue.push(payload);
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
