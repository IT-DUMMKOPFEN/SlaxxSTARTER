// SlaxxSTARTER – Startleiste mit Startmenü für Linux Mint und macOS
// © 2026 IT-Dummkopfen – MIT-Lizenz

mod desktop;
mod icons;
#[cfg(target_os = "macos")]
mod macapps;
mod relocate;
mod system;

use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[cfg(target_os = "linux")]
use gtk::prelude::*;

/// Höhe der Leiste und Abstand zum Bildschirmrand (logische Pixel)
const BAR_H: i32 = 48;
const MARGIN: i32 = 8;
const MENU_W: i32 = 620;
const MENU_H: i32 = 480;

#[derive(Clone, Copy, Default)]
struct Geom {
    x: i32,
    y: i32,
    w: i32,
}

struct AppState {
    config: Mutex<Value>,
    hotkey: Mutex<String>,
    menu_hidden_at: Mutex<Option<Instant>>,
    bar: Mutex<Geom>,
    /// Beim Ziehen: Mausposition und Leistenposition beim Start
    drag: Mutex<Option<(i32, i32, i32, i32, bool)>>,
}

// ---------------------------------------------------------------- Konfiguration

fn config_dir() -> PathBuf {
    match std::env::var("XDG_CONFIG_HOME") {
        Ok(s) if !s.is_empty() => PathBuf::from(s),
        _ => desktop::home().join(".config"),
    }
    .join("slaxxstarter")
}

fn config_path() -> PathBuf {
    config_dir().join("config.json")
}

fn read_config() -> Value {
    let v = fs::read_to_string(config_path())
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .unwrap_or(Value::Null);
    // Einrichtung der alten Dock-Version (v1) wird nicht übernommen
    if v.get("version").and_then(|x| x.as_i64()) == Some(2) {
        v
    } else {
        Value::Null
    }
}

fn write_config(v: &Value) -> Result<(), String> {
    fs::create_dir_all(config_dir()).map_err(|e| e.to_string())?;
    let tmp = config_dir().join("config.json.tmp");
    fs::write(&tmp, serde_json::to_string_pretty(v).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    fs::rename(&tmp, config_path()).map_err(|e| e.to_string())
}

fn setting_str(cfg: &Value, key: &str, default: &str) -> String {
    cfg.get("settings")
        .and_then(|s| s.get(key))
        .and_then(|v| v.as_str())
        .unwrap_or(default)
        .to_string()
}

fn lang_of(cfg: &Value) -> String {
    setting_str(cfg, "lang", "de")
}

// ---------------------------------------------------------------- Fenster

/// Rechteck in logischen Pixeln
#[derive(Clone, Copy, Debug)]
struct Rect {
    x: i32,
    y: i32,
    w: i32,
    h: i32,
}

/// Position begrenzen und an Rändern einrasten (g = ganzer Bildschirm, wa = Arbeitsbereich).
fn clamp_snap_rects(x: i32, y: i32, w: i32, g: Rect, wa: Rect, snap: bool) -> (i32, i32) {
    let mut x = x.clamp(g.x, (g.x + g.w - w).max(g.x));
    let mut y = y.clamp(g.y, g.y + g.h - BAR_H);
    if snap {
        const S: i32 = 16;
        let xs = [g.x, wa.x + MARGIN, g.x + g.w - w, wa.x + wa.w - w - MARGIN, g.x + (g.w - w) / 2];
        let ys = [
            g.y + g.h - BAR_H,              // ganz unten an der Kante
            wa.y + wa.h - BAR_H - MARGIN,   // unten mit Abstand
            wa.y + wa.h - BAR_H,            // auf einer Leiste / über dem Dock
            g.y,
            wa.y + MARGIN,
        ];
        if let Some(c) = xs.iter().find(|c| (x - **c).abs() < S) {
            x = *c;
        }
        if let Some(c) = ys.iter().find(|c| (y - **c).abs() < S) {
            y = *c;
        }
    }
    (x, y)
}

/// macOS (und andere): Bildschirm + Arbeitsbereich am Punkt, über Tauri.
#[cfg(not(target_os = "linux"))]
fn rects_at(app: &AppHandle, x: i32, y: i32) -> Option<(Rect, Rect)> {
    let conv = |m: &tauri::Monitor| {
        let s = m.scale_factor();
        let p = m.position();
        let z = m.size();
        let wa = m.work_area();
        (
            Rect { x: (p.x as f64 / s) as i32, y: (p.y as f64 / s) as i32, w: (z.width as f64 / s) as i32, h: (z.height as f64 / s) as i32 },
            Rect {
                x: (wa.position.x as f64 / s) as i32,
                y: (wa.position.y as f64 / s) as i32,
                w: (wa.size.width as f64 / s) as i32,
                h: (wa.size.height as f64 / s) as i32,
            },
        )
    };
    let mons = app.available_monitors().unwrap_or_default();
    for m in &mons {
        let (g, w) = conv(m);
        if x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + g.h {
            return Some((g, w));
        }
    }
    let p = app.primary_monitor().ok().flatten().or_else(|| mons.into_iter().next())?;
    Some(conv(&p))
}

#[cfg(not(target_os = "linux"))]
fn primary_rects(app: &AppHandle) -> Option<(Rect, Rect)> {
    let m = app.primary_monitor().ok().flatten()?;
    let p = m.position();
    let s = m.scale_factor();
    rects_at(app, (p.x as f64 / s) as i32 + 1, (p.y as f64 / s) as i32 + 1)
}

/// Mausposition in logischen Bildschirmkoordinaten (macOS).
#[cfg(not(target_os = "linux"))]
fn cursor_logical(app: &AppHandle) -> Option<(i32, i32)> {
    let win = app.get_webview_window("bar")?;
    let p = win.cursor_position().ok()?;
    let s = win.scale_factor().unwrap_or(1.0);
    Some(((p.x / s).round() as i32, (p.y / s).round() as i32))
}

/// macOS: Startmenü anhand der *gemessenen* Lage und Größe von Leiste und Menü platzieren.
/// Alles in physischen Pixeln derselben Fenster-API – so passt es unabhängig davon,
/// wie macOS Koordinaten (von unten gezählt) und Skalierung umrechnet.
#[cfg(not(target_os = "linux"))]
fn place_menu_measured(app: &AppHandle) {
    let (Some(bar), Some(menu)) = (app.get_webview_window("bar"), app.get_webview_window("menu")) else { return };
    let (Ok(bp), Ok(bs), Ok(ms)) = (bar.outer_position(), bar.outer_size(), menu.outer_size()) else { return };
    let s = bar.scale_factor().unwrap_or(1.0);
    let gap = (8.0 * s).round() as i32;
    let (bx, by, bw, bh) = (bp.x, bp.y, bs.width as i32, bs.height as i32);
    let (mw, mh) = (ms.width as i32, ms.height as i32);
    let (gx, gy, gw, gh) = match bar.current_monitor().ok().flatten() {
        Some(m) => (m.position().x, m.position().y, m.size().width as i32, m.size().height as i32),
        None => (0, 0, 100_000, 100_000),
    };
    // rechte Bildschirmhälfte: rechtsbündig, sonst linksbündig
    let right_half = bx + bw / 2 > gx + gw / 2;
    let x = if right_half { bx + bw - mw } else { bx };
    let x = x.clamp(gx, (gx + gw - mw).max(gx));
    // direkt über der Leiste – wenn dort kein Platz ist, darunter
    let above = by - mh - gap;
    let y = if above >= gy { above } else { (by + bh + gap).min(gy + gh - mh) };
    if let Ok(cur) = menu.outer_position() {
        if (cur.x - x).abs() <= 1 && (cur.y - y).abs() <= 1 {
            return;
        }
    }
    let _ = menu.set_position(tauri::PhysicalPosition::new(x, y));
    // gemerkte Leistenposition mit der Wirklichkeit abgleichen
    *app.state::<AppState>().bar.lock().unwrap() = Geom {
        x: (bx as f64 / s).round() as i32,
        y: (by as f64 / s).round() as i32,
        w: (bw as f64 / s).round() as i32,
    };
}

/// macOS: Leiste der Maus nachführen (beim Ziehen).
#[cfg(not(target_os = "linux"))]
fn follow_cursor(app: &AppHandle, snap: bool) -> Option<(i32, i32)> {
    let st = app.state::<AppState>();
    let Some((sx, sy, bx, by, true)) = *st.drag.lock().unwrap() else { return None };
    let (cx, cy) = cursor_logical(app)?;
    let g = *st.bar.lock().unwrap();
    let (tx, ty) = (bx + cx - sx, by + cy - sy);
    let (mg, wa) = rects_at(app, tx + g.w / 2, ty + BAR_H / 2)?;
    let (nx, ny) = clamp_snap_rects(tx, ty, g.w, mg, wa, snap);
    if let Some(win) = app.get_webview_window("bar") {
        let _ = win.set_position(tauri::LogicalPosition::new(nx as f64, ny as f64));
    }
    *st.bar.lock().unwrap() = Geom { x: nx, y: ny, w: g.w };
    Some((nx, ny))
}

#[cfg(target_os = "linux")]
fn primary_monitor() -> Option<gtk::gdk::Monitor> {
    let display = gtk::gdk::Display::default()?;
    display.primary_monitor().or_else(|| display.monitor(0))
}

#[cfg(target_os = "linux")]
fn monitor_at(x: i32, y: i32) -> Option<gtk::gdk::Monitor> {
    let display = gtk::gdk::Display::default()?;
    display.monitor_at_point(x, y).or_else(primary_monitor)
}

/// Linux: Position begrenzen und einrasten (Monitor über GDK).
#[cfg(target_os = "linux")]
fn clamp_snap(x: i32, y: i32, w: i32, snap: bool) -> (i32, i32) {
    let Some(mon) = monitor_at(x + w / 2, y + BAR_H / 2) else { return (x, y) };
    let r = |g: gtk::gdk::Rectangle| Rect { x: g.x(), y: g.y(), w: g.width(), h: g.height() };
    clamp_snap_rects(x, y, w, r(mon.geometry()), r(mon.workarea()), snap)
}

fn place_bar_impl(app: &AppHandle, side: String, pct: f64, pos: Option<(i32, i32)>) {
    let Some(win) = app.get_webview_window("bar") else { return };
    #[cfg(target_os = "linux")]
    {
        let w2 = win.clone();
        let h2 = app.clone();
        let _ = win.run_on_main_thread(move || {
            let Ok(gw) = w2.gtk_window() else { return };
            let cur = *h2.state::<AppState>().bar.lock().unwrap();
            let mon = if side == "free" {
                let (px, py) = pos.unwrap_or((cur.x, cur.y));
                monitor_at(px, py)
            } else {
                primary_monitor()
            };
            let Some(mon) = mon else { return };
            let wa = mon.workarea();
            let pct = pct.clamp(8.0, 60.0);
            let w = ((wa.width() as f64) * pct / 100.0).round() as i32;
            let w = w.max(250).min(wa.width() - 2 * MARGIN);
            let (x, y) = match side.as_str() {
                "free" => {
                    let (px, py) = pos.unwrap_or((cur.x, cur.y));
                    clamp_snap(px, py, w, false)
                }
                "right" => (wa.x() + wa.width() - w - MARGIN, wa.y() + wa.height() - BAR_H - MARGIN),
                _ => (wa.x() + MARGIN, wa.y() + wa.height() - BAR_H - MARGIN),
            };
            gw.set_size_request(w, BAR_H);
            gw.resize(w, BAR_H);
            gw.move_(x, y);
            *h2.state::<AppState>().bar.lock().unwrap() = Geom { x, y, w };
        });
    }
    #[cfg(not(target_os = "linux"))]
    {
        let cur = *app.state::<AppState>().bar.lock().unwrap();
        let rects = if side == "free" {
            let (px, py) = pos.unwrap_or((cur.x, cur.y));
            rects_at(app, px, py)
        } else {
            primary_rects(app)
        };
        let Some((mg, wa)) = rects else { return };
        let pct = pct.clamp(8.0, 60.0);
        let w = ((wa.w as f64) * pct / 100.0).round() as i32;
        let w = w.max(250).min(wa.w - 2 * MARGIN);
        let (x, y) = match side.as_str() {
            "free" => {
                let (px, py) = pos.unwrap_or((cur.x, cur.y));
                clamp_snap_rects(px, py, w, mg, wa, false)
            }
            "right" => (wa.x + wa.w - w - MARGIN, wa.y + wa.h - BAR_H - MARGIN),
            _ => (wa.x + MARGIN, wa.y + wa.h - BAR_H - MARGIN),
        };
        let _ = win.set_size(tauri::LogicalSize::new(w as f64, BAR_H as f64));
        let _ = win.set_position(tauri::LogicalPosition::new(x as f64, y as f64));
        *app.state::<AppState>().bar.lock().unwrap() = Geom { x, y, w };
    }
}

fn prepare_bar(win: &WebviewWindow) {
    #[cfg(target_os = "linux")]
    if let Ok(gw) = win.gtk_window() {
        gw.set_type_hint(gtk::gdk::WindowTypeHint::Dock);
        gw.set_keep_above(true);
        gw.set_skip_taskbar_hint(true);
        gw.set_skip_pager_hint(true);
        gw.set_accept_focus(false);
        gw.stick();
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = win.set_always_on_top(true);
        let _ = win.set_visible_on_all_workspaces(true);
    }
}

fn prepare_popup(win: &WebviewWindow) {
    #[cfg(target_os = "linux")]
    if let Ok(gw) = win.gtk_window() {
        gw.set_skip_taskbar_hint(true);
        gw.set_skip_pager_hint(true);
        gw.set_keep_above(true);
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = win.set_always_on_top(true);
        let _ = win.set_visible_on_all_workspaces(true);
    }
}

/// Fenster über den Fenstermanager aktivieren (umgeht die Fokus-Sperre mancher WMs).
fn force_focus(title: &'static str) {
    if !desktop::in_path("wmctrl") {
        return;
    }
    std::thread::spawn(move || {
        for delay in [60u64, 250] {
            std::thread::sleep(Duration::from_millis(delay));
            let _ = std::process::Command::new("wmctrl").args(["-F", "-a", title]).status();
        }
    });
}

fn show_menu(app: &AppHandle) {
    let Some(w) = app.get_webview_window("menu") else { return };
    let g = *app.state::<AppState>().bar.lock().unwrap();
    #[cfg(target_os = "linux")]
    {
        let w2 = w.clone();
        let _ = w.run_on_main_thread(move || {
            let Ok(gw) = w2.gtk_window() else { return };
            let Some(mon) = monitor_at(g.x + g.w / 2, g.y + BAR_H / 2) else { return };
            let mg = mon.geometry();
            // rechte Bildschirmhälfte: Menü rechtsbündig, sonst linksbündig
            let right_half = g.x + g.w / 2 > mg.x() + mg.width() / 2;
            let x = if right_half { g.x + g.w - MENU_W } else { g.x };
            let x = x.clamp(mg.x(), (mg.x() + mg.width() - MENU_W).max(mg.x()));
            // über der Leiste, wenn Platz ist – sonst darunter
            let above = g.y - MENU_H - 8;
            let y = if above >= mg.y() { above } else { (g.y + BAR_H + 8).min(mg.y() + mg.height() - MENU_H) };
            gw.resize(MENU_W, MENU_H);
            gw.move_(x, y);
            gw.stick();
            gw.set_keep_above(true);
        });
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = g;
        let _ = w.set_size(tauri::LogicalSize::new(MENU_W as f64, MENU_H as f64));
        place_menu_measured(app);
    }
    let _ = w.show();
    let _ = w.set_focus();
    force_focus("SlaxxSTARTER Menü");
    // macOS: nach dem Einblenden nachmessen und korrigieren (Größe/Lage werden dort verzögert übernommen)
    #[cfg(not(target_os = "linux"))]
    {
        let h2 = app.clone();
        std::thread::spawn(move || {
            for delay in [30u64, 120, 300] {
                std::thread::sleep(Duration::from_millis(delay));
                let visible = h2.get_webview_window("menu").and_then(|m| m.is_visible().ok()).unwrap_or(false);
                if visible {
                    place_menu_measured(&h2);
                }
            }
        });
    }
    let _ = app.emit("menu-visibility", json!({ "open": true }));
}

fn hide_menu_impl(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("menu") {
        if w.is_visible().unwrap_or(false) {
            let _ = w.hide();
            *app.state::<AppState>().menu_hidden_at.lock().unwrap() = Some(Instant::now());
        }
        let _ = app.emit("menu-visibility", json!({ "open": false }));
    }
}

fn toggle_menu_impl(app: &AppHandle) {
    let recently_hidden = app
        .state::<AppState>()
        .menu_hidden_at
        .lock()
        .unwrap()
        .map(|t| t.elapsed() < Duration::from_millis(350))
        .unwrap_or(false);
    let Some(w) = app.get_webview_window("menu") else { return };
    if w.is_visible().unwrap_or(false) {
        hide_menu_impl(app);
    } else if !recently_hidden {
        show_menu(app);
    }
}

fn open_manager_impl(app: &AppHandle, page: Option<String>, category: Option<String>) {
    hide_menu_impl(app);
    if let Some(w) = app.get_webview_window("manager") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        force_focus("SlaxxSTARTER");
        let _ = app.emit_to("manager", "manager-open", json!({ "page": page, "category": category }));
    }
}

// ---------------------------------------------------------------- Tastenkürzel, Tray

fn apply_hotkey(app: &AppHandle, hotkey: &str) {
    let state = app.state::<AppState>();
    let mut cur = state.hotkey.lock().unwrap();
    if *cur == hotkey {
        return;
    }
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    if !hotkey.trim().is_empty() {
        if let Err(e) = gs.register(hotkey) {
            eprintln!("Tastenkürzel {hotkey} konnte nicht registriert werden: {e}");
        }
    }
    *cur = hotkey.to_string();
}

fn tray_texts(lang: &str) -> [&'static str; 4] {
    if lang == "en" {
        ["Open start menu", "App manager…", "Help", "Quit SlaxxSTARTER"]
    } else {
        ["Startmenü öffnen", "App-Manager…", "Hilfe", "SlaxxSTARTER beenden"]
    }
}

fn build_tray_menu(app: &AppHandle, lang: &str) -> tauri::Result<Menu<tauri::Wry>> {
    let t = tray_texts(lang);
    let a = MenuItem::with_id(app, "menu", t[0], true, None::<&str>)?;
    let b = MenuItem::with_id(app, "manager", t[1], true, None::<&str>)?;
    let c = MenuItem::with_id(app, "help", t[2], true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let q = MenuItem::with_id(app, "quit", t[3], true, None::<&str>)?;
    Menu::with_items(app, &[&a, &b, &c, &sep, &q])
}

fn setup_tray(app: &AppHandle, lang: &str) -> tauri::Result<()> {
    let menu = build_tray_menu(app, lang)?;
    let mut b = TrayIconBuilder::with_id("main")
        .tooltip("SlaxxSTARTER")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "menu" => show_menu(app),
            "manager" => open_manager_impl(app, None, None),
            "help" => open_manager_impl(app, Some("help".into()), None),
            "quit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        b = b.icon(icon.clone());
    }
    b.build(app)?;
    Ok(())
}

fn apply_side_effects(app: &AppHandle, cfg: &Value) {
    apply_hotkey(app, &setting_str(cfg, "hotkey", "Ctrl+Alt+Space"));
    if let Some(tray) = app.tray_by_id("main") {
        if let Ok(menu) = build_tray_menu(app, &lang_of(cfg)) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}

// ---------------------------------------------------------------- Befehle

#[tauri::command]
fn get_config(state: tauri::State<AppState>) -> Value {
    state.config.lock().unwrap().clone()
}

/// Schreibt die Erst-Konfiguration nur, wenn noch keine existiert, und liefert die gültige zurück.
#[tauri::command]
fn init_config(app: AppHandle, state: tauri::State<AppState>, config: Value) -> Result<Value, String> {
    let mut cur = state.config.lock().unwrap();
    if !cur.is_null() {
        return Ok(cur.clone());
    }
    write_config(&config)?;
    *cur = config.clone();
    drop(cur);
    apply_side_effects(&app, &config);
    let _ = app.emit("config-changed", json!({ "from": "init" }));
    Ok(config)
}

#[tauri::command]
fn save_config(app: AppHandle, window: tauri::Window, state: tauri::State<AppState>, config: Value) -> Result<(), String> {
    write_config(&config)?;
    *state.config.lock().unwrap() = config.clone();
    apply_side_effects(&app, &config);
    let _ = app.emit("config-changed", json!({ "from": window.label() }));
    Ok(())
}

#[tauri::command]
async fn list_desktop_apps(lang: String) -> Vec<desktop::DesktopApp> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "macos")]
        {
            let _ = lang;
            macapps::list_apps()
        }
        #[cfg(not(target_os = "macos"))]
        desktop::list_apps(&lang)
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
async fn read_desktop_file(path: String, lang: String) -> Option<desktop::DesktopApp> {
    #[cfg(target_os = "macos")]
    if path.trim_end_matches('/').ends_with(".app") {
        return macapps::parse_app(std::path::Path::new(&path));
    }
    desktop::parse_file(std::path::Path::new(&path), &lang, false)
}

#[tauri::command]
async fn get_icon(name: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || icons::icon_data_url(&name))
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn refresh_icons() {
    icons::refresh();
}

#[tauri::command]
async fn launch_app(desktop: Option<String>, exec: String, terminal: Option<bool>) -> Result<(), String> {
    system::launch(desktop, exec, terminal.unwrap_or(false))
}

#[tauri::command]
fn path_info(path: String) -> Value {
    use std::os::unix::fs::PermissionsExt;
    let p = std::path::Path::new(&path);
    let meta = fs::metadata(p).ok();
    let exec = meta.as_ref().map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0).unwrap_or(false);
    json!({
        "exists": meta.is_some(),
        "isDir": meta.as_ref().map(|m| m.is_dir()).unwrap_or(false),
        "executable": exec,
        "name": p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default(),
        "stem": p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default(),
    })
}

#[tauri::command]
fn place_bar(app: AppHandle, side: String, width_pct: f64, pos_x: Option<i32>, pos_y: Option<i32>) {
    let pos = match (pos_x, pos_y) {
        (Some(x), Some(y)) => Some((x, y)),
        _ => None,
    };
    place_bar_impl(&app, side, width_pct, pos);
}

/// Aktuelle Position der Leiste (Bildschirmkoordinaten).
#[tauri::command]
fn bar_geom(state: tauri::State<AppState>) -> Value {
    let g = *state.bar.lock().unwrap();
    json!({ "x": g.x, "y": g.y, "w": g.w, "h": BAR_H })
}

/// Liegt die Leiste außerhalb des Arbeitsbereichs (z. B. auf einer Cinnamon-Leiste)?
/// Dort fängt Cinnamon alle Mausklicks ab – dann fragen wir die Maus selbst ab.
#[cfg(target_os = "linux")]
fn bar_blocked(g: &Geom) -> bool {
    let Some(mon) = monitor_at(g.x + g.w / 2, g.y + BAR_H / 2) else { return false };
    let wa = mon.workarea();
    g.y < wa.y() || g.y + BAR_H > wa.y() + wa.height() || g.x < wa.x() || g.x + g.w > wa.x() + wa.width()
}

/// Maus-Abfrage (60×/s) für den Fall, dass die Leiste keine Mausereignisse bekommt.
#[cfg(target_os = "linux")]
fn start_pointer_poller(app: AppHandle) {
    use gtk::gdk::ModifierType;
    use gtk::glib;
    let mut pressed = false;
    let mut prev_down = true;
    let mut inside_prev = false;
    let mut last = (i32::MIN, i32::MIN);
    glib::timeout_add_local_full(Duration::from_millis(8), glib::Priority::HIGH, move || {
        let st = app.state::<AppState>();
        let g = *st.bar.lock().unwrap();
        let dragging = *st.drag.lock().unwrap();
        if let Some((sx, sy, bx, by, true)) = dragging {
            if let (Some(display), Some(root)) = (gtk::gdk::Display::default(), gtk::gdk::Screen::default().and_then(|s| s.root_window())) {
                if let Some(ptr) = display.default_seat().and_then(|s| s.pointer()) {
                    let (_, x, y, mask) = root.device_position(&ptr);
                    let snap = !mask.contains(ModifierType::SHIFT_MASK);
                    let (nx, ny) = clamp_snap(bx + x - sx, by + y - sy, g.w, snap);
                    if std::env::var_os("SLAXX_DEBUG").is_some() { eprintln!("drag ptr {x},{y} -> {nx},{ny} btn={}", mask.contains(ModifierType::BUTTON1_MASK)); }
                    if (nx, ny) != (g.x, g.y) {
                        if let Some(win) = app.get_webview_window("bar") {
                            if let Ok(gw) = win.gtk_window() {
                                gw.move_(nx, ny);
                            }
                        }
                        *st.bar.lock().unwrap() = Geom { x: nx, y: ny, w: g.w };
                    }
                    if !mask.contains(ModifierType::BUTTON1_MASK) {
                        *st.drag.lock().unwrap() = None;
                        pressed = false;
                        prev_down = false;
                        let _ = app.emit_to("bar", "bar-drag-end", json!({ "x": nx, "y": ny }));
                    }
                }
            }
            return glib::ControlFlow::Continue;
        }
        // nur abfragen, wenn die Leiste im gesperrten Bereich liegt (oder gerade gedrückt ist)
        if !pressed && !bar_blocked(&g) {
            inside_prev = false;
            prev_down = true;
            return glib::ControlFlow::Continue;
        }
        let Some(display) = gtk::gdk::Display::default() else { return glib::ControlFlow::Continue };
        let Some(ptr) = display.default_seat().and_then(|s| s.pointer()) else { return glib::ControlFlow::Continue };
        let Some(root) = gtk::gdk::Screen::default().and_then(|s| s.root_window()) else { return glib::ControlFlow::Continue };
        let (_, x, y, mask) = root.device_position(&ptr);
        let down = mask.contains(ModifierType::BUTTON1_MASK);
        let inside = g.w > 0 && x >= g.x && x < g.x + g.w && y >= g.y && y < g.y + BAR_H;
        let emit = |kind: &str| {
            if std::env::var_os("SLAXX_DEBUG").is_some() { eprintln!("ext {kind} {x} {y}"); }
            let _ = app.emit_to("bar", "ext-pointer", json!({ "type": kind, "x": x - g.x, "y": y - g.y, "rx": x, "ry": y }));
        };
        if pressed {
            if (x, y) != last {
                emit("move");
            }
            if !down {
                pressed = false;
                emit("up");
            }
        } else if down && !prev_down && (inside || inside_prev) {
            // auch erkennen, wenn die Maus direkt nach dem Drücken schon losgefahren ist
            pressed = true;
            // Startpunkt sofort merken (der Umweg über die Oberfläche wäre zu langsam)
            let (px, py) = if inside { (x, y) } else { last };
            *st.drag.lock().unwrap() = Some((px, py, g.x, g.y, false));
            emit("down");
            emit("move");
        } else if inside {
            if (x, y) != last || !inside_prev {
                emit("move");
            }
        } else if inside_prev {
            emit("leave");
        }
        prev_down = down;
        inside_prev = inside;
        last = (x, y);
        glib::ControlFlow::Continue
    });
}

#[cfg(target_os = "linux")]
fn pointer_root() -> Option<(i32, i32)> {
    let display = gtk::gdk::Display::default()?;
    let ptr = display.default_seat()?.pointer()?;
    let (_, x, y) = ptr.position();
    Some((x, y))
}

/// Auf dem Hauptthread ausführen und Ergebnis zurückgeben.
fn on_main<T: Send + 'static>(app: &AppHandle, f: impl FnOnce(&AppHandle) -> T + Send + 'static) -> Result<T, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let h2 = app.clone();
    app.run_on_main_thread(move || {
        let _ = tx.send(f(&h2));
    })
    .map_err(|e| e.to_string())?;
    rx.recv_timeout(Duration::from_secs(2)).map_err(|e| e.to_string())
}

/// Ziehen beginnen: Mausposition und Leistenposition merken.
#[tauri::command]
async fn bar_drag_start(app: AppHandle, force: Option<bool>, cx: Option<f64>, cy: Option<f64>) -> Result<(), String> {
    on_main(&app, move |h| {
        #[cfg(target_os = "linux")]
        {
            let g0 = *h.state::<AppState>().bar.lock().unwrap();
            // Klickposition in der Leiste + Leistenposition = exakter Startpunkt
            let start = match (cx, cy) {
                (Some(cx), Some(cy)) => Some((g0.x + cx.round() as i32, g0.y + cy.round() as i32)),
                _ => pointer_root(),
            };
            let Some((px, py)) = start else { return };
            // bei abgefragten Klicks hat die Maus-Abfrage den Startpunkt schon gesetzt
            if !force.unwrap_or(true) && h.state::<AppState>().drag.lock().unwrap().is_some() {
                return;
            }
            let g = *h.state::<AppState>().bar.lock().unwrap();
            *h.state::<AppState>().drag.lock().unwrap() = Some((px, py, g.x, g.y, false));
        }
        #[cfg(not(target_os = "linux"))]
        {
            let g = *h.state::<AppState>().bar.lock().unwrap();
            let start = match (cx, cy) {
                (Some(cx), Some(cy)) => Some((g.x + cx.round() as i32, g.y + cy.round() as i32)),
                _ => cursor_logical(h),
            };
            if let Some((px, py)) = start {
                *h.state::<AppState>().drag.lock().unwrap() = Some((px, py, g.x, g.y, false));
            }
            let _ = force;
        }
    })
}

/// macOS: Leiste während des Ziehens der Maus nachführen (unter Linux macht das die Maus-Abfrage).
#[tauri::command]
async fn bar_drag_follow(app: AppHandle, snap: bool) -> Result<(), String> {
    #[cfg(not(target_os = "linux"))]
    follow_cursor(&app, snap);
    #[cfg(target_os = "linux")]
    let _ = (app, snap);
    Ok(())
}

/// macOS: Ziehen beenden und Position melden (unter Linux macht das die Maus-Abfrage).
#[tauri::command]
async fn bar_drag_finish(app: AppHandle, snap: bool) -> Result<(), String> {
    #[cfg(not(target_os = "linux"))]
    {
        let pos = follow_cursor(&app, snap);
        let st = app.state::<AppState>();
        *st.drag.lock().unwrap() = None;
        let g = *st.bar.lock().unwrap();
        let (x, y) = pos.unwrap_or((g.x, g.y));
        let _ = app.emit_to("bar", "bar-drag-end", json!({ "x": x, "y": y }));
    }
    #[cfg(target_os = "linux")]
    let _ = (app, snap);
    Ok(())
}

/// Ziehen abbrechen (kurzer Klick ohne Bewegung).
#[tauri::command]
fn bar_drag_cancel(state: tauri::State<AppState>) {
    *state.drag.lock().unwrap() = None;
}

/// Ziehen aktivieren: ab jetzt führt die Maus-Abfrage die Leiste selbst nach,
/// bis die Maustaste losgelassen wird (funktioniert auch über Cinnamon-Leisten).
#[tauri::command]
fn bar_drag_activate(state: tauri::State<AppState>) {
    if let Some(d) = state.drag.lock().unwrap().as_mut() {
        d.4 = true;
    }
}

#[tauri::command]
fn toggle_menu(app: AppHandle) {
    toggle_menu_impl(&app);
}

#[tauri::command]
fn hide_menu(app: AppHandle) {
    hide_menu_impl(&app);
}

#[tauri::command]
fn open_manager(app: AppHandle, page: Option<String>, category: Option<String>) {
    open_manager_impl(&app, page, category);
}

#[tauri::command]
async fn pick_file(app: AppHandle, kind: String) -> Option<String> {
    let mut d = app.dialog().file();
    if kind == "icon" {
        d = d.add_filter("Bilder / Images", &["png", "svg", "jpg", "jpeg", "gif", "webp", "ico"]);
        if std::path::Path::new("/usr/share/icons").is_dir() {
            d = d.set_directory("/usr/share/icons");
        }
    } else if kind == "json" {
        d = d.add_filter("JSON", &["json"]);
    }
    d.blocking_pick_file().map(|p| p.to_string())
}

#[tauri::command]
async fn save_file_dialog(app: AppHandle, name: String, content: String) -> Result<bool, String> {
    let picked = app
        .dialog()
        .file()
        .add_filter("JSON", &["json"])
        .set_file_name(&name)
        .blocking_save_file();
    match picked {
        Some(p) => {
            let path = p.into_path().map_err(|e| e.to_string())?;
            fs::write(path, content).map_err(|e| e.to_string())?;
            Ok(true)
        }
        None => Ok(false),
    }
}

/// App-Liste von einem anderen Rechner/Betriebssystem an diesen anpassen.
#[tauri::command]
async fn relocate_apps(apps: Vec<Value>) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let mut apps = apps;
        let (mut fixed, mut missing) = (0, Vec::<String>::new());
        for a in apps.iter_mut() {
            match relocate::relocate(a) {
                relocate::Status::Fixed => fixed += 1,
                relocate::Status::Missing => {
                    missing.push(a.get("name").and_then(|v| v.as_str()).unwrap_or("?").to_string())
                }
                relocate::Status::Unchanged => {}
            }
        }
        json!({ "apps": apps, "fixed": fixed, "missing": missing })
    })
    .await
    .unwrap_or_else(|_| json!({ "apps": [], "fixed": 0, "missing": [] }))
}

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_autostart(enable: bool) -> Result<(), String> {
    system::set_autostart(enable)
}

#[tauri::command]
fn get_autostart() -> bool {
    system::autostart_enabled()
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("ungültige Adresse".into());
    }
    std::process::Command::new("xdg-open").arg(url).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn app_info() -> Value {
    json!({
        "version": env!("CARGO_PKG_VERSION"),
        "os": std::env::consts::OS,
        "configPath": config_path().to_string_lossy(),
        "session": std::env::var("XDG_SESSION_TYPE").unwrap_or_default(),
        "desktop": std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default(),
        "lang": std::env::var("LANGUAGE").ok().filter(|s| !s.is_empty())
            .or_else(|| std::env::var("LANG").ok()).unwrap_or_default(),
    })
}

// ---------------------------------------------------------------- Start

fn handle_args(app: &AppHandle, args: &[String]) {
    if args.iter().any(|a| a == "--menu") {
        toggle_menu_impl(app);
    } else if args.iter().any(|a| a == "--quit") {
        app.exit(0);
    } else {
        open_manager_impl(app, None, None);
    }
}

fn main() {
    // Durchsichtige WebKit-Fenster zeichnen auf manchen Grafiktreibern alte Bildreste
    // (Geisterbilder). Ohne GPU-Compositing ist die Darstellung sauber.
    for (k, v) in [("WEBKIT_DISABLE_COMPOSITING_MODE", "1"), ("WEBKIT_DISABLE_DMABUF_RENDERER", "1")] {
        if std::env::var_os(k).is_none() {
            std::env::set_var(k, v);
        }
    }

    let cfg = read_config();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| handle_args(app, &argv)))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_menu_impl(app);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            config: Mutex::new(cfg.clone()),
            hotkey: Mutex::new(String::new()),
            menu_hidden_at: Mutex::new(None),
            bar: Mutex::new(Geom::default()),
            drag: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            init_config,
            save_config,
            list_desktop_apps,
            read_desktop_file,
            get_icon,
            refresh_icons,
            launch_app,
            path_info,
            place_bar,
            bar_geom,
            bar_drag_start,
            bar_drag_activate,
            bar_drag_cancel,
            bar_drag_follow,
            bar_drag_finish,
            toggle_menu,
            hide_menu,
            open_manager,
            pick_file,
            save_file_dialog,
            read_text_file,
            relocate_apps,
            set_autostart,
            get_autostart,
            open_url,
            quit_app,
            app_info
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                match window.label() {
                    "menu" => hide_menu_impl(window.app_handle()),
                    "manager" => {
                        let _ = window.hide();
                    }
                    _ => {}
                }
            }
        })
        .setup(move |app| {
            icons::warm_up();
            let handle = app.handle().clone();
            if let Some(bar) = app.get_webview_window("bar") {
                prepare_bar(&bar);
                let side = setting_str(&cfg, "side", "left");
                let num = |k: &str| cfg.get("settings").and_then(|s| s.get(k)).and_then(|v| v.as_f64());
                let pct = num("widthPct").unwrap_or(15.0);
                let pos = match (num("posX"), num("posY")) {
                    (Some(x), Some(y)) => Some((x as i32, y as i32)),
                    _ => None,
                };
                place_bar_impl(&handle, side, pct, pos);
                let _ = bar.show();
            }
            if let Some(m) = app.get_webview_window("menu") {
                prepare_popup(&m);
            }
            #[cfg(target_os = "linux")]
            start_pointer_poller(handle.clone());
            let lang = if cfg.is_null() { "de".to_string() } else { lang_of(&cfg) };
            if let Err(e) = setup_tray(&handle, &lang) {
                eprintln!("Tray-Symbol nicht verfügbar: {e}");
            }
            if cfg.is_null() {
                apply_hotkey(&handle, "Ctrl+Alt+Space");
            } else {
                apply_side_effects(&handle, &cfg);
            }
            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|a| a == "--manager" || a == "--settings") {
                open_manager_impl(&handle, None, None);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("SlaxxSTARTER konnte nicht gestartet werden");
}
