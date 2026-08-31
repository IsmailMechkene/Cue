use tauri::Manager;

#[cfg(target_os = "windows")]
const GLASS_TINT: (u8, u8, u8, u8) = (7, 20, 58, 112);

#[cfg(target_os = "windows")]
fn apply_native_glass(window: &tauri::WebviewWindow) -> Result<(), String> {
    window_vibrancy::apply_blur(window, Some(GLASS_TINT)).map_err(|error| error.to_string())
}

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
fn set_native_glass(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    if let Some(window) = app.get_webview_window("main") {
        if enabled {
            apply_native_glass(&window)?;
        } else {
            window_vibrancy::clear_blur(&window).map_err(|error| error.to_string())?;
        }
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            #[cfg(target_os = "windows")]
            if let Some(window) = app.get_webview_window("main") {
                if let Err(error) = apply_native_glass(&window) {
                    eprintln!("Unable to apply Windows glass: {error}");
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![greet, set_native_glass])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
