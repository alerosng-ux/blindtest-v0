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
  PSEUDO_STORAGE_KEY: "blindtest_pseudo_v1",
  PLAYER_UID_STORAGE_KEY: "blindtest_player_uid_v1",

  // Fuseau officiel pour le reset du blindtest quotidien
  PARIS_TZ: "Europe/Paris",

  // Bornes de joueurs par partie multijoueur
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 20,
  DEFAULT_MAX_PLAYERS: 5,

  // Heartbeat des salons publics en attente
  PUBLIC_ROOM_HEARTBEAT_MS: 15000,
  PUBLIC_ROOM_STALE_MS: 50000,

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
  isPublic: false,
  maxPlayers: CONFIG.DEFAULT_MAX_PLAYERS,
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

  // Client Supabase unique (partagé entre classement du jour, salons publics & partie)
  supabaseClient: null,
  playerUid: "",

  // État Blindtest du jour & Classement quotidien
  dailyFinished: false,
  dailyServerLockedDate: null,
  dailyServerScore: null,
  currentDailyDateKey: "",
  dailyLeaderboard: [],
  dailyLbChannel: null,
  dailyClockTimerId: null,

  // État liste des parties publiques (écran d'accueil)
  createVisibility: "private", // "private" | "public"
  createMaxPlayers: CONFIG.DEFAULT_MAX_PLAYERS,
  publicRooms: [],
  publicRoomsChannel: null,
  publicRoomsRefreshTimerId: null,
  publicRoomsFetchTimerId: null,

  // État spécifique au mode Multijoueur Supabase
  mp: {
    client: null,
    channel: null,
    roomCode: "",
    playerId: `p_${Math.random().toString(36).slice(2, 10)}`,
    playerName: "",
    isHost: false,
    isStarted: false,
    inActiveMatch: false,
    acceptedPlayerIds: new Set(),
    activePlayerIds: new Set(),
    lastJoinRejectedReason: null,
    lastJoinRejectedMaxPlayers: null,
    heartbeatTimerId: null,
    lastSyncedPlayerCount: -1,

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

  // Accueil Multijoueur & Solo
  mpPseudoInput: document.getElementById("mp-pseudo-input"),
  roomCodeInput: document.getElementById("room-code-input"),
  joinRoomBtn: document.getElementById("join-room-btn"),
  visPrivateBtn: document.getElementById("vis-private-btn"),
  visPublicBtn: document.getElementById("vis-public-btn"),
  mpMaxPlayersInput: document.getElementById("mp-max-players-input"),
  mpMaxPlayersValue: document.getElementById("mp-max-players-value"),
  mpGenreSelect: document.getElementById("mp-genre-select"),
  mpPlaylistInput: document.getElementById("mp-playlist-input"),
  createRoomBtn: document.getElementById("create-room-btn"),

  // Liste parties publiques
  publicRoomsCount: document.getElementById("public-rooms-count"),
  refreshPublicRoomsBtn: document.getElementById("refresh-public-rooms-btn"),
  publicRoomsStatus: document.getElementById("public-rooms-status"),
  publicRoomsList: document.getElementById("public-rooms-list"),

  // Solo & Classement du jour (Accueil)
  dailyDateLabel: document.getElementById("daily-date-label"),
  dailyStatusNote: document.getElementById("daily-status-note"),
  dailyPseudoPreview: document.getElementById("daily-pseudo-preview"),
  startDailyBtn: document.getElementById("start-daily-btn"),
  dailyLeaderboardDate: document.getElementById("daily-leaderboard-date"),
  dailyResetCountdown: document.getElementById("daily-reset-countdown"),
  refreshDailyLbBtn: document.getElementById("refresh-daily-lb-btn"),
  dailyLeaderboardStatus: document.getElementById("daily-leaderboard-status"),
  dailyLeaderboardList: document.getElementById("daily-leaderboard-list"),
  dailyLeaderboardMe: document.getElementById("daily-leaderboard-me"),

  genreSelect: document.getElementById("genre-select"),
  startRandomBtn: document.getElementById("start-random-btn"),
  playlistInput: document.getElementById("playlist-input"),
  startPlaylistBtn: document.getElementById("start-playlist-btn"),
  loadingBanner: document.getElementById("loading-banner"),
  loadingText: document.getElementById("loading-text"),
  errorBanner: document.getElementById("error-banner"),

  // Lobby & Paramètres
  lobbyVisibilityBadge: document.getElementById("lobby-visibility-badge"),
  lobbyTitleHeading: document.getElementById("lobby-title-heading"),
  lobbyTitlePrefix: document.getElementById("lobby-title-prefix"),
  lobbyRoomCode: document.getElementById("lobby-room-code"),
  lobbyModeSummary: document.getElementById("lobby-mode-summary"),
  copyRoomCodeBtn: document.getElementById("copy-room-code-btn"),
  leaveRoomBtn: document.getElementById("leave-room-btn"),
  lobbyCopyFeedback: document.getElementById("lobby-copy-feedback"),

  lobbySettingsCard: document.getElementById("lobby-settings-card"),
  lobbySettingsRoleBadge: document.getElementById("lobby-settings-role-badge"),
  lobbyVisPrivateBtn: document.getElementById("lobby-vis-private-btn"),
  lobbyVisPublicBtn: document.getElementById("lobby-vis-public-btn"),
  lobbyMaxPlayersInput: document.getElementById("lobby-max-players-input"),
  lobbyMaxPlayersValue: document.getElementById("lobby-max-players-value"),
  lobbyMaxPlayersHint: document.getElementById("lobby-max-players-hint"),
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
  lobbyMaxPlayersDisplay: document.getElementById("lobby-max-players-display"),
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
  summaryDailyLeaderboard: document.getElementById("summary-daily-leaderboard"),
  summaryDailyLbDate: document.getElementById("summary-daily-lb-date"),
  summaryDailyLbStatus: document.getElementById("summary-daily-lb-status"),
  summaryDailyLbList: document.getElementById("summary-daily-lb-list"),
  summaryDailyLbMe: document.getElementById("summary-daily-lb-me"),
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
function getParisDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CONFIG.PARIS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function getTodayKey() {
  return getParisDateKey(new Date());
}

function getYesterdayKey() {
  // Passe par midi UTC pour éviter les décalages lors des changements d'heure été/hiver
  const [y, m, d] = getTodayKey().split("-").map(Number);
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  noonUtc.setUTCDate(noonUtc.getUTCDate() - 1);
  return `${noonUtc.getUTCFullYear()}-${String(noonUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(noonUtc.getUTCDate()).padStart(2, "0")}`;
}

function getMsUntilParisMidnight() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CONFIG.PARIS_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  const h = map.hour === 24 ? 0 : map.hour;
  const elapsedSec = h * 3600 + map.minute * 60 + map.second;
  return Math.max(0, (86400 - elapsedSec) * 1000);
}

function formatRemainingDuration(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const hours = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

function formatParisTime(isoString) {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: CONFIG.PARIS_TZ,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(isoString));
  } catch {
    return "";
  }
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

function getSourceLabel(settings) {
  if (settings.playlistValue && settings.playlistValue.trim()) {
    return "💿 Playlist perso";
  }
  return getGenreLabel(settings.genreValue);
}

function buildModeLabel(roomCode, settings) {
  const prefix = settings.isPublic ? "Salon public" : `Salon ${roomCode}`;
  return `${prefix} · ${getSourceLabel(settings)}`;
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
  document.body.classList.toggle("is-game-screen", screenEl === dom.gameScreen);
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
  if (mode === "daily" && hasPlayedDailyToday()) {
    refreshDailyUI();
    showError("Tu as déjà joué le blindtest du jour ! Reviens après minuit (heure de Paris).");
    return;
  }

  await leaveMultiplayerRoom();
  setLoading(true);
  stopAllTimersAndAudio();

  try {
    if (mode === "daily") {
      // Double vérification côté Supabase au cas où le stockage local a été vidé
      const serverEntry = await checkDailyAlreadyPlayedServer();
      if (serverEntry) {
        state.dailyServerLockedDate = getTodayKey();
        state.dailyServerScore = serverEntry.score;
        saveDailyLocalRecord(serverEntry.score, "completed");
        refreshDailyUI();
        setLoading(false);
        showError("Tu as déjà joué le blindtest du jour ! Reviens après minuit (heure de Paris).");
        return;
      }
      // Initialise un pseudo valide pour le classement avant la partie
      getPlayerPseudo();
      syncDailyPseudoPreview();
    }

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
    state.dailyFinished = false;

    // Verrouille la tentative quotidienne uniquement après chargement réussi des extraits
    if (mode === "daily") {
      markDailyStarted();
    }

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
  dom.guessForm.classList.remove("hidden");
  dom.kahootChoices.classList.add("hidden");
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
  dom.waitingPlayersBanner.classList.add("hidden");
  dom.guessForm.classList.add("hidden");
  dom.kahootChoices.classList.add("hidden");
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

async function finishSoloGame() {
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

  if (state.mode === "daily") {
    state.dailyFinished = true;
    saveDailyCompletion(state.score);
    dom.summaryDailyLeaderboard.classList.remove("hidden");
    const submitRes = await submitDailyScore(state.score);
    await fetchDailyLeaderboard(submitRes.warningMessage || "");
  } else {
    dom.summaryDailyLeaderboard.classList.add("hidden");
  }

  renderSummaryTracks();
}

/* ==========================================================================
   9. Moteur MULTIJOUEUR SUPABASE (Presence + Broadcast Host-Authoritative)
   ========================================================================== */
function getOrCreatePlayerUid() {
  try {
    let uid = localStorage.getItem(CONFIG.PLAYER_UID_STORAGE_KEY);
    if (!uid || uid.length < 6) {
      uid =
        window.crypto && typeof window.crypto.randomUUID === "function"
          ? window.crypto.randomUUID()
          : `u_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CONFIG.PLAYER_UID_STORAGE_KEY, uid);
    }
    return uid;
  } catch {
    return `u_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

function getSupabaseClient() {
  if (state.supabaseClient) {
    state.mp.client = state.supabaseClient;
    return state.supabaseClient;
  }
  const url = CONFIG.DEFAULT_SUPABASE_URL;
  const key = CONFIG.DEFAULT_SUPABASE_KEY;
  if (!url || !key || url.includes("VOTRE_SUPABASE")) {
    throw new Error("Les clés Supabase ne sont pas configurées dans app.js.");
  }
  if (!window.supabase || !window.supabase.createClient) {
    throw new Error("Le SDK Supabase n'a pas pu être chargé. Vérifie ta connexion Internet.");
  }
  state.supabaseClient = window.supabase.createClient(url, key);
  state.mp.client = state.supabaseClient;
  return state.supabaseClient;
}

function isTableMissingError(err) {
  if (!err) return false;
  const code = String(err.code || "");
  const msg = String(err.message || "").toLowerCase();
  return code === "PGRST205" || code === "42P01" || msg.includes("could not find the table");
}

function clampMaxPlayers(value) {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) return CONFIG.DEFAULT_MAX_PLAYERS;
  return Math.min(CONFIG.MAX_PLAYERS, Math.max(CONFIG.MIN_PLAYERS, n));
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
  const pseudo = (raw || `Joueur_${Math.floor(100 + Math.random() * 900)}`).slice(0, 20);
  dom.mpPseudoInput.value = pseudo;
  localStorage.setItem(CONFIG.PSEUDO_STORAGE_KEY, pseudo);
  syncDailyPseudoPreview();
  return pseudo;
}

function syncDailyPseudoPreview() {
  if (!dom.dailyPseudoPreview) return;
  const raw = dom.mpPseudoInput.value.trim();
  dom.dailyPseudoPreview.textContent = raw || "Pseudo auto (modifiable en haut)";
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
    payload.isStarted = Boolean(state.mp.isStarted);
    payload.activePlayerIds = state.mp.isStarted
      ? [...state.mp.activePlayerIds]
      : [];
  }
  return payload;
}

/* --- Gestion de la table Supabase public_rooms (temps réel) --- */
function stopHostPublicHeartbeat() {
  if (state.mp.heartbeatTimerId) {
    clearInterval(state.mp.heartbeatTimerId);
    state.mp.heartbeatTimerId = null;
  }
}

function startHostPublicHeartbeat() {
  stopHostPublicHeartbeat();
  if (!state.mp.isHost || !state.mp.settings.isPublic || state.mp.isStarted) return;
  state.mp.heartbeatTimerId = setInterval(() => {
    if (!state.mp.isHost || !state.mp.settings.isPublic || state.mp.isStarted || !state.mp.roomCode) {
      stopHostPublicHeartbeat();
      return;
    }
    hostSyncPublicRoomRecord("waiting").catch(() => {});
  }, CONFIG.PUBLIC_ROOM_HEARTBEAT_MS);
}

function buildPublicRoomRow(roomCode, statusOverride = null) {
  const status = statusOverride || (state.mp.isStarted ? "started" : "waiting");
  const currentPlayers = Math.max(1, getLobbyAcceptedPlayers().length || state.mp.players.length || 1);
  const maxPlayers = clampMaxPlayers(state.mp.settings.maxPlayers);

  return {
    room_code: roomCode,
    host_id: state.mp.playerId,
    host_name: (state.mp.playerName || "Hôte").slice(0, 20),
    genre_label: getSourceLabel(state.mp.settings).slice(0, 80),
    difficulty: state.mp.settings.difficulty === "easy" ? "easy" : "hard",
    track_count: Math.max(1, Math.min(50, parseInt(state.mp.settings.trackCount, 10) || 5)),
    same_room: Boolean(state.mp.settings.sameRoom),
    current_players: Math.min(CONFIG.MAX_PLAYERS, currentPlayers),
    max_players: maxPlayers,
    status,
    updated_at: new Date().toISOString(),
  };
}

async function hostReservePublicRoomCode() {
  const client = getSupabaseClient();
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateRoomCode();
    const row = buildPublicRoomRow(candidate, "waiting");
    const { error } = await client.from("public_rooms").insert(row);
    if (!error) {
      state.mp.lastSyncedPlayerCount = row.current_players;
      return candidate;
    }
    if (error.code === "23505") {
      // Collision de code rarissime : on réessaie avec un nouveau code
      continue;
    }
    throw error;
  }
  throw new Error("Impossible de générer un code de salon public unique. Réessaie.");
}

async function hostSyncPublicRoomRecord(statusOverride = null) {
  if (!state.mp.isHost || !state.mp.roomCode) return;
  const client = getSupabaseClient();

  if (!state.mp.settings.isPublic) {
    stopHostPublicHeartbeat();
    await hostDeletePublicRoom();
    return;
  }

  const row = buildPublicRoomRow(state.mp.roomCode, statusOverride);
  // Met à jour uniquement la ligne appartenant à cet hôte
  const { data: updated, error: updateError } = await client
    .from("public_rooms")
    .update(row)
    .eq("room_code", state.mp.roomCode)
    .eq("host_id", state.mp.playerId)
    .select("room_code");

  if (updateError) {
    console.warn("Erreur update public_rooms:", updateError);
    throw updateError;
  }

  if (!updated || updated.length === 0) {
    const { error: insertError } = await client.from("public_rooms").insert(row);
    if (insertError) {
      console.warn("Erreur insert public_rooms:", insertError);
      throw insertError;
    }
  }

  state.mp.lastSyncedPlayerCount = row.current_players;

  if (row.status === "waiting") startHostPublicHeartbeat();
  else stopHostPublicHeartbeat();
}

async function hostDeletePublicRoom(roomCode = state.mp.roomCode, hostId = state.mp.playerId) {
  if (!roomCode) return;
  try {
    const client = getSupabaseClient();
    await client.from("public_rooms").delete().eq("room_code", roomCode).eq("host_id", hostId);
  } catch {}
}

function deletePublicRoomKeepalive(roomCode, hostId) {
  if (!roomCode || !hostId) return;
  const endpoint = `${CONFIG.DEFAULT_SUPABASE_URL}/rest/v1/public_rooms?room_code=eq.${encodeURIComponent(
    roomCode
  )}&host_id=eq.${encodeURIComponent(hostId)}`;
  try {
    fetch(endpoint, {
      method: "DELETE",
      keepalive: true,
      headers: { apikey: CONFIG.DEFAULT_SUPABASE_KEY },
    }).catch(() => {});
  } catch {}
}

function scheduleFetchPublicRooms() {
  clearTimeout(state.publicRoomsFetchTimerId);
  state.publicRoomsFetchTimerId = setTimeout(() => {
    fetchPublicRooms();
  }, 150);
}

async function fetchPublicRooms() {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from("public_rooms")
      .select("*")
      .eq("status", "waiting")
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      if (isTableMissingError(error)) {
        dom.publicRoomsStatus.textContent =
          "Exécute le script SQL dans Supabase pour activer la liste des parties publiques.";
      } else {
        dom.publicRoomsStatus.textContent = "Impossible de charger les parties publiques pour l'instant.";
      }
      dom.publicRoomsList.innerHTML = "";
      dom.publicRoomsCount.textContent = "0";
      return;
    }

    const now = Date.now();
    // Visibles uniquement si en attente (non démarrées) et heartbeat récent
    const openRooms = (data || []).filter((room) => {
      if (room.status !== "waiting") return false;
      const updatedMs = new Date(room.updated_at).getTime();
      return !Number.isNaN(updatedMs) && now - updatedMs <= CONFIG.PUBLIC_ROOM_STALE_MS;
    });

    state.publicRooms = openRooms;
    dom.publicRoomsStatus.textContent = "";
    renderPublicRoomsList();
  } catch {
    dom.publicRoomsStatus.textContent = "Connexion Supabase indisponible.";
  }
}

function renderPublicRoomsList() {
  const rooms = state.publicRooms;
  dom.publicRoomsCount.textContent = String(rooms.length);

  if (rooms.length === 0) {
    dom.publicRoomsList.innerHTML =
      '<div class="public-rooms-empty">Aucune partie publique en attente pour le moment. Crée la première !</div>';
    return;
  }

  dom.publicRoomsList.innerHTML = rooms
    .map((r) => {
      const isFull = r.current_players >= r.max_players;
      const diffBadge = r.difficulty === "easy" ? "🎯 Facile QCM" : "🔥 Difficile";
      const sameRoomBadge = r.same_room ? '<span class="room-meta-pill">📻 Même pièce</span>' : "";
      const code = String(r.room_code || "").replace(/[^A-Z0-9]/g, "");

      return `
        <div class="public-room-row">
          <div class="public-room-info">
            <div class="public-room-title">
              Salon de <strong>${escapeHtml(r.host_name)}</strong>
            </div>
            <div class="public-room-meta">
              <span class="room-meta-pill">${escapeHtml(r.genre_label)}</span>
              <span class="room-meta-pill">${diffBadge}</span>
              <span class="room-meta-pill">🎵 ${Number(r.track_count)} titres</span>
              ${sameRoomBadge}
            </div>
          </div>
          <div class="public-room-actions">
            <span class="room-occupancy-pill ${isFull ? "is-full" : ""}">
              ${Number(r.current_players)} / ${Number(r.max_players)} joueurs
            </span>
            <button
              class="btn ${isFull ? "btn-ghost" : "btn-primary"} btn-sm"
              type="button"
              data-join-public-code="${escapeHtml(code)}"
              ${isFull ? "disabled" : ""}
            >
              ${isFull ? "Complet" : "Rejoindre"}
            </button>
          </div>
        </div>
      `;
    })
    .join("");

  dom.publicRoomsList.querySelectorAll("[data-join-public-code]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.getAttribute("data-join-public-code");
      if (code) joinPublicRoom(code);
    });
  });
}

function initPublicRoomsRealtime() {
  if (state.publicRoomsChannel) return;
  try {
    const client = getSupabaseClient();
    // Sans filtre SQL : garantit la réception des transitions waiting -> started et suppressions
    state.publicRoomsChannel = client
      .channel("blindtest-public-rooms-feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "public_rooms" },
        () => {
          scheduleFetchPublicRooms();
        }
      )
      .subscribe();
  } catch {}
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

  if (!state.mp.isStarted) {
    try {
      await hostSyncPublicRoomRecord("waiting");
    } catch (err) {
      if (state.mp.settings.isPublic) {
        if (err && err.code === "23505") {
          dom.lobbyStartError.textContent =
            "Ce code est déjà utilisé par un autre salon public.";
        } else {
          dom.lobbyStartError.textContent = isTableMissingError(err)
            ? "Exécute le script SQL dans Supabase pour publier ce salon."
            : "Impossible de mettre à jour la liste publique.";
        }
      }
    }
  }
}

function renderLobbySettings() {
  const s = state.mp.settings;
  const isHost = state.mp.isHost;
  const isPublic = Boolean(s.isPublic);
  const maxPlayers = clampMaxPlayers(s.maxPlayers);

  // En-tête du lobby selon Privé / Public
  dom.lobbyVisibilityBadge.textContent = isPublic
    ? "🌍 Salon public · Sans code requis"
    : "🔒 Salon privé · Code requis";
  dom.lobbyVisibilityBadge.className = `card-badge ${isPublic ? "badge-public" : "badge-private"}`;

  dom.lobbyTitlePrefix.textContent = isPublic ? "Salon public ·" : "Code du salon :";
  dom.lobbyRoomCode.textContent = state.mp.roomCode || "----";

  // Badge de rôle
  dom.lobbySettingsRoleBadge.textContent = isHost
    ? "👑 Modifiable par l'hôte"
    : "🔒 Réglé par l'hôte";

  // Visibilité
  dom.lobbyVisPrivateBtn.classList.toggle("active", !isPublic);
  dom.lobbyVisPublicBtn.classList.toggle("active", isPublic);
  dom.lobbyVisPrivateBtn.disabled = !isHost;
  dom.lobbyVisPublicBtn.disabled = !isHost;

  // Limite de joueurs (2 à 20)
  dom.lobbyMaxPlayersInput.value = String(maxPlayers);
  dom.lobbyMaxPlayersInput.disabled = !isHost;
  dom.lobbyMaxPlayersValue.textContent = String(maxPlayers);
  dom.lobbyMaxPlayersDisplay.textContent = String(maxPlayers);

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
  dom.lobbyModeSummary.textContent = isPublic
    ? `${state.modeLabel} (visible tant que la partie n'a pas démarré)`
    : state.modeLabel;

  const visText = isPublic ? "🌍 Publique" : "🔒 Privée";
  const diffText = isEasy ? "Facile (QCM 4 choix)" : "Difficile (Saisie libre)";
  const audioText = s.sameRoom
    ? "📻 Son uniquement chez l'hôte"
    : "🎧 Son sur tous les appareils";
  dom.lobbySettingsSummaryLine.textContent = `Résumé : ${visText} • Max ${maxPlayers} joueurs • ${diffText} • ${s.trackCount} chansons • ${audioText}`;

  // Bouton Lancer de l'hôte
  if (isHost && !dom.lobbyStartBtn.disabled) {
    const shortDiff = isEasy ? "Facile" : "Difficile";
    dom.lobbyStartBtn.textContent = `🚀 Lancer la partie (${s.trackCount} morceaux · ${shortDiff})`;
  }
}

function handleJoinRejected(reason, maxPlayers = null) {
  const msg =
    reason === "started"
      ? "Impossible de rejoindre : cette partie a déjà démarré."
      : `Ce salon est complet (${maxPlayers || clampMaxPlayers(state.mp.settings.maxPlayers)}/${maxPlayers || clampMaxPlayers(state.mp.settings.maxPlayers)} joueurs).`;
  state.mp.lastJoinRejectedReason = reason;
  state.mp.lastJoinRejectedMaxPlayers = maxPlayers;

  leaveMultiplayerRoom().then(() => {
    switchScreen(dom.homeScreen);
    showError(msg);
    scheduleFetchPublicRooms();
  });
}

function getLobbyAcceptedPlayers() {
  if (state.mp.isHost && state.mp.acceptedPlayerIds && state.mp.acceptedPlayerIds.size > 0) {
    return state.mp.players.filter((p) => state.mp.acceptedPlayerIds.has(p.playerId));
  }
  return state.mp.players;
}

async function joinSupabaseChannel(roomCode, isHost) {
  await leaveMultiplayerRoom();
  const client = getSupabaseClient();

  state.mode = "multiplayer";
  state.mp.roomCode = roomCode;
  state.mp.isHost = isHost;
  state.mp.isStarted = false;
  state.mp.inActiveMatch = false;
  state.mp.lastJoinRejectedReason = null;
  state.mp.lastJoinRejectedMaxPlayers = null;
  state.mp.acceptedPlayerIds = isHost ? new Set([state.mp.playerId]) : new Set();
  state.mp.activePlayerIds = new Set();
  state.mp.joinedAt = Date.now();
  state.mp.playerName = getPlayerPseudo();
  state.mp.players = [];
  state.mp.scores = {};
  state.mp.roundProgress = {};
  state.mp.lastSyncedPlayerCount = -1;

  const channel = client.channel(`blindtest-room-${roomCode}`, {
    config: {
      broadcast: { self: true },
      presence: { key: state.mp.playerId },
    },
  });

  // Assigne immédiatement pour qu'un rejet précoce puisse proprement quitter ce salon
  state.mp.channel = channel;

  channel
    .on("presence", { event: "sync" }, () => {
      if (state.mp.channel !== channel) return;

      const presenceState = channel.presenceState();
      const list = [];
      Object.values(presenceState).forEach((entries) => {
        if (entries && entries.length > 0) {
          list.push(entries[0]);
        }
      });
      list.sort(
        (a, b) => a.joinedAt - b.joinedAt || String(a.playerId).localeCompare(String(b.playerId))
      );

      if (state.mp.isHost) {
        const presentIds = new Set(list.map((p) => p.playerId));
        if (!state.mp.isStarted) {
          // Retire les joueurs partis (tout en gardant l'hôte)
          for (const id of [...state.mp.acceptedPlayerIds]) {
            if (id !== state.mp.playerId && !presentIds.has(id)) {
              state.mp.acceptedPlayerIds.delete(id);
            }
          }
          const maxPlayers = clampMaxPlayers(state.mp.settings.maxPlayers);
          // Accepte les nouveaux dans la limite autorisée, rejette le surplus
          for (const p of list) {
            if (state.mp.acceptedPlayerIds.has(p.playerId)) continue;
            if (state.mp.acceptedPlayerIds.size < maxPlayers) {
              state.mp.acceptedPlayerIds.add(p.playerId);
            } else {
              sendBroadcast({
                type: "JOIN_REJECTED",
                targetPlayerId: p.playerId,
                reason: "full",
                maxPlayers,
              });
            }
          }
        } else {
          // Partie en cours : refuse tout arrivant tardif absent du snapshot initial
          for (const p of list) {
            if (!state.mp.activePlayerIds.has(p.playerId)) {
              sendBroadcast({
                type: "JOIN_REJECTED",
                targetPlayerId: p.playerId,
                reason: "started",
              });
            }
          }
        }
      } else if (!state.mp.inActiveMatch) {
        const hostEntry = list.find((p) => p.isHost);
        if (hostEntry) {
          const waitText = dom.lobbyGuestWait?.querySelector(".subtitle");
          if (hostEntry.isStarted) {
            const activeIds = Array.isArray(hostEntry.activePlayerIds)
              ? hostEntry.activePlayerIds
              : [];
            // Si le joueur est déjà retenu par l'hôte, on reste sur le lobby en attendant ROUND_START
            if (activeIds.includes(state.mp.playerId)) {
              if (waitText) {
                waitText.textContent = "⏳ L'hôte prépare les musiques...";
              }
            } else {
              handleJoinRejected("started");
              return;
            }
          } else if (waitText) {
            waitText.textContent = "⏳ En attente que l'hôte lance la partie...";
          }
          if (hostEntry.settings) {
            state.mp.settings = { ...DEFAULT_MP_SETTINGS, ...hostEntry.settings };
            renderLobbySettings();
          }
        }
      }

      state.mp.players = list;
      renderLobbyPlayers();
      renderLiveScoreboard();
      updateSkipButtonLabel();

      // Synchronisation du nombre de joueurs dans la liste publique
      if (state.mp.isHost && state.mp.settings.isPublic && !state.mp.isStarted) {
        const acceptedCount = Math.max(1, getLobbyAcceptedPlayers().length);
        if (acceptedCount !== state.mp.lastSyncedPlayerCount) {
          hostSyncPublicRoomRecord("waiting").catch(() => {});
        }
      }

      if (state.mp.isHost && state.mode === "multiplayer" && !state.roundResolved && state.tracks.length > 0) {
        hostCheckAllPlayersDone();
      }
    })
    .on("broadcast", { event: "game_event" }, ({ payload }) => {
      if (state.mp.channel !== channel) return;
      handleMultiplayerEvent(payload);
    });

  await new Promise((resolve, reject) => {
    channel.subscribe(async (status) => {
      if (state.mp.channel !== channel) {
        resolve();
        return;
      }
      if (status === "SUBSCRIBED") {
        await channel.track(getPresencePayload());
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        reject(new Error("Impossible de rejoindre le salon Supabase Realtime."));
      }
    });
  });
}

async function createMultiplayerRoom() {
  const isPublic = state.createVisibility === "public";
  const maxPlayers = clampMaxPlayers(state.createMaxPlayers);
  setLoading(true, isPublic ? "Création du salon public..." : "Création du salon privé...");

  let reservedPublicCode = null;
  try {
    state.mp.playerName = getPlayerPseudo();
    state.mp.settings = {
      difficulty: "hard",
      trackCount: 5,
      sameRoom: false,
      genreValue: dom.mpGenreSelect.value,
      playlistValue: dom.mpPlaylistInput.value.trim(),
      isPublic,
      maxPlayers,
    };

    let code;
    if (isPublic) {
      try {
        code = await hostReservePublicRoomCode();
        reservedPublicCode = code;
      } catch (err) {
        throw new Error(
          isTableMissingError(err)
            ? "La table public_rooms n'existe pas encore dans Supabase : exécute le script SQL fourni."
            : err.message || "Impossible de publier le salon dans la liste publique."
        );
      }
    } else {
      code = generateRoomCode();
    }

    state.modeLabel = buildModeLabel(code, state.mp.settings);
    await joinSupabaseChannel(code, true);
    if (isPublic) startHostPublicHeartbeat();

    dom.lobbyHostControls.classList.remove("hidden");
    dom.lobbyGuestWait.classList.add("hidden");
    dom.lobbyCopyFeedback.textContent = "";
    dom.lobbyStartError.textContent = "";
    dom.lobbyMaxPlayersHint.textContent = "";
    renderLobbySettings();

    setLoading(false);
    switchScreen(dom.lobbyScreen);
  } catch (err) {
    if (reservedPublicCode && !state.mp.roomCode) {
      await hostDeletePublicRoom(reservedPublicCode, state.mp.playerId);
    }
    setLoading(false);
    showError(err.message || "Erreur lors de la création du salon.");
  }
}

async function joinPublicRoom(roomCode) {
  const code = String(roomCode || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(code)) return;

  setLoading(true, "Vérification et connexion au salon public...");
  try {
    const client = getSupabaseClient();
    const { data: room, error } = await client
      .from("public_rooms")
      .select("*")
      .eq("room_code", code)
      .maybeSingle();

    if (error || !room) {
      scheduleFetchPublicRooms();
      throw new Error("Cette partie publique n'est plus disponible.");
    }
    if (room.status !== "waiting") {
      scheduleFetchPublicRooms();
      throw new Error("Cette partie a déjà démarré.");
    }
    if (Date.now() - new Date(room.updated_at).getTime() > CONFIG.PUBLIC_ROOM_STALE_MS) {
      scheduleFetchPublicRooms();
      throw new Error("Ce salon public vient de fermer.");
    }
    if (room.current_players >= room.max_players) {
      scheduleFetchPublicRooms();
      throw new Error(`Ce salon est complet (${room.current_players}/${room.max_players} joueurs).`);
    }

    state.mp.settings = {
      ...DEFAULT_MP_SETTINGS,
      isPublic: true,
      maxPlayers: clampMaxPlayers(room.max_players),
      difficulty: room.difficulty === "easy" ? "easy" : "hard",
      trackCount: room.track_count || 5,
      sameRoom: Boolean(room.same_room),
    };
    await joinSupabaseChannel(code, false);

    if (state.mp.lastJoinRejectedReason || !state.mp.channel) {
      setLoading(false);
      return;
    }

    dom.lobbyHostControls.classList.add("hidden");
    dom.lobbyGuestWait.classList.remove("hidden");
    dom.lobbyCopyFeedback.textContent = "";
    dom.lobbyStartError.textContent = "";
    dom.lobbyMaxPlayersHint.textContent = "";
    renderLobbySettings();

    setLoading(false);
    switchScreen(dom.lobbyScreen);
  } catch (err) {
    setLoading(false);
    showError(err.message || "Impossible de rejoindre cette partie publique.");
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

    if (state.mp.lastJoinRejectedReason || !state.mp.channel) {
      setLoading(false);
      return;
    }

    state.modeLabel = `Salon ${code}`;
    dom.lobbyModeSummary.textContent = "En attente des paramètres de l'hôte...";
    dom.lobbyHostControls.classList.add("hidden");
    dom.lobbyGuestWait.classList.remove("hidden");
    dom.lobbyCopyFeedback.textContent = "";
    dom.lobbyStartError.textContent = "";
    dom.lobbyMaxPlayersHint.textContent = "";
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
  stopHostPublicHeartbeat();

  const wasHost = state.mp.isHost;
  const oldCode = state.mp.roomCode;
  const oldHostId = state.mp.playerId;
  const oldChannel = state.mp.channel;

  state.mp.channel = null;
  state.mp.roomCode = "";
  state.mp.isHost = false;
  state.mp.isStarted = false;
  state.mp.inActiveMatch = false;
  state.mp.acceptedPlayerIds = new Set();
  state.mp.activePlayerIds = new Set();
  state.mp.lastSyncedPlayerCount = -1;
  state.mp.roundOptions = {};
  state.mp.pendingOptionsPromises = {};

  if (wasHost && oldCode) {
    await hostDeletePublicRoom(oldCode, oldHostId);
  }

  if (oldChannel && state.supabaseClient) {
    try {
      await oldChannel.untrack();
      await state.supabaseClient.removeChannel(oldChannel);
    } catch {}
  }
}

function sendBroadcast(payload) {
  if (!state.mp.channel) return;
  state.mp.channel.send({
    type: "broadcast",
    event: "game_event",
    payload,
  });
}

function getActiveMatchPlayers() {
  if (state.mp.activePlayerIds && state.mp.activePlayerIds.size > 0) {
    return state.mp.players.filter((p) => state.mp.activePlayerIds.has(p.playerId));
  }
  return getLobbyAcceptedPlayers();
}

function renderLobbyPlayers() {
  const displayPlayers = getLobbyAcceptedPlayers();
  dom.lobbyPlayerCount.textContent = String(displayPlayers.length);
  dom.lobbyMaxPlayersDisplay.textContent = String(clampMaxPlayers(state.mp.settings.maxPlayers));
  dom.lobbyPlayersList.innerHTML = displayPlayers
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
  const active = getActiveMatchPlayers();
  const total = active.length || 1;
  const skippedCount = active.filter(
    (p) => state.mp.roundProgress[p.playerId]?.skipped
  ).length;
  dom.skipBtn.textContent = `Passer (${skippedCount}/${total}) ⏭`;
}

/**
 * L'hôte verrouille le salon (disparition immédiate de la liste publique),
 * charge les morceaux puis diffuse le début de la partie avec les paramètres figés.
 */
async function hostStartMultiplayerMatch() {
  if (!state.mp.isHost) return;
  dom.lobbyStartBtn.disabled = true;
  dom.lobbyStartError.textContent = "";
  dom.lobbyStartBtn.textContent = "Chargement des musiques...";

  // Rafraîchit la présence juste avant le verrouillage (évite de rater un joueur en 4G)
  if (state.mp.channel) {
    const presenceState = state.mp.channel.presenceState();
    const latestList = [];
    Object.values(presenceState).forEach((entries) => {
      if (entries && entries.length > 0) latestList.push(entries[0]);
    });
    latestList.sort(
      (a, b) => a.joinedAt - b.joinedAt || String(a.playerId).localeCompare(String(b.playerId))
    );
    const presentIds = new Set(latestList.map((p) => p.playerId));
    for (const id of [...state.mp.acceptedPlayerIds]) {
      if (id !== state.mp.playerId && !presentIds.has(id)) {
        state.mp.acceptedPlayerIds.delete(id);
      }
    }
    const maxPlayers = clampMaxPlayers(state.mp.settings.maxPlayers);
    for (const p of latestList) {
      if (state.mp.acceptedPlayerIds.has(p.playerId)) continue;
      if (state.mp.acceptedPlayerIds.size < maxPlayers) {
        state.mp.acceptedPlayerIds.add(p.playerId);
      }
    }
    state.mp.players = latestList;
  }

  // Verrouille immédiatement l'accès pour que personne n'entre pendant le chargement
  const lobbyPlayers = getLobbyAcceptedPlayers();
  state.mp.isStarted = true;
  state.mp.inActiveMatch = true;
  state.mp.activePlayerIds = new Set(lobbyPlayers.map((p) => p.playerId));
  state.mp.activePlayerIds.add(state.mp.playerId);
  if (state.mp.channel) {
    state.mp.channel.track(getPresencePayload()).catch(() => {});
  }

  if (state.mp.settings.isPublic) {
    await hostSyncPublicRoomRecord("started").catch(() => {});
  }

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
    getActiveMatchPlayers().forEach((p) => {
      state.mp.scores[p.playerId] = 0;
    });

    state.modeLabel = buildModeLabel(state.mp.roomCode, matchSettings);

    if (matchSettings.difficulty === "easy") {
      dom.lobbyStartBtn.textContent = "Préparation des propositions...";
      await hostEnsureRoundOptions(0);
    }

    await hostBroadcastRoundStart(0);
  } catch (err) {
    // En cas d'erreur Deezer, ré-ouvre le salon dans la liste publique
    state.mp.isStarted = false;
    state.mp.inActiveMatch = false;
    state.mp.activePlayerIds = new Set();
    if (state.mp.channel) {
      state.mp.channel.track(getPresencePayload()).catch(() => {});
    }
    if (state.mp.settings.isPublic) {
      await hostSyncPublicRoomRecord("waiting").catch(() => {});
    }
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
    activePlayerIds: [...state.mp.activePlayerIds],
  });
}

function handleMultiplayerEvent(payload) {
  if (!payload || !payload.type) return;

  switch (payload.type) {
    case "JOIN_REJECTED": {
      if (!state.mp.isHost && payload.targetPlayerId === state.mp.playerId) {
        handleJoinRejected(payload.reason, payload.maxPlayers);
      }
      break;
    }

    case "SETTINGS_UPDATE": {
      if (!state.mp.isHost && payload.settings) {
        state.mp.settings = { ...DEFAULT_MP_SETTINGS, ...payload.settings };
        renderLobbySettings();
      }
      break;
    }

    case "ROUND_START": {
      clearInterval(state.nextRoundTimerId);
      state.mp.inActiveMatch = true;
      if (Array.isArray(payload.activePlayerIds) && payload.activePlayerIds.length > 0) {
        state.mp.activePlayerIds = new Set(payload.activePlayerIds);
      }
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
      state.timerId = null;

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
      dom.guessForm.classList.add("hidden");
      dom.kahootChoices.classList.add("hidden");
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
      state.mp.inActiveMatch = false;
      switchScreen(dom.summaryScreen);

      const myScore = state.mp.scores[state.mp.playerId] || 0;
      dom.summaryModeTag.textContent = state.modeLabel;
      dom.finalScore.textContent = `${myScore} pts`;
      dom.finalMaxWrapper.classList.add("hidden");
      dom.summaryDailyLeaderboard.classList.add("hidden");
      dom.summaryComment.textContent = "Classement final du salon";
      dom.shareBtn.classList.add("hidden");
      dom.mpReplayLobbyBtn.classList.remove("hidden");
      dom.shareFeedback.textContent = "";

      const ranking = getActiveMatchPlayers()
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
            <span>${medals[idx] || `#${idx + 1}`} ${escapeHtml(p.name)}${
            p.playerId === state.mp.playerId ? " (Toi)" : ""
          }</span>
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
      state.mp.isStarted = false;
      state.mp.inActiveMatch = false;
      state.mp.activePlayerIds = new Set();
      state.mp.scores = {};
      state.mp.roundProgress = {};
      state.mp.roundOptions = {};
      state.mp.pendingOptionsPromises = {};
      state.history = [];
      state.roundResolved = false;
      state.isWaitingOthers = false;
      state.hasSkipped = false;

      if (state.mp.isHost) {
        const maxPlayers = clampMaxPlayers(state.mp.settings.maxPlayers);
        const keepIds = new Set([state.mp.playerId]);
        for (const p of state.mp.players) {
          if (keepIds.size >= maxPlayers) break;
          keepIds.add(p.playerId);
        }
        state.mp.acceptedPlayerIds = keepIds;

        if (state.mp.channel) {
          state.mp.channel.track(getPresencePayload()).catch(() => {});
        }
        if (state.mp.settings.isPublic) {
          hostSyncPublicRoomRecord("waiting").catch(() => {});
        }
        dom.lobbyHostControls.classList.remove("hidden");
        dom.lobbyGuestWait.classList.add("hidden");
      } else {
        dom.lobbyHostControls.classList.add("hidden");
        dom.lobbyGuestWait.classList.remove("hidden");
      }

      dom.lobbyStartError.textContent = "";
      dom.lobbyMaxPlayersHint.textContent = "";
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

function isPlayerInActiveMatch(playerId) {
  if (!state.mp.activePlayerIds || state.mp.activePlayerIds.size === 0) return true;
  return state.mp.activePlayerIds.has(playerId);
}

function hostEvaluateGuess({ senderId, senderName, guess, timeLeft }) {
  if (!isPlayerInActiveMatch(senderId)) return;
  const track = state.tracks[state.currentIndex];
  if (!track) return;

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
  if (!isPlayerInActiveMatch(senderId)) return;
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
  if (!isPlayerInActiveMatch(senderId)) return;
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
 * Vérifie si tous les joueurs actifs de la partie ont terminé la manche ou voté Skip.
 */
function hostCheckAllPlayersDone() {
  if (!state.mp.isHost || state.roundResolved) return;
  const activePlayers = getActiveMatchPlayers();
  if (activePlayers.length === 0) return;

  const isEasy = state.mp.matchSettings.difficulty === "easy";
  const allDone = activePlayers.every((p) => {
    const pr = state.mp.roundProgress[p.playerId];
    if (!pr) return false;
    if (pr.skipped) return true;
    return isEasy ? pr.artistAnswered && pr.titleAnswered : pr.artist && pr.title;
  });

  if (allDone) {
    const allSkipped = activePlayers.every(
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
  if (!track) return;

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
  const sorted = [...getActiveMatchPlayers()].sort(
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
   10. Gestion unifiée des formulaires, résumé, stats locales & Classement du jour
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
        streakDate: null,
        lastScore: null,
        status: null,
      }
    );
  } catch {
    return { streak: 0, lastDate: null, streakDate: null, lastScore: null, status: null };
  }
}

function saveDailyLocalRecord(score, status = "completed") {
  const today = getTodayKey();
  const yesterdayKey = getYesterdayKey();
  const stats = loadStats();

  const previousStreakDate = stats.streakDate || stats.lastDate;
  if (status === "completed" && previousStreakDate !== today) {
    stats.streak = previousStreakDate === yesterdayKey ? (stats.streak || 0) + 1 : 1;
    stats.streakDate = today;
  }

  stats.lastDate = today;
  stats.status = status;
  if (score !== null && score !== undefined) {
    stats.lastScore = Number(score);
  } else if (status === "started") {
    stats.lastScore = null;
  }

  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(stats));
  } catch {}
  return stats;
}

function hasPlayedDailyToday() {
  const today = getTodayKey();
  if (state.dailyServerLockedDate === today) return true;
  const stats = loadStats();
  return stats.lastDate === today;
}

function markDailyStarted() {
  saveDailyLocalRecord(null, "started");
  refreshDailyUI();
}

function saveDailyCompletion(score) {
  saveDailyLocalRecord(score, "completed");
  state.dailyServerLockedDate = getTodayKey();
  state.dailyServerScore = Number(score);
  refreshDailyUI();
}

function updateDailyResetCountdown() {
  if (!dom.dailyResetCountdown) return;
  dom.dailyResetCountdown.textContent = `Dans ${formatRemainingDuration(getMsUntilParisMidnight())}`;
}

function refreshDailyUI() {
  const today = getTodayKey();
  state.currentDailyDateKey = today;

  const formattedDate = formatFrenchDate(today);
  dom.dailyDateLabel.textContent = formattedDate;
  dom.dailyLeaderboardDate.textContent = formattedDate;
  dom.summaryDailyLbDate.textContent = formattedDate;

  const stats = loadStats();
  dom.streakCount.textContent = String(stats.streak || 0);
  syncDailyPseudoPreview();
  updateDailyResetCountdown();

  const played = hasPlayedDailyToday();
  const displayedScore =
    state.dailyServerLockedDate === today && state.dailyServerScore !== null
      ? state.dailyServerScore
      : stats.lastDate === today
      ? stats.lastScore
      : null;

  dom.startDailyBtn.disabled = played;
  if (played) {
    dom.startDailyBtn.textContent = "Déjà joué aujourd'hui ✅";
    if (displayedScore !== null && displayedScore !== undefined) {
      dom.dailyStatusNote.textContent = `Déjà joué aujourd'hui : ${displayedScore}/10 — Reviens après minuit (heure de Paris).`;
    } else {
      dom.dailyStatusNote.textContent =
        "Tentative du jour déjà commencée — Reviens après minuit (heure de Paris).";
    }
  } else {
    dom.startDailyBtn.textContent = "Jouer le défi du jour";
    dom.dailyStatusNote.textContent = "Nouveau tirage disponible ! (1 tentative par jour)";
  }
}

function startDailyClock() {
  clearInterval(state.dailyClockTimerId);
  state.currentDailyDateKey = getTodayKey();
  updateDailyResetCountdown();

  state.dailyClockTimerId = setInterval(() => {
    const nowKey = getTodayKey();
    if (nowKey !== state.currentDailyDateKey) {
      state.currentDailyDateKey = nowKey;
      state.dailyServerLockedDate = null;
      state.dailyServerScore = null;
      state.dailyLeaderboard = [];
      refreshDailyUI();
      fetchDailyLeaderboard();
    } else {
      updateDailyResetCountdown();
    }
  }, 30000);
}

async function checkDailyAlreadyPlayedServer() {
  try {
    const client = getSupabaseClient();
    const { data, error } = await client
      .from("daily_scores")
      .select("score, player_name, created_at")
      .eq("play_date", getTodayKey())
      .eq("player_uid", state.playerUid)
      .maybeSingle();

    if (error || !data) return null;
    return data;
  } catch {
    return null;
  }
}

async function submitDailyScore(score) {
  const maxScore = state.tracks.length * 2 || 10;
  const clampedScore = Math.max(0, Math.min(maxScore, Math.round(Number(score) || 0)));

  try {
    const client = getSupabaseClient();
    const { error } = await client.from("daily_scores").insert({
      play_date: getTodayKey(),
      player_uid: state.playerUid,
      player_name: getPlayerPseudo(),
      score: clampedScore,
    });

    if (error) {
      if (isTableMissingError(error)) {
        return {
          ok: false,
          warningMessage:
            "Exécute le script SQL de la table daily_scores dans Supabase pour activer le classement.",
        };
      }
      if (error.code === "23505") {
        return {
          ok: true,
          warningMessage: "Ton score du jour est déjà enregistré dans le classement.",
        };
      }
      console.warn("Erreur insert daily_scores:", error);
      return {
        ok: false,
        warningMessage: "Score sauvegardé localement, mais l'envoi vers Supabase a échoué.",
      };
    }

    return { ok: true, warningMessage: "" };
  } catch {
    return {
      ok: false,
      warningMessage: "Connexion Supabase indisponible — score enregistré en local.",
    };
  }
}

function buildDailyLbRowHtml(entry, rank, isMe) {
  const medals = ["🥇", "🥈", "🥉"];
  const rankDisplay = rank <= 3 ? medals[rank - 1] : `#${rank}`;
  const timeStr = entry.created_at ? formatParisTime(entry.created_at) : "";
  const rankClass = rank <= 3 ? `rank-${rank}` : "";

  return `
    <div class="daily-lb-row ${rankClass} ${isMe ? "is-me" : ""}">
      <div class="daily-lb-left">
        <span class="daily-lb-rank">${rankDisplay}</span>
        <span class="daily-lb-name">${escapeHtml(entry.player_name || "Joueur")}${
    isMe ? " (Toi)" : ""
  }</span>
      </div>
      <div class="daily-lb-right">
        ${timeStr ? `<span class="daily-lb-time">${escapeHtml(timeStr)}</span>` : ""}
        <span class="daily-lb-score">${Number(entry.score)} / 10</span>
      </div>
    </div>
  `;
}

function renderDailyLeaderboardInto(listEl, footerEl, statusEl, warningMessage = "") {
  if (!listEl || !statusEl) return;

  const entries = state.dailyLeaderboard || [];
  statusEl.textContent = warningMessage || "";

  if (entries.length === 0) {
    listEl.innerHTML =
      '<div class="public-rooms-empty">Aucun score enregistré aujourd\'hui. Sois le premier !</div>';
    if (footerEl) {
      footerEl.innerHTML = "";
      footerEl.classList.add("hidden");
    }
    return;
  }

  const topEntries = entries.slice(0, 10);
  listEl.innerHTML = topEntries
    .map((entry, idx) =>
      buildDailyLbRowHtml(entry, idx + 1, entry.player_uid === state.playerUid)
    )
    .join("");

  if (footerEl) {
    const myIdx = entries.findIndex((e) => e.player_uid === state.playerUid);
    if (myIdx >= 10) {
      footerEl.innerHTML = buildDailyLbRowHtml(entries[myIdx], myIdx + 1, true);
      footerEl.classList.remove("hidden");
    } else {
      footerEl.innerHTML = "";
      footerEl.classList.add("hidden");
    }
  }
}

let dailyLbFetchTimerId = null;
function scheduleFetchDailyLeaderboard() {
  clearTimeout(dailyLbFetchTimerId);
  dailyLbFetchTimerId = setTimeout(() => {
    fetchDailyLeaderboard();
  }, 200);
}

async function fetchDailyLeaderboard(warningMessage = "") {
  try {
    const client = getSupabaseClient();
    const today = getTodayKey();
    const { data, error } = await client
      .from("daily_scores")
      .select("id, play_date, player_uid, player_name, score, created_at")
      .eq("play_date", today)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(100);

    if (error) {
      const msg = isTableMissingError(error)
        ? "Exécute le script SQL de la table daily_scores dans Supabase pour activer le classement."
        : warningMessage || "Impossible de charger le classement du jour pour l'instant.";
      dom.dailyLeaderboardStatus.textContent = msg;
      dom.summaryDailyLbStatus.textContent = msg;
      dom.dailyLeaderboardList.innerHTML = "";
      dom.summaryDailyLbList.innerHTML = "";
      dom.dailyLeaderboardMe.classList.add("hidden");
      dom.summaryDailyLbMe.classList.add("hidden");
      return;
    }

    state.dailyLeaderboard = data || [];

    const myEntry = state.dailyLeaderboard.find((e) => e.player_uid === state.playerUid);
    if (myEntry) {
      state.dailyServerLockedDate = today;
      state.dailyServerScore = Number(myEntry.score);
      const localStats = loadStats();
      if (localStats.lastDate !== today || localStats.lastScore !== Number(myEntry.score)) {
        saveDailyLocalRecord(myEntry.score, "completed");
      }
      refreshDailyUI();
    }

    renderDailyLeaderboardInto(
      dom.dailyLeaderboardList,
      dom.dailyLeaderboardMe,
      dom.dailyLeaderboardStatus,
      warningMessage
    );
    renderDailyLeaderboardInto(
      dom.summaryDailyLbList,
      dom.summaryDailyLbMe,
      dom.summaryDailyLbStatus,
      warningMessage
    );
  } catch {
    const msg = warningMessage || "Connexion Supabase indisponible.";
    dom.dailyLeaderboardStatus.textContent = msg;
    dom.summaryDailyLbStatus.textContent = msg;
  }
}

function initDailyLeaderboardRealtime() {
  if (state.dailyLbChannel) return;
  try {
    const client = getSupabaseClient();
    state.dailyLbChannel = client
      .channel("blindtest-daily-scores-feed")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "daily_scores" },
        () => {
          scheduleFetchDailyLeaderboard();
        }
      )
      .subscribe();
  } catch {}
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
function setHomeCreateVisibility(visibility) {
  state.createVisibility = visibility === "public" ? "public" : "private";
  const isPublic = state.createVisibility === "public";

  dom.visPrivateBtn.classList.toggle("active", !isPublic);
  dom.visPublicBtn.classList.toggle("active", isPublic);
  dom.createRoomBtn.textContent = isPublic
    ? "Créer un salon public"
    : "Créer un salon privé";
}

// Accueil : pseudo, visibilité, limite de joueurs & salons publics
dom.mpPseudoInput.addEventListener("input", () => {
  const raw = dom.mpPseudoInput.value.trim();
  if (raw) {
    localStorage.setItem(CONFIG.PSEUDO_STORAGE_KEY, raw.slice(0, 20));
  } else {
    localStorage.removeItem(CONFIG.PSEUDO_STORAGE_KEY);
  }
  syncDailyPseudoPreview();
});

[dom.visPrivateBtn, dom.visPublicBtn].forEach((btn) => {
  btn.addEventListener("click", () => {
    setHomeCreateVisibility(btn.dataset.visibility);
  });
});

dom.mpMaxPlayersInput.addEventListener("input", () => {
  const val = clampMaxPlayers(dom.mpMaxPlayersInput.value);
  state.createMaxPlayers = val;
  dom.mpMaxPlayersValue.textContent = String(val);
});

dom.roomCodeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    joinMultiplayerRoom();
  }
});

dom.createRoomBtn.addEventListener("click", createMultiplayerRoom);
dom.joinRoomBtn.addEventListener("click", joinMultiplayerRoom);
dom.refreshPublicRoomsBtn.addEventListener("click", fetchPublicRooms);
dom.refreshDailyLbBtn.addEventListener("click", () => fetchDailyLeaderboard());

// Lobby : lancement & paramètres (hôte uniquement)
dom.lobbyStartBtn.addEventListener("click", hostStartMultiplayerMatch);

[dom.lobbyVisPrivateBtn, dom.lobbyVisPublicBtn].forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!state.mp.isHost) return;
    const isPublic = btn.dataset.lobbyVisibility === "public";
    if (Boolean(state.mp.settings.isPublic) === isPublic) return;
    dom.lobbyStartError.textContent = "";
    state.mp.settings.isPublic = isPublic;
    hostSyncSettings();
  });
});

let lobbyMaxPlayersSyncTimerId = null;
dom.lobbyMaxPlayersInput.addEventListener("input", () => {
  if (!state.mp.isHost) return;
  const connectedCount = Math.max(CONFIG.MIN_PLAYERS, getLobbyAcceptedPlayers().length);
  const requested = clampMaxPlayers(dom.lobbyMaxPlayersInput.value);
  const applied = Math.max(connectedCount, requested);

  if (requested < connectedCount) {
    dom.lobbyMaxPlayersInput.value = String(applied);
    dom.lobbyMaxPlayersHint.textContent = `Minimum ${connectedCount} joueurs (déjà connectés dans le salon).`;
  } else {
    dom.lobbyMaxPlayersHint.textContent = "";
  }

  state.mp.settings.maxPlayers = applied;
  dom.lobbyMaxPlayersValue.textContent = String(applied);
  dom.lobbyMaxPlayersDisplay.textContent = String(applied);

  clearTimeout(lobbyMaxPlayersSyncTimerId);
  lobbyMaxPlayersSyncTimerId = setTimeout(() => {
    hostSyncSettings();
  }, 180);
});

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
  scheduleFetchPublicRooms();
});

dom.mpReplayLobbyBtn.addEventListener("click", () => {
  if (state.mp.isHost) {
    sendBroadcast({ type: "RETURN_LOBBY" });
  } else {
    state.mp.inActiveMatch = false;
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

dom.audioPlayer.addEventListener("ended", () => {
  dom.equalizer.classList.remove("playing");
});

async function returnHome() {
  stopAllTimersAndAudio();
  await leaveMultiplayerRoom();
  switchScreen(dom.homeScreen);
  refreshDailyUI();
  scheduleFetchPublicRooms();
  scheduleFetchDailyLeaderboard();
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

// Nettoyage rapide si l'hôte ferme ou recharge l'onglet
function handlePageUnload() {
  if (state.mp.isHost && state.mp.roomCode) {
    deletePublicRoomKeepalive(state.mp.roomCode, state.mp.playerId);
  }
}
window.addEventListener("pagehide", handlePageUnload);
window.addEventListener("beforeunload", handlePageUnload);

// Initialisation
state.playerUid = getOrCreatePlayerUid();

const savedPseudo = localStorage.getItem(CONFIG.PSEUDO_STORAGE_KEY);
if (savedPseudo) dom.mpPseudoInput.value = savedPseudo;

setHomeCreateVisibility("private");
state.createMaxPlayers = clampMaxPlayers(dom.mpMaxPlayersInput.value);
dom.mpMaxPlayersValue.textContent = String(state.createMaxPlayers);

refreshDailyUI();
startDailyClock();
fetchDailyLeaderboard();
initDailyLeaderboardRealtime();

fetchPublicRooms();
initPublicRoomsRealtime();

clearInterval(state.publicRoomsRefreshTimerId);
state.publicRoomsRefreshTimerId = setInterval(() => {
  if (dom.homeScreen.classList.contains("active")) {
    fetchPublicRooms();
  }
}, 20000);

// Vérification silencieuse côté serveur au chargement pour verrouiller l'essai quotidien même si localStorage a été vidé
checkDailyAlreadyPlayedServer().then((serverEntry) => {
  if (serverEntry) {
    state.dailyServerLockedDate = getTodayKey();
    state.dailyServerScore = Number(serverEntry.score);
    saveDailyLocalRecord(serverEntry.score, "completed");
    refreshDailyUI();
  }
});
