const find = (selector) => document.querySelector(selector);
const catalog = find("#games");
const status = find("#catalog-status");
const controls = {
  search: find("#search"),
  mobile: find("#mobile-only"),
  sort: find("#sort"),
  genres: find("#genres"),
  random: find("#random-play")
};
const empty = find("#empty");
const emptyMessage = find("#empty-message");
const emptyAction = find("#empty-action");
const favoriteKey = "vibegaming.favorites.v1";
const favorites = readFavorites();
const mobileLabels = {
  true: ["Bisa di HP", "tag-mobile"],
  false: ["Enaknya di laptop", "tag-desktop"],
  null: ["Belum dicek di HP", "tag-unknown"]
};

let games = [];
let visibleGames = [];
let reviews = {};
let genre = "";
let shuffled = [];
let listenersReady = false;

function readFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(favoriteKey));
    return new Set(Array.isArray(stored) ? stored : []);
  } catch {
    return new Set();
  }
}

function webUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, document.baseURI);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function shuffle(entries) {
  const result = [...entries];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function searchText(value) {
  return value.normalize("NFKC").toLocaleLowerCase("id");
}

function shareUrl(game) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("game", game.slug);
  return url.href;
}

function track(game, source) {
  window.vibegamingTrack?.(game.inHouse ? "main-internal" : "main", {
    game: game.id, title: game.title, source
  });
}

function tag(container, label, className = "") {
  const element = document.createElement("span");
  element.className = `tag ${className}`.trim();
  element.textContent = label;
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

function createCard(game) {
  const card = find("#game-card").content.firstElementChild.cloneNode(true);
  card.dataset.gameId = game.id;
  card.querySelector("h3").textContent = game.title;
  card.querySelector(".tagline").textContent = game.tagline;
  const coverTitle = card.querySelector(".cover-title");
  coverTitle.textContent = game.title;
  const image = card.querySelector("img");
  const thumbnail = webUrl(game.thumbnail);
  if (thumbnail) {
    image.addEventListener("load", () => { coverTitle.hidden = true; }, { once: true });
    image.addEventListener("error", () => { image.hidden = true; }, { once: true });
    image.src = thumbnail;
    image.hidden = false;
  }

  const tags = card.querySelector(".card-tags");
  for (const label of game.genres) tag(tags, label);
  const [mobileLabel, mobileClass] = mobileLabels[game.mobileReady ?? null];
  tag(tags, game.needsSharedScreen ? "Perlu layar bersama" : mobileLabel,
    game.needsSharedScreen ? "tag-shared-screen" : mobileClass);
  if (game.inHouse) tag(tags, "Buatan Vibe Gaming ID", "tag-inhouse");
  const review = reviews[game.slug];
  if (review && typeof review === "object" && !Array.isArray(review)) {
    const reviewLink = document.createElement("a");
    reviewLink.className = "review-link";
    reviewLink.href = `./review.html?game=${encodeURIComponent(game.slug)}`;
    reviewLink.textContent = "Baca ulasan";
    reviewLink.setAttribute("aria-label", `Baca ulasan ${game.title}`);
    card.querySelector(".card-actions").prepend(reviewLink);
  }

  const creator = card.querySelector(".creator");
  const handle = game.creatorThreads?.replace(/^@/, "");
  const creatorUrl = handle
    ? `https://www.threads.com/@${encodeURIComponent(handle)}`
    : webUrl(game.creatorUrl);
  const credit = game.creatorName || (handle ? `@${handle}` : "");
  if (creatorUrl) {
    const link = document.createElement("a");
    link.href = creatorUrl;
    link.textContent = credit;
    link.target = "_blank";
    link.rel = "noopener";
    creator.append(link);
  } else {
    creator.textContent = credit;
  }

  const tipUrl = webUrl(game.tipUrl);
  if (tipUrl) {
    const tip = document.createElement("a");
    tip.href = tipUrl;
    tip.textContent = "Dukung kreator";
    tip.target = "_blank";
    tip.rel = "noopener";
    creator.append(" · ", tip);
  }

  const play = card.querySelector(".play-link");
  play.href = game.playUrl;
  play.dataset.game = game.id;
  play.setAttribute("aria-label", `Mainkan ${game.title} di tab baru`);

  const share = card.querySelector(".share");
  share.setAttribute("aria-label", `Bagikan link ${game.title}`);
  share.addEventListener("click", () => shareGame(game, share));

  const favorite = card.querySelector(".favorite");
  favorite.dataset.gameId = game.id;
  favorite.setAttribute("aria-label", `Favorit ${game.title}`);
  updateFavorite(favorite, game.id);
  favorite.addEventListener("click", () => toggleFavorite(favorite, game.id));
  return card;
}

async function shareGame(game, button) {
  const url = shareUrl(game);
  window.vibegamingTrack?.("bagikan", { game: game.id, title: game.title });
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: `${game.title} di Vibe Gaming ID`, text: game.tagline, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    button.textContent = "Link disalin";
  } catch (error) {
    if (error?.name === "AbortError") return;
    window.prompt("Salin link ini:", url);
  }
  setTimeout(() => { button.textContent = "Bagikan"; }, 2000);
}

function updateFavorite(button, id) {
  const selected = favorites.has(id);
  button.textContent = selected ? "♥" : "♡";
  button.setAttribute("aria-pressed", String(selected));
}

function toggleFavorite(button, id) {
  if (favorites.has(id)) favorites.delete(id);
  else favorites.add(id);
  try {
    localStorage.setItem(favoriteKey, JSON.stringify([...favorites]));
  } catch {
    // The current tab still works if persistent storage is unavailable.
  }
  if (controls.sort.value === "favorites") {
    render();
    const replacement = [...catalog.querySelectorAll(".favorite")]
      .find((item) => item.dataset.gameId === id);
    replacement?.focus({ preventScroll: true });
  } else {
    for (const item of document.querySelectorAll(".favorite")) {
      if (item.dataset.gameId === id) updateFavorite(item, id);
    }
  }
}

// Editorial order: the featured third-party pick, then phone-verified games, then unchecked,
// then desktop-only. Threads-sourced games lead each tier; in-house games never jump the queue.
function recommendedRank(game) {
  const mobileTier = { true: 1, null: 2, false: 3 }[game.mobileReady ?? null];
  return [game.featured && !game.inHouse ? 0 : mobileTier, game.inHouse ? 1 : 0, game.creatorThreads ? 0 : 1, game.order];
}

function compareRank(a, b) {
  const left = recommendedRank(a);
  const right = recommendedRank(b);
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function render() {
  const query = searchText(controls.search.value.trim());
  const sort = controls.sort.value;
  const entries = sort === "random" ? shuffled : games;
  visibleGames = entries.filter((game) => (
    (!genre || game.genres.includes(genre)) &&
    (!controls.mobile.checked || (game.mobileReady === true && !game.needsSharedScreen)) &&
    (!query || game.searchIndex.includes(query))
  ));
  if (sort === "favorites") {
    visibleGames.sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)));
  }

  catalog.replaceChildren(...visibleGames.map(createCard));
  status.textContent = `${visibleGames.length} game`;
  controls.random.disabled = !visibleGames.length;
  empty.hidden = visibleGames.length > 0;
  emptyMessage.textContent = games.length ? "Tidak ada game yang cocok dengan pencarianmu." : "Belum ada game di katalog.";
  emptyAction.textContent = "Hapus filter";
  emptyAction.hidden = !games.length;
  emptyAction.onclick = () => {
    controls.search.value = "";
    controls.mobile.checked = false;
    setGenre("");
    controls.search.focus();
  };
}

function setGenre(value) {
  genre = value;
  for (const button of controls.genres.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.genre === value));
  }
  render();
}

function setupGenres() {
  const genres = [...new Set(games.flatMap((game) => game.genres))].sort();
  const buttons = ["", ...genres].map((value) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "genre";
    button.dataset.genre = value;
    button.textContent = value || "Semua";
    button.addEventListener("click", () => setGenre(value));
    return button;
  });
  controls.genres.replaceChildren(...buttons);
  setGenre("");
}

function showEdition() {
  const edition = find("#drop-01");
  const picks = [...edition.querySelectorAll("[data-edition-game]")];
  for (const pick of picks) {
    const game = games.find((entry) => entry.id === pick.dataset.editionGame);
    if (!game) continue;
    const link = pick.querySelector("a");
    link.href = game.playUrl;
    link.dataset.game = game.id;
    link.querySelector("strong").textContent = game.title;
    link.querySelector("small").textContent = game.inHouse
      ? `${game.creatorName} · buatan Vibe Gaming ID`
      : game.creatorThreads || game.creatorName;
    pick.hidden = false;
  }
  if (picks.filter((pick) => !pick.hidden).length < 2) return;
  edition.hidden = false;
}

function showSpotlight() {
  const slug = new URLSearchParams(location.search).get("game");
  const game = slug && games.find((entry) => entry.slug === slug);
  if (!game) return;
  const card = createCard(game);
  card.querySelector(".play-link").dataset.trackSource = "spotlight";
  find("#spotlight-card").replaceChildren(card);
  const spotlight = find("#spotlight");
  spotlight.hidden = false;
  document.title = `${game.title} — Vibe Gaming ID`;
  spotlight.scrollIntoView({ block: "start" });
  spotlight.focus({ preventScroll: true });
}

function onPlayClick(event) {
  if (event.type === "auxclick" && event.button !== 1) return;
  const link = event.target.closest("a[data-track-source][data-game]");
  const game = link && games.find((entry) => entry.id === link.dataset.game);
  if (game) track(game, link.dataset.trackSource);
}

function showFeatured(game) {
  find(".feature-label").hidden = games.length < 2;
  find("#featured-title").textContent = game.title;
  find("#featured-note").textContent = game.tagline;
  find("#featured-creator").textContent = game.creatorName;
  find("#featured-device").textContent = game.needsSharedScreen
    ? "Perlu layar bersama"
    : mobileLabels[game.mobileReady ?? null][0];
  const play = find("#featured-play");
  play.href = game.playUrl;
  play.dataset.game = game.id;
  play.setAttribute("aria-label", `Mainkan ${game.title} di tab baru`);

  const review = find("#featured-review");
  if (reviews[game.slug]) {
    review.href = `./review.html?game=${encodeURIComponent(game.slug)}`;
    review.hidden = false;
  }
  const thumbnail = webUrl(game.thumbnail);
  if (thumbnail) {
    const art = find(".feature-art");
    const image = find("#featured-image");
    image.addEventListener("error", () => { art.hidden = true; }, { once: true });
    image.src = thumbnail;
    art.hidden = false;
  }
  find("#featured").hidden = false;
}

function setupListeners() {
  if (listenersReady) return;
  listenersReady = true;
  document.addEventListener("click", onPlayClick);
  document.addEventListener("auxclick", onPlayClick);
  controls.search.addEventListener("input", render);
  controls.mobile.addEventListener("change", render);
  controls.sort.addEventListener("change", () => {
    if (controls.sort.value === "random") shuffled = shuffle(games);
    render();
  });
  controls.random.addEventListener("click", () => {
    const game = visibleGames[Math.floor(Math.random() * visibleGames.length)];
    if (!game) return;
    track(game, "random");
    window.open(game.playUrl, "_blank", "noopener");
  });
}

async function loadCatalog() {
  empty.hidden = true;
  status.textContent = "Lagi muat game…";
  try {
    const [response, reviewsResponse] = await Promise.all([
      fetch("./data/games.json"),
      fetch("./data/reviews.json").catch(() => null)
    ]);
    if (!response.ok) throw new Error(`Katalog HTTP ${response.status}`);
    const entries = await response.json();
    reviews = {};
    if (reviewsResponse?.ok) {
      try {
        reviews = normalizeReviews(await reviewsResponse.json());
      } catch {
        reviews = {};
      }
    }
    games = entries
      .filter((game) => game.status === "listed" && webUrl(game.playUrl))
      .map((game, order) => ({
        ...game,
        order,
        playUrl: webUrl(game.playUrl),
        searchIndex: searchText([
          game.title, game.tagline, game.creatorName, game.creatorThreads,
          ...game.genres
        ].join(" "))
      }))
      .sort(compareRank);
    shuffled = shuffle(games);
    controls.random.hidden = games.length < 2;
    const compact = games.length < 2;
    document.body.classList.toggle("catalog-single", compact);
    const featured = games.find((game) => game.featured && !game.inHouse);
    if (featured) showFeatured(featured);
    setupListeners();
    setupGenres();
    showEdition();
    showSpotlight();
  } catch {
    status.textContent = "Katalog belum bisa dimuat";
    emptyMessage.textContent = "Muat ulang katalog untuk mencoba lagi.";
    emptyAction.textContent = "Coba lagi";
    emptyAction.hidden = false;
    emptyAction.onclick = loadCatalog;
    empty.hidden = false;
  }
}

loadCatalog();
