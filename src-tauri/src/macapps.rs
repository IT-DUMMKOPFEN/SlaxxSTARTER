//! macOS: Programme aus den Programme-Ordnern lesen (.app-Bundles).

use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::desktop::{home, DesktopApp};
use crate::system::shell_quote;

fn app_dirs() -> Vec<PathBuf> {
    vec![
        PathBuf::from("/Applications"),
        PathBuf::from("/Applications/Utilities"),
        PathBuf::from("/System/Applications"),
        PathBuf::from("/System/Applications/Utilities"),
        home().join("Applications"),
    ]
}

/// Info.plist (auch binär) über plutil als JSON lesen.
fn read_plist(path: &Path) -> Option<Value> {
    let out = Command::new("/usr/bin/plutil")
        .args(["-convert", "json", "-o", "-"])
        .arg(path)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    serde_json::from_slice(&out.stdout).ok()
}

/// Apple-Kategorie → freedesktop-ähnliche Kategorie (für das automatische Einsortieren).
fn map_category(cat: &str) -> Vec<String> {
    let c = cat.trim_start_matches("public.app-category.");
    let v: &[&str] = match c {
        "music" => &["Audio", "Music"],
        "video" | "entertainment" => &["Video", "AudioVideo"],
        "graphics-design" | "photography" => &["Graphics"],
        "developer-tools" => &["Development"],
        "utilities" | "productivity" | "business" | "finance" | "reference" => &["Utility"],
        "games" | "arcade-games" | "action-games" | "adventure-games" | "board-games" | "puzzle-games" | "simulation-games" => &["Game"],
        "education" => &["Education"],
        "social-networking" | "news" => &["Network"],
        _ => &[],
    };
    v.iter().map(|s| s.to_string()).collect()
}

pub fn parse_app(path: &Path) -> Option<DesktopApp> {
    let path = PathBuf::from(path.to_string_lossy().trim_end_matches('/'));
    if path.extension().and_then(|e| e.to_str()) != Some("app") || !path.is_dir() {
        return None;
    }
    let stem = path.file_stem()?.to_string_lossy().to_string();
    let info = read_plist(&path.join("Contents/Info.plist")).unwrap_or(Value::Null);
    let get = |k: &str| info.get(k).and_then(|v| v.as_str()).map(|s| s.to_string()).filter(|s| !s.is_empty());
    // Hintergrund-Helfer ohne Oberfläche weglassen
    if info.get("LSBackgroundOnly").and_then(|v| v.as_bool()).unwrap_or(false) {
        return None;
    }
    let name = get("CFBundleDisplayName").or_else(|| get("CFBundleName")).unwrap_or_else(|| stem.clone());
    let name = if name.chars().count() < 2 { stem.clone() } else { name };
    let res = path.join("Contents/Resources");
    let icon = get("CFBundleIconFile")
        .or_else(|| get("CFBundleIconName"))
        .map(|f| if f.ends_with(".icns") { f } else { format!("{f}.icns") })
        .map(|f| res.join(f))
        .filter(|p| p.is_file())
        .or_else(|| {
            // Notlösung: erstes .icns im Resources-Ordner
            fs::read_dir(&res).ok()?.flatten().map(|e| e.path()).find(|p| p.extension().and_then(|e| e.to_str()) == Some("icns"))
        })
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let p = path.to_string_lossy().to_string();
    Some(DesktopApp {
        id: get("CFBundleIdentifier").unwrap_or_else(|| p.clone()),
        name,
        comment: String::new(),
        exec: format!("open -a {}", shell_quote(&p)),
        icon,
        categories: get("LSApplicationCategoryType").map(|c| map_category(&c)).unwrap_or_default(),
        path: p,
        wm_class: String::new(),
        terminal: false,
        keywords: Vec::new(),
    })
}

pub fn list_apps() -> Vec<DesktopApp> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for dir in app_dirs() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        let mut entries: Vec<PathBuf> = rd.flatten().map(|e| e.path()).collect();
        entries.sort();
        for p in entries {
            let is_app = p.extension().and_then(|e| e.to_str()) == Some("app");
            if is_app {
                if let Some(a) = parse_app(&p) {
                    if seen.insert(a.id.clone()) {
                        out.push(a);
                    }
                }
            } else if p.is_dir() && dir.starts_with("/Applications") && p.file_name().map(|n| n != "Utilities").unwrap_or(true) {
                // Programme in Unterordnern, z. B. /Applications/VICE/x64sc.app
                if let Ok(sub) = fs::read_dir(&p) {
                    for e in sub.flatten() {
                        let sp = e.path();
                        if sp.extension().and_then(|e| e.to_str()) == Some("app") {
                            if let Some(a) = parse_app(&sp) {
                                if seen.insert(a.id.clone()) {
                                    out.push(a);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    out.retain(|a| a.id != "de.itdummkopfen.slaxxstarter");
    out.sort_by_key(|a| a.name.to_lowercase());
    out
}
