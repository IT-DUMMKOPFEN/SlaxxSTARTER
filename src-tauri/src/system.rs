//! Programme starten, Autostart.

use std::fs;
use std::path::Path;
use std::process::{Command, Stdio};

use crate::desktop::{home, in_path};

/// Umgebung für gestartete Programme bereinigen: Variablen des AppImage (eigene, ältere
/// Bibliotheken) und unsere WebKit-Schalter dürfen nicht an andere Programme weitergehen –
/// sonst laden diese auf neueren Systemen falsche Bibliotheken und starten nicht.
pub fn clean_env(cmd: &mut Command) {
    const DROP: &[&str] = &[
        "LD_LIBRARY_PATH", "LD_PRELOAD", "GDK_PIXBUF_MODULE_FILE", "GDK_PIXBUF_MODULEDIR",
        "GIO_MODULE_DIR", "GIO_EXTRA_MODULES", "GSETTINGS_SCHEMA_DIR", "GTK_PATH", "GTK_DATA_PREFIX",
        "GTK_EXE_PREFIX", "GTK_IM_MODULE_FILE", "GST_PLUGIN_SYSTEM_PATH", "GST_PLUGIN_SYSTEM_PATH_1_0",
        "GST_PLUGIN_PATH", "GST_PLUGIN_PATH_1_0", "GST_PLUGIN_SCANNER", "GST_PLUGIN_SCANNER_1_0",
        "PYTHONHOME", "PYTHONPATH", "PERLLIB", "QT_PLUGIN_PATH", "APPDIR", "APPIMAGE", "ARGV0", "OWD",
        "WEBKIT_DISABLE_COMPOSITING_MODE", "WEBKIT_DISABLE_DMABUF_RENDERER",
    ];
    let appimage = std::env::var_os("APPIMAGE").is_some() || std::env::var_os("APPDIR").is_some();
    for v in DROP {
        cmd.env_remove(v);
    }
    if appimage {
        // vom AppImage erzwungen, nicht vom Nutzer
        cmd.env_remove("GDK_BACKEND");
    }
    if let Ok(appdir) = std::env::var("APPDIR") {
        if !appdir.is_empty() {
            for var in ["PATH", "XDG_DATA_DIRS", "XDG_CONFIG_DIRS"] {
                if let Ok(val) = std::env::var(var) {
                    let kept: Vec<&str> = val.split(':').filter(|p| !p.is_empty() && !p.starts_with(&appdir)).collect();
                    let fallback = match var {
                        "PATH" => "/usr/local/bin:/usr/bin:/bin",
                        "XDG_DATA_DIRS" => "/usr/local/share:/usr/share",
                        _ => "/etc/xdg",
                    };
                    cmd.env(var, if kept.is_empty() { fallback.to_string() } else { kept.join(":") });
                }
            }
        }
    }
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn spawn_detached(mut cmd: Command) -> Result<(), String> {
    use std::os::unix::process::CommandExt;
    clean_env(&mut cmd);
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

/// Startprogramm (gio, gtk-launch, open …) ausführen und auf sein Ergebnis warten.
/// Läuft es nach 4 s noch, gilt der Start als gelungen (es wird im Hintergrund eingesammelt).
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn run_launcher(mut cmd: Command) -> Result<(), String> {
    use std::io::Read;
    use std::os::unix::process::CommandExt;
    clean_env(&mut cmd);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .current_dir(home())
        .process_group(0);
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let start = std::time::Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                if status.success() {
                    return Ok(());
                }
                let mut err = String::new();
                if let Some(mut e) = child.stderr.take() {
                    let _ = e.read_to_string(&mut err);
                }
                let err = err.trim();
                return Err(if err.is_empty() { format!("Fehlercode {:?}", status.code()) } else { err.lines().last().unwrap_or(err).to_string() });
            }
            Ok(None) if start.elapsed() < std::time::Duration::from_secs(4) => {
                std::thread::sleep(std::time::Duration::from_millis(40));
            }
            Ok(None) => {
                std::thread::spawn(move || {
                    let _ = child.wait();
                });
                return Ok(());
            }
            Err(e) => return Err(e.to_string()),
        }
    }
}

/// Erstes Programm einer Befehlszeile (ohne VAR=… davor).
fn first_program(cmdline: &str) -> Option<String> {
    let mut rest = cmdline.trim();
    loop {
        let (tok, tail) = if let Some(q) = rest.strip_prefix('\'') {
            let end = q.find('\'')?;
            (q[..end].to_string(), &q[end + 1..])
        } else if let Some(q) = rest.strip_prefix('"') {
            let end = q.find('"')?;
            (q[..end].to_string(), &q[end + 1..])
        } else {
            let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
            (rest[..end].to_string(), &rest[end..])
        };
        let is_assign = tok.contains('=') && !tok.starts_with('/') && tok.chars().next().map(|c| c.is_ascii_alphabetic() || c == '_').unwrap_or(false);
        if tok == "env" || is_assign {
            rest = tail.trim_start();
            if rest.is_empty() {
                return None;
            }
            continue;
        }
        return if tok.is_empty() { None } else { Some(tok) };
    }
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
    let mut errors: Vec<String> = Vec::new();
    if let Some(d) = desktop.filter(|d| !d.is_empty() && Path::new(d).is_file()) {
        // 1) über die .desktop-Datei (wie das Mint-Menü)
        if in_path("gio") {
            let mut c = Command::new("gio");
            c.args(["launch", &d]);
            match run_launcher(c) {
                Ok(()) => return Ok(()),
                Err(e) => errors.push(format!("gio: {e}")),
            }
        }
        // 2) gtk-launch mit der Desktop-ID
        if let Some(id) = Path::new(&d).file_name().map(|s| s.to_string_lossy().to_string()) {
            if in_path("gtk-launch") {
                let mut c = Command::new("gtk-launch");
                c.arg(&id);
                match run_launcher(c) {
                    Ok(()) => return Ok(()),
                    Err(e) => errors.push(format!("gtk-launch: {e}")),
                }
            }
        }
    }
    // 3) den Befehl aus dem App-Eintrag selbst ausführen
    let cmdline = strip_field_codes(&exec);
    if cmdline.is_empty() {
        errors.push("Kein Befehl angegeben".into());
        return Err(errors.join(" · "));
    }
    if let Some(prog) = first_program(&cmdline) {
        let found = if prog.contains('/') { Path::new(&prog).exists() } else { in_path(&prog) };
        if !found {
            errors.push(format!("Programm nicht gefunden: {prog}"));
            return Err(errors.join(" · "));
        }
    }
    let full = if terminal {
        let term = if in_path("x-terminal-emulator") { "x-terminal-emulator" } else { "gnome-terminal" };
        format!("{term} -e sh -c {}", shell_quote(&cmdline))
    } else {
        cmdline
    };
    let mut c = Command::new("sh");
    c.arg("-c").arg(format!("({full}) >/dev/null 2>&1 &"));
    run_launcher(c).map_err(|e| {
        errors.push(e);
        errors.join(" · ")
    })
}

/// macOS: „open“ aufrufen und Fehlermeldung zurückgeben, falls es scheitert.
#[cfg(target_os = "macos")]
fn mac_open(args: &[&str]) -> Result<(), String> {
    let mut c = Command::new("/usr/bin/open");
    clean_env(&mut c);
    let out = c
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
