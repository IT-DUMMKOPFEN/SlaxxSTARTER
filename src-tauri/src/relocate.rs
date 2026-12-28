//! Import einer App-Liste von einem anderen Rechner oder Betriebssystem:
//! Pfade in den IT-Dummkopfen-Ordner (~/IT-Dummkopfen/<App>) werden auf den
//! aktuellen Rechner umgeschrieben. Linux nutzt dort AppImages, macOS .app-Bundles
//! – deshalb wird das passende Startprogramm im Ordner neu gesucht.

use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

use crate::desktop;

#[derive(Clone, Copy, PartialEq)]
pub enum Status {
    Unchanged,
    Fixed,
    Missing,
}

fn home() -> PathBuf {
    desktop::home()
}

fn base_dir() -> PathBuf {
    home().join("IT-Dummkopfen")
}

/// Ordnername der App hinter „…/IT-Dummkopfen/“ (auch ~/Applications/IT-Dummkopfen/X.app).
fn dummkopfen_name(s: &str) -> Option<String> {
    let lower = s.to_lowercase();
    let key = "/it-dummkopfen/";
    let pos = lower.find(key)?;
    let rest = &s[pos + key.len()..];
    let end = rest.find(|c: char| c == '/' || c == '\'' || c == '"' || c == '\n').unwrap_or(rest.len());
    let mut name = rest[..end].trim().to_string();
    if let Some(n) = name.strip_suffix(".app") {
        name = n.to_string();
    }
    if name.is_empty() || name.starts_with('.') {
        return None;
    }
    Some(name)
}

/// Ersetzt ein fremdes Home-Verzeichnis (/home/x/…, /Users/x/…) durch das eigene.
fn fix_home(s: &str) -> String {
    let me = home().to_string_lossy().trim_end_matches('/').to_string();
    let mut out = String::with_capacity(s.len());
    let mut i = 0;
    while i < s.len() {
        let rest = &s[i..];
        let prefix = if rest.starts_with("/home/") {
            Some(6)
        } else if rest.starts_with("/Users/") {
            Some(7)
        } else {
            None
        };
        if let Some(pl) = prefix {
            let after = &rest[pl..];
            let ul = after.find(|c: char| c == '/' || c == '\'' || c == '"' || c == ' ').unwrap_or(after.len());
            if ul > 0 && after[ul..].starts_with('/') {
                out.push_str(&me);
                i += pl + ul;
                continue;
            }
        }
        let ch = rest.chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }
    // ~/… im Befehl ebenfalls ausschreiben, damit es überall funktioniert
    out.replace("~/IT-Dummkopfen/", &format!("{me}/IT-Dummkopfen/"))
}

fn walk(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > 3 {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let name = e.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        out.push(p.clone());
        // in .app-Bundles nicht hineinsuchen
        if p.is_dir() && !name.ends_with(".app") {
            walk(&p, depth + 1, out);
        }
    }
}

fn files_in(base: &Path) -> Vec<PathBuf> {
    let mut v = Vec::new();
    walk(base, 0, &mut v);
    v
}

fn ext_is(p: &Path, ext: &str) -> bool {
    p.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case(ext)).unwrap_or(false)
}

fn stem_lower(p: &Path) -> String {
    p.file_stem().map(|s| s.to_string_lossy().to_lowercase()).unwrap_or_default()
}

fn set(app: &mut Value, key: &str, v: Value) {
    if let Some(o) = app.as_object_mut() {
        o.insert(key.to_string(), v);
    }
}

fn get(app: &Value, key: &str) -> String {
    app.get(key).and_then(|v| v.as_str()).unwrap_or_default().to_string()
}

#[cfg(target_os = "linux")]
fn installer_desktop_file(name: &str) -> Option<PathBuf> {
    let dir = home().join(".local/share/applications");
    let want = format!("X-IT-Dummkopfen-App={name}");
    for e in fs::read_dir(dir).ok()?.flatten() {
        let p = e.path();
        if !ext_is(&p, "desktop") {
            continue;
        }
        if let Ok(t) = fs::read_to_string(&p) {
            if t.lines().any(|l| l.trim().eq_ignore_ascii_case(&want)) {
                return Some(p);
            }
        }
    }
    None
}

/// Startprogramm einer IT-Dummkopfen-App auf diesem System setzen.
#[cfg(target_os = "linux")]
fn resolve_dummkopfen(app: &mut Value, name: &str, base: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    // 1. Eintrag, den der IT-DUMMKOPFEN Installer angelegt hat
    if let Some(df) = installer_desktop_file(name) {
        if let Some(d) = desktop::parse_file(&df, "de", false) {
            set(app, "exec", Value::String(d.exec));
            if !d.icon.is_empty() {
                set(app, "icon", Value::String(d.icon));
            }
            set(app, "desktop", Value::String(d.path));
            set(app, "desktopId", Value::String(d.id));
            set(app, "customExec", Value::Bool(false));
            return true;
        }
    }
    // 2. AppImage bzw. ausführbare Datei im Ordner suchen
    let files = files_in(base);
    let lname = name.to_lowercase();
    let launcher = files
        .iter()
        .find(|p| ext_is(p, "appimage") && stem_lower(p) == lname)
        .or_else(|| files.iter().find(|p| ext_is(p, "appimage")))
        .or_else(|| {
            files.iter().find(|p| {
                p.is_file()
                    && stem_lower(p) == lname
                    && fs::metadata(p).map(|m| m.permissions().mode() & 0o111 != 0).unwrap_or(false)
            })
        })
        .cloned();
    let Some(l) = launcher else { return false };
    set(app, "exec", Value::String(crate::system::shell_quote(&l.to_string_lossy())));
    set(app, "desktop", Value::String(String::new()));
    set(app, "customExec", Value::Bool(true));
    let icon = get(app, "icon");
    if icon.is_empty() || icon.ends_with(".icns") || (icon.starts_with('/') && !Path::new(&icon).exists()) {
        let img = files
            .iter()
            .filter(|p| ext_is(p, "png") || ext_is(p, "svg"))
            .find(|p| {
                let s = stem_lower(p);
                s.contains("icon") || s == lname
            })
            .or_else(|| files.iter().find(|p| ext_is(p, "png") || ext_is(p, "svg")));
        if let Some(i) = img {
            set(app, "icon", Value::String(i.to_string_lossy().to_string()));
        }
    }
    true
}

#[cfg(target_os = "macos")]
fn resolve_dummkopfen(app: &mut Value, name: &str, base: &Path) -> bool {
    let link = home().join("Applications/IT-Dummkopfen").join(format!("{name}.app"));
    let lname = name.to_lowercase();
    let bundle = if link.is_dir() {
        Some(link)
    } else {
        let files = files_in(base);
        files
            .iter()
            .find(|p| ext_is(p, "app") && stem_lower(p) == lname)
            .or_else(|| files.iter().find(|p| ext_is(p, "app")))
            .cloned()
    };
    let Some(b) = bundle else { return false };
    let Some(d) = crate::macapps::parse_app(&b) else { return false };
    set(app, "exec", Value::String(d.exec));
    if !d.icon.is_empty() {
        set(app, "icon", Value::String(d.icon));
    }
    set(app, "desktop", Value::String(d.path));
    set(app, "desktopId", Value::String(d.id));
    set(app, "customExec", Value::Bool(false));
    true
}

pub fn relocate(app: &mut Value) -> Status {
    let fields = ["exec", "desktop", "icon"];
    let before: Vec<String> = fields.iter().map(|k| get(app, k)).collect();
    let name = before.iter().find_map(|s| dummkopfen_name(s));
    // erst das fremde Home-Verzeichnis ersetzen
    for (k, v) in fields.iter().zip(before.iter()) {
        if !v.is_empty() {
            set(app, k, Value::String(fix_home(v)));
        }
    }
    if let Some(n) = name {
        let base = base_dir().join(&n);
        if !base.is_dir() || !resolve_dummkopfen(app, &n, &base) {
            return Status::Missing;
        }
    }
    let after: Vec<String> = fields.iter().map(|k| get(app, k)).collect();
    if after != before {
        Status::Fixed
    } else {
        Status::Unchanged
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert_eq!(dummkopfen_name("'/home/a/IT-Dummkopfen/SlaxxREC/SlaxxREC.AppImage'").as_deref(), Some("SlaxxREC"));
        assert_eq!(dummkopfen_name("open -a '/Users/b/Applications/IT-Dummkopfen/SlaxxCUT.app'").as_deref(), Some("SlaxxCUT"));
        assert_eq!(dummkopfen_name("/usr/bin/gimp"), None);
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn mac_to_linux() {
        let h = std::env::temp_dir().join("slaxx-reloc-test");
        let _ = fs::remove_dir_all(&h);
        let d = h.join("IT-Dummkopfen/SlaxxREC");
        fs::create_dir_all(&d).unwrap();
        fs::write(d.join("SlaxxREC.AppImage"), "x").unwrap();
        fs::write(d.join("icon.png"), "x").unwrap();
        std::env::set_var("HOME", &h);
        let mut a = serde_json::json!({"name": "SlaxxREC", "exec": "open -a '/Users/bob/Applications/IT-Dummkopfen/SlaxxREC.app'",
            "desktop": "/Users/bob/Applications/IT-Dummkopfen/SlaxxREC.app", "icon": "/Users/bob/Applications/IT-Dummkopfen/SlaxxREC.app/Contents/Resources/icon.icns"});
        assert!(relocate(&mut a) == Status::Fixed);
        assert_eq!(get(&a, "exec"), format!("'{}'", d.join("SlaxxREC.AppImage").display()));
        assert_eq!(get(&a, "icon"), d.join("icon.png").display().to_string());
        assert_eq!(get(&a, "desktop"), "");
        let mut b = serde_json::json!({"name": "Fehlt", "exec": "'/Users/bob/IT-Dummkopfen/Fehlt/Fehlt.app'", "desktop": "", "icon": ""});
        assert!(relocate(&mut b) == Status::Missing);
    }

    #[test]
    fn home_fix() {
        std::env::set_var("HOME", "/home/me");
        assert_eq!(fix_home("'/Users/bob/IT-Dummkopfen/X/X.app'"), "'/home/me/IT-Dummkopfen/X/X.app'");
        assert_eq!(fix_home("/usr/bin/gimp %U"), "/usr/bin/gimp %U");
        assert_eq!(fix_home("/home/alice/bin/tool --x /home/alice/f"), "/home/me/bin/tool --x /home/me/f");
    }
}
