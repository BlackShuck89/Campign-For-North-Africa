> **Desktop preview** · [Native setup and server commands](desktop/README.md) · [Desktop and server downloads](https://github.com/BlackShuck89/Campign-For-North-Africa/actions/workflows/native.yml)

# North Africa • Campaign Desk 1.0.0

Self-hosted multiplayer campaign assistant with shared inventories, per-formation logistics plans and GM stage review. Enter your own formations, orders and rates. This release uses configurable calculations. The map and rules are original. No published game assets are included.

![Map counters, supply symbols and route patterns](field-key.svg)

![Coastal crossing example with two convoys, a supply line, movement and a scout report](sector.png)

## Version 1.0 · First session

1. Extract a [portable package](https://github.com/BlackShuck89/Campign-For-North-Africa/actions/workflows/platforms.yml) and launch Start.cmd on Windows or run `sh Start.sh` on Linux or `sh Start.command` on macOS. Start a local host, open Campaign Desk and create an account.
2. Choose **Practice a turn** from the lobby. Inspect M3, choose the shorter move to I5 and resolve the sample turn. The exercise never writes to the server.
3. Choose a preset under **Host a campaign**, or open **Scenario editor**. Place units or the flag by clicking the map. Choose a title, opening weather, victory target and movement budget. Edit starting inventories and morale and add or remove formations. Both sides need personnel. Save a JSON template to reuse it. Load it inside the editor. Use the lobby import only for exported campaigns already in progress.
4. Open **Team invitation codes** to invite players. The GM can pause joining, replace a code or remove a player. Removal also replaces that team's code. Reopen locked orders first. The launcher can pause new accounts for the current server process. To start with registration paused set DESK_REGISTRATION=closed in .env after creating host accounts.
5. Select a column, enable **Show reach** and inspect the green outlines. A red preview beyond reach needs a shorter destination. Save orders and use **Review stage** to advance. Each new preset allows six terrain points per move. Editor scenarios allow 5–99. Open play, legacy campaigns and the simple custom objective retain unrestricted travel.

### Opening balance

| Preset | Objective | Distance from either start | Terrain cost | Earliest arrival |
|---|---|---:|---:|---:|
| Coastal crossing | M3 | 60 km | 8 | Stage 2 resolution |
| Oasis watch | L7 | 40 km | 9 | Stage 2 resolution |

Staffed formations in new presets and editor scenarios start at 3 L of water and 1 kg of food per person per stage, 0.35 L/km per truck and 2 L/km per tank. The GM and logistics players can change these assumptions. At full initial strength a 200-person column has four complete stages of water. Plan resupply early.

Automated checks compare the two sides' route lengths, terrain costs, opening consumption and combat dice combinations. These checks do not establish long-term competitive balance. The 24 × 10 map remains an original schematic with a traced shoreline, sector labels, highlighted road and terrain detail.

### Upgrading

Stop your previous host and back up campaign.sqlite before copying the database and private settings to the new folder. Existing campaigns keep their positions, supply rates and movement rules. New presets use the updated starting positions. For source installs, use Node.js 24.


## Mediterranean supply and objectives

### Start a scenario

Choose a scenario in the lobby. **Open play** starts empty with no victory target. **Coastal crossing** awards victory at three points for M3. **Oasis watch** uses five points at L7. **Custom objective** lets you choose any land hex and a target from 1 to 99. Scored games start with a harbor unit and a mobile column per side. Set your own consumption rates in each formation's plan.

The side with personnel alone on the flag hex after movement and arrivals earns one point per stage. Empty and contested hexes score nothing. Scores are public. The result freezes at the target while play may continue.

### Supply by sea

- Use **Fleet orders** as GM, Commander or Logistics. Each side gets one private order per stage. Send up to 1,000 units of one supply from off-map, take the smaller escorted load, or use the fleet to interdict the opposing convoy. Hold clears an order. An unescorted shipment delivers 500 if intercepted and 1,000 otherwise. An escorted one delivers 675 or 750.
- The Axis port is B3 and the Allied port is W4. An anchor marks each port and a ship shows an incoming friendly convoy. Cargo arrives after movement, consumption and reinforcements. It cannot pay the current stage's costs.
- The first friendly formation by name at the port automatically receives up to 500 units per stage, or 250 in a sandstorm. Fuel, water, food and ammunition unload in that order. One liter or kilogram uses one capacity unit. Enemy personnel or a missing receiver hold cargo in the queue. Use **Send** for onward transfers.
- These are abstract convoy orders. Ship inventories and individual naval battles are outside this version.

### Personnel and intelligence

**Prisoner transfer** lets the GM move personnel into opposing custody when opposing troops are within one hex, or return prisoners to a friendly formation. Transfers take effect immediately. Each side's total prisoners held is public.

An eye on the map marks the previous stage's successful scout observations, including empty hexes. **Recon reports** keeps the last 12 observations per team, with stage and location. Haze hides strength estimates. Sightings show positions at the start of the reported stage.

## Version 0.8 · Portable host and campaign files

### Start the graphical launcher

Open the latest successful [GitHub Actions run](https://github.com/BlackShuck89/Campign-For-North-Africa/actions/workflows/platforms.yml) while signed in and download the CampaignDesk artifact matching your operating system and processor. Unpack the outer download and the portable archive inside into a writable folder. Portable builds include Node.js 24 and a checksum-verified Cloudflare tunnel helper. No system installation is needed for local, LAN or temporary online hosting. A browser is still required.

| Host | Start |
|---|---|
| Windows x64 | Double-click Start.cmd |
| Linux x64 | Run `sh Start.sh` in the extracted folder |
| macOS Apple silicon | Run `sh Start.command` in Terminal |

The launcher opens a browser panel on the host computer. If it does not open automatically, use the private console link. Keep the console running and never share that panel link. Select the mode and port, then **Start server**. Open the campaign desk and share only the player link. Stop the server in the panel before closing the console. Closing the browser tab alone leaves the launcher running.

Settings persist in launcher-settings.json. Update checks are opt-in at startup or manual via **Check for updates**. The launcher requests version.json from the repository's main branch and never installs an update automatically. GitHub Actions downloads expire. The source ZIP does not contain the portable runtimes. Source users need Node.js 24 and cloudflared for temporary online games. Use `node start.mjs` for the console menu or `node start.mjs --gui` for the panel.

**Dedicated mode** still requires DNS and an HTTPS proxy. On first setup the panel can create .env from your hostname. Match the proxy's upstream port to your selection. The existing Docker workflow is separate and uses 8787. For terminal commands on portable builds substitute runtime/node (runtime\\node.exe on Windows) for node.

### Move a campaign or upgrade

- **Full upgrade** — Stop the host. Back up campaign.sqlite separately. Copy it into the new folder with .env and launcher-settings.json if present. Preserve custom database locations. This keeps accounts, history, team codes, checkpoints and notification settings.
- **Portable copy** — The GM chooses **Export campaign**. Treat the JSON as private because it contains both sides' positions, inventories and pending orders. From the signed-in lobby choose **Import as new campaign**. The import creates a separate campaign with the importer as GM. It preserves stage, weather, readiness mode, formation links, aircraft and orders. It starts unlocked with fresh team codes and no prior members, checkpoints, history or Discord settings. Limits are 8 MiB and 5,000 formations. Import only files you trust.

## Version 0.7 · Stable online hosting and Discord

For a one-night session use **O** as before. For a persistent address, use an always-on computer with a domain and the dedicated setup below. Players only need a browser. The host stores saves. Existing 0.6 saves upgrade on startup. Stop the old host and copy campaign.sqlite to a separate backup before changing versions.

### Dedicated hosting with Docker Compose

1. Install Node.js 24 and Docker with Compose on the host. Use Linux containers. Point a hostname such as desk.example.org at this host. Allow inbound TCP ports 80 and 443 to Caddy. Keep 8787 private. If behind a router, forward only 80 and 443. If your ISP blocks inbound traffic, use a VPS or the temporary tunnel.
2. From a writable copy of the repository run `node start.mjs --setup desk.example.org` with your actual hostname. This creates a private .env file and refuses to overwrite it. Keep this file out of source control and shared ZIPs.
3. Start with `docker compose up -d --build --wait`. Caddy manages HTTPS. The containers restart with Docker unless explicitly stopped. Keep Docker running and use the same project folder or Compose project name when upgrading.
4. Run `node start.mjs --link` locally on the host. Copy the entire link including the # fragment privately. Open the link, register and create a campaign. Give each player the link and the correct team code. Anyone with the link can register. The browser removes the fragment after opening. Use the full link again in new tabs.
5. Keep the link and .env private. To rotate access replace DESK_KEY in .env with a new 36-character lowercase hex value from `node -e "console.log(require('node:crypto').randomBytes(18).toString('hex'))"`, then run `docker compose up -d --force-recreate`. This does not remove existing memberships. Sessions end after 24 hours or a server restart, but the unrotated link stays valid.

**Compose saves** live in the saves volume at /data/campaign.sqlite. They are separate from the desktop save. Do not use `docker compose down -v` on a live installation. To back up, use `docker compose stop desk`, `docker compose cp desk:/data/campaign.sqlite ./backup.sqlite` with a fresh filename, then `docker compose start desk`.

To import a host save into a new, empty volume, run these commands in the repository before the first start. The last command refuses to replace an existing database.

```sh
docker compose build desk
docker compose run --rm -v ./campaign.sqlite:/import.sqlite:ro desk node -e "const fs=require('node:fs'); fs.copyFileSync('/import.sqlite','/data/campaign.sqlite',fs.constants.COPYFILE_EXCL)"
```

### Dedicated hosting with an existing HTTPS proxy

Use the same setup and link commands. Run `node start.mjs --dedicated` or choose **D**. This starts an HTTP listener on 127.0.0.1:8787. Configure a trusted HTTPS reverse proxy on the same machine for your exact DESK_DOMAIN. Forward the original Origin, set X-Forwarded-Proto to https and set X-Forwarded-For to the connecting address. Leave DESK_CONTAINER unset. Use your operating system's service manager for automatic restart. A named tunnel with a fixed HTTPS hostname can also provide the proxy. This mode uses the desktop campaign.sqlite path and supports CAMPAIGN_DB.

### Optional Discord notifications

1. As GM, find the campaign number in **Discord notifications** below the ledger. Create an incoming Discord webhook in the channel intended for that campaign.
2. In the host's private .env beside start.mjs, add a line like `DESK_DISCORD_3=https://discord.com/api/webhooks/ID/TOKEN` with your campaign number and actual webhook URL. Use a separate setting for each campaign. For local or temporary modes create .env manually if needed.
3. Restart the host or run `docker compose up -d --force-recreate desk` to reload settings. In the GM panel select **Enable alerts**. No test message is sent. Disable alerts there to clear pending deliveries. An in-flight message may still arrive.

Alerts include only campaign and stage numbers and the event. They cover everyone ready, lock, reopen, advance and checkpoint restore. The server queues messages with campaign writes, suppresses mentions and retries transient failures up to four times. Delivery may repeat after an interrupted request. The GM panel shows delivery status. Webhook credentials stay on the server. Changing the URL requires enabling alerts again. Remove or rotate a compromised webhook in Discord.

## Version 0.6 · Command and recovery

Stop the old host, back up campaign.sqlite, then copy it beside start.mjs in the new folder. Existing campaigns open in **Open play**. New and existing players default to Commander. All changes are saved on the host, so teammates can plan at different times while the server is running.

### Reading the board

The map and ledger share icons. The symbol follows inventory, with an airfield taking priority, then tanks, personnel, trucks and finally a depot for a formation without any of those. AX and AL identify the two sides. A numbered badge shows the stack size. A mixed stack shows ± to the GM. The highlighted counter represents the selected formation. The map legend shows the line patterns for supply, movement, flights and previews. Green bars show the fraction of each supply remaining after planned use. Exact balances and shortages remain visible. The amber morale bar uses a 0–100 scale.

### Team workflow

1. The GM can use **Assign roles** after players join. A Commander can edit inventories and issue all team orders. Ground handles placement and movement, Logistics handles supply plans, transfers and links, and Air handles flight orders. Observers can view their own side and have no vote. GM operations stay exclusive to the host campaign creator.
2. Choose **Require readiness** to use coordinated orders. Active players select **Mark ready** after reviewing their side. They can withdraw before lock. Successful edits reset the affected team's votes. Combat, weather and role changes clear both sides. Opponents cannot see each other's roster or votes.
3. The GM chooses **Lock orders** when ready, or **Lock early** with explicit confirmation if someone is unavailable. Locking freezes campaign changes and joining. Use **Reopen orders** to make corrections. Existing votes stay in place until withdrawn or reset by an edit.
4. **Review stage** and apply it. A successful advance reopens planning and clears votes. In Open play the GM can advance directly. Inventory and weather checks apply in both modes.

### Recovery

The last five successful stage advances each keep a checkpoint immediately before resolution. The GM can reopen orders, select **Checkpoints**, choose a stage and confirm replacement. Restoring replaces the campaign's formations, aircraft, supply plans, orders, weather and stage, including units created or deleted since then. It clears votes and invalidates old formation edits. Membership, role assignments, mode, checkpoint list and historical activity remain. Already resolved immediate combat is part of the checkpoint. Checkpoints share the same SQLite file, so continue keeping separate backups for disk failure or file loss.

## Version 0.5 · Air operations

Back up campaign.sqlite with the server stopped and copy it beside start.mjs before launching. Existing formations keep their inventories and start without airfields. The following are original house rules.

1. Place a depot or formation on land and cancel its movement order. The GM chooses **Create airfield** in its ledger row, enters aircraft counts and sets repair capacity per aircraft type. Close an airfield to remove its aircraft inventory before relocating the base.
2. Select the base on the map, choose a land hex and use **Plan flight**, or use **Flight plan** in its row. Each side can schedule one flight per field per stage. A new order replaces the old one. Cancel a flight before changing the aircraft inventory.
3. Check the forecast. Flights use the field's existing fuel and ammo. A shortfall blocks stage resolution until resolved. Ground combat leaves flight and supply ammunition reserved. Sandstorms ground all flights. Cancel existing orders or change conditions before advancing.
4. The GM applies the stage. Missions use opening positions. Check each side's **Activity** for flight results, sightings, raids and maintenance. Orders clear on successful resolution. The forecast excludes incoming enemy damage.

| Mission | Aircraft | Radius | L per km flown | Ammo per plane |
|---|---|---:|---:|---:|
| Reconnaissance | Scouts | 180 km | 1 | 0 kg |
| Bombing | Bombers | 140 km | 3 | 100 kg |
| Interception | Fighters | 100 km | 2 | 15 kg |

Each plane consumes 20 L plus both legs of the straight-line trip. Fighters patrol their assigned hex. Each fighter turns back one incoming aircraft there. Orders resolve in formation name and ID order. For each encounter, one incoming plane is lost per three engaged and one fighter per five. An intercepted flight still consumes supplies.

One surviving scout reaching the target reports enemy formation names, personnel and ready tanks at that hex. Haze reveals only contact counts. Each bomber reaching the target causes up to two personnel casualties, or one in haze, allocated across enemy formations in order. Casualties apply before scheduled deliveries. A quarter of surviving dispatched planes, rounded up, enter service. Repairs return aircraft from the opening service queue only.

## Version 0.4 · Ground operations

These are original tabletop house rules. Back up campaign.sqlite while the host is stopped, then copy it beside start.mjs in the new version. The automatic migration retains existing data and starts old formations at 75 morale, with clear skies and no scheduled deliveries.

1. **Change weather** lets the GM set conditions. Each stage opens with an automatic roll after the initial clear stage. Clear has a 3 in 6 chance, haze 2 in 6 and sandstorm 1 in 6. Haze cuts attack strength by 10% and sandstorm by 30%. Weather also affects air operations.
2. **Ground combat** lets the GM pick an eligible attacker and defender in the same or neighboring hexes. Current positions count. Movement orders resolve later. Each staffed formation can participate once per stage. Attacking requires at least 25 morale and 1 kg of ammo beyond the supply plan. An unarmed defender can still fight.
3. **Roll and resolve** immediately commits both sides. The GM sees both results. Each team sees its own report under **Activity**. Casualties and destroyed tanks leave inventory. Combat does not capture hexes or force retreats. Check supply forecasts again before advancing.
4. **Reinforce** in a formation row lets the GM schedule, replace or cancel one delivery per formation. Enter the arrival stage and any combination of personnel, vehicles or supplies. On stage advance, movement and supply use resolve first, then due deliveries reach their recipients. These deliveries cannot cover earlier shortages. Inventory overflow blocks the whole advance. Deleting the recipient deletes its pending delivery.

### How a battle resolves

- Ammo demand is one kg per 100 personnel rounded up plus one kg per ready tank. Both sides spend available unreserved ammo up to demand. The supply plan reserves its ammo for separate expenditure.
- Base power is personnel plus 40 per ready tank. Multiply by the morale factor (0.5 + morale / 200), ammunition factor (0.35 + 0.65 × fraction supplied), and weather or cover factor. Defenders gain 30% on ridges, 15% in dunes and 10% at oases.
- Each side independently rolls a d6. Multiply power by 0.8 + 0.06 × roll and round to two decimals. The higher score wins. The opponent's share of the combined score scales losses of 15% of personnel and 20% of ready tanks, rounded to whole counts with at least one personnel casualty.
- A win grants 4 morale, a draw costs 5 and a defeat costs 15. A stage without combat restores 5. Morale stays between 0 and 100.

## Version 0.3 · Coastal sector

This original 24 × 10 schematic is a shared planning map. Each side sees its own formations and orders. The GM sees both sides. Changes sync on the existing three-second refresh. The map has no published game artwork, historical geography, combat, detection or enemy blocking rules.

1. Add formations in the ledger. In **Formation** select a unit, click a land hex, then **Place unit**. Initial placement is immediate. Only the GM can correct a placed position. Multiple units may share a hex. Select the hex to see all their names.
2. Click another land hex to preview the route. **Save move** replaces that formation’s distance order and locks it in **Supply plan**. **Cancel move** clears the destination and resets the distance to zero. Choose a new destination to replace an order.
3. Each step is 10 km. The route minimizes the terrain points for hexes entered, excluding the starting hex. Road costs 1, desert and oasis 2, dunes 3 and ridge 5. Sea blocks travel. Terrain affects path choice. Fuel uses actual route distance and the configured consumption rates. The scenario sets the movement limit.
4. Select a recipient and choose a friendly **Supply source**. This saves a blue route from the source to the current position. **Send from source** opens the stock transfer with both endpoints selected. Links follow formations and disappear when their source is deleted. Transfers remain immediate and manual, without automatic freight costs.
5. Check **Show all routes** to compare visible orders. White shows a preview, dashed red shows an order and dotted blue shows a supply link. Zoom with + and − and scroll the map to pan.
6. The GM uses **Review stage**. Positions update together with inventory and repairs. A failed stage leaves all orders and positions intact. **Activity** includes map commands and resolved movements.

## Upgrade from 0.1 or 0.2

Stop the old host, back up campaign.sqlite and copy it beside start.mjs in the new folder before launch. Existing formations start off map. Existing plans, stocks, stages and memberships are preserved. Earlier 0.1 saves also gain zero default rates and empty workshops. Keep the original backup for downgrades.

## Run a supply stage

1. **Edit** the formation's opening inventory. Trucks and tanks count ready vehicles. Enter vehicles already awaiting repair separately. For a depot, use a formation with zero personnel and vehicles.
2. Choose **Plan**. Set distance and ammo for this stage. Set recurring rates for rations, cooking water, movement fuel, evaporation, breakdowns and repairs. Watch the preview as you type. New manual formations start at zero rates. Saving a plan leaves stock unchanged.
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

On macOS, optionally run `chmod +x Start.command` to enable double-click launch. Select a mode in the panel and press **Start server**.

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

- GM sees both sides and can delete formations. Players can see their side and issue orders according to role. Each account can have one side per campaign.
- Accounts and campaigns persist in campaign.sqlite beside start.mjs by default. Stop with Ctrl+C before copying that file for backup. Restore by putting it beside start.mjs by default with the server stopped. Keep backups private and preserve the database when upgrading.
- Sessions expire after 24 hours or on server restart. No password recovery, invitation rotation or player removal yet.
- Local/LAN modes are for trusted networks only. LAN mode listens on all IPv4 interfaces. HTTP is unencrypted, registration is open and codes are reusable. Use unique passwords. Do not forward the port to the internet.

## Development checks

Run `node test.mjs` with port 8787 free. It uses a temporary database, starts and restarts the server, checks client syntax and exercises the multiplayer API.

Optional browser test requires Python, Playwright and its Chromium installation. Start a separate disposable server with CAMPAIGN_DB set to :memory: and run `python smoke.py` in another terminal. This creates three accounts and tests concurrent editing, supply plans, shortages, transfers, history and GM stage resolution.

On all three platforms run `node test.mjs --lan` to test LAN mode and `node test.mjs --mock-online` to repeat the API suite with a simulated tunnel, check origin and access key enforcement, and verify secure cookies. This does not contact Cloudflare.
