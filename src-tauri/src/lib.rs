use tauri::Manager;

#[cfg(target_os = "windows")]
const GLASS_TINT: (u8, u8, u8, u8) = (7, 20, 58, 112);

#[cfg(target_os = "windows")]
fn apply_native_glass(window: &tauri::WebviewWindow) -> Result<(), String> {
    window_vibrancy::apply_blur(window, Some(GLASS_TINT)).map_err(|error| error.to_string())
}

#[cfg(target_os = "windows")]
fn round_native_window(window: &tauri::WebviewWindow) -> Result<(), String> {
    use std::ffi::c_void;
    use windows::Win32::{
        Foundation::RECT,
        Graphics::{
            Dwm::{
                DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
            },
            Gdi::{CreateRoundRectRgn, SetWindowRgn},
        },
        UI::WindowsAndMessaging::GetClientRect,
    };

    let hwnd = window.hwnd().map_err(|error| error.to_string())?;

    unsafe {
        // Ask DWM for its antialiased Windows 11 corner treatment first.
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &DWMWCP_ROUND as *const _ as *const c_void,
            size_of_val(&DWMWCP_ROUND) as u32,
        );

        // Transparent frameless windows are not always rounded by DWM, so the
        // window region guarantees that the native blur is clipped as well.
        let mut bounds = RECT::default();
        GetClientRect(hwnd, &mut bounds).map_err(|error| error.to_string())?;

        let scale = window.scale_factor().map_err(|error| error.to_string())?;
        let corner_diameter = (56.0 * scale).round() as i32;
        let region = CreateRoundRectRgn(
            0,
            0,
            bounds.right + 1,
            bounds.bottom + 1,
            corner_diameter,
            corner_diameter,
        );

        if region.is_invalid() {
            return Err("Windows could not create the rounded window region".into());
        }

        if SetWindowRgn(hwnd, Some(region), true) == 0 {
            return Err("Windows could not apply the rounded window region".into());
        }
    }

    Ok(())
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
                if let Err(error) = round_native_window(&window) {
                    eprintln!("Unable to round the Cue window: {error}");
                }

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
