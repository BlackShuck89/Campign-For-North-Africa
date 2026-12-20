# Campaign Desk 1.0 • Desktop preview

The desktop branch uses the same game, network protocol and SQLite format as the browser version. Extract the GitHub artifact and the archive inside it. No separate Node.js or cloudflared installation is required. These preview builds are unsigned.

| System | Desktop | Headless |
|---|---|---|
| Windows x64 | CampaignDesk.exe (WebView2 runtime required) | desk-server.exe |
| Linux x64 | Make CampaignDesk.AppImage executable, then open it. May need FUSE and a tray extension. | ./desk-server |
| macOS Apple silicon | Campaign Desk.app | ./desk-server |

The desktop control window starts a private loopback service. Paste a player link to join without hosting, or start a host, then choose Play. Share only the player link. Close the host window to keep hosting in the tray on supported systems. Use the tray menu to restore the panel or quit. If your desktop hides tray icons, minimize the host panel instead. Quit stops all hosted sessions. Use the normal browser edition if your WebView cannot download campaign exports.

The server defaults to local mode. Pass --lan for a trusted network or --online for a temporary Cloudflare tunnel. Use --setup YOUR_HOSTNAME, --dedicated and --link with an existing HTTPS proxy as explained in the [hosting guide](https://github.com/BlackShuck89/Campign-For-North-Africa/tree/desktop). Set DESK_PORT to select a port. The standalone server needs no graphical interface.

Both executables unpack their embedded engine into a private temporary directory on startup. This directory must allow executable files. Databases and settings persist separately in CampaignDesk under the local application data directory. The launcher displays its location. The server shows it with --help. Set DESK_HOME to use a different writable location. Stop both editions before copying a backup of campaign.sqlite, .env and launcher-settings.json into that folder. Only run one host per database. Browser players can connect normally.

Optional update checks compare the desktop branch version file. Download replacements manually from the [native build workflow](https://github.com/BlackShuck89/Campign-For-North-Africa/actions/workflows/native.yml). No silent installation.

## Building

See .github/workflows/native.yml for the runner setup. Prepare the native runtime with package.py, then desktop/build.py. The latter consumes a clean platform-matched dist folder, generates the icon set and embeds an engine archive at compile time. The separate server manifest is in headless. The Tauri front end uses WebView2, WKWebView or WebKitGTK. No remote Tauri command permissions are granted. Rust builds require the Tauri 2 tooling and platform prerequisites. Server execution does not require the Tauri UI.

The separate headless Cargo manifest uses only the runtime wrapper and terminal signal handling. The build runs a disposable local server and tests its health, then starts the actual desktop app with a temporary profile. Both the control panel and a second game WebView must make their normal API requests before the desktop test passes.
