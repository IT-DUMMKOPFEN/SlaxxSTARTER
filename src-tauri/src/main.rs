// SlaxxSTARTER – App-Starter (Dock + Launchpad) für Linux Mint
// © 2026 IT-Dummkopfen – MIT-Lizenz

mod desktop;
mod icons;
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

struct AppState {
    config: Mutex<Value>,
    hotkey: Mutex<String>,
    launchpad_hidden_at: Mutex<Option<Instant>>,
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
    fs::read_to_string(config_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null)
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

#[cfg(target_os = "linux")]
fn primary_monitor() -> Option<gtk::gdk::Monitor> {
    let display = gtk::gdk::Display::default()?;
    display.primary_monitor().or_else(|| display.monitor(0))
}

#[cfg(target_os = "linux")]
fn pointer_monitor() -> Option<gtk::gdk::Monitor> {
    let display = gtk::gdk::Display::default()?;
    if let Some(seat) = display.default_seat() {
        if let Some(ptr) = seat.pointer() {
            let (_, x, y) = ptr.position();
            if let Some(m) = display.monitor_at_point(x, y) {
                return Some(m);
            }
        }
    }
    primary_monitor()
}

fn place_dock_impl(win: &WebviewWindow, position: String, thickness: i32) {
    #[cfg(target_os = "linux")]
    {
        let w2 = win.clone();
        let _ = win.run_on_main_thread(move || {
            let Ok(gw) = w2.gtk_window() else { return };
            let Some(mon) = primary_monitor() else { return };
            let wa = mon.workarea();
            let (x, y, w, h) = match position.as_str() {
                "left" => (wa.x(), wa.y(), thickness, wa.height()),
                "right" => (wa.x() + wa.width() - thickness, wa.y(), thickness, wa.height()),
                _ => (wa.x(), wa.y() + wa.height() - thickness, wa.width(), thickness),
            };
            gw.resize(w, h);
            gw.move_(x, y);
        });
    }
}

fn prepare_dock(win: &WebviewWindow) {
    #[cfg(target_os = "linux")]
    {
        if let Ok(gw) = win.gtk_window() {
            gw.set_type_hint(gtk::gdk::WindowTypeHint::Dock);
            gw.set_keep_above(true);
            gw.set_skip_taskbar_hint(true);
            gw.set_skip_pager_hint(true);
            gw.set_accept_focus(false);
            gw.stick();
        }
    }
}

fn prepare_launchpad(win: &WebviewWindow) {
    #[cfg(target_os = "linux")]
    {
        if let Ok(gw) = win.gtk_window() {
            gw.set_skip_taskbar_hint(true);
            gw.set_skip_pager_hint(true);
            gw.set_keep_above(true);
        }
    }
}

fn cover_monitor(win: &WebviewWindow) {
    #[cfg(target_os = "linux")]
    {
        let w2 = win.clone();
        let _ = win.run_on_main_thread(move || {
            let Ok(gw) = w2.gtk_window() else { return };
            let Some(mon) = pointer_monitor() else { return };
            let g = mon.geometry();
            gw.move_(g.x(), g.y());
            gw.resize(g.width(), g.height());
            gw.stick();
            gw.set_keep_above(true);
        });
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

fn show_launchpad(app: &AppHandle, category: Option<String>) {
    if let Some(w) = app.get_webview_window("launchpad") {
        cover_monitor(&w);
        let _ = w.show();
        cover_monitor(&w);
        let _ = w.set_focus();
        force_focus("SlaxxSTARTER Launchpad");
        let _ = app.emit("launchpad-open", json!({ "category": category }));
    }
}

fn toggle_launchpad_impl(app: &AppHandle, category: Option<String>) {
    let state = app.state::<AppState>();
    let recently_hidden = state
        .launchpad_hidden_at
        .lock()
        .unwrap()
        .map(|t| t.elapsed() < Duration::from_millis(350))
        .unwrap_or(false);
    if let Some(w) = app.get_webview_window("launchpad") {
        let visible = w.is_visible().unwrap_or(false);
        if visible && category.is_none() {
            hide_launchpad_impl(app);
        } else if recently_hidden && category.is_none() {
            // wurde gerade durch Fokusverlust (Klick aufs Dock) geschlossen
        } else {
            show_launchpad(app, category);
        }
    }
}

fn hide_launchpad_impl(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("launchpad") {
        let _ = w.hide();
        *app.state::<AppState>().launchpad_hidden_at.lock().unwrap() = Some(Instant::now());
    }
}

fn open_settings_impl(app: &AppHandle, page: Option<String>, app_id: Option<String>) {
    hide_launchpad_impl(app);
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        force_focus("SlaxxSTARTER");
        let _ = app.emit_to("settings", "settings-open", json!({ "page": page, "appId": app_id }));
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
        ["Open Launchpad", "Settings…", "Help", "Quit SlaxxSTARTER"]
    } else {
        ["Launchpad öffnen", "Einstellungen…", "Hilfe", "SlaxxSTARTER beenden"]
    }
}

fn build_tray_menu(app: &AppHandle, lang: &str) -> tauri::Result<Menu<tauri::Wry>> {
    let t = tray_texts(lang);
    let lp = MenuItem::with_id(app, "launchpad", t[0], true, None::<&str>)?;
    let st = MenuItem::with_id(app, "settings", t[1], true, None::<&str>)?;
    let he = MenuItem::with_id(app, "help", t[2], true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let qu = MenuItem::with_id(app, "quit", t[3], true, None::<&str>)?;
    Menu::with_items(app, &[&lp, &st, &he, &sep, &qu])
}

fn setup_tray(app: &AppHandle, lang: &str) -> tauri::Result<()> {
    let menu = build_tray_menu(app, lang)?;
    let mut b = TrayIconBuilder::with_id("main")
        .tooltip("SlaxxSTARTER")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "launchpad" => show_launchpad(app, None),
            "settings" => open_settings_impl(app, None, None),
            "help" => open_settings_impl(app, Some("help".into()), None),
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
fn save_config(
    app: AppHandle,
    window: tauri::Window,
    state: tauri::State<AppState>,
    config: Value,
) -> Result<(), String> {
    write_config(&config)?;
    *state.config.lock().unwrap() = config.clone();
    apply_side_effects(&app, &config);
    let _ = app.emit("config-changed", json!({ "from": window.label() }));
    Ok(())
}

#[tauri::command]
async fn list_desktop_apps(lang: String) -> Vec<desktop::DesktopApp> {
    tauri::async_runtime::spawn_blocking(move || desktop::list_apps(&lang))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn read_desktop_file(path: String, lang: String) -> Option<desktop::DesktopApp> {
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
async fn list_windows() -> Result<Vec<system::WinInfo>, String> {
    tauri::async_runtime::spawn_blocking(system::list_windows)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn activate_window(id: String) -> Result<(), String> {
    system::activate_window(&id)
}

#[tauri::command]
fn path_info(path: String) -> Value {
    let p = std::path::Path::new(&path);
    let meta = fs::metadata(p).ok();
    #[cfg(unix)]
    let exec = {
        use std::os::unix::fs::PermissionsExt;
        meta.as_ref().map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0).unwrap_or(false)
    };
    #[cfg(not(unix))]
    let exec = false;
    json!({
        "exists": meta.is_some(),
        "isDir": meta.as_ref().map(|m| m.is_dir()).unwrap_or(false),
        "executable": exec,
        "name": p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default(),
        "stem": p.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default(),
    })
}

#[tauri::command]
fn set_input_rects(window: WebviewWindow, rects: Vec<[f64; 4]>) {
    #[cfg(target_os = "linux")]
    {
        let w2 = window.clone();
        let _ = window.run_on_main_thread(move || {
            let Ok(gw) = w2.gtk_window() else { return };
            let Some(gdkw) = gw.window() else { return };
            let region = gtk::cairo::Region::create();
            for r in rects {
                let rect = gtk::cairo::RectangleInt::new(
                    r[0].floor() as i32,
                    r[1].floor() as i32,
                    r[2].ceil().max(0.0) as i32,
                    r[3].ceil().max(0.0) as i32,
                );
                let _ = region.union_rectangle(&rect);
            }
            gdkw.input_shape_combine_region(&region, 0, 0);
        });
    }
    #[cfg(not(target_os = "linux"))]
    let _ = (window, rects);
}

#[tauri::command]
fn place_dock(window: WebviewWindow, position: String, thickness: i32) {
    place_dock_impl(&window, position, thickness);
}

#[tauri::command]
fn toggle_launchpad(app: AppHandle, category: Option<String>) {
    toggle_launchpad_impl(&app, category);
}

#[tauri::command]
fn hide_launchpad(app: AppHandle) {
    hide_launchpad_impl(&app);
}

#[tauri::command]
fn open_settings(app: AppHandle, page: Option<String>, app_id: Option<String>) {
    open_settings_impl(&app, page, app_id);
}

#[tauri::command]
async fn pick_file(app: AppHandle, kind: String) -> Option<String> {
    let mut d = app.dialog().file();
    if kind == "icon" {
        d = d.add_filter("Bilder / Images", &["png", "svg", "jpg", "jpeg", "gif", "webp", "ico"]);
        if std::path::Path::new("/usr/share/icons").is_dir() {
            d = d.set_directory("/usr/share/icons");
        }
    } else if kind == "desktop" {
        d = d.add_filter("Desktop-Dateien", &["desktop"]);
        d = d.set_directory("/usr/share/applications");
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
    let mut c = std::process::Command::new("xdg-open");
    c.arg(url);
    c.spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn app_info() -> Value {
    json!({
        "version": env!("CARGO_PKG_VERSION"),
        "configPath": config_path().to_string_lossy(),
        "wmctrl": desktop::in_path("wmctrl"),
        "session": std::env::var("XDG_SESSION_TYPE").unwrap_or_default(),
        "desktop": std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default(),
        "lang": std::env::var("LANGUAGE").ok().filter(|s| !s.is_empty())
            .or_else(|| std::env::var("LANG").ok()).unwrap_or_default(),
    })
}

// ---------------------------------------------------------------- Start

fn handle_args(app: &AppHandle, args: &[String]) {
    if args.iter().any(|a| a == "--launchpad") {
        toggle_launchpad_impl(app, None);
    } else if args.iter().any(|a| a == "--quit") {
        app.exit(0);
    } else {
        open_settings_impl(app, None, None);
    }
}

fn main() {
    let cfg = read_config();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            handle_args(app, &argv);
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_launchpad_impl(app, None);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            config: Mutex::new(cfg.clone()),
            hotkey: Mutex::new(String::new()),
            launchpad_hidden_at: Mutex::new(None),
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
            list_windows,
            activate_window,
            path_info,
            set_input_rects,
            place_dock,
            toggle_launchpad,
            hide_launchpad,
            open_settings,
            pick_file,
            save_file_dialog,
            read_text_file,
            set_autostart,
            get_autostart,
            open_url,
            quit_app,
            app_info
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                if window.label() == "launchpad" {
                    hide_launchpad_impl(window.app_handle());
                } else if window.label() == "settings" {
                    let _ = window.hide();
                }
            }
        })
        .setup(move |app| {
            icons::warm_up();
            let handle = app.handle().clone();

            if let Some(dock) = app.get_webview_window("dock") {
                prepare_dock(&dock);
                let pos = setting_str(&cfg, "position", "bottom");
                place_dock_impl(&dock, pos, 480);
                let _ = dock.show();
                #[cfg(target_os = "linux")]
                if let Ok(gw) = dock.gtk_window() {
                    if let Some(gdkw) = gw.window() {
                        // bis das Dock gezeichnet ist: keine Mausklicks abfangen
                        gdkw.input_shape_combine_region(&gtk::cairo::Region::create(), 0, 0);
                    }
                }
            }
            if let Some(lp) = app.get_webview_window("launchpad") {
                prepare_launchpad(&lp);
            }
            let lang = if cfg.is_null() { "de".to_string() } else { lang_of(&cfg) };
            if let Err(e) = setup_tray(&handle, &lang) {
                eprintln!("Tray-Symbol nicht verfügbar: {e}");
            }
            if !cfg.is_null() {
                apply_side_effects(&handle, &cfg);
            } else {
                apply_hotkey(&handle, "Ctrl+Alt+Space");
            }
            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|a| a == "--settings") {
                open_settings_impl(&handle, None, None);
            } else if args.iter().any(|a| a == "--launchpad") {
                let h2 = handle.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(800));
                    show_launchpad(&h2, None);
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("SlaxxSTARTER konnte nicht gestartet werden");
}
