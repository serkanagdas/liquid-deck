//! mDNS/DNS-SD announcement so the phone can find this PC by service name
//! instead of remembering a DHCP address that changes between boots.
//!
//! The service is announced as `_robin._tcp` with instance `Robin-<hostname>`;
//! the Android app listens for that type (NSD), resolves the address/port and
//! reconnects to it whenever the saved address stops answering. Announcing
//! requires a LAN-reachable bind: a loopback-only server is never announced,
//! because a phone could not reach the advertised address anyway.

use std::{net::SocketAddr, time::Duration};

use mdns_sd::{ServiceDaemon, ServiceInfo};

/// DNS-SD service type (with the `.local.` suffix the daemon expects).
pub const SERVICE_TYPE: &str = "_robin._tcp.local.";

/// A registered mDNS service; dropping it (after [`Self::shutdown`]) withdraws
/// the announcement with goodbye packets.
pub struct Advertisement {
    daemon: ServiceDaemon,
    fullname: String,
    /// Human-readable label for the startup banner, e.g. `Robin-PC._robin._tcp`.
    pub label: String,
}

impl Advertisement {
    /// Announce `bind`'s port on `ip`. Returns `None` (with a warning) when
    /// mDNS cannot start — discovery is a convenience, never a reason to
    /// refuse to serve.
    pub fn start(bind: SocketAddr, ip: std::net::IpAddr, version: &str) -> Option<Self> {
        let hostname = sysinfo::System::host_name()
            .map(|name| sanitize(&name))
            .filter(|name| !name.is_empty())
            .unwrap_or_else(|| "robin".to_string());
        let instance = format!("Robin-{hostname}");
        let host_name = format!("{hostname}.local.");
        let props: [(&str, &str); 2] = [("host", &hostname), ("version", version)];

        let daemon = match ServiceDaemon::new() {
            Ok(daemon) => daemon,
            Err(error) => {
                eprintln!("liquid-deck: mDNS başlatılamadı ({error}); telefon IP ile bağlanacak.");
                return None;
            }
        };
        let ip_text = ip.to_string();
        let info = match ServiceInfo::new(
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
                return None;
            }
        };
        let fullname = info.get_fullname().to_string();
        if let Err(error) = daemon.register(info) {
            eprintln!("liquid-deck: mDNS kaydı yapılamadı ({error}); telefon IP ile bağlanacak.");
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
}
