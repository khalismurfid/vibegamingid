const status = document.querySelector("#review-status");
const content = document.querySelector("#review-content");
const lightbox = document.querySelector("#review-lightbox");
const lightboxImage = document.querySelector("#lightbox-image");
const lightboxCaption = document.querySelector("#lightbox-caption");
const lightboxClose = document.querySelector("#lightbox-close");
const requestedSlug = new URLSearchParams(location.search).get("game")?.trim() || "";

const mobileLabels = {
  false: ["Enaknya di laptop", "tag-desktop"],
  null: ["Belum dicek di HP", "tag-unknown"]
};

const ICONS = {
  arrowUpRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.1 0l2.4-2.4a5 5 0 0 0-7.1-7.1l-1.4 1.4"/><path d="M14 11a5 5 0 0 0-7.1 0L4.5 13.4a5 5 0 0 0 7.1 7.1l1.4-1.4"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 13 4 4L19 7"/></svg>',
  cross: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>',
  laptop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 20h20"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/></svg>'
};

let lastLightboxTrigger = null;

function make(tag, className = "", text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = text;
  return node;
}

function iconSpan(name) {
  const span = make("span", "icon");
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = ICONS[name] || "";
  return span;
}

function safeUrl(value) {
  if (!value || typeof value !== "string") return null;
  try {
    const url = new URL(value, document.baseURI);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function textOf(value) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map((item) => textOf(item)).filter(Boolean).join(" ");
  return "";
}

function listOf(value) {
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") return textOf(item.text || item.label || item.title || item.value);
      return "";
    }).filter(Boolean);
  }
  if (typeof value === "string") {
    return value.split(/\n+/)
      .map((line) => line.replace(/^[-•*]\s*/, "").trim())
      .filter(Boolean);
  }
  return [];
}

function deviceText(value) {
  if (typeof value === "boolean") return value ? "Bisa dimainkan" : "Kurang nyaman";
  return textOf(value);
}

function tag(container, label, className = "") {
  const element = make("span", `tag ${className}`.trim(), label);
  container.append(element);
}

function normalizeReviews(payload) {
  if (!payload || typeof payload !== "object") return {};
  if (Array.isArray(payload)) {
    return Object.fromEntries(payload
      .filter((entry) => entry && typeof entry === "object" && (entry.slug || entry.id))
      .map((entry) => [entry.slug || entry.id, entry]));
  }
  if (payload.reviews && typeof payload.reviews === "object" && !Array.isArray(payload.reviews)) {
    return payload.reviews;
  }
  return payload;
}

async function fetchJson(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function track(game, source) {
  window.vibegamingTrack?.(game.inHouse ? "main-internal" : "main", {
    game: game.id || game.slug,
    title: game.title,
    source
  });
}

function reviewShareUrl(slug) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  if (slug) url.searchParams.set("game", slug);
  return url.href;
}

async function shareReview(game, shareLabel) {
  const slug = game.slug || game.id || requestedSlug;
  const url = reviewShareUrl(slug);
  const defaultLabel = "Bagikan ulasan";
  window.vibegamingTrack?.("bagikan", { game: game.id || slug, title: game.title, source: "review" });
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({
        title: `${game.title} — Ulasan Vibe Gaming ID`,
        text: `Review ${game.title} di Vibe Gaming ID`,
        url
      });
      return;
    }
    await navigator.clipboard.writeText(url);
    shareLabel.textContent = "Link disalin";
  } catch (error) {
    if (error?.name === "AbortError") return;
    window.prompt("Salin link review ini:", url);
  }
  setTimeout(() => { shareLabel.textContent = defaultLabel; }, 2000);
}

function finishLightboxClose() {
  document.body.classList.remove("lightbox-open");
  lightboxImage?.removeAttribute("src");
  if (lightboxCaption) lightboxCaption.textContent = "";
  const trigger = lastLightboxTrigger;
  lastLightboxTrigger = null;
  if (trigger && document.contains(trigger)) {
    trigger.focus({ preventScroll: true });
  }
}

function openLightbox(shot, trigger) {
  if (!lightbox || !lightboxImage) return;
  lastLightboxTrigger = trigger || document.activeElement;
  lightboxImage.src = shot.src;
  lightboxImage.alt = shot.caption || "";
  if (lightboxCaption) lightboxCaption.textContent = shot.caption || "";
  document.body.classList.add("lightbox-open");
  if (typeof lightbox.showModal === "function") {
    if (!lightbox.open) lightbox.showModal();
  } else {
    lightbox.setAttribute("open", "");
  }
  lightboxClose?.focus({ preventScroll: true });
}

function closeLightbox() {
  if (!lightbox || !lightbox.open) return;
  if (typeof lightbox.close === "function") {
    lightbox.close();
  } else {
    lightbox.removeAttribute("open");
    finishLightboxClose();
  }
}

function setupLightbox() {
  if (!lightbox) return;
  lightboxClose?.addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  lightbox.addEventListener("close", finishLightboxClose);
}

function creatorCredit(game) {
  const wrap = make("div", "review-credit");
  wrap.append(make("span", "review-credit-label", "Kreator"));
  const handle = typeof game.creatorThreads === "string"
    ? game.creatorThreads.replace(/^@/, "").trim()
    : "";
  const creatorUrl = handle
    ? `https://www.threads.com/@${encodeURIComponent(handle)}`
    : safeUrl(game.creatorUrl);
  const name = textOf(game.creatorName);
  if (!creatorUrl) {
    wrap.append(make("span", "review-credit-name", handle ? `@${handle}` : (name || "Kreator lokal")));
    return wrap;
  }
  const link = make("a", "review-credit-link", handle ? `@${handle}` : (name || "Kreator lokal"));
  link.href = creatorUrl;
  link.target = "_blank";
  link.rel = "noopener";
  link.setAttribute("aria-label", `Profil kreator ${handle ? `@${handle}` : name} di tab baru`);
  const namesDiffer = handle && name && name.replace(/^@/, "").toLowerCase() !== handle.toLowerCase();
  if (namesDiffer) {
    wrap.append(make("span", "review-credit-name", name), " · ", link);
  } else {
    wrap.append(link);
  }
  return wrap;
}

function buildTags(game) {
  const tags = make("div", "review-tags");
  for (const label of Array.isArray(game.genres) ? game.genres : []) {
    if (label) tag(tags, label);
  }
  if (game.needsSharedScreen) {
    tag(tags, "Perlu layar bersama", "tag-shared-screen");
  } else if (game.mobileReady !== true) {
    const [mobileLabel, mobileClass] = mobileLabels[game.mobileReady ?? null];
    tag(tags, mobileLabel, mobileClass);
  }
  if (game.inHouse) tag(tags, "Buatan Vibe Gaming ID", "tag-inhouse");
  return tags;
}

function createPlayLink(game, labelText = "Main di browser") {
  const playUrl = safeUrl(game.playUrl);
  if (!playUrl) return null;
  const play = make("a", "button button-primary review-play");
  play.href = playUrl;
  play.target = "_blank";
  play.rel = "noopener";
  play.dataset.game = game.id || game.slug;
  play.dataset.trackSource = "review";
  play.setAttribute("aria-label", `Mainkan ${game.title} di tab baru`);
  play.append(make("span", "", labelText), iconSpan("arrowUpRight"));
  const onPlay = (event) => {
    if (event.type === "auxclick" && event.button !== 1) return;
    track(game, "review");
  };
  play.addEventListener("click", onPlay);
  play.addEventListener("auxclick", onPlay);
  return play;
}

function sectionHeading(title) {
  const heading = make("div", "section-heading");
  heading.append(make("h2", "", title));
  return heading;
}

function renderVerdict(review) {
  const verdict = textOf(review.verdict);
  if (!verdict) return null;
  return make("p", "review-verdict", verdict);
}

function renderHero(game, review) {
  const hero = make("header", "review-hero");
  hero.append(make("h1", "review-title", game.title));
  const tagline = textOf(game.tagline);
  if (tagline && !review?.verdict) hero.append(make("p", "review-tagline", tagline));
  hero.append(creatorCredit(game));
  hero.append(buildTags(game));
  if (review) {
    const verdict = renderVerdict(review);
    if (verdict) hero.append(verdict);
  }
  const actions = make("div", "review-actions");
  const play = createPlayLink(game);
  if (play) actions.append(play);
  if (review) {
    const share = make("button", "button button-outline review-share");
    share.type = "button";
    share.setAttribute("aria-label", `Bagikan ulasan ${game.title}`);
    share.append(iconSpan("link"));
    const shareLabel = make("span", "share-label", "Bagikan ulasan");
    share.append(shareLabel);
    share.addEventListener("click", () => shareReview(game, shareLabel));
    actions.append(share);
  } else {
    const browse = make("a", "button button-outline");
    browse.href = "./";
    browse.textContent = "Cari game lain";
    actions.append(browse);
  }
  hero.append(actions);
  return hero;
}

function normalizeScreenshots(review, slug) {
  const raw = review.screenshots ?? review.images ?? review.gallery ?? [];
  const entries = Array.isArray(raw) ? raw : [];
  return entries.map((entry, index) => {
    let source = "";
    let caption = "";
    if (typeof entry === "string") {
      source = entry;
    } else if (entry && typeof entry === "object") {
      source = entry.src || entry.url || entry.image || entry.path || entry.file || "";
      caption = textOf(entry.caption || entry.label || entry.alt);
    }
    source = typeof source === "string" ? source.trim() : "";
    if (source && !/^(?:[a-z][a-z0-9+.-]*:|\/|\.{0,2}\/|assets\/)/i.test(source)) {
      source = `./assets/reviews/${encodeURIComponent(slug)}/${source}`;
    }
    const resolved = safeUrl(source);
    return resolved ? { src: source, resolved, caption: caption || `Tampilan ${index + 1}` } : null;
  }).filter(Boolean);
}

function renderGallery(game, review, slug) {
  const shots = normalizeScreenshots(review, slug);
  if (!shots.length) return null;
  const section = make("section", "review-section review-gallery");
  section.setAttribute("aria-label", `Screenshot ${game.title}`);
  section.append(sectionHeading("Cuplikan game"));

  const main = make("figure", "gallery-main");
  const stage = make("button", "gallery-stage");
  stage.type = "button";
  stage.setAttribute("aria-label", "Perbesar screenshot");
  stage.setAttribute("aria-haspopup", "dialog");
  const mainImage = make("img", "gallery-main-image");
  mainImage.alt = "";
  mainImage.decoding = "async";
  mainImage.loading = "eager";
  const imageFallback = make("span", "gallery-image-fallback", "Screenshot belum bisa dimuat.");
  imageFallback.hidden = true;
  mainImage.addEventListener("load", () => {
    mainImage.hidden = false;
    imageFallback.hidden = true;
  });
  mainImage.addEventListener("error", () => {
    mainImage.hidden = true;
    imageFallback.hidden = false;
  });
  stage.append(mainImage, imageFallback);
  const footer = make("figcaption", "gallery-footer");
  const caption = make("span", "gallery-caption");
  const hint = make("span", "gallery-zoom-hint");
  hint.append(iconSpan("zoom"), make("span", "", "Perbesar"));
  footer.append(caption, hint);
  main.append(stage, footer);
  section.append(main);

  const thumbs = make("div", "gallery-thumbs");
  thumbs.setAttribute("role", "group");
  thumbs.setAttribute("aria-label", "Pilih screenshot");
  let activeIndex = 0;

  const show = (index) => {
    activeIndex = Math.max(0, Math.min(shots.length - 1, index));
    const shot = shots[activeIndex];
    mainImage.hidden = false;
    imageFallback.hidden = true;
    mainImage.src = shot.resolved;
    mainImage.alt = `${game.title} — ${shot.caption}`;
    caption.textContent = shot.caption;
    for (const button of thumbs.querySelectorAll(".gallery-thumb")) {
      const isActive = Number(button.dataset.index) === activeIndex;
      button.setAttribute("aria-pressed", String(isActive));
      button.classList.toggle("is-active", isActive);
    }
  };

  shots.forEach((shot, index) => {
    const button = make("button", "gallery-thumb");
    button.type = "button";
    button.dataset.index = String(index);
    button.setAttribute("aria-label", `Screenshot ${index + 1}: ${shot.caption}`);
    const thumbImage = make("img");
    thumbImage.alt = "";
    thumbImage.loading = "lazy";
    thumbImage.decoding = "async";
    thumbImage.src = shot.resolved;
    button.append(thumbImage);
    button.addEventListener("click", () => show(index));
    thumbs.append(button);
  });

  stage.addEventListener("click", () => {
    const shot = shots[activeIndex];
    openLightbox({ src: shot.resolved, caption: shot.caption }, stage);
  });

  section.append(thumbs);
  show(0);
  return section;
}

function renderVibe(review) {
  const summary = textOf(review.summary);
  const loop = textOf(review.gameplayLoop ?? review.gameplay_loop ?? review.loop);
  if (!summary && !loop) return null;
  const section = make("section", "review-section review-vibe");
  section.append(sectionHeading(textOf(review.summaryTitle) || "Pengalaman bermain"));
  if (summary) {
    for (const para of summary.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
      section.append(make("p", "review-summary", para));
    }
  }
  if (loop) {
    const card = make("div", "review-loop");
    card.append(make("h3", "", textOf(review.gameplayTitle) || "Cara main"));
    for (const para of loop.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
      card.append(make("p", "", para));
    }
    section.append(card);
  }
  return section;
}

function renderProsCons(review) {
  const pros = listOf(review.pros);
  const cons = listOf(review.cons);
  if (!pros.length && !cons.length) return null;
  const section = make("section", "review-section review-tradeoffs");
  section.append(sectionHeading("Kelebihan dan kekurangan"));
  const grid = make("div", "proscons-grid");
  const buildCard = (kind, title, items, iconName) => {
    const card = make("div", `tradeoff-card ${kind}-card`);
    card.append(make("h3", "", title));
    const list = make("ul", "tradeoff-list");
    for (const item of items) {
      const li = make("li");
      const mark = make("span", "tradeoff-mark");
      mark.setAttribute("aria-hidden", "true");
      mark.append(iconSpan(iconName));
      li.append(mark, make("span", "tradeoff-text", item));
      list.append(li);
    }
    card.append(list);
    return card;
  };
  if (pros.length) grid.append(buildCard("pros", "Kelebihan", pros, "check"));
  if (cons.length) grid.append(buildCard("cons", "Kekurangan", cons, "cross"));
  section.append(grid);
  return section;
}

function renderDevice(review) {
  const device = review.deviceVerdict ?? review.device ?? review.devices;
  if (!device || typeof device !== "object") return null;
  const mobile = deviceText(device.mobile ?? device.phone ?? device.hp);
  const desktop = deviceText(device.desktop ?? device.laptop);
  const notes = textOf(device.notes ?? device.note);
  if (!mobile && !desktop && !notes) return null;
  const section = make("section", "review-section review-device");
  section.append(sectionHeading("Main di HP atau laptop"));
  const panel = make("div", "device-panel");
  const grid = make("div", "device-grid");
  const buildCard = (kind, iconName, label, value) => {
    const card = make("div", `device-card device-${kind}`);
    card.dataset.device = kind;
    const heading = make("span", "device-label");
    heading.append(iconSpan(iconName), make("span", "", label));
    card.append(heading, make("p", "device-value", value));
    return card;
  };
  if (mobile) grid.append(buildCard("mobile", "phone", "Di HP", mobile));
  if (desktop) grid.append(buildCard("desktop", "laptop", "Di laptop", desktop));
  if (grid.childElementCount) panel.append(grid);
  if (notes) panel.append(make("p", "device-notes", notes));
  section.append(panel);
  return section;
}

function renderBestFor(review) {
  const bestFor = textOf(review.bestFor ?? review.best_for);
  if (!bestFor) return null;
  const section = make("section", "review-section review-bestfor");
  section.append(sectionHeading("Untuk siapa game ini?"));
  const callout = make("div", "bestfor-callout");
  const mark = make("span", "bestfor-mark", "“");
  mark.setAttribute("aria-hidden", "true");
  callout.append(mark, make("p", "", bestFor));
  section.append(callout);
  return section;
}

function renderOthers(excludeSlug, games, reviews) {
  const bySlug = new Map(games.map((game) => [game.slug, game]));
  const entries = [];
  const seen = new Set();
  for (const [key, review] of Object.entries(reviews)) {
    if (!review || typeof review !== "object" || Array.isArray(review)) continue;
    const game = bySlug.get(key) || games.find((entry) => entry.id === key);
    if (!game) continue;
    if (game.slug === excludeSlug || seen.has(game.slug)) continue;
    seen.add(game.slug);
    entries.push(game);
  }
  if (!entries.length) return null;
  const picks = entries.slice(0, 3);
  const section = make("section", "review-section review-others");
  section.append(sectionHeading("Ulasan lain"));
  const grid = make("div", "others-grid");
  for (const game of picks) {
    const card = make("a", "other-card");
    card.href = `./review.html?game=${encodeURIComponent(game.slug)}`;
    const cover = make("div", "other-cover");
    const coverTitle = make("span", "other-cover-title", game.title);
    cover.append(coverTitle);
    const thumb = safeUrl(game.thumbnail);
    if (thumb) {
      const image = make("img");
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("load", () => { coverTitle.hidden = true; }, { once: true });
      image.addEventListener("error", () => { image.hidden = true; coverTitle.hidden = false; }, { once: true });
      cover.append(image);
      image.src = thumb;
    }
    const body = make("div", "other-body");
    body.append(make("h3", "", game.title));
    const tagline = textOf(game.tagline);
    if (tagline) body.append(make("p", "other-tagline", tagline));
    const tags = make("div", "other-tags");
    for (const label of (Array.isArray(game.genres) ? game.genres : []).slice(0, 2)) {
      tag(tags, label);
    }
    body.append(tags, make("span", "other-more", "Baca ulasan →"));
    card.append(cover, body);
    grid.append(card);
  }
  section.append(grid);
  return section;
}

function applyMeta(game, review) {
  const title = game ? `${game.title} — Ulasan Vibe Gaming ID` : "Game belum ketemu — Vibe Gaming ID";
  document.title = title;
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute("content", title);
  const description = document.querySelector('meta[name="description"]');
  if (description) {
    const summary = review ? textOf(review.summary) : (game ? textOf(game.tagline) : "");
    if (summary) description.setAttribute("content", summary.slice(0, 160));
  }
}

function renderError() {
  const panel = make("section", "review-hero review-missing");
  panel.append(make("p", "eyebrow", "Katalog belum bisa dimuat"));
  panel.append(make("h1", "review-title", "Ulasan belum bisa dimuat"));
  panel.append(make("p", "review-fallback-note", "Muat ulang halaman atau kembali ke katalog."));
  const actions = make("div", "review-actions");
  const back = make("a", "button button-primary");
  back.href = "./";
  back.textContent = "← Balik ke katalog";
  actions.append(back);
  panel.append(actions);
  if (status) status.hidden = true;
  if (content) {
    content.replaceChildren(panel);
    content.hidden = false;
  }
}

function renderStory(game, review, slug) {
  const blocks = Array.isArray(review.story) ? review.story : [];
  if (!blocks.length) return null;
  const section = make("section", "review-story");
  section.setAttribute("aria-label", `Ulasan ${game.title}`);
  for (const block of blocks) {
    if (block && typeof block === "object" && (block.type === "figure" || block.src)) {
      const shot = normalizeScreenshots({ screenshots: [{ src: block.src, caption: block.caption }] }, slug)[0];
      if (!shot) continue;
      const figure = make("figure", "review-figure");
      const trigger = make("button", "review-figure-trigger");
      trigger.type = "button";
      trigger.setAttribute("aria-label", `Perbesar screenshot: ${shot.caption}`);
      trigger.setAttribute("aria-haspopup", "dialog");
      const image = make("img", "review-figure-image");
      image.src = shot.resolved;
      image.alt = textOf(block.alt) || shot.caption;
      image.width = 780;
      image.height = 1688;
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => { figure.hidden = true; }, { once: true });
      trigger.append(image);
      trigger.addEventListener("click", () => {
        openLightbox({ src: shot.resolved, caption: shot.caption }, trigger);
      });
      figure.append(trigger, make("figcaption", "", shot.caption));
      section.append(figure);
      continue;
    }
    const type = block && typeof block === "object" ? (block.type || (block.heading ? "h3" : "p")) : "p";
    const text = typeof block === "string" ? block.trim() : textOf(block?.text ?? block?.p ?? block?.heading);
    if (!text) continue;
    if (type === "h3" || type === "heading") {
      section.append(make("h3", "", text));
      continue;
    }
    for (const para of text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)) {
      section.append(make("p", "", para));
    }
  }
  return section.childElementCount ? section : null;
}

function renderArticle(game, review) {
  const article = make("article", "review-article");
  article.append(renderHero(game, review));

  const layout = make("div", "review-layout");
  const inlineStory = renderStory(game, review, game.slug);
  if (inlineStory) {
    layout.append(inlineStory);
  } else {
    const story = renderVibe(review);
    if (story) layout.append(story);

    const gallery = renderGallery(game, review, game.slug);
    if (gallery) layout.append(gallery);
  }

  const notes = make("div", "review-notes");
  for (const section of [renderDevice(review), renderProsCons(review), renderBestFor(review)]) {
    if (section) notes.append(section);
  }
  if (notes.childElementCount) layout.append(notes);

  article.append(layout);
  return article;
}

function render(page) {
  const fragment = document.createDocumentFragment();
  if (page.review && page.game) {
    fragment.append(renderArticle(page.game, page.review));
  } else if (page.game) {
    const fallback = make("div", "review-fallback");
    fallback.append(renderHero(page.game, null));
    fallback.append(make("p", "review-fallback-note", "Ulasan game ini belum tersedia. Kamu tetap bisa langsung main."));
    fragment.append(fallback);
  } else {
    const missing = make("section", "review-hero review-missing");
    missing.append(make("p", "eyebrow", "Review game"));
    missing.append(make("h1", "review-title", "Game belum ketemu"));
    missing.append(make("p", "review-fallback-note", "Game ini tidak ada di katalog. Cek kembali alamatnya atau buka katalog."));
    const actions = make("div", "review-actions");
    const back = make("a", "button button-primary");
    back.href = "./";
    back.textContent = "← Balik ke katalog";
    actions.append(back);
    missing.append(actions);
    fragment.append(missing);
  }
  const others = renderOthers(page.game?.slug || requestedSlug, page.games, page.reviews);
  if (others) fragment.append(others);
  if (status) status.hidden = true;
  if (content) {
    content.replaceChildren(fragment);
    content.hidden = false;
  }
}

async function init() {
  setupLightbox();
  const [gamesPayload, reviewsPayload] = await Promise.all([
    fetchJson("./data/games.json"),
    fetchJson("./data/reviews.json")
  ]);
  const reviews = normalizeReviews(reviewsPayload);
  if (!Array.isArray(gamesPayload)) {
    applyMeta(null, null);
    renderError();
    return;
  }
  const games = gamesPayload.filter((game) => (
    game && typeof game === "object" && game.status === "listed" && typeof game.slug === "string" && game.slug
  ));
  const game = requestedSlug ? games.find((entry) => entry.slug === requestedSlug) : null;
  const reviewKey = game ? game.slug : requestedSlug;
  const rawReview = reviewKey ? (reviews[reviewKey] ?? (game ? reviews[game.id] : null)) : null;
  const review = rawReview && typeof rawReview === "object" && !Array.isArray(rawReview) ? rawReview : null;
  applyMeta(game, review);
  render({ game, review, games, reviews });
}

init().catch(() => {
  applyMeta(null, null);
  renderError();
});
