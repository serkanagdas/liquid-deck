//! mDNS/DNS-SD announcement so the phone can find this PC by service name
//! instead of remembering a DHCP address that changes between boots.
//!
//! The service is announced as `_robin._tcp` with instance `Robin-<hostname>`;
//! the Android app listens for that type (NSD), resolves the address/port and
//! reconnects to it whenever the saved address stops answering. Announcing
//! requires a LAN-reachable bind: a loopback-only server is never announced,
//! because a phone could not reach the advertised address anyway.

use std::{net::SocketAddr, time::Duration};

use mdns_sd::{IfKind, ServiceDaemon, ServiceInfo};

/// DNS-SD service type (with the `.local.` suffix the daemon expects).
pub const SERVICE_TYPE: &str = "_robin._tcp.local.";

/// A registered mDNS service; dropping it (after [`Self::shutdown`]) withdraws
/// the announcement with goodbye packets.
pub struct Advertisement {
    daemon: ServiceDaemon,
    fullname: String,
    /// Human-readable label for the startup banner, e.g. `Robin-pc-linux._robin._tcp.local.`.
    pub label: String,
}

impl Advertisement {
    /// Announce `bind`'s port over mDNS. Returns `None` (with a warning) when
    /// mDNS cannot start — discovery is a convenience, never a reason to
    /// refuse to serve.
    ///
    /// When `bind` is an unspecified address (`0.0.0.0` / `::`), `mdns-sd`'s
    /// automatic interface tracking (`enable_addr_auto`) is used so mDNS still
    /// comes up when the server starts at OS login before DHCP finishes, and
    /// follows subsequent IP changes or sleep/wake cycles.
    pub fn start(bind: SocketAddr, version: &str) -> Option<Self> {
        let hostname = sysinfo::System::host_name()
            .map(|name| sanitize(&name))
            .filter(|name| !name.is_empty())
            .unwrap_or_else(|| "robin".to_string());
        let os = std::env::consts::OS;
        let instance = instance_name(&hostname, os);
        let host_name = mdns_host_name(&hostname, os);
        let props: [(&str, &str); 3] = [("host", &hostname), ("os", os), ("version", version)];

        let daemon = match ServiceDaemon::new() {
            Ok(daemon) => daemon,
            Err(error) => {
                eprintln!("liquid-deck: mDNS başlatılamadı ({error}); telefon IP ile bağlanacak.");
                return None;
            }
        };

        // Match advertised address family to the TCP listener so an IPv4-only
        // `--lan` bind (`0.0.0.0`) never advertises unreachable IPv6 addresses.
        if bind.ip().is_ipv4() {
            let _ = daemon.disable_interface(IfKind::IPv6);
        } else if !bind.ip().is_unspecified() {
            let _ = daemon.disable_interface(IfKind::IPv4);
        }

        let info = if bind.ip().is_unspecified() {
            match ServiceInfo::new(
                SERVICE_TYPE,
                &instance,
                &host_name,
                "",
                bind.port(),
                &props[..],
            ) {
                Ok(info) => info.enable_addr_auto(),
                Err(error) => {
                    eprintln!("liquid-deck: mDNS kaydı oluşturulamadı ({error}).");
                    let _ = daemon.shutdown();
                    return None;
                }
            }
        } else {
            let ip_text = bind.ip().to_string();
            match ServiceInfo::new(
                SERVICE_TYPE,
                &instance,
                &host_name,
                &[ip_text.as_str()][..],
                bind.port(),
                &props[..],
            ) {
                Ok(info) => info,
                Err(error) => {
                    eprintln!("liquid-deck: mDNS kaydı oluşturulamadı ({error}).");
                    let _ = daemon.shutdown();
                    return None;
                }
            }
        };
        let fullname = info.get_fullname().to_string();
        if let Err(error) = daemon.register(info) {
            eprintln!("liquid-deck: mDNS kaydı yapılamadı ({error}); telefon IP ile bağlanacak.");
            let _ = daemon.shutdown();
            return None;
        }
        Some(Self {
            daemon,
            fullname: fullname.clone(),
            label: fullname,
        })
    }

    /// Withdraw the announcement (goodbye packets) and stop the daemon.
    pub fn shutdown(self) {
        if let Ok(receiver) = self.daemon.unregister(&self.fullname) {
            let _ = receiver.recv_timeout(Duration::from_millis(500));
        }
        let _ = self.daemon.shutdown();
    }
}

/// Distinct service instance name per host + OS so dual-boot switches on the
/// same PC never collide with a stale mDNS cache entry from the other OS.
fn instance_name(hostname: &str, os: &str) -> String {
    let suffix = format!("-{}", sanitize(os));
    let prefix = "Robin-";
    let max_host = 63usize.saturating_sub(prefix.len() + suffix.len());
    let trimmed = hostname.get(..max_host).unwrap_or(hostname).trim_end_matches('-');
    format!("{prefix}{trimmed}{suffix}")
}

/// Dedicated `.local.` host target so our A records never collide with the OS
/// mDNS responder (`avahi-daemon` / Windows `dnscache`) owning `<host>.local.`
/// and its IPv6 link-local AAAA records.
fn mdns_host_name(hostname: &str, os: &str) -> String {
    let label = sanitize(&format!("robin-{hostname}-{os}"));
    format!("{label}.local.")
}

/// Lowercase DNS-label-safe form of a hostname: `[a-z0-9-]`, trimmed.
fn sanitize(name: &str) -> String {
    let mut out: String = name
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() {
                ch.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    while out.starts_with('-') {
        out.remove(0);
    }
    while out.ends_with('-') {
        out.pop();
    }
    out.truncate(63);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_makes_dns_labels() {
        assert_eq!(sanitize("iskenderPC"), "iskenderpc");
        assert_eq!(sanitize("--My PC!!--"), "my-pc");
        assert_eq!(sanitize(""), "");
        assert_eq!(sanitize("a".repeat(80).as_str()).len(), 63);
    }

    #[test]
    fn dual_boot_names_are_distinct_and_dns_safe() {
        let lin_inst = instance_name("serkan-pc", "linux");
        let win_inst = instance_name("serkan-pc", "windows");
        assert_ne!(lin_inst, win_inst);
        assert_eq!(lin_inst, "Robin-serkan-pc-linux");
        assert_eq!(win_inst, "Robin-serkan-pc-windows");

        let lin_host = mdns_host_name("serkan-pc", "linux");
        let win_host = mdns_host_name("serkan-pc", "windows");
        assert_ne!(lin_host, win_host);
        assert_eq!(lin_host, "robin-serkan-pc-linux.local.");
        assert_eq!(win_host, "robin-serkan-pc-windows.local.");

        let long_host = "a".repeat(80);
        assert!(instance_name(&long_host, "windows").len() <= 63);
        let long_mdns = mdns_host_name(&long_host, "windows");
        assert!(long_mdns.strip_suffix(".local.").unwrap().len() <= 63);
    }
}
