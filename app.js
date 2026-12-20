/* ==========================================================================
   1. Configuration & État global du jeu
   ========================================================================== */
const CONFIG = {
  DEEZER_API_BASE: "https://api.deezer.com",
  CLIP_DURATION_SEC: 30,
  NEXT_TRACK_DELAY_SEC: 5,
  TRACKS_PER_GAME: 5,
  JSONP_TIMEOUT_MS: 10000,
  ENRICH_TIMEOUT_MS: 4500,
  STORAGE_KEY: "blindtest_deezer_stats_v1",
  SB_CONFIG_STORAGE_KEY: "blindtest_supabase_config_v1",
  PSEUDO_STORAGE_KEY: "blindtest_pseudo_v1",

  // Clés Supabase connectées
  DEFAULT_SUPABASE_URL: "https://uajvlfknhrcuvbwrmweb.supabase.co",
  DEFAULT_SUPABASE_KEY: "sb_publishable_-QwBI5qVaAUqvMSCwoNqfQ_fNITb6un",
};

const KAHOOT_SHAPES = ["▲", "◆", "●", "■"];

const DEFAULT_MP_SETTINGS = {
  difficulty: "hard", // "hard" (saisie libre) | "easy" (QCM Kahoot 4 choix)
  trackCount: 5,
  sameRoom: false,
  genreValue: "0",
  playlistValue: "",
};

const state = {
  mode: "daily", // "daily" | "random" | "playlist" | "multiplayer"
  modeLabel: "Blindtest du jour",
  tracks: [],
  currentIndex: 0,
  score: 0,
  artistFound: false,
  titleFound: false,
  hasSkipped: false,
  isWaitingOthers: false,
  roundResolved: false,
  timerId: null,
  nextRoundTimerId: null,
  playlistSyncTimerId: null,
  timeLeft: CONFIG.CLIP_DURATION_SEC,
  history: [],

  // État spécifique au mode Multijoueur Supabase
  mp: {
    client: null,
    channel: null,
    roomCode: "",
    playerId: `p_${Math.random().toString(36).slice(2, 10)}`,
    playerName: "",
    isHost: false,

    // Paramètres configurables dans le lobby par l'hôte
    settings: { ...DEFAULT_MP_SETTINGS },
    // Snapshot figé au lancement de la partie active
    matchSettings: { ...DEFAULT_MP_SETTINGS },

    // Réservoir de morceaux pour générer des QCM proches & réels (hôte uniquement)
    poolTracks: [],
    poolArtistMap: new Map(),
    roundOptions: {}, // { [roundIndex]: { artistOptions, correctArtistIndex, titleOptions, correctTitleIndex } }
    pendingOptionsPromises: {},

    // Caches API Deezer pour éviter les appels répétés / rate-limit
    artistRelatedCache: new Map(),
    artistTopCache: new Map(),
    fallbackChartCache: null,

    // État QCM du joueur local pour la manche courante
    myArtistAnswered: false,
    myTitleAnswered: false,
    myArtistChoice: null,
    myTitleChoice: null,
    myArtistCorrect: false,
    myTitleCorrect: false,
    currentArtistOptions: [],
    currentTitleOptions: [],

    players: [], // Liste issue de Supabase Presence
    scores: {}, // { [playerId]: number }
    roundProgress: {}, // { [playerId]: { artist, title, artistAnswered, titleAnswered, skipped } }
    firstArtistFound: false,
    firstTitleFound: false,
  },
};

/* ==========================================================================
   2. Références DOM
   ========================================================================== */
const dom = {
  // Écrans
  homeScreen: document.getElementById("home-screen"),
  lobbyScreen: document.getElementById("lobby-screen"),
  gameScreen: document.getElementById("game-screen"),
  summaryScreen: document.getElementById("summary-screen"),

  // Topbar
  logoBtn: document.getElementById("logo-btn"),
  muteBtn: document.getElementById("mute-btn"),
  volumeSlider: document.getElementById("volume-slider"),
  streakCount: document.getElementById("streak-count"),

  // Config Supabase
  toggleSbConfigBtn: document.getElementById("toggle-sb-config-btn"),
  sbConfigPanel: document.getElementById("sb-config-panel"),
  sbUrlInput: document.getElementById("sb-url-input"),
  sbKeyInput: document.getElementById("sb-key-input"),
  saveSbConfigBtn: document.getElementById("save-sb-config-btn"),
  sbConfigStatus: document.getElementById("sb-config-status"),

  // Accueil Multijoueur & Solo
  mpPseudoInput: document.getElementById("mp-pseudo-input"),
  roomCodeInput: document.getElementById("room-code-input"),
  joinRoomBtn: document.getElementById("join-room-btn"),
  mpGenreSelect: document.getElementById("mp-genre-select"),
  mpPlaylistInput: document.getElementById("mp-playlist-input"),
  createRoomBtn: document.getElementById("create-room-btn"),

  dailyDateLabel: document.getElementById("daily-date-label"),
  dailyStatusNote: document.getElementById("daily-status-note"),
  startDailyBtn: document.getElementById("start-daily-btn"),
  genreSelect: document.getElementById("genre-select"),
  startRandomBtn: document.getElementById("start-random-btn"),
  playlistInput: document.getElementById("playlist-input"),
  startPlaylistBtn: document.getElementById("start-playlist-btn"),
  loadingBanner: document.getElementById("loading-banner"),
  loadingText: document.getElementById("loading-text"),
  errorBanner: document.getElementById("error-banner"),

  // Lobby & Paramètres
  lobbyRoomCode: document.getElementById("lobby-room-code"),
  lobbyModeSummary: document.getElementById("lobby-mode-summary"),
  copyRoomCodeBtn: document.getElementById("copy-room-code-btn"),
  leaveRoomBtn: document.getElementById("leave-room-btn"),
  lobbyCopyFeedback: document.getElementById("lobby-copy-feedback"),

  lobbySettingsCard: document.getElementById("lobby-settings-card"),
  lobbySettingsRoleBadge: document.getElementById("lobby-settings-role-badge"),
  diffHardBtn: document.getElementById("diff-hard-btn"),
  diffEasyBtn: document.getElementById("diff-easy-btn"),
  lobbyTrackCountSelect: document.getElementById("lobby-track-count-select"),
  lobbyGenreSelect: document.getElementById("lobby-genre-select"),
  lobbyPlaylistInput: document.getElementById("lobby-playlist-input"),
  lobbyClearPlaylistBtn: document.getElementById("lobby-clear-playlist-btn"),
  lobbySourceHint: document.getElementById("lobby-source-hint"),
  lobbySameRoomToggle: document.getElementById("lobby-same-room-toggle"),
  lobbySettingsSummaryLine: document.getElementById("lobby-settings-summary-line"),

  lobbyPlayerCount: document.getElementById("lobby-player-count"),
  lobbyPlayersList: document.getElementById("lobby-players-list"),
  lobbyHostControls: document.getElementById("lobby-host-controls"),
  lobbyStartBtn: document.getElementById("lobby-start-btn"),
  lobbyStartError: document.getElementById("lobby-start-error"),
  lobbyGuestWait: document.getElementById("lobby-guest-wait"),

  // Jeu
  gameModeLabel: document.getElementById("game-mode-label"),
  roundCounter: document.getElementById("round-counter"),
  liveScore: document.getElementById("live-score"),
  maxScoreWrapper: document.getElementById("max-score-wrapper"),
  maxScore: document.getElementById("max-score"),
  gameLayout: document.getElementById("game-layout"),
  mpScoreboardCard: document.getElementById("mp-scoreboard-card"),
  mpScoreboardList: document.getElementById("mp-scoreboard-list"),
  equalizer: document.getElementById("equalizer"),
  timerSeconds: document.getElementById("timer-seconds"),
  progressFill: document.getElementById("progress-fill"),
  sameRoomBanner: document.getElementById("same-room-banner"),
  sameRoomBannerText: document.getElementById("same-room-banner-text"),
  artistBadge: document.getElementById("artist-badge"),
  artistBadgeText: document.getElementById("artist-badge-text"),
  titleBadge: document.getElementById("title-badge"),
  titleBadgeText: document.getElementById("title-badge-text"),
  waitingPlayersBanner: document.getElementById("waiting-players-banner"),
  waitingPlayersText: document.getElementById("waiting-players-text"),
  waitingCountdownBadge: document.getElementById("waiting-countdown-badge"),

  // Saisie libre (Difficile / Solo)
  guessForm: document.getElementById("guess-form"),
  guessInput: document.getElementById("guess-input"),
  submitGuessBtn: document.getElementById("submit-guess-btn"),

  // QCM Kahoot (Facile)
  kahootChoices: document.getElementById("kahoot-choices"),
  artistChoiceStatus: document.getElementById("artist-choice-status"),
  artistChoicesGrid: document.getElementById("artist-choices-grid"),
  titleChoiceStatus: document.getElementById("title-choice-status"),
  titleChoicesGrid: document.getElementById("title-choices-grid"),

  feedbackMessage: document.getElementById("feedback-message"),
  replayClipBtn: document.getElementById("replay-clip-btn"),
  skipBtn: document.getElementById("skip-btn"),

  // Révélation & Décompte 5..1
  revealCard: document.getElementById("reveal-card"),
  revealCover: document.getElementById("reveal-cover"),
  revealStatus: document.getElementById("reveal-status"),
  revealTitle: document.getElementById("reveal-title"),
  revealArtist: document.getElementById("reveal-artist"),
  nextCountdownLabel: document.getElementById("next-countdown-label"),
  nextCountdownNumber: document.getElementById("next-countdown-number"),

  // Résumé
  summaryModeTag: document.getElementById("summary-mode-tag"),
  finalScore: document.getElementById("final-score"),
  finalMaxWrapper: document.getElementById("final-max-wrapper"),
  finalMaxScore: document.getElementById("final-max-score"),
  summaryComment: document.getElementById("summary-comment"),
  mpPodium: document.getElementById("mp-podium"),
  summaryTracks: document.getElementById("summary-tracks"),
  shareBtn: document.getElementById("share-btn"),
  mpReplayLobbyBtn: document.getElementById("mp-replay-lobby-btn"),
  backHomeBtn: document.getElementById("back-home-btn"),
  shareFeedback: document.getElementById("share-feedback"),

  // Audio
  audioPlayer: document.getElementById("audio-player"),
};

/* ==========================================================================
   3. Client API Deezer via JSONP (contourne CORS sans serveur)
   ========================================================================== */
function fetchDeezerJSONP(endpoint, timeoutMs = CONFIG.JSONP_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const callbackName = `dz_cb_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const separator = endpoint.includes("?") ? "&" : "?";
    const url = `${CONFIG.DEEZER_API_BASE}${endpoint}${separator}output=jsonp&callback=${callbackName}`;

    const script = document.createElement("script");
    let settled = false;

    const cleanup = () => {
      delete window[callbackName];
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Délai d'attente dépassé avec l'API Deezer."));
    }, timeoutMs);

    window[callbackName] = (data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      if (data && data.error) {
        reject(new Error(data.error.message || "Erreur renvoyée par Deezer."));
      } else {
        resolve(data);
      }
    };

    script.src = url;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error("Impossible de joindre l'API Deezer."));
    };

    document.body.appendChild(script);
  });
}

function extractPlayableTracks(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList.filter(
    (track) =>
      track &&
      typeof track.preview === "string" &&
      track.preview.startsWith("http") &&
      track.title &&
      track.artist &&
      track.artist.name
  );
}

function deduplicateTracks(tracks) {
  const seenIds = new Set();
  const seenKeys = new Set();
  const result = [];

  for (const track of tracks) {
    if (seenIds.has(track.id)) continue;
    const normKey = `${normalizeText(track.artist.name)}::${normalizeText(getCleanTrackTitle(track))}`;
    if (seenKeys.has(normKey)) continue;
    seenIds.add(track.id);
    seenKeys.add(normKey);
    result.push(track);
  }
  return result;
}

/* ==========================================================================
   4. Générateur déterministe (Mulberry32) & Utilitaires
   ========================================================================== */
function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatFrenchDate(isoDate) {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function hashStringToSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle(array, seedStr) {
  const copy = [...array];
  const seedFn = hashStringToSeed(seedStr);
  const rand = mulberry32(seedFn());
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function randomShuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function getGenreLabel(genreValue) {
  const option = Array.from(dom.lobbyGenreSelect.options).find(
    (opt) => opt.value === String(genreValue)
  );
  return option ? option.textContent : "🌍 Top Hits (Général)";
}

function buildModeLabel(roomCode, settings) {
  if (settings.playlistValue && settings.playlistValue.trim()) {
    return `Salon ${roomCode} · Playlist perso`;
  }
  return `Salon ${roomCode} · ${getGenreLabel(settings.genreValue)}`;
}

function copyTextFallback(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (ok) resolve();
      else reject(new Error("Copie impossible"));
    } catch (err) {
      reject(err);
    }
  });
}

/* ==========================================================================
   5. Normalisation & Validation souple (Fuzzy Matching / Levenshtein)
   ========================================================================== */
function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .split(" - ")[0]
    .replace(/ (feat|ft|featuring) .*/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix = Array.from({ length: b.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = b[i - 1] === a[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[b.length][a.length];
}

function evaluateMatch(rawGuess, rawTarget) {
  const guess = normalizeText(rawGuess);
  const target = normalizeText(rawTarget);

  if (!guess || !target) return "miss";
  if (guess === target) return "exact";

  const maxAllowedTypos =
    target.length >= 12 ? 3 : target.length >= 7 ? 2 : target.length >= 4 ? 1 : 0;
  const dist = levenshteinDistance(guess, target);

  if (dist <= maxAllowedTypos) return "exact";
  if (guess.length > target.length + 2 && guess.includes(target)) return "exact";
  if (dist <= maxAllowedTypos + 1 && target.length >= 4) return "close";

  return "miss";
}

function checkTrackGuess(rawGuess, targetArtist, targetTitle, alreadyArtist, alreadyTitle) {
  let foundArtist = false;
  let foundTitle = false;
  let closeHint = false;

  if (!alreadyArtist) {
    const res = evaluateMatch(rawGuess, targetArtist);
    if (res === "exact") foundArtist = true;
    else if (res === "close") closeHint = true;
  }

  if (!alreadyTitle) {
    const res = evaluateMatch(rawGuess, targetTitle);
    if (res === "exact") foundTitle = true;
    else if (res === "close") closeHint = true;
  }

  // Vérification si "Artiste + Titre" ont été tapés ensemble
  if (!alreadyArtist || !alreadyTitle) {
    const combinedGuess = normalizeText(rawGuess);
    const normArtist = normalizeText(targetArtist);
    const normTitle = normalizeText(targetTitle);

    if (!alreadyArtist && !foundArtist && normArtist.length >= 3 && combinedGuess.includes(normArtist)) {
      foundArtist = true;
    }
    if (!alreadyTitle && !foundTitle && normTitle.length >= 3 && combinedGuess.includes(normTitle)) {
      foundTitle = true;
    }
  }

  return { foundArtist, foundTitle, closeHint };
}

/* ==========================================================================
   6. Chargement des morceaux Deezer
   ========================================================================== */
async function loadDailyTracks() {
  const today = getTodayKey();
  const data = await fetchDeezerJSONP("/chart/0/tracks?limit=100");
  const playable = deduplicateTracks(extractPlayableTracks(data.data)).sort(
    (a, b) => a.id - b.id
  );
  if (playable.length < CONFIG.TRACKS_PER_GAME) {
    throw new Error("Pas assez d'extraits disponibles aujourd'hui sur Deezer.");
  }
  return deterministicShuffle(playable, `daily-${today}`).slice(0, CONFIG.TRACKS_PER_GAME);
}

async function fetchGenrePool(genreValue) {
  if (genreValue.startsWith("playlist:")) {
    const playlistId = genreValue.split(":")[1];
    return fetchPlaylistPool(playlistId);
  }

  let endpoint = `/chart/${genreValue}/tracks?limit=100`;
  if (genreValue === "french") {
    endpoint = `/search/track?q=${encodeURIComponent("variété française")}&limit=100`;
  }
  const data = await fetchDeezerJSONP(endpoint);
  const playable = deduplicateTracks(extractPlayableTracks(data.data));
  if (playable.length === 0) {
    throw new Error("Trop peu d'extraits audio disponibles pour cette catégorie.");
  }
  return playable;
}

async function fetchPlaylistPool(inputValue) {
  const trimmed = String(inputValue || "").trim();
  const match = trimmed.match(/playlist\/(\d+)/) || trimmed.match(/^(\d+)$/);
  if (!match) throw new Error("Lien ou identifiant de playlist Deezer invalide.");

  const playlistId = match[1];
  const data = await fetchDeezerJSONP(`/playlist/${playlistId}/tracks?limit=1000`);
  const playable = deduplicateTracks(extractPlayableTracks(data.data));
  if (playable.length === 0) {
    throw new Error("Cette playlist est vide, privée ou ne contient aucun extrait audio.");
  }
  return playable;
}

async function loadRandomTracks(genreValue, count = CONFIG.TRACKS_PER_GAME) {
  const playable = await fetchGenrePool(genreValue);
  if (playable.length < Math.min(CONFIG.TRACKS_PER_GAME, count)) {
    throw new Error("Trop peu d'extraits audio disponibles pour cette catégorie.");
  }
  return randomShuffle(playable).slice(0, Math.min(count, playable.length));
}

async function loadPlaylistTracks(inputValue, count = CONFIG.TRACKS_PER_GAME) {
  const playable = await fetchPlaylistPool(inputValue);
  return randomShuffle(playable).slice(0, Math.min(count, playable.length));
}

function buildPoolArtistMap(poolTracks) {
  const map = new Map();
  for (const track of poolTracks) {
    const artist = track.artist;
    if (!artist || !artist.id || !artist.name) continue;
    const existing = map.get(artist.id);
    const rank = track.rank || 0;
    if (!existing) {
      map.set(artist.id, {
        id: artist.id,
        name: artist.name,
        maxRank: rank,
        sampleTitle: getCleanTrackTitle(track),
      });
    } else if (rank > existing.maxRank) {
      existing.maxRank = rank;
      existing.sampleTitle = getCleanTrackTitle(track);
    }
  }
  return map;
}

async function loadMultiplayerTracksAndPool(settings) {
  const pool =
    settings.playlistValue && settings.playlistValue.trim()
      ? await fetchPlaylistPool(settings.playlistValue)
      : await fetchGenrePool(settings.genreValue);

  const requestedCount = Math.max(1, parseInt(settings.trackCount, 10) || CONFIG.TRACKS_PER_GAME);
  const actualCount = Math.min(requestedCount, pool.length);
  const tracks = randomShuffle(pool).slice(0, actualCount);
  const poolArtistMap = buildPoolArtistMap(pool);

  return { tracks, pool, poolArtistMap };
}

/* ==========================================================================
   6b. Générateur QCM intelligent (Mode Facile Kahoot — vrais noms proches)
   ========================================================================== */
const EDITION_TAG_RE =
  /\s*[\(\[](?:[^)\]]*\b(?:remaster(?:ed)?|radio edit|single version|album version|bonus track|deluxe|anniversary|mono|stereo|live(?: at[^)\]]*)?|acoustic version|re-?recorded|original mix|extended mix|explicit|clean|version\s*\d*|edit|mix|ost|from\s+["']?[^)\]]+)[^)\]]*)[\)\]]/gi;

const DASH_EDITION_RE =
  /\s+-\s+(?:(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?|radio edit|single version|album version|live.*|acoustic.*|bonus track.*|deluxe.*|re-?recorded.*|original mix.*|extended mix.*|edit|mono|stereo|from\s+.*)$/i;

const UNWANTED_NAME_RE =
  /\b(karaoke|tribute|originally performed|made famous|instrumental version|lullaby|ringtone)\b/i;

const FRENCH_STOPWORDS = new Set([
  "le", "la", "les", "de", "des", "du", "un", "une", "et", "est", "en", "au", "aux",
  "je", "tu", "il", "elle", "nous", "vous", "ils", "elles", "me", "te", "se", "ne",
  "pas", "plus", "dans", "sur", "pour", "par", "avec", "sans", "sous", "mon", "ma",
  "mes", "ton", "ta", "tes", "son", "sa", "ses", "nos", "vos", "qui", "que", "quoi",
  "dont", "tout", "tous", "toute", "toutes", "mais", "ou", "donc", "ni", "car",
  "comme", "quand", "aussi", "rien", "encore", "toujours", "jamais", "bien", "mal",
  "etre", "avoir", "faire", "dire", "voir", "aller", "venir", "aimer", "amour",
  "coeur", "nuit", "vie", "jour", "temps", "monde", "fille", "femme", "homme",
  "moi", "toi", "lui", "eux", "cette", "cet", "ces", "chez", "vers", "sont", "suis",
]);

const ENGLISH_STOPWORDS = new Set([
  "the", "you", "your", "my", "me", "we", "our", "they", "their", "she", "he",
  "him", "her", "it", "is", "are", "was", "were", "be", "been", "to", "of", "in",
  "on", "at", "for", "with", "from", "up", "down", "out", "off", "over", "under",
  "and", "or", "but", "not", "no", "all", "can", "will", "just", "like", "know",
  "want", "need", "love", "baby", "heart", "night", "life", "world", "time", "one",
  "two", "more", "never", "ever", "gonna", "wanna", "gotta", "don", "won", "ain",
  "girls", "boys", "girl", "boy", "man", "woman", "back", "away", "feel", "good",
]);

const SHARED_WORD_STOPWORDS = new Set([
  ...FRENCH_STOPWORDS,
  ...ENGLISH_STOPWORDS,
  "that", "this", "what", "when", "where", "who", "why", "how", "have", "has",
  "had", "dont", "cant", "into", "than", "then", "very", "only", "still", "come",
  "give", "take", "make", "made", "been", "were", "here", "there", "some", "many",
  "much", "pour", "avec", "sans", "dans", "tout", "tous", "plus", "rien", "nous",
  "vous", "elle", "etre", "avoir", "feat", "part", "song",
]);

function getCleanTrackTitle(track) {
  const base = (track.title_short || track.title || "").trim();
  let cleaned = base.replace(EDITION_TAG_RE, "").replace(DASH_EDITION_RE, "").trim();
  // Retire d'éventuelles parenthèses vides ou tirets finaux
  cleaned = cleaned.replace(/\s*[-–—]\s*$/, "").replace(/\s{2,}/g, " ").trim();
  return cleaned || base || track.title || "Titre inconnu";
}

function detectLanguageHint(text) {
  const raw = String(text || "").toLowerCase();
  if (!raw) return "unknown";

  let frScore = 0;
  let enScore = 0;

  if (/[éèêëàâùûôîïçœæ]/.test(raw)) frScore += 3;
  if (/\b(?:l'|d'|j'|m'|t'|s'|n'|qu'|c')/.test(raw)) frScore += 3;

  const words = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  for (const w of words) {
    if (FRENCH_STOPWORDS.has(w)) frScore += 1.2;
    if (ENGLISH_STOPWORDS.has(w)) enScore += 1.2;
  }

  if (frScore >= 2 && frScore > enScore * 1.2) return "fr";
  if (enScore >= 2 && enScore > frScore * 1.2) return "en";
  return "unknown";
}

function extractMeaningfulWords(text) {
  return normalizeText(text)
    .split(" ")
    .filter((w) => w.length >= 4 && !SHARED_WORD_STOPWORDS.has(w));
}

function isArtistTooSimilar(candName, targetName) {
  const normCand = normalizeText(candName);
  const normTarget = normalizeText(targetName);
  if (!normCand || !normTarget) return true;
  if (normCand === normTarget) return true;
  // Bloque les collaborations contenant directement l'artiste cible
  if (/[&,]| feat| ft| featuring/i.test(candName) || /[&,]| feat| ft| featuring/i.test(targetName)) {
    if (normTarget.length >= 4 && normCand.includes(normTarget)) return true;
    if (normCand.length >= 4 && normTarget.includes(normCand)) return true;
  }
  return false;
}

function isTitleTooSimilar(candClean, targetClean) {
  const normCand = normalizeText(candClean);
  const normTarget = normalizeText(targetClean);
  if (!normCand || !normTarget) return true;
  if (normCand === normTarget) return true;
  if (normTarget.length >= 5 && normCand.includes(normTarget)) return true;
  if (normCand.length >= 5 && normTarget.includes(normCand)) return true;
  return false;
}

function languageMatchBonus(targetLang, candLang, matchBonus, mismatchPenalty) {
  if (targetLang === "unknown" || candLang === "unknown") return 0;
  return targetLang === candLang ? matchBonus : -mismatchPenalty;
}

async function fetchRelatedArtists(artistId) {
  if (!artistId) return [];
  if (state.mp.artistRelatedCache.has(artistId)) {
    return state.mp.artistRelatedCache.get(artistId);
  }
  try {
    const data = await fetchDeezerJSONP(
      `/artist/${artistId}/related?limit=25`,
      CONFIG.ENRICH_TIMEOUT_MS
    );
    const list = Array.isArray(data?.data)
      ? data.data.filter(
          (a) => a && a.id && a.name && !UNWANTED_NAME_RE.test(a.name)
        )
      : [];
    state.mp.artistRelatedCache.set(artistId, list);
    return list;
  } catch {
    return [];
  }
}

async function fetchArtistTopTracks(artistId) {
  if (!artistId) return [];
  if (state.mp.artistTopCache.has(artistId)) {
    return state.mp.artistTopCache.get(artistId);
  }
  try {
    const data = await fetchDeezerJSONP(
      `/artist/${artistId}/top?limit=10`,
      CONFIG.ENRICH_TIMEOUT_MS
    );
    const list = Array.isArray(data?.data)
      ? data.data.filter(
          (t) =>
            t &&
            t.title &&
            t.artist &&
            t.artist.name &&
            !UNWANTED_NAME_RE.test(t.title)
        )
      : [];
    state.mp.artistTopCache.set(artistId, list);
    return list;
  } catch {
    return [];
  }
}

async function getFallbackChartTracks() {
  if (state.mp.fallbackChartCache) return state.mp.fallbackChartCache;
  try {
    const data = await fetchDeezerJSONP("/chart/0/tracks?limit=100", CONFIG.ENRICH_TIMEOUT_MS);
    const list = deduplicateTracks(extractPlayableTracks(data?.data));
    state.mp.fallbackChartCache = list;
    return list;
  } catch {
    return [];
  }
}

async function buildEasyChoicesForTrack(track, poolTracks, poolArtistMap) {
  const targetArtistId = track.artist?.id;
  const targetArtistName = track.artist?.name || "Artiste inconnu";
  const targetCleanTitle = getCleanTrackTitle(track);
  const targetRank = track.rank || 500000;
  const targetLang = detectLanguageHint(`${targetCleanTitle} ${targetArtistName}`);
  const targetWords = extractMeaningfulWords(targetCleanTitle);
  const targetWordCount = normalizeText(targetCleanTitle).split(" ").filter(Boolean).length;
  const targetArtistWordCount = normalizeText(targetArtistName).split(" ").filter(Boolean).length;

  // 1. Récupère les vrais artistes proches & connus via Deezer (/related)
  const relatedArtists = await fetchRelatedArtists(targetArtistId);
  const relatedRankMap = new Map();
  relatedArtists.forEach((a, idx) => {
    if (a.id !== targetArtistId && !isArtistTooSimilar(a.name, targetArtistName)) {
      relatedRankMap.set(a.id, idx);
    }
  });

  // ------------------------------------------------------------------------
  // A. Sélection des 3 faux artistes (réels, connus et proches)
  // ------------------------------------------------------------------------
  const artistCandidatesMap = new Map();

  const registerArtistCandidate = (id, name, nbFan, poolMaxRank, sampleTitle, inPool) => {
    if (!name || UNWANTED_NAME_RE.test(name)) return;
    if (id && id === targetArtistId) return;
    if (isArtistTooSimilar(name, targetArtistName)) return;

    const norm = normalizeText(name);
    if (!norm) return;

    const existing = artistCandidatesMap.get(norm);
    if (existing) {
      existing.inPool = existing.inPool || inPool;
      existing.nbFan = Math.max(existing.nbFan, nbFan || 0);
      existing.poolMaxRank = Math.max(existing.poolMaxRank, poolMaxRank || 0);
      if (!existing.sampleTitle && sampleTitle) existing.sampleTitle = sampleTitle;
      return;
    }

    artistCandidatesMap.set(norm, {
      id,
      name,
      nbFan: nbFan || 0,
      poolMaxRank: poolMaxRank || 0,
      sampleTitle: sampleTitle || "",
      inPool,
      norm,
    });
  };

  // Source 1 : Artistes similaires Deezer
  for (const a of relatedArtists) {
    const poolInfo = poolArtistMap.get(a.id);
    registerArtistCandidate(
      a.id,
      a.name,
      a.nb_fan || 0,
      poolInfo?.maxRank || 0,
      poolInfo?.sampleTitle || "",
      Boolean(poolInfo)
    );
  }

  // Source 2 : Artistes de la même playlist / catégorie
  for (const info of poolArtistMap.values()) {
    registerArtistCandidate(
      info.id,
      info.name,
      0,
      info.maxRank || 0,
      info.sampleTitle || "",
      true
    );
  }

  // Complément si moins de 3 candidats (ex. minuscule playlist + échec réseau)
  if (artistCandidatesMap.size < 3) {
    const fallbackTracks = await getFallbackChartTracks();
    for (const ft of fallbackTracks) {
      registerArtistCandidate(
        ft.artist.id,
        ft.artist.name,
        0,
        ft.rank || 0,
        getCleanTrackTitle(ft),
        false
      );
    }
  }

  const scoreArtistCandidate = (cand) => {
    let score = 0;
    const relIdx = cand.id ? relatedRankMap.get(cand.id) : undefined;

    if (relIdx !== undefined) {
      // Bonus majeur pour les vrais artistes similaires Deezer
      score += 135 - relIdx * 3;
    }
    if (cand.inPool) {
      // Garantit la même époque / ambiance / playlist (ex: Classiques avant 2000)
      score += 90;
    }
    // Popularité (artistes connus en priorité)
    if (cand.nbFan > 0) {
      score += Math.min(42, Math.log10(cand.nbFan + 1) * 7.2);
    } else if (cand.poolMaxRank > 0) {
      score += Math.min(34, cand.poolMaxRank / 28000);
    }
    // Cohérence de langue si connue
    const candLang = detectLanguageHint(`${cand.sampleTitle} ${cand.name}`);
    score += languageMatchBonus(targetLang, candLang, 22, 18);

    // Proximité de notoriété et de format du nom
    if (cand.poolMaxRank > 0) {
      const rankDiff = Math.abs(targetRank - cand.poolMaxRank);
      score += Math.max(0, 12 - rankDiff / 75000);
    }
    const candWordCount = normalizeText(cand.name).split(" ").filter(Boolean).length;
    if (candWordCount === targetArtistWordCount) score += 5;

    // Légère variabilité pour ne pas afficher toujours exactement les mêmes leurres
    score += Math.random() * 14;
    return score;
  };

  const wrongArtists = Array.from(artistCandidatesMap.values())
    .sort((a, b) => scoreArtistCandidate(b) - scoreArtistCandidate(a))
    .slice(0, 3)
    .map((c) => c.name);

  // ------------------------------------------------------------------------
  // B. Sélection des 3 faux titres (réels, connus, proches et d'artistes variés)
  // ------------------------------------------------------------------------
  const titleCandidatesMap = new Map();

  const registerTitleCandidate = (candTrack, isFromPool) => {
    if (!candTrack || !candTrack.artist || !candTrack.title) return;
    if (candTrack.artist.id === targetArtistId) return;
    if (isArtistTooSimilar(candTrack.artist.name, targetArtistName)) return;

    const cleanTitle = getCleanTrackTitle(candTrack);
    if (!cleanTitle || UNWANTED_NAME_RE.test(cleanTitle)) return;
    if (isTitleTooSimilar(cleanTitle, targetCleanTitle)) return;

    const normTitle = normalizeText(cleanTitle);
    if (!normTitle) return;

    const existing = titleCandidatesMap.get(normTitle);
    if (existing) {
      existing.isFromPool = existing.isFromPool || isFromPool;
      existing.rank = Math.max(existing.rank, candTrack.rank || 0);
      return;
    }

    titleCandidatesMap.set(normTitle, {
      cleanTitle,
      normTitle,
      artistId: candTrack.artist.id,
      artistName: candTrack.artist.name,
      rank: candTrack.rank || 0,
      isFromPool,
    });
  };

  // Source 1 : Morceaux de la même playlist / catégorie
  let relatedInPoolArtists = new Set();
  for (const pt of poolTracks) {
    if (pt.id === track.id) continue;
    registerTitleCandidate(pt, true);
    if (pt.artist?.id && relatedRankMap.has(pt.artist.id)) {
      relatedInPoolArtists.add(pt.artist.id);
    }
  }

  // Source 2 : Si la playlist a peu d'artistes similaires, va chercher les vrais
  // gros hits des meilleurs artistes similaires via /artist/{id}/top
  if (relatedInPoolArtists.size < 4 && relatedArtists.length > 0) {
    const topRelatedIds = [...relatedArtists]
      .filter((a) => a.id !== targetArtistId && !isArtistTooSimilar(a.name, targetArtistName))
      .sort((a, b) => {
        // Priorise la pertinence Deezer combinée à la notoriété (nb_fan)
        const idxA = relatedRankMap.get(a.id) ?? 25;
        const idxB = relatedRankMap.get(b.id) ?? 25;
        const scoreA = (25 - idxA) * 3 + Math.log10((a.nb_fan || 1) + 1) * 10;
        const scoreB = (25 - idxB) * 3 + Math.log10((b.nb_fan || 1) + 1) * 10;
        return scoreB - scoreA;
      })
      .filter((a) => !relatedInPoolArtists.has(a.id))
      .slice(0, 4)
      .map((a) => a.id);

    if (topRelatedIds.length > 0) {
      const topLists = await Promise.all(topRelatedIds.map((id) => fetchArtistTopTracks(id)));
      for (const list of topLists) {
        for (const t of list) {
          registerTitleCandidate(t, false);
        }
      }
    }
  }

  // Source 3 : Filet de sécurité via le Top Hits Deezer si encore trop peu de titres
  if (titleCandidatesMap.size < 6) {
    const fallbackTracks = await getFallbackChartTracks();
    for (const ft of fallbackTracks) {
      registerTitleCandidate(ft, false);
    }
  }

  const scoreTitleCandidate = (cand) => {
    let score = 0;
    const relIdx = cand.artistId ? relatedRankMap.get(cand.artistId) : undefined;

    if (relIdx !== undefined) {
      // Titre d'un artiste directement similaire
      score += 130 - relIdx * 3;
    }
    if (cand.isFromPool) {
      // Titre de la même playlist / époque / genre
      score += 70;
    }

    // Cohérence de langue
    const candLang = detectLanguageHint(`${cand.cleanTitle} ${cand.artistName}`);
    score += languageMatchBonus(targetLang, candLang, 30, 22);

    // Popularité (vrais titres connus) + proximité de notoriété
    score += Math.min(35, (cand.rank || 0) / 30000);
    if (cand.rank > 0 && targetRank > 0) {
      score += Math.max(0, 14 - Math.abs(targetRank - cand.rank) / 65000);
    }

    // Proximité de longueur et de structure du titre
    const candWordCount = cand.normTitle.split(" ").filter(Boolean).length;
    score += Math.max(0, 12 - Math.abs(targetWordCount - candWordCount) * 4);
    score += Math.max(0, 10 - Math.abs(targetCleanTitle.length - cand.cleanTitle.length) * 0.55);

    // Bonus si mot significatif en commun (effet Kahoot redoutable !)
    if (targetWords.length > 0) {
      const candWords = extractMeaningfulWords(cand.cleanTitle);
      if (candWords.some((w) => targetWords.includes(w))) {
        score += 18;
      }
    }

    // Légère variabilité entre les parties
    score += Math.random() * 15;
    return score;
  };

  const rankedTitles = Array.from(titleCandidatesMap.values()).sort(
    (a, b) => scoreTitleCandidate(b) - scoreTitleCandidate(a)
  );

  // Privilégie 3 artistes différents pour les 3 faux titres (évite de griller la réponse)
  const wrongTitles = [];
  const usedArtistNorms = new Set();

  for (const cand of rankedTitles) {
    if (wrongTitles.length >= 3) break;
    const aNorm = normalizeText(cand.artistName);
    if (usedArtistNorms.has(aNorm)) continue;
    usedArtistNorms.add(aNorm);
    wrongTitles.push(cand.cleanTitle);
  }

  // Si besoin (< 3 artistes distincts), complète avec les meilleurs titres restants
  if (wrongTitles.length < 3) {
    const usedTitleSet = new Set(wrongTitles.map((t) => normalizeText(t)));
    for (const cand of rankedTitles) {
      if (wrongTitles.length >= 3) break;
      if (usedTitleSet.has(cand.normTitle)) continue;
      usedTitleSet.add(cand.normTitle);
      wrongTitles.push(cand.cleanTitle);
    }
  }

  // Assemblage + mélange aléatoire final
  const artistEntries = randomShuffle([
    { label: targetArtistName, isCorrect: true },
    ...wrongArtists.map((label) => ({ label, isCorrect: false })),
  ]);
  const titleEntries = randomShuffle([
    { label: targetCleanTitle, isCorrect: true },
    ...wrongTitles.map((label) => ({ label, isCorrect: false })),
  ]);

  return {
    artistOptions: artistEntries.map((e) => e.label),
    correctArtistIndex: artistEntries.findIndex((e) => e.isCorrect),
    titleOptions: titleEntries.map((e) => e.label),
    correctTitleIndex: titleEntries.findIndex((e) => e.isCorrect),
  };
}

async function hostEnsureRoundOptions(roundIndex) {
  if (!state.mp.isHost) return null;
  if (roundIndex < 0 || roundIndex >= state.tracks.length) return null;
  if (state.mp.roundOptions[roundIndex]) return state.mp.roundOptions[roundIndex];
  if (state.mp.pendingOptionsPromises[roundIndex]) {
    return state.mp.pendingOptionsPromises[roundIndex];
  }

  const track = state.tracks[roundIndex];
  const promise = buildEasyChoicesForTrack(
    track,
    state.mp.poolTracks,
    state.mp.poolArtistMap
  )
    .then((opts) => {
      state.mp.roundOptions[roundIndex] = opts;
      delete state.mp.pendingOptionsPromises[roundIndex];
      return opts;
    })
    .catch((err) => {
      delete state.mp.pendingOptionsPromises[roundIndex];
      throw err;
    });

  state.mp.pendingOptionsPromises[roundIndex] = promise;
  return promise;
}

/* ==========================================================================
   7. Navigation, Chronomètres & Helpers UI
   ========================================================================== */
function switchScreen(screenEl) {
  [dom.homeScreen, dom.lobbyScreen, dom.gameScreen, dom.summaryScreen].forEach((el) =>
    el.classList.remove("active")
  );
  screenEl.classList.add("active");
}

function setLoading(isLoading, message = "Chargement des extraits depuis Deezer...") {
  dom.loadingText.textContent = message;
  dom.loadingBanner.classList.toggle("hidden", !isLoading);
  if (isLoading) dom.errorBanner.classList.add("hidden");
}

function showError(message) {
  dom.errorBanner.textContent = message;
  dom.errorBanner.classList.remove("hidden");
}

function setFeedback(text, type) {
  dom.feedbackMessage.textContent = text;
  dom.feedbackMessage.className = `feedback-message ${type}`;
}

function stopAudioSilent() {
  dom.audioPlayer.pause();
  dom.audioPlayer.removeAttribute("src");
  dom.audioPlayer.load();
}

function stopAllTimersAndAudio() {
  clearInterval(state.timerId);
  clearInterval(state.nextRoundTimerId);
  state.timerId = null;
  state.nextRoundTimerId = null;
  dom.audioPlayer.pause();
  dom.equalizer.classList.remove("playing");
}

/**
 * Décompte principal de 30s : met à jour le chrono global ET le décompte
 * "En attente des autres joueurs" si le joueur a déjà trouvé/répondu ou passé.
 */
function startRoundCountdown(onExpire) {
  clearInterval(state.timerId);
  const startTime = Date.now();
  const durationMs = CONFIG.CLIP_DURATION_SEC * 1000;

  state.timerId = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const remainingMs = Math.max(0, durationMs - elapsed);
    const remainingSec = Math.ceil(remainingMs / 1000);

    state.timeLeft = remainingSec;
    dom.timerSeconds.textContent = remainingSec;
    dom.progressFill.style.width = `${(remainingMs / durationMs) * 100}%`;

    if (state.isWaitingOthers) {
      dom.waitingCountdownBadge.textContent = `${remainingSec}s`;
    }

    if (remainingMs <= 0) {
      clearInterval(state.timerId);
      state.timerId = null;
      onExpire();
    }
  }, 100);
}

/**
 * Décompte automatique de 5 secondes ("Prochain titre dans 5, 4, 3, 2, 1")
 */
function startNextTrackCountdown(isLastRound, onComplete) {
  clearInterval(state.nextRoundTimerId);
  let secondsRemaining = CONFIG.NEXT_TRACK_DELAY_SEC;

  dom.nextCountdownLabel.textContent = isLastRound
    ? "Résultats dans"
    : "Prochain titre dans";
  dom.nextCountdownNumber.textContent = secondsRemaining;

  state.nextRoundTimerId = setInterval(() => {
    secondsRemaining -= 1;
    if (secondsRemaining > 0) {
      dom.nextCountdownNumber.textContent = secondsRemaining;
    } else {
      clearInterval(state.nextRoundTimerId);
      state.nextRoundTimerId = null;
      onComplete();
    }
  }, 1000);
}

function playPreviewUrl(previewUrl) {
  if (!previewUrl) return;
  dom.audioPlayer.src = previewUrl;
  dom.audioPlayer.currentTime = 0;
  dom.audioPlayer
    .play()
    .then(() => dom.equalizer.classList.add("playing"))
    .catch(() => {
      dom.feedbackMessage.textContent = "Clique sur « 🔊 Relancer le son » si l'audio ne démarre pas.";
    });
}

function enterWaitingOthersState(labelText) {
  state.isWaitingOthers = true;
  dom.guessInput.disabled = true;
  dom.submitGuessBtn.disabled = true;
  dom.skipBtn.disabled = true;

  dom.waitingPlayersText.textContent = labelText;
  dom.waitingCountdownBadge.textContent = `${state.timeLeft}s`;
  dom.waitingPlayersBanner.classList.remove("hidden");
}

function configureModeSpecificGameUI(difficulty, sameRoom, isHost) {
  const isEasy = difficulty === "easy";

  // Affichage Saisie libre vs QCM Kahoot
  dom.guessForm.classList.toggle("hidden", isEasy);
  dom.kahootChoices.classList.toggle("hidden", !isEasy);

  // Affichage Bannière & bouton audio pour le mode "même pièce"
  if (sameRoom) {
    dom.sameRoomBanner.classList.remove("hidden");
    if (isHost) {
      dom.sameRoomBanner.classList.add("is-host-audio");
      dom.sameRoomBannerText.textContent =
        "🔊 Mode « même pièce » actif : la musique sort uniquement de ton appareil (invités muets).";
      dom.replayClipBtn.classList.remove("hidden");
    } else {
      dom.sameRoomBanner.classList.remove("is-host-audio");
      dom.sameRoomBannerText.textContent =
        "📻 Mode « même pièce » : écoute la musique depuis l'appareil de l'hôte.";
      dom.replayClipBtn.classList.add("hidden");
    }
  } else {
    dom.sameRoomBanner.classList.add("hidden");
    dom.sameRoomBanner.classList.remove("is-host-audio");
    dom.replayClipBtn.classList.remove("hidden");
  }
}

/* ==========================================================================
   7b. Rendu des boutons QCM Kahoot (Mode Facile)
   ========================================================================== */
function renderKahootCategory(gridEl, category, options) {
  gridEl.innerHTML = "";
  options.forEach((label, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `kahoot-btn opt-${idx % 4}`;
    btn.dataset.category = category;
    btn.dataset.index = String(idx);

    const shapeSpan = document.createElement("span");
    shapeSpan.className = "kahoot-shape";
    shapeSpan.textContent = KAHOOT_SHAPES[idx % 4];

    const labelSpan = document.createElement("span");
    labelSpan.className = "kahoot-label";
    labelSpan.textContent = label;

    const iconSpan = document.createElement("span");
    iconSpan.className = "kahoot-result-icon";

    btn.appendChild(shapeSpan);
    btn.appendChild(labelSpan);
    btn.appendChild(iconSpan);

    btn.addEventListener("click", () => handleKahootChoiceClick(category, idx));
    gridEl.appendChild(btn);
  });
}

function lockKahootCategoryButtons(gridEl, selectedIndex) {
  const buttons = gridEl.querySelectorAll(".kahoot-btn");
  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    if (idx === selectedIndex) {
      btn.classList.add("is-selected");
    } else {
      btn.classList.add("is-dimmed");
    }
  });
}

function markKahootChoiceResult(gridEl, statusEl, selectedIndex, isCorrect) {
  const buttons = gridEl.querySelectorAll(".kahoot-btn");
  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    const iconSpan = btn.querySelector(".kahoot-result-icon");
    if (idx === selectedIndex) {
      btn.classList.remove("is-dimmed", "is-selected");
      btn.classList.add(isCorrect ? "is-correct" : "is-wrong");
      if (iconSpan) iconSpan.textContent = isCorrect ? "✅" : "❌";
    } else {
      btn.classList.add("is-dimmed");
    }
  });

  if (statusEl) {
    statusEl.textContent = isCorrect ? "✅ Trouvé !" : "❌ Raté";
    statusEl.className = `kahoot-status-pill ${isCorrect ? "is-correct" : "is-wrong"}`;
  }
}

function revealKahootCategoryAnswer(gridEl, statusEl, correctIndex, selectedIndex) {
  const buttons = gridEl.querySelectorAll(".kahoot-btn");
  buttons.forEach((btn, idx) => {
    btn.disabled = true;
    const iconSpan = btn.querySelector(".kahoot-result-icon");
    btn.classList.remove("is-selected");

    if (idx === correctIndex) {
      btn.classList.remove("is-dimmed", "is-wrong");
      btn.classList.add("is-correct");
      if (iconSpan) iconSpan.textContent = "✅";
    } else if (selectedIndex !== null && idx === selectedIndex) {
      btn.classList.remove("is-dimmed");
      btn.classList.add("is-wrong");
      if (iconSpan) iconSpan.textContent = "❌";
    } else {
      btn.classList.add("is-dimmed");
    }
  });

  if (statusEl && selectedIndex === null) {
    statusEl.textContent = "⏱️ Non répondu";
    statusEl.className = "kahoot-status-pill is-wrong";
  }
}

function handleKahootChoiceClick(category, choiceIndex) {
  if (state.mode !== "multiplayer" || state.roundResolved || state.hasSkipped) return;
  if (state.mp.matchSettings.difficulty !== "easy") return;

  if (category === "artist") {
    if (state.mp.myArtistAnswered) return;
    state.mp.myArtistAnswered = true;
    state.mp.myArtistChoice = choiceIndex;
    lockKahootCategoryButtons(dom.artistChoicesGrid, choiceIndex);
    dom.artistChoiceStatus.textContent = "Verrouillé...";
  } else if (category === "title") {
    if (state.mp.myTitleAnswered) return;
    state.mp.myTitleAnswered = true;
    state.mp.myTitleChoice = choiceIndex;
    lockKahootCategoryButtons(dom.titleChoicesGrid, choiceIndex);
    dom.titleChoiceStatus.textContent = "Verrouillé...";
  } else {
    return;
  }

  sendBroadcast({
    type: "QUIZ_ANSWER",
    senderId: state.mp.playerId,
    senderName: state.mp.playerName,
    category,
    choiceIndex,
    timeLeft: state.timeLeft,
  });
}

/* ==========================================================================
   8. Moteur SOLO
   ========================================================================== */
async function startSoloGame(mode) {
  await leaveMultiplayerRoom();
  setLoading(true);
  stopAllTimersAndAudio();

  try {
    let tracks = [];
    if (mode === "daily") {
      state.modeLabel = `Blindtest du jour (${formatFrenchDate(getTodayKey())})`;
      tracks = await loadDailyTracks();
    } else if (mode === "random") {
      const selectedOption = dom.genreSelect.options[dom.genreSelect.selectedIndex];
      state.modeLabel = `Entraînement · ${selectedOption.textContent}`;
      tracks = await loadRandomTracks(dom.genreSelect.value);
    } else if (mode === "playlist") {
      state.modeLabel = "Playlist Deezer";
      tracks = await loadPlaylistTracks(dom.playlistInput.value);
    }

    state.mode = mode;
    state.tracks = tracks;
    state.currentIndex = 0;
    state.score = 0;
    state.history = [];

    // Configuration UI Solo (toujours mode saisie libre + audio local)
    configureModeSpecificGameUI("hard", false, true);
    dom.gameLayout.classList.remove("multiplayer");
    dom.mpScoreboardCard.classList.add("hidden");
    dom.maxScoreWrapper.classList.remove("hidden");
    dom.maxScore.textContent = tracks.length * 2;
    dom.liveScore.textContent = "0";
    dom.gameModeLabel.textContent = state.modeLabel;

    setLoading(false);
    switchScreen(dom.gameScreen);
    startSoloRound();
  } catch (err) {
    setLoading(false);
    showError(err.message || "Une erreur est survenue lors du chargement.");
  }
}

function startSoloRound() {
  clearInterval(state.nextRoundTimerId);
  const track = state.tracks[state.currentIndex];
  state.artistFound = false;
  state.titleFound = false;
  state.hasSkipped = false;
  state.isWaitingOthers = false;
  state.roundResolved = false;
  state.timeLeft = CONFIG.CLIP_DURATION_SEC;

  dom.roundCounter.textContent = `${state.currentIndex + 1} / ${state.tracks.length}`;
  dom.timerSeconds.textContent = CONFIG.CLIP_DURATION_SEC;
  dom.progressFill.style.width = "100%";

  dom.artistBadge.className = "guess-badge pending";
  dom.artistBadgeText.textContent = "Artiste à trouver";
  dom.titleBadge.className = "guess-badge pending";
  dom.titleBadgeText.textContent = "Titre à trouver";

  dom.waitingPlayersBanner.classList.add("hidden");
  dom.guessInput.value = "";
  dom.guessInput.disabled = false;
  dom.submitGuessBtn.disabled = false;
  dom.feedbackMessage.textContent = "";
  dom.feedbackMessage.className = "feedback-message";
  dom.revealCard.classList.add("hidden");
  dom.skipBtn.disabled = false;
  dom.skipBtn.textContent = "Passer ⏭";

  playPreviewUrl(track.preview);
  dom.guessInput.focus();
  startRoundCountdown(() => resolveSoloRound("⏱️ Temps écoulé !"));
}

function handleSoloGuess(rawGuess) {
  const track = state.tracks[state.currentIndex];
  const { foundArtist, foundTitle, closeHint } = checkTrackGuess(
    rawGuess,
    track.artist.name,
    track.title,
    state.artistFound,
    state.titleFound
  );

  let newlyFound = false;
  if (foundArtist) {
    state.artistFound = true;
    state.score += 1;
    newlyFound = true;
    dom.artistBadge.className = "guess-badge found";
    dom.artistBadgeText.textContent = track.artist.name;
  }
  if (foundTitle) {
    state.titleFound = true;
    state.score += 1;
    newlyFound = true;
    dom.titleBadge.className = "guess-badge found";
    dom.titleBadgeText.textContent = track.title;
  }

  dom.liveScore.textContent = state.score;

  if (state.artistFound && state.titleFound) {
    resolveSoloRound("🎉 Carton plein !");
    return;
  }

  if (newlyFound) {
    setFeedback("Bien joué ! Continue pour trouver l'autre élément.", "success");
  } else if (closeHint) {
    setFeedback("💦 Tu chauffes ! Vérifie l'orthographe.", "close");
  } else {
    setFeedback("Ce n'est pas ça, réessaie !", "error");
    triggerInputShake();
  }
}

function resolveSoloRound(statusMessage) {
  if (state.roundResolved) return;
  state.roundResolved = true;
  clearInterval(state.timerId);

  const track = state.tracks[state.currentIndex];
  dom.guessInput.disabled = true;
  dom.submitGuessBtn.disabled = true;
  dom.skipBtn.disabled = true;

  dom.artistBadgeText.textContent = track.artist.name;
  dom.titleBadgeText.textContent = track.title;

  dom.revealCover.src = track.album?.cover_medium || "";
  dom.revealStatus.textContent = statusMessage;
  dom.revealTitle.textContent = track.title;
  dom.revealArtist.textContent = track.artist.name;
  dom.revealCard.classList.remove("hidden");

  state.history.push({
    track,
    artistFound: state.artistFound,
    titleFound: state.titleFound,
  });

  const isLastRound = state.currentIndex + 1 >= state.tracks.length;
  startNextTrackCountdown(isLastRound, () => {
    if (!isLastRound) {
      state.currentIndex += 1;
      startSoloRound();
    } else {
      finishSoloGame();
    }
  });
}

function finishSoloGame() {
  stopAllTimersAndAudio();
  switchScreen(dom.summaryScreen);

  const maxScore = state.tracks.length * 2;
  dom.summaryModeTag.textContent = state.modeLabel;
  dom.finalScore.textContent = state.score;
  dom.finalMaxWrapper.classList.remove("hidden");
  dom.finalMaxScore.textContent = maxScore;
  dom.mpPodium.classList.add("hidden");
  dom.mpReplayLobbyBtn.classList.add("hidden");
  dom.shareBtn.classList.remove("hidden");
  dom.shareFeedback.textContent = "";

  if (state.score === maxScore) {
    dom.summaryComment.textContent = "Score parfait ! Oreille absolue.";
  } else if (state.score >= maxScore * 0.7) {
    dom.summaryComment.textContent = "Très solide ! Belle culture musicale.";
  } else if (state.score >= maxScore * 0.4) {
    dom.summaryComment.textContent = "Pas mal du tout, tu peux encore grappiller quelques points.";
  } else {
    dom.summaryComment.textContent = "Session difficile — retente ta chance !";
  }

  if (state.mode === "daily") saveDailyCompletion(state.score);
  renderSummaryTracks();
}

/* ==========================================================================
   9. Moteur MULTIJOUEUR SUPABASE (Presence + Broadcast Host-Authoritative)
   ========================================================================== */
function getSupabaseCredentials() {
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG.SB_CONFIG_STORAGE_KEY));
    if (saved && saved.url && saved.key) return saved;
  } catch {}
  return {
    url: CONFIG.DEFAULT_SUPABASE_URL,
    key: CONFIG.DEFAULT_SUPABASE_KEY,
  };
}

function initSupabaseClient() {
  const { url, key } = getSupabaseCredentials();
  if (!url || !key || url.includes("VOTRE_SUPABASE")) {
    throw new Error(
      "Configure d'abord l'URL et la clé publique de ton projet Supabase (bouton « Clés Supabase »)."
    );
  }
  if (!window.supabase || !window.supabase.createClient) {
    throw new Error("Le SDK Supabase n'a pas pu être chargé. Vérifie ta connexion Internet.");
  }
  state.mp.client = window.supabase.createClient(url, key);
  return state.mp.client;
}

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getPlayerPseudo() {
  const raw = dom.mpPseudoInput.value.trim();
  const pseudo = raw || `Joueur_${Math.floor(100 + Math.random() * 900)}`;
  dom.mpPseudoInput.value = pseudo;
  localStorage.setItem(CONFIG.PSEUDO_STORAGE_KEY, pseudo);
  return pseudo;
}

function getPresencePayload() {
  const payload = {
    playerId: state.mp.playerId,
    name: state.mp.playerName,
    isHost: state.mp.isHost,
    joinedAt: state.mp.joinedAt || Date.now(),
  };
  if (state.mp.isHost) {
    payload.settings = { ...state.mp.settings };
    payload.modeLabel = state.modeLabel;
  }
  return payload;
}

async function hostSyncSettings() {
  if (!state.mp.isHost || !state.mp.channel) return;
  state.modeLabel = buildModeLabel(state.mp.roomCode, state.mp.settings);
  renderLobbySettings();

  sendBroadcast({
    type: "SETTINGS_UPDATE",
    settings: { ...state.mp.settings },
    modeLabel: state.modeLabel,
  });

  try {
    await state.mp.channel.track(getPresencePayload());
  } catch {}
}

function renderLobbySettings() {
  const s = state.mp.settings;
  const isHost = state.mp.isHost;

  // Badge de rôle
  dom.lobbySettingsRoleBadge.textContent = isHost
    ? "👑 Modifiable par l'hôte"
    : "🔒 Réglé par l'hôte";

  // Difficulté
  const isEasy = s.difficulty === "easy";
  dom.diffHardBtn.classList.toggle("active", !isEasy);
  dom.diffEasyBtn.classList.toggle("active", isEasy);
  dom.diffHardBtn.disabled = !isHost;
  dom.diffEasyBtn.disabled = !isHost;

  // Nombre de chansons
  const countStr = String(s.trackCount || 5);
  if (dom.lobbyTrackCountSelect.value !== countStr) {
    dom.lobbyTrackCountSelect.value = countStr;
  }
  dom.lobbyTrackCountSelect.disabled = !isHost;

  // Catégorie / Playlist
  if (dom.lobbyGenreSelect.value !== String(s.genreValue || "0")) {
    dom.lobbyGenreSelect.value = String(s.genreValue || "0");
  }
  dom.lobbyGenreSelect.disabled = !isHost;

  // Ne pas écraser la frappe en cours sur l'hôte si l'input a le focus
  if (!isHost || document.activeElement !== dom.lobbyPlaylistInput) {
    dom.lobbyPlaylistInput.value = s.playlistValue || "";
  }
  dom.lobbyPlaylistInput.disabled = !isHost;

  const hasCustomPlaylist = Boolean(s.playlistValue && s.playlistValue.trim());
  dom.lobbyClearPlaylistBtn.classList.toggle("hidden", !isHost || !hasCustomPlaylist);
  dom.lobbySourceHint.textContent = hasCustomPlaylist
    ? "Playlist Deezer personnalisée active (prioritaire sur la catégorie)."
    : `Catégorie active : ${getGenreLabel(s.genreValue)}`;

  // Mode "même pièce"
  dom.lobbySameRoomToggle.checked = Boolean(s.sameRoom);
  dom.lobbySameRoomToggle.disabled = !isHost;
  const toggleRow = dom.lobbySameRoomToggle.closest(".setting-toggle-row");
  if (toggleRow) {
    toggleRow.classList.toggle("is-checked", Boolean(s.sameRoom));
    toggleRow.classList.toggle("is-disabled", !isHost);
  }

  // Résumé lisible en haut et en bas du panneau
  state.modeLabel = buildModeLabel(state.mp.roomCode, s);
  dom.lobbyModeSummary.textContent = state.modeLabel;

  const diffText = isEasy ? "Facile (QCM 4 choix)" : "Difficile (Saisie libre)";
  const audioText = s.sameRoom
    ? "📻 Son uniquement chez l'hôte"
    : "🎧 Son sur tous les appareils";
  dom.lobbySettingsSummaryLine.textContent = `Résumé : ${diffText} • ${s.trackCount} chansons • ${audioText}`;

  // Bouton Lancer de l'hôte
  if (isHost && !dom.lobbyStartBtn.disabled) {
    const shortDiff = isEasy ? "Facile" : "Difficile";
    dom.lobbyStartBtn.textContent = `🚀 Lancer la partie (${s.trackCount} morceaux · ${shortDiff})`;
  }
}

async function joinSupabaseChannel(roomCode, isHost) {
  await leaveMultiplayerRoom();
  const client = initSupabaseClient();

  state.mode = "multiplayer";
  state.mp.roomCode = roomCode;
  state.mp.isHost = isHost;
  state.mp.joinedAt = Date.now();
  state.mp.playerName = getPlayerPseudo();
  state.mp.players = [];
  state.mp.scores = {};
  state.mp.roundProgress = {};

  const channel = client.channel(`blindtest-room-${roomCode}`, {
    config: {
      broadcast: { self: true },
      presence: { key: state.mp.playerId },
    },
  });

  channel
    .on("presence", { event: "sync" }, () => {
      const presenceState = channel.presenceState();
      const list = [];
      Object.values(presenceState).forEach((entries) => {
        if (entries && entries.length > 0) {
          list.push(entries[0]);
        }
      });
      list.sort((a, b) => a.joinedAt - b.joinedAt);
      state.mp.players = list;

      // Récupération des paramètres à jour depuis la présence de l'hôte (idéal pour les arrivants tardifs)
      if (!state.mp.isHost) {
        const hostEntry = list.find((p) => p.isHost && p.settings);
        if (hostEntry) {
          state.mp.settings = { ...DEFAULT_MP_SETTINGS, ...hostEntry.settings };
          renderLobbySettings();
        }
      }

      renderLobbyPlayers();
      renderLiveScoreboard();
      updateSkipButtonLabel();

      if (state.mp.isHost && state.mode === "multiplayer" && !state.roundResolved && state.tracks.length > 0) {
        hostCheckAllPlayersDone();
      }
    })
    .on("broadcast", { event: "game_event" }, ({ payload }) => {
      handleMultiplayerEvent(payload);
    });

  await new Promise((resolve, reject) => {
    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track(getPresencePayload());
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        reject(new Error("Impossible de rejoindre le salon Supabase Realtime."));
      }
    });
  });

  state.mp.channel = channel;
}

async function createMultiplayerRoom() {
  setLoading(true, "Création du salon multijoueur...");
  try {
    const code = generateRoomCode();
    state.mp.settings = {
      difficulty: "hard",
      trackCount: 5,
      sameRoom: false,
      genreValue: dom.mpGenreSelect.value,
      playlistValue: dom.mpPlaylistInput.value.trim(),
    };
    state.modeLabel = buildModeLabel(code, state.mp.settings);

    await joinSupabaseChannel(code, true);

    dom.lobbyRoomCode.textContent = code;
    dom.lobbyHostControls.classList.remove("hidden");
    dom.lobbyGuestWait.classList.add("hidden");
    dom.lobbyCopyFeedback.textContent = "";
    dom.lobbyStartError.textContent = "";
    renderLobbySettings();

    setLoading(false);
    switchScreen(dom.lobbyScreen);
  } catch (err) {
    setLoading(false);
    showError(err.message || "Erreur lors de la création du salon.");
  }
}

async function joinMultiplayerRoom() {
  const code = dom.roomCodeInput.value.trim().toUpperCase();
  if (code.length < 4) {
    showError("Entre un code de salon valide (4 caractères).");
    return;
  }

  setLoading(true, `Connexion au salon ${code}...`);
  try {
    state.mp.settings = { ...DEFAULT_MP_SETTINGS };
    await joinSupabaseChannel(code, false);

    state.modeLabel = `Salon ${code}`;
    dom.lobbyRoomCode.textContent = code;
    dom.lobbyModeSummary.textContent = "En attente des paramètres de l'hôte...";
    dom.lobbyHostControls.classList.add("hidden");
    dom.lobbyGuestWait.classList.remove("hidden");
    dom.lobbyCopyFeedback.textContent = "";
    dom.lobbyStartError.textContent = "";
    renderLobbySettings();

    setLoading(false);
    switchScreen(dom.lobbyScreen);
  } catch (err) {
    setLoading(false);
    showError(err.message || "Erreur lors de la connexion au salon.");
  }
}

async function leaveMultiplayerRoom() {
  clearTimeout(state.playlistSyncTimerId);
  if (state.mp.channel && state.mp.client) {
    try {
      await state.mp.channel.untrack();
      await state.mp.client.removeChannel(state.mp.channel);
    } catch {}
  }
  state.mp.channel = null;
  state.mp.roomCode = "";
  state.mp.isHost = false;
  state.mp.roundOptions = {};
  state.mp.pendingOptionsPromises = {};
}

function sendBroadcast(payload) {
  if (!state.mp.channel) return;
  state.mp.channel.send({
    type: "broadcast",
    event: "game_event",
    payload,
  });
}

function renderLobbyPlayers() {
  dom.lobbyPlayerCount.textContent = state.mp.players.length;
  dom.lobbyPlayersList.innerHTML = state.mp.players
    .map(
      (p) => `
      <div class="lobby-player-chip">
        <span>${escapeHtml(p.name)} ${p.playerId === state.mp.playerId ? "(Toi)" : ""}</span>
        <span>${p.isHost ? "👑 Hôte" : "🎧"}</span>
      </div>
    `
    )
    .join("");
}

function updateSkipButtonLabel() {
  if (state.mode !== "multiplayer") {
    dom.skipBtn.textContent = "Passer ⏭";
    return;
  }
  const total = state.mp.players.length || 1;
  const skippedCount = state.mp.players.filter(
    (p) => state.mp.roundProgress[p.playerId]?.skipped
  ).length;
  dom.skipBtn.textContent = `Passer (${skippedCount}/${total}) ⏭`;
}

/**
 * L'hôte charge les morceaux (et prépare la manche 1 en mode Facile)
 * puis diffuse le début de la partie avec les paramètres figés.
 */
async function hostStartMultiplayerMatch() {
  if (!state.mp.isHost) return;
  dom.lobbyStartBtn.disabled = true;
  dom.lobbyStartError.textContent = "";
  dom.lobbyStartBtn.textContent = "Chargement des musiques...";

  try {
    const matchSettings = { ...state.mp.settings };
    // Force la synchro de la playlist si l'hôte vient de finir de taper
    matchSettings.playlistValue = dom.lobbyPlaylistInput.value.trim();
    state.mp.settings.playlistValue = matchSettings.playlistValue;
    state.mp.matchSettings = matchSettings;

    const { tracks, pool, poolArtistMap } = await loadMultiplayerTracksAndPool(matchSettings);
    state.tracks = tracks;
    state.mp.poolTracks = pool;
    state.mp.poolArtistMap = poolArtistMap;
    state.mp.roundOptions = {};
    state.mp.pendingOptionsPromises = {};
    state.history = [];
    state.mp.scores = {};
    state.mp.players.forEach((p) => {
      state.mp.scores[p.playerId] = 0;
    });

    state.modeLabel = buildModeLabel(state.mp.roomCode, matchSettings);

    if (matchSettings.difficulty === "easy") {
      dom.lobbyStartBtn.textContent = "Préparation des propositions...";
      await hostEnsureRoundOptions(0);
    }

    await hostBroadcastRoundStart(0);
  } catch (err) {
    dom.lobbyStartError.textContent = err.message || "Impossible de charger les morceaux Deezer.";
  } finally {
    dom.lobbyStartBtn.disabled = false;
    renderLobbySettings();
  }
}

async function hostBroadcastRoundStart(roundIndex) {
  const track = state.tracks[roundIndex];
  const settings = state.mp.matchSettings;
  state.mp.roundProgress = {};
  state.mp.firstArtistFound = false;
  state.mp.firstTitleFound = false;

  const isEasy = settings.difficulty === "easy";
  let artistOptions = null;
  let titleOptions = null;

  if (isEasy) {
    const opts = await hostEnsureRoundOptions(roundIndex);
    artistOptions = opts.artistOptions;
    titleOptions = opts.titleOptions;
    // Précharge silencieusement la manche suivante pendant les 30s de jeu
    if (roundIndex + 1 < state.tracks.length) {
      hostEnsureRoundOptions(roundIndex + 1).catch(() => {});
    }
  }

  // Anti-triche : on n'envoie JAMAIS les réponses ni les bons index dans ROUND_START.
  // En mode "même pièce", on n'envoie même pas le previewUrl aux invités.
  sendBroadcast({
    type: "ROUND_START",
    roundIndex,
    totalRounds: state.tracks.length,
    previewUrl: settings.sameRoom ? "" : track.preview,
    scores: state.mp.scores,
    modeLabel: state.modeLabel,
    settings: { ...settings },
    artistOptions,
    titleOptions,
  });
}

function handleMultiplayerEvent(payload) {
  if (!payload || !payload.type) return;

  switch (payload.type) {
    case "SETTINGS_UPDATE": {
      if (!state.mp.isHost && payload.settings) {
        state.mp.settings = { ...DEFAULT_MP_SETTINGS, ...payload.settings };
        renderLobbySettings();
      }
      break;
    }

    case "ROUND_START": {
      clearInterval(state.nextRoundTimerId);
      state.currentIndex = payload.roundIndex;
      state.artistFound = false;
      state.titleFound = false;
      state.hasSkipped = false;
      state.isWaitingOthers = false;
      state.roundResolved = false;
      state.timeLeft = CONFIG.CLIP_DURATION_SEC;
      state.mp.scores = payload.scores || {};
      state.mp.roundProgress = {};

      if (payload.settings) {
        state.mp.matchSettings = { ...DEFAULT_MP_SETTINGS, ...payload.settings };
      }

      const difficulty = state.mp.matchSettings.difficulty;
      const sameRoom = Boolean(state.mp.matchSettings.sameRoom);
      const isEasy = difficulty === "easy";

      // Réinitialisation QCM local
      state.mp.myArtistAnswered = false;
      state.mp.myTitleAnswered = false;
      state.mp.myArtistChoice = null;
      state.mp.myTitleChoice = null;
      state.mp.myArtistCorrect = false;
      state.mp.myTitleCorrect = false;
      state.mp.currentArtistOptions = payload.artistOptions || [];
      state.mp.currentTitleOptions = payload.titleOptions || [];

      // UI Multijoueur
      dom.gameLayout.classList.add("multiplayer");
      dom.mpScoreboardCard.classList.remove("hidden");
      dom.maxScoreWrapper.classList.add("hidden");
      dom.gameModeLabel.textContent = payload.modeLabel || state.modeLabel;
      dom.roundCounter.textContent = `${payload.roundIndex + 1} / ${payload.totalRounds}`;
      dom.liveScore.textContent = state.mp.scores[state.mp.playerId] || 0;

      dom.timerSeconds.textContent = CONFIG.CLIP_DURATION_SEC;
      dom.progressFill.style.width = "100%";

      dom.artistBadge.className = "guess-badge pending";
      dom.artistBadgeText.textContent = "Artiste à trouver";
      dom.titleBadge.className = "guess-badge pending";
      dom.titleBadgeText.textContent = "Titre à trouver";

      dom.waitingPlayersBanner.classList.add("hidden");
      dom.feedbackMessage.textContent = "";
      dom.feedbackMessage.className = "feedback-message";
      dom.revealCard.classList.add("hidden");

      configureModeSpecificGameUI(difficulty, sameRoom, state.mp.isHost);

      if (isEasy) {
        dom.artistChoiceStatus.textContent = "1 choix";
        dom.artistChoiceStatus.className = "kahoot-status-pill";
        dom.titleChoiceStatus.textContent = "1 choix";
        dom.titleChoiceStatus.className = "kahoot-status-pill";
        renderKahootCategory(dom.artistChoicesGrid, "artist", state.mp.currentArtistOptions);
        renderKahootCategory(dom.titleChoicesGrid, "title", state.mp.currentTitleOptions);
      } else {
        dom.guessInput.value = "";
        dom.guessInput.disabled = false;
        dom.submitGuessBtn.disabled = false;
      }

      dom.skipBtn.classList.remove("hidden");
      dom.skipBtn.disabled = false;
      updateSkipButtonLabel();

      renderLiveScoreboard();
      switchScreen(dom.gameScreen);

      // Gestion audio selon le mode "même pièce"
      if (sameRoom && !state.mp.isHost) {
        stopAudioSilent();
        dom.equalizer.classList.add("playing");
      } else {
        const audioUrl = state.mp.isHost
          ? state.tracks[payload.roundIndex]?.preview || payload.previewUrl
          : payload.previewUrl;
        playPreviewUrl(audioUrl);
      }

      if (!isEasy) dom.guessInput.focus();

      startRoundCountdown(() => {
        if (state.mp.isHost) {
          hostBroadcastRoundEnd("⏱️ Temps écoulé !");
        }
      });
      break;
    }

    case "GUESS_ATTEMPT": {
      if (!state.mp.isHost || state.roundResolved) return;
      hostEvaluateGuess(payload);
      break;
    }

    case "QUIZ_ANSWER": {
      if (!state.mp.isHost || state.roundResolved) return;
      hostEvaluateQuizAnswer(payload);
      break;
    }

    case "SKIP_VOTE": {
      if (!state.mp.isHost || state.roundResolved) return;
      hostHandleSkipVote(payload);
      break;
    }

    case "SKIP_UPDATE": {
      state.mp.roundProgress = payload.roundProgress || state.mp.roundProgress;
      renderLiveScoreboard();
      updateSkipButtonLabel();

      if (payload.targetPlayerId === state.mp.playerId) {
        state.hasSkipped = true;
        // Verrouille aussi les boutons Kahoot restants si en mode Facile
        if (state.mp.matchSettings.difficulty === "easy") {
          dom.artistChoicesGrid.querySelectorAll(".kahoot-btn").forEach((b) => (b.disabled = true));
          dom.titleChoicesGrid.querySelectorAll(".kahoot-btn").forEach((b) => (b.disabled = true));
        }
        enterWaitingOthersState("⏭️ Tu as passé — En attente des autres joueurs...");
        setFeedback("Vote enregistré. En attente des autres joueurs.", "close");
      } else if (!state.roundResolved) {
        setFeedback(`⏭️ ${payload.playerName} a voté pour passer.`, "close");
      }
      break;
    }

    case "GUESS_RESULT": {
      state.mp.scores = payload.scores || state.mp.scores;
      state.mp.roundProgress = payload.roundProgress || state.mp.roundProgress;
      dom.liveScore.textContent = state.mp.scores[state.mp.playerId] || 0;
      renderLiveScoreboard();

      if (payload.targetPlayerId === state.mp.playerId) {
        if (payload.artistFound && !state.artistFound) {
          state.artistFound = true;
          dom.artistBadge.className = "guess-badge found";
          dom.artistBadgeText.textContent = payload.artistName;
        }
        if (payload.titleFound && !state.titleFound) {
          state.titleFound = true;
          dom.titleBadge.className = "guess-badge found";
          dom.titleBadgeText.textContent = payload.titleName;
        }

        if (state.artistFound && state.titleFound) {
          enterWaitingOthersState("⏳ En attente des autres joueurs...");
          setFeedback(`🎉 Carton plein (+${payload.pointsEarned} pts) !`, "success");
        } else if (payload.newlyFoundArtist || payload.newlyFoundTitle) {
          setFeedback(
            `✅ Bien joué (+${payload.pointsEarned} pts) ! Trouve l'autre élément.`,
            "success"
          );
        } else if (payload.closeHint) {
          setFeedback("💦 Tu chauffes ! Vérifie l'orthographe.", "close");
        } else {
          setFeedback("Ce n'est pas ça, réessaie !", "error");
          triggerInputShake();
        }
      } else if ((payload.newlyFoundArtist || payload.newlyFoundTitle) && !state.roundResolved) {
        setFeedback(`⚡ ${payload.playerName} vient de marquer +${payload.pointsEarned} pts !`, "close");
      }
      break;
    }

    case "QUIZ_RESULT": {
      state.mp.scores = payload.scores || state.mp.scores;
      state.mp.roundProgress = payload.roundProgress || state.mp.roundProgress;
      dom.liveScore.textContent = state.mp.scores[state.mp.playerId] || 0;
      renderLiveScoreboard();

      if (payload.targetPlayerId === state.mp.playerId) {
        if (payload.category === "artist") {
          state.mp.myArtistAnswered = true;
          state.mp.myArtistCorrect = Boolean(payload.isCorrect);
          markKahootChoiceResult(
            dom.artistChoicesGrid,
            dom.artistChoiceStatus,
            payload.choiceIndex,
            payload.isCorrect
          );
          if (payload.isCorrect) {
            state.artistFound = true;
            dom.artistBadge.className = "guess-badge found";
            dom.artistBadgeText.textContent = payload.correctLabel;
          } else {
            dom.artistBadge.className = "guess-badge missed";
            dom.artistBadgeText.textContent = "Artiste manqué";
          }
        } else if (payload.category === "title") {
          state.mp.myTitleAnswered = true;
          state.mp.myTitleCorrect = Boolean(payload.isCorrect);
          markKahootChoiceResult(
            dom.titleChoicesGrid,
            dom.titleChoiceStatus,
            payload.choiceIndex,
            payload.isCorrect
          );
          if (payload.isCorrect) {
            state.titleFound = true;
            dom.titleBadge.className = "guess-badge found";
            dom.titleBadgeText.textContent = payload.correctLabel;
          } else {
            dom.titleBadge.className = "guess-badge missed";
            dom.titleBadgeText.textContent = "Titre manqué";
          }
        }

        const labelCat = payload.category === "artist" ? "artiste" : "titre";
        if (payload.isCorrect) {
          setFeedback(`✅ Bonne réponse (${labelCat}) ! +${payload.pointsEarned} pts`, "success");
        } else {
          setFeedback(`❌ Mauvaise réponse pour le ${labelCat}...`, "error");
        }

        if (state.mp.myArtistAnswered && state.mp.myTitleAnswered && !state.roundResolved) {
          enterWaitingOthersState("⏳ Réponses envoyées — En attente des autres joueurs...");
        }
      } else if (payload.isCorrect && !state.roundResolved) {
        setFeedback(`⚡ ${payload.playerName} a marqué +${payload.pointsEarned} pts !`, "close");
      }
      break;
    }

    case "ROUND_END": {
      if (state.roundResolved) return;
      state.roundResolved = true;
      state.isWaitingOthers = false;
      clearInterval(state.timerId);

      dom.waitingPlayersBanner.classList.add("hidden");
      dom.guessInput.disabled = true;
      dom.submitGuessBtn.disabled = true;
      dom.skipBtn.disabled = true;

      if (state.mp.matchSettings.difficulty === "easy") {
        if (typeof payload.correctArtistIndex === "number") {
          revealKahootCategoryAnswer(
            dom.artistChoicesGrid,
            dom.artistChoiceStatus,
            payload.correctArtistIndex,
            state.mp.myArtistChoice
          );
        }
        if (typeof payload.correctTitleIndex === "number") {
          revealKahootCategoryAnswer(
            dom.titleChoicesGrid,
            dom.titleChoiceStatus,
            payload.correctTitleIndex,
            state.mp.myTitleChoice
          );
        }
      }

      dom.artistBadgeText.textContent = payload.artist;
      dom.titleBadgeText.textContent = payload.title;

      dom.revealCover.src = payload.cover || "";
      dom.revealStatus.textContent = payload.statusMessage;
      dom.revealTitle.textContent = payload.title;
      dom.revealArtist.textContent = payload.artist;
      dom.revealCard.classList.remove("hidden");

      state.history.push({
        track: {
          title: payload.title,
          artist: { name: payload.artist },
          album: { cover_small: payload.coverSmall || payload.cover },
        },
        artistFound: state.artistFound,
        titleFound: state.titleFound,
      });

      const isLastRound = payload.roundIndex + 1 >= payload.totalRounds;
      startNextTrackCountdown(isLastRound, () => {
        if (state.mp.isHost) {
          if (!isLastRound) {
            hostBroadcastRoundStart(payload.roundIndex + 1);
          } else {
            sendBroadcast({ type: "GAME_OVER" });
          }
        }
      });
      break;
    }

    case "GAME_OVER": {
      stopAllTimersAndAudio();
      switchScreen(dom.summaryScreen);

      const myScore = state.mp.scores[state.mp.playerId] || 0;
      dom.summaryModeTag.textContent = state.modeLabel;
      dom.finalScore.textContent = `${myScore} pts`;
      dom.finalMaxWrapper.classList.add("hidden");
      dom.summaryComment.textContent = "Classement final du salon";
      dom.shareBtn.classList.add("hidden");
      dom.mpReplayLobbyBtn.classList.remove("hidden");
      dom.shareFeedback.textContent = "";

      const ranking = state.mp.players
        .map((p) => ({
          ...p,
          score: state.mp.scores[p.playerId] || 0,
        }))
        .sort((a, b) => b.score - a.score);

      const medals = ["🥇", "🥈", "🥉"];
      dom.mpPodium.classList.remove("hidden");
      dom.mpPodium.innerHTML = ranking
        .map(
          (p, idx) => `
          <div class="podium-row rank-${idx + 1}">
            <span>${medals[idx] || `#${idx + 1}`} ${escapeHtml(p.name)}</span>
            <span>${p.score} pts</span>
          </div>
        `
        )
        .join("");

      renderSummaryTracks();
      break;
    }

    case "RETURN_LOBBY": {
      stopAllTimersAndAudio();
      renderLobbySettings();
      renderLobbyPlayers();
      switchScreen(dom.lobbyScreen);
      break;
    }
  }
}

function getOrCreateRoundProgress(playerId) {
  if (!state.mp.roundProgress[playerId]) {
    state.mp.roundProgress[playerId] = {
      artist: false,
      title: false,
      artistAnswered: false,
      titleAnswered: false,
      skipped: false,
    };
  }
  return state.mp.roundProgress[playerId];
}

function hostEvaluateGuess({ senderId, senderName, guess, timeLeft }) {
  const track = state.tracks[state.currentIndex];
  const progress = getOrCreateRoundProgress(senderId);

  if (progress.skipped) return;

  const { foundArtist, foundTitle, closeHint } = checkTrackGuess(
    guess,
    track.artist.name,
    track.title,
    progress.artist,
    progress.title
  );

  let pointsEarned = 0;
  const clampedTime = Math.min(CONFIG.CLIP_DURATION_SEC, Math.max(0, Number(timeLeft) || 0));
  const speedBonus = Math.round((clampedTime / CONFIG.CLIP_DURATION_SEC) * 50);

  if (foundArtist) {
    progress.artist = true;
    progress.artistAnswered = true;
    pointsEarned += 50 + speedBonus;
    if (!state.mp.firstArtistFound) {
      state.mp.firstArtistFound = true;
      pointsEarned += 25;
    }
  }

  if (foundTitle) {
    progress.title = true;
    progress.titleAnswered = true;
    pointsEarned += 50 + speedBonus;
    if (!state.mp.firstTitleFound) {
      state.mp.firstTitleFound = true;
      pointsEarned += 25;
    }
  }

  if (pointsEarned > 0) {
    state.mp.scores[senderId] = (state.mp.scores[senderId] || 0) + pointsEarned;
  }

  sendBroadcast({
    type: "GUESS_RESULT",
    targetPlayerId: senderId,
    playerName: senderName,
    artistFound: progress.artist,
    titleFound: progress.title,
    newlyFoundArtist: foundArtist,
    newlyFoundTitle: foundTitle,
    closeHint,
    pointsEarned,
    scores: state.mp.scores,
    roundProgress: state.mp.roundProgress,
    artistName: progress.artist ? track.artist.name : null,
    titleName: progress.title ? track.title : null,
  });

  hostCheckAllPlayersDone();
}

function hostEvaluateQuizAnswer({ senderId, senderName, category, choiceIndex, timeLeft }) {
  const opts = state.mp.roundOptions[state.currentIndex];
  if (!opts) return;

  const progress = getOrCreateRoundProgress(senderId);
  if (progress.skipped) return;

  let isCorrect = false;
  let pointsEarned = 0;
  let correctLabel = null;
  const clampedTime = Math.min(CONFIG.CLIP_DURATION_SEC, Math.max(0, Number(timeLeft) || 0));
  const speedBonus = Math.round((clampedTime / CONFIG.CLIP_DURATION_SEC) * 50);

  if (category === "artist") {
    if (progress.artistAnswered) return;
    progress.artistAnswered = true;
    isCorrect = choiceIndex === opts.correctArtistIndex;
    if (isCorrect) {
      progress.artist = true;
      correctLabel = opts.artistOptions[opts.correctArtistIndex];
      pointsEarned = 50 + speedBonus;
      if (!state.mp.firstArtistFound) {
        state.mp.firstArtistFound = true;
        pointsEarned += 25;
      }
    }
  } else if (category === "title") {
    if (progress.titleAnswered) return;
    progress.titleAnswered = true;
    isCorrect = choiceIndex === opts.correctTitleIndex;
    if (isCorrect) {
      progress.title = true;
      correctLabel = opts.titleOptions[opts.correctTitleIndex];
      pointsEarned = 50 + speedBonus;
      if (!state.mp.firstTitleFound) {
        state.mp.firstTitleFound = true;
        pointsEarned += 25;
      }
    }
  } else {
    return;
  }

  if (pointsEarned > 0) {
    state.mp.scores[senderId] = (state.mp.scores[senderId] || 0) + pointsEarned;
  }

  sendBroadcast({
    type: "QUIZ_RESULT",
    targetPlayerId: senderId,
    playerName: senderName,
    category,
    choiceIndex,
    isCorrect,
    correctLabel,
    pointsEarned,
    scores: state.mp.scores,
    roundProgress: state.mp.roundProgress,
  });

  hostCheckAllPlayersDone();
}

function hostHandleSkipVote({ senderId, senderName }) {
  const progress = getOrCreateRoundProgress(senderId);
  const isEasy = state.mp.matchSettings.difficulty === "easy";
  const alreadyDone = isEasy
    ? progress.artistAnswered && progress.titleAnswered
    : progress.artist && progress.title;

  if (progress.skipped || alreadyDone) return;

  progress.skipped = true;

  sendBroadcast({
    type: "SKIP_UPDATE",
    targetPlayerId: senderId,
    playerName: senderName,
    roundProgress: state.mp.roundProgress,
  });

  hostCheckAllPlayersDone();
}

/**
 * Vérifie si tous les joueurs connectés ont terminé la manche ou voté Skip.
 */
function hostCheckAllPlayersDone() {
  if (!state.mp.isHost || state.roundResolved || state.mp.players.length === 0) return;
  const isEasy = state.mp.matchSettings.difficulty === "easy";

  const allDone = state.mp.players.every((p) => {
    const pr = state.mp.roundProgress[p.playerId];
    if (!pr) return false;
    if (pr.skipped) return true;
    return isEasy ? pr.artistAnswered && pr.titleAnswered : pr.artist && pr.title;
  });

  if (allDone) {
    const allSkipped = state.mp.players.every(
      (p) => state.mp.roundProgress[p.playerId]?.skipped
    );
    const msg = allSkipped
      ? "⏭️ Tout le monde a passé !"
      : "🎉 Tout le monde a terminé !";
    hostBroadcastRoundEnd(msg);
  }
}

function hostBroadcastRoundEnd(statusMessage) {
  if (!state.mp.isHost || state.roundResolved) return;
  const track = state.tracks[state.currentIndex];
  const opts = state.mp.roundOptions[state.currentIndex];
  const isEasy = state.mp.matchSettings.difficulty === "easy";

  const payload = {
    type: "ROUND_END",
    statusMessage,
    roundIndex: state.currentIndex,
    totalRounds: state.tracks.length,
    title: track.title,
    artist: track.artist.name,
    cover: track.album?.cover_medium || "",
    coverSmall: track.album?.cover_small || "",
  };

  if (isEasy && opts) {
    payload.correctArtistIndex = opts.correctArtistIndex;
    payload.correctTitleIndex = opts.correctTitleIndex;
  }

  sendBroadcast(payload);
}

function renderLiveScoreboard() {
  if (state.mode !== "multiplayer") return;
  const isEasy = state.mp.matchSettings.difficulty === "easy";
  const sorted = [...state.mp.players].sort(
    (a, b) => (state.mp.scores[b.playerId] || 0) - (state.mp.scores[a.playerId] || 0)
  );

  dom.mpScoreboardList.innerHTML = sorted
    .map((p) => {
      const score = state.mp.scores[p.playerId] || 0;
      const prog = state.mp.roundProgress[p.playerId] || {
        artist: false,
        title: false,
        artistAnswered: false,
        titleAnswered: false,
        skipped: false,
      };
      const isMe = p.playerId === state.mp.playerId;

      let statusIcons = "";
      if (prog.skipped) {
        statusIcons = "⏭️";
      } else if (prog.artist && prog.title) {
        statusIcons = "✅";
      } else if (isEasy && prog.artistAnswered && prog.titleAnswered) {
        statusIcons = "⌛";
      } else {
        statusIcons = `${prog.artist ? "🎤" : ""}${prog.title ? "🎵" : ""}`;
      }

      return `
        <div class="scoreboard-row ${isMe ? "is-me" : ""}">
          <span class="scoreboard-name">${escapeHtml(p.name)}</span>
          <span class="scoreboard-meta">
            <span>${statusIcons}</span>
            <span>${score} pts</span>
          </span>
        </div>
      `;
    })
    .join("");
}

/* ==========================================================================
   10. Gestion unifiée des formulaires, résumé & stats locales
   ========================================================================== */
function handleGuessSubmit(event) {
  event.preventDefault();
  if (state.roundResolved || state.isWaitingOthers) return;

  const rawGuess = dom.guessInput.value.trim();
  if (!rawGuess) return;
  dom.guessInput.value = "";

  if (state.mode === "multiplayer") {
    if (state.mp.matchSettings.difficulty === "easy") return;
    sendBroadcast({
      type: "GUESS_ATTEMPT",
      senderId: state.mp.playerId,
      senderName: state.mp.playerName,
      guess: rawGuess,
      timeLeft: state.timeLeft,
    });
  } else {
    handleSoloGuess(rawGuess);
  }
}

function triggerInputShake() {
  dom.guessInput.classList.remove("shake");
  void dom.guessInput.offsetWidth;
  dom.guessInput.classList.add("shake");
}

function renderSummaryTracks() {
  dom.summaryTracks.innerHTML = state.history
    .map(
      (item, idx) => `
      <div class="summary-row">
        <div class="summary-row-left">
          <img src="${item.track.album?.cover_small || ""}" alt="" />
          <div>
            <div class="summary-row-title">${idx + 1}. ${escapeHtml(item.track.title)}</div>
            <div class="summary-row-artist">${escapeHtml(item.track.artist.name)}</div>
          </div>
        </div>
        <div class="summary-row-icons" title="🎤 Artiste | 🎵 Titre">
          ${item.artistFound ? "🎤✅" : "🎤❌"} ${item.titleFound ? "🎵✅" : "🎵❌"}
        </div>
      </div>
    `
    )
    .join("");
}

function loadStats() {
  try {
    return (
      JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY)) || {
        streak: 0,
        lastDate: null,
        lastScore: null,
      }
    );
  } catch {
    return { streak: 0, lastDate: null, lastScore: null };
  }
}

function saveDailyCompletion(score) {
  const today = getTodayKey();
  const stats = loadStats();

  if (stats.lastDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().slice(0, 10);

    stats.streak = stats.lastDate === yesterdayKey ? stats.streak + 1 : 1;
    stats.lastDate = today;
  }
  stats.lastScore = score;

  localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(stats));
  refreshDailyUI();
}

function refreshDailyUI() {
  const today = getTodayKey();
  dom.dailyDateLabel.textContent = formatFrenchDate(today);

  const stats = loadStats();
  dom.streakCount.textContent = stats.streak;

  if (stats.lastDate === today && stats.lastScore !== null) {
    dom.dailyStatusNote.textContent = `Déjà joué aujourd'hui : ${stats.lastScore}/10`;
  } else {
    dom.dailyStatusNote.textContent = "Nouveau tirage disponible !";
  }
}

function copyShareSummary() {
  const grid = state.history
    .map((h) => `${h.artistFound ? "🟩" : "⬛"}${h.titleFound ? "🟩" : "⬛"}`)
    .join(" ");

  const text = `🎧 ${state.modeLabel} — ${state.score}/${state.tracks.length * 2}\n${grid}`;
  copyTextFallback(text)
    .then(() => {
      dom.shareFeedback.textContent = "Résultat copié dans le presse-papiers !";
    })
    .catch(() => {
      dom.shareFeedback.textContent = text;
    });
}

/* ==========================================================================
   11. Événements & Initialisation
   ========================================================================== */
// Configuration Supabase UI
dom.toggleSbConfigBtn.addEventListener("click", () => {
  dom.sbConfigPanel.classList.toggle("hidden");
  const creds = getSupabaseCredentials();
  dom.sbUrlInput.value = creds.url;
  dom.sbKeyInput.value = creds.key;
});

dom.saveSbConfigBtn.addEventListener("click", () => {
  const url = dom.sbUrlInput.value.trim();
  const key = dom.sbKeyInput.value.trim();
  if (!url || !key) {
    dom.sbConfigStatus.textContent = "Renseigne bien les deux champs.";
    return;
  }
  localStorage.setItem(CONFIG.SB_CONFIG_STORAGE_KEY, JSON.stringify({ url, key }));
  dom.sbConfigStatus.textContent = "✅ Clés Supabase enregistrées en local !";
});

// Multijoueur : création & connexion
dom.createRoomBtn.addEventListener("click", createMultiplayerRoom);
dom.joinRoomBtn.addEventListener("click", joinMultiplayerRoom);
dom.lobbyStartBtn.addEventListener("click", hostStartMultiplayerMatch);

// Paramètres de partie dans le lobby (hôte uniquement)
[dom.diffHardBtn, dom.diffEasyBtn].forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!state.mp.isHost) return;
    const diff = btn.dataset.difficulty;
    if (diff === state.mp.settings.difficulty) return;
    state.mp.settings.difficulty = diff;
    hostSyncSettings();
  });
});

dom.lobbyTrackCountSelect.addEventListener("change", () => {
  if (!state.mp.isHost) return;
  state.mp.settings.trackCount = parseInt(dom.lobbyTrackCountSelect.value, 10) || 5;
  hostSyncSettings();
});

dom.lobbyGenreSelect.addEventListener("change", () => {
  if (!state.mp.isHost) return;
  state.mp.settings.genreValue = dom.lobbyGenreSelect.value;
  // Choisir une catégorie dans le menu déroulant retire la playlist perso
  state.mp.settings.playlistValue = "";
  dom.lobbyPlaylistInput.value = "";
  hostSyncSettings();
});

dom.lobbyPlaylistInput.addEventListener("input", () => {
  if (!state.mp.isHost) return;
  state.mp.settings.playlistValue = dom.lobbyPlaylistInput.value.trim();
  clearTimeout(state.playlistSyncTimerId);
  state.playlistSyncTimerId = setTimeout(() => {
    hostSyncSettings();
  }, 300);
});

dom.lobbyClearPlaylistBtn.addEventListener("click", () => {
  if (!state.mp.isHost) return;
  clearTimeout(state.playlistSyncTimerId);
  state.mp.settings.playlistValue = "";
  dom.lobbyPlaylistInput.value = "";
  hostSyncSettings();
});

dom.lobbySameRoomToggle.addEventListener("change", () => {
  if (!state.mp.isHost) return;
  state.mp.settings.sameRoom = dom.lobbySameRoomToggle.checked;
  hostSyncSettings();
});

dom.copyRoomCodeBtn.addEventListener("click", () => {
  copyTextFallback(state.mp.roomCode)
    .then(() => {
      dom.lobbyCopyFeedback.textContent = `Code ${state.mp.roomCode} copié ! Partage-le à tes amis.`;
    })
    .catch(() => {
      dom.lobbyCopyFeedback.textContent = `Code du salon : ${state.mp.roomCode}`;
    });
});

dom.leaveRoomBtn.addEventListener("click", async () => {
  stopAllTimersAndAudio();
  await leaveMultiplayerRoom();
  switchScreen(dom.homeScreen);
});

dom.mpReplayLobbyBtn.addEventListener("click", () => {
  if (state.mp.isHost) {
    sendBroadcast({ type: "RETURN_LOBBY" });
  } else {
    renderLobbySettings();
    renderLobbyPlayers();
    switchScreen(dom.lobbyScreen);
  }
});

// Solo
dom.startDailyBtn.addEventListener("click", () => startSoloGame("daily"));
dom.startRandomBtn.addEventListener("click", () => startSoloGame("random"));
dom.startPlaylistBtn.addEventListener("click", () => startSoloGame("playlist"));

// Jeu commun
dom.guessForm.addEventListener("submit", handleGuessSubmit);

// Bouton Passer : vote individuel en multijoueur (y compris pour l'hôte)
dom.skipBtn.addEventListener("click", () => {
  if (state.roundResolved || state.isWaitingOthers) return;

  if (state.mode === "multiplayer") {
    dom.skipBtn.disabled = true;
    sendBroadcast({
      type: "SKIP_VOTE",
      senderId: state.mp.playerId,
      senderName: state.mp.playerName,
    });
  } else {
    resolveSoloRound("⏭️ Morceau passé");
  }
});

dom.replayClipBtn.addEventListener("click", () => {
  if (
    state.mode === "multiplayer" &&
    state.mp.matchSettings.sameRoom &&
    !state.mp.isHost
  ) {
    return;
  }
  if (!dom.audioPlayer.src) return;
  dom.audioPlayer.currentTime = 0;
  dom.audioPlayer.play().catch(() => {});
});

async function returnHome() {
  stopAllTimersAndAudio();
  await leaveMultiplayerRoom();
  switchScreen(dom.homeScreen);
}

dom.logoBtn.addEventListener("click", returnHome);
dom.backHomeBtn.addEventListener("click", returnHome);
dom.shareBtn.addEventListener("click", copyShareSummary);

// Contrôle du volume
dom.audioPlayer.volume = parseFloat(dom.volumeSlider.value);
dom.volumeSlider.addEventListener("input", (e) => {
  dom.audioPlayer.volume = parseFloat(e.target.value);
  dom.audioPlayer.muted = dom.audioPlayer.volume === 0;
  dom.muteBtn.textContent = dom.audioPlayer.muted ? "🔇" : "🔊";
});

dom.muteBtn.addEventListener("click", () => {
  dom.audioPlayer.muted = !dom.audioPlayer.muted;
  dom.muteBtn.textContent = dom.audioPlayer.muted ? "🔇" : "🔊";
});

// Initialisation
const savedPseudo = localStorage.getItem(CONFIG.PSEUDO_STORAGE_KEY);
if (savedPseudo) dom.mpPseudoInput.value = savedPseudo;
refreshDailyUI();