package com.liquiddeck.app.data

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import java.net.Inet4Address
import java.util.concurrent.Executors

/**
 * Listens for Robin servers announcing `_robin._tcp` over mDNS/DNS-SD.
 *
 * The PC's DHCP address changes between boots (and between the two
 * operating systems on a dual-boot machine), so a remembered `host:port`
 * goes stale. Instead of trusting it blindly, the ViewModel also starts
 * this discovery: the first announced Robin service that answers a probe
 * becomes the active host. Manual entry in Settings still overrides.
 */
class MdnsDiscovery(context: Context) {

    private val appContext = context.applicationContext
    private val nsdManager =
        appContext.getSystemService(Context.NSD_SERVICE) as? NsdManager
    private var multicastLock: WifiManager.MulticastLock? = null
    private var listener: NsdManager.DiscoveryListener? = null
    private var started = false
    private val handler = Handler(Looper.getMainLooper())

    fun start(onFound: (hostPort: String) -> Unit) {
        val manager = nsdManager ?: return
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

        val discoveryListener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(serviceType: String) = Unit
            override fun onDiscoveryStopped(serviceType: String) = Unit
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                Log.w(TAG, "mDNS discovery failed to start ($errorCode); saved address still used")
                stop()
            }

            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit
            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                resolve(manager, serviceInfo, onFound)
            }

            override fun onServiceLost(serviceInfo: NsdServiceInfo) = Unit
        }
        listener = discoveryListener
        beginDiscovery(manager, discoveryListener)
        scheduleRestart()
    }

    /**
     * NSD reports each service once per discovery session. If the PC's
     * address changes while this app stays open (OS switch, DHCP renewal),
     * restart discovery periodically so the renamed/readdressed service is
     * found again instead of the callback going stale.
     */
    private fun scheduleRestart() {
        handler.postDelayed({
            val manager = nsdManager ?: return@postDelayed
            val active = listener ?: return@postDelayed
            if (!started) return@postDelayed
            runCatching { manager.stopServiceDiscovery(active) }
            handler.postDelayed({
                if (started) beginDiscovery(manager, active)
                if (started) scheduleRestart()
            }, RESTART_GAP_MS)
        }, RESTART_MS)
    }

    private fun beginDiscovery(
        manager: NsdManager,
        discoveryListener: NsdManager.DiscoveryListener,
    ) {
        runCatching {
            manager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discoveryListener)
        }.onFailure {
            Log.w(TAG, "mDNS discovery unavailable; saved address still used", it)
            // The periodic restart scheduled by the caller retries anyway.
        }
    }

    fun stop() {
        started = false
        handler.removeCallbacksAndMessages(null)
        val manager = nsdManager
        listener?.let { active ->
            runCatching { manager?.stopServiceDiscovery(active) }
        }
        listener = null
        runCatching { multicastLock?.release() }
        multicastLock = null
    }

    private fun resolve(
        manager: NsdManager,
        serviceInfo: NsdServiceInfo,
        onFound: (hostPort: String) -> Unit,
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            runCatching {
                manager.registerServiceInfoCallback(
                    serviceInfo,
                    Executors.newSingleThreadExecutor(),
                    object : NsdManager.ServiceInfoCallback {
                        override fun onServiceInfoCallbackRegistrationFailed(errorCode: Int) {
                            Log.w(TAG, "mDNS service callback failed ($errorCode)")
                        }

                        override fun onServiceUpdated(updated: NsdServiceInfo) {
                            updated.toHostPort()?.let(onFound)
                        }

                        override fun onServiceLost() = Unit
                        override fun onServiceInfoCallbackUnregistered() = Unit
                    },
                )
            }
        } else {
            @Suppress("DEPRECATION")
            runCatching {
                manager.resolveService(
                    serviceInfo,
                    object : NsdManager.ResolveListener {
                        override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                            Log.w(TAG, "mDNS resolve failed ($errorCode)")
                        }

                        override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
                            serviceInfo.toHostPort()?.let(onFound)
                        }
                    },
                )
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun NsdServiceInfo.toHostPort(): String? {
        val address = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            hostAddresses.firstOrNull { it is Inet4Address } ?: hostAddresses.firstOrNull()
        } else {
            host
        } ?: return null
        if (port <= 0) return null
        return "${address.hostAddress}:$port"
    }

    private companion object {
        const val TAG = "RobinDiscovery"
        const val SERVICE_TYPE = "_robin._tcp."
        const val RESTART_MS = 30_000L
        const val RESTART_GAP_MS = 1_500L
    }
}
