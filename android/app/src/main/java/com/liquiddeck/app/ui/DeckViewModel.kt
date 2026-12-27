package com.liquiddeck.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.liquiddeck.app.data.ActionResult
import com.liquiddeck.app.data.AudioSnapshot
import com.liquiddeck.app.data.Board
import com.liquiddeck.app.data.Connection
import com.liquiddeck.app.data.DeckButton
import com.liquiddeck.app.data.DeckConfig
import com.liquiddeck.app.data.DeckRepository
import com.liquiddeck.app.data.DeckState
import com.liquiddeck.app.data.MediaSnapshot
import com.liquiddeck.app.data.MdnsDiscovery
import com.liquiddeck.app.data.Metrics
import com.liquiddeck.app.data.ServerEvent
import com.liquiddeck.app.data.SettingsStore
import com.liquiddeck.app.data.SonarPreset
import com.liquiddeck.app.data.SonarSnapshot
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

data class UiState(
    val host: String = "",
    val token: String = "",
    val keepAwake: Boolean = true,
    val haptics: Boolean = true,
    val configured: Boolean = false,
    val connecting: Boolean = false,
    val connection: Connection = Connection.Offline(),
    val metrics: Metrics? = null,
    val config: DeckConfig? = null,
    val deckState: DeckState = DeckState(),
    val activeBoardId: String = "",
    val serverVersion: String = "",
    val showSettings: Boolean = false,
    val editMode: Boolean = false,
    val editor: KeyEditor? = null,
    val error: String? = null,
    val busyButtons: Set<String> = emptySet(),
) {
    val boards: List<Board> get() = config?.boards.orEmpty()

    val activeBoard: Board?
        get() = boards.firstOrNull { it.id == activeBoardId } ?: boards.firstOrNull()

    val media: MediaSnapshot? get() = metrics?.media

    fun isActive(boardId: String, buttonId: String): Boolean =
        deckState.toggles["$boardId/$buttonId"] == true
}

/** Draft state for the on-phone key editor. `buttonId == null` adds a new key. */
data class KeyEditor(
    val boardId: String,
    val buttonId: String?,
    val draft: DeckButton,
    val saving: Boolean = false,
    val error: String? = null,
) {
    val isNew: Boolean get() = buttonId == null
}

/** Live state of the audio-output & SteelSeries Sonar page. */
data class AudioUi(
    val snapshot: AudioSnapshot? = null,
    val sonar: SonarSnapshot? = null,
    val sonarMix: String = "monitoring",
    val sonarPresets: Map<String, List<SonarPreset>> = emptyMap(),
    val sonarPresetsLoading: Boolean = false,
    val loading: Boolean = false,
    val switching: String? = null,
    val error: String? = null,
)

class DeckViewModel(application: Application) : AndroidViewModel(application) {
    private val repo = DeckRepository()
    private val store = SettingsStore(application)
    private val discovery = MdnsDiscovery(application)

    private val _ui = MutableStateFlow(UiState())
    val ui = _ui.asStateFlow()

    private val _messages = MutableSharedFlow<String>(
        extraBufferCapacity = 8,
        onBufferOverflow = BufferOverflow.DROP_OLDEST,
    )
    val messages = _messages.asSharedFlow()

    private val _audio = MutableStateFlow(AudioUi())
    val audio = _audio.asStateFlow()
    private var audioJob: Job? = null
    private val sonarSliderJobs = mutableMapOf<String, Job>()
    private var audioVolumeJob: Job? = null
    @Volatile private var sonarDraggingUntil = 0L
    private val discoveryMutex = Mutex()
    private var autoTargetHost: String? = null
    private var autoTargetAt = 0L

    init {
        viewModelScope.launch {
            repo.events.collect(::onEvent)
        }
        viewModelScope.launch {
            repo.connection.collect { connection ->
                _ui.update { it.copy(connection = connection) }
                if (connection is Connection.Offline) {
                    discovery.onConnectionLost()
                }
            }
        }
        viewModelScope.launch {
            val saved = store.load()
            _ui.update {
                it.copy(
                    host = saved.host,
                    token = saved.token,
                    keepAwake = saved.keepAwake,
                    haptics = saved.haptics,
                    configured = saved.host.isNotBlank(),
                )
            }
            if (saved.host.isNotBlank()) {
                repo.start(saved.host, saved.token)
            }
            // The saved address may be stale (DHCP renumbering, OS switch on
            // a dual-boot PC). Discovery runs alongside the saved address and
            // takes over only while we are not connected — see below.
            discovery.start(
                shouldResolve = { repo.connection.value !is Connection.Online },
                onFound = ::onServiceDiscovered,
            )
        }
    }

    /** The runtime NSD permission was just granted; retry discovery now. */
    fun onDiscoveryPermissionGranted() {
        discovery.refresh()
    }

    /** Trigger a fresh discovery scan if the app returns to foreground while offline. */
    fun onAppResumed() {
        if (repo.connection.value !is Connection.Online) {
            discovery.onConnectionLost()
        }
    }

    /**
     * An mDNS announcement (`_robin._tcp`) resolved to `hostPort`. Switches
     * to it only when nothing is connected and the announced address answers
     * a probe with the current token, so a stale saved IP heals itself on
     * launch while a working connection is never hijacked mid-session.
     */
    private fun onServiceDiscovered(hostPort: String) {
        viewModelScope.launch {
            discoveryMutex.withLock {
                val current = _ui.value
                if (repo.connection.value is Connection.Online) return@withLock
                if (hostKey(hostPort) == hostKey(current.host)) return@withLock
                // Give an address we just picked a moment to finish connecting
                // instead of hopping to another announcement mid-handshake.
                if (current.host == autoTargetHost &&
                    System.currentTimeMillis() - autoTargetAt < AUTO_SWITCH_GRACE_MS
                ) {
                    return@withLock
                }
                val token = current.token.takeIf { it.isNotBlank() }
                val probe = DeckRepository.probe(hostPort, token)
                if (!probe.ok) return@withLock
                // The saved host may have connected while the probe was in flight.
                if (repo.connection.value is Connection.Online) return@withLock
                store.saveHost(hostPort)
                autoTargetHost = hostPort
                autoTargetAt = System.currentTimeMillis()
                _ui.update {
                    it.copy(
                        host = hostPort,
                        configured = true,
                        connecting = false,
                        error = null,
                        metrics = null,
                        config = null,
                        deckState = DeckState(),
                        activeBoardId = "",
                        serverVersion = probe.version.orEmpty(),
                    )
                }
                _audio.value = AudioUi()
                repo.start(hostPort, token)
                toast("Sunucu bulundu: $hostPort")
            }
        }
    }

    private fun hostKey(host: String): String =
        DeckRepository.baseUrlOf(host).trimEnd('/').lowercase()

    // -----------------------------------------------------------------------
    // Connection
    // -----------------------------------------------------------------------

    /** Called from the connect screen: verifies the server before opening. */
    fun connect(host: String, token: String) {
        val trimmed = host.trim()
        if (trimmed.isBlank()) {
            _ui.update { it.copy(error = "Sunucu adresi gerekli.") }
            return
        }
        viewModelScope.launch {
            _ui.update { it.copy(connecting = true, error = null) }
            val probe = DeckRepository.probe(trimmed, token)
            if (!probe.ok) {
                _ui.update { it.copy(connecting = false, error = probe.message) }
                return@launch
            }
            store.saveHost(trimmed)
            store.saveToken(token)
            _ui.update {
                it.copy(
                    host = trimmed,
                    token = token,
                    configured = true,
                    connecting = false,
                    error = null,
                    metrics = null,
                    config = null,
                    deckState = DeckState(),
                    activeBoardId = "",
                    serverVersion = probe.version.orEmpty(),
                )
            }
            _audio.value = AudioUi()
            repo.start(trimmed, token)
        }
    }

    fun reconnect() {
        val current = _ui.value
        if (current.host.isNotBlank()) {
            repo.start(current.host, current.token)
        }
        if (repo.connection.value !is Connection.Online) {
            discovery.refresh()
        }
        toast("Yeniden bağlanılıyor…")
    }

    fun disconnect() {
        repo.stop()
        _ui.update {
            it.copy(
                configured = false,
                metrics = null,
                config = null,
                deckState = DeckState(),
                activeBoardId = "",
                showSettings = false,
                connection = Connection.Offline(),
            )
        }
        _audio.value = AudioUi()
    }

    fun applySettings(host: String, token: String, keepAwake: Boolean, haptics: Boolean) {
        viewModelScope.launch {
            store.saveKeepAwake(keepAwake)
            store.saveHaptics(haptics)
        }
        val trimmed = host.trim()
        val changed = trimmed != _ui.value.host || token != _ui.value.token
        _ui.update {
            it.copy(
                keepAwake = keepAwake,
                haptics = haptics,
                showSettings = false,
            )
        }
        if (trimmed.isBlank()) {
            disconnect()
            return
        }
        if (changed) {
            viewModelScope.launch {
                store.saveHost(trimmed)
                store.saveToken(token)
                _ui.update {
                    it.copy(
                        host = trimmed,
                        token = token,
                        configured = true,
                        metrics = null,
                        config = null,
                        deckState = DeckState(),
                        activeBoardId = "",
                    )
                }
                repo.start(trimmed, token)
            }
        }
    }

    fun setShowSettings(show: Boolean) {
        _ui.update { it.copy(showSettings = show) }
    }

    // -----------------------------------------------------------------------
    // Server events
    // -----------------------------------------------------------------------

    private fun onEvent(event: ServerEvent) {
        when (event) {
            is ServerEvent.Hello -> {
                val config = event.config
                _ui.update { current ->
                    current.copy(
                        metrics = event.metrics ?: current.metrics,
                        config = config ?: current.config,
                        deckState = event.state ?: current.deckState,
                        activeBoardId = boardIdFor(
                            config = config ?: current.config,
                            preferred = event.state?.activeBoard,
                            fallback = current.activeBoardId,
                        ),
                        serverVersion = event.version.ifBlank { current.serverVersion },
                        error = null,
                    )
                }
            }

            is ServerEvent.Sample -> {
                _ui.update { it.copy(metrics = event.metrics, error = null) }
            }

            is ServerEvent.ConfigUpdate -> {
                _ui.update { current ->
                    current.copy(
                        config = event.config,
                        deckState = event.state,
                        activeBoardId = boardIdFor(
                            config = event.config,
                            preferred = event.state.activeBoard,
                            fallback = current.activeBoardId,
                        ),
                    )
                }
            }

            is ServerEvent.StateUpdate -> {
                _ui.update { current ->
                    val active = event.state.activeBoard
                        .takeIf { id -> current.boards.any { it.id == id } }
                        ?: current.activeBoardId
                    current.copy(deckState = event.state, activeBoardId = active)
                }
            }

            is ServerEvent.ActionResult, ServerEvent.Unknown -> Unit
        }
    }

    private fun boardIdFor(config: DeckConfig?, preferred: String?, fallback: String?): String {
        val boards = config?.boards.orEmpty()
        return preferred?.takeIf { id -> boards.any { it.id == id } }
            ?: fallback?.takeIf { id -> boards.any { it.id == id } }
            ?: config?.settings?.defaultBoard?.takeIf { id -> boards.any { it.id == id } }
            ?: boards.firstOrNull()?.id.orEmpty()
    }

    // -----------------------------------------------------------------------
    // Deck
    // -----------------------------------------------------------------------

    fun selectBoard(boardId: String) {
        if (_ui.value.boards.none { it.id == boardId }) return
        if (_ui.value.activeBoardId == boardId) return
        _ui.update { it.copy(activeBoardId = boardId) }
        viewModelScope.launch { repo.postActiveBoard(boardId) }
    }

    fun press(board: Board, button: DeckButton) {
        when (button.action) {
            "board" -> {
                val target = _ui.value.boards.firstOrNull { it.id == button.value }
                if (target == null) toast("Hedef pano bulunamadı.")
                else selectBoard(target.id)
                return
            }

            "panel" -> {
                when (button.value) {
                    "settings" -> _ui.update { it.copy(showSettings = true) }
                    "audio" -> toast("Ses mikseri PC'deki web panelinde.")
                    else -> toast("Düzenleyici PC'deki web panelinde.")
                }
                return
            }

            "none" -> {
                toast("Bu tuş henüz yapılandırılmadı.")
                return
            }
        }

        val active = _ui.value.isActive(board.id, button.id)
        val payload = payloadFor(button, active) ?: run {
            toast("Desteklenmeyen eylem: ${button.action}")
            return
        }

        val key = "${board.id}/${button.id}"
        if (key in _ui.value.busyButtons) return
        _ui.update { it.copy(busyButtons = it.busyButtons + key) }

        viewModelScope.launch {
            try {
                val result = repo.action(payload)
                if (result.ok) {
                    if (toggles(button)) {
                        val next = !active
                        setLocalToggle(board.id, button.id, next)
                        repo.postState(board.id, button.id, next)
                    }
                    val message = result.message
                    if (message.isNotBlank() && message != "ok") toast(message)
                } else {
                    toast(result.message.ifBlank { "Eylem başarısız." })
                }
            } finally {
                _ui.update { it.copy(busyButtons = it.busyButtons - key) }
            }
        }
    }

    private fun setLocalToggle(boardId: String, buttonId: String, active: Boolean) {
        _ui.update { current ->
            val toggles = current.deckState.toggles.toMutableMap()
            toggles["$boardId/$buttonId"] = active
            current.copy(
                deckState = current.deckState.copy(
                    toggles = toggles,
                    updatedAt = System.currentTimeMillis() / 1000,
                ),
            )
        }
    }

    // -----------------------------------------------------------------------
    // Deck editor — edit keys from the phone and save the whole config back
    // -----------------------------------------------------------------------

    fun toggleEditMode() {
        _ui.update { it.copy(editMode = !it.editMode) }
    }

    fun editKey(boardId: String, button: DeckButton?) {
        val board = _ui.value.boards.firstOrNull { it.id == boardId } ?: return
        val draft = button ?: DeckButton(
            id = "",
            label = "Yeni tuş",
            subtitle = "",
            icon = "bolt",
            color = "cyan",
            action = "none",
        )
        _ui.update { it.copy(editor = KeyEditor(board.id, button?.id, draft)) }
    }

    fun updateDraft(transform: (DeckButton) -> DeckButton) {
        _ui.update { state ->
            val editor = state.editor ?: return@update state
            state.copy(editor = editor.copy(draft = transform(editor.draft), error = null))
        }
    }

    fun closeEditor() {
        _ui.update { it.copy(editor = null) }
    }

    fun saveEditor() {
        val state = _ui.value
        val editor = state.editor ?: return
        val config = state.config ?: return
        if (editor.draft.label.isBlank()) {
            toast("Tuşa bir ad ver.")
            return
        }
        val board = config.boards.firstOrNull { it.id == editor.boardId } ?: return
        val buttons = if (editor.isNew) {
            board.buttons + editor.draft.copy(id = "")
        } else {
            board.buttons.map { if (it.id == editor.buttonId) editor.draft else it }
        }
        persist(
            config.copy(
                boards = config.boards.map {
                    if (it.id == board.id) it.copy(buttons = buttons) else it
                },
            ),
            editor,
            deleting = false,
        )
    }

    fun deleteEditedKey() {
        val state = _ui.value
        val editor = state.editor ?: return
        val config = state.config ?: return
        if (editor.isNew) {
            closeEditor()
            return
        }
        persist(
            config.copy(
                boards = config.boards.map { board ->
                    if (board.id == editor.boardId) {
                        board.copy(buttons = board.buttons.filterNot { it.id == editor.buttonId })
                    } else {
                        board
                    }
                },
            ),
            editor,
            deleting = true,
        )
    }

    private fun persist(config: DeckConfig, editor: KeyEditor, deleting: Boolean) {
        _ui.update { it.copy(editor = it.editor?.copy(saving = true, error = null)) }
        viewModelScope.launch {
            val result = repo.putConfig(config)
            if (!result.ok) {
                val message = result.message.ifBlank { "Pano kaydedilemedi." }
                _ui.update { it.copy(editor = it.editor?.copy(saving = false, error = message)) }
                toast(message)
                return@launch
            }
            val fresh = result.config ?: config
            _ui.update { current ->
                current.copy(
                    editor = null,
                    config = fresh,
                    activeBoardId = boardIdFor(fresh, current.activeBoardId, editor.boardId),
                )
            }
            toast(
                when {
                    deleting -> "Tuş silindi"
                    editor.isNew -> "Tuş eklendi"
                    else -> "Tuş güncellendi"
                },
            )
        }
    }

    private fun payloadFor(button: DeckButton, active: Boolean): JsonObject? {
        val amount = button.amount.coerceIn(1, 100)
        return when (button.action) {
            "discord_mute" -> buildJsonObject { put("action", "discord_mute") }
            "discord_deafen" -> buildJsonObject { put("action", "discord_deafen") }
            "media" -> buildJsonObject {
                put("action", "media")
                put("command", button.value.ifBlank { "play_pause" })
            }
            "volume" -> buildJsonObject {
                put("action", "volume")
                put("direction", if (button.value == "down") "down" else "up")
                put("step", amount)
            }
            "mute" -> buildJsonObject { put("action", "mute") }
            "key" -> buildJsonObject {
                put("action", "key")
                put("combo", button.value)
            }
            "script" -> buildJsonObject {
                put("action", "script")
                put("name", button.value)
            }
            "launch" -> buildJsonObject {
                put("action", "launch")
                put("target", button.value.ifBlank { "terminal" })
            }
            "terminal" -> buildJsonObject { put("action", "terminal") }
            "game_mode" -> buildJsonObject {
                put("action", "game_mode")
                put("enabled", !active)
            }
            "url" -> buildJsonObject {
                put("action", "url")
                put("url", button.value)
            }
            "sound" -> buildJsonObject {
                put("action", "sound")
                put("name", button.value)
            }
            "obs" -> buildJsonObject {
                put("action", "obs")
                put("op", button.value.ifBlank { "test" })
                put("target", button.arg)
            }
            "audio" -> buildJsonObject {
                put("action", "audio")
                put("op", button.value.ifBlank { "output" })
                put("id", button.arg)
                put("value", amount)
            }
            "sonar" -> buildJsonObject {
                val op = button.value.ifBlank { "output" }
                put("action", "sonar")
                put("op", op)
                put("target", button.arg)
                if (op == "volume" || op == "volume_up" || op == "volume_down") {
                    put("value", amount)
                }
            }
            else -> null
        }
    }

    private fun toggles(button: DeckButton): Boolean = when {
        button.toggle -> true
        button.action == "game_mode" -> true
        button.action == "discord_mute" || button.action == "discord_deafen" -> true
        button.action == "media" && button.value == "play_pause" -> true
        button.action == "obs" && button.value in setOf(
            "record_toggle",
            "stream_toggle",
            "mute_toggle",
        ) -> true
        button.action == "audio" && button.value == "mute" -> true
        button.action == "sonar" && button.value == "mute" -> true
        else -> false
    }

    /** The audio and media pages poll the mixer only while on screen. */
    fun setAudioPageVisible(visible: Boolean) {
        if (!visible) {
            audioJob?.cancel()
            audioJob = null
            return
        }
        if (audioJob?.isActive == true) return
        audioJob = viewModelScope.launch {
            while (isActive) {
                loadAudio()
                delay(AUDIO_REFRESH_MS)
            }
        }
    }

    fun refreshAudio() {
        viewModelScope.launch { loadAudio() }
    }

    fun selectAudio(id: String) {        if (id.isBlank() || _audio.value.switching != null) return
        viewModelScope.launch {
            _audio.update { it.copy(switching = id, error = null) }
            val result = repo.selectAudioOutput(id)
            if (!result.ok) {
                _audio.update { it.copy(switching = null, error = result.message) }
                toast(result.message.ifBlank { "Çıkış değiştirilemedi." })
                return@launch
            }
            _audio.update { it.copy(switching = null) }
            toast(result.message.ifBlank { "Çıkış değiştirildi" })
            loadAudio()
        }
    }

    /** Main (default) sink volume for the non-Sonar fallback page. */
    fun setAudioVolume(volume: Int, commit: Boolean) {
        val clamped = volume.coerceIn(0, 100)
        val snapshot = _audio.value.snapshot ?: return
        if (!snapshot.supportsVolume) return
        val device = snapshot.current ?: return
        sonarDraggingUntil = System.currentTimeMillis() + if (commit) 500L else 1_200L
        _audio.update { current ->
            val snap = current.snapshot ?: return@update current
            current.copy(
                snapshot = snap.copy(
                    devices = snap.devices.map { existing ->
                        if (existing.id == device.id) {
                            existing.copy(volume = clamped, muted = false)
                        } else {
                            existing
                        }
                    },
                ),
            )
        }
        audioVolumeJob?.cancel()
        audioVolumeJob = viewModelScope.launch {
            if (!commit) delay(120)
            val result = repo.setAudioVolume(device.id, clamped)
            if (!result.ok) toast(result.message.ifBlank { "Ses düzeyi değiştirilemedi." })
            if (commit) loadAudio()
        }
    }

    /** Toggles the default sink's mute on the non-Sonar fallback page. */
    fun toggleAudioMute() {
        val snapshot = _audio.value.snapshot ?: return
        if (!snapshot.supportsVolume) return
        val device = snapshot.current ?: return
        viewModelScope.launch {
            val result = repo.toggleAudioMute(device.id)
            if (!result.ok) {
                toast(result.message.ifBlank { "Sessize alma değiştirilemedi." })
                return@launch
            }
            loadAudio()
        }
    }

    private suspend fun loadAudio() {
        if (_audio.value.loading) return
        if (System.currentTimeMillis() < sonarDraggingUntil) return
        _audio.update { it.copy(loading = true) }
        val sonar = repo.fetchSonar()
        if (sonar != null && sonar.available) {
            _audio.update { current ->
                current.copy(
                    loading = false,
                    sonar = sonar,
                    error = null,
                )
            }
            return
        }
        val snapshot = repo.fetchAudio()
        _audio.update { current ->
            current.copy(
                loading = false,
                sonar = sonar,
                snapshot = snapshot ?: current.snapshot,
                error = if (snapshot == null && sonar == null) "PC'den ses bilgisi alınamadı." else null,
            )
        }
    }

    // -----------------------------------------------------------------------
    // SteelSeries Sonar controls
    // -----------------------------------------------------------------------

    fun sonarSetMix(mix: String) {
        val next = if (mix == "streaming") "streaming" else "monitoring"
        _audio.update { it.copy(sonarMix = next) }
    }

    fun sonarSetVolume(channel: String, volume: Int, commit: Boolean) {
        val clamped = volume.coerceIn(0, 100)
        val currentState = _audio.value
        val isStream = currentState.sonar?.isStreamer == true
        val mix = if (isStream) currentState.sonarMix else "classic"

        // Pause background polling briefly while a slider moves so old values
        // cannot snap the thumb backwards mid-drag.
        sonarDraggingUntil = System.currentTimeMillis() + if (commit) 500L else 1_200L

        _audio.update { state ->
            val sonar = state.sonar ?: return@update state
            val updated = sonar.channels.map { ch ->
                if (ch.id != channel) ch
                else if (isStream && mix == "streaming") ch.copy(streamVolume = clamped)
                else ch.copy(volume = clamped)
            }
            state.copy(sonar = sonar.copy(channels = updated))
        }

        val key = "vol:$channel:$mix"
        sonarSliderJobs[key]?.cancel()
        sonarSliderJobs[key] = viewModelScope.launch {
            if (!commit) delay(120)
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "volume")
                    put("channel", channel)
                    put("mix", mix)
                    put("value", clamped)
                },
            )
            if (!result.ok) toast(result.message.ifBlank { "Sonar ses ayarı başarısız." })
        }
    }

    fun sonarToggleMute(channel: String) {
        val currentState = _audio.value
        val isStream = currentState.sonar?.isStreamer == true
        val mix = if (isStream) currentState.sonarMix else "classic"

        _audio.update { state ->
            val sonar = state.sonar ?: return@update state
            val updated = sonar.channels.map { ch ->
                if (ch.id != channel) ch
                else if (isStream && mix == "streaming") ch.copy(streamMuted = !ch.streamMuted)
                else ch.copy(muted = !ch.muted)
            }
            state.copy(sonar = sonar.copy(channels = updated))
        }

        viewModelScope.launch {
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "mute")
                    put("channel", channel)
                    put("mix", mix)
                },
            )
            if (!result.ok) toast(result.message.ifBlank { "Sonar sessize alma başarısız." })
            loadAudio()
        }
    }

    fun sonarSetOutput(channel: String, deviceId: String) {
        if (deviceId.isBlank() || _audio.value.switching != null) return
        val mix = if (channel == "streaming") "streaming" else "monitoring"
        viewModelScope.launch {
            _audio.update { it.copy(switching = deviceId, error = null) }
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "output")
                    put("channel", channel)
                    put("mix", mix)
                    put("target", deviceId)
                },
            )
            _audio.update { it.copy(switching = null) }
            if (result.ok) {
                toast(result.message.ifBlank { "Sonar çıkışı değiştirildi" })
                loadAudio()
            } else {
                toast(result.message.ifBlank { "Sonar çıkışı değiştirilemedi." })
            }
        }
    }

    fun sonarSetInput(deviceId: String) {
        if (deviceId.isBlank() || _audio.value.switching != null) return
        viewModelScope.launch {
            _audio.update { it.copy(switching = deviceId, error = null) }
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "input")
                    put("channel", "mic")
                    put("target", deviceId)
                },
            )
            _audio.update { it.copy(switching = null) }
            if (result.ok) {
                toast(result.message.ifBlank { "Mikrofon değiştirildi" })
                loadAudio()
            } else {
                toast(result.message.ifBlank { "Mikrofon değiştirilemedi." })
            }
        }
    }

    fun sonarSetChatMix(balance: Int, commit: Boolean) {
        val clamped = balance.coerceIn(-100, 100)
        sonarDraggingUntil = System.currentTimeMillis() + if (commit) 500L else 1_200L
        _audio.update { state ->
            val sonar = state.sonar ?: return@update state
            val mix = sonar.chatMix ?: return@update state
            state.copy(sonar = sonar.copy(chatMix = mix.copy(balance = clamped)))
        }
        sonarSliderJobs["chatmix"]?.cancel()
        sonarSliderJobs["chatmix"] = viewModelScope.launch {
            if (!commit) delay(120)
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "chat_mix")
                    put("value", clamped)
                },
            )
            if (!result.ok) toast(result.message.ifBlank { "ChatMix güncellenemedi." })
        }
    }

    fun sonarToggleMode() {
        val current = _audio.value.sonar ?: return
        val next = if (current.isStreamer) "classic" else "stream"
        viewModelScope.launch {
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "mode")
                    put("target", next)
                },
            )
            if (result.ok) {
                toast(result.message.ifBlank { "Sonar modu değiştirildi" })
                loadAudio()
            } else {
                toast(result.message.ifBlank { "Sonar modu değiştirilemedi." })
            }
        }
    }

    fun sonarToggleStreamRoute(channel: String, enabled: Boolean) {
        viewModelScope.launch {
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "stream_route")
                    put("channel", channel)
                    put("mix", "streaming")
                    put("enabled", enabled)
                },
            )
            if (result.ok) {
                loadAudio()
            } else {
                toast(result.message.ifBlank { "Yayın yönlendirmesi güncellenemedi." })
            }
        }
    }

    fun sonarLoadPresets(channel: String) {
        viewModelScope.launch {
            _audio.update { it.copy(sonarPresetsLoading = true) }
            val list = repo.fetchSonarPresets(channel)
            _audio.update { state ->
                state.copy(
                    sonarPresetsLoading = false,
                    sonarPresets = if (list != null) {
                        state.sonarPresets + (channel to list)
                    } else {
                        state.sonarPresets
                    },
                )
            }
            if (list == null) toast("Sonar presetleri alınamadı.")
        }
    }

    fun sonarSelectPreset(channel: String, presetId: String) {
        viewModelScope.launch {
            val result = repo.sendSonar(
                buildJsonObject {
                    put("op", "preset")
                    put("channel", channel)
                    put("target", presetId)
                },
            )
            if (result.ok) {
                toast(result.message.ifBlank { "Preset uygulandı" })
                loadAudio()
                sonarLoadPresets(channel)
            } else {
                toast(result.message.ifBlank { "Preset uygulanamadı." })
            }
        }
    }

    // -----------------------------------------------------------------------
    // Media shortcuts
    // -----------------------------------------------------------------------

    fun mediaCommand(command: String) {
        viewModelScope.launch {
            val result = repo.action(
                buildJsonObject {
                    put("action", "media")
                    put("command", command)
                },
            )
            if (!result.ok) toast(result.message.ifBlank { "Medya komutu başarısız." })
        }
    }

    fun volumeStep(direction: String) {
        viewModelScope.launch {
            val result = repo.action(
                buildJsonObject {
                    put("action", "volume")
                    put("direction", direction)
                    put("step", 5)
                },
            )
            if (result.ok) refreshAudio()
            else toast(result.message.ifBlank { "Ses ayarı başarısız." })
        }
    }

    fun toggleMute() {
        viewModelScope.launch {
            val result = repo.action(buildJsonObject { put("action", "mute") })
            if (!result.ok) toast(result.message.ifBlank { "Sessize alma başarısız." })
        }
    }

    fun artUrl(version: Long): String {
        val base = repo.currentBaseUrl
        val currentToken = _ui.value.token
        return buildString {
            append(base)
            append("/api/media/art?v=")
            append(version)
            if (currentToken.isNotBlank()) {
                append("&token=")
                append(java.net.URLEncoder.encode(currentToken, "UTF-8"))
            }
        }
    }

    private fun toast(message: String) {
        _messages.tryEmit(message)
    }

    private companion object {
        const val AUDIO_REFRESH_MS = 4_000L
        const val AUTO_SWITCH_GRACE_MS = 12_000L
    }

    override fun onCleared() {
        discovery.stop()
        repo.shutdown()
        super.onCleared()
    }
}
