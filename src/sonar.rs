//! Unofficial local web API client for SteelSeries GG Sonar (Windows).
//!
//! SteelSeries does not ship a public Sonar SDK; GG's own desktop UI talks to a
//! localhost ASP.NET Core server whose port changes on every launch:
//!
//! 1. Read `ggEncryptedAddress` from `%ProgramData%\SteelSeries\GG\coreProps.json`
//!    (falling back to the legacy `SteelSeries Engine 3\coreProps.json` path).
//! 2. `GET https://<ggEncryptedAddress>/subApps` (localhost self-signed cert)
//!    and extract `subApps.sonar.metadata.webServerAddress`.
//! 3. Send plain-HTTP `GET`/`PUT` calls to that localhost server for modes,
//!    volumes, mutes, device redirections, ChatMix and EQ presets.
//!
//! All network calls are strictly restricted to loopback addresses and run on
//! `tokio::task::spawn_blocking` so Tokio's single-threaded runtime never stalls.
//! On non-Windows platforms this module reports `available: false` cleanly while
//! keeping all parsers, URL builders and unit tests compiled everywhere.

use serde::{Deserialize, Serialize};

/// Canonical channel IDs exposed by Robin's `/api/sonar` API.
#[cfg(any(target_os = "windows", test))]
pub const CHANNELS: &[&str] = &["master", "game", "chat", "media", "aux", "mic"];

/// Output channels routed together when switching "All outputs" in Classic mode.
#[cfg(any(target_os = "windows", test))]
const CLASSIC_OUTPUT_REDIRECTIONS: &[&str] = &["game", "chat", "media", "aux"];

/// Operations accepted by `POST /api/sonar` and the `sonar` deck action.
pub const OPS: &[&str] = &[
    "output",
    "input",
    "volume",
    "volume_up",
    "volume_down",
    "volume_step",
    "mute",
    "mute_on",
    "mute_off",
    "chat_mix",
    "chat_mix_step",
    "preset",
    "mode",
    "stream_route",
];

// ---------------------------------------------------------------------------
// Public API models
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SonarDevice {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SonarChannel {
    /// Canonical id: `master`, `game`, `chat`, `media`, `aux`, `mic`.
    pub id: String,
    pub label: String,
    /// Classic volume (in Classic mode) or Monitoring volume (in Streamer mode), 0–100.
    pub volume: u8,
    pub muted: bool,
    /// Stream mix volume in Streamer mode, 0–100.
    pub stream_volume: u8,
    pub stream_muted: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub device_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub device_name: Option<String>,
    /// Whether this channel feeds the stream mix (Streamer mode).
    pub stream_routed: bool,
    /// Whether this channel feeds the personal/monitoring mix (Streamer mode).
    pub monitoring_routed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preset_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preset_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SonarChatMix {
    /// `-100` = full Game, `0` = balanced, `+100` = full Chat.
    pub balance: i16,
    pub state: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SonarPreset {
    pub id: String,
    pub name: String,
    /// Canonical channel: `game`, `chat`, `media`, `aux`, `mic`.
    pub channel: String,
    pub selected: bool,
    pub is_preset: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SonarSnapshot {
    pub available: bool,
    /// `"classic"` or `"stream"`.
    pub mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    pub channels: Vec<SonarChannel>,
    pub outputs: Vec<SonarDevice>,
    pub inputs: Vec<SonarDevice>,
    /// Shared output device ID (all 4 outputs in Classic mode, or monitoring in Streamer mode).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_output_id: Option<String>,
    /// True in Classic mode when Game/Chat/Media/Aux point to different devices.
    pub active_output_mixed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stream_output_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stream_output_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mic_input_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chat_mix: Option<SonarChatMix>,
}

impl SonarSnapshot {
    pub fn unavailable(message: impl Into<String>) -> Self {
        Self {
            available: false,
            mode: "classic".to_string(),
            message: Some(message.into()),
            ..Self::default()
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct SonarRequest {
    pub op: String,
    pub channel: String,
    pub mix: String,
    pub target: String,
    pub value: Option<i16>,
    pub enabled: Option<bool>,
}

// ---------------------------------------------------------------------------
// Cross-platform entry points
// ---------------------------------------------------------------------------

pub async fn snapshot() -> SonarSnapshot {
    platform::snapshot().await
}

pub async fn presets(
    channel: Option<String>,
    force_refresh: bool,
) -> Result<Vec<SonarPreset>, String> {
    let channel = channel
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(normalize_channel)
        .transpose()?;
    platform::presets(channel, force_refresh).await
}

pub async fn apply(request: SonarRequest) -> Result<String, String> {
    let normalized = normalize_request(request)?;
    platform::apply(normalized).await
}

/// Entry point for Deck buttons (`{"action":"sonar", ...}`).
///
/// Deck buttons store a single `arg` string in `boards.json`. Callers can send
/// explicit `channel` + `target` fields OR pack `<channel>:<target>` inside
/// `target` (e.g. `all:Headphones`, `game:Valorant`, `chat`, `-50`).
pub async fn execute_action(
    op: &str,
    channel: &str,
    target: &str,
    mix: &str,
    value: Option<i16>,
) -> Result<String, String> {
    let request = build_action_request(op, channel, target, mix, value)?;
    apply(request).await
}

/// Fast master-level probe for `GET /api/volume` on Windows when Sonar is active.
#[cfg(target_os = "windows")]
pub async fn master_level() -> Option<(u8, bool)> {
    platform::master_level().await
}

// ---------------------------------------------------------------------------
// Normalisation, URL construction and JSON parsing (compiled on all OSes)
// ---------------------------------------------------------------------------

fn normalize_channel(raw: &str) -> Result<String, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "master" => Ok("master".to_string()),
        "game" | "gaming" => Ok("game".to_string()),
        "chat" | "chatrender" | "chat_render" => Ok("chat".to_string()),
        "media" => Ok("media".to_string()),
        "aux" => Ok("aux".to_string()),
        "mic" | "microphone" | "chatcapture" | "chat_capture" => Ok("mic".to_string()),
        "all" => Ok("all".to_string()),
        "monitoring" | "personal" => Ok("monitoring".to_string()),
        "streaming" | "stream" => Ok("streaming".to_string()),
        other => Err(format!("Unknown Sonar channel: {other}")),
    }
}

#[cfg(any(target_os = "windows", test))]
fn channel_label(canonical: &str) -> &'static str {
    match canonical {
        "master" => "Master",
        "game" => "Game",
        "chat" => "Chat",
        "media" => "Media",
        "aux" => "Aux",
        "mic" => "Mic",
        _ => "Channel",
    }
}

#[cfg(any(target_os = "windows", test))]
fn sonar_volume_role(canonical: &str) -> Result<&'static str, String> {
    match canonical {
        "master" => Ok("master"),
        "game" => Ok("game"),
        "chat" => Ok("chatRender"),
        "media" => Ok("media"),
        "aux" => Ok("aux"),
        "mic" => Ok("chatCapture"),
        other => Err(format!("Channel “{other}” has no volume control.")),
    }
}

#[cfg(any(target_os = "windows", test))]
fn sonar_classic_redirection_id(canonical: &str) -> Result<&'static str, String> {
    match canonical {
        "game" => Ok("game"),
        "chat" => Ok("chat"),
        "media" => Ok("media"),
        "aux" => Ok("aux"),
        "mic" => Ok("mic"),
        other => Err(format!("Channel “{other}” cannot be routed to a device.")),
    }
}

#[cfg(any(target_os = "windows", test))]
fn normalize_mix(raw: &str) -> Result<Option<&'static str>, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "" => Ok(None),
        "classic" => Ok(Some("classic")),
        "monitoring" | "personal" => Ok(Some("monitoring")),
        "streaming" | "stream" => Ok(Some("streaming")),
        other => Err(format!("Unknown Sonar mix: {other}")),
    }
}

fn build_action_request(
    op: &str,
    channel: &str,
    target: &str,
    mix: &str,
    value: Option<i16>,
) -> Result<SonarRequest, String> {
    let op = op.trim().to_ascii_lowercase();
    let mut channel = channel.trim().to_string();
    let mut target = target.trim().to_string();
    let mut value = value;

    // Allow `<channel>:<target>` packed in a single Deck button `arg` field.
    // Ignore Windows device IDs like `{0.0.0...}` which do not have a channel prefix.
    if channel.is_empty() && !target.is_empty() {
        if let Some((left, right)) = target.split_once(':') {
            if normalize_channel(left).is_ok() {
                channel = left.trim().to_string();
                target = right.trim().to_string();
            }
        }
    }

    match op.as_str() {
        "mute" | "mute_on" | "mute_off" | "volume" | "volume_up" | "volume_down"
        | "volume_step" => {
            if channel.is_empty() && !target.is_empty() && normalize_channel(&target).is_ok() {
                channel = std::mem::take(&mut target);
            }
            if channel.is_empty() {
                channel = "master".to_string();
            }
        }
        "output" => {
            if channel.is_empty() {
                channel = "all".to_string();
            }
        }
        "input" => {
            channel = "mic".to_string();
        }
        "chat_mix" => {
            // Deck buttons have `amount: u8` (0..=100), so allow either a signed
            // target string (`-50`, `0`, `50`, `game`, `center`, `chat`) or
            // explicit signed `value`.
            if !target.is_empty() {
                value = Some(parse_chat_mix_target(&target)?);
                target.clear();
            } else if value.is_none() {
                value = Some(0);
            }
        }
        "preset" => {
            // `target` may be a UUID or preset name; `channel` narrows name lookup.
        }
        "mode" => {}
        "stream_route" => {}
        _ => {}
    }

    Ok(SonarRequest {
        op,
        channel,
        mix: mix.trim().to_string(),
        target,
        value,
        enabled: None,
    })
}

fn parse_chat_mix_target(raw: &str) -> Result<i16, String> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "game" => Ok(-100),
        "chat" => Ok(100),
        "center" | "balanced" | "reset" | "0" => Ok(0),
        other => other
            .parse::<i16>()
            .map(|value| value.clamp(-100, 100))
            .map_err(|_| format!("Invalid ChatMix value “{other}” (use -100 to 100).")),
    }
}

fn normalize_request(mut request: SonarRequest) -> Result<SonarRequest, String> {
    request.op = request.op.trim().to_ascii_lowercase();
    if !OPS.contains(&request.op.as_str()) {
        return Err(format!("Unknown Sonar operation: {}", request.op));
    }
    request.mix = request.mix.trim().to_ascii_lowercase();
    request.target = request.target.trim().to_string();

    if !request.channel.trim().is_empty() {
        request.channel = normalize_channel(&request.channel)?;
    }

    match request.op.as_str() {
        "volume" => {
            if request.channel.is_empty() {
                request.channel = "master".to_string();
            }
            let level = request.value.unwrap_or(50).clamp(0, 100);
            request.value = Some(level);
        }
        "volume_up" => {
            if request.channel.is_empty() {
                request.channel = "master".to_string();
            }
            let step = request.value.unwrap_or(5).clamp(1, 50);
            request.op = "volume_step".to_string();
            request.value = Some(step);
        }
        "volume_down" => {
            if request.channel.is_empty() {
                request.channel = "master".to_string();
            }
            let step = request.value.unwrap_or(5).clamp(1, 50);
            request.op = "volume_step".to_string();
            request.value = Some(-step);
        }
        "volume_step" => {
            if request.channel.is_empty() {
                request.channel = "master".to_string();
            }
            let step = request.value.unwrap_or(5).clamp(-50, 50);
            request.value = Some(step);
        }
        "mute" | "mute_on" | "mute_off" => {
            if request.channel.is_empty() {
                request.channel = "master".to_string();
            }
        }
        "output" => {
            if request.channel.is_empty() {
                request.channel = "all".to_string();
            }
            if request.target.is_empty() {
                return Err("Select an output device first.".to_string());
            }
        }
        "input" => {
            request.channel = "mic".to_string();
            if request.target.is_empty() {
                return Err("Select a microphone device first.".to_string());
            }
        }
        "chat_mix" => {
            let balance = request.value.unwrap_or(0).clamp(-100, 100);
            request.value = Some(balance);
        }
        "chat_mix_step" => {
            let step = request.value.unwrap_or(10).clamp(-100, 100);
            request.value = Some(step);
        }
        "preset" => {
            if request.target.is_empty() {
                return Err("Select an EQ preset first.".to_string());
            }
        }
        "mode" => {
            if !request.target.is_empty()
                && !matches!(
                    request.target.to_ascii_lowercase().as_str(),
                    "classic" | "stream" | "streamer" | "toggle"
                )
            {
                return Err("Sonar mode must be classic, stream or toggle.".to_string());
            }
        }
        "stream_route" if request.channel.is_empty() => {
            return Err("Specify a Sonar channel for stream routing.".to_string());
        }
        "stream_route" => {}
        _ => {}
    }

    Ok(request)
}

#[cfg(any(target_os = "windows", test))]
fn is_loopback_authority(authority: &str) -> bool {
    let trimmed = authority.trim();
    let lower = trimmed.to_ascii_lowercase();
    lower.starts_with("127.0.0.1:")
        || lower == "127.0.0.1"
        || lower.starts_with("localhost:")
        || lower == "localhost"
        || lower.starts_with("[::1]:")
        || lower == "[::1]"
}

#[cfg(any(target_os = "windows", test))]
fn normalize_local_base(raw: &str, scheme: &str) -> Result<String, String> {
    let trimmed = raw.trim().trim_end_matches('/');
    let without_scheme = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(trimmed);
    let authority = without_scheme.split('/').next().unwrap_or("");
    if !is_loopback_authority(authority) {
        return Err(format!("Refusing non-loopback Sonar address: {authority}"));
    }
    Ok(format!("{scheme}://{authority}"))
}

/// Percent-encode a Windows MMDevice ID for Sonar's path segment.
#[cfg(any(target_os = "windows", test))]
fn encode_path_segment(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 16);
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            other => {
                use std::fmt::Write;
                let _ = write!(out, "%{other:02X}");
            }
        }
    }
    out
}

#[cfg(any(target_os = "windows", test))]
fn is_valid_uuid_like(value: &str) -> bool {
    let trimmed = value.trim();
    trimmed.len() >= 8
        && trimmed.len() <= 64
        && trimmed
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit() || byte == b'-')
        && trimmed.contains('-')
}

#[cfg(any(target_os = "windows", test))]
fn volume_to_percent(volume: f32) -> u8 {
    (volume.clamp(0.0, 1.0) * 100.0).round() as u8
}

#[cfg(any(target_os = "windows", test))]
fn volume_put_path(mode: &str, mix: &str, canonical: &str, volume: u8) -> Result<String, String> {
    let level = f32::from(volume.min(100)) / 100.0;
    let role = sonar_volume_role(canonical)?;
    if mode == "stream" {
        let mix = if mix == "streaming" {
            "streaming"
        } else {
            "monitoring"
        };
        Ok(format!(
            "volumeSettings/streamer/{mix}/{role}/volume/{level:.2}"
        ))
    } else if role == "master" {
        Ok(format!("volumeSettings/classic/Master/Volume/{level:.2}"))
    } else {
        Ok(format!("volumeSettings/classic/{role}/Volume/{level:.2}"))
    }
}

#[cfg(any(target_os = "windows", test))]
fn mute_put_path(mode: &str, mix: &str, canonical: &str, muted: bool) -> Result<String, String> {
    let role = sonar_volume_role(canonical)?;
    if mode == "stream" {
        let mix = if mix == "streaming" {
            "streaming"
        } else {
            "monitoring"
        };
        Ok(format!(
            "volumeSettings/streamer/{mix}/{role}/isMuted/{muted}"
        ))
    } else if role == "master" {
        Ok(format!("volumeSettings/classic/Master/Mute/{muted}"))
    } else {
        Ok(format!("volumeSettings/classic/{role}/Mute/{muted}"))
    }
}

// ---------------------------------------------------------------------------
// Sonar JSON wire decoders (verified against live SteelSeries GG captures)
// ---------------------------------------------------------------------------

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawAudioDevice {
    #[serde(default)]
    friendly_name: Option<String>,
    #[serde(default)]
    id: Option<String>,
    #[serde(default)]
    data_flow: Option<serde_json::Value>,
    #[serde(default)]
    role: Option<serde_json::Value>,
    #[serde(default)]
    state: Option<String>,
    #[serde(default)]
    is_vad: bool,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Deserialize)]
struct RawVolumeEntry {
    #[serde(default)]
    volume: f32,
    #[serde(default)]
    muted: bool,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Default, Deserialize)]
struct RawRedirectionVolumes {
    #[serde(default)]
    classic: Option<RawVolumeEntry>,
    #[serde(default)]
    stream: std::collections::HashMap<String, RawVolumeEntry>,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Default, Deserialize)]
struct RawVolumeInfo {
    #[serde(default)]
    masters: RawRedirectionVolumes,
    #[serde(default)]
    devices: std::collections::HashMap<String, RawRedirectionVolumes>,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawClassicRedirection {
    #[serde(default)]
    id: String,
    #[serde(default)]
    device_id: Option<String>,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawStreamRedirectionStatus {
    #[serde(default)]
    role: String,
    #[serde(default)]
    is_enabled: bool,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawStreamRedirection {
    #[serde(default)]
    stream_redirection_id: String,
    #[serde(default)]
    device_id: Option<String>,
    #[serde(default)]
    status: Option<Vec<RawStreamRedirectionStatus>>,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawChatMix {
    #[serde(default)]
    balance: f32,
    #[serde(default)]
    state: Option<serde_json::Value>,
}

#[cfg(any(target_os = "windows", test))]
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawConfig {
    #[serde(default)]
    id: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    virtual_audio_device: Option<serde_json::Value>,
    #[serde(default)]
    is_selected: bool,
    #[serde(default)]
    is_preset: bool,
}

#[cfg(any(target_os = "windows", test))]
fn parse_mode_value(value: &serde_json::Value) -> String {
    match value {
        serde_json::Value::String(text) => {
            if text.eq_ignore_ascii_case("stream") || text.eq_ignore_ascii_case("streamer") {
                "stream".to_string()
            } else {
                "classic".to_string()
            }
        }
        serde_json::Value::Number(num) => {
            if num.as_i64() == Some(1) {
                "stream".to_string()
            } else {
                "classic".to_string()
            }
        }
        _ => "classic".to_string(),
    }
}

#[cfg(any(target_os = "windows", test))]
fn parse_vad_channel(value: Option<&serde_json::Value>) -> Option<String> {
    match value? {
        serde_json::Value::String(text) => normalize_channel(text).ok(),
        serde_json::Value::Number(num) => match num.as_i64()? {
            1 => Some("game".to_string()),
            2 => Some("chat".to_string()),
            3 => Some("mic".to_string()),
            4 => Some("media".to_string()),
            5 => Some("aux".to_string()),
            _ => None,
        },
        _ => None,
    }
}

#[cfg(any(target_os = "windows", test))]
fn parse_devices(
    raw: Vec<RawAudioDevice>,
) -> (
    Vec<SonarDevice>,
    Vec<SonarDevice>,
    std::collections::HashMap<String, String>,
) {
    let mut outputs = Vec::new();
    let mut inputs = Vec::new();
    let mut all_names = std::collections::HashMap::new();

    for device in raw {
        let Some(id) = device.id.filter(|value| !value.trim().is_empty()) else {
            continue;
        };
        let name = device
            .friendly_name
            .unwrap_or_else(|| "Unknown device".to_string());
        all_names.insert(id.clone(), name.clone());

        let is_active = device
            .state
            .as_deref()
            .is_none_or(|state| state.eq_ignore_ascii_case("active"));
        if !is_active || device.is_vad {
            continue;
        }
        let role_is_none = match device.role.as_ref() {
            None => true,
            Some(serde_json::Value::String(role)) => {
                role.is_empty() || role.eq_ignore_ascii_case("none")
            }
            Some(serde_json::Value::Number(num)) => num.as_i64() == Some(0),
            _ => false,
        };
        if !role_is_none || name.contains("SteelSeries Sonar") {
            continue;
        }

        let flow = match device.data_flow.as_ref() {
            Some(serde_json::Value::String(flow)) => flow.to_ascii_lowercase(),
            Some(serde_json::Value::Number(num)) => match num.as_i64() {
                Some(0) => "render".to_string(),
                Some(1) => "capture".to_string(),
                _ => String::new(),
            },
            _ => String::new(),
        };

        let entry = SonarDevice { id, name };
        if flow == "render" {
            outputs.push(entry);
        } else if flow == "capture" {
            inputs.push(entry);
        }
    }

    (outputs, inputs, all_names)
}

#[cfg(any(target_os = "windows", test))]
fn parse_chat_mix(raw: RawChatMix) -> SonarChatMix {
    let state = match raw.state {
        Some(serde_json::Value::String(text)) => text,
        Some(serde_json::Value::Number(num)) => match num.as_i64() {
            Some(0) => "disabled".to_string(),
            Some(1) => "enabled".to_string(),
            Some(other) => other.to_string(),
            None => String::new(),
        },
        _ => String::new(),
    };
    let lower = state.to_ascii_lowercase();
    let explicitly_disabled = lower.contains("disabled")
        || lower.contains("differentdevice")
        || lower.contains("notinitialized")
        || lower.contains("notselected")
        || lower.contains("uninitialized");
    SonarChatMix {
        balance: (raw.balance.clamp(-1.0, 1.0) * 100.0).round() as i16,
        state,
        enabled: !explicitly_disabled,
    }
}

#[cfg(any(target_os = "windows", test))]
fn parse_presets(
    raw: Vec<RawConfig>,
    selected_ids: &std::collections::HashSet<String>,
) -> Vec<SonarPreset> {
    let mut presets: Vec<SonarPreset> = raw
        .into_iter()
        .filter_map(|item| {
            if item.id.trim().is_empty() {
                return None;
            }
            let channel = parse_vad_channel(item.virtual_audio_device.as_ref())?;
            let name = item
                .name
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty())
                .unwrap_or_else(|| "Preset".to_string());
            let selected = item.is_selected || selected_ids.contains(&item.id);
            Some(SonarPreset {
                id: item.id,
                name,
                channel,
                selected,
                is_preset: item.is_preset,
            })
        })
        .collect();

    presets.sort_by(|a, b| {
        b.selected
            .cmp(&a.selected)
            .then_with(|| {
                (a.name.eq_ignore_ascii_case("default"))
                    .cmp(&b.name.eq_ignore_ascii_case("default"))
                    .reverse()
            })
            .then_with(|| a.is_preset.cmp(&b.is_preset))
            .then_with(|| {
                a.name
                    .to_ascii_lowercase()
                    .cmp(&b.name.to_ascii_lowercase())
            })
    });
    presets
}

#[cfg(any(target_os = "windows", test))]
fn build_snapshot(
    mode: String,
    raw_devices: Vec<RawAudioDevice>,
    volumes: RawVolumeInfo,
    classic_redirections: Vec<RawClassicRedirection>,
    stream_redirections: Vec<RawStreamRedirection>,
    chat_mix: Option<RawChatMix>,
    selected_configs: Vec<RawConfig>,
) -> SonarSnapshot {
    let (outputs, inputs, all_names) = parse_devices(raw_devices);

    let mut preset_by_channel: std::collections::HashMap<String, (String, String)> =
        std::collections::HashMap::new();
    for config in selected_configs {
        if let Some(channel) = parse_vad_channel(config.virtual_audio_device.as_ref()) {
            let name = config.name.unwrap_or_else(|| "Default".to_string());
            preset_by_channel.insert(channel, (config.id, name));
        }
    }

    let mut device_by_channel: std::collections::HashMap<String, String> =
        std::collections::HashMap::new();
    let mut stream_routed_by_channel: std::collections::HashMap<String, bool> =
        std::collections::HashMap::new();
    let mut monitoring_routed_by_channel: std::collections::HashMap<String, bool> =
        std::collections::HashMap::new();

    let mut active_output_id: Option<String> = None;
    let mut active_output_mixed = false;
    let mut stream_output_id: Option<String> = None;
    let mut stream_output_name: Option<String> = None;
    let mut mic_input_id: Option<String> = None;

    if mode == "stream" {
        for redir in &stream_redirections {
            let id = redir.stream_redirection_id.to_ascii_lowercase();
            let dev = redir.device_id.clone().filter(|value| !value.is_empty());
            match id.as_str() {
                "monitoring" => {
                    active_output_id = dev.clone();
                    if let Some(statuses) = &redir.status {
                        for status in statuses {
                            if let Ok(ch) = normalize_channel(&status.role) {
                                monitoring_routed_by_channel.insert(ch, status.is_enabled);
                            }
                        }
                    }
                }
                "streaming" => {
                    stream_output_id = dev.clone();
                    stream_output_name =
                        dev.as_ref().and_then(|value| all_names.get(value).cloned());
                    if let Some(statuses) = &redir.status {
                        for status in statuses {
                            if let Ok(ch) = normalize_channel(&status.role) {
                                stream_routed_by_channel.insert(ch, status.is_enabled);
                            }
                        }
                    }
                }
                "mic" => {
                    mic_input_id = dev.clone();
                    if let Some(dev_id) = dev {
                        device_by_channel.insert("mic".to_string(), dev_id);
                    }
                }
                _ => {}
            }
        }
    } else {
        for redir in &classic_redirections {
            if let Ok(ch) = normalize_channel(&redir.id) {
                if let Some(dev_id) = redir.device_id.clone().filter(|value| !value.is_empty()) {
                    if ch == "mic" {
                        mic_input_id = Some(dev_id.clone());
                    }
                    device_by_channel.insert(ch, dev_id);
                }
            }
        }

        let output_targets: Vec<Option<&String>> = CLASSIC_OUTPUT_REDIRECTIONS
            .iter()
            .map(|ch| device_by_channel.get(*ch))
            .collect();
        let non_empty: Vec<&String> = output_targets.iter().copied().flatten().collect();
        if let Some(first) = non_empty.first() {
            if non_empty.len() == CLASSIC_OUTPUT_REDIRECTIONS.len()
                && non_empty.iter().all(|id| id == first)
            {
                active_output_id = Some((*first).clone());
                active_output_mixed = false;
            } else {
                active_output_id = None;
                active_output_mixed = true;
            }
        }
    }

    let mut channels = Vec::with_capacity(CHANNELS.len());
    for &canonical in CHANNELS {
        let entry = if canonical == "master" {
            Some(&volumes.masters)
        } else {
            sonar_volume_role(canonical)
                .ok()
                .and_then(|role| volumes.devices.get(role))
        };

        let (volume, muted, stream_volume, stream_muted) = if mode == "stream" {
            let mon = entry.and_then(|item| item.stream.get("monitoring"));
            let strm = entry.and_then(|item| item.stream.get("streaming"));
            (
                mon.map(|v| volume_to_percent(v.volume)).unwrap_or(100),
                mon.map(|v| v.muted).unwrap_or(false),
                strm.map(|v| volume_to_percent(v.volume)).unwrap_or(100),
                strm.map(|v| v.muted).unwrap_or(false),
            )
        } else {
            let classic = entry.and_then(|item| item.classic.as_ref());
            let vol = classic.map(|v| volume_to_percent(v.volume)).unwrap_or(100);
            let muted = classic.map(|v| v.muted).unwrap_or(false);
            (vol, muted, vol, muted)
        };

        let device_id =
            if mode == "stream" && matches!(canonical, "game" | "chat" | "media" | "aux") {
                active_output_id.clone()
            } else {
                device_by_channel.get(canonical).cloned()
            };
        let device_name = device_id.as_ref().and_then(|id| all_names.get(id).cloned());
        let (preset_id, preset_name) = preset_by_channel
            .get(canonical)
            .map(|(id, name)| (Some(id.clone()), Some(name.clone())))
            .unwrap_or((None, None));

        channels.push(SonarChannel {
            id: canonical.to_string(),
            label: channel_label(canonical).to_string(),
            volume,
            muted,
            stream_volume,
            stream_muted,
            device_id,
            device_name,
            stream_routed: stream_routed_by_channel
                .get(canonical)
                .copied()
                .unwrap_or(true),
            monitoring_routed: monitoring_routed_by_channel
                .get(canonical)
                .copied()
                .unwrap_or(true),
            preset_id,
            preset_name,
        });
    }

    SonarSnapshot {
        available: true,
        mode,
        message: None,
        channels,
        outputs,
        inputs,
        active_output_id,
        active_output_mixed,
        stream_output_id,
        stream_output_name,
        mic_input_id,
        chat_mix: chat_mix.map(parse_chat_mix),
    }
}

#[cfg(any(target_os = "windows", test))]
fn resolve_device<'a>(devices: &'a [SonarDevice], target: &str) -> Option<&'a SonarDevice> {
    let needle = target.trim();
    if needle.is_empty() {
        return None;
    }
    if let Some(exact) = devices
        .iter()
        .find(|device| device.id.eq_ignore_ascii_case(needle))
    {
        return Some(exact);
    }
    let lower = needle.to_ascii_lowercase();
    if let Some(exact_name) = devices
        .iter()
        .find(|device| device.name.to_ascii_lowercase() == lower)
    {
        return Some(exact_name);
    }
    devices
        .iter()
        .find(|device| device.name.to_ascii_lowercase().contains(&lower))
}

#[cfg(any(target_os = "windows", test))]
fn resolve_preset<'a>(
    presets: &'a [SonarPreset],
    channel: &str,
    target: &str,
) -> Option<&'a SonarPreset> {
    let needle = target.trim();
    if needle.is_empty() {
        return None;
    }
    let matches_channel = |preset: &&SonarPreset| channel.is_empty() || preset.channel == channel;
    if let Some(exact_id) = presets
        .iter()
        .find(|preset| matches_channel(preset) && preset.id.eq_ignore_ascii_case(needle))
    {
        return Some(exact_id);
    }
    let lower = needle.to_ascii_lowercase();
    if let Some(exact_name) = presets
        .iter()
        .find(|preset| matches_channel(preset) && preset.name.to_ascii_lowercase() == lower)
    {
        return Some(exact_name);
    }
    presets
        .iter()
        .find(|preset| matches_channel(preset) && preset.name.to_ascii_lowercase().contains(&lower))
}

// ---------------------------------------------------------------------------
// Windows HTTP / TLS transport
// ---------------------------------------------------------------------------

#[cfg(target_os = "windows")]
mod platform {
    use std::{
        collections::HashSet,
        sync::{Arc, Mutex, OnceLock},
        time::{Duration, Instant},
    };

    use serde::de::DeserializeOwned;

    use super::*;

    const PRESET_CACHE_TTL: Duration = Duration::from_secs(60);
    const DISCOVERY_BACKOFF: Duration = Duration::from_secs(3);

    struct CachedState {
        base_url: Option<String>,
        last_failed_discovery: Option<Instant>,
        presets: Vec<SonarPreset>,
        presets_at: Option<Instant>,
    }

    impl CachedState {
        fn new() -> Self {
            Self {
                base_url: None,
                last_failed_discovery: None,
                presets: Vec::new(),
                presets_at: None,
            }
        }
    }

    fn cache() -> &'static Mutex<CachedState> {
        static CACHE: OnceLock<Mutex<CachedState>> = OnceLock::new();
        CACHE.get_or_init(|| Mutex::new(CachedState::new()))
    }

    fn http_agent() -> ureq::Agent {
        ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(2))
            .timeout_read(Duration::from_secs(3))
            .timeout_write(Duration::from_secs(2))
            .build()
    }

    fn discover_base_url(allow_backoff: bool) -> Result<String, String> {
        if let Ok(guard) = cache().lock() {
            if let Some(base) = &guard.base_url {
                return Ok(base.clone());
            }
            if allow_backoff
                && guard
                    .last_failed_discovery
                    .is_some_and(|at| at.elapsed() < DISCOVERY_BACKOFF)
            {
                return Err("SteelSeries Sonar is not running.".to_string());
            }
        }

        match discover_fresh() {
            Ok(base) => {
                if let Ok(mut guard) = cache().lock() {
                    guard.base_url = Some(base.clone());
                    guard.last_failed_discovery = None;
                }
                Ok(base)
            }
            Err(error) => {
                if let Ok(mut guard) = cache().lock() {
                    guard.base_url = None;
                    guard.last_failed_discovery = Some(Instant::now());
                }
                Err(error)
            }
        }
    }

    fn invalidate_base_url() {
        if let Ok(mut guard) = cache().lock() {
            guard.base_url = None;
            guard.last_failed_discovery = None;
        }
    }

    fn invalidate_presets() {
        if let Ok(mut guard) = cache().lock() {
            guard.presets_at = None;
        }
    }

    fn discover_fresh() -> Result<String, String> {
        let program_data =
            std::env::var("ProgramData").unwrap_or_else(|_| r"C:\ProgramData".to_string());
        let candidates = [
            format!(r"{program_data}\SteelSeries\GG\coreProps.json"),
            format!(r"{program_data}\SteelSeries\SteelSeries Engine 3\coreProps.json"),
        ];
        let raw = candidates
            .iter()
            .find_map(|path| std::fs::read_to_string(path).ok())
            .ok_or_else(|| {
                "SteelSeries GG is not installed (coreProps.json not found).".to_string()
            })?;
        let props: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|error| format!("Could not parse SteelSeries coreProps.json: {error}"))?;
        let gg_raw = props["ggEncryptedAddress"]
            .as_str()
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(|| {
                "SteelSeries GG is not running (ggEncryptedAddress missing).".to_string()
            })?;
        let gg_base = normalize_local_base(gg_raw, "https")?;

        // GG serves `/subApps` over HTTPS on 127.0.0.1 with a runtime self-signed cert.
        let tls = native_tls::TlsConnector::builder()
            .danger_accept_invalid_certs(true)
            .danger_accept_invalid_hostnames(true)
            .build()
            .map_err(|error| format!("TLS setup failed: {error}"))?;
        let gg_agent = ureq::AgentBuilder::new()
            .tls_connector(Arc::new(tls))
            .timeout_connect(Duration::from_secs(2))
            .timeout_read(Duration::from_secs(3))
            .build();

        let body = gg_agent
            .get(&format!("{gg_base}/subApps"))
            .call()
            .map_err(|_| "SteelSeries GG did not respond on localhost.".to_string())?
            .into_string()
            .map_err(|error| format!("Could not read SteelSeries GG /subApps: {error}"))?;
        let sub_apps: serde_json::Value = serde_json::from_str(&body)
            .map_err(|error| format!("Invalid JSON from SteelSeries GG /subApps: {error}"))?;

        let sonar = &sub_apps["subApps"]["sonar"];
        if !sonar["isEnabled"].as_bool().unwrap_or(false) {
            return Err("SteelSeries Sonar is disabled in GG.".to_string());
        }
        if !sonar["isRunning"].as_bool().unwrap_or(false) {
            return Err("SteelSeries Sonar is not running.".to_string());
        }
        if !sonar["isReady"].as_bool().unwrap_or(false) {
            return Err("SteelSeries Sonar is still starting up.".to_string());
        }
        let web_raw = sonar["metadata"]["webServerAddress"]
            .as_str()
            .filter(|value| !value.trim().is_empty() && *value != "null")
            .ok_or_else(|| "Sonar web server address is not ready yet.".to_string())?;

        normalize_local_base(web_raw, "http")
    }

    /// Runs an operation against Sonar, rediscovering the dynamic port once on
    /// transport error (e.g. if SteelSeries GG was restarted).
    fn with_sonar<T>(
        allow_backoff: bool,
        op: impl Fn(&ureq::Agent, &str) -> Result<T, TransportError>,
    ) -> Result<T, String> {
        let agent = http_agent();
        let base = discover_base_url(allow_backoff)?;
        match op(&agent, &base) {
            Ok(value) => Ok(value),
            Err(TransportError::Connection(_)) => {
                invalidate_base_url();
                let fresh = discover_base_url(false)?;
                op(&agent, &fresh).map_err(|error| error.into_message())
            }
            Err(error) => Err(error.into_message()),
        }
    }

    enum TransportError {
        Connection(String),
        Api(String),
    }

    impl TransportError {
        fn into_message(self) -> String {
            match self {
                Self::Connection(message) | Self::Api(message) => message,
            }
        }
    }

    fn get_json<T: DeserializeOwned>(
        agent: &ureq::Agent,
        base: &str,
        path: &str,
    ) -> Result<T, TransportError> {
        let url = format!("{base}/{}", path.trim_start_matches('/'));
        let response = agent.get(&url).call().map_err(|error| match error {
            ureq::Error::Status(code, _) => {
                TransportError::Api(format!("Sonar returned HTTP {code} for GET {path}"))
            }
            ureq::Error::Transport(transport) => {
                TransportError::Connection(format!("Sonar connection error: {transport}"))
            }
        })?;
        let text = response
            .into_string()
            .map_err(|error| TransportError::Api(format!("Sonar read error: {error}")))?;
        serde_json::from_str(&text)
            .map_err(|error| TransportError::Api(format!("Sonar JSON error ({path}): {error}")))
    }

    fn put_empty(agent: &ureq::Agent, base: &str, path: &str) -> Result<(), TransportError> {
        let url = format!("{base}/{}", path.trim_start_matches('/'));
        // Sonar runs on Microsoft-HTTPAPI/2.0 which rejects PUT without Content-Length.
        agent
            .put(&url)
            .set("Content-Length", "0")
            .call()
            .map_err(|error| match error {
                ureq::Error::Status(code, _) => {
                    TransportError::Api(format!("Sonar returned HTTP {code} for PUT {path}"))
                }
                ureq::Error::Transport(transport) => {
                    TransportError::Connection(format!("Sonar connection error: {transport}"))
                }
            })?;
        Ok(())
    }

    fn fetch_mode(agent: &ureq::Agent, base: &str) -> Result<String, TransportError> {
        let value: serde_json::Value = get_json(agent, base, "mode")?;
        Ok(parse_mode_value(&value))
    }

    fn fetch_volumes(
        agent: &ureq::Agent,
        base: &str,
        mode: &str,
    ) -> Result<RawVolumeInfo, TransportError> {
        let path = if mode == "stream" {
            "volumeSettings/streamer"
        } else {
            "volumeSettings/classic"
        };
        get_json(agent, base, path)
    }

    fn fetch_snapshot_sync() -> SonarSnapshot {
        match with_sonar(true, |agent, base| {
            let mode = fetch_mode(agent, base)?;
            let raw_devices: Vec<RawAudioDevice> = get_json(agent, base, "AudioDevices")?;
            let volumes = fetch_volumes(agent, base, &mode)?;
            let (classic_redirs, stream_redirs) = if mode == "stream" {
                (Vec::new(), get_json(agent, base, "StreamRedirections")?)
            } else {
                (get_json(agent, base, "ClassicRedirections")?, Vec::new())
            };
            let chat_mix: Option<RawChatMix> = get_json(agent, base, "chatMix").ok();
            let selected_configs: Vec<RawConfig> =
                get_json(agent, base, "configs/selected").unwrap_or_default();

            Ok(build_snapshot(
                mode,
                raw_devices,
                volumes,
                classic_redirs,
                stream_redirs,
                chat_mix,
                selected_configs,
            ))
        }) {
            Ok(snapshot) => snapshot,
            Err(message) => SonarSnapshot::unavailable(message),
        }
    }

    fn fetch_presets_sync(
        channel: Option<String>,
        force_refresh: bool,
    ) -> Result<Vec<SonarPreset>, String> {
        if !force_refresh {
            if let Ok(guard) = cache().lock() {
                if guard
                    .presets_at
                    .is_some_and(|at| at.elapsed() < PRESET_CACHE_TTL)
                    && !guard.presets.is_empty()
                {
                    let filtered = filter_presets(&guard.presets, channel.as_deref());
                    return Ok(filtered);
                }
            }
        }

        let all = with_sonar(false, |agent, base| {
            let configs: Vec<RawConfig> = get_json(agent, base, "configs")?;
            let selected: Vec<RawConfig> =
                get_json(agent, base, "configs/selected").unwrap_or_default();
            let selected_ids: HashSet<String> = selected.into_iter().map(|item| item.id).collect();
            Ok(parse_presets(configs, &selected_ids))
        })?;

        if let Ok(mut guard) = cache().lock() {
            guard.presets = all.clone();
            guard.presets_at = Some(Instant::now());
        }
        Ok(filter_presets(&all, channel.as_deref()))
    }

    fn filter_presets(presets: &[SonarPreset], channel: Option<&str>) -> Vec<SonarPreset> {
        match channel {
            Some(ch) => presets
                .iter()
                .filter(|preset| preset.channel == ch)
                .cloned()
                .collect(),
            None => presets.to_vec(),
        }
    }

    fn apply_sync(request: SonarRequest) -> Result<String, String> {
        with_sonar(false, |agent, base| {
            let mode = fetch_mode(agent, base)?;
            let requested_mix = normalize_mix(&request.mix).map_err(TransportError::Api)?;
            let active_mix = match requested_mix {
                Some("streaming") => "streaming",
                Some("monitoring") => "monitoring",
                _ => "monitoring",
            };

            match request.op.as_str() {
                "volume" => {
                    let level = request.value.unwrap_or(50).clamp(0, 100) as u8;
                    let path = volume_put_path(&mode, active_mix, &request.channel, level)
                        .map_err(TransportError::Api)?;
                    put_empty(agent, base, &path)?;
                    Ok(format!(
                        "Sonar {} {level}%",
                        channel_label(&request.channel)
                    ))
                }
                "volume_step" => {
                    let delta = request.value.unwrap_or(5).clamp(-50, 50);
                    let current =
                        current_channel_volume(agent, base, &mode, active_mix, &request.channel)?;
                    let next = (i16::from(current.0) + delta).clamp(0, 100) as u8;
                    let path = volume_put_path(&mode, active_mix, &request.channel, next)
                        .map_err(TransportError::Api)?;
                    put_empty(agent, base, &path)?;
                    Ok(format!("Sonar {} {next}%", channel_label(&request.channel)))
                }
                "mute" | "mute_on" | "mute_off" => {
                    let next_muted = match request.op.as_str() {
                        "mute_on" => true,
                        "mute_off" => false,
                        _ => match request.enabled {
                            Some(flag) => flag,
                            None => {
                                !current_channel_volume(
                                    agent,
                                    base,
                                    &mode,
                                    active_mix,
                                    &request.channel,
                                )?
                                .1
                            }
                        },
                    };
                    let path = mute_put_path(&mode, active_mix, &request.channel, next_muted)
                        .map_err(TransportError::Api)?;
                    put_empty(agent, base, &path)?;
                    Ok(format!(
                        "Sonar {} {}",
                        channel_label(&request.channel),
                        if next_muted { "muted" } else { "unmuted" }
                    ))
                }
                "output" => {
                    let raw_devices: Vec<RawAudioDevice> = get_json(agent, base, "AudioDevices")?;
                    let (outputs, _, all_names) = parse_devices(raw_devices);
                    let (device_id, device_name) =
                        if let Some(dev) = resolve_device(&outputs, &request.target) {
                            (dev.id.clone(), dev.name.clone())
                        } else if let Some(name) = all_names.get(&request.target) {
                            (request.target.clone(), name.clone())
                        } else {
                            return Err(TransportError::Api(format!(
                                "Output device “{}” was not found in Sonar.",
                                request.target
                            )));
                        };
                    let encoded = encode_path_segment(&device_id);

                    if mode == "stream" {
                        let slot = if request.channel == "streaming" || active_mix == "streaming" {
                            "streaming"
                        } else {
                            "monitoring"
                        };
                        put_empty(
                            agent,
                            base,
                            &format!("StreamRedirections/{slot}/deviceId/{encoded}"),
                        )?;
                        Ok(format!("Sonar {slot} → {device_name}"))
                    } else if request.channel == "all" || request.channel == "monitoring" {
                        for &slot in CLASSIC_OUTPUT_REDIRECTIONS {
                            put_empty(
                                agent,
                                base,
                                &format!("ClassicRedirections/{slot}/deviceId/{encoded}"),
                            )?;
                        }
                        Ok(format!("Sonar outputs → {device_name}"))
                    } else {
                        let slot = sonar_classic_redirection_id(&request.channel)
                            .map_err(TransportError::Api)?;
                        put_empty(
                            agent,
                            base,
                            &format!("ClassicRedirections/{slot}/deviceId/{encoded}"),
                        )?;
                        Ok(format!(
                            "Sonar {} → {device_name}",
                            channel_label(&request.channel)
                        ))
                    }
                }
                "input" => {
                    let raw_devices: Vec<RawAudioDevice> = get_json(agent, base, "AudioDevices")?;
                    let (_, inputs, all_names) = parse_devices(raw_devices);
                    let (device_id, device_name) =
                        if let Some(dev) = resolve_device(&inputs, &request.target) {
                            (dev.id.clone(), dev.name.clone())
                        } else if let Some(name) = all_names.get(&request.target) {
                            (request.target.clone(), name.clone())
                        } else {
                            return Err(TransportError::Api(format!(
                                "Microphone “{}” was not found in Sonar.",
                                request.target
                            )));
                        };
                    let encoded = encode_path_segment(&device_id);
                    let root = if mode == "stream" {
                        "StreamRedirections"
                    } else {
                        "ClassicRedirections"
                    };
                    put_empty(agent, base, &format!("{root}/mic/deviceId/{encoded}"))?;
                    Ok(format!("Sonar Mic → {device_name}"))
                }
                "chat_mix" => {
                    let pct = request.value.unwrap_or(0).clamp(-100, 100);
                    let balance = f32::from(pct) / 100.0;
                    put_empty(agent, base, &format!("chatMix?balance={balance:.2}"))?;
                    Ok(format!("Sonar ChatMix {pct}%"))
                }
                "chat_mix_step" => {
                    let current: RawChatMix = get_json(agent, base, "chatMix")?;
                    let current_pct = (current.balance.clamp(-1.0, 1.0) * 100.0).round() as i16;
                    let next_pct = (current_pct + request.value.unwrap_or(10)).clamp(-100, 100);
                    let balance = f32::from(next_pct) / 100.0;
                    put_empty(agent, base, &format!("chatMix?balance={balance:.2}"))?;
                    Ok(format!("Sonar ChatMix {next_pct}%"))
                }
                "preset" => {
                    let (preset_id, preset_name) = if is_valid_uuid_like(&request.target) {
                        (request.target.clone(), request.target.clone())
                    } else {
                        let configs: Vec<RawConfig> = get_json(agent, base, "configs")?;
                        let empty = HashSet::new();
                        let list = parse_presets(configs, &empty);
                        let found = resolve_preset(&list, &request.channel, &request.target)
                            .ok_or_else(|| {
                                TransportError::Api(format!(
                                    "Sonar preset “{}” was not found.",
                                    request.target
                                ))
                            })?;
                        (found.id.clone(), found.name.clone())
                    };
                    if !is_valid_uuid_like(&preset_id) {
                        return Err(TransportError::Api("Invalid Sonar preset ID.".to_string()));
                    }
                    put_empty(agent, base, &format!("configs/{preset_id}/select"))?;
                    invalidate_presets();
                    Ok(format!("Sonar preset → {preset_name}"))
                }
                "mode" => {
                    let target = request.target.to_ascii_lowercase();
                    let next = match target.as_str() {
                        "classic" => "classic",
                        "stream" | "streamer" => "stream",
                        _ => {
                            if mode == "stream" {
                                "classic"
                            } else {
                                "stream"
                            }
                        }
                    };
                    put_empty(agent, base, &format!("mode/{next}"))?;
                    Ok(format!(
                        "Sonar mode → {}",
                        if next == "stream" {
                            "Streamer"
                        } else {
                            "Classic"
                        }
                    ))
                }
                "stream_route" => {
                    let role = sonar_volume_role(&request.channel).map_err(TransportError::Api)?;
                    if role == "master" {
                        return Err(TransportError::Api(
                            "Master cannot be toggled on stream routing.".to_string(),
                        ));
                    }
                    let slot = if active_mix == "monitoring" {
                        "monitoring"
                    } else {
                        "streaming"
                    };
                    let enabled = match request.enabled {
                        Some(flag) => flag,
                        None => {
                            let redirs: Vec<RawStreamRedirection> =
                                get_json(agent, base, "StreamRedirections")?;
                            let current = redirs
                                .iter()
                                .find(|item| item.stream_redirection_id.eq_ignore_ascii_case(slot))
                                .and_then(|item| item.status.as_ref())
                                .and_then(|list| {
                                    list.iter().find(|entry| {
                                        normalize_channel(&entry.role).ok().as_deref()
                                            == Some(request.channel.as_str())
                                    })
                                })
                                .map(|entry| entry.is_enabled)
                                .unwrap_or(true);
                            !current
                        }
                    };
                    put_empty(
                        agent,
                        base,
                        &format!(
                            "StreamRedirections/{slot}/redirections/{role}/isEnabled/{enabled}"
                        ),
                    )?;
                    Ok(format!(
                        "Sonar {} {} {slot}",
                        channel_label(&request.channel),
                        if enabled { "enabled on" } else { "muted on" }
                    ))
                }
                other => Err(TransportError::Api(format!(
                    "Unknown Sonar operation: {other}"
                ))),
            }
        })
    }

    fn current_channel_volume(
        agent: &ureq::Agent,
        base: &str,
        mode: &str,
        mix: &str,
        canonical: &str,
    ) -> Result<(u8, bool), TransportError> {
        let volumes = fetch_volumes(agent, base, mode)?;
        let entry = if canonical == "master" {
            Some(&volumes.masters)
        } else {
            let role = sonar_volume_role(canonical).map_err(TransportError::Api)?;
            volumes.devices.get(role)
        };
        let reading = if mode == "stream" {
            let key = if mix == "streaming" {
                "streaming"
            } else {
                "monitoring"
            };
            entry.and_then(|item| item.stream.get(key))
        } else {
            entry.and_then(|item| item.classic.as_ref())
        };
        Ok(reading
            .map(|v| (volume_to_percent(v.volume), v.muted))
            .unwrap_or((100, false)))
    }

    pub async fn snapshot() -> SonarSnapshot {
        tokio::task::spawn_blocking(fetch_snapshot_sync)
            .await
            .unwrap_or_else(|_| SonarSnapshot::unavailable("Sonar worker failed."))
    }

    pub async fn presets(
        channel: Option<String>,
        force_refresh: bool,
    ) -> Result<Vec<SonarPreset>, String> {
        tokio::task::spawn_blocking(move || fetch_presets_sync(channel, force_refresh))
            .await
            .map_err(|_| "Sonar preset worker failed.".to_string())?
    }

    pub async fn apply(request: SonarRequest) -> Result<String, String> {
        tokio::task::spawn_blocking(move || apply_sync(request))
            .await
            .map_err(|_| "Sonar action worker failed.".to_string())?
    }

    pub async fn master_level() -> Option<(u8, bool)> {
        tokio::task::spawn_blocking(|| {
            with_sonar(true, |agent, base| {
                let mode = fetch_mode(agent, base)?;
                current_channel_volume(agent, base, &mode, "monitoring", "master")
            })
            .ok()
        })
        .await
        .ok()
        .flatten()
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::*;

    pub async fn snapshot() -> SonarSnapshot {
        SonarSnapshot::unavailable("SteelSeries Sonar is only available on Windows.")
    }

    pub async fn presets(
        _channel: Option<String>,
        _force_refresh: bool,
    ) -> Result<Vec<SonarPreset>, String> {
        Err("SteelSeries Sonar is only available on Windows.".to_string())
    }

    pub async fn apply(_request: SonarRequest) -> Result<String, String> {
        Err("SteelSeries Sonar is only available on Windows.".to_string())
    }
}

// ---------------------------------------------------------------------------
// Tests (run on every platform)
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::*;

    #[test]
    fn normalizes_channel_aliases() {
        assert_eq!(normalize_channel("Master").unwrap(), "master");
        assert_eq!(normalize_channel("chatRender").unwrap(), "chat");
        assert_eq!(normalize_channel("chatCapture").unwrap(), "mic");
        assert_eq!(normalize_channel("gaming").unwrap(), "game");
        assert!(normalize_channel("unknown").is_err());
    }

    #[test]
    fn validates_loopback_addresses_only() {
        assert_eq!(
            normalize_local_base("127.0.0.1:6327", "https").unwrap(),
            "https://127.0.0.1:6327"
        );
        assert_eq!(
            normalize_local_base("http://localhost:10430/", "http").unwrap(),
            "http://localhost:10430"
        );
        assert!(normalize_local_base("https://evil.example:443", "https").is_err());
        assert!(normalize_local_base("192.168.1.50:10430", "http").is_err());
    }

    #[test]
    fn encodes_windows_mmdevice_ids() {
        assert_eq!(
            encode_path_segment("{0.0.0.00000000}.{0dbb2496-1bf5}"),
            "%7B0.0.0.00000000%7D.%7B0dbb2496-1bf5%7D"
        );
    }

    #[test]
    fn builds_classic_and_streamer_volume_paths() {
        assert_eq!(
            volume_put_path("classic", "", "master", 80).unwrap(),
            "volumeSettings/classic/Master/Volume/0.80"
        );
        assert_eq!(
            volume_put_path("classic", "", "chat", 65).unwrap(),
            "volumeSettings/classic/chatRender/Volume/0.65"
        );
        assert_eq!(
            mute_put_path("classic", "", "mic", true).unwrap(),
            "volumeSettings/classic/chatCapture/Mute/true"
        );
        assert_eq!(
            volume_put_path("stream", "streaming", "game", 50).unwrap(),
            "volumeSettings/streamer/streaming/game/volume/0.50"
        );
        assert_eq!(
            mute_put_path("stream", "monitoring", "master", true).unwrap(),
            "volumeSettings/streamer/monitoring/master/isMuted/true"
        );
    }

    #[test]
    fn builds_classic_snapshot_from_real_wire_payloads() {
        let devices: Vec<RawAudioDevice> = serde_json::from_str(
            r#"[
              {"friendlyName":"Headphones (Arctis Nova 7)","id":"{0.0.0.00000000}.{headset}","dataFlow":"render","role":"none"},
              {"friendlyName":"Speakers (Realtek)","id":"{0.0.0.00000000}.{speakers}","dataFlow":"render","role":"none"},
              {"friendlyName":"SteelSeries Sonar - Gaming (SteelSeries Sonar Virtual Audio Device)","id":"{0.0.0.00000000}.{vad-game}","dataFlow":"render","role":"game"},
              {"friendlyName":"Microphone (Arctis Nova 7)","id":"{0.0.1.00000000}.{mic-hw}","dataFlow":"capture","role":"none"},
              {"friendlyName":"SteelSeries Sonar - Microphone","id":"{0.0.1.00000000}.{vad-mic}","dataFlow":"capture","role":"chatCapture"}
            ]"#,
        )
        .unwrap();

        let volumes: RawVolumeInfo = serde_json::from_str(
            r#"{
              "masters": { "classic": { "volume": 0.9, "muted": false } },
              "devices": {
                "game": { "classic": { "volume": 0.78, "muted": false } },
                "chatRender": { "classic": { "volume": 0.6, "muted": true } },
                "media": { "classic": { "volume": 0.5, "muted": false } },
                "aux": { "classic": { "volume": 1.0, "muted": false } },
                "chatCapture": { "classic": { "volume": 0.85, "muted": false } }
              }
            }"#,
        )
        .unwrap();

        let redirections: Vec<RawClassicRedirection> = serde_json::from_str(
            r#"[
              {"id":"game","deviceId":"{0.0.0.00000000}.{headset}"},
              {"id":"chat","deviceId":"{0.0.0.00000000}.{headset}"},
              {"id":"media","deviceId":"{0.0.0.00000000}.{headset}"},
              {"id":"aux","deviceId":"{0.0.0.00000000}.{headset}"},
              {"id":"mic","deviceId":"{0.0.1.00000000}.{mic-hw}"}
            ]"#,
        )
        .unwrap();

        let chat_mix: RawChatMix =
            serde_json::from_str(r#"{"balance":-0.25,"state":"enabled"}"#).unwrap();

        let selected: Vec<RawConfig> = serde_json::from_str(
            r#"[{"id":"e6979db3-3e00-4399-b58c-6f026c9ef6ba","name":"Valorant","virtualAudioDevice":"game"}]"#,
        )
        .unwrap();

        let snap = build_snapshot(
            "classic".to_string(),
            devices,
            volumes,
            redirections,
            Vec::new(),
            Some(chat_mix),
            selected,
        );

        assert!(snap.available);
        assert_eq!(snap.outputs.len(), 2);
        assert_eq!(snap.inputs.len(), 1);
        assert_eq!(
            snap.active_output_id.as_deref(),
            Some("{0.0.0.00000000}.{headset}")
        );
        assert!(!snap.active_output_mixed);
        assert_eq!(snap.channels.len(), 6);

        let game = snap.channels.iter().find(|ch| ch.id == "game").unwrap();
        assert_eq!(game.volume, 78);
        assert!(!game.muted);
        assert_eq!(game.preset_name.as_deref(), Some("Valorant"));
        assert_eq!(
            game.device_name.as_deref(),
            Some("Headphones (Arctis Nova 7)")
        );

        let chat = snap.channels.iter().find(|ch| ch.id == "chat").unwrap();
        assert_eq!(chat.volume, 60);
        assert!(chat.muted);

        let mix = snap.chat_mix.unwrap();
        assert_eq!(mix.balance, -25);
        assert!(mix.enabled);
    }

    #[test]
    fn builds_streamer_snapshot_with_routing() {
        let devices: Vec<RawAudioDevice> = serde_json::from_str(
            r#"[
              {"friendlyName":"Headphones (Arctis)","id":"{headset}","dataFlow":"render","role":"none"},
              {"friendlyName":"OBS Virtual Output","id":"{obs}","dataFlow":"render","role":"none"}
            ]"#,
        )
        .unwrap();

        let volumes: RawVolumeInfo = serde_json::from_str(
            r#"{
              "masters": {
                "stream": {
                  "monitoring": { "volume": 0.8, "muted": false },
                  "streaming": { "volume": 0.7, "muted": true }
                }
              },
              "devices": {
                "media": {
                  "stream": {
                    "monitoring": { "volume": 0.6, "muted": false },
                    "streaming": { "volume": 0.2, "muted": false }
                  }
                }
              }
            }"#,
        )
        .unwrap();

        let redirs: Vec<RawStreamRedirection> = serde_json::from_str(
            r#"[
              {"streamRedirectionId":"monitoring","deviceId":"{headset}","status":[{"role":"media","isEnabled":true}]},
              {"streamRedirectionId":"streaming","deviceId":"{obs}","status":[{"role":"media","isEnabled":false}]}
            ]"#,
        )
        .unwrap();

        let snap = build_snapshot(
            "stream".to_string(),
            devices,
            volumes,
            Vec::new(),
            redirs,
            None,
            Vec::new(),
        );

        assert_eq!(snap.mode, "stream");
        assert_eq!(snap.active_output_id.as_deref(), Some("{headset}"));
        assert_eq!(snap.stream_output_id.as_deref(), Some("{obs}"));
        assert_eq!(
            snap.stream_output_name.as_deref(),
            Some("OBS Virtual Output")
        );

        let media = snap.channels.iter().find(|ch| ch.id == "media").unwrap();
        assert_eq!(media.volume, 60);
        assert_eq!(media.stream_volume, 20);
        assert!(media.monitoring_routed);
        assert!(!media.stream_routed);
    }

    #[test]
    fn unpacks_compact_deck_action_arguments() {
        let out = build_action_request("output", "", "all:Arctis", "", None).unwrap();
        let out = normalize_request(out).unwrap();
        assert_eq!(out.op, "output");
        assert_eq!(out.channel, "all");
        assert_eq!(out.target, "Arctis");

        let mute = build_action_request("mute", "", "chat", "", None).unwrap();
        let mute = normalize_request(mute).unwrap();
        assert_eq!(mute.channel, "chat");

        let mix = build_action_request("chat_mix", "", "-40", "", None).unwrap();
        let mix = normalize_request(mix).unwrap();
        assert_eq!(mix.value, Some(-40));

        let step = build_action_request("volume_down", "", "media", "", Some(10)).unwrap();
        let step = normalize_request(step).unwrap();
        assert_eq!(step.op, "volume_step");
        assert_eq!(step.channel, "media");
        assert_eq!(step.value, Some(-10));
    }

    #[test]
    fn sorts_and_resolves_presets() {
        let raw: Vec<RawConfig> = serde_json::from_str(
            r#"[
              {"id":"11111111-1111-1111-1111-111111111111","name":"Valorant","virtualAudioDevice":"game","isPreset":true},
              {"id":"22222222-2222-2222-2222-222222222222","name":"Default","virtualAudioDevice":"game","isPreset":true},
              {"id":"33333333-3333-3333-3333-333333333333","name":"Custom FPS","virtualAudioDevice":"game","isPreset":false}
            ]"#,
        )
        .unwrap();
        let selected: HashSet<String> = ["11111111-1111-1111-1111-111111111111".to_string()].into();
        let list = parse_presets(raw, &selected);
        assert_eq!(list[0].name, "Valorant");
        assert!(list[0].selected);
        assert_eq!(list[1].name, "Default");
        assert_eq!(list[2].name, "Custom FPS");

        let hit = resolve_preset(&list, "game", "custom").unwrap();
        assert_eq!(hit.id, "33333333-3333-3333-3333-333333333333");
    }

    #[test]
    fn resolves_devices_modes_mixes_and_uuids() {
        assert_eq!(sonar_classic_redirection_id("chat").unwrap(), "chat");
        assert_eq!(sonar_classic_redirection_id("mic").unwrap(), "mic");
        assert!(sonar_classic_redirection_id("master").is_err());

        assert_eq!(normalize_mix("").unwrap(), None);
        assert_eq!(normalize_mix("personal").unwrap(), Some("monitoring"));
        assert_eq!(normalize_mix("stream").unwrap(), Some("streaming"));
        assert!(normalize_mix("bogus").is_err());

        assert_eq!(parse_mode_value(&serde_json::json!("classic")), "classic");
        assert_eq!(parse_mode_value(&serde_json::json!("stream")), "stream");
        assert_eq!(parse_mode_value(&serde_json::json!(1)), "stream");

        assert!(is_valid_uuid_like("e6979db3-3e00-4399-b58c-6f026c9ef6ba"));
        assert!(!is_valid_uuid_like("Valorant"));
        assert!(!is_valid_uuid_like("../etc/passwd"));

        let devices = vec![
            SonarDevice {
                id: "{0.0.0.00000000}.{abc}".to_string(),
                name: "Headphones (Arctis Nova 7)".to_string(),
            },
            SonarDevice {
                id: "{0.0.0.00000000}.{def}".to_string(),
                name: "Speakers (Realtek)".to_string(),
            },
        ];
        assert_eq!(
            resolve_device(&devices, "arctis").unwrap().id,
            "{0.0.0.00000000}.{abc}"
        );
        assert_eq!(
            resolve_device(&devices, "{0.0.0.00000000}.{def}")
                .unwrap()
                .name,
            "Speakers (Realtek)"
        );
        assert!(resolve_device(&devices, "missing").is_none());
    }
}
