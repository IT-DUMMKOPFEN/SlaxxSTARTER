//! Programme starten, Autostart.

use std::fs;
use std::path::Path;
use std::process::{Command, Stdio};

use crate::desktop::{home, in_path};

fn spawn_detached(mut cmd: Command) -> Result<(), String> {
    use std::os::unix::process::CommandExt;
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .current_dir(home())
        .process_group(0);
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    // Kind im Hintergrund einsammeln, damit keine Zombies bleiben
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// Entfernt Feldcodes wie %U, %f aus einer Exec-Zeile.
pub fn strip_field_codes(exec: &str) -> String {
    let mut out = String::new();
    let mut chars = exec.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '%' {
            match chars.next() {
                Some('%') => out.push('%'),
                Some(_) => {}
                None => {}
            }
        } else {
            out.push(c);
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn launch(desktop: Option<String>, exec: String, terminal: bool) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        // .app-Bundle direkt öffnen
        if let Some(d) = desktop.as_ref().filter(|d| d.trim_end_matches('/').ends_with(".app") && Path::new(d).exists()) {
            return mac_open(&[d.as_str()]);
        }
        let cmdline = strip_field_codes(&exec);
        if cmdline.is_empty() {
            return Err("Kein Befehl angegeben".into());
        }
        // Befehl ist nur ein Pfad (z. B. per „Durchsuchen…“ gewählt)?
        let target = unquote(&cmdline);
        let tp = Path::new(target.trim_end_matches('/'));
        if target.trim_end_matches('/').ends_with(".app") || tp.is_dir() {
            if !tp.exists() {
                return Err(format!("Nicht gefunden: {target}"));
            }
            return mac_open(&[target.trim_end_matches('/')]);
        }
        if tp.is_file() && !is_executable(tp) {
            // Dokument: mit der zugehörigen App öffnen
            return mac_open(&[target.as_str()]);
        }
        if terminal {
            let script = format!(
                "tell application \"Terminal\"\nactivate\ndo script \"{}\"\nend tell",
                cmdline.replace('\\', "\\\\").replace('"', "\\\"")
            );
            let mut c = Command::new("/usr/bin/osascript");
            c.arg("-e").arg(script);
            return spawn_detached(c);
        }
        let mut c = Command::new("/bin/sh");
        c.arg("-c").arg(format!("({cmdline}) >/dev/null 2>&1 &"));
        return spawn_detached(c);
    }
    #[allow(unreachable_code)]
    if let Some(d) = desktop.filter(|d| !d.is_empty() && Path::new(d).is_file()) {
        if in_path("gio") {
            let mut c = Command::new("gio");
            c.args(["launch", &d]);
            if spawn_detached(c).is_ok() {
                return Ok(());
            }
        }
        if let Some(id) = Path::new(&d).file_stem().map(|s| s.to_string_lossy().to_string()) {
            if in_path("gtk-launch") {
                let mut c = Command::new("gtk-launch");
                c.arg(id);
                if spawn_detached(c).is_ok() {
                    return Ok(());
                }
            }
        }
    }
    let cmdline = strip_field_codes(&exec);
    if cmdline.is_empty() {
        return Err("Kein Befehl angegeben".into());
    }
    let full = if terminal {
        let term = if in_path("x-terminal-emulator") { "x-terminal-emulator" } else { "gnome-terminal" };
        format!("{term} -e sh -c {}", shell_quote(&cmdline))
    } else {
        cmdline
    };
    let mut c = Command::new("sh");
    c.arg("-c").arg(format!("({full}) >/dev/null 2>&1 &"));
    spawn_detached(c)
}

/// macOS: „open“ aufrufen und Fehlermeldung zurückgeben, falls es scheitert.
#[cfg(target_os = "macos")]
fn mac_open(args: &[&str]) -> Result<(), String> {
    let out = Command::new("/usr/bin/open")
        .args(args)
        .current_dir(home())
        .stdin(Stdio::null())
        .output()
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(())
    } else {
        let msg = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if msg.is_empty() { format!("open: Fehlercode {:?}", out.status.code()) } else { msg })
    }
}

/// Einfache Anführungszeichen um einen Pfad entfernen ('/pfad/zu/X.app' → /pfad/zu/X.app).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn unquote(s: &str) -> String {
    let t = s.trim();
    let inner = if (t.starts_with('\'') && t.ends_with('\'')) || (t.starts_with('"') && t.ends_with('"')) {
        if t.len() >= 2 { &t[1..t.len() - 1] } else { t }
    } else {
        t
    };
    inner.replace("'\\''", "'")
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn is_executable(p: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    fs::metadata(p).map(|m| m.permissions().mode() & 0o111 != 0).unwrap_or(false)
}

pub fn shell_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

#[cfg(target_os = "macos")]
fn launch_agent() -> std::path::PathBuf {
    home().join("Library/LaunchAgents/de.itdummkopfen.slaxxstarter.plist")
}

#[cfg(target_os = "macos")]
pub fn set_autostart(enable: bool) -> Result<(), String> {
    let file = launch_agent();
    if !enable {
        if file.exists() {
            fs::remove_file(&file).map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    if let Some(dir) = file.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let exe = std::env::current_exe().map(|p| p.to_string_lossy().to_string()).map_err(|e| e.to_string())?;
    let esc = exe.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
    let content = format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict>\n<key>Label</key><string>de.itdummkopfen.slaxxstarter</string>\n<key>ProgramArguments</key><array><string>{esc}</string></array>\n<key>RunAtLoad</key><true/>\n</dict></plist>\n"
    );
    fs::write(&file, content).map_err(|e| e.to_string())
}

#[cfg(target_os = "macos")]
pub fn autostart_enabled() -> bool {
    launch_agent().exists()
}

#[cfg(not(target_os = "macos"))]
pub fn set_autostart(enable: bool) -> Result<(), String> {
    let dir = home().join(".config/autostart");
    let file = dir.join("slaxxstarter.desktop");
    if !enable {
        if file.exists() {
            fs::remove_file(&file).map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let exe = std::env::var("APPIMAGE").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| {
        std::env::current_exe()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|_| "slaxxstarter".into())
    });
    let content = format!(
        "[Desktop Entry]\nType=Application\nName=SlaxxSTARTER\nComment=Dock und Launchpad\nExec=\"{exe}\"\nIcon=slaxxstarter\nTerminal=false\nX-GNOME-Autostart-enabled=true\nX-GNOME-Autostart-Delay=3\n"
    );
    fs::write(&file, content).map_err(|e| e.to_string())
}

#[cfg(not(target_os = "macos"))]
pub fn autostart_enabled() -> bool {
    home().join(".config/autostart/slaxxstarter.desktop").exists()
}
