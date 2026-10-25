# Project structure

```
electron/
  main.cjs          app entry; default launch = main window + hidden popover; sendToTray()/removeTray() switch between taskbar and tray (– button/✕ → tray, openMain → taskbar via showWhenPainted); --route=X opens one surface; IPC handlers
  windows.cjs       per-route BrowserWindow presets (size, frame, transparency, theme-matched bg)
  tray.cjs          createTray: click toggles popover, right-click menu; flicker-free showPopover + positionNearTray
  preload.cjs       re-show handshake (window:will-show → window:painted, html.no-hover) + mac-style open/close classes (win-enter / win-exit / win-to-tray, --win-origin); window.cue = { window: {minimize, toggleMaximize, close, onMaximizedChange}, app: {openMain}, theme: {get, set}, popover: {hide, onOpening, ready} }
assets/icons/       icon.png (512), icon.ico (window/app), tray.png + @1.5x/@2x (generated)
assets/logo/        logo masters: symbol (accent/black/white/small cut), app icon, horizontal + stacked lockups (see docs/logo.md)
scripts/generate-icons.py  the logo geometry; writes assets/logo symbol + app-icon SVGs and assets/icons (Pillow), prints the paths for brand.ts
index.html          Vite entry, mounts #root
vite.config.ts      base './' so dist works over file://; dev server on 5173
src/
  main.tsx          imports fonts + styles, sets body[data-route], renders <App route>
  App.tsx           hash router: main | popover | onboarding | overlay | gallery
  electron.d.ts     typings for window.cue (undefined outside Electron)
  hooks/useWindowMaximized.ts  tracks maximise state from the main process
  hooks/useAppTheme.ts         Light/Dark/Auto shared by all windows (nativeTheme.themeSource via IPC)
  types.ts          PageId, NavItem, ChatSummary, Message, HistoryItem/Group, GuideCard, GuideStep
  constants/brand.ts  ACCENT, TRIANGLE_PATH, LOGO_PATHS + LOGO_SMALL_PATHS (generated), ICON_PATHS (stroke icon `d` strings)
  data/             mock content, the only place UI strings for lists live
    navigation.ts   sidebar nav items
    chat.ts         RECENT_CHATS, SAMPLE_MESSAGES, SUGGESTIONS
    history.ts      HISTORY groups, RECENT_QUESTIONS (popover)
    guides.ts       SAVED_GUIDES, DEMO_TOOLS, DEMO_GUIDE_STEPS
  styles/
    index.css       imports the three below
    tokens.css      colour/shadow variables, light + dark (OS or [data-theme])
    global.css      reset, body, .btn-primary/.btn-round/.btn-icon, .stage-bg, .section-label, drag regions
    animations.css  cue* keyframes + .anim-* helpers (durations ÷ --speed)
  components/
    icons/          CueTriangle (solid | outline-tracing), CueLogo (small cut at ≤24px), Icon + SearchIcon/MicIcon/WarningIcon, MousePointer
    ui/             WindowControls (Cue-styled – ☐ ✕, `decorative` for mocks), Toggle, Segmented, Misc.tsx (Kbd, StatusDot, Chip, TargetRing, Waveform)
    cursor/
      parts.tsx       CursorStage (280×200 canvas), Place, CueBubble, MockButton
      states/*.tsx    Idle, Listening, Thinking, Speaking, Pointing, NotFound, ReducedMotion
      cursorStates.ts CURSOR_STATES registry {id, name, description, Demo}
  windows/          one folder per real app surface
    main/           MainWindow (shell, `standalone` prop), Sidebar, Header
      pages/chat/       ChatPage, EmptyChat, MessageList, MessageBubble, Composer
      pages/            HistoryPage (+ pages.css)
      pages/guides/     GuidesPage (list, one row open at a time, empty state), GuideRow (summary → steps + Run guide), guides.css
      pages/settings/   SettingsPage, SettingsRow (SettingsGroup/Row/Select/Button)
    popover/        Popover (the card, also used in the gallery), PopoverWindow (tray window wrapper: Esc hides, focuses ask box on show)
    guide/          GuideStepBubble (Step n of N + Next/Stop), ConfirmBanner (irreversible-step warning)
    onboarding/     Onboarding (stepper window), steps/Welcome|Permissions|TryIt
    overlay/        CursorOverlay (transparent full-screen host for a cursor state)
  gallery/          design overview page (route #/gallery); not part of the shipped app
    Gallery.tsx     header nav + sections
    sections/       Hero, CursorStates, MainWindow, Popover, Guide, FirstRun, SectionHeading
    mocks/          CutlineMock (hero editor), SheetMock (guide demo), Taskbar
```

## Where to add things

- New screen in the main window: add a `PageId` in `types.ts`, an item in `data/navigation.ts`, a page under `windows/main/pages/`, and a case in `MainWindow.tsx`.
- New Electron window: add a preset in `electron/windows.cjs`, a route in `App.tsx`, a folder under `src/windows/`, and a `dev:<name>` script.
- New cursor state: add a component in `components/cursor/states/` and an entry in `cursorStates.ts`. The gallery picks it up automatically.
