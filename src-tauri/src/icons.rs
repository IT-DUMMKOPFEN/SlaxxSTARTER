//! Findet App-Symbole im aktuellen Icon-Theme (z. B. Mint-Y) und liefert sie als data:-URL.

use base64::Engine;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, OnceLock};

use crate::desktop::{data_dirs, home};

type Index = HashMap<String, PathBuf>;

static INDEX: OnceLock<Mutex<Option<Index>>> = OnceLock::new();

fn gsettings(schema: &str, key: &str) -> Option<String> {
    let out = Command::new("gsettings").args(["get", schema, key]).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&out.stdout).trim().trim_matches('\'').to_string();
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

fn icon_bases() -> Vec<PathBuf> {
    let mut v = vec![home().join(".local/share/icons"), home().join(".icons")];
    for d in data_dirs() {
        v.push(d.join("icons"));
    }
    v
}

fn theme_dirs(theme: &str) -> Vec<PathBuf> {
    icon_bases()
        .into_iter()
        .map(|b| b.join(theme))
        .filter(|p| p.is_dir())
        .collect()
}

fn inherits(theme: &str) -> Vec<String> {
    for d in theme_dirs(theme) {
        if let Ok(t) = fs::read_to_string(d.join("index.theme")) {
            for line in t.lines() {
                if let Some(v) = line.strip_prefix("Inherits=") {
                    return v.split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
                }
            }
        }
    }
    Vec::new()
}

fn theme_order() -> Vec<String> {
    let mut order: Vec<String> = Vec::new();
    let first = gsettings("org.cinnamon.desktop.interface", "icon-theme")
        .or_else(|| gsettings("org.gnome.desktop.interface", "icon-theme"));
    let mut queue: Vec<String> = Vec::new();
    if let Some(t) = first {
        queue.push(t);
    }
    queue.extend(["Mint-Y", "Mint-X", "Yaru", "Papirus", "Adwaita", "hicolor"].iter().map(|s| s.to_string()));
    while let Some(t) = (!queue.is_empty()).then(|| queue.remove(0)) {
        if order.contains(&t) {
            continue;
        }
        let inh = inherits(&t);
        order.push(t);
        // geerbte Themes direkt hinter das aktuelle setzen
        for (i, x) in inh.into_iter().enumerate() {
            queue.insert(i, x);
        }
    }
    // hicolor immer zuletzt
    order.retain(|t| t != "hicolor");
    order.push("hicolor".into());
    order
}

fn score(path: &Path) -> i32 {
    let s = path.to_string_lossy();
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("");
    let mut sc = if ext == "svg" {
        1000
    } else {
        let mut best = 32;
        for comp in path.components() {
            let c = comp.as_os_str().to_string_lossy();
            let scale2 = c.contains("@2x");
            let num: String = c.chars().take_while(|ch| ch.is_ascii_digit()).collect();
            if let Ok(n) = num.parse::<i32>() {
                let n = if scale2 { n * 2 } else { n };
                if n > 0 && n <= 1024 {
                    best = n;
                }
            }
        }
        best.min(512)
    };
    if s.contains("/apps/") || s.contains("/apps@") {
        sc += 50;
    }
    if s.contains("symbolic") {
        sc -= 2000;
    }
    sc
}

fn walk(dir: &Path, map: &mut HashMap<String, (i32, PathBuf)>, depth: u32) {
    if depth > 5 {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let ft = match e.file_type() {
            Ok(f) => f,
            Err(_) => continue,
        };
        if ft.is_dir() || (ft.is_symlink() && p.is_dir()) {
            walk(&p, map, depth + 1);
            continue;
        }
        let ext = p.extension().and_then(|x| x.to_str()).unwrap_or("");
        if ext != "png" && ext != "svg" {
            continue;
        }
        let Some(stem) = p.file_stem().map(|s| s.to_string_lossy().to_string()) else { continue };
        let sc = score(&p);
        match map.get(&stem) {
            Some((old, _)) if *old >= sc => {}
            _ => {
                map.insert(stem, (sc, p));
            }
        }
    }
}

fn build_index() -> Index {
    let mut index: Index = HashMap::new();
    for theme in theme_order() {
        let mut m: HashMap<String, (i32, PathBuf)> = HashMap::new();
        for d in theme_dirs(&theme) {
            walk(&d, &mut m, 0);
        }
        for (k, (_, p)) in m {
            index.entry(k).or_insert(p);
        }
    }
    let mut pix: HashMap<String, (i32, PathBuf)> = HashMap::new();
    walk(Path::new("/usr/share/pixmaps"), &mut pix, 3);
    for (k, (_, p)) in pix {
        index.entry(k).or_insert(p);
    }
    index
}

pub fn warm_up() {
    std::thread::spawn(|| {
        let _ = lookup("application-x-executable");
    });
}

pub fn refresh() {
    let cell = INDEX.get_or_init(|| Mutex::new(None));
    *cell.lock().unwrap() = None;
}

pub fn lookup(name: &str) -> Option<PathBuf> {
    let name = name.trim();
    if name.is_empty() {
        return None;
    }
    if name.starts_with('/') || name.starts_with("~/") {
        let p = if let Some(rest) = name.strip_prefix("~/") { home().join(rest) } else { PathBuf::from(name) };
        return p.is_file().then_some(p);
    }
    let cell = INDEX.get_or_init(|| Mutex::new(None));
    let mut guard = cell.lock().unwrap();
    if guard.is_none() {
        *guard = Some(build_index());
    }
    let idx = guard.as_ref().unwrap();
    let stripped = name
        .strip_suffix(".png")
        .or_else(|| name.strip_suffix(".svg"))
        .or_else(|| name.strip_suffix(".xpm"))
        .unwrap_or(name);
    idx.get(stripped)
        .or_else(|| idx.get(&stripped.to_lowercase()))
        .cloned()
}

/// macOS: .icns mit „sips“ in ein PNG (128 px) umwandeln und zwischenspeichern.
#[cfg(target_os = "macos")]
fn icns_to_png(path: &Path) -> Option<PathBuf> {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    path.hash(&mut h);
    if let Ok(m) = fs::metadata(path) {
        if let Ok(t) = m.modified() {
            t.hash(&mut h);
        }
    }
    let dir = home().join("Library/Caches/slaxxstarter/icons");
    let out = dir.join(format!("{:016x}.png", h.finish()));
    if out.is_file() {
        return Some(out);
    }
    fs::create_dir_all(&dir).ok()?;
    let ok = Command::new("/usr/bin/sips")
        .args(["-s", "format", "png", "-Z", "128"])
        .arg(path)
        .arg("--out")
        .arg(&out)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);
    if ok && out.is_file() { Some(out) } else { None }
}

pub fn data_url(path: &Path) -> Option<String> {
    #[cfg(target_os = "macos")]
    if path.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("icns")).unwrap_or(false) {
        let png = icns_to_png(path)?;
        return data_url(&png);
    }
    let bytes = fs::read(path).ok()?;
    if bytes.len() > 4 * 1024 * 1024 {
        return None;
    }
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
    let mime = match ext.as_str() {
        "svg" => "image/svg+xml",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        _ => "image/png",
    };
    Some(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

/// Liefert eine data:-URL für den Symbolnamen (oder Pfad), sonst None.
pub fn icon_data_url(name: &str) -> Option<String> {
    lookup(name).and_then(|p| data_url(&p))
}
