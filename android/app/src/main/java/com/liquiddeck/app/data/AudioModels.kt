package com.liquiddeck.app.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** One render endpoint as reported by the PC (`/api/audio`). */
@Serializable
data class AudioDevice(
    val id: String = "",
    val description: String = "",
    val volume: Int = 0,
    val muted: Boolean = false,
    @SerialName("is_default") val isDefault: Boolean = false,
) {
    /** Short kind label for the card: BLUETOOTH, HDMI, USB, ANALOG … */
    val kind: String
        get() {
            val text = description.lowercase()
            return when {
                listOf("bluetooth", "bluez", "wireless", "airpods", "buds", "wh-1000", "wf-1000")
                    .any { it in text } -> "Bluetooth"
                listOf("headset", "headphone", "arctis", "kulaklık", "hyperx", "steelseries")
                    .any { it in text } -> "Kulaklık"
                listOf("hdmi", "displayport", "display", "monitor", "tv").any { it in text } ->
                    "HDMI"
                listOf("usb", "dac", "scarlett", "focusrite", "audio interface").any { it in text } ->
                    "USB"
                else -> "Analog"
            }
        }
}

@Serializable
data class AudioSnapshot(
    val supported: Boolean = false,
    val backend: String = "",
    val devices: List<AudioDevice> = emptyList(),
    val message: String? = null,
    @SerialName("supports_volume") val supportsVolume: Boolean = false,
) {
    val current: AudioDevice?
        get() = devices.firstOrNull { it.isDefault }
}

/** One physical playback or microphone endpoint reported by SteelSeries Sonar. */
@Serializable
data class SonarDevice(
    val id: String = "",
    val name: String = "",
) {
    val kind: String
        get() {
            val text = name.lowercase()
            return when {
                listOf("bluetooth", "wireless", "airpods", "buds").any { it in text } -> "Bluetooth"
                listOf("headset", "headphone", "arctis", "kulaklık", "hyperx", "steelseries")
                    .any { it in text } -> "Kulaklık"
                listOf("hdmi", "displayport", "display", "monitor", "tv").any { it in text } ->
                    "HDMI"
                listOf("usb", "dac", "scarlett", "focusrite").any { it in text } -> "USB"
                else -> "Analog"
            }
        }
}

/** One channel in the SteelSeries Sonar mixer (`master`, `game`, `chat`, `media`, `aux`, `mic`). */
@Serializable
data class SonarChannel(
    val id: String = "",
    val label: String = "",
    val volume: Int = 100,
    val muted: Boolean = false,
    @SerialName("stream_volume") val streamVolume: Int = 100,
    @SerialName("stream_muted") val streamMuted: Boolean = false,
    @SerialName("device_id") val deviceId: String? = null,
    @SerialName("device_name") val deviceName: String? = null,
    @SerialName("stream_routed") val streamRouted: Boolean = true,
    @SerialName("monitoring_routed") val monitoringRouted: Boolean = true,
    @SerialName("preset_id") val presetId: String? = null,
    @SerialName("preset_name") val presetName: String? = null,
)

@Serializable
data class SonarChatMix(
    val balance: Int = 0,
    val state: String = "",
    val enabled: Boolean = true,
)

@Serializable
data class SonarPreset(
    val id: String = "",
    val name: String = "",
    val channel: String = "",
    val selected: Boolean = false,
    @SerialName("is_preset") val isPreset: Boolean = true,
)

@Serializable
data class SonarPresetsResponse(
    val ok: Boolean = false,
    val available: Boolean = false,
    val message: String? = null,
    val presets: List<SonarPreset> = emptyList(),
)

/** Live state reported by `/api/sonar`. */
@Serializable
data class SonarSnapshot(
    val available: Boolean = false,
    val mode: String = "classic",
    val message: String? = null,
    val channels: List<SonarChannel> = emptyList(),
    val outputs: List<SonarDevice> = emptyList(),
    val inputs: List<SonarDevice> = emptyList(),
    @SerialName("active_output_id") val activeOutputId: String? = null,
    @SerialName("active_output_mixed") val activeOutputMixed: Boolean = false,
    @SerialName("stream_output_id") val streamOutputId: String? = null,
    @SerialName("stream_output_name") val streamOutputName: String? = null,
    @SerialName("mic_input_id") val micInputId: String? = null,
    @SerialName("chat_mix") val chatMix: SonarChatMix? = null,
) {
    val isStreamer: Boolean get() = mode == "stream"
    val master: SonarChannel? get() = channels.firstOrNull { it.id == "master" }
    val activeOutputName: String?
        get() = outputs.firstOrNull { it.id == activeOutputId }?.name
}
