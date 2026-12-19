# North Africa • Campaign Desk 0.2.0

Self-hosted multiplayer campaign assistant with shared inventories, per-formation logistics plans and GM stage review. Enter your own formations, orders and rates. This release uses configurable calculations. It includes no published game data, maps or official game tables.

## Upgrade from 0.1

Stop the old server and back up campaign.sqlite before upgrading. Extract this version to a new folder, copy your save beside start.mjs and launch it. Startup adds the fields for stage 1, zero rates and empty workshops. Existing truck and tank counts remain ready for use. Keep the original backup if you need to go back to 0.1.

## Run a supply stage

1. **Edit** the formation's opening inventory. Trucks and tanks count ready vehicles. Enter vehicles already awaiting repair separately. For a depot, use a formation with zero personnel and vehicles.
2. Choose **Plan**. Set distance and ammo for this stage. Set recurring rates for rations, cooking water, movement fuel, evaporation, breakdowns and repairs. Watch the preview as you type. Rates start at zero so the group can choose its own. Saving a plan leaves stock unchanged.
3. Check the second line of each balance. If a formation is short, choose **Send** on another friendly formation and select the destination. Transfers of fuel, water, food and ammo take effect immediately, with no travel or haulage cost. Both revisions are checked before stock moves. Use distinct formation names to make destinations easy to identify.
4. The GM chooses **Review stage**. Resolve shortages before applying. Both teams advance together. A stale review or an invalid formation stops the entire update. Successful resolution spends supplies, updates vehicle readiness, clears distance and ammo orders, and advances the stage counter. There is no automatic undo.
5. Open **Activity** to check who changed a plan, moved stock or resolved a stage. Players only see their side. The GM can open each side separately. Players retain manual inventory editing for corrections.

### Calculation example

For 10 personnel using 5 L of water plus 1.5 L for cooking and 1.25 kg food per person, a stage consumes 65 L and 13 kg. Ten ready trucks at 0.25 L/km and two tanks at 1.5 L/km driving 20 km use 110 L. With 140 L in stock and 5% evaporation another 7 L is lost, leaving 23 L.

- Water including cooking and food each round up to whole units. Ammo uses the ordered kilograms. Driving fuel and evaporation round up separately. Evaporation uses opening fuel after any transfers.
- The same distance applies to every ready vehicle. Breakdown percentages apply to opening ready counts, rounded to the nearest whole vehicle by type, with halves rounded up. Each repair capacity returns at most that many vehicles from the opening workshop. New breakdowns wait until the next stage.
- These are deterministic planning assumptions. The group handles convoy routing, combat and any exceptions manually.

## Host on Windows, Linux or macOS

Any of the three systems can run the server. Players can mix operating systems and only need a browser. Install [Node.js 24 LTS](https://nodejs.org/) on the host, extract the ZIP to a writable folder and open a terminal there. No npm install is needed.

| Host | Interactive launcher | Local only | Trusted LAN | Online |
|---|---|---|---|---|
| Windows | Double-click Start.cmd | `.\Start.cmd --local` | `.\Start.cmd --lan` | `.\Start.cmd --online` |
| Linux | `sh Start.sh` | `sh Start.sh --local` | `sh Start.sh --lan` | `sh Start.sh --online` |
| macOS | `sh Start.command` | `sh Start.command --local` | `sh Start.command --lan` | `sh Start.command --online` |

On macOS, optionally run `chmod +x Start.command` to enable double-click launch. In the menu choose **L**, **T** or **O** and press Enter.

### Headless or dedicated host

On any OS run `node start.mjs --online`, `node start.mjs --lan` or `node start.mjs --local` from the application directory. These skip the prompt. An always-on machine can run the server without a GUI. Keep the console output private because it includes the online link. For unattended restarts remember that the link changes.

All launchers default to campaign.sqlite beside start.mjs. To store data elsewhere set CAMPAIGN_DB to an absolute writable file path before starting. To transfer hosting between systems stop the old host, copy campaign.sqlite to the new host's application folder, and start the new host. Back up any existing destination save first. Run one host per campaign database.

## Online play

1. Install [cloudflared for your host OS](https://developers.cloudflare.com/tunnel/downloads/). Make sure `cloudflared --version` works in a new terminal.
2. Start online mode using the table above. No port forwarding is needed.
3. Copy the entire HTTPS link from the console including the # and everything after it. Open it yourself and share privately with the group. The browser hides the key after opening, so copy from the console, not the address bar. The bare URL cannot sign in.
4. Create an account and campaign or sign in to an existing account. Privately send each new player the appropriate team code under **Team invitation codes**. Players open the link, register or sign in, then join using the code. Existing members simply reopen the campaign.
5. Leave the host awake and the console running. Ctrl+C ends the session. Restarting creates a new link but preserves accounts, memberships and saves in the same folder.

Cloudflare Quick Tunnels provide temporary public endpoints for testing with no uptime guarantee. Cloudflare terminates HTTPS and forwards traffic to the local app. Anyone with the complete link can register accounts. Share only with trusted players and use unique passwords. Stop the host if the link leaks. Team codes persist across restarts. This build has no membership removal. For troubleshooting see [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), including limitations with existing cloudflared configuration files.

## Local and LAN play

1. Use local mode for one computer or trusted LAN mode to share over a private network.
2. Start the host using the table above.
3. Keep the console open and visit http://127.0.0.1:8787 on the host. Create an account and a campaign. The creator is the GM.
4. Expand **Team invitation codes**. Give each player the code for their own side privately. On LAN players open the host's private IPv4 address on port 8787 (for example http://192.168.1.20:8787), create accounts and join with their code. Allow the host through the firewall only on your private network.
5. Add formations, enter whole quantities and save. Edits appear on other active campaign screens within about three seconds. If an edit conflicts, copy your proposed values before closing and reopening the record.

From a terminal in this folder run `node server.mjs` or `node server.mjs --lan`. For solo testing use different browser profiles for GM and players.

## Access and storage

- GM sees both sides and can delete formations. Players can view and edit all formations on their own side. Each account can have one side per campaign.
- Accounts and campaigns persist in campaign.sqlite beside start.mjs by default. Stop with Ctrl+C before copying that file for backup. Restore by putting it beside start.mjs by default with the server stopped. Keep backups private and preserve the database when upgrading.
- Sessions expire after 24 hours or on server restart. No password recovery, invitation rotation or player removal yet.
- Local/LAN modes are for trusted networks only. LAN mode listens on all IPv4 interfaces. HTTP is unencrypted, registration is open and codes are reusable. Use unique passwords. Do not forward the port to the internet.

## Development checks

Run `node test.mjs` with port 8787 free. It uses a temporary database, starts and restarts the server, checks client syntax and exercises the multiplayer API.

Optional browser test requires Python, Playwright and its Chromium installation. Start a separate disposable server with CAMPAIGN_DB set to :memory: and run `python smoke.py` in another terminal. This creates three accounts and tests concurrent editing, supply plans, shortages, transfers, history and GM stage resolution.

On all three platforms run `node test.mjs --lan` to test LAN mode and `node test.mjs --mock-online` to repeat the API suite with a simulated tunnel, check origin and access key enforcement, and verify secure cookies. This does not contact Cloudflare.
