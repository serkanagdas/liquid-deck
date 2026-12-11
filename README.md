# Robin

<img src="assets/icon.png" width="112" align="right" alt="Robin icon">

**A single-binary, cross-platform Stream Deck and live hardware dashboard with an iOS Liquid Glass web UI.**

The application is now named **Robin**. Existing `liquid-deck` commands,
environment variables, package IDs and data paths are intentionally preserved
so existing installations, settings and Android upgrades keep working.

Liquid Deck runs on the machine you want to monitor, serves an embedded dashboard over HTTP and WebSocket, and turns a phone or tablet — including a Galaxy Note 4 — into an always-on hardware panel and macro deck. There is no Electron, no Node runtime, no external font or asset CDN, and no database. The release binary is about **1.8 MB** and idles at roughly **3 MB RSS**.

- Live CPU, RAM, temperature, network throughput, TCP ping, load average and uptime.
- A now-playing panel that mirrors the PC's media session — cover art, title, artist, progress and play/pause/skip — through GSMTC on Windows, `playerctl` on Linux and AppleScript on macOS.
- A configurable, multi-board touch deck with a full in-browser editor, nested boards, persistent toggle states, URL launchers, OBS WebSocket v5, a soundboard and a system audio mixer with output switching on both Linux and Windows.
- Discord mute/deafen, media keys, volume, terminal, game mode and custom scripts.
- AMOLED-black, CarPlay-style shell: one compact status strip, a three-tab dock and squircle panels, friendly from a 900 × 430 car display up to 1440 × 2560.
- WebSocket telemetry with automatic reconnect and an HTTP polling fallback.
- Optional token authentication, constant-time comparison, a 25 action/second rate limit and a strict action allow-list.
- Linux, Windows and macOS builds from one Rust codebase.

---

## Contents

- [Kokpit Geliştirme Kılavuzu (Developer Guide)](#-kokpit-geliştirme-kılavuzu--developer-guide)
- [Architecture](#architecture)
- [Native Android client](#native-android-client-android)
- [Requirements](#requirements)
- [Build](#build)
- [Run](#run)
- [Configuration](#configuration)
- [Actions](#actions)
- [HTTP and WebSocket API](#http-and-websocket-api)
- [Galaxy Note 4 panel (LAN or optional ADB)](#galaxy-note-4-panel-lan-or-optional-adb)
- [Deployment](#deployment)
- [Security](#security)
- [CI and release artifacts](#ci-and-release-artifacts)
- [Performance & Thermal Overhaul](#performance--thermal-overhaul)
- [Troubleshooting](#troubleshooting)
- [Project layout](#project-layout)
- [License](#license)

---

## 🛠 Kokpit Geliştirme Kılavuzu / Developer Guide

Bu proje, masaüstü kokpitinde tek bir komutla ayağa kaldırılabilen ve eski telefon/tabletleri (özellikle Samsung Galaxy Note 4) **Deckboard benzeri tam teşekküllü bir donanım & makro paneline** dönüştüren ultra hafif bir çözümdür.

### 1. Kendi Bilgisayarında (Kokpitinde) Başlangıç

```bash
# Repoyu çek
git clone https://github.com/serkanagdas/liquid-deck.git
cd liquid-deck

# Geliştirme modunda çalıştır (yerel test için)
cargo run

# LAN üzerinden telefonun erişimine açmak için (token korumasıyla)
cargo run -- --lan --token "gizli-sifreniz"
```

Web panelini tarayıcında aç:
👉 `http://127.0.0.1:8787/?token=gizli-sifreniz`

### 2. Frontend Geliştirmesi Nasıl Çalışır?

- Arayüz (`web/index.html`, `web/style.css`, `web/dashboard.css`, `web/app.js`), `rust-embed` kütüphanesi sayesinde derleme anında doğrudan Rust binary'sinin içine gömülür.
- `web/` klasöründeki dosyaları değiştirdiğinde `cargo run` veya `cargo build` yapman yeterlidir; harici bir `npm run build` veya Node.js adımı **yoktur**.
- Tüm arayüz **saf Vanilla JavaScript** ve **sıfır harici kütüphane** ile yazılmıştır; harici CDN veya internet bağlantısı gerektirmez.

### 3. Yeni Buton ve Eylemler (Action) Ekleme

- Yeni bir sistem komutu veya eylem türü eklemek istersen:
  1. `src/actions.rs` dosyasında `Action` enum'ına yeni eylemini ekle ve `execute()` fonksiyonuna Linux, Windows ve macOS için çalışacak komutu yaz.
  2. `web/app.js` içerisindeki `ACTIONS` listesine eylemin adını tanımla.
  3. Buton tasarımlarını tarayıcıda canlı olarak paneldeki **Sliders (Özelleştir)** menüsünden veya `boards.json` dosyasından görsel olarak yapılandırabilirsin.

### 4. Galaxy Note 4 / Telefon Paneli ile Bağlantı (ADB'siz)

Önerilen ve normal yol doğrudan LAN bağlantısıdır; ADB gerekmez:

```bash
# 1. Sunucuyu LAN'a aç (token kullanman önerilir)
cargo run --release -- --lan --token "gizli-sifreniz"

# 2. Linux'ta yalnızca yerel ağ için 8787'yi aç
sudo ufw allow from 192.168.1.0/24 to any port 8787 proto tcp comment 'Robin panel'
```

3. Telefondaki APK'da sunucu adresini bilgisayarın LAN IP'siyle gir: örneğin `192.168.1.50:8787` (token kullandıysan aynı token).
4. APK'yı aç; doğrudan bağlanır. Masaüstü tarayıcısında `http://192.168.1.50:8787/` çalışmaya devam eder.

`0.0.0.0` yalnızca sunucunun dinleme adresidir; telefonda/tarayıcıda hedef adres olarak kullanılmaz. Telefonda `127.0.0.1` ise telefonun kendisini gösterir.

ADB isteğe bağlıdır ve yalnızca sınırlı senaryolar içindir: port açamadığın kilitli bir ağ, sunucuyu yalnızca `127.0.0.1`e bağlama veya ekranı uyandırma/uyutma. Ayrıntılar ve sınırlamalar: [Galaxy Note 4 paneli (LAN veya isteğe bağlı ADB)](#galaxy-note-4-panel-lan-or-optional-adb).

### 5. Neler Yaptık? (Deckboard Paritesi & Termal Overhaul)

- **Deckboard Paritesi:**
  - Çoklu pano (Multi-board) geçişi ve iç içe pano navigasyonu.
  - OBS Studio WebSocket v5 entegrasyonu (kayıt başlat/durdur, sahne değiştir, ses sustur).
  - Soundboard (özel ses efektlerini tuşa basarak çalma).
  - Sistem Ses Mikseri (PulseAudio/PipeWire çıkış cihazı seçimi ve uygulama bazlı ses ayarları; Windows'ta Core Audio ile çıkış cihazı değiştirme).
  - Canlı Donanım Telemetrisi: CPU, RAM, Anlık Ağ Grafiği, TCP Ping Gecikmesi, Sıcaklık.
- **Ultra Düşük Güç & Termal Optimizasyon:**
  - Note 4'ün 1440x2560 2K AMOLED ekranında GPU'yu kitleyen tüm CSS gradyanları ve sürekli çalışan 60 FPS geçişler (`transition`) kaldırıldı.
  - Tamamen saf `#000000` AMOLED siyahına ve düz kart renklerine geçildi; işlemci sıcaklığı **98°C'den 47°C'ye** indirildi, pil tüketimi minimuma çekildi.
  - Güncelleme aralığı 2 saniyeye çekilerek cihazın iki telemetri arasında derin uykuya geçmesi sağlandı.

---

## Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│  Browser: Galaxy Note 4, phone, tablet or desktop                    │
│  web/index.html · web/style.css · web/dashboard.css · web/app.js     │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ HTTP + WebSocket (same origin)
┌───────────────────────────────▼──────────────────────────────────────┐
│  liquid-deck (single Rust binary, one current-thread Tokio runtime)  │
│                                                                      │
│  axum router                                                         │
│   ├── /                embedded static UI (rust-embed)               │
│   ├── /ws              hello / metrics / config / state / actions    │
│   ├── /api/health      public liveness + client count                │
│   ├── /api/auth        token check                                   │
│   ├── /api/metrics     latest sample (polling fallback)              │
│   ├── /api/actions     action catalog                                │
│   ├── /api/action      authenticated action execution                │
│   ├── /api/config      board layout read / write / reset             │
│   ├── /api/state       toggle + active-board persistence             │
│   ├── /api/audio       mixer snapshot and level changes              │
│   ├── /api/sounds      sound library and clip streaming              │
│   └── /api/obs/test    obs-websocket connection check                │
│                                                                      │
│  metrics sampler ── sysinfo ── CPU, RAM, components, networks        │
│  ping task ──────── TCP connect to LIQUID_DECK_PING_TARGET           │
│  action executor ── xdotool / wtype / playerctl / pactl / PowerShell  │
│                     / osascript / launch commands / scripts / OBS    │
│  deck store ─────── boards.json + state.json (atomic writes)         │
└──────────────────────────────────────────────────────────────────────┘
```

### Backend

| File | Responsibility |
| --- | --- |
| `src/main.rs` | CLI/env configuration, axum routes, WebSocket loop, token auth, rate limiting, security headers, static asset serving, graceful shutdown. |
| `src/metrics.rs` | Adaptive `sysinfo` sampler, 60-point history ring, network rate calculation, CPU temperature, TCP ping task. |
| `src/cpu_temp.rs` | Read-only Zen 4 PawnIO sensor helper and validated, session-local shared-memory reader. |
| `src/startup.rs` | Per-user Windows logon startup, single tray instance, ADB path discovery and CPU helper task launch. |
| `src/actions.rs` | Action enum, validation, platform backends, script confinement, process timeouts, unit tests. |
| `src/deck.rs` | `boards.json` model, defaults, normalisation/validation, atomic persistence, `state.json` toggle store. |
| `src/audio.rs` | Audio output/app mixer via `pactl` on Linux, Core Audio COM on Windows (endpoint switching), `SwitchAudioSource` + AppleScript on macOS. |
| `src/sonar.rs` | Unofficial SteelSeries GG Sonar local HTTP client (Windows): Classic & Streamer modes, Master/Game/Chat/Media/Aux/Mic volume & mute, output/mic switching, ChatMix, and EQ presets. |
| `src/obs.rs` | Minimal obs-websocket v5 client: hello, SHA-256 challenge auth, request/response, allow-listed operations. |
| `src/sounds.rs` | Sound library discovery, path confinement, built-in clips and platform playback. |
| `src/media.rs` | Now-playing snapshot and cover art from GSMTC (Windows), `playerctl` (Linux, following the playing player) or AppleScript (macOS), with idle-aware polling. |
| `web/index.html` | Dashboard markup, board switcher, audio/Sonar page, editor sheet, SVG icon sprite, accessible controls. |
| `web/style.css` | Liquid Glass design system, AMOLED palette, ambient glow, board/editor/mixer sheets, responsive layout. |
| `web/dashboard.css` | CarPlay-style shell: status strip, four-tab dock, now-playing bar, media page, audio/Sonar console, compact cards and short-viewport rules. |
| `web/app.js` | WebSocket client, reconnect/backoff, polling fallback, large hardware readouts, now-playing rendering/actions, configurable boards, action deck, editor, mixer, toasts, lock screen. |
| `web/icon.svg`, `web/icon-*.png`, `web/noise.png` | Embedded icons and grain texture. |
| `web/manifest.webmanifest` | Installable PWA metadata. |
| `integrations/note4-panel.sh` | Optional ADB helper for waking/sleeping a Galaxy Note 4 panel. |

### Metrics flow

1. The sampler refreshes CPU, memory, components and networks with `sysinfo`.
2. Network counters are converted to bytes/second using the elapsed time between samples. Loopback interfaces are ignored.
3. A TCP handshake to `1.1.1.1:443` (configurable) measures latency without requiring root or raw sockets.
4. The latest sample is stored in an `RwLock`; the last 60 samples are kept in a `VecDeque` for the network chart.
5. While at least one WebSocket viewer is connected, a sample is broadcast every `LIQUID_DECK_INTERVAL_MS` (default 2000 ms).
6. With no viewers and no recent HTTP poll, the sampler sleeps for `LIQUID_DECK_IDLE_MS` (default 5000 ms) and **skips all sysinfo refreshes**. An idle deck costs effectively no CPU.
7. The ping task runs every 5 seconds while active and also skips probes when idle.

### Frontend flow

- On load, the UI reads `/api/health`, restores a token from `localStorage` or `?token=`, and verifies it with `/api/auth` when authentication is enabled. It also fetches `/api/config` so the deck is usable before the WebSocket connects.
- It opens `ws://host/ws` (or `wss://` on HTTPS). The first message is `hello`, containing the server version, host, OS, action catalog, current history, the full deck configuration, toggle state and sound library.
- Every `metrics` message updates large CPU/GPU temperature and utilization readouts, compact RAM/network figures, ping, load and uptime. There is no live ring or network chart rendering; history charts are drawn only on demand.
- The shell has three pages — Sistem, Medya and Action Deck — reachable from the dock or by swiping; `/#media` and `/#deck` deep-link straight to them. The now-playing bar on Sistem mirrors the PC media session and opens the Medya page.
- Board tabs switch pages without reloading. Long-press a key (or use the sliders button) to open the editor; edits are staged in a draft and saved with `PUT /api/config`.
- Toggle buttons persist on/off state in `state.json` through `POST /api/state`. Configuration and state changes are broadcast to every connected client.
- If the WebSocket closes, the client reconnects with exponential backoff (450 ms → 10 s, plus jitter) and polls `/api/metrics` every 2 seconds in the meantime.
- Action buttons send an `action` message with a `request_id` and wait for `action_result`; if the WebSocket is unavailable, they fall back to `POST /api/action`.
- A 401 locks the UI behind a token prompt. The token is stored under the `liquid-deck.token` key.

### Native Android client (`android/`)

`android/` contains a Kotlin + Jetpack Compose thin client for the same agent. It is not a second server: the PC still owns telemetry, media and actions, while the APK replaces the browser and adds native keep-screen-on, haptics and DataStore-persisted settings.

- Android **6.0+ (API 23)**, including the Galaxy Note 4.
- Connects directly to `http://<host>:8787` over the LAN or Tailscale; no ADB, reverse tunnel or USB debugging is required. ADB is only an optional helper for screen control or localhost-only hosts.
- Five pages — Sistem, Medya, Ses, Deck and Kota — with board tabs, column spans, toggle state, album art, PC audio-output switching and subscription quota cards.
- WebSocket with exponential-backoff reconnect, plus the `/api/metrics` polling fallback.
- Build: `cd android && ./gradlew :app:assembleDebug`; the APK lands in `android/app/build/outputs/apk/debug/`.
- Full notes, protocol details and limitations: [`android/README.md`](android/README.md).

---

## Requirements

### All platforms

- Rust **1.85 or newer** (stable). Install from [rustup.rs](https://rustup.rs/).
- A C linker/toolchain for your platform (see below).
- `curl` is useful for testing the API, but is not required at runtime.

### Linux

Build dependencies:

```bash
sudo apt update
sudo apt install -y build-essential pkg-config
```

Optional runtime tools, depending on which actions you use:

| Feature | Package / tool |
| --- | --- |
| X11 key and media injection | `xdotool` |
| Wayland key injection | `wtype` |
| Media keys / MPRIS | `playerctl` |
| Volume (PipeWire/PulseAudio) | `pactl` (`pulseaudio-utils`) or `wpctl` (`wireplumber`) |
| Volume (ALSA fallback) | `amixer` (`alsa-utils`) |
| Audio mixer | `pactl` (`pulseaudio-utils`, PipeWire's PulseAudio shim also provides it) |
| Soundboard playback | one of `paplay`, `pw-play`, `ffplay`, `mpv`, `aplay` |
| Open browser/files | `xdg-open` (`xdg-utils`) |
| Terminal action | any of `x-terminal-emulator`, `gnome-terminal`, `konsole`, `xfce4-terminal`, `kitty`, `alacritty`, `foot`, `xterm` |
| OBS WebSocket v5 | OBS Studio 28+ with **Tools → WebSocket Server Settings** enabled |
| Temperature sensors | kernel `hwmon` drivers; `lm-sensors` helps expose them |

Wayland compositors may block synthetic input. `wtype` works on wlroots-based compositors; GNOME/KDE may require additional permissions or extensions.

### Windows

- **Visual Studio Build Tools** with the “Desktop development with C++” workload (MSVC linker).
- PowerShell 5.1+ (built in) for key, media and volume actions.
- Audio output switching needs nothing extra: it uses Core Audio through COM. Per-device volume, mute and the per-app mixer are not available on Windows.
- The core server has no extra runtime dependencies. The panel itself connects over HTTP/WebSocket and needs no ADB; only the optional Note 4 screen-control/reverse-tunnel helpers need ADB. The optional native Zen 4 CPU temperature helper needs an already-installed PawnIO driver and one-time administrator-approved setup.

### macOS

- Xcode Command Line Tools: `xcode-select --install`.
- Grant **Accessibility** permission to the terminal app (or to the `liquid-deck` binary) in **System Settings → Privacy & Security → Accessibility**, otherwise `osascript` key events are ignored.
- Media actions try Apple Music and Spotify via AppleScript.
- The audio mixer uses `SwitchAudioSource` for output switching (`brew install switchaudio-osx`) and AppleScript for level/mute changes.
- Soundboard clips play through `afplay`.

---

## Build

```bash
git clone https://github.com/serkanagdas/liquid-deck.git
cd liquid-deck

# development build
cargo build

# optimised, stripped release binary
cargo build --release
```

The binary is written to:

| Platform | Path |
| --- | --- |
| Linux/macOS | `target/release/liquid-deck` |
| Windows | `target\release\liquid-deck.exe` |

The release profile uses `opt-level = "z"`, LTO, one codegen unit, `panic = "abort"` and symbol stripping to keep the binary small.

### Tests and lints

```bash
cargo fmt --all -- --check
cargo clippy --all-targets --locked -- -D warnings
cargo test --locked
```

`Cargo.lock` is committed, so `--locked` is reproducible.

### Static Linux binary (musl)

```bash
rustup target add x86_64-unknown-linux-musl
sudo apt install -y musl-tools
cargo build --release --locked --target x86_64-unknown-linux-musl
```

The result runs on most x86_64 Linux distributions without a matching glibc.

### Packaged builds

The `packaging/` directory builds the three desktop deliverables into `dist/`.

| Script | Output | Needs |
| --- | --- | --- |
| `packaging/build-windows.sh` | `liquid-deck-<ver>-windows-x86_64.exe` | `cargo-xwin`, `clang`/`lld` |
| `packaging/build-arch.sh` | `liquid-deck-<ver>-1-x86_64.pkg.tar.zst` | `makepkg`, `cargo` |
| `packaging/build-appimage.sh` | `liquid-deck-<ver>-x86_64.AppImage` | `cargo`, `curl` |

```bash
packaging/build-windows.sh      # MSVC target cross-built from Linux
packaging/build-arch.sh         # pacman -U dist/liquid-deck-1.0.0-1-x86_64.pkg.tar.zst
packaging/build-appimage.sh     # ./dist/liquid-deck-1.0.0-x86_64.AppImage
```

The Windows executable links the MSVC runtime statically, so it needs no Visual
C++ redistributable; it lives in the tray and supports `--console`, `--lan` and
`--token`. The Arch package installs the binary, hicolor icons, a desktop entry
and AppStream metadata under `/usr`, with `playerctl` and `nvidia-utils` as
optional dependencies. The AppImage is a single file that runs without FUSE
(`--appimage-extract-and-run` where FUSE is missing). See
[`packaging/README.md`](packaging/README.md) for details.

### Cross-compilation notes

- Linux → Windows and Linux → macOS are not supported by the CI; use the matrix runners.
- The workflow builds `x86_64-unknown-linux-musl`, `x86_64-pc-windows-msvc`, `aarch64-apple-darwin` and `x86_64-apple-darwin`.
- macOS builds are unsigned. On first launch, use **Right-click → Open**, or clear the quarantine flag:

```bash
xattr -d com.apple.quarantine ./liquid-deck
```

- Windows SmartScreen may warn about an unsigned executable; choose **More info → Run anyway**.

---

## Run

```bash
# local only (default)
./target/release/liquid-deck

# reachable from the Note 4 / LAN, with a token
./target/release/liquid-deck --lan --token "$(openssl rand -hex 16)"

# custom port, scripts enabled
./target/release/liquid-deck --lan --port 9000 --token my-secret --scripts ./scripts

# custom board layout + soundboard directory
./target/release/liquid-deck --lan --token my-secret \
  --config ./boards.json --sounds ~/Music/clips
```

The default data directory is `$XDG_CONFIG_HOME/liquid-deck` (usually `~/.config/liquid-deck`) on Linux/macOS and `%APPDATA%\liquid-deck` on Windows. It contains `boards.json`, `state.json` and a `sounds/` folder seeded with three built-in clips on first run. Use `--data <DIR>` to move all three, or `--no-sounds` to disable the soundboard.

Open `http://127.0.0.1:8787/` on the host, or `http://<host-lan-ip>:8787/` from the tablet.

On Windows PowerShell:

```powershell
$env:LIQUID_DECK_TOKEN = "my-secret"
.\liquid-deck.exe --lan
```

On macOS/Linux with a shell:

```bash
LIQUID_DECK_TOKEN=my-secret ./liquid-deck --lan
```

The startup banner prints the local URL, whether authentication is enabled, the scripts and sounds directories, the board layout path, and the sampling/ping configuration.

### Token in the URL

For a browser, the simplest first visit is:

```text
http://192.168.1.50:8787/?token=my-secret
```

`app.js` stores the token in `localStorage` and removes it from the address bar with `history.replaceState`. Later visits do not need the query parameter. If the token is rotated, clear the `liquid-deck.token` key in the browser’s site data or use the lock screen.

---

## Configuration

### Phone-local history and lightweight glass

- **Interactive detail sheets:** the CPU and GPU cards and the bottom network strip open a detail dialog on tap. CPU: temperature, package power, per-thread usage bars, every connected fan header, load average and uptime. GPU: temperature, usage, VRAM, graphics and memory clocks, power with limit, fan and P-state. Network: a throughput chart drawn only while the sheet is open (fed by the existing 2-second stream, no extra sampling), current rates, totals, ping and probe target. Keyboard focus and Enter/Space work; the dialog closes on its button or Escape.
- **Fan speeds:** motherboard fan headers are read from the SuperIO chip by the elevated helper through the signed LpcIO PawnIO module (Nuvoton NCT67xx classic and NCT668x banked families, ITE IT87xx). Header 0 is shown as the CPU fan under the usage number; stopped fans show 0 RPM, unconnected headers are hidden. GPU fan uses NVML's RPM call when the installed driver exposes it and falls back to the percentage when it does not.
- **CPU package power** comes from the MSR energy counter (MSRC001_029B with the MSRC001_0299 unit), computed by the helper over measured sample time; shown in the CPU sheet.
- **Design overhaul (unslop method):** neutral surfaces with hairlines, sentence-case labels, one accent per card (CPU orange, GPU green), 4 px spacing grid, weights 400-500, tabular figures, single Turkish wording. The large numbers and the provenance line stay the only strong elements; no blur or looping animation was added.
- **Distance-first system screen:** CPU and GPU each occupy a main card with large, high-contrast temperature and utilization numbers. The large layout uses roughly 98 px temperature digits on the Note 4's landscape viewport; temperature colors still follow their existing thresholds. RAM is a compact percentage/used-total item in the bottom bar, not a large ring card. Portrait stacks the two hardware cards; landscape puts CPU first on the left, GPU on the right. Live rings and the VRAM fill meter have been removed; sensor sampling, history, startup and automatic phone connection are unchanged.
- The former network card is now a detailed **NVIDIA GPU** card (model, utilization, temperature, VRAM, graphics clock, power/limit and fan). **Download / Upload / TCP Ping** remain in the bottom bar on both dashboard pages. The live network graph has been removed; optional 24-hour history graphs remain available.
- On Windows, NVIDIA telemetry dynamically loads the installed driver's `System32/nvml.dll`, reads GPU index 0 on the existing sampling interval, and makes no GPU queries while the panel is idle. No `nvidia-smi` process, new timer, bundled driver library or additional crate is required. Unsupported individual measurements stay null. Set `LIQUID_DECK_GPU=off` to disable NVML entirely (useful for hybrid laptops where monitoring may keep a discrete GPU awake).
- On Linux the same card is filled from `nvidia-smi` when the NVIDIA driver is present (usage, temperature, VRAM, clocks, power/limit, fan percentage and P-state) or from the `amdgpu` sysfs files otherwise (usage, VRAM, temperature, power and fan RPM/PWM). The CLI is only spawned while a client is actively watching, so an idle deck runs no extra process; `LIQUID_DECK_GPU=off` still disables it.
- Linux fan headers come from `/sys/class/hwmon`: whichever SuperIO driver the kernel loaded (Nuvoton `nct6775`, ITE `it87`, ASUS EC, …) is read through its `fan*_input` and `pwm1` files, cached for one second. No elevated helper or PawnIO module is involved. If no driver is loaded the list is empty, so load one for your board (e.g. `sudo modprobe nct6775`).
- GPU utilization, temperature, VRAM percentage, power and graphics clock are also included in phone-local history without changing or deleting existing records.
- The dashboard has **System / Action Deck** pages, with horizontal swipes or navigation buttons. Large custom decks scroll inside their own panel, not the whole page. Swiping over an action key cancels the action and long-press.
- **Ayarlar** selects **Hafif Cam / Tasarruf** and **Normal / Büyük**, toggles recording and sets a 15/30/60 ms ping-difference alert threshold. Settings belong to each browser, not the server deck configuration.
- Lightweight glass uses static gradients, inset highlights and dark AMOLED surfaces. There is no backdrop blur, continuous animation or extra render loop. Hidden tabs skip metric painting while retaining received samples when Android permits it.
- **24 saat** opens browser-local IndexedDB history: one-minute count/sum/min/max summaries for CPU, CPU temperature, RAM, GPU, network rates, TCP ping and successive TCP-probe differences. The history graph groups these into at most 288 five-minute points and is drawn only when opened or changed. Missing sensors remain missing, not zero.
- Writes normally occur on minute rollover; opening history or hiding/leaving the page also attempts a flush. The in-progress minute can be lost if Android terminates the browser. Records older than 24 hours are removed during writes and excluded from reads. Duplicate timestamps from multiple tabs are ignored transactionally.
- There are no server-side history files or additional sampling requests. Each browser/origin has its own history; viewing on a PC records in that PC's browser, viewing on the Note 4 records on the phone. Clearing site data removes it. Closing/suspending the browser creates gaps; there is no server backfill. JSON export and per-host deletion are available.
- Ping differences use only fresh TCP probes (`ping_ts`), reset after long gaps and rate-limit alert events to one per minute. This is not game/UDP jitter or packet-loss measurement. The bottom bar shows only download/upload/ping; the extra quality row was removed to leave room for deck buttons. Jitter history and the alert border remain, and the probe target is available in the bar's tooltip.
- Browser tests (Microsoft Edge on Windows): `powershell -ExecutionPolicy Bypass -File tests/run-browser-tests.ps1`. These use an isolated temporary browser profile, not the live panel's database.

Command-line flags override environment variables, which override defaults.

| Flag | Environment variable | Default | Description |
| --- | --- | --- | --- |
| `--bind <ADDR>` | `LIQUID_DECK_BIND` | `127.0.0.1` | Bind IP or `IP:PORT`. |
| `--port <PORT>` | `LIQUID_DECK_PORT` | `8787` | Port used when `--bind` does not contain one. |
| `--lan` | — | off | Shortcut for `--bind 0.0.0.0`. |
| `--local` | — | on | Shortcut for `--bind 127.0.0.1`. |
| `--token <TOKEN>` | `LIQUID_DECK_TOKEN` | none | Require a token for metrics, WebSocket and actions. Empty means disabled. |
| `--scripts <DIR>` | `LIQUID_DECK_SCRIPTS` | disabled | Enable `script` actions from this directory. |
| `--config <FILE>` | `LIQUID_DECK_CONFIG` | `<data>/boards.json` | Board layout file. |
| `--data <DIR>` | `LIQUID_DECK_DATA` | platform config dir | Data directory for config, state and sounds. |
| `--sounds <DIR>` | `LIQUID_DECK_SOUNDS` | `<data>/sounds` | Soundboard directory. |
| `--no-sounds` | — | off | Disable the soundboard. |
| `--ping <HOST:PORT>` | `LIQUID_DECK_PING_TARGET` | `1.1.1.1:443` | TCP ping target. A bare host gets `:443`. |
| — | `LIQUID_DECK_INTERVAL_MS` | `2000` | Active sample interval, clamped to 250–10000 ms. |
| — | `LIQUID_DECK_IDLE_MS` | `5000` | Idle sample interval, clamped to 1000–60000 ms. |
| — | `LIQUID_DECK_LAUNCH_<TARGET>` | platform default | Override a launch target with a custom command. |
| — | `LIQUID_DECK_GAME_MODE_ON` | no hook | Shell command run when game mode is enabled. |
| — | `LIQUID_DECK_GAME_MODE_OFF` | no hook | Shell command run when game mode is disabled. |
| `-h`, `--help` | — | — | Show help. |
| `-V`, `--version` | — | — | Show the version. |

Notes:

- `--bind 192.168.1.50:9000` uses port 9000 and ignores `--port`.
- `--bind 192.168.1.50` uses `--port` / `LIQUID_DECK_PORT`.
- `--lan` exposes the server to every interface. Use a token on any network you do not fully trust.
- The server has **no TLS**. Put it behind a reverse proxy if it leaves a trusted LAN.

### Boards, editor and state

The deck is stored in `<data>/boards.json`. On first run the server writes the built-in **Gaming**, **Workstation**, **Media** and **Dev** boards. Limits: 16 boards, 32 buttons per board, 2–8 columns, button width 1–4 columns.

```json
{
  "version": 1,
  "settings": {
    "default_board": "gaming",
    "haptics": true,
    "show_subtitles": true,
    "obs": { "url": "ws://127.0.0.1:4455", "password": "" }
  },
  "boards": [
    {
      "id": "gaming",
      "name": "Gaming",
      "icon": "gamepad",
      "accent": "#ff9f0a",
      "columns": 4,
      "buttons": [
        {
          "id": "mic",
          "label": "Mic Mute",
          "subtitle": "Discord · Ctrl ⇧ M",
          "icon": "mic",
          "active_label": "Muted",
          "active_icon": "mic-off",
          "color": "orange",
          "action": "discord_mute",
          "value": "",
          "arg": "",
          "amount": 5,
          "toggle": true,
          "span": 1
        }
      ]
    }
  ]
}
```

- Open the editor with the sliders button beside the board tabs, or long-press any key. It has **Boards**, **Buttons**, **Integrations** and **JSON** tabs. Changes are staged and saved with `PUT /api/config`.
- `color` / `accent` accept a preset (`blue`, `cyan`, `violet`, `pink`, `green`, `orange`, `yellow`, `red`, `slate`) or `#rrggbb`.
- `icon` accepts a sprite name (for example `mic`, `record`, `speaker`, `globe`) or a short text/emoji glyph.
- A button with `"action": "board"` and a board id in `value` opens a nested board. The UI shows a **Back** pill until you tap a tab.
- `"action": "panel"` with `value` set to `editor`, `settings` or `audio` opens a sheet without leaving the deck.
- `"toggle": true` keeps an on/off state. Toggle state lives in `<data>/state.json` (keyed as `board_id/button_id`) and survives reloads and layout saves.
- Unknown actions, broken board links, invalid URLs, unsafe sound names and non-`ws://` OBS URLs are rejected with a useful error. Labels, colours and widths are normalised instead of failing.
- `POST /api/config/reset` restores the built-in deck and clears all toggle state.

Writes are atomic: the server writes a temporary file, sets mode `0600` on Unix and renames it into place.

### Launch targets

`launch` accepts `terminal`, `browser`, `files`, `calculator` and `editor`. Override any of them:

```bash
LIQUID_DECK_LAUNCH_TERMINAL='kitty --directory ~' \
LIQUID_DECK_LAUNCH_EDITOR='code ~/projects' \
./liquid-deck --lan
```

On Windows PowerShell:

```powershell
$env:LIQUID_DECK_LAUNCH_TERMINAL = "wt.exe"
$env:LIQUID_DECK_LAUNCH_EDITOR = "code.exe"
```

### Game mode hooks

Game mode is a pair of administrator-defined shell commands. The UI toggles the state locally and sends `enabled: true/false`.

```bash
LIQUID_DECK_GAME_MODE_ON='notify-send "Game mode on"; pkill -STOP discord' \
LIQUID_DECK_GAME_MODE_OFF='pkill -CONT discord' \
./liquid-deck --lan
```

Hooks run through the platform shell with an 8-second timeout. They are configuration, not network input: never build them from a request body.

---

## Actions

`GET /api/actions` and the WebSocket `hello` message expose this catalog:

```json
["key","media","volume","mute","launch","script","discord_mute","discord_deafen","game_mode","terminal","url","sound","obs","audio"]
```

`board`, `panel` and `none` are frontend-only configuration values: they never reach the action executor.

| UI key | Request body |
| --- | --- |
| Mic Mute | `{"action":"discord_mute"}` |
| Deafen | `{"action":"discord_deafen"}` |
| Play / Pause | `{"action":"media","command":"play_pause"}` |
| Next Track | `{"action":"media","command":"next"}` |
| Volume Down | `{"action":"volume","direction":"down","step":5}` |
| Volume Up | `{"action":"volume","direction":"up","step":5}` |
| Terminal | `{"action":"terminal"}` |
| Game Mode | `{"action":"game_mode","enabled":true}` |
| Open URL | `{"action":"url","url":"https://example.com"}` |
| Sound clip | `{"action":"sound","name":"click.wav"}` |
| OBS record | `{"action":"obs","op":"record_toggle","target":""}` |
| OBS scene | `{"action":"obs","op":"scene","target":"Main"}` |
| Switch output | `{"action":"audio","op":"output","id":"alsa_output.…"}` |

### `key`

```json
{"action":"key","combo":"ctrl+shift+m"}
```

- Modifiers: `ctrl`/`control`, `shift`, `alt`/`option`, `super`/`meta`/`win`/`cmd`.
- Key: one ASCII letter or digit, or a named key such as `enter`, `escape`, `tab`, `space`, `backspace`, `delete`, `insert`, `home`, `end`, `pageup`, `pagedown`, `up`, `down`, `left`, `right`, `print`, `f1`–`f12`.
- Punctuation and arbitrary text are rejected. The combo is limited to 48 characters and four modifiers.
- Linux: `xdotool` first, then `wtype` (Wayland).
- macOS: `osascript` / System Events. Accessibility permission is required.
- Windows: PowerShell `WScript.Shell.SendKeys`.

### `media`

Accepted commands: `play_pause` (`playpause`, `toggle`), `next`, `previous`, `stop`.

- Linux: the player currently shown on the panel, then `playerctl`, then `xdotool` media keys.
- macOS: Apple Music, then Spotify.
- Windows: `keybd_event` media virtual keys.

### `volume`

```json
{"action":"volume","direction":"up","step":5}
```

Directions: `up`, `down`, `mute`, `toggle`. `step` is clamped to 1–50 and defaults to 5. `up` stops at 100%; PulseAudio/PipeWire over-amplification set by another app is left untouched and still reported by `GET /api/volume`.

- Linux: `pactl`, then `wpctl`, then `amixer`.
- macOS: AppleScript `output volume`.
- Windows: `keybd_event` volume keys. Windows steps in 2% increments, so `step: 5` performs two presses (about 4%).

### `mute`

Alias for `{"action":"volume","direction":"mute"}`.

### `launch`

Targets: `terminal`, `browser`, `files`, `calculator`, `editor`. `terminal` has a dedicated alias:

```json
{"action":"terminal"}
```

### `script`

```json
{"action":"script","name":"morning.sh"}
```

Requirements:

- Start the server with `--scripts <DIR>` / `LIQUID_DECK_SCRIPTS`.
- The name must be a relative path using only letters, digits, `_`, `-`, `.` and `/`.
- `..`, absolute paths and NUL bytes are rejected.
- The resolved path must canonicalize inside the scripts directory.
- The target must be a regular file.
- `.sh` files are run with `sh` if not executable; `.py` files with `python3`; on Windows `.ps1` uses PowerShell, `.bat`/`.cmd` use `cmd.exe`, `.py` uses `python.exe`.
- Other extensions must be executable.
- Output is captured and returned in `message`; successful output is truncated to 1200 characters, aggregated error text to 400. The process timeout is 10 seconds.

### `game_mode`

```json
{"action":"game_mode","enabled":true}
```

Runs `LIQUID_DECK_GAME_MODE_ON` or `LIQUID_DECK_GAME_MODE_OFF` if configured. Without a hook it succeeds with “no hook configured”.

### `discord_mute` / `discord_deafen`

Convenience wrappers for Discord’s default shortcuts `Ctrl+Shift+M` and `Ctrl+Shift+D`. They use the same platform key backend as `key`.

### `url`

```json
{"action":"url","url":"https://discord.com/app"}
```

Only `http://` and `https://` URLs up to 2048 characters are accepted. Whitespace, control characters and every other scheme (`file:`, `javascript:`…) are rejected. The URL opens in the host’s default browser with `xdg-open` (Linux), `open` (macOS) or `cmd /C start` (Windows).

### `sound`

```json
{"action":"sound","name":"click.wav"}
```

- Play clips from the soundboard directory (`--sounds <DIR>` / `LIQUID_DECK_SOUNDS`, default `<data>/sounds`).
- Supported extensions: `wav`, `mp3`, `ogg`, `oga`, `flac`, `m4a`, `aac`, `opus`, `aiff`, `aif`; maximum 32 MB.
- Names may not contain `/`, `\` or `..`, and the resolved path must stay inside the soundboard directory.
- First run seeds `click.wav`, `chime.wav` and `alert.wav`.
- Linux tries `paplay`, `pw-play`, `ffplay`, `mpv`, then `aplay`. macOS uses `afplay`; Windows uses PowerShell’s `MediaPlayer`.

`GET /api/sound?name=…` streams a clip for browser preview; it is authenticated like every other API route.

### `obs`

```json
{"action":"obs","op":"scene","target":"Main"}
```

Each action opens one short-lived obs-websocket v5 session, authenticates with the configured password, sends one request and closes. Only `ws://` is supported directly; for `wss://` put a TLS proxy in front of OBS.

Allowed operations: `scene`, `record_start`, `record_stop`, `record_toggle`, `stream_start`, `stream_stop`, `stream_toggle`, `mute_toggle`, `mute_on`, `mute_off`, `replay_start`, `replay_stop`, `replay_save`, `scene_collection`, `test`. `target` is the scene name or input/source name where relevant.

Configure the server URL and password in **Customize → Integrations**, then use **Test connection**. The password is stored in `boards.json` with the same `0600` permissions as the rest of the file and is never logged.

### `audio`

```json
{"action":"audio","op":"volume","id":"alsa_output.pci-0000_00_1f.3.analog-stereo","value":45}
```

Allowed operations:

| `op` | `id` | `value` |
| --- | --- | --- |
| `output` | sink name | ignored |
| `volume` | sink name, or empty for default | 0–100 |
| `mute` | sink name, or empty for default | ignored |
| `app_volume` | numeric sink-input index | 0–100 |
| `app_mute` | numeric sink-input index | ignored |

Linux uses `pactl` and moves the playing streams onto the new sink, so the switch is audible immediately. Windows enumerates render endpoints through Core Audio and changes the default with `IPolicyConfig`, so output switching works there too; per-device volume, mute and the per-app mixer remain Linux/macOS-only and answer with an explanatory error. macOS uses `SwitchAudioSource` for output switching and AppleScript for volume/mute. The mixer sheet beside the board tabs lists device and application ids that can be pasted into a button.

### `board` / `panel`

These are handled entirely by `app.js` and are never sent to the server:

```json
{"action":"board","value":"media"}
{"action":"panel","value":"audio"}
```

`board` navigates to another board and remembers the previous one for the **Back** pill. `panel` accepts `editor`, `settings` or `audio`.

### Action response

```json
{
  "ok": true,
  "action": "media",
  "message": "Media: play-pause",
  "duration_ms": 12
}
```

Failures return `ok: false` with a human-readable `message`. Over WebSocket the same object is wrapped:

```json
{
  "type": "action_result",
  "request_id": "6f1c…",
  "ok": true,
  "action": "volume",
  "message": "Volume up 5%",
  "duration_ms": 8
}
```

---

## HTTP and WebSocket API

All JSON endpoints return `application/json`. Static files are served from the embedded `web/` directory with ETags and a strict Content-Security-Policy.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/` | public | Dashboard UI. |
| `GET` | `/api/health` | public | Liveness, version, host, OS, client count, feature flags. |
| `GET` | `/api/auth` | token | Validate a token. |
| `GET` | `/api/metrics` | token | Latest metrics sample, with `"type":"metrics"`. |
| `GET` | `/api/actions` | public | Action catalog. |
| `POST` | `/api/action` | token | Execute one action. |
| `GET` | `/api/config` | token | Deck layout, toggle state and sound library. |
| `PUT` | `/api/config` | token | Validate, normalise, persist and broadcast a new layout. |
| `POST` | `/api/config/reset` | token | Restore the built-in deck and clear toggle state. |
| `POST` | `/api/state` | token | Set one toggle, or the active board. |
| `GET` | `/api/audio` | token | Mixer snapshot (outputs + applications). |
| `POST` | `/api/audio` | token | Change output, volume or mute. |
| `GET` | `/api/sonar` | token | SteelSeries GG Sonar snapshot (channels, outputs/inputs, ChatMix, active EQ presets, Classic/Streamer mode). |
| `POST` | `/api/sonar` | token | Control Sonar volume, mute, output/mic routing, ChatMix, EQ preset or Classic/Streamer mode. |
| `GET` | `/api/sonar/presets` | token | List SteelSeries Sonar EQ presets (optionally filtered by `?channel=`). |
| `GET` | `/api/volume` | token | Default-output level and mute state (unclamped, for the media page). |
| `GET` | `/api/sounds` | token | Soundboard library. |
| `GET` | `/api/sound?name=…` | token | Stream one clip. |
| `GET` | `/api/media/art?v=…` | token | Cover art for the current media session (immutable per version). |
| `POST` | `/api/obs/test` | token | Test an obs-websocket connection. |
| `GET` | `/ws` | token | WebSocket telemetry, deck events and action channel. |

Authentication accepts either:

```http
x-liquid-token: my-secret
```

or:

```http
Authorization: Bearer my-secret
```

or `?token=my-secret` for browser WebSocket handshakes. The token is compared in constant time. When no token is configured, everything is open — fine for `127.0.0.1`, not for a LAN.

### `GET /api/health`

```json
{
  "auth_required": false,
  "clients": 1,
  "host": "desk",
  "ok": true,
  "os": "Linux (Ubuntu 24.04)",
  "sample_ms": 2000,
  "scripts": false,
  "uptime": 268939,
  "version": "1.0.0"
}
```

### `GET /api/metrics`

```json
{
  "type": "metrics",
  "ts": 1793158989275,
  "cpu": 35.29,
  "cpu_cores": 4,
  "ram_used": 9899712512,
  "ram_total": 16703565824,
  "ram_pct": 59.27,
  "temp": 70.0,
  "net_rx": 546.2,
  "net_tx": 1061.2,
  "net_rx_total": 707817633,
  "net_tx_total": 384605458,
  "ping": 7.3,
  "uptime": 268939,
  "load": [9.09, 6.94, 5.54],
  "host": "desk",
  "os": "Linux (Ubuntu 24.04)",
  "iface": "eth0",
  "media": {
    "app": "Spotify",
    "title": "Windowlicker",
    "artist": "Aphex Twin",
    "album": "Windowlicker",
    "playing": true,
    "pos_ms": 61230,
    "dur_ms": 366000,
    "can_seek": true,
    "art_version": 3
  }
}
```

`temp` and `ping` may be `null`; `media` is `null` when no player has a session. When `art_version` is non-zero, `GET /api/media/art?v=<art_version>` returns the cover with a week-long immutable cache. A request during the first ~250 ms after startup returns HTTP 503 with `{"ok":false,"error":"warming_up"}`.

### `POST /api/action`

```bash
curl -sS http://127.0.0.1:8787/api/action \
  -H 'content-type: application/json' \
  -H 'x-liquid-token: my-secret' \
  -d '{"action":"media","command":"play_pause"}'
```

Rate limit: 25 actions per second across HTTP and WebSocket. Excess requests receive HTTP 429 or an `action_result` with `ok: false`.

### Deck configuration API

```bash
# read the layout, toggle state and sound library
curl -sS http://127.0.0.1:8787/api/config

# save an edited layout from a file
curl -sS -X PUT http://127.0.0.1:8787/api/config \
  -H 'content-type: application/json' \
  -H 'x-liquid-token: my-secret' \
  --data-binary @boards.json

# reset to the built-in deck
curl -sS -X POST http://127.0.0.1:8787/api/config/reset \
  -H 'x-liquid-token: my-secret'
```

`PUT` returns `200` with the normalised config, the pruned state and the sound list, or `400` with `{"ok":false,"message":"…"}` when validation fails. The server rejects structural problems (unknown action, missing board target, invalid URL) and clamps cosmetic values (labels, colours, columns, spans). A successful save updates the executor’s OBS credentials and broadcasts `{"type":"config",…}` to every client.

Toggle and active-board state:

```bash
curl -sS -X POST http://127.0.0.1:8787/api/state \
  -H 'content-type: application/json' \
  -d '{"board":"gaming","button":"mic","active":true}'

curl -sS -X POST http://127.0.0.1:8787/api/state \
  -H 'content-type: application/json' \
  -d '{"active_board":"media"}'
```

State is keyed per board, so the same button id on two boards keeps independent on/off values. Saving a new layout prunes state for deleted boards and buttons.

### Audio and sounds API

```bash
curl -sS http://127.0.0.1:8787/api/audio

curl -sS -X POST http://127.0.0.1:8787/api/audio \
  -H 'content-type: application/json' \
  -d '{"op":"volume","id":"alsa_output.…","value":45}'

curl -sS http://127.0.0.1:8787/api/sounds
curl -sS 'http://127.0.0.1:8787/api/sound?name=click.wav' --output click.wav
```

`GET /api/audio` returns `{supported, backend, devices, apps, supports_volume, message}`. `devices` contains `{id, description, volume, muted, is_default}`; `apps` contains `{id, app, title, volume, muted}`. `supports_volume` is `true` only on the `pactl` backend, because Windows lists endpoints without reading their levels. When the backend is unavailable, `supported` is `false` and `message` explains what to install.

`POST /api/audio` accepts `op` = `output`, `volume`, `mute`, `app_volume` or `app_mute`, plus `id` and an optional `value` (0–100).

`POST /api/obs/test` accepts `{ "url": "ws://127.0.0.1:4455", "password": "…" }` and returns `{ok, message}` without saving the settings.

### WebSocket protocol

Connect to `/ws` (or `/wss` behind TLS). The server sends `hello` immediately:

```json
{
  "type": "hello",
  "version": "1.0.0",
  "host": "desk",
  "os": "Linux (Ubuntu 24.04)",
  "interval_ms": 2000,
  "history": [{"t": 1793158988000, "rx": 12.4, "tx": 3.1, "cpu": 8.2, "ram": 51.0}],
  "metrics": {"ts": 1793158989000, "cpu": 8.4},
  "actions": ["key", "media", "volume"],
  "auth_required": true,
  "scripts": false,
  "sounds_enabled": true,
  "sounds": [{"name": "click.wav", "size": 3130}],
  "config": {"version": 1, "settings": {}, "boards": []},
  "state": {"toggles": {"gaming/mic": true}, "active_board": "gaming", "updated_at": 1793158989}
}
```

Then:

| Direction | Message |
| --- | --- |
| server → client | `{"type":"metrics","ts":…,"cpu":…,…}` every active sample. |
| server → client | `{"type":"config","config":{…},"state":{…}}` when any client saves or resets the layout. |
| server → client | `{"type":"deck_state","state":{…}}` when a toggle or active board changes. |
| client → server | `{"type":"ping","t":1793158989000}`. |
| server → client | `{"type":"pong","t":1793158989000}`. |
| client → server | `{"type":"action","request_id":"abc","action":"volume","direction":"up","step":5}`. |
| server → client | `{"type":"action_result","request_id":"abc","ok":true,…}`. |
| server → client | `{"type":"error","message":"Invalid JSON payload."}`. |

The server also sends a WebSocket Ping frame every 25 seconds and answers client Ping frames with Pong frames. Browsers do not expose WebSocket Ping frames to JavaScript, which is why the app-level `ping`/`pong` pair exists for RTT display.

### Reverse proxy

The UI uses relative URLs, so it works behind a proxy on any path/host. Preserve the upgrade headers:

```nginx
location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 3600s;
}
```

When the page is served over HTTPS, `app.js` automatically uses `wss://`.

---

## Galaxy Note 4 panel (LAN or optional ADB)

The Galaxy Note 4 (SM-N910C, 1440 × 2560 AMOLED, Android 10) makes an excellent dedicated panel: the UI is designed for its portrait resolution, the true-black background suits AMOLED, and the native Android app turns it into the panel.

The normal setup is a direct LAN (or Tailscale) connection. ADB is optional and deliberately limited to two cases: screen wake/sleep commands, or a server that cannot expose a LAN port and therefore binds only to `127.0.0.1`. The dashboard, the APK and the web UI never require ADB.

```text
┌────────────────────┐        Wi-Fi / Tailscale         ┌────────────────────┐
│  Galaxy Note 4      │  HTTP :8787 + WebSocket          │  Host (Linux/Win/  │
│  Robin APK / Chrome │ ───────────────────────────────► │  macOS)            │
│  dashboard + deck   │ ◄─────────────────────────────── │  liquid-deck       │
└────────────────────┘                                  └────────────────────┘

Optional, not part of the panel connection:
  ADB :5555  ──►  screen wake/sleep or adb reverse for a localhost-only host
```

### 0. Direct LAN connection (recommended, no ADB)

Start the server on an interface the phone can reach, allow TCP 8787 on the host firewall, and enter the host's LAN (or Tailscale) address in the Android app. Nothing else is needed: no USB cable, no Wi-Fi ADB, no `adb reverse`, and port 5555 stays closed.

```bash
# Host: bind every LAN interface and protect the panel with a token
liquid-deck --lan --token "change-me"

# Linux (UFW): allow only the local subnet
sudo ufw allow from 192.168.1.0/24 to any port 8787 proto tcp comment 'Robin panel'

# Windows (elevated PowerShell): private networks only
New-NetFirewallRule -DisplayName "Robin panel" -Direction Inbound `
  -Protocol TCP -LocalPort 8787 -Action Allow -Profile Private
```

Then, in the APK: server address `192.168.1.50:8787` (the host's address) and the token, if configured. The app probes `/api/health` and `/api/auth`, then opens `/ws`. From a phone browser, the same panel is at `http://192.168.1.50:8787/`.

Use `ip addr` (Linux), `ipconfig` (Windows) or `ifconfig` (macOS) to find the host address. For Tailscale, use the host's `100.x.y.z` address and allow the port in the tailnet ACL.

`0.0.0.0` is a **bind** address, not a destination: never type it into the APK or a browser. On the phone, `127.0.0.1` means the phone itself, so it only works when an ADB reverse tunnel is active (see below). Also check that both devices are on the same VLAN and that router client isolation is off.

### 1. One-time ADB setup (optional, limited)

> **ADB is a fallback, not the normal transport.** It requires developer options on the phone, a TCP ADB daemon and a trusted network. `adb tcpip 5555` is lost on every phone reboot, and `adb reverse` lives only as long as that ADB server/connection; an ADB restart, a Wi-Fi drop or a PC reboot removes the tunnel and it has to be re-created. ADB port 5555 is highly privileged, so never expose it outside a trusted LAN or an ACL-protected tailnet. If the host has a reachable LAN address, use [section 0](#0-direct-lan-connection-recommended-no-adb) instead.

On the Note 4:

1. Open **Settings → About phone** and tap **Build number** seven times.
2. Open **Developer options** and enable **USB debugging**.
3. Connect USB, run `adb devices` on the host, and accept the RSA fingerprint prompt on the tablet.

```bash
adb devices
# List of devices attached
# 0123456789abcdef    device
```

Then switch the daemon to TCP mode (Android 10 does not have the Android 11 “Wireless debugging” pairing UI):

```bash
adb tcpip 5555

# Find the tablet's Wi-Fi address (while still on USB):
adb shell ip addr show wlan0
# or
adb shell ifconfig wlan0

# Unplug USB and connect over Wi-Fi:
adb connect 192.168.1.101:5555
adb devices
```

Give the tablet a DHCP reservation, or use its Tailscale address:

```bash
adb connect 100.91.171.96:5555
```

Notes:

- `adb tcpip 5555` resets after a reboot. For a permanently unwired panel, either keep USB connected, re-run `adb tcpip` after each boot, or use a root/Tasker boot script. A USB connection also charges the tablet.
- ADB port 5555 is powerful. Keep it on a trusted LAN or a Tailscale tailnet with ACLs. Never expose it to the public internet. `adb usb` disables TCP mode.
- If `adb devices` shows `unauthorized`, revoke USB debugging authorizations on the tablet and reconnect. If it shows `offline`, run `adb kill-server`, then `adb connect` again.
- Multiple ADB versions can conflict on port 5037. Use one platform-tools installation, or set `ANDROID_ADB_SERVER_PORT`.

### 2. Screen control commands

| Goal | Command |
| --- | --- |
| Wake | `adb -s 192.168.1.101:5555 shell input keyevent KEYCODE_WAKEUP` |
| Dismiss keyguard | `adb -s 192.168.1.101:5555 shell wm dismiss-keyguard` |
| Sleep | `adb -s 192.168.1.101:5555 shell input keyevent KEYCODE_SLEEP` |
| Screen state | `adb -s 192.168.1.101:5555 shell dumpsys power \| grep -E 'mWakefulness\|Display Power'` |
| Stay on while charging | `adb -s 192.168.1.101:5555 shell svc power stayon true` |
| Normal timeout | `adb -s 192.168.1.101:5555 shell svc power stayon false` |
| Disable timeout entirely | `adb -s 192.168.1.101:5555 shell settings put system screen_off_timeout 2147483647` |
| Restore 30 s timeout | `adb -s 192.168.1.101:5555 shell settings put system screen_off_timeout 30000` |
| Set brightness (0–255) | `adb -s 192.168.1.101:5555 shell settings put system screen_brightness 80` |
| Lock portrait | `adb -s 192.168.1.101:5555 shell settings put system accelerometer_rotation 0` |
| Rotate to portrait | `adb -s 192.168.1.101:5555 shell settings put system user_rotation 0` |
| Immersive fullscreen | `adb -s 192.168.1.101:5555 shell settings put global policy_control immersive.full=*` |
| Restore system bars | `adb -s 192.168.1.101:5555 shell settings put global policy_control null*` |
| Open the dashboard | `adb -s 192.168.1.101:5555 shell am start -a android.intent.action.VIEW -d "http://192.168.1.50:8787/" com.android.chrome` |
| Open without forcing Chrome | `adb -s 192.168.1.101:5555 shell am start -a android.intent.action.VIEW -d "http://192.168.1.50:8787/"` |

`svc power stayon true` only keeps the screen on **while charging**. For a 24/7 wall panel, leave the tablet on USB power, or use the lifecycle/schedule recipes below and let it sleep when unused.

### 3. Helper script

[`integrations/note4-panel.sh`](integrations/note4-panel.sh) wraps the common commands:

```bash
chmod +x integrations/note4-panel.sh

# status is read-only
ADB_TARGET=192.168.1.101:5555 ./integrations/note4-panel.sh status

# wake, dismiss keyguard, open the dashboard
ADB_TARGET=192.168.1.101:5555 \
DECK_URL=http://192.168.1.50:8787/ \
./integrations/note4-panel.sh wake

# sleep
ADB_TARGET=192.168.1.101:5555 ./integrations/note4-panel.sh sleep

# keep the screen on while charging
ADB_TARGET=192.168.1.101:5555 ./integrations/note4-panel.sh stayon
```

`DECK_URL` must be the **host’s** LAN or Tailscale address, not `127.0.0.1` — the URL is opened by the tablet. Start Liquid Deck with `--lan` and a token, then include the token on the first launch:

```text
http://192.168.1.50:8787/?token=my-secret
```

`watch` mode polls `/api/health` and wakes the tablet when `clients` is above zero, then sleeps it after `IDLE_SECS` with no clients:

```bash
ADB_TARGET=192.168.1.101:5555 \
DECK_URL=http://192.168.1.50:8787/ \
IDLE_SECS=120 \
./integrations/note4-panel.sh watch
```

A caveat: a browser can keep its WebSocket open while the tablet screen is off, so `clients` may stay above zero. For unattended panels, the lifecycle hooks and scheduled sleep below are more reliable.

### 4. Recommended: server lifecycle hooks

Wake the panel when the server starts, and sleep it when the server stops.

**Linux systemd**

`/etc/systemd/system/liquid-deck.service`:

```ini
[Unit]
Description=Liquid Deck hardware dashboard
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=deck
WorkingDirectory=/opt/liquid-deck
EnvironmentFile=/etc/liquid-deck.env
Environment=PATH=/usr/local/bin:/usr/bin:/bin
ExecStart=/opt/liquid-deck/liquid-deck --lan
ExecStartPost=/bin/sh -c 'sleep 2; /opt/liquid-deck/integrations/note4-panel.sh wake'
ExecStopPost=/opt/liquid-deck/integrations/note4-panel.sh sleep
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

`/etc/liquid-deck.env`:

```bash
LIQUID_DECK_TOKEN=replace-with-a-long-random-token
LIQUID_DECK_SCRIPTS=/opt/liquid-deck/scripts
ADB_TARGET=192.168.1.101:5555
DECK_URL=http://192.168.1.50:8787/
```

Then:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now liquid-deck
journalctl -u liquid-deck -f
```

The `sleep 2` in `ExecStartPost` gives the listener time to bind before the tablet opens the URL. If the tablet is slow to reconnect after boot, increase it to 5 seconds.

**macOS launchd**

Use a small wrapper so the panel sleeps when the process exits:

```bash
#!/bin/sh
/opt/liquid-deck/integrations/note4-panel.sh wake
trap '/opt/liquid-deck/integrations/note4-panel.sh sleep' EXIT INT TERM
/opt/liquid-deck/liquid-deck --lan
```

Save as `/opt/liquid-deck/run-deck.sh`, then reference it from a `LaunchAgent` or `LaunchDaemon` with `RunAtLoad` and `KeepAlive`. Put the token in the wrapper’s environment or in a protected `EnvironmentVariables` dictionary in the plist.

**Windows Task Scheduler / PowerShell**

```powershell
$target = "192.168.1.101:5555"
$deck   = "http://192.168.1.50:8787/"

& adb connect $target
& adb -s $target shell input keyevent KEYCODE_WAKEUP
& adb -s $target shell wm dismiss-keyguard
& adb -s $target shell am start -a android.intent.action.VIEW -d $deck com.android.chrome

try {
    $env:LIQUID_DECK_TOKEN = "replace-with-a-long-random-token"
    Start-Process -FilePath "C:\liquid-deck\liquid-deck.exe" `
        -ArgumentList "--lan" -WindowStyle Hidden -Wait
} finally {
    & adb -s $target shell input keyevent KEYCODE_SLEEP
}
```

Create a Task Scheduler task at logon with “Run whether user is logged on or not” and the PowerShell script as the action. Run the task once manually to verify.

### 5. Scheduled wake/sleep

If the panel should follow a daily rhythm rather than the server lifecycle, use cron (Linux/macOS) or Task Scheduler (Windows):

```cron
# Wake at 07:00, sleep at 23:00
0 7  * * * ADB_TARGET=192.168.1.101:5555 DECK_URL=http://192.168.1.50:8787/ /opt/liquid-deck/integrations/note4-panel.sh wake
0 23 * * * ADB_TARGET=192.168.1.101:5555 /opt/liquid-deck/integrations/note4-panel.sh sleep
```

Cron does not inherit your shell environment; set `ADB_BIN`, `ADB_TARGET`, `DECK_URL` and `PATH` inline or in the crontab.

### 6. Kiosk and burn-in tips

- Install the dashboard as a PWA: Chrome menu → **Add to Home screen** / **Install app**. The manifest uses `display: standalone` and a black theme.
- Hide the status and navigation bars with `policy_control immersive.full=*`; restore with `null*`.
- Lock portrait for the 1440 × 2560 layout.
- Lower brightness for a dark room; the UI is already AMOLED black.
- Let the screen sleep when unused. Static bright elements are the main burn-in risk; the ambient orbs are dim and animated slowly.
- `locksettings set-disabled true` can remove the lock screen for a dedicated panel. This weakens physical security; re-enable it with `locksettings set-disabled false`.
- If Chrome feels sluggish on the Note 4’s GPU, keep the default **Performance** tier (bolt pill in the top bar), enable **Developer options → Remove animations** (the CSS respects `prefers-reduced-motion`) and close background apps. Liquid Glass is opt-in because real backdrop blur is the most expensive effect; the stylesheet also handles `prefers-reduced-transparency` and browsers without `backdrop-filter`.
- Keep the tablet on USB power for 24/7 use. Old Note 4 batteries dislike being held at 100% and heat; check `dumpsys battery` and avoid direct sunlight.

---

## Deployment

### Linux

The systemd unit above is the recommended setup. For a rootless user service, put the unit in `~/.config/systemd/user/` and use `systemctl --user enable --now liquid-deck`; make sure the user’s ADB keys are in `~/.android/adbkey`.

### Linux tray (source builds)

Linux desktop sessions now expose a StatusNotifierItem tray menu: **Paneli Aç**,
**Oturum açılışında başlat**, and **Çıkış**. KDE supports this natively; GNOME
needs an AppIndicator/StatusNotifier extension. Without a tray host the server
continues running. Use `--no-tray` for services or headless sessions.

For a per-user installation, build with `cargo build --release`, then run
`bash packaging/install-linux-user.sh`. Open **Liquid Deck** from the application
menu, or run `~/.local/bin/liquid-deck`. The launcher opens the browser and keeps
the server in the tray; another launch opens the existing panel. No sudo is
required. The autostart checkbox is initially off and writes a private
`~/.config/autostart/liquid-deck.desktop` file when enabled.

Linux tray support is included starting with v1.0.1.

### Windows

- Run the release `.exe` from a terminal, or create a shortcut with `--lan --token ...`.
- **Automatic startup:** the tray's **Windows ile Başlat** checkbox or `liquid-deck.exe --enable-startup` registers this exact executable and its arguments in this user's `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`. No elevation is required. `--disable-startup` removes only Liquid Deck's entry. This starts at **user logon**, not before login. Moving/deleting the executable requires re-enabling startup from its new location. Only one tray instance is allowed per interactive session.
- **Normal LAN setup (no ADB):** start with `--lan --token ...`, allow TCP 8787 on private networks, and enter the host's LAN address in the Android app. Opening the APK then connects directly; ADB, `adb reverse` and port 5555 are not involved. Use the ADB path below only for a localhost-only bind or for remote screen wake/sleep.
- **Automatic Note 4 connection (optional ADB path):** each normal tray launch waits until the server listener is ready, then attempts ADB connection/reverse and wakes the phone. Set `LIQUID_DECK_AUTO_CONNECT=off` to skip this entirely on a LAN-only machine. It no longer opens a browser or app on the phone; open the Android app yourself and it connects to the server. Network boot delays are covered by five attempts (delays 0/5/10/20/40 seconds, each attempt limited to 20 seconds). Success stops all retries; after failure, use **Note 4’e Bağlan** to retry manually. Automatic failures never open blocking error dialogs. The tray tooltip shows connection status. ADB is resolved from PATH, Android SDK locations and WinGet Platform-Tools even when the startup PATH is incomplete. `LIQUID_DECK_ADB` can specify an absolute ADB path and `LIQUID_DECK_ADB_TARGET` overrides the phone address. This cannot enable Wi-Fi ADB on a phone whose ADB daemon is disabled after its own reboot; that still requires the phone's debugging setup.
- **Optional Ryzen CPU temperature:** on this Zen 4 Raphael machine, a tiny read-only helper uses the already-installed PawnIO driver and an unmodified, signed AMD module from LibreHardwareMonitor v0.9.6. No new driver, fan controller, .NET monitor or HTTP service is installed. The helper reads only the fixed CPU temperature register, cooperates with FanControl's PCI mutex, and shares the latest value through session-local shared memory (no temperature cache/log files). CPU readings older than 8 seconds, partial writes and invalid/missing readings are rejected. The card now shows a CPU sensor only, never the hottest GPU/disk temperature.
- Install that helper **once with UAC approval** by running `integrations/install-cpu-sensor.ps1 -SourceExe <absolute-release-exe-path>` as administrator. It copies the helper executable into administrator-owned `Program Files\Liquid Deck Sensors` with a read/execute-only Users ACL and creates the demand-start, highest-privilege task **Liquid Deck CPU Sensor** for the current interactive user. The main tray remains unelevated, starts the helper task once after becoming ready, and owns a mutex lease; quitting/crashing the tray ends the helper too. The elevated helper does not serve the panel, execute deck actions or accept commands. Other CPU models currently use CPU-labelled sysinfo sensors if available, otherwise report missing. The native reader is deliberately restricted to AMD family 19h/model 61h (Zen 4 Raphael).
- Windows now starts in the system tray by default, with no console window in release builds. Double-click the tray icon to open the panel; right-click for **Paneli Aç**, **Note 4’e Bağlan** and **Çıkış**. Use `--console` for terminal-only operation and diagnostic output.
- The tray uses the native blocking Windows message loop: no GUI framework, animations, periodic connection checks or additional telemetry timers. The existing single-thread Tokio server runs on one background thread.
- **Note 4’e Bağlan** is the manual form of the optional ADB path: it retries the same connection/reverse/wake sequence; neither path launches a browser or app on the phone. ADB can be on `PATH`, in Android SDK/WinGet locations, or supplied with `LIQUID_DECK_ADB`. The default phone is `192.168.1.101:5555`; override it with `LIQUID_DECK_ADB_TARGET`. Double-clicking the EXE still binds only to localhost by default, which is the one case that needs ADB reverse; `--lan` plus the LAN address in the APK avoids ADB completely.
- Prefer the built-in **Windows ile Başlat** checkbox for normal logon startup; Task Scheduler/PowerShell wrappers above are optional custom deployment examples, not required for the tray app.
- To run as a service, use [NSSM](https://nssm.cc/) or a Windows service wrapper. Keep the token in the service environment, not in a world-readable script.
- Add a firewall rule for TCP 8787 only on private networks:

```powershell
New-NetFirewallRule -DisplayName "Liquid Deck" -Direction Inbound `
  -Protocol TCP -LocalPort 8787 -Profile Private -Action Allow
```

### macOS

- Run from Terminal, or create a `LaunchAgent` for login startup.
- Grant Accessibility permission to the app that launches `liquid-deck` if you use key/media actions.
- For remote access, bind to the Tailscale interface or use a reverse proxy; do not expose the raw HTTP port.

### Reverse proxy / HTTPS

Liquid Deck speaks plain HTTP. If you need HTTPS, terminate TLS at Caddy, nginx, Traefik or Tailscale Serve/Funnel. Preserve WebSocket upgrade headers and a long read timeout. The frontend automatically switches to `wss://` when the page is HTTPS.

Example Caddyfile:

```caddy
deck.example.ts.net {
    reverse_proxy 127.0.0.1:8787
}
```

---

## Security

Liquid Deck can type keys, change volume, launch programs and run configured scripts. Treat it as a remote-control service.

- **Default to localhost.** The default bind is `127.0.0.1:8787`. Use `--lan` only when you need the tablet to reach it.
- **Use a token on any LAN.** `--token` / `LIQUID_DECK_TOKEN` protects metrics, actions, the deck configuration/state API, audio, sounds, OBS tests and `/ws`. Static UI files and `/api/health` remain public so the lock screen can load.
- **Deck editing is remote code configuration.** Anyone with the token can define URL launchers, scripts, sound names and OBS operations. Treat the token as admin access, not as a viewer password.
- **Sound paths are confined.** Sound names reject separators and `..`, and the canonical path must stay inside the soundboard directory. Only audio extensions are listed or played.
- **OBS credentials stay local.** The password is stored in `boards.json` (mode `0600` on Unix) and sent only to the configured `ws://` endpoint.
- **Tokens are compared in constant time.** They can be supplied via `x-liquid-token`, `Authorization: Bearer`, or `?token=` (needed for browser WebSocket handshakes).
- **The URL token is stored and stripped.** `app.js` writes it to `localStorage` and removes it from the address bar. Avoid pasting tokens into shared screenshots or shell history; rotate if leaked.
- **No TLS.** Use a trusted LAN, Tailscale, or a reverse proxy. A token over plain HTTP can be observed by anyone on the path.
- **Action allow-list.** The network can only request the actions in `ACTION_CATALOG`. It cannot send arbitrary shell commands.
- **Script confinement.** Script names are validated and canonicalized inside `--scripts`. Symlinks that escape the directory are rejected. Scripts still run with the server user’s privileges; use a dedicated low-privilege account.
- **Configuration hooks are trusted.** `LIQUID_DECK_LAUNCH_*` and `LIQUID_DECK_GAME_MODE_*` are administrator-controlled and run through the platform shell. Never derive them from request data.
- **Rate limiting.** 25 actions/second across HTTP and WebSocket; excess requests get 429 or `ok: false`.
- **CSP and headers.** `default-src 'self'`, no framing, `nosniff`, no referrer, restricted permissions policy. The UI uses no external scripts, fonts or images.
- **ADB is powerful.** Port 5555 grants shell access to the tablet. Keep it on a trusted network or Tailscale ACL, and disable TCP mode with `adb usb` when not needed.
- **Run as a non-root user.** Root is not required for metrics or the normal actions. Linux key injection works as the desktop user; macOS needs Accessibility permission; Windows needs an interactive desktop session for `SendKeys`/`keybd_event`.

---

## CI and release artifacts

[`.github/workflows/build.yml`](.github/workflows/build.yml) runs on pushes, pull requests and `v*` tags.

1. **`test`** — `cargo fmt --check`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked` on Ubuntu.
2. **`build`** — a matrix of:
   - `x86_64-unknown-linux-musl` → `liquid-deck-linux-x86_64` + `LiquidDeck-x86_64.AppImage`
   - `x86_64-pc-windows-msvc` → `liquid-deck-windows-x86_64.exe`
   - `aarch64-apple-darwin` → `liquid-deck-macos-arm64`
   - `x86_64-apple-darwin` → `liquid-deck-macos-x86_64`
3. **`release`** — on a `v*` tag, downloads all artifacts and publishes a GitHub Release with generated notes.

Artifacts are uploaded per platform and compressed. To cut a release:

```bash
git tag v1.0.0
git push origin v1.0.0
```

The AppImage is built with the official `appimagetool` continuous AppImage and `--appimage-extract-and-run`, so it works on runners without FUSE.

---

## Performance

Measured on the reference Linux x86_64 build in a container, with the release profile:

| Metric | Value |
| --- | --- |
| Release binary | **2.0 MB** (static musl) |
| RSS, no viewers | **~2.9 MiB** |
| RSS, one live WebSocket viewer | **~3.1 MiB** |
| CPU, idle | effectively **0%** (`ps` reports 0.0) |
| Active sample interval | 2000 ms |
| Idle sample interval | 5000 ms |
| Network history | 60 points |

The browser’s memory is separate and depends on Chrome/WebView. The backend uses a single-threaded Tokio runtime and no TLS stack; that is deliberate. If you need TLS, terminate it at a proxy.

The idle sampler skips `sysinfo` refreshes entirely, and the ping task skips probes when no viewer is active. The first metrics request may return `warming_up` for about 250 ms while CPU counters settle.

### Frontend: Performance vs Liquid Glass

The stylesheet ships in **Performance mode** by default, which is designed for old mobile GPUs such as the Galaxy Note 4’s Mali-T760 at 1440 × 2560:

- **Faux glass** instead of `backdrop-filter: blur()`: a translucent dark fill (`rgba(18, 20, 26, 0.78)`), a 1px `rgba(255, 255, 255, 0.08)` border and an inset specular highlight. Zero per-frame blur work across cards, keys, pills, sheets and toasts.
- **Static ambient glow**: the four orbs are plain radial gradients with no `drift-*` animations and no promoted layers, so the background paints once.
- **No noise overlay**: the `mix-blend-mode` grain layer is hidden to avoid an extra full-viewport composite.
- **Cheap shadows**: large blur radii were replaced with `--shadow-card`, `--shadow-key`, `--shadow-bar` and `--shadow-panel` tokens.
- **Compositor-only press feedback**: keys use `transform: translateZ(0) scale(0.96)` and transition only `transform`, `border-color` and `opacity`; no layout, no `background`/`box-shadow` animation.
- **Incremental DOM**: the deck grid, board tabs, numeric telemetry readouts and key toggles are only touched when their value actually changes. History chart paths are generated only on explicit history interaction.

Tap the bolt pill in the top bar (or open `/?fx=full`) to enable **Liquid Glass** with real blur and the slow ambient drift. The choice is stored in `localStorage` under `liquid-deck-fx`. `prefers-reduced-transparency` and `prefers-reduced-motion` still force the cheap path, and browsers without `backdrop-filter` fall back to opaque panels.

---

## Troubleshooting

### The server starts but the dashboard is blank

- Check `http://127.0.0.1:8787/api/health` with `curl`.
- Open the browser devtools console. A CSP error means a proxy is injecting scripts; keep the page same-origin.
- If the page loads but metrics stay at `--`, the WebSocket may be blocked. Check the connection pill: `Live`, `Polling` or `Offline`. A proxy must forward `Upgrade` and `Connection`.

### `cannot bind 0.0.0.0:8787`

Another process owns the port. Find it with `ss -ltnp | grep 8787` (Linux), `lsof -i :8787` (macOS), or `Get-NetTCPConnection -LocalPort 8787` (Windows), or start with `--port 9000`.

### The tablet cannot reach the host

- Start with `--lan`, not the default localhost bind.
- Allow TCP 8787 through the host firewall (on Linux, `sudo ufw status` should list 8787).
- Use the host’s LAN IP (`ip addr`, `ipconfig`, `ifconfig`), not `127.0.0.1` and never `0.0.0.0`.
- `0.0.0.0` is only what the server binds to; it is not a destination address. On the phone, `127.0.0.1` points at the phone itself and requires `adb reverse`.
- Check that both devices are on the same VLAN and that client isolation is off.
- For Tailscale, use the host’s `100.x.y.z` address and allow the port in the tailnet ACL.

### `401 Unauthorized` / the lock screen keeps appearing

- The server has a token; enter it in the lock screen or visit `/?token=...` once.
- Clear the stored token: devtools → Application → Local Storage → delete `liquid-deck.token`.
- If you rotated `LIQUID_DECK_TOKEN`, restart the server and clear the old browser token.
- `curl` needs `-H 'x-liquid-token: ...'` or `?token=...`.

### `temperature` is `null`

`sysinfo` reads available `hwmon` sensors. VMs, containers and some laptops expose none. Load the right kernel module (`coretemp`, `k10temp`, `it87`, etc.) or accept `null`; the UI shows `—`.

### Media or volume actions fail on Linux

- Install `playerctl` for media and `pactl`/`wpctl`/`amixer` for volume.
- On Wayland, install `wtype`; on X11, install `xdotool`.
- Flatpak/Snap sandboxing can hide audio sockets. Run Liquid Deck outside the sandbox or grant access.
- Check the action response `message`; it includes the failing backend’s stderr.

### Key actions fail on macOS

Grant Accessibility permission to the terminal or binary. `osascript` returns a permission error otherwise. Also check **Privacy & Security → Automation** if controlling Music/Spotify.

### Key actions fail on Windows

`WScript.Shell.SendKeys` and `keybd_event` need an interactive desktop session. Running as a Windows service in session 0 will not type into the user’s apps. Use Task Scheduler at logon instead.

### Scripts do not run

- Start with `--scripts /absolute/path` (or `LIQUID_DECK_SCRIPTS`).
- The script must be inside that directory after canonicalization.
- `.sh` files are run with `sh` if not executable; other files need the executable bit.
- Check the response `message`; stderr is included and truncated.
- The timeout is 10 seconds.

### Soundboard buttons do nothing

- Run the server with `--sounds <DIR>` (or `LIQUID_DECK_SOUNDS`). `--no-sounds` disables the soundboard entirely, and the editor then shows “Soundboard disabled”.
- Only files with a supported audio extension are listed. Check the **Integrations → Soundboard** list; if a clip is missing, its extension is probably unsupported.
- Linux needs one player on `PATH`: `paplay`, `pw-play`, `ffplay`, `mpv` or `aplay`. Install `pulseaudio-utils` / `pipewire-audio` for the first two.
- The startup banner prints the resolved **Sounds** directory. Copy clips there; the server does not rescan the filesystem on every keystroke, so refresh the page after adding files.
- If the clip previews in the browser but the hardware plays nothing, the server is reaching a different audio session. Check `XDG_RUNTIME_DIR` / `PULSE_SERVER` when running as a service.

### OBS actions fail or the test times out

- OBS Studio 28+ is required, with **Tools → WebSocket Server Settings → Enable WebSocket server** turned on. The default port is `4455`.
- The URL must start with `ws://` — for example `ws://127.0.0.1:4455`. `wss://` is rejected unless you put a TLS proxy in front of OBS and point the URL at the proxy.
- Copy the password from OBS into **Integrations**. An empty password is valid when OBS authentication is disabled.
- `connection refused` means OBS is closed or the port is wrong. A timeout usually means a firewall or a wrong host when OBS runs on another machine.
- OBS only accepts one authenticated session per action; a very fast burst of OBS buttons may briefly queue. The action error includes the obs-websocket reason (`AuthenticationFailed`, `RequestStatus`…).
- Scene and source names are case-sensitive and must match exactly, including spaces and emoji.

### The audio mixer says “Mixer unavailable”

- Linux requires `pactl` (`pulseaudio-utils`, also shipped by PipeWire’s PulseAudio shim). Verify with `pactl info`.
- If `pactl` exists but lists no devices, the server user cannot reach the session bus. Export `XDG_RUNTIME_DIR=/run/user/$(id -u)` in the service unit.
- macOS needs `SwitchAudioSource` (`brew install switchaudio-osx`) for output switching. Without it, the mixer can still change volume through AppleScript but cannot switch outputs.
- Windows supports output switching through Core Audio, so the output list and the **Seç** button work; volume, mute and per-app rows answer `Volume control is not available on Windows yet.` and the cards show no level bar.
- Application rows only appear while something is actually playing audio (`pactl list sink-inputs` is empty otherwise).
- Slider changes are sent on release, not while dragging. If nothing changes, check the toast for the `pactl` error text.

### ADB says `unauthorized`, `offline` or `no route to host`

- Reconnect USB, accept the RSA prompt, then `adb tcpip 5555` again.
- `adb kill-server && adb start-server && adb connect <ip>:5555`.
- Confirm the tablet’s IP has not changed; use a DHCP reservation.
- `adb tcpip` resets on reboot. Re-run it over USB.
- On Tailscale, verify `tailscale status` and that port 5555 is allowed by the ACL.
- If `adb connect` hangs, another ADB server may own port 5037; stop it or set `ANDROID_ADB_SERVER_PORT`.

### The Note 4 wakes but Chrome shows a connection error

The host URL is wrong or the server is not listening yet. Use the host LAN/Tailscale IP, start with `--lan`, and add a delay before `note4-panel.sh wake` in the service unit. Check the token if the lock screen appears instead.

### The AppImage does not start

Install FUSE, or run:

```bash
./LiquidDeck-x86_64.AppImage --appimage-extract-and-run
```

### The UI is slow on the Note 4

The UI now defaults to the blur-free **Performance** tier, which is what the Note 4 should use. If you switched to **Liquid Glass** with the bolt pill (or `?fx=full`), tap it again to go back; real backdrop blur is GPU-heavy. Also enable **Developer options → Remove animations**, close background apps, and avoid extremely high brightness. The CSS falls back to opaque panels when `backdrop-filter` is unavailable and honors `prefers-reduced-transparency` / `prefers-reduced-motion`.

### WebSocket works locally but not through a proxy

Enable HTTP/1.1 and the upgrade headers, and raise the read timeout. Some CDNs buffer WebSocket traffic; use a proxy/route that supports upgrades.

---

## Project layout

```text
liquid-deck/
├── Cargo.toml
├── Cargo.lock
├── src/
│   ├── main.rs          # server, config, auth, routes, WebSocket
│   ├── metrics.rs       # sysinfo sampler, history, TCP ping
│   ├── deck.rs          # boards.json model, validation, state persistence
│   ├── actions.rs       # action validation + platform backends
│   ├── audio.rs         # output/application mixer
│   ├── obs.rs           # obs-websocket v5 client
│   └── sounds.rs        # soundboard library and playback
├── web/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   ├── icon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── noise.png
│   └── manifest.webmanifest
├── assets/
│   ├── icon.png
│   └── sounds/          # embedded seed clips (click/chime/alert)
├── integrations/
│   └── note4-panel.sh   # optional ADB wake/sleep helper
├── .github/workflows/
│   └── build.yml
├── .gitignore
├── LICENSE
└── README.md
```

---

## License

MIT. See [LICENSE](LICENSE).
