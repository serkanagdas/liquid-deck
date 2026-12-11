package com.liquiddeck.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.BluetoothAudio
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Equalizer
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Speaker
import androidx.compose.material.icons.rounded.SpeakerGroup
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquiddeck.app.data.AudioDevice
import com.liquiddeck.app.data.AudioSnapshot
import com.liquiddeck.app.data.SonarChannel
import com.liquiddeck.app.data.SonarChatMix
import com.liquiddeck.app.data.SonarDevice
import com.liquiddeck.app.data.SonarPreset
import com.liquiddeck.app.data.SonarSnapshot
import com.liquiddeck.app.ui.theme.Blue
import com.liquiddeck.app.ui.theme.Card
import com.liquiddeck.app.ui.theme.CardRaised
import com.liquiddeck.app.ui.theme.Cyan
import com.liquiddeck.app.ui.theme.Green
import com.liquiddeck.app.ui.theme.Orange
import com.liquiddeck.app.ui.theme.Pink
import com.liquiddeck.app.ui.theme.Purple
import com.liquiddeck.app.ui.theme.Red
import com.liquiddeck.app.ui.theme.Stroke
import com.liquiddeck.app.ui.theme.TextMuted
import com.liquiddeck.app.ui.theme.TextPrimary
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

data class SonarCallbacks(
    val onSetMix: (String) -> Unit,
    val onSetVolume: (channel: String, volume: Int, commit: Boolean) -> Unit,
    val onToggleMute: (String) -> Unit,
    val onSetOutput: (channel: String, deviceId: String) -> Unit,
    val onSetInput: (deviceId: String) -> Unit,
    val onSetChatMix: (balance: Int, commit: Boolean) -> Unit,
    val onToggleMode: () -> Unit,
    val onToggleStreamRoute: (channel: String, enabled: Boolean) -> Unit,
    val onLoadPresets: (channel: String) -> Unit,
    val onSelectPreset: (channel: String, presetId: String) -> Unit,
)

/**
 * Audio-output & SteelSeries Sonar page.
 *
 * When SteelSeries Sonar is running on the PC (`/api/sonar` reports
 * `available = true`), this page turns into a full Sonar console with quick
 * output switching, ChatMix, per-channel sliders, mute toggles, stream routing
 * and EQ presets. Otherwise it shows the standard OS output switcher.
 */
@Composable
fun AudioPage(
    state: AudioUi,
    hapticsEnabled: Boolean,
    onRefresh: () -> Unit,
    onSelect: (String) -> Unit,
    sonarCallbacks: SonarCallbacks,
) {
    val sonar = state.sonar
    if (sonar != null && sonar.available) {
        SonarConsole(
            state = state,
            sonar = sonar,
            hapticsEnabled = hapticsEnabled,
            onRefresh = onRefresh,
            callbacks = sonarCallbacks,
        )
        return
    }

    val snapshot = state.snapshot
    val haptics = LocalHapticFeedback.current

    BoxWithConstraints(Modifier.fillMaxSize()) {
        val columns = if (maxWidth >= 620.dp) 2 else 1

        Column(Modifier.fillMaxSize()) {
            Header(snapshot = snapshot, loading = state.loading, onRefresh = onRefresh)

            Box(
                Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp),
            ) {
                when {
                    snapshot == null && state.error != null -> Message(
                        icon = Icons.Rounded.CloudOff,
                        title = "Ses cihazları okunamadı",
                        body = state.error,
                        color = Red,
                        onRefresh = onRefresh,
                    )

                    snapshot == null -> Box(
                        Modifier.fillMaxSize(),
                        contentAlignment = Alignment.Center,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = Cyan,
                            )
                            Spacer(Modifier.width(10.dp))
                            Text("Cihazlar okunuyor…", fontSize = 11.sp, color = TextMuted)
                        }
                    }

                    !snapshot.supported -> Message(
                        icon = Icons.AutoMirrored.Rounded.VolumeOff,
                        title = "Ses değiştirme kullanılamıyor",
                        body = snapshot.message
                            ?: "PC'de ses arka ucuna erişilemedi.",
                        color = TextMuted,
                        onRefresh = onRefresh,
                    )

                    snapshot.devices.isEmpty() -> Message(
                        icon = Icons.Rounded.SpeakerGroup,
                        title = "Etkin çıkış yok",
                        body = "PC'ye bir kulaklık, hoparlör veya HDMI ekranı bağla.",
                        color = TextMuted,
                        onRefresh = onRefresh,
                    )

                    else -> LazyVerticalGrid(
                        columns = GridCells.Fixed(columns),
                        contentPadding = PaddingValues(bottom = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        items(snapshot.devices, key = { it.id }) { device ->
                            DeviceCard(
                                device = device,
                                supportsVolume = snapshot.supportsVolume,
                                switching = state.switching == device.id,
                                onClick = {
                                    if (!device.isDefault && state.switching == null) {
                                        if (hapticsEnabled) {
                                            haptics.performHapticFeedback(
                                                HapticFeedbackType.LongPress,
                                            )
                                        }
                                        onSelect(device.id)
                                    }
                                },
                            )
                        }
                    }
                }
            }

            if (snapshot != null && snapshot.supported && snapshot.devices.isNotEmpty()) {
                Text(
                    text = hintFor(snapshot),
                    fontSize = 9.5.sp,
                    color = TextMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 22.dp, vertical = 6.dp),
                )
            }
        }
    }
}

// ---------------------------------------------------------------------------
// SteelSeries Sonar Console
// ---------------------------------------------------------------------------

@Composable
private fun SonarConsole(
    state: AudioUi,
    sonar: SonarSnapshot,
    hapticsEnabled: Boolean,
    onRefresh: () -> Unit,
    callbacks: SonarCallbacks,
) {
    val haptics = LocalHapticFeedback.current
    val isStream = sonar.isStreamer
    val activeMix = if (isStream) state.sonarMix else "classic"

    var devicePickerChannel by remember { mutableStateOf<SonarChannel?>(null) }
    var presetPickerChannel by remember { mutableStateOf<SonarChannel?>(null) }

    BoxWithConstraints(Modifier.fillMaxSize()) {
        val columns = if (maxWidth >= 620.dp) 2 else 1

        Column(Modifier.fillMaxSize()) {
            SonarHeader(
                sonar = sonar,
                loading = state.loading,
                onToggleMode = {
                    if (hapticsEnabled) haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                    callbacks.onToggleMode()
                },
                onRefresh = onRefresh,
            )

            LazyVerticalGrid(
                columns = GridCells.Fixed(columns),
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(start = 18.dp, end = 18.dp, bottom = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (isStream) {
                    item(span = { GridItemSpan(maxLineSpan) }, key = "sonar-mix-tabs") {
                        SonarMixSelector(
                            selected = activeMix,
                            onSelect = callbacks.onSetMix,
                        )
                    }
                }

                item(span = { GridItemSpan(maxLineSpan) }, key = "sonar-outputs") {
                    SonarOutputsSection(
                        sonar = sonar,
                        activeMix = activeMix,
                        switching = state.switching,
                        onSelectOutput = { channel, deviceId ->
                            if (hapticsEnabled) {
                                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            }
                            callbacks.onSetOutput(channel, deviceId)
                        },
                    )
                }

                sonar.chatMix?.let { mix ->
                    item(span = { GridItemSpan(maxLineSpan) }, key = "sonar-chatmix") {
                        SonarChatMixCard(
                            chatMix = mix,
                            onChange = callbacks.onSetChatMix,
                        )
                    }
                }

                item(span = { GridItemSpan(maxLineSpan) }, key = "sonar-channels-label") {
                    val suffix = when {
                        !isStream -> ""
                        activeMix == "streaming" -> " · YAYIN"
                        else -> " · KİŞİSEL"
                    }
                    SectionLabel("KANALLAR$suffix", color = TextMuted)
                }

                items(sonar.channels, key = { "ch-${it.id}" }) { channel ->
                    SonarChannelCard(
                        channel = channel,
                        isStreamer = isStream,
                        activeMix = activeMix,
                        onVolume = { value, commit ->
                            callbacks.onSetVolume(channel.id, value, commit)
                        },
                        onToggleMute = {
                            if (hapticsEnabled) {
                                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            }
                            callbacks.onToggleMute(channel.id)
                        },
                        onPickDevice = { devicePickerChannel = channel },
                        onToggleStreamRoute = { enabled ->
                            callbacks.onToggleStreamRoute(channel.id, enabled)
                        },
                        onPickPreset = {
                            callbacks.onLoadPresets(channel.id)
                            presetPickerChannel = channel
                        },
                    )
                }
            }
        }
    }

    devicePickerChannel?.let { channel ->
        val isMic = channel.id == "mic"
        val devices = if (isMic) sonar.inputs else sonar.outputs
        val activeId = if (isMic) sonar.micInputId else channel.deviceId
        SonarDevicePickerSheet(
            title = if (isMic) "Mikrofon seç" else "${channel.label} · Çıkış seç",
            devices = devices,
            activeId = activeId,
            onDismiss = { devicePickerChannel = null },
            onSelect = { devId ->
                devicePickerChannel = null
                if (isMic) callbacks.onSetInput(devId)
                else callbacks.onSetOutput(channel.id, devId)
            },
        )
    }

    presetPickerChannel?.let { channel ->
        SonarPresetPickerSheet(
            channel = channel,
            presets = state.sonarPresets[channel.id].orEmpty(),
            loading = state.sonarPresetsLoading && state.sonarPresets[channel.id].isNullOrEmpty(),
            onDismiss = { presetPickerChannel = null },
            onSelect = { presetId ->
                presetPickerChannel = null
                callbacks.onSelectPreset(channel.id, presetId)
            },
        )
    }
}

@Composable
private fun SonarHeader(
    sonar: SonarSnapshot,
    loading: Boolean,
    onToggleMode: () -> Unit,
    onRefresh: () -> Unit,
) {
    val headline = when {
        sonar.activeOutputName != null -> sonar.activeOutputName!!
        sonar.activeOutputMixed -> "Kanallar ayrı çıkışlarda"
        else -> "Çıkış seç"
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 22.dp, end = 10.dp, top = 2.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                text = "STEELSERIES SONAR",
                style = MaterialTheme.typography.labelSmall,
                color = Cyan,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = headline,
                style = MaterialTheme.typography.titleMedium,
                color = TextPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(Cyan.copy(alpha = 0.14f))
                .border(1.dp, Cyan.copy(alpha = 0.35f), RoundedCornerShape(50))
                .clickable(onClick = onToggleMode)
                .padding(horizontal = 10.dp, vertical = 5.dp),
        ) {
            Text(
                text = if (sonar.isStreamer) "STREAMER" else "CLASSIC",
                fontSize = 9.5.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.6.sp,
                color = Cyan,
            )
        }

        Spacer(Modifier.width(2.dp))

        IconButton(onClick = onRefresh) {
            if (loading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(15.dp),
                    strokeWidth = 2.dp,
                    color = Cyan,
                )
            } else {
                Icon(
                    Icons.Rounded.Refresh,
                    contentDescription = "Yenile",
                    tint = TextMuted,
                    modifier = Modifier.size(19.dp),
                )
            }
        }
    }
}

@Composable
private fun SonarMixSelector(selected: String, onSelect: (String) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Card)
            .border(1.dp, Stroke, RoundedCornerShape(16.dp))
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        listOf("monitoring" to "Kişisel (Monitoring)", "streaming" to "Yayın (Streaming)")
            .forEach { (key, label) ->
                val active = selected == key
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (active) Cyan.copy(alpha = 0.16f) else Color.Transparent)
                        .clickable { onSelect(key) }
                        .padding(vertical = 8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = label,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (active) Cyan else TextMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
    }
}

@Composable
private fun SonarOutputsSection(
    sonar: SonarSnapshot,
    activeMix: String,
    switching: String?,
    onSelectOutput: (channel: String, deviceId: String) -> Unit,
) {
    val isStream = sonar.isStreamer
    val targetChannel = when {
        !isStream -> "all"
        activeMix == "streaming" -> "streaming"
        else -> "monitoring"
    }
    val activeId = if (isStream && activeMix == "streaming") {
        sonar.streamOutputId
    } else {
        sonar.activeOutputId
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            SectionLabel(
                text = when {
                    !isStream -> "ÇIKIŞ CİHAZI (TÜMÜ)"
                    activeMix == "streaming" -> "YAYIN ÇIKIŞI"
                    else -> "KİŞİSEL ÇIKIŞ"
                },
                color = TextMuted,
            )
            Spacer(Modifier.weight(1f))
            if (!isStream && sonar.activeOutputMixed) {
                Text(
                    text = "KARIŞIK",
                    fontSize = 9.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Orange,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(Orange.copy(alpha = 0.14f))
                        .padding(horizontal = 8.dp, vertical = 2.dp),
                )
            }
        }

        if (sonar.outputs.isEmpty()) {
            Text(
                text = "Sonar çıkış cihazı bulunamadı.",
                fontSize = 12.sp,
                color = TextMuted,
            )
        } else {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(sonar.outputs, key = { it.id }) { device ->
                    val active = device.id == activeId
                    val busy = switching == device.id
                    GlassCard(
                        modifier = Modifier.width(196.dp),
                        accent = if (active) Green else null,
                        onClick = {
                            if (!active && switching == null) {
                                onSelectOutput(targetChannel, device.id)
                            }
                        },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(RoundedCornerShape(11.dp))
                                    .background((if (active) Green else Blue).copy(alpha = 0.14f)),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (busy) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(15.dp),
                                        strokeWidth = 2.dp,
                                        color = Cyan,
                                    )
                                } else {
                                    Icon(
                                        imageVector = sonarDeviceIcon(device),
                                        contentDescription = null,
                                        tint = if (active) Green else Cyan,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = device.name,
                                    fontSize = 12.5.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = TextPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = if (active) "Aktif" else device.kind,
                                    fontSize = 10.sp,
                                    color = if (active) Green else TextMuted,
                                    maxLines = 1,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SonarChatMixCard(
    chatMix: SonarChatMix,
    onChange: (balance: Int, commit: Boolean) -> Unit,
) {
    var dragging by remember { mutableStateOf(false) }
    var localValue by remember { mutableFloatStateOf(chatMix.balance.toFloat()) }
    LaunchedEffect(chatMix.balance, dragging) {
        if (!dragging) localValue = chatMix.balance.toFloat()
    }
    val display = if (dragging) localValue.roundToInt() else chatMix.balance

    GlassCard(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 11.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "GAME",
                fontSize = 10.5.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.8.sp,
                color = Orange,
            )
            Spacer(Modifier.weight(1f))
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(CardRaised)
                    .border(1.dp, Stroke, RoundedCornerShape(50))
                    .clickable {
                        localValue = 0f
                        onChange(0, true)
                    }
                    .padding(horizontal = 10.dp, vertical = 3.dp),
            ) {
                Text(
                    text = formatChatMix(display),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = TextPrimary,
                )
            }
            Spacer(Modifier.weight(1f))
            Text(
                text = "CHAT",
                fontSize = 10.5.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.8.sp,
                color = Purple,
            )
        }

        Slider(
            value = if (dragging) localValue else chatMix.balance.toFloat(),
            onValueChange = { next ->
                dragging = true
                localValue = next
                onChange(next.roundToInt(), false)
            },
            onValueChangeFinished = {
                dragging = false
                onChange(localValue.roundToInt(), true)
            },
            valueRange = -100f..100f,
            colors = SliderDefaults.colors(
                thumbColor = Cyan,
                activeTrackColor = Purple.copy(alpha = 0.7f),
                inactiveTrackColor = Orange.copy(alpha = 0.55f),
            ),
            modifier = Modifier.height(34.dp),
        )

        if (!chatMix.enabled) {
            Text(
                text = "ChatMix için Game ve Chat kanalları aynı çıkışta olmalıdır.",
                fontSize = 10.5.sp,
                color = TextMuted,
            )
        }
    }
}

@Composable
private fun SonarChannelCard(
    channel: SonarChannel,
    isStreamer: Boolean,
    activeMix: String,
    onVolume: (Int, Boolean) -> Unit,
    onToggleMute: () -> Unit,
    onPickDevice: () -> Unit,
    onToggleStreamRoute: (Boolean) -> Unit,
    onPickPreset: () -> Unit,
) {
    val accent = sonarChannelAccent(channel.id)
    val remoteVolume = if (isStreamer && activeMix == "streaming") {
        channel.streamVolume
    } else {
        channel.volume
    }
    val muted = if (isStreamer && activeMix == "streaming") {
        channel.streamMuted
    } else {
        channel.muted
    }
    val isMic = channel.id == "mic"
    val isMaster = channel.id == "master"

    var dragging by remember(channel.id, activeMix) { mutableStateOf(false) }
    var localVol by remember(channel.id, activeMix) { mutableFloatStateOf(remoteVolume.toFloat()) }
    LaunchedEffect(remoteVolume, dragging) {
        if (!dragging) localVol = remoteVolume.toFloat()
    }
    val shownVol = if (dragging) localVol.roundToInt() else remoteVolume

    GlassCard(
        modifier = Modifier.fillMaxWidth(),
        accent = if (muted) Red else null,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(9.dp)
                    .clip(CircleShape)
                    .background(accent),
            )
            Spacer(Modifier.width(9.dp))
            Text(
                text = channel.label,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = TextPrimary,
                modifier = Modifier.weight(1f),
            )
            Text(
                text = if (muted) "Sessiz" else "%$shownVol",
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (muted) Red else TextPrimary,
            )
            Spacer(Modifier.width(8.dp))
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (muted) Red.copy(alpha = 0.18f) else CardRaised)
                    .border(
                        1.dp,
                        if (muted) Red.copy(alpha = 0.45f) else Stroke,
                        RoundedCornerShape(10.dp),
                    )
                    .clickable(onClick = onToggleMute),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = when {
                        isMic && muted -> Icons.Rounded.MicOff
                        isMic -> Icons.Rounded.Mic
                        muted -> Icons.AutoMirrored.Rounded.VolumeOff
                        else -> Icons.AutoMirrored.Rounded.VolumeUp
                    },
                    contentDescription = "${channel.label} sessiz",
                    tint = if (muted) Red else TextMuted,
                    modifier = Modifier.size(17.dp),
                )
            }
        }

        Slider(
            value = if (dragging) localVol else remoteVolume.toFloat(),
            onValueChange = { next ->
                dragging = true
                localVol = next
                onVolume(next.roundToInt(), false)
            },
            onValueChangeFinished = {
                dragging = false
                onVolume(localVol.roundToInt(), true)
            },
            valueRange = 0f..100f,
            colors = SliderDefaults.colors(
                thumbColor = if (muted) TextMuted else accent,
                activeTrackColor = if (muted) TextMuted.copy(alpha = 0.4f) else accent,
                inactiveTrackColor = Color.White.copy(alpha = 0.12f),
            ),
            modifier = Modifier.height(34.dp),
        )

        if (!isMaster) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (!isStreamer || isMic) {
                    SonarChip(
                        text = channel.deviceName ?: if (isMic) "Mikrofon" else "Çıkış",
                        accent = TextMuted,
                        modifier = Modifier.weight(1f),
                        onClick = onPickDevice,
                    )
                } else {
                    SonarChip(
                        text = if (channel.streamRouted) "Yayın: Açık" else "Yayın: Kapalı",
                        accent = if (channel.streamRouted) Cyan else Red,
                        onClick = { onToggleStreamRoute(!channel.streamRouted) },
                    )
                }
                SonarChip(
                    text = "EQ: ${channel.presetName ?: "Default"}",
                    icon = Icons.Rounded.Equalizer,
                    accent = accent,
                    modifier = Modifier.weight(1f),
                    onClick = onPickPreset,
                )
            }
        }
    }
}

@Composable
private fun SonarChip(
    text: String,
    accent: Color,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    onClick: () -> Unit,
) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(CardRaised)
            .border(1.dp, Stroke, RoundedCornerShape(50))
            .clickable(onClick = onClick)
            .padding(horizontal = 9.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (icon != null) {
            Icon(
                icon,
                contentDescription = null,
                tint = accent,
                modifier = Modifier.size(13.dp),
            )
        }
        Text(
            text = text,
            fontSize = 10.5.sp,
            color = if (accent == TextMuted) TextMuted else TextPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun SonarDevicePickerSheet(
    title: String,
    devices: List<SonarDevice>,
    activeId: String?,
    onDismiss: () -> Unit,
    onSelect: (String) -> Unit,
) {
    DeckSheet(onDismiss = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 22.dp)
                .padding(top = 18.dp, bottom = 26.dp),
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = TextPrimary)
            Spacer(Modifier.height(12.dp))
            if (devices.isEmpty()) {
                Text("Uygun cihaz bulunamadı.", color = TextMuted, fontSize = 13.sp)
            } else {
                LazyColumn(
                    modifier = Modifier.heightIn(max = 360.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    items(devices, key = { it.id }) { dev ->
                        val selected = dev.id == activeId
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) Cyan.copy(alpha = 0.14f) else CardRaised)
                                .border(
                                    1.dp,
                                    if (selected) Cyan.copy(alpha = 0.45f) else Stroke,
                                    RoundedCornerShape(14.dp),
                                )
                                .clickable { onSelect(dev.id) }
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                sonarDeviceIcon(dev),
                                contentDescription = null,
                                tint = if (selected) Cyan else TextMuted,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(
                                text = dev.name,
                                color = if (selected) Cyan else TextPrimary,
                                fontSize = 13.5.sp,
                                modifier = Modifier.weight(1f),
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                            if (selected) {
                                Icon(
                                    Icons.Rounded.Check,
                                    contentDescription = "Seçili",
                                    tint = Cyan,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SonarPresetPickerSheet(
    channel: SonarChannel,
    presets: List<SonarPreset>,
    loading: Boolean,
    onDismiss: () -> Unit,
    onSelect: (String) -> Unit,
) {
    var query by remember { mutableStateOf("") }
    val filtered = remember(presets, query) {
        val needle = query.trim().lowercase()
        if (needle.isEmpty()) presets
        else presets.filter { it.name.lowercase().contains(needle) }
    }

    DeckSheet(onDismiss = onDismiss) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 22.dp)
                .padding(top = 18.dp, bottom = 26.dp),
        ) {
            Text(
                text = "${channel.label} · EQ Preset",
                style = MaterialTheme.typography.titleLarge,
                color = TextPrimary,
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Preset ara…", color = TextMuted) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = Cyan,
                    unfocusedBorderColor = Stroke,
                    focusedTextColor = TextPrimary,
                    unfocusedTextColor = TextPrimary,
                    cursorColor = Cyan,
                ),
            )
            Spacer(Modifier.height(10.dp))
            when {
                loading -> Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(120.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(22.dp),
                        strokeWidth = 2.dp,
                        color = Cyan,
                    )
                }

                filtered.isEmpty() -> Text(
                    text = "Eşleşen preset yok.",
                    color = TextMuted,
                    fontSize = 13.sp,
                )

                else -> LazyColumn(
                    modifier = Modifier.heightIn(max = 360.dp),
                    verticalArrangement = Arrangement.spacedBy(7.dp),
                ) {
                    items(filtered, key = { it.id }) { preset ->
                        val selected = preset.selected || preset.id == channel.presetId
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) Cyan.copy(alpha = 0.14f) else CardRaised)
                                .border(
                                    1.dp,
                                    if (selected) Cyan.copy(alpha = 0.45f) else Stroke,
                                    RoundedCornerShape(14.dp),
                                )
                                .clickable { onSelect(preset.id) }
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = preset.name,
                                    color = if (selected) Cyan else TextPrimary,
                                    fontSize = 13.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = if (preset.isPreset) "Sonar" else "Özel",
                                    color = TextMuted,
                                    fontSize = 10.sp,
                                )
                            }
                            if (selected) {
                                Icon(
                                    Icons.Rounded.Check,
                                    contentDescription = "Seçili",
                                    tint = Cyan,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun sonarChannelAccent(id: String): Color = when (id) {
    "master" -> Cyan
    "game" -> Orange
    "chat" -> Purple
    "media" -> Green
    "aux" -> Blue
    "mic" -> Pink
    else -> Cyan
}

private fun sonarDeviceIcon(device: SonarDevice): ImageVector = when (device.kind) {
    "Bluetooth" -> Icons.Rounded.BluetoothAudio
    "Kulaklık" -> Icons.Rounded.Headphones
    "HDMI" -> Icons.Rounded.Tv
    "USB" -> Icons.Rounded.Speaker
    else -> Icons.Rounded.SpeakerGroup
}

private fun formatChatMix(balance: Int): String = when {
    abs(balance) < 3 -> "Dengeli"
    balance < 0 -> "Game +%${abs(balance)}"
    else -> "Chat +%$balance"
}

// ---------------------------------------------------------------------------
// Standard OS Audio Fallback
// ---------------------------------------------------------------------------

@Composable
private fun Header(
    snapshot: AudioSnapshot?,
    loading: Boolean,
    onRefresh: () -> Unit,
) {
    val current = snapshot?.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 22.dp, end = 10.dp, top = 2.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                text = "SES ÇIKIŞI",
                style = MaterialTheme.typography.labelSmall,
                color = Cyan,
            )
            Spacer(Modifier.height(2.dp))
            Text(
                text = current?.description
                    ?: if (snapshot == null) "Cihazlar okunuyor…" else "Bir çıkış seç",
                style = MaterialTheme.typography.titleMedium,
                color = TextPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        if (snapshot != null && snapshot.devices.isNotEmpty()) {
            CountPill("${snapshot.devices.size} çıkış · ${snapshot.backend}")
            Spacer(Modifier.width(4.dp))
        }

        IconButton(onClick = onRefresh) {
            if (loading && snapshot == null) {
                CircularProgressIndicator(
                    modifier = Modifier.size(15.dp),
                    strokeWidth = 2.dp,
                    color = Cyan,
                )
            } else {
                Icon(
                    Icons.Rounded.Refresh,
                    contentDescription = "Yenile",
                    tint = TextMuted,
                    modifier = Modifier.size(19.dp),
                )
            }
        }
    }
}

@Composable
private fun CountPill(text: String) {
    Text(
        text = text.uppercase(Locale.getDefault()),
        fontSize = 9.sp,
        letterSpacing = 0.5.sp,
        color = TextMuted,
        maxLines = 1,
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(Color.White.copy(alpha = 0.06f))
            .padding(horizontal = 9.dp, vertical = 4.dp),
    )
}

@Composable
private fun DeviceCard(
    device: AudioDevice,
    supportsVolume: Boolean,
    switching: Boolean,
    onClick: () -> Unit,
) {
    val accent = if (device.isDefault) Green else null
    GlassCard(
        modifier = Modifier.fillMaxWidth(),
        accent = accent,
        onClick = onClick,
        contentPadding = PaddingValues(horizontal = 13.dp, vertical = 11.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background((if (device.isDefault) Green else Blue).copy(alpha = 0.12f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = iconFor(device),
                    contentDescription = null,
                    tint = if (device.isDefault) Green else Cyan,
                    modifier = Modifier.size(20.dp),
                )
            }

            Spacer(Modifier.width(12.dp))

            Column(Modifier.weight(1f)) {
                Text(
                    text = device.description.ifBlank { "Ses çıkışı" },
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = TextPrimary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.height(3.dp))
                Text(
                    text = subtitle(device, supportsVolume),
                    fontSize = 9.5.sp,
                    letterSpacing = 0.5.sp,
                    color = TextMuted,
                    maxLines = 1,
                )
                if (supportsVolume && !device.muted) {
                    Spacer(Modifier.height(7.dp))
                    ProgressLine(
                        progress = device.volume / 100f,
                        accent = if (device.isDefault) Green.copy(alpha = 0.75f) else Cyan.copy(alpha = 0.55f),
                        height = 3,
                    )
                }
            }

            Spacer(Modifier.width(10.dp))

            when {
                switching -> CircularProgressIndicator(
                    modifier = Modifier.size(16.dp),
                    strokeWidth = 2.dp,
                    color = Cyan,
                )

                device.isDefault -> Text(
                    text = "VARSAYILAN",
                    fontSize = 8.5.sp,
                    letterSpacing = 0.6.sp,
                    color = Green,
                    maxLines = 1,
                )

                else -> Text(
                    text = "Seç",
                    fontSize = 11.sp,
                    color = Cyan,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
private fun Message(
    icon: ImageVector,
    title: String,
    body: String,
    color: Color,
    onRefresh: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(26.dp))
        Spacer(Modifier.height(8.dp))
        Text(
            text = title,
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium,
            color = TextPrimary,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = body,
            fontSize = 11.sp,
            color = TextMuted,
        )
        Spacer(Modifier.height(10.dp))
        Text(
            text = "Yenile",
            fontSize = 11.sp,
            color = Cyan,
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(Cyan.copy(alpha = 0.12f))
                .clickable(onClick = onRefresh)
                .padding(horizontal = 14.dp, vertical = 6.dp),
        )
    }
}

private fun iconFor(device: AudioDevice): ImageVector = when (device.kind) {
    "Bluetooth" -> Icons.Rounded.BluetoothAudio
    "Kulaklık" -> Icons.Rounded.Headphones
    "HDMI" -> Icons.Rounded.Tv
    "USB" -> Icons.Rounded.Speaker
    else -> Icons.Rounded.SpeakerGroup
}

private fun subtitle(device: AudioDevice, supportsVolume: Boolean): String {
    val kind = device.kind.uppercase(Locale.getDefault())
    return when {
        device.muted -> "$kind · SESSİZ"
        supportsVolume && device.volume == 100 -> "$kind · TAM"
        supportsVolume -> "$kind · %${device.volume}"
        else -> kind
    }
}

private fun hintFor(snapshot: AudioSnapshot): String = when (snapshot.backend) {
    "pactl" -> "Seçim varsayılan çıkışı değiştirir; çalan akışlar yeni cihaza taşınır."
    "WASAPI" -> "Seçim Windows'un varsayılan çıkışını değiştirir; uygulamalar anında geçer."
    else -> "Seçim PC'deki varsayılan çıkışı değiştirir."
}
