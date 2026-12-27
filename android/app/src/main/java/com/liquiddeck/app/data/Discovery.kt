package com.liquiddeck.app.data

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import java.net.Inet4Address
import java.net.Inet6Address
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Listens for Robin servers announcing `_robin._tcp` over mDNS/DNS-SD.
 *
 * The PC's DHCP address changes between boots (and between the two
 * operating systems on a dual-boot machine), so a remembered `host:port`
 * goes stale. Instead of trusting it blindly, the ViewModel also starts
 * this discovery: the first announced Robin service that answers a probe
 * becomes the active host. Manual entry in Settings still overrides.
 *
 * NSD is fragile on older Android releases:
 *  - Below API 34 only one resolve may be in flight per app process; any
 *    overlap fails with `FAILURE_ALREADY_ACTIVE` (3). Resolves are therefore
 *    strictly serialized here.
 *  - A resolve that never answers (PC powered off or address changed
 *    mid-resolve) leaves that process-wide slot busy forever. A timeout
 *    recreates the NsdManager client through a fresh Context, which gets
 *    a new resolve slot, and restarts discovery.
 *  - Resolves are only issued while the app is not connected, so a live
 *    connection never pays for discovery traffic or risks a wedged slot.
 */
class MdnsDiscovery(context: Context) {

    private val appContext = context.applicationContext
    private val handler = Handler(Looper.getMainLooper())

    private var started = false
    private var onFound: ((hostPort: String) -> Unit)? = null
    private var shouldResolve: () -> Boolean = { true }

    private var managerContext: Context? = null
    private var nsd: NsdManager? = null
    private var listener: NsdManager.DiscoveryListener? = null
    private var multicastLock: WifiManager.MulticastLock? = null

    /** Services seen in the current discovery session, keyed by instance name. */
    private val candidates = LinkedHashMap<String, NsdServiceInfo>()

    private var resolving = false
    private var resolveToken = 0
    private var resolveName: String? = null
    private var resolveCallback: NsdManager.ServiceInfoCallback? = null
    private var resolveExecutor: ExecutorService? = null
    private var resolveTimeout: Runnable? = null
    private var lastDeliveredAt = 0L
    private var lastRefreshAt = 0L
    private var discoveryFailures = 0

    private var restartRunnable: Runnable? = null
    private var cooldownRunnable: Runnable? = null
    private var periodicRunnable: Runnable? = null

    fun start(
        shouldResolve: () -> Boolean = { true },
        onFound: (hostPort: String) -> Unit,
    ) {
        this.shouldResolve = shouldResolve
        this.onFound = onFound
        if (started) return
        started = true

        // Some Wi-Fi stacks drop multicast unless a lock is held.
        runCatching {
            val wifi = appContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            multicastLock = wifi?.createMulticastLock("robin-mdns")?.apply {
                setReferenceCounted(false)
                acquire()
            }
        }

        nsd = getServiceManager(fresh = false)
        lastRefreshAt = System.currentTimeMillis()
        beginDiscovery()
        schedulePeriodic()
    }

    /**
     * Restarts discovery now. Called after the runtime discovery permission
     * is granted, or when the connection was lost and a fresh resolve is
     * needed without waiting for the periodic refresh.
     */
    fun refresh() {
        handler.post { refreshInternal() }
    }

    /**
     * Called when the WebSocket drops. If a service was already found while
     * we were online it is resolved immediately; otherwise discovery is
     * restarted (throttled so reconnect backoff does not hammer NSD).
     */
    fun onConnectionLost() {
        handler.post {
            if (!started || !hasPermission() || !shouldResolve() || resolving) return@post
            if (candidates.isNotEmpty()) {
                maybeResolve()
                return@post
            }
            val now = System.currentTimeMillis()
            if (now - lastRefreshAt < MIN_REFRESH_INTERVAL_MS) return@post
            refreshInternal()
        }
    }

    fun stop() {
        started = false
        handler.removeCallbacksAndMessages(null)
        restartRunnable = null
        cooldownRunnable = null
        periodicRunnable = null
        resolveTimeout = null
        cancelResolveState()
        val manager = nsd
        val active = listener
        listener = null
        if (active != null) runCatching { manager?.stopServiceDiscovery(active) }
        nsd = null
        managerContext = null
        candidates.clear()
        runCatching { multicastLock?.release() }
        multicastLock = null
        onFound = null
    }

    // -----------------------------------------------------------------------
    // Discovery session
    // -----------------------------------------------------------------------

    private fun hasPermission(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            appContext.checkSelfPermission(Manifest.permission.NEARBY_WIFI_DEVICES) ==
            PackageManager.PERMISSION_GRANTED

    /**
     * A fresh configuration context has its own ContextImpl and therefore a
     * fresh cached NsdManager (and NSD resolve slot) on pre-API-34 devices.
     */
    private fun getServiceManager(fresh: Boolean): NsdManager? {
        val ctx = if (fresh) {
            runCatching {
                appContext.createConfigurationContext(appContext.resources.configuration)
            }.getOrDefault(appContext)
        } else {
            appContext
        }
        val manager = ctx.getSystemService(Context.NSD_SERVICE) as? NsdManager
        if (manager != null) managerContext = ctx
        return manager
    }

    private fun beginDiscovery() {
        if (!started) return
        if (!hasPermission()) {
            // MainActivity asks for the permission and calls refresh() on grant.
            return
        }
        val manager = nsd ?: getServiceManager(fresh = false)?.also { nsd = it } ?: return

        // A new listener per session: if the previous stop is still being
        // processed by the framework, reusing its listener would throw
        // "listener already in use". Stale callbacks are ignored by identity.
        val session = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(serviceType: String) {
                handler.post {
                    if (listener !== this) return@post
                    discoveryFailures = 0
                }
            }

            override fun onDiscoveryStopped(serviceType: String) = Unit

            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                handler.post {
                    if (listener !== this) return@post
                    Log.w(TAG, "mDNS discovery failed to start ($errorCode); will retry")
                    listener = null
                    discoveryFailures++
                    scheduleRestart(discoveryBackoff())
                }
            }

            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit

            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                handler.post {
                    if (listener !== this) return@post
                    val name = serviceInfo.serviceName ?: return@post
                    candidates[name] = serviceInfo
                    maybeResolve()
                }
            }

            override fun onServiceLost(serviceInfo: NsdServiceInfo) {
                handler.post {
                    if (listener !== this) return@post
                    candidates.remove(serviceInfo.serviceName)
                }
            }
        }
        listener = session
        runCatching {
            manager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, session)
        }.onFailure {
            Log.w(TAG, "mDNS discovery unavailable; will retry", it)
            if (listener === session) listener = null
            discoveryFailures++
            scheduleRestart(discoveryBackoff())
        }
    }

    private fun discoveryBackoff(): Long =
        minOf(30_000L, 2_000L * discoveryFailures.coerceAtLeast(1))

    private fun refreshInternal() {
        if (!started || resolving) return
        lastRefreshAt = System.currentTimeMillis()
        val manager = nsd ?: return
        val previous = listener
        listener = null
        candidates.clear()
        if (previous != null) runCatching { manager.stopServiceDiscovery(previous) }
        scheduleRestart(RESTART_GAP_MS)
    }

    private fun scheduleRestart(delayMs: Long, recreateManager: Boolean = false) {
        if (!started) return
        restartRunnable?.let { handler.removeCallbacks(it) }
        val run = Runnable {
            restartRunnable = null
            if (!started) return@Runnable
            if (recreateManager) {
                nsd = getServiceManager(fresh = true)
                discoveryFailures = 0
            }
            beginDiscovery()
        }
        restartRunnable = run
        handler.postDelayed(run, delayMs.coerceAtLeast(100L))
    }

    private fun schedulePeriodic() {
        periodicRunnable?.let { handler.removeCallbacks(it) }
        val run = object : Runnable {
            override fun run() {
                if (!started) return
                periodicRunnable = null
                if (shouldResolve() && hasPermission() && !resolving) {
                    refreshInternal()
                }
                schedulePeriodic()
            }
        }
        periodicRunnable = run
        handler.postDelayed(run, PERIODIC_MS)
    }

    /**
     * Throws away the current discovery + resolver client and starts over
     * with a freshly created NsdManager. This is the only way to recover on
     * older Android versions when a resolve never completes and wedges the
     * process-wide resolve slot.
     */
    private fun recoverManager() {
        if (!started) return
        cancelResolveState()
        val oldManager = nsd
        val oldListener = listener
        listener = null
        candidates.clear()
        if (oldListener != null) runCatching { oldManager?.stopServiceDiscovery(oldListener) }
        nsd = null
        scheduleRestart(RECOVER_DELAY_MS, recreateManager = true)
    }

    // -----------------------------------------------------------------------
    // Resolution — strictly one at a time
    // -----------------------------------------------------------------------

    private fun maybeResolve() {
        if (!started || resolving || !hasPermission() || !shouldResolve()) return
        val now = System.currentTimeMillis()
        val cooldownLeft = RESOLVE_COOLDOWN_MS - (now - lastDeliveredAt)
        if (cooldownLeft > 0) {
            scheduleMaybeResolve(cooldownLeft)
            return
        }
        val manager = nsd ?: return
        val entry = candidates.entries.firstOrNull() ?: return
        val name = entry.key
        val serviceInfo = entry.value
        val token = ++resolveToken
        resolving = true
        resolveName = name

        val timeout = Runnable {
            if (token != resolveToken) return@Runnable
            Log.w(TAG, "mDNS resolve timed out for $name; resetting discovery")
            candidates.remove(name)
            recoverManager()
        }
        resolveTimeout = timeout
        handler.postDelayed(timeout, RESOLVE_TIMEOUT_MS)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val executor = Executors.newSingleThreadExecutor()
            resolveExecutor = executor
            val callback = object : NsdManager.ServiceInfoCallback {
                override fun onServiceInfoCallbackRegistrationFailed(errorCode: Int) {
                    handler.post {
                        if (token != resolveToken) return@post
                        Log.w(TAG, "mDNS service callback failed ($errorCode)")
                        finishResolve(token, null)
                    }
                }

                override fun onServiceUpdated(updated: NsdServiceInfo) {
                    handler.post {
                        if (token != resolveToken) return@post
                        // Android 14+ may fire an initial update before the
                        // A/AAAA records arrive; wait for a usable address
                        // instead of unregistering the callback prematurely.
                        val hostPort = updated.toHostPort() ?: return@post
                        finishResolve(token, hostPort)
                    }
                }

                override fun onServiceLost() = Unit
                override fun onServiceInfoCallbackUnregistered() = Unit
            }
            resolveCallback = callback
            runCatching {
                manager.registerServiceInfoCallback(serviceInfo, executor, callback)
            }.onFailure {
                handler.post {
                    if (token != resolveToken) return@post
                    Log.w(TAG, "mDNS service callback unavailable", it)
                    finishResolve(token, null)
                }
            }
        } else {
            @Suppress("DEPRECATION")
            val resolveListener = object : NsdManager.ResolveListener {
                override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {
                    handler.post {
                        if (token != resolveToken) return@post
                        if (errorCode == NsdManager.FAILURE_ALREADY_ACTIVE) {
                            Log.w(TAG, "mDNS resolver busy ($errorCode); resetting discovery")
                            candidates.remove(name)
                            recoverManager()
                        } else {
                            Log.w(TAG, "mDNS resolve failed ($errorCode)")
                            finishResolve(token, null)
                        }
                    }
                }

                override fun onServiceResolved(info: NsdServiceInfo) {
                    handler.post {
                        if (token != resolveToken) return@post
                        finishResolve(token, info.toHostPort())
                    }
                }
            }
            runCatching {
                @Suppress("DEPRECATION")
                manager.resolveService(serviceInfo, resolveListener)
            }.onFailure {
                handler.post {
                    if (token != resolveToken) return@post
                    Log.w(TAG, "mDNS resolve unavailable", it)
                    finishResolve(token, null)
                }
            }
        }
    }

    private fun finishResolve(token: Int, hostPort: String?) {
        if (token != resolveToken) return
        resolveTimeout?.let { handler.removeCallbacks(it) }
        resolveTimeout = null
        unregisterServiceInfoCallback()
        resolveExecutor?.shutdownNow()
        resolveExecutor = null
        resolving = false
        val name = resolveName
        resolveName = null
        if (name != null) candidates.remove(name)

        if (hostPort != null) {
            lastDeliveredAt = System.currentTimeMillis()
            Log.i(TAG, "mDNS found $hostPort")
            onFound?.invoke(hostPort)
        }
        // Try another announcement (if any) after a short pause so the
        // ViewModel has time to probe and start connecting to this one.
        scheduleMaybeResolve(RESOLVE_COOLDOWN_MS)
    }

    private fun scheduleMaybeResolve(delayMs: Long) {
        if (!started) return
        cooldownRunnable?.let { handler.removeCallbacks(it) }
        val run = Runnable {
            cooldownRunnable = null
            maybeResolve()
        }
        cooldownRunnable = run
        handler.postDelayed(run, delayMs.coerceAtLeast(50L))
    }

    private fun cancelResolveState() {
        resolveToken++
        resolveTimeout?.let { handler.removeCallbacks(it) }
        resolveTimeout = null
        unregisterServiceInfoCallback()
        resolveExecutor?.shutdownNow()
        resolveExecutor = null
        resolving = false
        resolveName = null
    }

    private fun unregisterServiceInfoCallback() {
        val callback = resolveCallback ?: return
        resolveCallback = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            runCatching { nsd?.unregisterServiceInfoCallback(callback) }
        }
    }

    private fun NsdServiceInfo.toHostPort(): String? {
        val addresses = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            hostAddresses
        } else {
            @Suppress("DEPRECATION")
            listOfNotNull(host)
        }
        val address = addresses.firstOrNull {
            it is Inet4Address && !it.isLoopbackAddress && !it.isAnyLocalAddress
        } ?: addresses.firstOrNull {
            it is Inet6Address &&
                !it.isLoopbackAddress &&
                !it.isAnyLocalAddress &&
                !it.isLinkLocalAddress
        } ?: return null
        if (port <= 0) return null
        val hostText = address.hostAddress?.substringBefore('%') ?: return null
        return when (address) {
            is Inet6Address -> "[$hostText]:$port"
            else -> "$hostText:$port"
        }
    }

    private companion object {
        const val TAG = "RobinDiscovery"
        const val SERVICE_TYPE = "_robin._tcp."
        const val PERIODIC_MS = 15_000L
        const val RESTART_GAP_MS = 750L
        const val RECOVER_DELAY_MS = 500L
        const val RESOLVE_TIMEOUT_MS = 5_000L
        const val RESOLVE_COOLDOWN_MS = 1_500L
        const val MIN_REFRESH_INTERVAL_MS = 5_000L
    }
}
