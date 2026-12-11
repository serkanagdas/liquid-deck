/* Liquid Deck — vanilla JS client
   WebSocket telemetry, hardware gauges, configurable boards, deck editor and mixer.
   No dependencies. */

(() => {
  "use strict";

  const TOKEN_KEY = "liquid-deck.token";
  const MAX_RECONNECT_MS = 10_000;
  const ACTION_TIMEOUT_MS = 12_000;
  const LONG_PRESS_MS = 550;

  const MAX_BUTTONS = 32;
  const MAX_BOARDS = 16;
  const MIN_COLUMNS = 2;
  const MAX_COLUMNS = 8;

  const COLORS = {
    blue: "#0a84ff",
    cyan: "#64d2ff",
    violet: "#bf5af2",
    pink: "#ff375f",
    green: "#30d158",
    orange: "#ff9f0a",
    yellow: "#ffd60a",
    red: "#ff453a",
    slate: "#c7c7cc",
  };
  const COLOR_NAMES = Object.keys(COLORS);

  const ACTIONS = [
    "discord_mute",
    "discord_deafen",
    "media",
    "volume",
    "mute",
    "key",
    "script",
    "launch",
    "terminal",
    "game_mode",
    "url",
    "sound",
    "obs",
    "audio",
    "sonar",
    "board",
    "panel",
    "none",
  ];

  const ACTION_LABELS = {
    discord_mute: "Discord · mic mute",
    discord_deafen: "Discord · deafen",
    media: "Media control",
    volume: "System volume",
    mute: "System mute",
    key: "Keyboard shortcut",
    script: "Run script",
    launch: "Launch app",
    terminal: "Open terminal",
    game_mode: "Game mode",
    url: "Open URL",
    sound: "Play sound",
    obs: "OBS WebSocket",
    audio: "Audio mixer",
    sonar: "SteelSeries Sonar",
    board: "Switch board",
    panel: "Open panel",
    none: "No action",
  };

  const MEDIA_COMMANDS = ["play_pause", "next", "previous", "stop"];
  const LAUNCH_TARGETS = [
    "terminal",
    "browser",
    "files",
    "calculator",
    "editor",
  ];
  const PANELS = ["editor", "settings", "audio"];
  const OBS_OPS = [
    "scene",
    "record_start",
    "record_stop",
    "record_toggle",
    "stream_start",
    "stream_stop",
    "stream_toggle",
    "mute_toggle",
    "mute_on",
    "mute_off",
    "replay_start",
    "replay_stop",
    "replay_save",
    "scene_collection",
    "test",
  ];
  const AUDIO_OPS = ["output", "volume", "mute", "app_volume", "app_mute"];
  const SONAR_OPS = [
    ["output", "Çıkış cihazı değiştir"],
    ["input", "Mikrofon cihazı değiştir"],
    ["mute", "Kanal sessiz (aç/kapat)"],
    ["volume", "Kanal sesi ayarla (%)"],
    ["volume_up", "Kanal sesini artır"],
    ["volume_down", "Kanal sesini azalt"],
    ["chat_mix", "ChatMix dengesi"],
    ["preset", "EQ / Preset seç"],
    ["mode", "Classic / Streamer modu"],
  ];

  const ICON_NAMES = [
    "bolt",
    "mic",
    "mic-off",
    "headphones",
    "headphones-off",
    "play",
    "pause",
    "previous",
    "next",
    "volume-up",
    "volume-down",
    "volume-x",
    "speaker",
    "terminal",
    "gamepad",
    "record",
    "stream",
    "camera",
    "folder",
    "globe",
    "chat",
    "music",
    "code",
    "grid",
    "sliders",
    "settings",
    "sound",
    "obs",
    "github",
    "book",
    "cpu",
    "memory",
    "thermometer",
    "wifi",
    "activity",
    "play-circle",
    "copy",
    "refresh",
    "lock",
    "edit",
    "arrow-up",
    "arrow-down",
  ];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const els = {
    clockTime: $("#clockTime"),
    clockSeconds: $("#clockSeconds"),
    clockDate: $("#clockDate"),
    brandHost: $("#brandHost"),
    reconnectBanner: $("#reconnectBanner"),
    reconnectText: $("#reconnectText"),

    cpuValue: $("#cpuValue"),
    cpuTemp: $("#cpuTemp"),
    cpuCores: $("#cpuCores"),
    cpuSensorLabel: $("#cpuSensorLabel"),
    cpuFan: $("#cpuFan"),

    ramValue: $("#ramValue"),
    ramSummary: $("#ramSummary"),

    netDownValue: $("#netDownValue"),
    netDownUnit: $("#netDownUnit"),
    netUpValue: $("#netUpValue"),
    netUpUnit: $("#netUpUnit"),
    netStrip: $("#netStrip"),
    stripPing: $("#stripPing"),
    gpuName: $("#gpuName"),
    gpuUsage: $("#gpuUsage"),
    gpuTemp: $("#gpuTemp"),
    gpuMemory: $("#gpuMemory"),
    gpuClock: $("#gpuClock"),
    gpuMemClock: $("#gpuMemClock"),
    gpuPower: $("#gpuPower"),
    gpuFan: $("#gpuFan"),
    gpuStatus: $("#gpuStatus"),

    detailDialog: $("#detailDialog"),
    detailBody: $("#detailBody"),
    detailEyebrow: $("#detailEyebrow"),
    detailTitle: $("#detailTitle"),

    deck: $("#deck"),
    boardTabs: $("#boardTabs"),
    editBtn: $("#editBtn"),
    audioBtn: $("#audioBtn"),
    deckNote: $("#deckNote"),
    toasts: $("#toasts"),

    nowBar: $("#nowBar"),
    nowBarOpen: $("#nowBarOpen"),
    nowBarArt: $("#nowBarArt"),
    nowBarTitle: $("#nowBarTitle"),
    nowBarArtist: $("#nowBarArtist"),
    mediaPage: $("#mediaPage"),
    mediaArt: $("#mediaArt"),
    mediaTitle: $("#mediaTitle"),
    mediaArtist: $("#mediaArtist"),
    mediaAlbum: $("#mediaAlbum"),
    mediaSource: $("#mediaSource"),
    mediaPos: $("#mediaPos"),
    mediaDur: $("#mediaDur"),
    mediaBar: $("#mediaBar"),
    mediaSourceInline: $("#mediaSourceInline"),
    mediaOutput: $("#mediaOutput"),
    mediaOutputName: $("#mediaOutputName"),

    sysHost: $("#sysHost"),
    sysOs: $("#sysOs"),
    sysUptime: $("#sysUptime"),
    sysLoad: $("#sysLoad"),
    sysPing: $("#sysPing"),
    sysRtt: $("#sysRtt"),
    deckVersion: $("#deckVersion"),

    editorSheet: $("#editorSheet"),
    editorBody: $("#editorBody"),
    editorTabs: $("#editorTabs"),
    editorClose: $("#editorClose"),
    editorCancel: $("#editorCancel"),
    editorSave: $("#editorSave"),
    editorReset: $("#editorReset"),
    dirtyBadge: $("#dirtyBadge"),

    audioSheet: $("#audioSheet"),
    audioBody: $("#audioBody"),
    audioRefresh: $("#audioRefresh"),
    audioClose: $("#audioClose"),
    audioPage: $("#audioPage"),
    audioEyebrow: $("#audioEyebrow"),
    audioPageTitle: $("#audioPageTitle"),
    audioPageBody: $("#audioPageBody"),
    audioPageRefresh: $("#audioPageRefresh"),
    sonarModeBtn: $("#sonarModeBtn"),
    sonarPickerDialog: $("#sonarPickerDialog"),
    sonarPickerEyebrow: $("#sonarPickerEyebrow"),
    sonarPickerTitle: $("#sonarPickerTitle"),
    sonarPickerSearch: $("#sonarPickerSearch"),
    sonarPickerList: $("#sonarPickerList"),

    lock: $("#lock"),
    lockForm: $("#lockForm"),
    tokenInput: $("#tokenInput"),
    lockError: $("#lockError"),
  };

  const state = {
    token: "",
    authRequired: false,
    locked: false,
    booted: false,
    ws: null,
    wsOpen: false,
    reconnectAttempt: 0,
    reconnectTimer: null,
    pollTimer: null,
    pingTimer: null,
    pending: new Map(),
    metrics: null,
    host: "",
    version: "",
    scriptsEnabled: false,

    config: null,
    deckState: { toggles: {}, active_board: "", updated_at: 0 },
    activeBoard: "",
    boardStack: [],
    deckSignature: "",
    tabsSignature: "",
    sounds: [],
    soundsEnabled: true,
    previewAudio: null,
    sheet: null,
    detailMode: null,
    netBuffer: [],

    editor: {
      draft: null,
      tab: "boards",
      boardId: "",
      buttonId: "",
      jsonText: null,
      jsonError: "",
      saving: false,
    },
  };

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------

  async function boot() {
    state.token = readToken();
    state.booted = true;

    bindBoards();
    bindEditor();
    bindAudio();
    bindSheets();
    bindLock();
    bindDetail();
    bindNetworkEvents();
    bindMedia();
    document.addEventListener("liquid:page", () => {
      if (state.metrics) applyMetrics(state.metrics, { push: false });
      paintMediaProgress();
      if (mediaPageVisible()) refreshMediaOutput();
      if (audioPageVisible()) loadAudio(true);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        if (mediaPageVisible()) refreshMediaOutput();
        if (audioPageVisible()) loadAudio(false);
      }
    });
    updateClock();
    setInterval(updateClock, 1000);
    setInterval(paintMediaProgress, 1000);
    setInterval(() => {
      if (mediaPageVisible() && document.visibilityState !== "hidden") refreshMediaOutput();
      if (audioPageVisible() && document.visibilityState !== "hidden" && !audioState.dragging) {
        loadAudio(false);
      }
    }, 4_000);
    if (mediaPageVisible()) refreshMediaOutput();
    if (audioPageVisible()) loadAudio(true);
    setConnection("connecting");

    const health = await fetch("/api/health", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null);

    if (health) {
      if (window.LiquidDashboard) window.LiquidDashboard.setPingTarget(health.ping_target);
      state.pingTargetLabel = health.ping_target || "İnternet";
      state.authRequired = Boolean(health.auth_required);
      state.scriptsEnabled = Boolean(health.scripts);
      if (health.version) {
        state.version = health.version;
        setText(els.deckVersion, `v${health.version}`);
      }
      if (health.host) {
        state.host = health.host;
        setText(els.brandHost, health.host);
        setText(els.sysHost, health.host);
      }
    }

    if (state.authRequired) {
      if (!state.token) {
        showLock();
        setConnection("locked");
        return;
      }
      const valid = await verifyToken();
      if (valid === false) {
        showLock("Token rejected. Check the server console.");
        setConnection("locked");
        return;
      }
    }

    await loadDeck();
    connect();
  }

  function readToken() {
    let token = "";
    try {
      token = localStorage.getItem(TOKEN_KEY) || "";
    } catch {
      token = "";
    }

    const url = new URL(window.location.href);
    const urlToken = url.searchParams.get("token");
    if (urlToken) {
      token = urlToken;
      storeToken(urlToken);
      url.searchParams.delete("token");
      history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }

    return token.trim();
  }

  function storeToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* private mode: keep it in memory only */
    }
  }

  async function verifyToken() {
    try {
      const response = await fetch("/api/auth", {
        headers: authHeaders(),
        cache: "no-store",
      });
      if (response.status === 401) return false;
      if (response.ok) return true;
      return null;
    } catch {
      return null;
    }
  }

  function authHeaders() {
    return state.token ? { "x-liquid-token": state.token } : {};
  }

  // -------------------------------------------------------------------------
  // Clock
  // -------------------------------------------------------------------------

  function updateClock() {
    if (document.hidden) return;
    if (window.LiquidDashboard) window.LiquidDashboard.tick();
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const seconds = String(now.getSeconds()).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const month = String(now.getMonth() + 1).padStart(2, "0");

    setText(els.clockTime, `${hours}:${minutes}`);
    setText(els.clockSeconds, seconds);
    setText(els.clockDate, `${day}/${month}/${now.getFullYear()}`);
  }

  // -------------------------------------------------------------------------
  // WebSocket
  // -------------------------------------------------------------------------

  function connect() {
    if (state.locked || !state.booted) return;
    if (
      state.ws &&
      (state.ws.readyState === WebSocket.OPEN ||
        state.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    clearTimeout(state.reconnectTimer);
    // While the polling fallback owns the metrics feed, keep the pill on
    // "Polling" instead of flapping through "Linking" on every retry.
    if (!state.pollTimer) setConnection("connecting");

    const scheme = window.location.protocol === "https:" ? "wss" : "ws";
    const token = state.token ? `?token=${encodeURIComponent(state.token)}` : "";
    const url = `${scheme}://${window.location.host}/ws${token}`;

    let ws;
    try {
      ws = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    state.ws = ws;
    let opened = false;

    ws.addEventListener("open", () => {
      if (state.ws !== ws) return;
      opened = true;
      state.wsOpen = true;
      state.reconnectAttempt = 0;
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
      setConnection("live");
      // The live socket is now the only source of metrics: hard-stop the
      // fallback interval so no HTTP poll can race the WebSocket stream.
      stopPolling();
      startPing();
    });

    ws.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      handleMessage(message);
    });

    ws.addEventListener("close", () => {
      if (state.ws !== ws) return;
      state.ws = null;
      state.wsOpen = false;
      stopPing();
      failPending("Connection lost.");
      if (state.locked) return;

      // A failed handshake usually means the token was revoked. Verify once,
      // but only lock on an explicit 401, never on a network error.
      if (!opened && state.authRequired && state.token) {
        verifyToken().then((valid) => {
          if (valid === false) {
            showLock("Token rejected. Check the server console.");
          }
        });
      }

      setConnection(state.pollTimer ? "polling" : "offline");
      scheduleReconnect();
      startPolling();
    });

    ws.addEventListener("error", () => {
      try {
        ws.close();
      } catch {
        /* already closing */
      }
    });
  }

  function scheduleReconnect() {
    if (state.locked) return;
    clearTimeout(state.reconnectTimer);
    const attempt = Math.min(state.reconnectAttempt, 6);
    state.reconnectAttempt += 1;
    const base = Math.min(MAX_RECONNECT_MS, 450 * 2 ** attempt);
    const delay = base + Math.random() * 250;
    state.reconnectTimer = setTimeout(connect, delay);
  }

  function handleMessage(message) {
    if (!message || typeof message !== "object") return;

    switch (message.type) {
      case "hello":
        state.host = message.host || state.host;
        state.version = message.version || state.version;
        state.authRequired = Boolean(message.auth_required);
        state.scriptsEnabled = Boolean(message.scripts);
        if (Array.isArray(message.sounds)) state.sounds = message.sounds;
        if (typeof message.sounds_enabled === "boolean") {
          state.soundsEnabled = message.sounds_enabled;
        }

        if (state.host) {
          setText(els.brandHost, state.host);
          setText(els.sysHost, state.host);
          document.title = `Robin · ${state.host}`;
        }
        if (message.os) setText(els.sysOs, message.os);
        if (state.version) setText(els.deckVersion, `v${state.version}`);

        applyDeckPayload(message.config, message.state);
        if (message.metrics) applyMetrics(message.metrics, { push: false });
        break;

      case "config":
        applyDeckPayload(message.config, message.state);
        settleExternalConfig(message.config);
        break;

      case "deck_state":
        applyDeckState(message.state);
        break;

      case "metrics":
        applyMetrics(message);
        break;

      case "pong": {
        const sent = Number(message.t);
        if (Number.isFinite(sent) && sent > 0) {
          const rtt = Math.max(0, Date.now() - sent);
          setText(els.sysRtt, `${rtt} ms`);
        }
        break;
      }

      case "action_result":
        resolvePending(message);
        break;

      case "error":
        toast(message.message || "Server error.", "error");
        break;

      default:
        break;
    }
  }

  function startPing() {
    stopPing();
    const send = () => {
      if (!state.wsOpen || !state.ws || state.ws.readyState !== WebSocket.OPEN) return;
      try {
        state.ws.send(JSON.stringify({ type: "ping", t: Date.now() }));
      } catch {
        /* socket closed between checks */
      }
    };
    setTimeout(send, 350);
    state.pingTimer = setInterval(send, 5000);
  }

  function stopPing() {
    if (state.pingTimer) {
      clearInterval(state.pingTimer);
      state.pingTimer = null;
    }
  }

  // -------------------------------------------------------------------------
  // Polling fallback
  // -------------------------------------------------------------------------

  function startPolling() {
    if (state.locked || state.pollTimer || state.wsOpen) return;
    state.pollTimer = setInterval(pollMetrics, 2000);
    pollMetrics();
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  async function pollMetrics() {
    if (state.locked || state.wsOpen) return;
    try {
      const response = await fetch("/api/metrics", {
        headers: authHeaders(),
        cache: "no-store",
      });
      // A WebSocket may have reconnected while this request was in flight:
      // drop the stale response instead of repainting the whole dashboard.
      if (state.wsOpen) return;
      if (response.status === 401) {
        showLock("Token rejected. Check the server console.");
        return;
      }
      if (!response.ok) {
        setConnection("offline");
        return;
      }
      const data = await response.json();
      if (state.wsOpen) return;
      if (data && data.type === "metrics") {
        setConnection("polling");
        applyMetrics(data);
      }
    } catch {
      if (!state.wsOpen) setConnection("offline");
    }
  }

  // -------------------------------------------------------------------------
  // Metrics rendering
  // -------------------------------------------------------------------------

  function applyMetrics(metrics, options = {}) {
    if (!metrics || typeof metrics !== "object") return;
    state.metrics = metrics;
    pushNetBuffer(metrics);
    if (window.LiquidDashboard) window.LiquidDashboard.ingest(metrics, options.push !== false);
    if (document.hidden) return;
    renderConnectionMetrics(metrics);
    renderMedia(metrics.media);
    if (state.detailMode) renderDetail();
    if (document.body.dataset.page === "deck") return;
    renderGpu(metrics.gpu);

    const cpu = clamp(Number(metrics.cpu) || 0, 0, 100);
    setText(els.cpuValue, String(Math.round(cpu)));

    const temperature = Number(metrics.temp);
    const hasTemperature = Number.isFinite(temperature) && temperature > 0;
    setText(
      els.cpuTemp,
      hasTemperature ? String(Math.round(temperature)) : "—",
    );
    els.cpuTemp.dataset.empty = String(!hasTemperature);
    els.cpuTemp.dataset.wide = String(hasTemperature && temperature >= 100);
    setText(els.cpuSensorLabel, metrics.temp_source || "CPU sensörü okunamıyor");
    renderFanPercentLine(els.cpuFan, metrics.cpu_fan_pct);

    setText(
      els.cpuCores,
      Number.isFinite(Number(metrics.cpu_cores))
        ? `${metrics.cpu_cores} iş parçacığı`
        : "İşlemci",
    );

    setText(els.sysUptime, formatUptime(Number(metrics.uptime) || 0));
    setText(els.sysLoad, formatLoadTriple(metrics.load));
    if (metrics.host) {
      setText(els.sysHost, metrics.host);
      if (!state.host) {
        state.host = metrics.host;
        setText(els.brandHost, metrics.host);
      }
    }
    if (metrics.os) setText(els.sysOs, metrics.os);
  }

  function renderConnectionMetrics(metrics) {
    const ram = Number(metrics.ram_pct);
    setText(els.ramValue, typeof metrics.ram_pct === "number" && Number.isFinite(ram) ? String(Math.round(clamp(ram, 0, 100))) : "—");
    setText(els.ramSummary, formatMemoryPair(metrics.ram_used, metrics.ram_total));
    const down = formatRate(metrics.net_rx);
    const up = formatRate(metrics.net_tx);
    setText(els.netDownValue, down.value);
    setText(els.netDownUnit, down.unit);
    setText(els.netUpValue, up.value);
    setText(els.netUpUnit, up.unit);
    const ping = metrics.ping;
    const valid = typeof ping === "number" && Number.isFinite(ping) && ping >= 0;
    const display = valid ? (ping < 10 ? ping.toFixed(1) : String(Math.round(ping))) : "—";
    setText(els.stripPing, display);
    setText(els.sysPing, valid ? `${display} ms` : "—");
  }

  // -------------------------------------------------------------------------
  // Now playing (PC media session)
  // -------------------------------------------------------------------------

  const mediaState = {
    snapshot: null,
    artVersion: -1,
    title: "",
    pos: 0,
    dur: 0,
    playing: false,
    receivedAt: 0,
    holdUntil: 0,
    holdPlaying: false,
  };

  function bindMedia() {
    document.addEventListener("click", (event) => {
      const command = event.target.closest("[data-media]");
      if (command) {
        event.preventDefault();
        runMediaCommand(command.dataset.media);
        return;
      }
      if (event.target.closest("#nowBarOpen")) {
        if (window.LiquidDashboard) window.LiquidDashboard.navigate("media");
      }
    });
  }

  async function runMediaCommand(command) {
    if (!command) return;
    vibrate(8);
    const previous = mediaState.playing;
    if (command === "play_pause") {
      const next = !previous;
      mediaState.holdUntil = Date.now() + 1600;
      mediaState.holdPlaying = next;
      mediaState.playing = next;
      mediaState.receivedAt = Date.now();
      setMediaIcon(next);
      paintMediaProgress();
    }
    const result = await sendAction({ action: "media", command });
    if (!result || !result.ok) {
      if (command === "play_pause") {
        mediaState.holdUntil = 0;
        mediaState.playing = previous;
        setMediaIcon(previous);
        paintMediaProgress();
      }
      toast((result && result.message) || "Medya denetimi başarısız", "error");
    }
  }

  function renderMedia(value) {
    const snapshot = value && typeof value === "object" ? value : null;
    mediaState.snapshot = snapshot;
    const title = snapshot && snapshot.title ? String(snapshot.title) : "";
    const has = Boolean(title);
    const artist = has && snapshot.artist ? String(snapshot.artist) : "";
    const album = has && snapshot.album ? String(snapshot.album) : "";
    const app = has && snapshot.app ? String(snapshot.app) : "";
    const dur = has && Number.isFinite(Number(snapshot.dur_ms)) ? Math.max(0, Number(snapshot.dur_ms)) : 0;
    const pos = has && Number.isFinite(Number(snapshot.pos_ms)) ? Math.max(0, Number(snapshot.pos_ms)) : 0;
    let playing = has && Boolean(snapshot.playing);

    mediaState.title = title;
    mediaState.pos = pos;
    mediaState.dur = dur;
    mediaState.receivedAt = Date.now();
    if (Date.now() < mediaState.holdUntil) {
      playing = mediaState.holdPlaying;
    } else {
      mediaState.holdUntil = 0;
      mediaState.playing = playing;
    }

    document.body.classList.toggle("has-media", has);
    document.body.classList.toggle("media-playing", playing);

    const fallbackTitle = "Şimdi çalan yok";
    setText(els.nowBarTitle, has ? title : fallbackTitle);
    setText(els.nowBarArtist, has ? [artist, app].filter(Boolean).join(" · ") || "PC medyası" : "PC medyası bekleniyor");
    setText(els.mediaTitle, has ? title : fallbackTitle);
    setText(els.mediaArtist, has ? artist || "Bilinmeyen sanatçı" : "Bir uygulamada müzik başlatın");
    setText(els.mediaAlbum, album);
    setText(els.mediaSource, app || "PC");
    if (els.mediaSourceInline) {
      setText(els.mediaSourceInline, has ? app || "Medya" : "Kaynak bekleniyor");
    }
    els.mediaAlbum.hidden = !album;

    const artVersion = has && Number(snapshot.art_version) ? Number(snapshot.art_version) : 0;
    if (artVersion !== mediaState.artVersion) {
      mediaState.artVersion = artVersion;
      const url = artVersion ? mediaArtUrl(artVersion) : "";
      applyCoverArt(els.nowBarArt, url);
      applyCoverArt(els.mediaArt, url);
      if (els.mediaPage) {
        els.mediaPage.style.setProperty("--art-url", url ? `url("${url}")` : "none");
      }
    }

    setMediaIcon(playing);
    labelMediaButtons(playing);
    paintMediaProgress();
  }

  function mediaArtUrl(version) {
    const params = new URLSearchParams({ v: String(version) });
    if (state.token) params.set("token", state.token);
    return `/api/media/art?${params.toString()}`;
  }

  function mediaPageVisible() {
    return document.body.dataset.page === "media";
  }

  let mediaOutputBusy = false;
  async function refreshMediaOutput() {
    if (!els.mediaOutput || mediaOutputBusy) return;
    mediaOutputBusy = true;
    try {
      const sonarRes = await apiRequest("/api/sonar").catch(() => null);
      const sonar =
        sonarRes && sonarRes.ok ? await sonarRes.json().catch(() => null) : null;
      if (sonar && sonar.available) {
        audioState.sonar = sonar;
        const activeName =
          (sonar.outputs || []).find((d) => d.id === sonar.active_output_id)?.name ||
          (sonar.channels || []).find((c) => c.id === "media")?.device_name ||
          (sonar.channels || []).find((c) => c.id === "game")?.device_name ||
          (sonar.active_output_mixed ? "Sonar · Karışık" : "");
        setMediaOutput(activeName);
      } else {
        const audioRes = await apiRequest("/api/audio").catch(() => null);
        const snap =
          audioRes && audioRes.ok ? await audioRes.json().catch(() => null) : null;
        const current =
          snap && Array.isArray(snap.devices)
            ? snap.devices.find((d) => d.is_default)
            : null;
        setMediaOutput(current ? current.description : "");
      }
    } catch {
      /* keep the last reading; the next poll retries */
    } finally {
      mediaOutputBusy = false;
    }
  }

  function setMediaOutput(name) {
    if (!els.mediaOutput || !els.mediaOutputName) return;
    const text = String(name || "").trim();
    els.mediaOutput.hidden = !text;
    setText(els.mediaOutputName, text);
  }

  // Covers load asynchronously. A slow image from the previous track must not
  // finish after the new one and overwrite it, so each node tracks which load
  // is still current.
  const coverLoads = new WeakMap();
  function applyCoverArt(node, url) {
    if (!node) return;
    const load = (coverLoads.get(node) || 0) + 1;
    coverLoads.set(node, load);
    if (!url) {
      node.style.backgroundImage = "";
      node.classList.remove("has-art");
      return;
    }
    const image = new Image();
    image.onload = () => {
      if (coverLoads.get(node) !== load) return;
      node.style.backgroundImage = `url("${url}")`;
      node.classList.add("has-art");
    };
    image.onerror = () => {
      if (coverLoads.get(node) !== load) return;
      node.style.backgroundImage = "";
      node.classList.remove("has-art");
    };
    image.src = url;
  }

  function setMediaIcon(playing) {
    const icon = playing ? "#icon-pause" : "#icon-play";
    document.querySelectorAll("[data-media='play_pause'] use").forEach((use) => {
      use.setAttribute("href", icon);
    });
  }

  function labelMediaButtons(playing) {
    const label = playing ? "Duraklat" : "Oynat";
    document.querySelectorAll("[data-media='play_pause']").forEach((button) => {
      button.setAttribute("aria-label", label);
      button.title = label;
    });
  }

  function currentMediaPosition() {
    if (!mediaState.playing) return mediaState.pos;
    const elapsed = Math.max(0, Date.now() - mediaState.receivedAt);
    const position = mediaState.pos + elapsed;
    return mediaState.dur > 0 ? Math.min(mediaState.dur, position) : position;
  }

  function paintMediaProgress() {
    const position = currentMediaPosition();
    const duration = mediaState.dur;
    const percent = duration > 0 ? clamp((position / duration) * 100, 0, 100) : 0;
    if (els.mediaBar) els.mediaBar.style.width = `${percent}%`;
    setText(els.mediaPos, formatClock(position));
    setText(els.mediaDur, formatClock(duration));
  }

  function formatClock(milliseconds) {
    const total = Math.max(0, Math.round((Number(milliseconds) || 0) / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (value) => String(value).padStart(2, "0");
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
  }

  function renderGpu(value) {
    const gpu = value || {};
    const number = (value) => typeof value === "number" && Number.isFinite(value);
    setText(els.gpuName, gpu.name || "GPU verisi yok");
    setText(els.gpuUsage, number(gpu.usage) ? String(Math.round(gpu.usage)) : "—");
    setText(els.gpuTemp, number(gpu.temp) ? String(Math.round(gpu.temp)) : "—");
    els.gpuTemp.dataset.empty = String(!number(gpu.temp));
    els.gpuTemp.dataset.wide = String(number(gpu.temp) && gpu.temp >= 100);
    els.gpuTemp.dataset.heat = !number(gpu.temp) ? "unknown" : gpu.temp >= 83 ? "hot" : gpu.temp >= 70 ? "warm" : "cool";
    setText(els.gpuMemory, formatMemoryPair(gpu.memory_used, gpu.memory_total));
    setText(els.gpuClock, number(gpu.clock_mhz) ? `${gpu.clock_mhz} MHz` : "Veri yok");
    setText(els.gpuMemClock, number(gpu.mem_clock_mhz) ? `${gpu.mem_clock_mhz} MHz` : "Veri yok");
    const power = number(gpu.power_watts) ? `${gpu.power_watts.toFixed(1)} W` : "Veri yok";
    setText(els.gpuPower, power + (number(gpu.power_limit_watts) ? ` / ${Math.round(gpu.power_limit_watts)} W` : ""));
    els.gpuFan.hidden = !(number(gpu.fan_rpm) || number(gpu.fan_pct));
    if (number(gpu.fan_rpm)) {
      els.gpuFan.innerHTML = `<span class="reading-label">Fan</span><span class="usage-text fan-value"><strong>${Math.round(gpu.fan_rpm)}</strong><small class="usage-unit">RPM</small></span>`;
    } else if (number(gpu.fan_pct)) {
      els.gpuFan.innerHTML = `<span class="reading-label">Fan</span><span class="usage-text fan-value"><strong>${Math.round(gpu.fan_pct)}</strong><small class="usage-unit">%</small></span>`;
    }
    setText(els.gpuStatus, gpu.status || "");
    els.gpuStatus.hidden = !gpu.status;
  }

  function renderFanPercentLine(node, value) {
    if (!node) return;
    const valid = typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
    node.hidden = !valid;
    if (valid) node.innerHTML = `<span class="reading-label">Fan</span><span class="usage-text fan-value"><strong>${Math.round(value)}</strong><small class="usage-unit">%</small></span>`;
  }

  function pushNetBuffer(metrics) {
    const rx = Number(metrics.net_rx);
    const tx = Number(metrics.net_tx);
    const ping = metrics.ping;
    if (!Number.isFinite(rx) || !Number.isFinite(tx)) return;
    state.netBuffer.push({
      t: Number(metrics.ts) || Date.now(),
      rx: Math.max(0, rx),
      tx: Math.max(0, tx),
      ping: typeof ping === "number" && Number.isFinite(ping) ? ping : null,
    });
    while (state.netBuffer.length > 300) state.netBuffer.shift();
  }

  function formatMemoryPair(used, total) {
    if (typeof used !== "number" || typeof total !== "number" || !Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return "Veri yok";
    return `${(used / 1073741824).toFixed(1)} / ${(total / 1073741824).toFixed(1)} GB`;
  }

  // -------------------------------------------------------------------------
  // Hardware detail sheets
  // -------------------------------------------------------------------------

  function openDetail(mode) {
    state.detailMode = mode;
    renderDetail();
    const dialog = els.detailDialog;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
      dialog.classList.add("dialog-fallback");
    }
    vibrate(8);
  }

  function closeDetail() {
    state.detailMode = null;
    const dialog = els.detailDialog;
    if (!dialog) return;
    if (typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute("open");
      dialog.classList.remove("dialog-fallback");
    }
  }

  function bindDetail() {
    for (const id of ["cpuCard", "gpuCard", "netStrip"]) {
      const node = document.getElementById(id);
      if (!node) continue;
      const mode = id === "cpuCard" ? "cpu" : id === "gpuCard" ? "gpu" : "net";
      node.addEventListener("click", () => openDetail(mode));
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openDetail(mode);
        }
      });
    }
    const dismiss = els.detailDialog && els.detailDialog.querySelector("[data-dismiss]");
    if (dismiss) dismiss.addEventListener("click", closeDetail);
    els.detailDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeDetail();
    });
  }

  function svgNode(name, attributes) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.keys(attributes).forEach((key) => element.setAttribute(key, attributes[key]));
    return element;
  }

  function renderDetail() {
    if (!state.detailMode) return;
    if (state.detailMode === "cpu") renderCpuDetail();
    else if (state.detailMode === "gpu") renderGpuDetail();
    else renderNetDetail();
  }

  function detailRow(label, value) {
    return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  }

  function renderCpuDetail() {
    const metrics = state.metrics || {};
    const number = (value) => typeof value === "number" && Number.isFinite(value);
    const temperature = number(metrics.temp) ? `${Math.round(metrics.temp)} °C` : "Sensör yok";
    const power = number(metrics.cpu_power) ? `${metrics.cpu_power.toFixed(1)} W` : "Veri yok";
    const fans = Array.isArray(metrics.cpu_fans) ? metrics.cpu_fans : [];
    const fanNames = ["CPU", "Sistem 1", "Sistem 2", "Sistem 3", "Sistem 4", "Sistem 5", "Sistem 6", "Sistem 7"];
    const fanRows = fans
      .map((rpm, index) => ({ rpm, label: fanNames[index] || `Başlık ${index + 1}` }))
      .filter((fan) => fan.rpm === 0 || fan.rpm);
    const threads = Array.isArray(metrics.cpus) ? metrics.cpus : [];
    const bars = threads
      .map(
        (usage, index) => `<div class="thread-row"><span class="thread-label">${index + 1}</span><span class="thread-meter"><i style="transform:scaleX(${clamp(usage, 0, 100) / 100})"></i></span><span class="thread-value">${usage}%</span></div>`,
      )
      .join("");
    els.detailEyebrow.textContent = metrics.temp_source || "CPU";
    els.detailTitle.textContent = "İşlemci";
    els.detailBody.innerHTML = `
      <div class="detail-hero">
        <div><span class="reading-label">Sıcaklık</span><strong class="detail-big">${temperature}</strong></div>
        <div><span class="reading-label">Paket gücü</span><strong class="detail-big detail-accent">${power}</strong></div>
      </div>
      <dl class="detail-grid">
        ${detailRow("Çekirdek / iş parçacığı", number(metrics.cpu_cores) ? `${metrics.cpu_cores} iş parçacığı` : "Veri yok")}
        ${detailRow("Yük ortalaması", formatLoadTriple(metrics.load))}
        ${detailRow("Fan kaynağı", metrics.cpu_chip || "SuperIO bulunamadı")}
        ${detailRow("Çalışma süresi", formatUptime(Number(metrics.uptime) || 0))}
      </dl>
      <h3>Fanlar</h3>
      ${fanRows.length ? `<div class="detail-grid">${fanRows.map((fan) => detailRow(fan.label, `${fan.rpm} RPM`)).join("")}</div>` : "<p class='detail-note'>Bağlı fan başlığı okunamadı.</p>"}
      <h3>İş parçacığı kullanımı</h3>
      <div class="thread-grid">${bars || "<p class='detail-note'>Ölçüm bekleniyor</p>"}</div>
    `;
  }

  function renderGpuDetail() {
    const gpu = (state.metrics && state.metrics.gpu) || {};
    const number = (value) => typeof value === "number" && Number.isFinite(value);
    const pstate = number(gpu.pstate) ? `P${gpu.pstate}` : "Veri yok";
    const fan = number(gpu.fan_rpm)
      ? `${gpu.fan_rpm} RPM${number(gpu.fan_pct) ? ` · %${gpu.fan_pct}` : ""}`
      : number(gpu.fan_pct)
        ? `%${gpu.fan_pct}`
        : "Veri yok";
    els.detailEyebrow.textContent = "GPU";
    els.detailTitle.textContent = gpu.name || "Grafik işlemci";
    els.detailBody.innerHTML = `
      <div class="detail-hero">
        <div><span class="reading-label">Sıcaklık</span><strong class="detail-big">${number(gpu.temp) ? `${Math.round(gpu.temp)} °C` : "Veri yok"}</strong></div>
        <div><span class="reading-label">Kullanım</span><strong class="detail-big detail-accent">${number(gpu.usage) ? `${Math.round(gpu.usage)}%` : "Veri yok"}</strong></div>
      </div>
      <dl class="detail-grid">
        ${detailRow("VRAM", formatMemoryPair(gpu.memory_used, gpu.memory_total))}
        ${detailRow("Çekirdek saati", number(gpu.clock_mhz) ? `${gpu.clock_mhz} MHz` : "Veri yok")}
        ${detailRow("Bellek saati", number(gpu.mem_clock_mhz) ? `${gpu.mem_clock_mhz} MHz` : "Veri yok")}
        ${detailRow("Güç / limit", number(gpu.power_watts) ? `${gpu.power_watts.toFixed(1)} W${number(gpu.power_limit_watts) ? ` / ${Math.round(gpu.power_limit_watts)} W` : ""}` : "Veri yok")}
        ${detailRow("Fan", fan)}
        ${detailRow("Durum", pstate)}
      </dl>
      ${gpu.status ? `<p class="detail-note">${gpu.status}</p>` : ""}
    `;
  }

  function renderNetDetail() {
    const metrics = state.metrics || {};
    const buffer = state.netBuffer;
    const rates = buffer.map((point) => Math.max(point.rx, point.tx));
    const peak = rates.length ? Math.max(...rates) : 0;
    const scale = Math.max(peak * 1.1, 1024);
    const span = Math.max(60_000, (buffer.length ? buffer[buffer.length - 1].t : 0) - (buffer.length ? buffer[0].t : 0));
    const width = 600;
    const height = 160;
    const top = 12;
    const bottom = 18;
    const usable = height - top - bottom;
    const xFor = (point) => {
      const offset = buffer.length > 1 ? (point.t - buffer[0].t) / span : 0;
      return 8 + offset * (width - 16);
    };
    const yFor = (value) => height - bottom - (value / scale) * usable;
    const path = (key) =>
      buffer.map((point, index) => `${index ? "L" : "M"}${xFor(point).toFixed(1)} ${yFor(point[key]).toFixed(1)}`).join("");
    const peakLabel = formatRate(scale);
    const totalLabel = (metrics.net_rx_total) ? `↓ ${formatBytes(metrics.net_rx_total)} · ↑ ${formatBytes(metrics.net_tx_total)}` : "—";
    els.detailEyebrow.textContent = "Ağ";
    els.detailTitle.textContent = "İnternet";
    els.detailBody.innerHTML = `
      <div class="detail-hero">
        <div><span class="reading-label">İndirme</span><strong class="detail-big detail-accent"><span id="detailDown">—</span></strong></div>
        <div><span class="reading-label">Yükleme</span><strong class="detail-big detail-upload"><span id="detailUp">—</span></strong></div>
      </div>
      <svg id="netDetailChart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Son ölçümlerde indirme ve yükleme hızları"></svg>
      <div class="chart-caption"><span>${peakLabel.value} ${peakLabel.unit} ölçek</span><span>son ${Math.round(span / 60000)} dakika</span></div>
      <dl class="detail-grid">
        ${detailRow("TCP ping", formatPingLabel(metrics.ping))}
        ${detailRow("Toplam (açılıştan beri)", totalLabel)}
        ${detailRow("Ölçüm hedefi", state.pingTargetLabel || "İnternet")}
        ${detailRow("Arayüz", metrics.iface || "—")}
      </dl>
    `;
    const svg = document.getElementById("netDetailChart");
    if (svg) {
      svg.appendChild(svgNode("path", { d: `M8 ${height - bottom}H${width - 8}`, stroke: "#303843", fill: "none" }));
      for (let index = 1; index <= 3; index += 1) {
        const y = height - bottom - (usable * index) / 3;
        svg.appendChild(svgNode("path", { d: `M8 ${y.toFixed(1)}H${width - 8}`, stroke: "#1c222b", fill: "none" }));
      }
      if (buffer.length > 1) {
        svg.appendChild(svgNode("path", { d: path("tx"), stroke: "#8b5fd1", "stroke-width": "1.6", fill: "none" }));
        svg.appendChild(svgNode("path", { d: path("rx"), stroke: "#64d2ff", "stroke-width": "2", fill: "none" }));
      } else {
        const label = svgNode("text", { x: "16", y: "80", fill: "#8b93a1", "font-size": "11" });
        label.textContent = "Grafik için birkaç ölçüm birikiyor…";
        svg.appendChild(label);
      }
    }
    const down = formatRate(metrics.net_rx);
    const up = formatRate(metrics.net_tx);
    const downNode = document.getElementById("detailDown");
    const upNode = document.getElementById("detailUp");
    if (downNode) downNode.textContent = `${down.value} ${down.unit}`;
    if (upNode) upNode.textContent = `${up.value} ${up.unit}`;
  }

  function formatPingLabel(ping) {
    const valid = typeof ping === "number" && Number.isFinite(ping) && ping >= 0;
    return valid ? `${ping < 10 ? ping.toFixed(1) : Math.round(ping)} ms` : "Ölçülemedi";
  }

  // -------------------------------------------------------------------------
  // Connection UI
  // -------------------------------------------------------------------------

  function setConnection(mode) {
    const showBanner = mode === "offline" || mode === "polling";
    document.body.classList.toggle("is-offline", showBanner);
    if (els.reconnectBanner) {
      els.reconnectBanner.classList.toggle("is-visible", showBanner);
    }
    if (showBanner) {
      setText(
        els.reconnectText,
        mode === "polling"
          ? "Canlı bağlantı koptu — yedek ölçümden devam…"
          : "Bağlantı koptu — yeniden bağlanılıyor…",
      );
    }
  }

  // -------------------------------------------------------------------------
  // Deck configuration
  // -------------------------------------------------------------------------

  async function apiRequest(path, options = {}) {
    const headers = Object.assign({}, options.headers || {}, authHeaders());
    if (
      options.body != null &&
      typeof options.body === "string" &&
      !headers["content-type"]
    ) {
      headers["content-type"] = "application/json";
    }
    const response = await fetch(path, {
      ...options,
      headers,
      cache: "no-store",
    });
    if (response.status === 401) {
      showLock("Token rejected. Check the server console.");
    }
    return response;
  }

  async function loadDeck() {
    try {
      const response = await apiRequest("/api/config");
      if (!response.ok) return;
      const data = await response.json();
      if (!data || !data.ok) return;
      if (Array.isArray(data.sounds)) state.sounds = data.sounds;
      if (typeof data.sounds_enabled === "boolean") {
        state.soundsEnabled = data.sounds_enabled;
      }
      applyDeckPayload(data.config, data.state);
    } catch {
      /* the WebSocket hello will carry the deck once it connects */
    }
  }

  function normalizeDeckState(input) {
    const source = input && typeof input === "object" ? input : {};
    const toggles =
      source.toggles && typeof source.toggles === "object" ? source.toggles : {};
    return {
      toggles: { ...toggles },
      active_board: typeof source.active_board === "string" ? source.active_board : "",
      updated_at: Number(source.updated_at) || 0,
    };
  }

  function applyDeckPayload(config, deckState) {
    if (!config || !Array.isArray(config.boards) || !config.boards.length) return;
    state.config = config;
    state.deckState = normalizeDeckState(deckState);

    const ids = new Set(config.boards.map((board) => board.id));
    if (!ids.has(state.activeBoard)) {
      const preferred = state.deckState.active_board;
      const fallback =
        config.settings && ids.has(config.settings.default_board)
          ? config.settings.default_board
          : config.boards[0].id;
      state.activeBoard = ids.has(preferred) ? preferred : fallback;
      state.boardStack = [];
    }

    renderBoardTabs();
    renderDeck();
  }

  function applyDeckState(deckState) {
    const next = normalizeDeckState(deckState);
    state.deckState = next;

    const board = findBoard(next.active_board);
    if (board && next.active_board !== state.activeBoard) {
      state.activeBoard = next.active_board;
      state.boardStack = [];
      renderBoardTabs();
      renderDeck();
      return;
    }

    refreshToggleStates();
  }

  function settleExternalConfig() {
    if (!state.editor.draft || state.sheet !== "editor") return;
    if (!isEditorDirty()) renderEditor();
  }

  function findBoard(id) {
    if (!state.config || !Array.isArray(state.config.boards)) return null;
    return state.config.boards.find((board) => board.id === id) || null;
  }

  function currentBoard() {
    if (!state.config || !Array.isArray(state.config.boards)) return null;
    return findBoard(state.activeBoard) || state.config.boards[0] || null;
  }

  function isActive(boardId, buttonId) {
    const key = `${boardId}/${buttonId}`;
    return Boolean(state.deckState.toggles && state.deckState.toggles[key]);
  }

  function setLocalToggle(boardId, buttonId, active) {
    if (!state.deckState.toggles) state.deckState.toggles = {};
    state.deckState.toggles[`${boardId}/${buttonId}`] = Boolean(active);
  }

  // -------------------------------------------------------------------------
  // Deck rendering
  // -------------------------------------------------------------------------

  function renderBoardTabs() {
    if (!els.boardTabs) return;
    const boards = state.config && Array.isArray(state.config.boards)
      ? state.config.boards
      : [];
    const signature = `${state.activeBoard}|${state.boardStack.join(",")}|${boards
      .map((board) => `${board.id}:${board.name}:${board.accent || ""}`)
      .join("|")}`;
    if (signature === state.tabsSignature && els.boardTabs.childElementCount) {
      return;
    }
    state.tabsSignature = signature;

    const parts = [];
    if (state.boardStack.length) {
      parts.push(
        `<button class="board-back" type="button" data-board-back aria-label="Back to previous board">
          ${iconMarkup("arrow-left")}<span>Back</span>
        </button>`,
      );
    }

    for (const board of boards) {
      const active = board.id === state.activeBoard;
      const tone = boardTabVars(board.accent);
      parts.push(
        `<button class="board-tab${active ? " is-active" : ""}" type="button"
          role="tab" aria-selected="${active}" data-board="${esc(board.id)}"
          style="${tone}">
          <span class="tab-dot" aria-hidden="true"></span>
          <span>${esc(board.name)}</span>
        </button>`,
      );
    }

    els.boardTabs.innerHTML = parts.join("");
    if (els.deckNote) {
      setText(els.deckNote, state.boardStack.length ? "İç panel · Geri ile dön" : "Dokun: çalıştır · Uzun bas: düzenle");
    }
  }

  function keyMarkup(board, button, options = {}) {
    const active = options.preview ? false : isActive(board.id, button.id);
    const icon =
      active && button.active_icon ? button.active_icon : button.icon || "bolt";
    const label =
      active && button.active_label ? button.active_label : button.label;
    const showSubtitle =
      options.preview || !state.config || !state.config.settings
        ? true
        : state.config.settings.show_subtitles !== false;
    const columns = Math.max(MIN_COLUMNS, Number(board.columns) || 4);
    const span = clamp(Number(button.span) || 1, 1, Math.min(4, columns));
    const tone = toneVars(button.color);
    const spanStyle = options.preview ? "" : `grid-column:span ${span};`;

    const attrs = options.preview
      ? 'type="button" tabindex="-1"'
      : `type="button" data-board="${esc(board.id)}" data-button="${esc(
          button.id,
        )}" data-action="${esc(button.action)}" aria-pressed="${active}"`;
    const subtitle =
      showSubtitle && button.subtitle
        ? `<small>${esc(button.subtitle)}</small>`
        : "";

    return `<button class="key${active ? " is-active" : ""}" ${attrs}
      data-active="${active ? 1 : 0}"
      style="${spanStyle}${tone}">
      <span class="key-icon" aria-hidden="true" data-icon="${esc(icon)}">${iconMarkup(icon)}</span>
      <span class="key-copy"><strong>${esc(label)}</strong>${subtitle}</span>
      <span class="key-led" aria-hidden="true"></span>
    </button>`;
  }

  function deckSignature(board) {
    if (!board) return "pending";
    const showSubtitles =
      !state.config || !state.config.settings
        ? true
        : state.config.settings.show_subtitles !== false;
    const parts = [board.id, Number(board.columns) || 4, showSubtitles ? 1 : 0];
    for (const button of board.buttons || []) {
      parts.push(
        button.id,
        button.label,
        button.subtitle || "",
        button.icon || "",
        button.active_icon || "",
        button.active_label || "",
        button.color || "",
        Number(button.span) || 1,
        button.action || "",
      );
    }
    return parts.join("\u0001");
  }

  function renderDeck() {
    if (!els.deck) return;
    const board = currentBoard();
    const signature = deckSignature(board);

    // Rebuild only when the board structure actually changed; otherwise just
    // reconcile the toggle state of the keys that are already in the DOM.
    if (signature === state.deckSignature && els.deck.childElementCount) {
      refreshToggleStates();
      return;
    }
    state.deckSignature = signature;

    if (!board) {
      els.deck.style.gridTemplateColumns = "repeat(4, minmax(0, 1fr))";
      els.deck.innerHTML = `<div class="deck-empty">
        <strong>Waiting for the deck…</strong>
        <span>Connecting to the Robin server.</span>
      </div>`;
      return;
    }

    const columns = clamp(
      Number(board.columns) || 4,
      MIN_COLUMNS,
      MAX_COLUMNS,
    );
    els.deck.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;

    if (!board.buttons.length) {
      els.deck.innerHTML = `<div class="deck-empty">
        <strong>${esc(board.name)} is empty</strong>
        <span>Add your first action button in the editor.</span>
        <button class="btn btn-ghost" type="button" data-empty-edit>Customize deck</button>
      </div>`;
      return;
    }

    els.deck.innerHTML = board.buttons
      .map((button) => keyMarkup(board, button))
      .join("");
    bindDeckKeys();
  }

  function refreshToggleStates() {
    if (!state.config || !els.deck) return;
    for (const node of $$(".key", els.deck)) {
      const board = findBoard(node.dataset.board);
      const button = board
        ? board.buttons.find((entry) => entry.id === node.dataset.button)
        : null;
      if (board && button) {
        updateKeyState(node, board, button, isActive(board.id, button.id));
      }
    }
  }

  function updateKeyState(node, board, button, active) {
    const flag = active ? "1" : "0";
    if (node.dataset.active === flag) return;
    node.dataset.active = flag;

    node.classList.toggle("is-active", Boolean(active));
    node.setAttribute("aria-pressed", String(Boolean(active)));

    const icon =
      active && button.active_icon ? button.active_icon : button.icon || "bolt";
    const label =
      active && button.active_label ? button.active_label : button.label;
    const iconHost = $(".key-icon", node);
    const labelNode = $(".key-copy strong", node);
    if (iconHost && iconHost.dataset.icon !== icon) {
      iconHost.dataset.icon = icon;
      iconHost.innerHTML = iconMarkup(icon);
    }
    if (labelNode) setText(labelNode, label);
  }

  function bindDeckKeys() {
    for (const key of $$(".key", els.deck)) {
      let timer = null;
      let longPressed = false;
      let pointerStart = null;

      key.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        longPressed = false;
        pointerStart = { x: event.clientX, y: event.clientY };
        key.classList.add("pressed");
        vibrate(8);
        clearTimeout(timer);
        timer = setTimeout(() => {
          longPressed = true;
          key.classList.remove("pressed");
          vibrate(20);
          openEditor({
            boardId: key.dataset.board,
            buttonId: key.dataset.button,
            tab: "buttons",
          });
        }, LONG_PRESS_MS);
      });

      key.addEventListener("pointermove", (event) => {
        if (pointerStart && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 12) {
          clearTimeout(timer);
          longPressed = true; // A swipe must never execute an action or open the editor.
          key.classList.remove("pressed");
        }
      });

      for (const eventName of ["pointerup", "pointercancel", "pointerleave"]) {
        key.addEventListener(eventName, () => {
          clearTimeout(timer);
          pointerStart = null;
          key.classList.remove("pressed");
        });
      }

      key.addEventListener("click", () => {
        if (longPressed) {
          longPressed = false;
          return;
        }
        triggerButton(key);
      });

      key.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openEditor({
          boardId: key.dataset.board,
          buttonId: key.dataset.button,
          tab: "buttons",
        });
      });
    }
  }

  // -------------------------------------------------------------------------
  // Board navigation
  // -------------------------------------------------------------------------

  function navigateBoard(id, options = {}) {
    const board = findBoard(id);
    if (!board) return;
    const { push = false, persist = true, keepStack = false } = options;

    if (!keepStack) {
      state.boardStack = push && state.activeBoard ? [state.activeBoard] : [];
    }

    state.activeBoard = board.id;
    state.deckState.active_board = board.id;
    renderBoardTabs();
    renderDeck();
    vibrate(6);

    if (persist) postState({ active_board: board.id });
  }

  function goBackBoard() {
    const previous = state.boardStack.pop();
    if (!previous) return;
    navigateBoard(previous, { persist: true, keepStack: true });
  }

  function bindBoards() {
    if (els.boardTabs) {
      els.boardTabs.addEventListener("click", (event) => {
        const back = event.target.closest("[data-board-back]");
        if (back) {
          goBackBoard();
          return;
        }
        const tab = event.target.closest("[data-board]");
        if (tab) navigateBoard(tab.dataset.board);
      });
    }

    if (els.deck) {
      els.deck.addEventListener("click", (event) => {
        if (event.target.closest("[data-empty-edit]")) {
          openEditor({
            boardId: state.activeBoard,
            tab: "buttons",
          });
        }
      });
    }
  }

  async function postState(payload) {
    try {
      const response = await apiRequest("/api/state", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!response.ok) return;
      const data = await response.json().catch(() => null);
      if (data && data.ok && data.state) {
        state.deckState = normalizeDeckState(data.state);
      }
    } catch {
      /* offline: the UI keeps its optimistic state */
    }
  }

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  function payloadFor(button, active) {
    const amount = clamp(Number(button.amount) || 5, 1, 100);
    switch (button.action) {
      case "discord_mute":
        return { action: "discord_mute" };
      case "discord_deafen":
        return { action: "discord_deafen" };
      case "media":
        return { action: "media", command: button.value || "play_pause" };
      case "volume":
        return {
          action: "volume",
          direction: button.value === "down" ? "down" : "up",
          step: amount,
        };
      case "mute":
        return { action: "mute" };
      case "key":
        return { action: "key", combo: button.value || "" };
      case "script":
        return { action: "script", name: button.value || "" };
      case "launch":
        return { action: "launch", target: button.value || "terminal" };
      case "terminal":
        return { action: "terminal" };
      case "game_mode":
        return { action: "game_mode", enabled: !active };
      case "url":
        return { action: "url", url: button.value || "" };
      case "sound":
        return { action: "sound", name: button.value || "" };
      case "obs":
        return {
          action: "obs",
          op: button.value || "test",
          target: button.arg || "",
        };
      case "audio":
        return {
          action: "audio",
          op: button.value || "output",
          id: button.arg || "",
          value: amount,
        };
      case "sonar": {
        const op = button.value || "output";
        const payload = {
          action: "sonar",
          op,
          target: button.arg || "",
        };
        if (op === "volume" || op === "volume_up" || op === "volume_down") {
          payload.value = amount;
        }
        return payload;
      }
      default:
        return null;
    }
  }

  async function triggerButton(node) {
    if (node.classList.contains("busy")) return;

    const board = findBoard(node.dataset.board);
    const button = board
      ? board.buttons.find((entry) => entry.id === node.dataset.button)
      : null;
    if (!board || !button) return;

    if (button.action === "board") {
      if (!button.value) {
        toast("This button has no target board.", "error");
        return;
      }
      navigateBoard(button.value, { push: true });
      return;
    }

    if (button.action === "panel") {
      openPanel(button.value || "editor");
      return;
    }

    if (button.action === "none") {
      toast("This button is not configured yet.", "info");
      return;
    }

    const wasActive = isActive(board.id, button.id);
    const payload = payloadFor(button, wasActive);
    if (!payload) {
      toast("Unsupported action.", "error");
      return;
    }

    node.classList.add("busy");
    try {
      const result = await sendAction(payload);
      handleActionResult(result, board, button, wasActive, node);
    } finally {
      node.classList.remove("busy");
    }
  }

  function openPanel(name) {
    if (name === "audio") {
      openAudio();
    } else if (name === "settings") {
      openEditor({ tab: "integrations" });
    } else {
      openEditor({ tab: "buttons" });
    }
  }

  async function sendAction(payload) {
    if (state.wsOpen && state.ws && state.ws.readyState === WebSocket.OPEN) {
      const id = makeId();
      const promise = new Promise((resolve) => {
        const timer = setTimeout(() => {
          state.pending.delete(id);
          resolve({ ok: false, message: "No response from the deck." });
        }, ACTION_TIMEOUT_MS);
        state.pending.set(id, { resolve, timer });
      });

      try {
        state.ws.send(JSON.stringify({ type: "action", ...payload, request_id: id }));
      } catch {
        state.pending.delete(id);
        return postAction(payload);
      }
      return promise;
    }

    return postAction(payload);
  }

  async function postAction(payload) {
    try {
      const response = await apiRequest("/api/action", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        return { ok: false, message: "Unauthorized." };
      }

      const data = await response.json().catch(() => null);
      if (!data) {
        return { ok: false, message: `Action failed (HTTP ${response.status}).` };
      }
      return data;
    } catch {
      return { ok: false, message: "Deck unreachable." };
    }
  }

  function resolvePending(message) {
    const id = message.request_id;
    if (!id) return;
    const entry = state.pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    state.pending.delete(id);
    entry.resolve(message);
  }

  function failPending(reason) {
    for (const [, entry] of state.pending) {
      clearTimeout(entry.timer);
      entry.resolve({ ok: false, message: reason });
    }
    state.pending.clear();
  }

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function actionToggles(button) {
    if (button.toggle) return true;
    if (button.action === "game_mode") return true;
    if (button.action === "discord_mute" || button.action === "discord_deafen") {
      return true;
    }
    if (button.action === "media" && button.value === "play_pause") return true;
    if (
      button.action === "obs" &&
      (button.value === "record_toggle" ||
        button.value === "stream_toggle" ||
        button.value === "mute_toggle")
    ) {
      return true;
    }
    if (button.action === "sonar" && button.value === "mute") return true;
    return button.action === "audio" && button.value === "mute";
  }

  function handleActionResult(result, board, button, wasActive, node) {
    if (!result || typeof result !== "object") {
      toast("No response from the deck.", "error");
      return;
    }

    if (!result.ok) {
      toast(result.message || "Action failed.", "error");
      vibrate([18, 40, 18]);
      if (/unauthorized/i.test(result.message || "")) {
        showLock("Token rejected. Check the server console.");
      }
      return;
    }

    vibrate(8);

    if (actionToggles(button)) {
      const next = !wasActive;
      setLocalToggle(board.id, button.id, next);
      updateKeyState(node, board, button, next);
      postState({ board: board.id, button: button.id, active: next });
    }

    toast(
      result.message && result.message !== "ok" ? result.message : "Done",
      "success",
    );
  }

  // -------------------------------------------------------------------------
  // Small rendering helpers
  // -------------------------------------------------------------------------

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => {
      switch (character) {
        case "&":
          return "&amp;";
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case '"':
          return "&quot;";
        default:
          return "&#39;";
      }
    });
  }

  function resolveColor(color) {
    const value = String(color || "").trim().toLowerCase();
    if (COLORS[value]) return COLORS[value];
    if (/^#[0-9a-f]{6}$/.test(value)) return value;
    return COLORS.cyan;
  }

  function hexToRgb(hex) {
    const value = resolveColor(hex).slice(1);
    return {
      r: parseInt(value.slice(0, 2), 16),
      g: parseInt(value.slice(2, 4), 16),
      b: parseInt(value.slice(4, 6), 16),
    };
  }

  function rgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function toneVars(color) {
    const hex = resolveColor(color);
    return `--tone:${hex};--tone-soft:${rgba(hex, 0.18)};--tone-line:${rgba(
      hex,
      0.38,
    )};`;
  }

  function boardTabVars(color) {
    const hex = resolveColor(color);
    return `--tab-accent:${hex};--tab-soft:${rgba(hex, 0.16)};--tab-line:${rgba(
      hex,
      0.36,
    )};`;
  }

  function iconMarkup(name) {
    const value = String(name == null ? "" : name).trim();
    if (!value) return "";
    if (document.getElementById(`icon-${value}`)) {
      return `<svg aria-hidden="true" focusable="false"><use href="#icon-${esc(
        value,
      )}"></use></svg>`;
    }
    return `<span class="key-glyph" aria-hidden="true">${esc(value)}</span>`;
  }

  // -------------------------------------------------------------------------
  // Editor shell
  // -------------------------------------------------------------------------

  function cloneConfig() {
    return JSON.parse(JSON.stringify(state.config));
  }

  function normalizeDraftShape(draft) {
    if (!draft.settings) draft.settings = {};
    if (!draft.settings.obs) {
      draft.settings.obs = { url: "ws://127.0.0.1:4455", password: "" };
    }
    if (!draft.settings.default_board && draft.boards[0]) {
      draft.settings.default_board = draft.boards[0].id;
    }
    for (const board of draft.boards) {
      if (!Array.isArray(board.buttons)) board.buttons = [];
    }
    return draft;
  }

  function editorBoard() {
    const draft = state.editor.draft;
    if (!draft || !Array.isArray(draft.boards)) return null;
    return (
      draft.boards.find((board) => board.id === state.editor.boardId) ||
      draft.boards[0] ||
      null
    );
  }

  function editorButton() {
    const board = editorBoard();
    if (!board || !Array.isArray(board.buttons)) return null;
    return (
      board.buttons.find((button) => button.id === state.editor.buttonId) ||
      board.buttons[0] ||
      null
    );
  }

  function isEditorDirty() {
    const editor = state.editor;
    if (editor.jsonError) return true;
    if (!editor.draft || !state.config) return false;
    return JSON.stringify(editor.draft) !== JSON.stringify(state.config);
  }

  function openEditor(options = {}) {
    if (!state.config) {
      toast("Deck configuration is still loading.", "info");
      return;
    }

    const editor = state.editor;
    let draft;
    try {
      draft = cloneConfig();
    } catch {
      toast("Could not open the editor.", "error");
      return;
    }
    normalizeDraftShape(draft);

    editor.draft = draft;
    editor.boardId =
      options.boardId && draft.boards.some((board) => board.id === options.boardId)
        ? options.boardId
        : state.activeBoard || draft.boards[0].id;

    const board = editorBoard();
    editor.buttonId =
      options.buttonId && board.buttons.some((button) => button.id === options.buttonId)
        ? options.buttonId
        : board.buttons[0]
          ? board.buttons[0].id
          : "";

    editor.jsonText = null;
    editor.jsonError = "";
    editor.saving = false;
    editor.tab = ["boards", "buttons", "integrations", "json"].includes(options.tab)
      ? options.tab
      : options.buttonId
        ? "buttons"
        : "boards";

    openSheet("editor");
    renderEditor();
  }

  function closeEditor(force = false) {
    if (!state.editor.draft) {
      closeSheet("editor");
      return;
    }
    if (!force && isEditorDirty() && !window.confirm("Discard unsaved changes?")) {
      return;
    }
    state.editor.draft = null;
    state.editor.jsonText = null;
    state.editor.jsonError = "";
    closeSheet("editor");
  }

  function switchEditorTab(tab) {
    const editor = state.editor;
    if (tab === editor.tab) return;

    if (editor.tab === "json") {
      if (!applyJsonDraft()) {
        renderEditor();
        toast(editor.jsonError || "Fix the JSON before leaving this tab.", "error");
        return;
      }
      editor.jsonText = null;
    }

    if (tab === "json" && editor.jsonText == null) {
      editor.jsonText = JSON.stringify(editor.draft, null, 2);
      editor.jsonError = "";
    }

    editor.tab = tab;
    renderEditor();
  }

  function renderEditor() {
    if (!els.editorBody) return;
    const editor = state.editor;
    if (!editor.draft) {
      closeSheet("editor");
      return;
    }

    if (els.dirtyBadge) els.dirtyBadge.hidden = !isEditorDirty();
    for (const tab of $$("[data-editor-tab]", els.editorTabs)) {
      tab.classList.toggle("is-active", tab.dataset.editorTab === editor.tab);
      tab.setAttribute("aria-selected", String(tab.dataset.editorTab === editor.tab));
    }

    switch (editor.tab) {
      case "buttons":
        els.editorBody.innerHTML = renderButtonsTab();
        break;
      case "integrations":
        els.editorBody.innerHTML = renderIntegrationsTab();
        break;
      case "json":
        els.editorBody.innerHTML = renderJsonTab();
        break;
      default:
        els.editorBody.innerHTML = renderBoardsTab();
    }
  }

  function renderIconGrid(scope, field, current) {
    const items = ICON_NAMES.map((name) => {
      const active = name === current;
      return `<button class="icon-choice${active ? " is-active" : ""}" type="button"
        data-edit="icon" data-scope="${scope}" data-field="${field}"
        data-icon="${esc(name)}" title="${esc(name)}"
        aria-label="${esc(name)}">${iconMarkup(name)}</button>`;
    }).join("");
    return `<div class="icon-grid">${items}</div>`;
  }

  function renderColorRow(scope, field, current) {
    const value = String(current || "cyan");
    const swatches = COLOR_NAMES.map((name) => {
      const active = name === value;
      return `<button class="swatch${active ? " is-active" : ""}" type="button"
        data-edit="color" data-scope="${scope}" data-field="${field}"
        data-color="${name}" title="${name}" aria-label="${name}"
        style="--swatch:${COLORS[name]};--swatch-soft:${rgba(
          COLORS[name],
          0.45,
        )}"></button>`;
    }).join("");
    return `<div class="color-row">${swatches}
      <input type="color" data-scope="${scope}" data-field="${field}"
        value="${resolveColor(value)}" aria-label="Custom colour">
    </div>`;
  }

  function switchRow(title, hint, scope, field, checked) {
    return `<div class="switch-row">
      <span class="switch-row-copy"><strong>${esc(title)}</strong><small>${esc(
        hint,
      )}</small></span>
      <label class="switch">
        <input type="checkbox" data-scope="${scope}" data-field="${field}" ${
          checked ? "checked" : ""
        }>
        <span class="switch-track" aria-hidden="true"></span>
      </label>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // Editor — boards
  // -------------------------------------------------------------------------

  function renderBoardsTab() {
    const draft = state.editor.draft;
    const board = editorBoard();
    const settings = draft.settings || {};
    const canDelete = draft.boards.length > 1;

    const list = draft.boards
      .map((entry, index) => {
        const active = board && entry.id === board.id;
        return `<div class="editor-item${active ? " is-active" : ""}">
          <button class="editor-item-main" type="button" data-edit="board-select"
            data-id="${esc(entry.id)}">
            <span class="editor-item-icon" style="--item-tone:${resolveColor(
              entry.accent,
            )}">${iconMarkup(entry.icon)}</span>
            <span class="editor-item-copy">
              <strong>${esc(entry.name)}</strong>
              <small>${entry.buttons.length} buttons · ${entry.columns} cols</small>
            </span>
          </button>
          <button class="mini-btn" type="button" data-edit="board-up" data-id="${esc(
            entry.id,
          )}" aria-label="Move board up" ${index === 0 ? "disabled" : ""}>
            ${iconMarkup("arrow-up")}
          </button>
          <button class="mini-btn" type="button" data-edit="board-down" data-id="${esc(
            entry.id,
          )}" aria-label="Move board down" ${
            index === draft.boards.length - 1 ? "disabled" : ""
          }>${iconMarkup("arrow-down")}</button>
          <button class="mini-btn danger" type="button" data-edit="board-delete"
            data-id="${esc(entry.id)}" aria-label="Delete board" ${
              canDelete ? "" : "disabled"
            }>${iconMarkup("trash")}</button>
        </div>`;
      })
      .join("");

    const boardDefaults = draft.boards
      .map(
        (entry) =>
          `<option value="${esc(entry.id)}" ${
            entry.id === settings.default_board ? "selected" : ""
          }>${esc(entry.name)}</option>`,
      )
      .join("");

    const detail = board
      ? `<div class="panel-block">
          <div class="block-head">
            <h3>Board details</h3>
            <small>${esc(board.id)}</small>
          </div>
          <div class="field">
            <label>Name</label>
            <input type="text" maxlength="40" data-scope="board" data-field="name"
              value="${esc(board.name)}" aria-label="Board name">
          </div>
          <div class="field-row">
            <div class="field">
              <label>Columns</label>
              <select data-scope="board" data-field="columns" aria-label="Board columns">
                ${Array.from({ length: MAX_COLUMNS - MIN_COLUMNS + 1 }, (_, index) => {
                  const value = MIN_COLUMNS + index;
                  return `<option value="${value}" ${
                    Number(board.columns) === value ? "selected" : ""
                  }>${value} columns</option>`;
                }).join("")}
              </select>
            </div>
            <div class="field">
              <label>Accent</label>
              <input type="text" maxlength="20" data-scope="board" data-field="accent"
                value="${esc(board.accent)}" aria-label="Board accent">
            </div>
          </div>
          <div class="field">
            <label>Colour</label>
            ${renderColorRow("board", "accent", board.accent)}
          </div>
          <div class="field">
            <label>Icon</label>
            ${renderIconGrid("board", "icon", board.icon)}
          </div>
        </div>`
      : "";

    return `<div class="editor-split">
      <div>
        <div class="panel-block">
          <div class="block-head">
            <h3>Boards</h3>
            <button class="mini-btn" type="button" data-edit="board-add"
              aria-label="Add board" ${draft.boards.length >= MAX_BOARDS ? "disabled" : ""}>
              ${iconMarkup("plus")}
            </button>
          </div>
          <div class="editor-list">${list}</div>
        </div>
      </div>
      <div>
        ${detail}
        <div class="panel-block">
          <div class="block-head"><h3>Deck defaults</h3></div>
          <div class="field">
            <label>Startup board</label>
            <select data-scope="settings" data-field="default_board"
              aria-label="Startup board">${boardDefaults}</select>
          </div>
          ${switchRow(
            "Haptic feedback",
            "Vibration on touch devices",
            "settings",
            "haptics",
            settings.haptics !== false,
          )}
          ${switchRow(
            "Button subtitles",
            "Show the secondary label",
            "settings",
            "show_subtitles",
            settings.show_subtitles !== false,
          )}
        </div>
      </div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // Editor — buttons
  // -------------------------------------------------------------------------

  function selectMarkup(label, scope, field, entries, current) {
    const options = entries
      .map(([value, text]) => {
        return `<option value="${esc(value)}" ${
          String(value) === String(current) ? "selected" : ""
        }>${esc(text)}</option>`;
      })
      .join("");
    return `<div class="field">
      <label>${esc(label)}</label>
      <select data-scope="${scope}" data-field="${field}"
        aria-label="${esc(label)}">${options}</select>
    </div>`;
  }

  function renderActionFields(button) {
    switch (button.action) {
      case "media":
        return selectMarkup(
          "Command",
          "button",
          "value",
          MEDIA_COMMANDS.map((command) => [
            command,
            command === "play_pause"
              ? "Play / pause"
              : command.charAt(0).toUpperCase() + command.slice(1),
          ]),
          button.value || "play_pause",
        );
      case "volume":
        return `${selectMarkup(
          "Direction",
          "button",
          "value",
          [
            ["up", "Volume up"],
            ["down", "Volume down"],
            ["mute", "Toggle mute"],
          ],
          button.value || "up",
        )}
        <div class="field">
          <label>Step (%)</label>
          <input type="number" min="1" max="100" data-scope="button"
            data-field="amount" value="${clamp(Number(button.amount) || 5, 1, 100)}"
            aria-label="Volume step">
        </div>`;
      case "key":
        return `<div class="field">
          <label>Shortcut</label>
          <input type="text" maxlength="48" data-scope="button" data-field="value"
            value="${esc(button.value)}" placeholder="ctrl+shift+m"
            aria-label="Keyboard shortcut">
        </div>
        <p class="hint">Use + between keys, for example ctrl+shift+m or super+space.</p>`;
      case "script":
        return `<div class="field">
          <label>Script name</label>
          <input type="text" maxlength="128" data-scope="button" data-field="value"
            value="${esc(button.value)}" placeholder="my-script.sh"
            aria-label="Script name">
        </div>
        <p class="hint">${
          state.scriptsEnabled
            ? "The file runs from the scripts directory configured on the server."
            : "Scripts are disabled. Start liquid-deck with --scripts <dir>."
        }</p>`;
      case "launch":
        return selectMarkup(
          "Target",
          "button",
          "value",
          LAUNCH_TARGETS.map((target) => [
            target,
            target.charAt(0).toUpperCase() + target.slice(1),
          ]),
          button.value || "terminal",
        );
      case "url":
        return `<div class="field">
          <label>URL</label>
          <input type="url" maxlength="2048" data-scope="button" data-field="value"
            value="${esc(button.value)}" placeholder="https://example.com"
            aria-label="URL">
        </div>
        <p class="hint">Only http:// and https:// URLs are allowed.</p>`;
      case "sound": {
        const sounds = Array.isArray(state.sounds) ? state.sounds : [];
        const entries = [["", "Choose a sound…"]].concat(
          sounds.map((sound) => [sound.name, sound.name]),
        );
        if (button.value && !sounds.some((sound) => sound.name === button.value)) {
          entries.push([button.value, `${button.value} (missing)`]);
        }
        return `${selectMarkup("Sound", "button", "value", entries, button.value)}
          <p class="hint">${
            state.soundsEnabled
              ? "Copy audio files into the soundboard directory to make them appear here."
              : "The soundboard is disabled. Start liquid-deck with --sounds <dir>."
          }</p>`;
      }
      case "obs":
        return `${selectMarkup(
          "OBS operation",
          "button",
          "value",
          OBS_OPS.map((op) => [
            op,
            op.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase()),
          ]),
          button.value || "scene",
        )}
        <div class="field">
          <label>Scene / source</label>
          <input type="text" maxlength="160" data-scope="button" data-field="arg"
            value="${esc(button.arg)}" placeholder="Main"
            aria-label="OBS scene or source">
        </div>
        <p class="hint">Needed for scene switches and source mute operations. Configure the connection in Integrations.</p>`;
      case "audio":
        return `${selectMarkup(
          "Audio operation",
          "button",
          "value",
          AUDIO_OPS.map((op) => [
            op,
            op.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase()),
          ]),
          button.value || "output",
        )}
        <div class="field">
          <label>Device / app id</label>
          <input type="text" maxlength="160" data-scope="button" data-field="arg"
            value="${esc(button.arg)}" placeholder="Leave empty for default"
            aria-label="Audio device or app id">
        </div>
        <div class="field">
          <label>Level (%)</label>
          <input type="number" min="1" max="100" data-scope="button"
            data-field="amount" value="${clamp(Number(button.amount) || 50, 1, 100)}"
            aria-label="Audio level">
        </div>
        <p class="hint">Copy a device or app id from the mixer, then paste it here.</p>`;
      case "sonar": {
        const op = button.value || "output";
        const argPlaceholder =
          op === "output"
            ? "all:Headphones veya media:Speakers"
            : op === "input"
              ? "Arctis veya mikrofon adı"
              : op === "preset"
                ? "game:Valorant veya preset UUID"
                : op === "chat_mix"
                  ? "-50 (Game) · 0 (Dengeli) · 50 (Chat)"
                  : op === "mode"
                    ? "toggle · classic · stream"
                    : "master · game · chat · media · aux · mic";
        const needsLevel =
          op === "volume" || op === "volume_up" || op === "volume_down";
        return `${selectMarkup(
          "Sonar işlemi",
          "button",
          "value",
          SONAR_OPS,
          op,
        )}
        <div class="field">
          <label>Kanal / hedef</label>
          <input type="text" maxlength="160" data-scope="button" data-field="arg"
            value="${esc(button.arg)}" placeholder="${esc(argPlaceholder)}"
            aria-label="Sonar kanalı veya hedefi">
        </div>
        ${
          needsLevel
            ? `<div class="field">
                <label>${op === "volume" ? "Seviye (%)" : "Adım (%)"}</label>
                <input type="number" min="1" max="100" data-scope="button"
                  data-field="amount" value="${clamp(
                    Number(button.amount) || (op === "volume" ? 50 : 5),
                    1,
                    100,
                  )}" aria-label="Sonar ses değeri">
              </div>`
            : ""
        }
        <p class="hint">Çıkış veya preset için cihaz/profil adının bir kısmı yeterlidir (ör. <code>all:Arctis</code>, <code>game:Default</code>).</p>`;
      }
      case "board":
        return selectMarkup(
          "Target board",
          "button",
          "value",
          state.editor.draft.boards.map((board) => [board.id, board.name]),
          button.value,
        );
      case "panel":
        return selectMarkup(
          "Panel",
          "button",
          "value",
          PANELS.map((panel) => [
            panel,
            panel === "audio"
              ? "Audio mixer"
              : panel === "editor"
                ? "Deck editor"
                : "Settings",
          ]),
          button.value || "editor",
        );
      default:
        return '<p class="hint">This action has no extra options.</p>';
    }
  }

  function renderButtonsTab() {
    const board = editorBoard();
    if (!board) return "";

    const button = editorButton();
    const list = board.buttons
      .map((entry) => {
        const active = button && entry.id === button.id;
        return `<div class="editor-item${active ? " is-active" : ""}">
          <button class="editor-item-main" type="button" data-edit="button-select"
            data-id="${esc(entry.id)}">
            <span class="editor-item-icon" style="--item-tone:${resolveColor(
              entry.color,
            )}">${iconMarkup(entry.icon)}</span>
            <span class="editor-item-copy">
              <strong>${esc(entry.label)}</strong>
              <small>${esc(ACTION_LABELS[entry.action] || entry.action)}</small>
            </span>
          </button>
          <button class="mini-btn" type="button" data-edit="button-duplicate"
            data-id="${esc(entry.id)}" aria-label="Duplicate button">
            ${iconMarkup("copy")}
          </button>
          <button class="mini-btn danger" type="button" data-edit="button-delete"
            data-id="${esc(entry.id)}" aria-label="Delete button">
            ${iconMarkup("trash")}
          </button>
        </div>`;
      })
      .join("");

    const detail = button
      ? `<div class="editor-preview">${keyMarkup(board, button, { preview: true })}</div>
        <p class="editor-preview-note">Live preview · edits apply when you save</p>
        <div class="panel-block">
          <div class="block-head">
            <h3>Button</h3>
            <small>${esc(button.id)}</small>
          </div>
          <div class="field">
            <label>Label</label>
            <input type="text" maxlength="48" data-scope="button" data-field="label"
              value="${esc(button.label)}" aria-label="Button label">
          </div>
          <div class="field">
            <label>Subtitle</label>
            <input type="text" maxlength="64" data-scope="button" data-field="subtitle"
              value="${esc(button.subtitle)}" aria-label="Button subtitle">
          </div>
          <div class="field">
            <label>Active label</label>
            <input type="text" maxlength="48" data-scope="button"
              data-field="active_label" value="${esc(button.active_label)}"
              placeholder="Label while active" aria-label="Active label">
          </div>
          <div class="field">
            <label>Colour</label>
            ${renderColorRow("button", "color", button.color)}
          </div>
          <div class="field">
            <label>Icon</label>
            ${renderIconGrid("button", "icon", button.icon)}
          </div>
          <div class="field">
            <label>Active icon</label>
            ${renderIconGrid("button", "active_icon", button.active_icon || button.icon)}
          </div>
          <div class="field">
            <label>Action</label>
            <select data-scope="button" data-field="action" aria-label="Button action">
              ${ACTIONS.map(
                (action) =>
                  `<option value="${action}" ${
                    action === button.action ? "selected" : ""
                  }>${esc(ACTION_LABELS[action] || action)}</option>`,
              ).join("")}
            </select>
          </div>
          ${renderActionFields(button)}
          <div class="field-row">
            <div class="field">
              <label>Width</label>
              <select data-scope="button" data-field="span" aria-label="Button width">
                ${Array.from(
                  { length: Math.min(4, Number(board.columns) || 4) },
                  (_, index) => {
                    const value = index + 1;
                    return `<option value="${value}" ${
                      Number(button.span) === value ? "selected" : ""
                    }>${value} column${value > 1 ? "s" : ""}</option>`;
                  },
                ).join("")}
              </select>
            </div>
            <div class="field">
              <label>State</label>
              <div class="switch-row">
                <span class="switch-row-copy"><strong>Toggle</strong><small>Persist on/off</small></span>
                <label class="switch">
                  <input type="checkbox" data-scope="button" data-field="toggle" ${
                    button.toggle ? "checked" : ""
                  }>
                  <span class="switch-track" aria-hidden="true"></span>
                </label>
              </div>
            </div>
          </div>
        </div>`
      : `<div class="audio-empty"><strong>No buttons yet</strong>Add a button to start building this board.</div>`;

    return `<div class="editor-split">
      <div>
        <div class="panel-block">
          <div class="block-head">
            <h3>${esc(board.name)} buttons</h3>
            <button class="mini-btn" type="button" data-edit="button-add"
              aria-label="Add button" ${
                board.buttons.length >= MAX_BUTTONS ? "disabled" : ""
              }>${iconMarkup("plus")}</button>
          </div>
          <div class="editor-list">${
            list ||
            '<p class="hint">This board is empty. Use + to add a button.</p>'
          }</div>
        </div>
      </div>
      <div>${detail}</div>
    </div>`;
  }

  // -------------------------------------------------------------------------
  // Editor — integrations & JSON
  // -------------------------------------------------------------------------

  function renderIntegrationsTab() {
    const draft = state.editor.draft;
    const obs = draft.settings.obs || { url: "", password: "" };
    const sounds = Array.isArray(state.sounds) ? state.sounds : [];
    const soundRows = sounds.length
      ? sounds
          .map(
            (sound) => `<div class="sound-row">
              <span>${esc(sound.name)}</span>
              <small>${formatBytes(sound.size)}</small>
              <button class="mini-btn" type="button" data-edit="sound-preview"
                data-name="${esc(sound.name)}" aria-label="Preview ${esc(
                  sound.name,
                )}">${iconMarkup("play-circle")}</button>
            </div>`,
          )
          .join("")
      : `<p class="hint">${
          state.soundsEnabled
            ? "No sound files found in the soundboard directory."
            : "Soundboard disabled."
        }</p>`;

    return `<div class="editor-split">
      <div>
        <div class="panel-block">
          <div class="block-head">
            <h3>OBS WebSocket</h3>
            <small>v5 · ws://</small>
          </div>
          <div class="field">
            <label>Server URL</label>
            <input type="text" maxlength="512" data-scope="obs" data-field="url"
              value="${esc(obs.url)}" placeholder="ws://127.0.0.1:4455"
              aria-label="OBS WebSocket URL">
          </div>
          <div class="field">
            <label>Password</label>
            <input type="password" maxlength="256" data-scope="obs"
              data-field="password" value="${esc(obs.password)}"
              autocomplete="off" aria-label="OBS WebSocket password">
          </div>
          <button class="btn btn-ghost" type="button" data-edit="obs-test">
            ${iconMarkup("obs")} Test connection
          </button>
          <div class="integration-status" id="obsStatus"></div>
          <p class="hint">Enable the WebSocket server in OBS under Tools → WebSocket Server Settings. wss:// needs a TLS proxy.</p>
        </div>

        <div class="panel-block">
          <div class="block-head">
            <h3>System integrations</h3>
          </div>
          <div class="settings-row">
            <span class="settings-row-copy"><strong>Audio mixer</strong><small>pactl (Linux) · Core Audio / Sonar (Windows) · SwitchAudioSource (macOS)</small></span>
            <span class="audio-badge">Ready</span>
          </div>
          <div class="settings-row">
            <span class="settings-row-copy"><strong>SteelSeries Sonar</strong><small>Auto-discovered via local SteelSeries GG on Windows</small></span>
            <span class="audio-badge">${audioState.sonar && audioState.sonar.available ? "Active" : "Auto"}</span>
          </div>
          <div class="settings-row">
            <span class="settings-row-copy"><strong>Scripts</strong><small>${
              state.scriptsEnabled
                ? "A scripts directory is configured"
                : "Disabled · start with --scripts <dir>"
            }</small></span>
            <span class="audio-badge">${state.scriptsEnabled ? "Ready" : "Off"}</span>
          </div>
          <div class="settings-row">
            <span class="settings-row-copy"><strong>URL launcher</strong><small>http:// and https:// only</small></span>
            <span class="audio-badge">Ready</span>
          </div>
        </div>
      </div>
      <div>
        <div class="panel-block">
          <div class="block-head">
            <h3>Soundboard</h3>
            <small>${sounds.length} clips</small>
          </div>
          <div class="sound-list">${soundRows}</div>
          <p class="hint">Sound files live on the server. Use the mixer button beside the board tabs to route audio.</p>
        </div>
      </div>
    </div>`;
  }

  function renderJsonTab() {
    const editor = state.editor;
    if (editor.jsonText == null) editor.jsonText = JSON.stringify(editor.draft, null, 2);
    return `<div class="panel-block">
      <div class="block-head">
        <h3>Raw configuration</h3>
        <small>boards.json</small>
      </div>
      <div class="field">
        <label>JSON</label>
        <textarea id="configJson" spellcheck="false" aria-label="Deck JSON">${esc(
          editor.jsonText,
        )}</textarea>
      </div>
      <p class="hint">The server validates every field before saving. Board ids are normalised automatically.</p>
      <div class="integration-status ${editor.jsonError ? "is-error" : "is-ok"}" id="jsonStatus">${
        editor.jsonError ? esc(editor.jsonError) : "Valid JSON · parsed when you leave this tab"
      }</div>
    </div>`;
  }

  function applyJsonDraft() {
    const editor = state.editor;
    if (editor.jsonText == null) return true;
    try {
      const parsed = JSON.parse(editor.jsonText);
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.boards)) {
        throw new Error("JSON must be an object with a boards array.");
      }
      if (!parsed.boards.length) {
        throw new Error("The deck needs at least one board.");
      }
      if (!parsed.settings) parsed.settings = {};
      if (!parsed.settings.obs) parsed.settings.obs = { url: "", password: "" };
      normalizeDraftShape(parsed);
      editor.draft = parsed;
      editor.jsonError = "";
      const board = editorBoard();
      editor.boardId = board ? board.id : parsed.boards[0].id;
      editor.buttonId = board && board.buttons[0] ? board.buttons[0].id : "";
      return true;
    } catch (error) {
      editor.jsonError = error.message || "Invalid JSON.";
      return false;
    }
  }

  function updateDirtyBadge() {
    if (els.dirtyBadge) els.dirtyBadge.hidden = !isEditorDirty();
  }

  function setDraftValue(scope, field, value) {
    const draft = state.editor.draft;
    if (!draft) return;
    const numeric = field === "columns" || field === "span" || field === "amount";

    if (scope === "board") {
      const board = editorBoard();
      if (!board) return;
      board[field] = numeric ? Number(value) || 0 : value;
      if (field === "columns") {
        const columns = clamp(Number(board.columns) || 4, MIN_COLUMNS, MAX_COLUMNS);
        board.columns = columns;
        for (const button of board.buttons) {
          button.span = clamp(Number(button.span) || 1, 1, Math.min(4, columns));
        }
      }
      return;
    }

    if (scope === "button") {
      const button = editorButton();
      if (!button) return;
      button[field] = numeric ? Number(value) || 0 : value;
      if (field === "span") {
        const board = editorBoard();
        button.span = clamp(
          Number(button.span) || 1,
          1,
          Math.min(4, Number(board.columns) || 4),
        );
      }
      if (field === "amount") button.amount = clamp(Number(button.amount) || 1, 1, 100);
      return;
    }

    if (scope === "settings") {
      draft.settings[field] = value;
      return;
    }

    if (scope === "obs") {
      if (!draft.settings.obs) draft.settings.obs = { url: "", password: "" };
      draft.settings.obs[field] = value;
    }
  }

  function refreshEditorPreview() {
    const board = editorBoard();
    const button = editorButton();
    const host = $(".editor-preview", els.editorBody);
    if (host && board && button) {
      host.innerHTML = keyMarkup(board, button, { preview: true });
    }
  }

  function actionDefaultValue(action) {
    switch (action) {
      case "media":
        return "play_pause";
      case "volume":
        return "up";
      case "launch":
        return "terminal";
      case "obs":
        return "scene";
      case "audio":
        return "output";
      case "sonar":
        return "output";
      case "panel":
        return "editor";
      case "sound":
        return state.sounds[0] ? state.sounds[0].name : "";
      case "board": {
        const draft = state.editor.draft;
        const other = draft.boards.find((board) => board.id !== state.editor.boardId);
        return other ? other.id : draft.boards[0].id;
      }
      case "url":
        return "https://";
      default:
        return "";
    }
  }

  function updateEditorField(target) {
    const scope = target.dataset.scope;
    const field = target.dataset.field;
    if (!scope || !field) return;

    state.editor.jsonText = null;
    const value =
      target.type === "checkbox" ? target.checked : target.value;

    if (scope === "button" && field === "action") {
      const button = editorButton();
      const next = String(value);
      if (button && button.action !== next) {
        button.action = next;
        button.value = actionDefaultValue(next);
        button.arg = "";
        if (next === "sound") button.amount = 100;
      }
    }

    setDraftValue(scope, field, value);
    updateDirtyBadge();
    refreshEditorPreview();
  }

  // -------------------------------------------------------------------------
  // Editor events
  // -------------------------------------------------------------------------

  function uniqueDraftId(items, base) {
    const root = slug(base || "item") || "item";
    const used = new Set(items.map((item) => item.id));
    let candidate = root;
    let index = 2;
    while (used.has(candidate)) {
      candidate = `${root}-${index}`;
      index += 1;
    }
    return candidate;
  }

  function bindEditor() {
    if (els.editBtn) els.editBtn.addEventListener("click", () => openEditor());
    if (els.editorClose) els.editorClose.addEventListener("click", () => closeEditor());
    if (els.editorCancel) els.editorCancel.addEventListener("click", () => closeEditor());
    if (els.editorSave) els.editorSave.addEventListener("click", saveEditor);
    if (els.editorReset) els.editorReset.addEventListener("click", resetDeck);

    if (els.editorTabs) {
      els.editorTabs.addEventListener("click", (event) => {
        const tab = event.target.closest("[data-editor-tab]");
        if (tab) switchEditorTab(tab.dataset.editorTab);
      });
    }

    if (els.editorBody) {
      els.editorBody.addEventListener("input", (event) => {
        const target = event.target;
        if (target.id === "configJson") {
          state.editor.jsonText = target.value;
          state.editor.jsonError = "";
          const status = $("#jsonStatus", els.editorBody);
          if (status) {
            status.className = "integration-status is-ok";
            status.textContent = "Parsed when you leave this tab";
          }
          updateDirtyBadge();
          return;
        }
        if (!target.dataset || !target.dataset.scope) return;
        updateEditorField(target);
      });

      els.editorBody.addEventListener("change", (event) => {
        const target = event.target;
        if (!target.dataset || !target.dataset.scope) return;
        updateEditorField(target);
        if (target.dataset.scope === "obs") {
          updateDirtyBadge();
          return;
        }
        renderEditor();
      });

      els.editorBody.addEventListener("click", handleEditorClick);
    }
  }

  async function handleEditorClick(event) {
    const target = event.target.closest("[data-edit]");
    if (!target) return;
    const edit = target.dataset.edit;
    const draft = state.editor.draft;
    if (!draft) return;

    if (edit === "board-select") {
      state.editor.boardId = target.dataset.id;
      const board = editorBoard();
      state.editor.buttonId = board && board.buttons[0] ? board.buttons[0].id : "";
      renderEditor();
      return;
    }

    if (edit === "board-add") {
      if (draft.boards.length >= MAX_BOARDS) {
        toast("The deck is limited to 16 boards.", "error");
        return;
      }
      const id = uniqueDraftId(draft.boards, "board");
      draft.boards.push({
        id,
        name: "New Board",
        icon: "grid",
        accent: COLORS[COLOR_NAMES[draft.boards.length % COLOR_NAMES.length]],
        columns: 4,
        buttons: [],
      });
      state.editor.boardId = id;
      state.editor.buttonId = "";
      renderEditor();
      return;
    }

    if (edit === "board-delete") {
      if (draft.boards.length <= 1) {
        toast("The deck needs at least one board.", "error");
        return;
      }
      const id = target.dataset.id;
      const board = draft.boards.find((entry) => entry.id === id);
      if (!board || !window.confirm(`Delete “${board.name}” and its buttons?`)) return;
      draft.boards = draft.boards.filter((entry) => entry.id !== id);
      for (const entry of draft.boards) {
        for (const button of entry.buttons) {
          if (button.action === "board" && button.value === id) {
            button.action = "none";
            button.value = "";
            button.arg = "";
          }
        }
      }
      if (draft.settings.default_board === id) {
        draft.settings.default_board = draft.boards[0].id;
      }
      if (state.editor.boardId === id) {
        state.editor.boardId = draft.boards[0].id;
        state.editor.buttonId = draft.boards[0].buttons[0]
          ? draft.boards[0].buttons[0].id
          : "";
      }
      renderEditor();
      return;
    }

    if (edit === "board-up" || edit === "board-down") {
      const index = draft.boards.findIndex((entry) => entry.id === target.dataset.id);
      const swap = edit === "board-up" ? index - 1 : index + 1;
      if (index < 0 || swap < 0 || swap >= draft.boards.length) return;
      [draft.boards[index], draft.boards[swap]] = [
        draft.boards[swap],
        draft.boards[index],
      ];
      renderEditor();
      return;
    }

    if (edit === "button-select") {
      state.editor.buttonId = target.dataset.id;
      renderEditor();
      return;
    }

    if (edit === "button-add") {
      const board = editorBoard();
      if (!board) return;
      if (board.buttons.length >= MAX_BUTTONS) {
        toast("A board is limited to 32 buttons.", "error");
        return;
      }
      const id = uniqueDraftId(board.buttons, "button");
      board.buttons.push({
        id,
        label: "New Button",
        subtitle: "",
        icon: "bolt",
        active_label: "",
        active_icon: "",
        color: "cyan",
        action: "none",
        value: "",
        arg: "",
        amount: 5,
        toggle: false,
        span: 1,
      });
      state.editor.buttonId = id;
      renderEditor();
      return;
    }

    if (edit === "button-delete") {
      const board = editorBoard();
      if (!board) return;
      const index = board.buttons.findIndex((entry) => entry.id === target.dataset.id);
      if (index < 0) return;
      const button = board.buttons[index];
      if (!window.confirm(`Delete “${button.label}”?`)) return;
      board.buttons.splice(index, 1);
      const next = board.buttons[Math.min(index, board.buttons.length - 1)];
      state.editor.buttonId = next ? next.id : "";
      renderEditor();
      return;
    }

    if (edit === "button-duplicate") {
      const board = editorBoard();
      if (!board) return;
      const index = board.buttons.findIndex((entry) => entry.id === target.dataset.id);
      if (index < 0 || board.buttons.length >= MAX_BUTTONS) return;
      const source = board.buttons[index];
      const copy = JSON.parse(JSON.stringify(source));
      copy.id = uniqueDraftId(board.buttons, `${source.id}-copy`);
      copy.label = `${source.label} copy`;
      board.buttons.splice(index + 1, 0, copy);
      state.editor.buttonId = copy.id;
      renderEditor();
      return;
    }

    if (edit === "icon") {
      setDraftValue(target.dataset.scope, target.dataset.field, target.dataset.icon);
      updateDirtyBadge();
      renderEditor();
      return;
    }

    if (edit === "color") {
      setDraftValue(target.dataset.scope, target.dataset.field, target.dataset.color);
      updateDirtyBadge();
      renderEditor();
      return;
    }

    if (edit === "sound-preview") {
      previewSound(target.dataset.name);
      return;
    }

    if (edit === "obs-test") {
      const status = $("#obsStatus", els.editorBody);
      const obs = draft.settings.obs || {};
      if (status) {
        status.className = "integration-status";
        status.textContent = "Testing connection…";
      }
      try {
        const response = await apiRequest("/api/obs/test", {
          method: "POST",
          body: JSON.stringify({ url: obs.url || "", password: obs.password || "" }),
        });
        const data = await response.json().catch(() => null);
        if (status) {
          status.className = `integration-status ${
            data && data.ok ? "is-ok" : "is-error"
          }`;
          status.textContent =
            (data && data.message) || `Test failed (HTTP ${response.status}).`;
        }
        vibrate(data && data.ok ? 8 : [18, 40, 18]);
      } catch {
        if (status) {
          status.className = "integration-status is-error";
          status.textContent = "Could not reach the server.";
        }
      }
    }
  }

  async function saveEditor() {
    const editor = state.editor;
    if (!editor.draft || editor.saving) return;

    if (editor.jsonText != null && !applyJsonDraft()) {
      editor.tab = "json";
      renderEditor();
      toast(editor.jsonError || "Fix the JSON first.", "error");
      return;
    }

    editor.saving = true;
    if (els.editorSave) els.editorSave.disabled = true;
    try {
      const response = await apiRequest("/api/config", {
        method: "PUT",
        body: JSON.stringify(editor.draft),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data || !data.ok) {
        const message =
          (data && data.message) || `Save failed (HTTP ${response.status}).`;
        toast(message, "error");
        if (editor.tab === "json") {
          editor.jsonError = message;
          renderEditor();
        }
        vibrate([18, 40, 18]);
        return;
      }

      if (Array.isArray(data.sounds)) state.sounds = data.sounds;
      editor.draft = null;
      editor.jsonText = null;
      editor.jsonError = "";
      closeSheet("editor");
      applyDeckPayload(data.config, data.state);
      if (data.warning) toast(data.warning, "error");
      else toast("Deck saved.", "success");
      vibrate(8);
    } catch {
      toast("Could not save the deck.", "error");
    } finally {
      editor.saving = false;
      if (els.editorSave) els.editorSave.disabled = false;
    }
  }

  async function resetDeck() {
    if (
      !window.confirm(
        "Reset every board, button and integration back to the built-in deck?",
      )
    ) {
      return;
    }
    try {
      const response = await apiRequest("/api/config/reset", { method: "POST" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok) {
        toast((data && data.message) || "Could not reset the deck.", "error");
        return;
      }
      if (Array.isArray(data.sounds)) state.sounds = data.sounds;
      state.editor.draft = null;
      state.editor.jsonText = null;
      state.editor.jsonError = "";
      closeSheet("editor");
      applyDeckPayload(data.config, data.state);
      toast("Deck reset to defaults.", "success");
    } catch {
      toast("Could not reset the deck.", "error");
    }
  }

  function previewSound(name) {
    if (!name) return;
    if (state.previewAudio) {
      try {
        state.previewAudio.pause();
      } catch {
        /* already stopped */
      }
    }
    const params = new URLSearchParams({ name });
    if (state.token) params.set("token", state.token);
    const audio = new Audio(`/api/sound?${params}`);
    state.previewAudio = audio;
    audio.play().catch(() => toast("Could not preview that sound.", "error"));
  }

  // -------------------------------------------------------------------------
  // Audio mixer & SteelSeries Sonar
  // -------------------------------------------------------------------------

  const audioState = {
    sonar: null,
    audio: null,
    mix: "monitoring",
    dragging: false,
    loading: false,
    throttleTimers: new Map(),
    picker: null,
  };

  function audioPageVisible() {
    return document.body.dataset.page === "audio";
  }

  function audioTargetBody() {
    return els.audioPageBody || els.audioBody;
  }

  function formatChatMix(balance) {
    const value = Math.round(Number(balance) || 0);
    if (Math.abs(value) < 3) return "Dengeli";
    return value < 0 ? `Game +%${Math.abs(value)}` : `Chat +%${value}`;
  }

  function deviceIconName(name) {
    const text = String(name || "").toLowerCase();
    if (/headset|headphone|arctis|kulaklık|buds|airpods|wireless/.test(text)) {
      return "headphones";
    }
    return "speaker";
  }

  function scheduleSonarThrottled(key, fn, delayMs = 140) {
    const prev = audioState.throttleTimers.get(key);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => {
      audioState.throttleTimers.delete(key);
      fn();
    }, delayMs);
    audioState.throttleTimers.set(key, timer);
  }

  function bindAudio() {
    if (els.audioBtn) els.audioBtn.addEventListener("click", openAudio);
    if (els.audioClose) els.audioClose.addEventListener("click", () => closeSheet("audio"));
    if (els.audioRefresh) {
      els.audioRefresh.addEventListener("click", () => loadAudio(true));
    }
    if (els.audioPageRefresh) {
      els.audioPageRefresh.addEventListener("click", () => loadAudio(true));
    }
    if (els.sonarModeBtn) {
      els.sonarModeBtn.addEventListener("click", async () => {
        if (!audioState.sonar || !audioState.sonar.available) return;
        const next = audioState.sonar.mode === "stream" ? "classic" : "stream";
        const result = await sendSonar({ op: "mode", target: next });
        if (result && result.ok) loadAudio(false);
      });
    }

    if (els.sonarPickerSearch) {
      els.sonarPickerSearch.addEventListener("input", renderSonarPickerList);
    }
    if (els.sonarPickerList) {
      els.sonarPickerList.addEventListener("click", async (event) => {
        const item = event.target.closest("[data-picker-id]");
        if (!item || !audioState.picker) return;
        const { kind, channel } = audioState.picker;
        const id = item.dataset.pickerId;
        closeSonarPicker();
        let result = null;
        if (kind === "preset") {
          result = await sendSonar({ op: "preset", channel, target: id });
        } else if (kind === "input") {
          result = await sendSonar({ op: "input", channel: "mic", target: id });
        } else if (kind === "output") {
          result = await sendSonar({ op: "output", channel, target: id });
        }
        if (result && result.ok) loadAudio(false);
      });
    }
    if (els.sonarPickerDialog) {
      els.sonarPickerDialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeSonarPicker();
      });
    }

    const bindContainer = (container) => {
      if (!container) return;

      container.addEventListener("pointerdown", (event) => {
        if (event.target.closest('input[type="range"]')) {
          audioState.dragging = true;
        }
      });
      const finishDrag = () => {
        if (audioState.dragging) {
          audioState.dragging = false;
        }
      };
      container.addEventListener("pointerup", finishDrag);
      container.addEventListener("pointercancel", finishDrag);

      container.addEventListener("input", (event) => {
        const range = event.target.closest("[data-audio-volume]");
        if (range) {
          const percent = range.parentElement
            ? $(".audio-percent", range.parentElement)
            : null;
          if (percent) setText(percent, `${range.value}%`);
          return;
        }

        const sonarVol = event.target.closest("[data-sonar-volume]");
        if (sonarVol) {
          audioState.dragging = true;
          const channel = sonarVol.dataset.sonarVolume;
          const val = clamp(Number(sonarVol.value), 0, 100);
          const card = sonarVol.closest(".sonar-channel");
          const pct = card ? $(".sonar-ch-pct", card) : null;
          if (pct) setText(pct, `%${val}`);
          const mix =
            audioState.sonar && audioState.sonar.mode === "stream"
              ? audioState.mix
              : "classic";
          scheduleSonarThrottled(`vol:${channel}:${mix}`, () => {
            sendSonar(
              { op: "volume", channel, mix, value: val },
              { quiet: true },
            );
          });
          return;
        }

        const chatMix = event.target.closest("[data-sonar-chatmix]");
        if (chatMix) {
          audioState.dragging = true;
          const val = clamp(Number(chatMix.value), -100, 100);
          const badge = $("#sonarChatMixLabel", container);
          if (badge) setText(badge, formatChatMix(val));
          scheduleSonarThrottled("chatmix", () => {
            sendSonar({ op: "chat_mix", value: val }, { quiet: true });
          });
        }
      });

      container.addEventListener("change", async (event) => {
        audioState.dragging = false;
        const range = event.target.closest("[data-audio-volume]");
        if (range) {
          sendAudio(range.dataset.op, range.dataset.id, Number(range.value), {
            quiet: true,
          });
          return;
        }

        const sonarVol = event.target.closest("[data-sonar-volume]");
        if (sonarVol) {
          const channel = sonarVol.dataset.sonarVolume;
          const val = clamp(Number(sonarVol.value), 0, 100);
          const mix =
            audioState.sonar && audioState.sonar.mode === "stream"
              ? audioState.mix
              : "classic";
          const pending = audioState.throttleTimers.get(`vol:${channel}:${mix}`);
          if (pending) {
            clearTimeout(pending);
            audioState.throttleTimers.delete(`vol:${channel}:${mix}`);
          }
          await sendSonar(
            { op: "volume", channel, mix, value: val },
            { quiet: true },
          );
          return;
        }

        const chatMix = event.target.closest("[data-sonar-chatmix]");
        if (chatMix) {
          const val = clamp(Number(chatMix.value), -100, 100);
          const pending = audioState.throttleTimers.get("chatmix");
          if (pending) {
            clearTimeout(pending);
            audioState.throttleTimers.delete("chatmix");
          }
          await sendSonar({ op: "chat_mix", value: val }, { quiet: true });
        }
      });

      container.addEventListener("click", async (event) => {
        const audioAct = event.target.closest("[data-audio]");
        if (audioAct) {
          const result = await sendAudio(
            audioAct.dataset.audio,
            audioAct.dataset.id || "",
            undefined,
          );
          if (result && result.ok) loadAudio(false);
          return;
        }

        const mixTab = event.target.closest("[data-sonar-mix]");
        if (mixTab) {
          audioState.mix = mixTab.dataset.sonarMix === "streaming" ? "streaming" : "monitoring";
          if (audioState.sonar) renderSonar(audioState.sonar);
          return;
        }

        const outBtn = event.target.closest("[data-sonar-output]");
        if (outBtn) {
          const channel = outBtn.dataset.sonarChannel || "all";
          const deviceId = outBtn.dataset.sonarOutput;
          const result = await sendSonar({
            op: "output",
            channel,
            mix: channel === "streaming" ? "streaming" : "monitoring",
            target: deviceId,
          });
          if (result && result.ok) loadAudio(false);
          return;
        }

        const muteBtn = event.target.closest("[data-sonar-mute]");
        if (muteBtn) {
          const channel = muteBtn.dataset.sonarMute;
          const mix =
            audioState.sonar && audioState.sonar.mode === "stream"
              ? audioState.mix
              : "classic";
          const result = await sendSonar({ op: "mute", channel, mix }, { quiet: true });
          if (result && result.ok) loadAudio(false);
          return;
        }

        const routeBtn = event.target.closest("[data-sonar-route]");
        if (routeBtn) {
          const channel = routeBtn.dataset.sonarRoute;
          const enabled = routeBtn.dataset.enabled === "true";
          const result = await sendSonar({
            op: "stream_route",
            channel,
            mix: "streaming",
            enabled: !enabled,
          });
          if (result && result.ok) loadAudio(false);
          return;
        }

        const resetMix = event.target.closest("[data-sonar-chatmix-reset]");
        if (resetMix) {
          const result = await sendSonar({ op: "chat_mix", value: 0 }, { quiet: true });
          if (result && result.ok) loadAudio(false);
          return;
        }

        const devPick = event.target.closest("[data-sonar-pick-device]");
        if (devPick) {
          openSonarDevicePicker(devPick.dataset.sonarPickDevice);
          return;
        }

        const presetPick = event.target.closest("[data-sonar-pick-preset]");
        if (presetPick) {
          openSonarPresetPicker(presetPick.dataset.sonarPickPreset);
        }
      });
    };

    bindContainer(els.audioPageBody);
    bindContainer(els.audioBody);
  }

  async function openAudio() {
    if (window.LiquidDashboard && els.audioPage) {
      closeSheet("audio");
      window.LiquidDashboard.navigate("audio");
      return;
    }
    openSheet("audio");
    await loadAudio(true);
  }

  async function loadAudio(showSpinner) {
    const body = audioTargetBody();
    if (!body || audioState.loading) return;
    audioState.loading = true;
    if (showSpinner && body.children.length === 0) {
      body.innerHTML =
        '<div class="audio-empty"><strong>Ses cihazları okunuyor…</strong></div>';
    }
    try {
      const sonarRes = await apiRequest("/api/sonar").catch(() => null);
      const sonar =
        sonarRes && sonarRes.ok ? await sonarRes.json().catch(() => null) : null;
      audioState.sonar = sonar;

      if (sonar && sonar.available) {
        if (!audioState.dragging) renderSonar(sonar);
        return;
      }

      const response = await apiRequest("/api/audio");
      if (!response.ok) {
        updateAudioHeader("Ses çıkışı", "Mikser kullanılamıyor", null);
        body.innerHTML =
          '<div class="audio-empty"><strong>Mikser kullanılamıyor</strong>Ses durumu okunamadı.</div>';
        return;
      }
      const snapshot = await response.json();
      audioState.audio = snapshot;
      if (!audioState.dragging) renderAudio(snapshot);
    } catch {
      updateAudioHeader("Ses çıkışı", "Sunucuya ulaşılamadı", null);
      body.innerHTML =
        '<div class="audio-empty"><strong>Mikser çevrimdışı</strong>Sunucuya erişilemiyor.</div>';
    } finally {
      audioState.loading = false;
    }
  }

  function updateAudioHeader(eyebrow, title, modeLabel) {
    if (els.audioEyebrow) setText(els.audioEyebrow, eyebrow);
    if (els.audioPageTitle) setText(els.audioPageTitle, title);
    if (els.sonarModeBtn) {
      if (modeLabel) {
        els.sonarModeBtn.hidden = false;
        setText(els.sonarModeBtn, modeLabel);
      } else {
        els.sonarModeBtn.hidden = true;
      }
    }
  }

  function renderSonar(sonar) {
    const body = audioTargetBody();
    if (!body) return;

    const isStream = sonar.mode === "stream";
    const mix = isStream ? audioState.mix : "classic";
    const outputs = Array.isArray(sonar.outputs) ? sonar.outputs : [];
    const channels = Array.isArray(sonar.channels) ? sonar.channels : [];
    const activeOutputName =
      outputs.find((d) => d.id === sonar.active_output_id)?.name ||
      (sonar.active_output_mixed ? "Kanallar ayrı çıkışlarda" : "Çıkış seç");

    updateAudioHeader(
      "SteelSeries Sonar",
      activeOutputName,
      isStream ? "Streamer · Değiştir" : "Classic · Değiştir",
    );

    const mixTabsMarkup = isStream
      ? `<div class="sonar-mix-tabs" role="tablist" aria-label="Streamer miks seçimi">
          <button type="button" data-sonar-mix="monitoring" aria-pressed="${
            mix === "monitoring"
          }">Kişisel (Monitoring)</button>
          <button type="button" data-sonar-mix="streaming" aria-pressed="${
            mix === "streaming"
          }">Yayın (Streaming)</button>
        </div>`
      : "";

    const activeTargetId =
      isStream && mix === "streaming"
        ? sonar.stream_output_id
        : sonar.active_output_id;
    const outputChannelArg = isStream
      ? mix === "streaming"
        ? "streaming"
        : "monitoring"
      : "all";

    const outputCards = outputs.length
      ? outputs
          .map((dev) => {
            const active = activeTargetId === dev.id;
            return `<button type="button" class="sonar-output-pill${
              active ? " is-active" : ""
            }" data-sonar-output="${esc(dev.id)}" data-sonar-channel="${esc(
              outputChannelArg,
            )}">
              <span class="sonar-output-icon" aria-hidden="true">${iconMarkup(
                deviceIconName(dev.name),
              )}</span>
              <span class="sonar-output-copy">
                <strong>${esc(dev.name)}</strong>
                <small>${
                  active
                    ? isStream
                      ? mix === "streaming"
                        ? "Yayın çıkışı"
                        : "Aktif çıkış"
                      : "Tüm kanallar"
                    : "Seç"
                }</small>
              </span>
            </button>`;
          })
          .join("")
      : '<div class="audio-empty">Sonar çıkış cihazı bulunamadı.</div>';

    const chatMix = sonar.chat_mix;
    const chatMixMarkup = chatMix
      ? `<section class="sonar-section">
          <div class="sonar-section-head">
            <h3>ChatMix</h3>
          </div>
          <div class="sonar-chatmix" data-no-swipe>
            <div class="sonar-chatmix-head">
              <span class="sonar-chatmix-end is-game">Game</span>
              <button type="button" class="sonar-chatmix-reset" id="sonarChatMixLabel" data-sonar-chatmix-reset title="Dengeli (0) yap">${esc(
                formatChatMix(chatMix.balance),
              )}</button>
              <span class="sonar-chatmix-end is-chat">Chat</span>
            </div>
            <input type="range" class="sonar-slider" min="-100" max="100" value="${clamp(
              Number(chatMix.balance) || 0,
              -100,
              100,
            )}" data-sonar-chatmix aria-label="Game ve Chat dengesi">
            ${
              !chatMix.enabled
                ? '<p class="sonar-chatmix-note">ChatMix için Game ve Chat kanalları aynı çıkış cihazında olmalıdır.</p>'
                : ""
            }
          </div>
        </section>`
      : "";

    const channelCards = channels
      .map((ch) => {
        const vol =
          isStream && mix === "streaming"
            ? clamp(Number(ch.stream_volume) || 0, 0, 100)
            : clamp(Number(ch.volume) || 0, 0, 100);
        const muted = Boolean(
          isStream && mix === "streaming" ? ch.stream_muted : ch.muted,
        );
        const isMic = ch.id === "mic";
        const isMaster = ch.id === "master";

        const chips = [];
        if (!isMaster && (!isStream || isMic)) {
          chips.push(
            `<button type="button" class="sonar-chip" data-sonar-pick-device="${esc(
              ch.id,
            )}" title="${esc(ch.device_name || "Cihaz seç")}"><span>${esc(
              ch.device_name || (isMic ? "Mikrofon seç" : "Çıkış seç"),
            )}</span></button>`,
          );
        }
        if (!isMaster && isStream) {
          chips.push(
            `<button type="button" class="sonar-chip ${
              ch.stream_routed ? "is-on" : "is-off"
            }" data-sonar-route="${esc(ch.id)}" data-enabled="${
              ch.stream_routed
            }"><span>Yayın: ${ch.stream_routed ? "Açık" : "Kapalı"}</span></button>`,
          );
        }
        if (!isMaster) {
          chips.push(
            `<button type="button" class="sonar-chip" data-sonar-pick-preset="${esc(
              ch.id,
            )}" title="EQ / Preset değiştir"><span>EQ: ${esc(
              ch.preset_name || "Default",
            )}</span></button>`,
          );
        }

        return `<article class="sonar-channel${muted ? " is-muted" : ""}" data-channel="${esc(
          ch.id,
        )}" data-no-swipe>
          <div class="sonar-channel-top">
            <span class="sonar-ch-dot" aria-hidden="true"></span>
            <span class="sonar-ch-name">${esc(ch.label)}</span>
            <span class="sonar-ch-pct">${muted ? "Sessiz" : `%${vol}`}</span>
            <button type="button" class="sonar-mute-btn${
              muted ? " is-muted" : ""
            }" data-sonar-mute="${esc(ch.id)}" aria-label="${esc(
              ch.label,
            )} sessize al">${iconMarkup(
              isMic
                ? muted
                  ? "mic-off"
                  : "mic"
                : muted
                  ? "volume-x"
                  : "speaker",
            )}</button>
          </div>
          <input type="range" class="sonar-slider" min="0" max="100" value="${vol}"
            data-sonar-volume="${esc(ch.id)}" aria-label="${esc(ch.label)} sesi">
          ${chips.length ? `<div class="sonar-chip-row">${chips.join("")}</div>` : ""}
        </article>`;
      })
      .join("");

    body.innerHTML = `${mixTabsMarkup}
      <section class="sonar-section">
        <div class="sonar-section-head">
          <h3>${
            isStream
              ? mix === "streaming"
                ? "Yayın çıkışı"
                : "Kişisel çıkış (Monitoring)"
              : "Çıkış cihazı (Tümü)"
          }</h3>
          ${
            !isStream && sonar.active_output_mixed
              ? '<span class="sonar-pill-tag">Karışık</span>'
              : ""
          }
        </div>
        <div class="sonar-output-grid">${outputCards}</div>
      </section>
      ${chatMixMarkup}
      <section class="sonar-section">
        <div class="sonar-section-head">
          <h3>Kanallar${isStream ? (mix === "streaming" ? " · Yayın" : " · Kişisel") : ""}</h3>
        </div>
        <div class="sonar-grid">${channelCards}</div>
      </section>`;
  }

  function openSonarPickerDialog() {
    const dialog = els.sonarPickerDialog;
    if (!dialog) return;
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
      dialog.classList.add("dialog-fallback");
    }
  }

  function closeSonarPicker() {
    audioState.picker = null;
    const dialog = els.sonarPickerDialog;
    if (!dialog) return;
    if (typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute("open");
      dialog.classList.remove("dialog-fallback");
    }
  }

  function openSonarDevicePicker(channel) {
    const sonar = audioState.sonar;
    if (!sonar) return;
    const isMic = channel === "mic";
    const devices = isMic ? sonar.inputs || [] : sonar.outputs || [];
    const chObj = (sonar.channels || []).find((c) => c.id === channel);
    const currentId = isMic ? sonar.mic_input_id : chObj && chObj.device_id;

    audioState.picker = {
      kind: isMic ? "input" : "output",
      channel,
      items: devices.map((d) => ({
        id: d.id,
        name: d.name,
        selected: d.id === currentId,
        meta: d.id === currentId ? "Aktif" : "",
      })),
    };
    if (els.sonarPickerEyebrow) {
      setText(els.sonarPickerEyebrow, isMic ? "Sonar Mikrofon" : `Sonar · ${chObj ? chObj.label : channel}`);
    }
    if (els.sonarPickerTitle) {
      setText(els.sonarPickerTitle, isMic ? "Mikrofon seç" : "Çıkış cihazı seç");
    }
    if (els.sonarPickerSearch) {
      els.sonarPickerSearch.value = "";
      els.sonarPickerSearch.hidden = devices.length < 7;
    }
    renderSonarPickerList();
    openSonarPickerDialog();
  }

  async function openSonarPresetPicker(channel) {
    const sonar = audioState.sonar;
    const chObj = sonar && (sonar.channels || []).find((c) => c.id === channel);
    audioState.picker = { kind: "preset", channel, items: [] };
    if (els.sonarPickerEyebrow) {
      setText(els.sonarPickerEyebrow, `Sonar EQ · ${chObj ? chObj.label : channel}`);
    }
    if (els.sonarPickerTitle) setText(els.sonarPickerTitle, "Preset seç");
    if (els.sonarPickerSearch) {
      els.sonarPickerSearch.value = "";
      els.sonarPickerSearch.hidden = false;
    }
    if (els.sonarPickerList) {
      els.sonarPickerList.innerHTML =
        '<div class="audio-empty">Presetler yükleniyor…</div>';
    }
    openSonarPickerDialog();

    try {
      const response = await apiRequest(
        `/api/sonar/presets?channel=${encodeURIComponent(channel)}`,
      );
      const data = response.ok ? await response.json().catch(() => null) : null;
      if (!audioState.picker || audioState.picker.channel !== channel) return;
      const presets = Array.isArray(data && data.presets) ? data.presets : [];
      audioState.picker.items = presets.map((p) => ({
        id: p.id,
        name: p.name,
        selected: Boolean(p.selected || (chObj && chObj.preset_id === p.id)),
        meta: p.is_preset ? "Sonar" : "Özel",
      }));
      renderSonarPickerList();
    } catch {
      if (els.sonarPickerList) {
        els.sonarPickerList.innerHTML =
          '<div class="audio-empty">Presetler alınamadı.</div>';
      }
    }
  }

  function renderSonarPickerList() {
    if (!els.sonarPickerList || !audioState.picker) return;
    const query = (els.sonarPickerSearch ? els.sonarPickerSearch.value : "")
      .trim()
      .toLowerCase();
    const filtered = audioState.picker.items.filter(
      (item) => !query || item.name.toLowerCase().includes(query),
    );
    if (!filtered.length) {
      els.sonarPickerList.innerHTML =
        '<div class="audio-empty">Eşleşen sonuç yok.</div>';
      return;
    }
    els.sonarPickerList.innerHTML = filtered
      .map(
        (item) => `<button type="button" class="sonar-picker-item${
          item.selected ? " is-selected" : ""
        }" data-picker-id="${esc(item.id)}">
          <span>${esc(item.name)}</span>
          <small>${item.selected ? "Seçili" : esc(item.meta || "")}</small>
        </button>`,
      )
      .join("");
  }

  async function sendSonar(body, options = {}) {
    try {
      const response = await apiRequest("/api/sonar", {
        method: "POST",
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => null);
      if (!options.quiet) {
        toast(
          (data && data.message) ||
            (data && data.ok ? "Sonar güncellendi." : "Sonar komutu başarısız."),
          data && data.ok ? "success" : "error",
        );
      } else if (data && !data.ok) {
        toast(data.message || "Sonar komutu başarısız.", "error");
      }
      return data;
    } catch {
      if (!options.quiet) toast("Sonar sunucusuna ulaşılamadı.", "error");
      return null;
    }
  }

  function renderAudio(snapshot) {
    const body = audioTargetBody();
    if (!body) return;
    if (!snapshot || !snapshot.supported) {
      updateAudioHeader("Ses çıkışı", "Mikser kullanılamıyor", null);
      body.innerHTML = `<div class="audio-empty">
        <strong>Mikser kullanılamıyor</strong>
        ${esc(
          (snapshot && snapshot.message) ||
            "Bu platformda ses denetimi kullanılamıyor.",
        )}
      </div>`;
      return;
    }

    const devices = Array.isArray(snapshot.devices) ? snapshot.devices : [];
    const apps = Array.isArray(snapshot.apps) ? snapshot.apps : [];
    const backend = snapshot.backend || "sistem sesi";
    const current = devices.find((d) => d.is_default);
    updateAudioHeader(
      `Ses çıkışı · ${backend}`,
      current ? current.description : "Bir çıkış seç",
      null,
    );

    const deviceMarkup = devices.length
      ? devices
          .map((device) => {
            const muted = device.muted ? " · sessiz" : "";
            const useButton = device.is_default
              ? '<span class="audio-badge">Varsayılan</span>'
              : `<button class="audio-use" type="button" data-audio="output"
                  data-id="${esc(device.id)}">Seç</button>`;
            const levelMarkup = snapshot.supports_volume
              ? `<div class="audio-level">
                  <input type="range" min="0" max="100" value="${clamp(
                    Number(device.volume) || 0,
                    0,
                    100,
                  )}" data-audio-volume data-op="volume" data-id="${esc(
                    device.id,
                  )}" aria-label="Çıkış sesi">
                  <span class="audio-percent">${clamp(
                    Number(device.volume) || 0,
                    0,
                    100,
                  )}%</span>
                </div>`
              : "";
            const muteMarkup = snapshot.supports_volume
              ? `<button class="mini-btn" type="button" data-audio="mute"
                  data-id="${esc(device.id)}" aria-label="Çıkışı sessize al">
                  ${iconMarkup("volume-x")}
                </button>`
              : "";
            return `<div class="audio-device${device.is_default ? " is-default" : ""}">
              <div class="audio-main">
                <span class="audio-main-icon" aria-hidden="true">${iconMarkup(
                  deviceIconName(device.description),
                )}</span>
                <span class="audio-main-copy">
                  <strong>${esc(device.description)}</strong>
                  <small>${esc(device.id)}${muted}</small>
                </span>
                ${useButton}
                ${muteMarkup}
              </div>
              ${levelMarkup}
            </div>`;
          })
          .join("")
      : '<div class="audio-empty">Etkin çıkış cihazı bulunamadı.</div>';

    const appMarkup = apps.length
      ? apps
          .map((app) => {
            const muted = app.muted ? " · sessiz" : "";
            return `<div class="audio-device">
              <div class="audio-main">
                <span class="audio-main-icon" aria-hidden="true">${iconMarkup("music")}</span>
                <span class="audio-main-copy">
                  <strong>${esc(app.app || "Uygulama")}</strong>
                  <small>${esc(app.title || "Ses çalıyor")}${muted}</small>
                </span>
                <button class="mini-btn" type="button" data-audio="app_mute"
                  data-id="${esc(app.id)}" aria-label="Uygulamayı sessize al">
                  ${iconMarkup("volume-x")}
                </button>
              </div>
              <div class="audio-level">
                <input type="range" min="0" max="100" value="${clamp(
                  Number(app.volume) || 0,
                  0,
                  100,
                )}" data-audio-volume data-op="app_volume" data-id="${esc(
                  app.id,
                )}" aria-label="Uygulama sesi">
                <span class="audio-percent">${clamp(
                  Number(app.volume) || 0,
                  0,
                  100,
                )}%</span>
              </div>
            </div>`;
          })
          .join("")
      : "";

    body.innerHTML = `<div class="audio-meta">
        <span>${esc(backend)}</span>
        <span>${devices.length} çıkış${apps.length ? ` · ${apps.length} uygulama` : ""}</span>
      </div>
      <div class="audio-section">
        <h3>Çıkış cihazları</h3>
        ${deviceMarkup}
      </div>
      ${
        appMarkup
          ? `<div class="audio-section">
              <h3>Uygulamalar</h3>
              ${appMarkup}
            </div>`
          : ""
      }`;
  }

  async function sendAudio(op, id, value, options = {}) {
    try {
      const body = { op, id: id || "" };
      if (Number.isFinite(value)) body.value = clamp(Number(value), 0, 100);
      const response = await apiRequest("/api/audio", {
        method: "POST",
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => null);
      if (!options.quiet) {
        toast(
          (data && data.message) || (data && data.ok ? "Ses güncellendi." : "Ses işlemi başarısız."),
          data && data.ok ? "success" : "error",
        );
      }
      return data;
    } catch {
      if (!options.quiet) toast("Ses mikserine ulaşılamadı.", "error");
      return null;
    }
  }

  // -------------------------------------------------------------------------
  // Sheets
  // -------------------------------------------------------------------------

  function openSheet(name) {
    const sheet = name === "editor" ? els.editorSheet : els.audioSheet;
    if (!sheet) return;
    const other = name === "editor" ? els.audioSheet : els.editorSheet;
    if (other) other.hidden = true;
    sheet.hidden = false;
    state.sheet = name;
    document.body.classList.add("is-sheet-open");
  }

  function closeSheet(name) {
    const sheet = name === "editor" ? els.editorSheet : els.audioSheet;
    if (sheet) sheet.hidden = true;
    if (state.sheet === name) state.sheet = null;
    const anyOpen = [els.editorSheet, els.audioSheet].some(
      (entry) => entry && !entry.hidden,
    );
    if (!anyOpen) document.body.classList.remove("is-sheet-open");
  }

  function bindSheets() {
    document.addEventListener("click", (event) => {
      const target = event.target.closest("[data-close]");
      if (!target) return;
      if (target.dataset.close === "editor") closeEditor();
      else closeSheet(target.dataset.close);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !state.sheet) return;
      if (state.sheet === "editor") closeEditor();
      else closeSheet(state.sheet);
    });
  }

  // -------------------------------------------------------------------------
  // Lock screen
  // -------------------------------------------------------------------------

  function bindLock() {
    if (!els.lockForm) return;
    els.lockForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const token = els.tokenInput.value.trim();
      if (!token) {
        showLockError("Enter the access token.");
        return;
      }

      state.token = token;
      const valid = await verifyToken();
      if (valid !== true) {
        state.token = "";
        showLockError(
          valid === false
            ? "Token rejected. Check the server console."
            : "Server unreachable. Try again.",
        );
        vibrate([18, 40, 18]);
        return;
      }

      storeToken(token);
      hideLock();
      setConnection("connecting");
      await loadDeck();
      connect();
      if (audioPageVisible()) loadAudio(true);
      if (mediaPageVisible()) refreshMediaOutput();
    });

    els.tokenInput.addEventListener("input", () => {
      if (els.lockError) els.lockError.hidden = true;
    });
  }

  function showLock(message) {
    state.locked = true;
    clearTimeout(state.reconnectTimer);
    stopPolling();
    stopPing();
    failPending("Deck locked.");
    closeSheet("audio");
    closeSheet("editor");
    closeDetail();
    closeSonarPicker();
    state.editor.draft = null;
    state.sheet = null;

    if (state.ws) {
      const socket = state.ws;
      state.ws = null;
      state.wsOpen = false;
      try {
        socket.close();
      } catch {
        /* already closed */
      }
    }

    if (!els.lock) return;
    els.lock.hidden = false;
    document.body.classList.add("is-locked");
    if (els.lockError) {
      els.lockError.hidden = !message;
      els.lockError.textContent = message || "";
    }
    setConnection("locked");

    if (window.matchMedia("(pointer: fine)").matches) {
      setTimeout(() => els.tokenInput && els.tokenInput.focus(), 120);
    }
  }

  function hideLock() {
    state.locked = false;
    if (els.lock) els.lock.hidden = true;
    document.body.classList.remove("is-locked");
    if (els.lockError) els.lockError.hidden = true;
    if (els.tokenInput) els.tokenInput.value = "";
  }

  function showLockError(message) {
    if (!els.lockError) return;
    els.lockError.textContent = message;
    els.lockError.hidden = false;
  }

  // -------------------------------------------------------------------------
  // Toasts & haptics
  // -------------------------------------------------------------------------

  function toast(message, type = "info") {
    if (!els.toasts) return;
    const node = document.createElement("div");
    node.className = `toast toast-${type}`;

    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", "toast-icon");
    icon.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute(
      "href",
      type === "error" ? "#icon-alert" : type === "success" ? "#icon-check" : "#icon-bolt",
    );
    icon.appendChild(use);

    const text = document.createElement("span");
    text.textContent = message;

    node.append(icon, text);
    els.toasts.appendChild(node);
    while (els.toasts.children.length > 3) {
      els.toasts.firstElementChild.remove();
    }

    requestAnimationFrame(() => node.classList.add("is-in"));
    setTimeout(() => {
      node.classList.remove("is-in");
      node.classList.add("is-out");
      setTimeout(() => node.remove(), 300);
    }, 2800);
  }

  function vibrate(pattern) {
    if (state.config && state.config.settings && state.config.settings.haptics === false) {
      return;
    }
    if (typeof navigator.vibrate !== "function") return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* vibration unsupported or blocked */
    }
  }

  // -------------------------------------------------------------------------
  // Network lifecycle & utilities
  // -------------------------------------------------------------------------

  function bindNetworkEvents() {
    window.addEventListener("online", () => {
      if (!state.locked) connect();
    });
    window.addEventListener("offline", () => {
      if (!state.locked) setConnection("offline");
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && !state.locked) {
        if (state.metrics) applyMetrics(state.metrics, { push: false });
        if (!state.wsOpen) connect();
      }
    });
  }

  function slug(input) {
    let out = "";
    let dash = true;
    for (const character of String(input || "").toLowerCase()) {
      if (/[a-z0-9]/.test(character)) {
        out += character;
        dash = false;
      } else if (!dash) {
        out += "-";
        dash = true;
      }
      if (out.length >= 32) break;
    }
    return out.replace(/^-+|-+$/g, "");
  }

  function setText(element, value) {
    if (!element) return;
    const next = value == null ? "" : String(value);
    if (element.textContent !== next) element.textContent = next;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatRate(bytesPerSecond) {
    const value = Number(bytesPerSecond);
    if (!Number.isFinite(value) || value <= 0) {
      return { value: "0", unit: "B/s" };
    }

    const units = ["B/s", "KB/s", "MB/s", "GB/s", "TB/s"];
    let scaled = value;
    let index = 0;
    while (scaled >= 1024 && index < units.length - 1) {
      scaled /= 1024;
      index += 1;
    }

    const digits = index === 0 ? 0 : scaled >= 100 ? 0 : 1;
    return { value: scaled.toFixed(digits), unit: units[index] };
  }

  function formatBytes(bytes) {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value <= 0) return "0 B";

    const units = ["B", "KB", "MB", "GB", "TB"];
    let scaled = value;
    let index = 0;
    while (scaled >= 1024 && index < units.length - 1) {
      scaled /= 1024;
      index += 1;
    }

    const digits = index === 0 ? 0 : scaled >= 100 ? 0 : 1;
    return `${scaled.toFixed(digits)} ${units[index]}`;
  }

  function formatUptime(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return "—";
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days} gün ${hours} sa`;
    if (hours > 0) return `${hours} sa ${minutes} dk`;
    return `${minutes} dk`;
  }

  function formatLoad(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number.toFixed(2) : "—";
  }

  function formatLoadTriple(load) {
    if (!Array.isArray(load) || load.length < 3) return "—";
    return load.slice(0, 3).map(formatLoad).join(" / ");
  }

  boot();
})();
