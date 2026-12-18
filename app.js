const find = (selector) => document.querySelector(selector);
const catalog = find("#games");
const status = find("#catalog-status");
const controls = {
  search: find("#search"),
  mobile: find("#mobile-only"),
  sort: find("#sort"),
  genres: find("#genres"),
  random: find("#random-play"),
  vibes: find("#vibes"),
  picks: find("#picks")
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

// "Mau main yang gimana?" collection algorithm.
// Each mood (curated per game in data/games.json as `vibes`) is scored against the catalog.
// Creator-written reviews feed the relevance, so the ranking reflects how the game actually
// plays instead of click counts. Ties fall back to phone-friendly games first, then editorial order.
const VIBES = [
  { id: "cerita", label: "Cerita", note: "Ikut alur dan pilihan ceritanya.",
    genres: ["Cerita"], w: { cerita: 6, lokal: 1.5, horor: 1 },
    kw: ["cerita", "naratif", "visual novel", "dialog", "alur", "pilihan", "cutscene", "interaktif"] },
  { id: "santai", label: "Santai", note: "Main pelan, tanpa tekanan waktu.", phone: true,
    genres: ["Santai", "Simulasi"], w: { santai: 6, cerita: 1.5, puzzle: 1 },
    kw: ["santai", "cozy", "casual", "tanpa tekanan", "relaks", "pelan", "ngobrol", "nyantai", "sesi"] },
  { id: "cepat", label: "Cepat", note: "Sesi pendek, langsung masuk.", phone: true,
    genres: ["Arcade"], w: { cepat: 6, kompetisi: 1 },
    kw: ["5 menit", "5 menitan", "cepat", "sesi pendek", "isi waktu", "2 menit", "langsung", "main cepat", "menitan"] },
  { id: "puzzle", label: "Puzzle", note: "Akal-akalan dan teka-teki.", phone: true,
    genres: ["Puzzle"], w: { puzzle: 6, strategi: 1 },
    kw: ["puzzle", "teka-teki", "nonogram", "logika", "misteri", "catur", "hitung"] },
  { id: "strategi", label: "Strategi", note: "Ngatur langkah dan sumber daya.",
    genres: ["Strategi"], w: { strategi: 6, puzzle: 1 },
    kw: ["strategi", "kartu", "deck", "tower defense", "manajemen", "taktik", "turn-based", "ngatur", "roguelike"] },
  { id: "kompetisi", label: "Kompetisi", note: "Kejar skor dan rekor.", phone: true,
    genres: ["Balapan", "Multiplayer", "Arcade"], w: { kompetisi: 6, cepat: 1.5 },
    kw: ["skor", "rekor", "leaderboard", "kompetisi", "personal best", "balap", "skor tinggi"] },
  { id: "horor", label: "Horor", note: "Suasana seram dan cerita mistis.",
    genres: ["Horor"], w: { horor: 6, cerita: 1 },
    kw: ["horor", "seram", "mistis", "hantu", "angker", "spooky", "menakutkan", "teror"] },
  { id: "lucu", label: "Lucu", note: "Humor lokal, meme, absurd.", phone: true,
    genres: ["Meme"], w: { lucu: 6, santai: 1 },
    kw: ["lucu", "komedi", "absurd", "humor", "meme", "kocak", "lawak", "lucunya"] },
  { id: "lokal", label: "Nusantara", note: "Tema rakyat, budaya, dan latar Indonesia.",
    genres: [], w: { lokal: 6, cerita: 1 },
    kw: ["wayang", "cerita rakyat", "nusantara", "tradisional", "jamu", "warung", "kampung", "folklore", "lokal"] },
  { id: "kerja", label: "Kerjaan", note: "Simulasi kerja, gaji, dan rutinitas kantor.",
    genres: ["Simulasi"], w: { kerja: 6 },
    kw: ["kantor", "gaji", "lembur", "phk", "interview", "karier", "anak rantau", "kerja kantoran", "pekerja", "kasir"] },
  { id: "kuliner", label: "Kuliner", note: "Jajanan, masak, dan warung.", phone: true,
    genres: [], w: { kuliner: 6 },
    kw: ["makan", "kuliner", "warung", "masak", "gorengan", "jajanan", "lapar", "makanan", "resep"] },
  { id: "bareng", label: "Bareng", note: "Main rame-rame di satu ruangan.",
    genres: ["Multiplayer", "Party"], w: { bareng: 6 },
    kw: ["bareng", "rame-rame", "multiplayer", "keluarga", "teman", "party", "nongkrong"] }
];
let activeVibe = "";

function vibeGameText(game) {
  return searchText([
    game.title, game.tagline, ...(game.genres || []),
    reviews[game.slug]?.bestFor || "", reviews[game.slug]?.verdict || ""
  ].join(" "));
}

function hasVibe(game, vibe) {
  if (!vibe) return true;
  if ((game.vibes || []).includes(vibe.id)) return true;
  return (game.genres || []).some((label) => vibe.genres.includes(label));
}

function vibeScore(game, vibe) {
  if (!vibe) return 0;
  let score = 0;
  for (const value of game.vibes || []) {
    if (value === vibe.id) score += 6;
    else if (vibe.w?.[value]) score += vibe.w[value];
  }
  for (const label of game.genres || []) if (vibe.genres.includes(label)) score += 2;
  const text = game.vibeText || "";
  let hits = 0;
  for (const word of vibe.kw) if (text.includes(searchText(word))) hits += 1;
  score += Math.min(hits, 3);
  if (vibe.phone && game.mobileReady === true && !game.needsSharedScreen) score += 0.5;
  return score;
}

function rankForVibe(list, vibe) {
  return [...list]
    .filter((game) => hasVibe(game, vibe))
    .map((game) => ({ game, score: vibeScore(game, vibe) }))
    .sort((a, b) => (
      b.score - a.score ||
      compareRank(a.game, b.game)
    ))
    .map((entry) => entry.game);
}

function vibePickCard(game, rank) {
  const card = document.createElement("article");
  card.className = "pick";
  card.dataset.gameId = game.id;

  const label = document.createElement("p");
  label.className = "pick-rank";
  label.textContent = rank === 1 ? "Paling cocok" : `Pilihan ${rank}`;

  const title = document.createElement("h4");
  title.className = "pick-title";
  const link = document.createElement("a");
  link.href = game.playUrl;
  link.target = "_blank";
  link.rel = "noopener";
  link.dataset.game = game.id;
  link.dataset.trackSource = "vibe-pick";
  link.textContent = game.title;
  title.append(link);

  const why = document.createElement("p");
  why.className = "pick-why";
  why.textContent = game.tagline;

  const meta = document.createElement("p");
  meta.className = "pick-meta";
  meta.textContent = game.creatorName || "";
  if (reviews[game.slug]) {
    const reviewLink = document.createElement("a");
    reviewLink.className = "pick-review";
    reviewLink.href = `./review.html?game=${encodeURIComponent(game.slug)}`;
    reviewLink.textContent = "Baca ulasan";
    meta.append(" · ", reviewLink);
  }

  card.append(label, title, why, meta);
  return card;
}

function makeText(tagName, className, text) {
  const node = document.createElement(tagName);
  node.className = className;
  node.textContent = text;
  return node;
}

function renderPicks() {
  if (!controls.picks) return;
  const vibe = VIBES.find((entry) => entry.id === activeVibe);
  controls.picks.replaceChildren();
  if (!vibe) {
    controls.picks.append(makeText("p", "picks-hint",
      "Pilih satu suasana buat lihat tiga pilihan paling cocok, atau langsung pakai pencarian dan filter genre."));
    return;
  }
  const ranked = rankForVibe(visibleGames, vibe);
  const top = ranked.slice(0, 3);
  controls.picks.append(makeText("p", "picks-summary",
    `${ranked.length} game cocok buat suasana "${vibe.label}". ${vibe.note}`));
  if (top.length) {
    const grid = document.createElement("div");
    grid.className = "pick-grid";
    top.forEach((game, index) => grid.append(vibePickCard(game, index + 1)));
    controls.picks.append(grid);
  } else {
    controls.picks.append(makeText("p", "picks-empty",
      "Belum ada yang pas di suasana ini dengan filter sekarang. Coba lepas filter atau pilih suasana lain."));
  }
  controls.picks.append(makeText("p", "picks-how",
    "Urutan dihitung dari kategori suasana tiap game, genre, dan kata kunci yang ditulis di ulasan."));
}

function updateVibeUrl() {
  try {
    const url = new URL(location.href);
    if (activeVibe) url.searchParams.set("vibe", activeVibe);
    else url.searchParams.delete("vibe");
    history.replaceState(null, "", url);
  } catch {
    // History API can be unavailable on file:// previews; the filter still works.
  }
}

function setVibe(value) {
  activeVibe = activeVibe === value ? "" : value;
  for (const button of controls.vibes?.querySelectorAll("button") || []) {
    button.setAttribute("aria-pressed", String(button.dataset.vibe === activeVibe));
  }
  updateVibeUrl();
  render();
}

function setupVibes() {
  if (!controls.vibes) return;
  const buttons = VIBES.map((vibe) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "genre";
    button.dataset.vibe = vibe.id;
    button.textContent = vibe.label;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => setVibe(vibe.id));
    return button;
  });
  controls.vibes.replaceChildren(...buttons);
  const fromUrl = new URLSearchParams(location.search).get("vibe") || "";
  if (VIBES.some((vibe) => vibe.id === fromUrl)) {
    activeVibe = fromUrl;
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.vibe === activeVibe));
    }
    render();
    return;
  }
  renderPicks();
}

function render() {
  const query = searchText(controls.search.value.trim());
  const sort = controls.sort.value;
  const entries = sort === "random" ? shuffled : games;
  const vibe = VIBES.find((entry) => entry.id === activeVibe);
  visibleGames = entries.filter((game) => (
    (!genre || game.genres.includes(genre)) &&
    (!controls.mobile.checked || (game.mobileReady === true && !game.needsSharedScreen)) &&
    hasVibe(game, vibe) &&
    (!query || game.searchIndex.includes(query))
  ));
  if (sort === "favorites") {
    visibleGames.sort((a, b) => Number(favorites.has(b.id)) - Number(favorites.has(a.id)));
  } else if (vibe && sort !== "random") {
    visibleGames.sort((a, b) => (
      vibeScore(b, vibe) - vibeScore(a, vibe) ||
      Number(b.mobileReady === true) - Number(a.mobileReady === true) ||
      compareRank(a, b)
    ));
  }

  catalog.replaceChildren(...visibleGames.map(createCard));
  status.textContent = vibe
    ? `${visibleGames.length} game · suasana ${vibe.label.toLowerCase()}`
    : `${visibleGames.length} game`;
  renderPicks();
  controls.random.disabled = !visibleGames.length;
  empty.hidden = visibleGames.length > 0;
  emptyMessage.textContent = games.length
    ? (vibe ? "Belum ada game yang cocok dengan suasana dan filter itu. Coba suasana lain." : "Tidak ada game yang cocok dengan pencarianmu.")
    : "Belum ada game di katalog.";
  emptyAction.textContent = "Hapus filter";
  emptyAction.hidden = !games.length;
  emptyAction.onclick = () => {
    controls.search.value = "";
    controls.mobile.checked = false;
    activeVibe = "";
    for (const button of controls.vibes?.querySelectorAll("button") || []) button.setAttribute("aria-pressed", "false");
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
          ...game.genres, ...(game.vibes || [])
        ].join(" ")),
        vibeText: searchText([
          game.title, game.tagline, ...game.genres,
          reviews[game.slug]?.bestFor || "", reviews[game.slug]?.verdict || ""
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
    setupVibes();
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
