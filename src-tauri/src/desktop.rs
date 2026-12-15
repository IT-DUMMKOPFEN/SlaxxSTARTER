//! Liest .desktop-Dateien (die Einträge des Mint-Menüs).

use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DesktopApp {
    pub id: String,
    pub name: String,
    pub comment: String,
    pub exec: String,
    pub icon: String,
    pub categories: Vec<String>,
    pub path: String,
    pub wm_class: String,
    pub terminal: bool,
    pub keywords: Vec<String>,
}

pub fn home() -> PathBuf {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("/tmp"))
}

/// Alle XDG-Datenverzeichnisse in Prioritätsreihenfolge (Benutzer zuerst).
pub fn data_dirs() -> Vec<PathBuf> {
    let home = home();
    let mut v: Vec<PathBuf> = Vec::new();
    match std::env::var("XDG_DATA_HOME") {
        Ok(s) if !s.is_empty() => v.push(PathBuf::from(s)),
        _ => v.push(home.join(".local/share")),
    }
    let dirs = match std::env::var("XDG_DATA_DIRS") {
        Ok(s) if !s.is_empty() => s,
        _ => "/usr/local/share:/usr/share".to_string(),
    };
    for d in dirs.split(':').filter(|d| !d.is_empty()) {
        v.push(PathBuf::from(d));
    }
    v.push(home.join(".local/share/flatpak/exports/share"));
    v.push(PathBuf::from("/var/lib/flatpak/exports/share"));
    v.push(PathBuf::from("/var/lib/snapd/desktop"));
    v.push(PathBuf::from("/usr/share"));
    let mut seen = HashSet::new();
    v.retain(|p| seen.insert(p.clone()));
    v
}

pub fn list_apps(lang: &str) -> Vec<DesktopApp> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for d in data_dirs() {
        let appdir = d.join("applications");
        collect(&appdir, &appdir, lang, &mut seen, &mut out, 0);
    }
    out.sort_by_key(|a| a.name.to_lowercase());
    out
}

fn collect(
    root: &Path,
    dir: &Path,
    lang: &str,
    seen: &mut HashSet<String>,
    out: &mut Vec<DesktopApp>,
    depth: u32,
) {
    if depth > 3 {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else { return };
    let mut entries: Vec<PathBuf> = rd.flatten().map(|e| e.path()).collect();
    entries.sort();
    for path in entries {
        if path.is_dir() {
            collect(root, &path, lang, seen, out, depth + 1);
            continue;
        }
        if path.extension().and_then(|e| e.to_str()) != Some("desktop") {
            continue;
        }
        let id = path
            .strip_prefix(root)
            .map(|p| p.to_string_lossy().replace('/', "-"))
            .unwrap_or_default();
        if !seen.insert(id) {
            continue;
        }
        if let Some(app) = parse_file(&path, lang, true) {
            out.push(app);
        }
    }
}

fn unescape(v: &str) -> String {
    let mut out = String::with_capacity(v.len());
    let mut chars = v.chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            match chars.next() {
                Some('s') => out.push(' '),
                Some('n') => out.push('\n'),
                Some('t') => out.push('\t'),
                Some('r') => out.push('\r'),
                Some('\\') => out.push('\\'),
                Some(o) => {
                    out.push('\\');
                    out.push(o)
                }
                None => out.push('\\'),
            }
        } else {
            out.push(c);
        }
    }
    out
}

fn split_list(v: &str) -> Vec<String> {
    v.split(';')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

pub fn in_path(cmd: &str) -> bool {
    if cmd.contains('/') {
        return Path::new(cmd).exists();
    }
    std::env::var("PATH")
        .unwrap_or_else(|_| "/usr/local/bin:/usr/bin:/bin".into())
        .split(':')
        .any(|d| Path::new(d).join(cmd).exists())
}

fn current_desktops() -> Vec<String> {
    let mut v: Vec<String> = std::env::var("XDG_CURRENT_DESKTOP")
        .unwrap_or_default()
        .split(':')
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .collect();
    v.push("X-Cinnamon".into());
    v.push("Cinnamon".into());
    v
}

pub fn parse_file(path: &Path, lang: &str, filter: bool) -> Option<DesktopApp> {
    let text = fs::read_to_string(path).ok()?;
    let mut in_entry = false;
    let mut map: HashMap<String, String> = HashMap::new();
    for line in text.lines() {
        let l = line.trim();
        if l.starts_with('[') {
            in_entry = l == "[Desktop Entry]";
            continue;
        }
        if !in_entry || l.is_empty() || l.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = l.split_once('=') {
            map.entry(k.trim().to_string())
                .or_insert_with(|| unescape(v.trim()));
        }
    }
    if map.get("Type").map(|s| s.as_str()) != Some("Application") {
        return None;
    }
    let is_true = |k: &str| map.get(k).map(|v| v == "true").unwrap_or(false);
    if filter {
        if is_true("NoDisplay") || is_true("Hidden") {
            return None;
        }
        let desks = current_desktops();
        if let Some(only) = map.get("OnlyShowIn") {
            let l = split_list(only);
            if !l.iter().any(|d| desks.contains(d)) {
                return None;
            }
        }
        if let Some(not) = map.get("NotShowIn") {
            if split_list(not).iter().any(|d| desks.contains(d)) {
                return None;
            }
        }
        if let Some(te) = map.get("TryExec") {
            if !te.is_empty() && !in_path(te) {
                return None;
            }
        }
    }
    let env_lang = std::env::var("LANG").unwrap_or_default();
    let env_full = env_lang.split('.').next().unwrap_or("").to_string();
    let loc = |key: &str| -> Option<String> {
        let mut keys = Vec::new();
        if env_full.starts_with(lang) && !env_full.is_empty() {
            keys.push(format!("{key}[{env_full}]"));
        }
        keys.push(format!("{key}[{lang}]"));
        keys.push(key.to_string());
        keys.iter().find_map(|k| map.get(k).cloned())
    };
    let name = loc("Name")?;
    let exec = map.get("Exec").cloned().unwrap_or_default();
    if exec.trim().is_empty() {
        return None;
    }
    Some(DesktopApp {
        id: path
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default(),
        name,
        comment: loc("Comment").or_else(|| loc("GenericName")).unwrap_or_default(),
        exec,
        icon: map.get("Icon").cloned().unwrap_or_default(),
        categories: map.get("Categories").map(|c| split_list(c)).unwrap_or_default(),
        path: path.to_string_lossy().to_string(),
        wm_class: map.get("StartupWMClass").cloned().unwrap_or_default(),
        terminal: is_true("Terminal"),
        keywords: loc("Keywords").map(|k| split_list(&k)).unwrap_or_default(),
    })
}
