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
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.changedToDown
import androidx.compose.ui.input.pointer.pointerInput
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
 * `available = true`), this page shows four vertical Sonar channel sliders
 * (Master, Game, Media, Chat) with mute toggles and EQ preset picking.
 * Otherwise it shows the standard OS output switcher.
 */
@Composable
fun AudioPage(
    state: AudioUi,
    hapticsEnabled: Boolean,
    onRefresh: () -> Unit,
    onSelect: (String) -> Unit,
    onAudioVolume: (volume: Int, commit: Boolean) -> Unit,
    onToggleAudioMute: () -> Unit,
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

            val currentDevice = snapshot?.current
            if (snapshot != null && snapshot.supported && currentDevice != null) {
                MainVolumeCard(
                    device = currentDevice,
                    supportsVolume = snapshot.supportsVolume,
                    onVolume = onAudioVolume,
                    onToggleMute = onToggleAudioMute,
                )
            }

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

    var presetPickerChannel by remember { mutableStateOf<SonarChannel?>(null) }
    var devicePickerChannel by remember { mutableStateOf<SonarChannel?>(null) }
    val channels = listOf("master", "game", "media", "chat").mapNotNull { id ->
        sonar.channels.firstOrNull { it.id == id }
    }

    Box(
        Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 10.dp),
    ) {
        GlassCard(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(0.dp),
        ) {
            if (channels.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("Sonar kanalı bulunamadı.", fontSize = 12.sp, color = TextMuted)
                }
            } else {
                Row(Modifier.fillMaxSize()) {
                    channels.forEachIndexed { index, channel ->
                        if (index > 0) {
                            Box(
                                Modifier
                                    .width(1.dp)
                                    .fillMaxHeight()
                                    .background(Stroke),
                            )
                        }
                        val outputId = if (channel.id == "master") {
                            if (isStream && activeMix == "streaming") {
                                sonar.streamOutputId
                            } else {
                                sonar.activeOutputId
                            }
                        } else {
                            channel.deviceId
                        }
                        val outputKind = sonar.outputs.firstOrNull { it.id == outputId }?.kind
                        val deviceIcon = when (outputKind) {
                            "Kulaklık" -> Icons.Rounded.Headphones
                            "Bluetooth" -> Icons.Rounded.BluetoothAudio
                            "HDMI" -> Icons.Rounded.Tv
                            else -> Icons.Rounded.Speaker
                        }
                        SonarVerticalChannel(
                            channel = channel,
                            isStreamer = isStream,
                            activeMix = activeMix,
                            deviceIcon = deviceIcon,
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight(),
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
                            onPickPreset = {
                                callbacks.onLoadPresets(channel.id)
                                presetPickerChannel = channel
                            },
                        )
                    }
                }
            }
        }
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

    devicePickerChannel?.let { channel ->
        val isMaster = channel.id == "master"
        val activeId = when {
            !isMaster -> channel.deviceId
            isStream && activeMix == "streaming" -> sonar.streamOutputId
            else -> sonar.activeOutputId
        }
        SonarDevicePickerSheet(
            title = if (isMaster) "Ana çıkış seç" else "${channel.label} · Çıkış seç",
            devices = sonar.outputs,
            activeId = activeId,
            accent = sonarChannelAccent(channel.id),
            onDismiss = { devicePickerChannel = null },
            onSelect = { deviceId ->
                devicePickerChannel = null
                val target = when {
                    !isMaster -> channel.id
                    !isStream -> "all"
                    activeMix == "streaming" -> "streaming"
                    else -> "monitoring"
                }
                callbacks.onSetOutput(target, deviceId)
            },
        )
    }
}

@Composable
private fun SonarVerticalChannel(
    channel: SonarChannel,
    isStreamer: Boolean,
    activeMix: String,
    modifier: Modifier = Modifier,
    deviceIcon: ImageVector,
    onVolume: (value: Int, commit: Boolean) -> Unit,
    onToggleMute: () -> Unit,
    onPickDevice: () -> Unit,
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

    var dragging by remember(channel.id, activeMix) { mutableStateOf(false) }
    var localVol by remember(channel.id, activeMix) { mutableFloatStateOf(remoteVolume.toFloat()) }
    LaunchedEffect(remoteVolume, dragging) {
        if (!dragging) localVol = remoteVolume.toFloat()
    }
    val shownVol = if (dragging) localVol.roundToInt() else remoteVolume

    Column(
        modifier = modifier.padding(horizontal = 8.dp, vertical = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = channel.label,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
            color = if (muted) TextMuted else accent,
            maxLines = 1,
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = if (muted) "Sessiz" else "%$shownVol",
            fontSize = 17.sp,
            fontWeight = FontWeight.SemiBold,
            color = if (muted) Red else TextPrimary,
            maxLines = 1,
        )
        // Fixed-height preset line keeps every slider the same length.
        Box(
            Modifier
                .height(18.dp)
                .fillMaxWidth()
                .padding(horizontal = 4.dp),
            contentAlignment = Alignment.Center,
        ) {
            val preset = if (channel.id == "master") null else channel.presetName
            if (!preset.isNullOrBlank()) {
                Text(
                    text = preset,
                    fontSize = 10.sp,
                    color = TextMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.clickable(onClick = onPickPreset),
                )
            }
        }
        Spacer(Modifier.height(8.dp))

        VerticalSonarSlider(
            value = if (dragging) localVol else remoteVolume.toFloat(),
            accent = accent,
            muted = muted,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            onValue = { value, commit ->
                if (commit) {
                    dragging = false
                    onVolume(value, true)
                } else {
                    dragging = true
                    localVol = value.toFloat()
                    onVolume(value, false)
                }
            },
        )

        Spacer(Modifier.height(10.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(CardRaised)
                    .border(1.dp, Stroke, RoundedCornerShape(12.dp))
                    .clickable(onClick = onPickDevice),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = deviceIcon,
                    contentDescription = "${channel.label} çıkış cihazı seç",
                    tint = if (muted) TextMuted else accent,
                    modifier = Modifier.size(18.dp),
                )
            }

            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (muted) Red.copy(alpha = 0.18f) else CardRaised)
                    .border(
                        1.dp,
                        if (muted) Red.copy(alpha = 0.45f) else Stroke,
                        RoundedCornerShape(12.dp),
                    )
                    .clickable(onClick = onToggleMute),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = if (muted) {
                        Icons.AutoMirrored.Rounded.VolumeOff
                    } else {
                        Icons.AutoMirrored.Rounded.VolumeUp
                    },
                    contentDescription = "${channel.label} sessiz",
                    tint = if (muted) Red else TextMuted,
                    modifier = Modifier.size(18.dp),
                )
            }
        }
    }
}

@Composable
private fun VerticalSonarSlider(
    value: Float,
    accent: Color,
    muted: Boolean,
    modifier: Modifier = Modifier,
    onValue: (value: Int, commit: Boolean) -> Unit,
) {
    val fraction = (value / 100f).coerceIn(0f, 1f)
    val fillColor = if (muted) TextMuted.copy(alpha = 0.4f) else accent

    BoxWithConstraints(
        modifier.pointerInput(Unit) {
            fun valueAt(y: Float): Int {
                val pad = 8.dp.toPx()
                val usable = (size.height - 2 * pad).coerceAtLeast(1f)
                val f = ((size.height - pad - y) / usable).coerceIn(0f, 1f)
                return (f * 100f).roundToInt()
            }
            awaitPointerEventScope {
                while (true) {
                    val downEvent = awaitPointerEvent(PointerEventPass.Initial)
                    val down = downEvent.changes.firstOrNull { it.changedToDown() } ?: continue
                    down.consume()
                    var last = valueAt(down.position.y)
                    onValue(last, false)
                    var up = false
                    while (!up) {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        val change = event.changes.firstOrNull() ?: continue
                        if (change.pressed) {
                            change.consume()
                            last = valueAt(change.position.y)
                            onValue(last, false)
                        } else {
                            up = true
                        }
                    }
                    onValue(last, true)
                }
            }
        },
    ) {
        Box(
            Modifier
                .align(Alignment.Center)
                .fillMaxHeight()
                .padding(vertical = 8.dp)
                .width(9.dp)
                .clip(RoundedCornerShape(6.dp))
                .background(Color.White.copy(alpha = 0.12f)),
        ) {
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .fillMaxHeight(fraction)
                    .background(fillColor),
            )
        }

        val travel = (maxHeight - 16.dp).coerceAtLeast(0.dp)
        Box(
            Modifier
                .fillMaxSize()
                .padding(bottom = (8.dp + travel * fraction - 8.5.dp).coerceAtLeast(0.dp)),
            contentAlignment = Alignment.BottomCenter,
        ) {
            Box(
                Modifier
                    .size(width = 30.dp, height = 17.dp)
                    .clip(RoundedCornerShape(5.dp))
                    .background(Color.White),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .size(width = 10.dp, height = 2.dp)
                        .background(fillColor),
                )
            }
        }
    }
}

@Composable
private fun SonarDevicePickerSheet(
    title: String,
    devices: List<SonarDevice>,
    activeId: String?,
    accent: Color = Cyan,
    onDismiss: () -> Unit,
    onSelect: (String) -> Unit,
) {
    DeckSheet(onDismiss = onDismiss, accent = accent) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 22.dp)
                .padding(top = 18.dp, bottom = 26.dp),
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleLarge,
                color = TextPrimary,
            )
            Spacer(Modifier.height(12.dp))
            if (devices.isEmpty()) {
                Text(
                    text = "Sonar çıkış cihazı bulunamadı.",
                    color = TextMuted,
                    fontSize = 13.sp,
                )
            } else {
                LazyColumn(
                    modifier = Modifier.heightIn(max = 360.dp),
                    verticalArrangement = Arrangement.spacedBy(7.dp),
                ) {
                    items(devices, key = { it.id }) { device ->
                        val selected = device.id == activeId
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(if (selected) accent.copy(alpha = 0.14f) else CardRaised)
                                .border(
                                    1.dp,
                                    if (selected) accent.copy(alpha = 0.45f) else Stroke,
                                    RoundedCornerShape(14.dp),
                                )
                                .clickable { onSelect(device.id) }
                                .padding(horizontal = 14.dp, vertical = 11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(RoundedCornerShape(11.dp))
                                    .background((if (selected) accent else Blue).copy(alpha = 0.14f)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = sonarDeviceIcon(device),
                                    contentDescription = null,
                                    tint = if (selected) accent else TextMuted,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(
                                    text = device.name,
                                    color = if (selected) accent else TextPrimary,
                                    fontSize = 13.5.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = device.kind,
                                    color = TextMuted,
                                    fontSize = 10.sp,
                                )
                            }
                            if (selected) {
                                Icon(
                                    Icons.Rounded.Check,
                                    contentDescription = "Seçili",
                                    tint = accent,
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

private fun sonarDeviceIcon(device: SonarDevice): ImageVector = when (device.kind) {
    "Bluetooth" -> Icons.Rounded.BluetoothAudio
    "Kulaklık" -> Icons.Rounded.Headphones
    "HDMI" -> Icons.Rounded.Tv
    "USB" -> Icons.Rounded.Speaker
    else -> Icons.Rounded.SpeakerGroup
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
    // SteelSeries GG Sonar channel colours.
    "master" -> Color(0xFF6C6CE5)
    "game" -> Color(0xFF17D79B)
    "media" -> Color(0xFFF4509E)
    "chat" -> Color(0xFF35B6F0)
    "aux" -> Blue
    "mic" -> Orange
    else -> Cyan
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
private fun MainVolumeCard(
    device: AudioDevice,
    supportsVolume: Boolean,
    onVolume: (value: Int, commit: Boolean) -> Unit,
    onToggleMute: () -> Unit,
) {
    var dragging by remember(device.id) { mutableStateOf(false) }
    var localVol by remember(device.id) { mutableFloatStateOf(device.volume.toFloat()) }
    LaunchedEffect(device.volume, dragging) {
        if (!dragging) localVol = device.volume.toFloat()
    }
    val shownVol = if (dragging) localVol.roundToInt() else device.volume

    GlassCard(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 18.dp)
            .padding(bottom = 10.dp),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 11.dp),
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
                    text = "ANA SES",
                    style = MaterialTheme.typography.labelSmall,
                    color = TextMuted,
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = device.description.ifBlank { "Ses çıkışı" },
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = TextPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (supportsVolume) {
                Text(
                    text = if (device.muted && !dragging) "Sessiz" else "%$shownVol",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = if (device.muted && !dragging) Red else TextPrimary,
                )
                Spacer(Modifier.width(10.dp))
                Box(
                    modifier = Modifier
                        .size(36.dp)
                        .clip(RoundedCornerShape(11.dp))
                        .background(if (device.muted) Red.copy(alpha = 0.18f) else CardRaised)
                        .border(
                            1.dp,
                            if (device.muted) Red.copy(alpha = 0.45f) else Stroke,
                            RoundedCornerShape(11.dp),
                        )
                        .clickable(onClick = onToggleMute),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = if (device.muted) {
                            Icons.AutoMirrored.Rounded.VolumeOff
                        } else {
                            Icons.AutoMirrored.Rounded.VolumeUp
                        },
                        contentDescription = "Ana sesi sessize al",
                        tint = if (device.muted) Red else TextMuted,
                        modifier = Modifier.size(17.dp),
                    )
                }
            }
        }

        if (supportsVolume) {
            Slider(
                value = if (dragging) localVol else device.volume.toFloat(),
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
                    thumbColor = Cyan,
                    activeTrackColor = Cyan,
                    inactiveTrackColor = Color.White.copy(alpha = 0.12f),
                ),
                modifier = Modifier.height(34.dp),
            )
        } else {
            Text(
                text = "Bu platformda ses düzeyi ayarı kullanılamıyor.",
                fontSize = 11.sp,
                color = TextMuted,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
    }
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
