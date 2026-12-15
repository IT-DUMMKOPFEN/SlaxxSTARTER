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

pub fn shell_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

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

pub fn autostart_enabled() -> bool {
    home().join(".config/autostart/slaxxstarter.desktop").exists()
}
