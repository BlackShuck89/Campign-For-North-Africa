# North Africa • Campaign Desk 0.1.1

Self-hosted multiplayer record keeper for tabletop campaigns. Enter your own formations and stock counts. No game materials or automatic rules adjudication are included.

## Online play on Windows

1. Host installs [Node.js 24 LTS](https://nodejs.org/) and [cloudflared for Windows](https://developers.cloudflare.com/tunnel/downloads/). Make sure `cloudflared --version` works in a new terminal. Players only need browsers.
2. Extract the ZIP. Run **Start.cmd** and press **O** (or run `node server.mjs --online`). No port forwarding is needed.
3. Copy the entire HTTPS link from the console including the # and everything after it. Open it yourself and share privately with the group. The browser hides the key after opening, so copy from the console, not the address bar. The bare URL cannot sign in.
4. Create an account and campaign or sign in to an existing account. Privately send each new player the appropriate team code under **Team invitation codes**. Players open the link, register or sign in, then join using the code. Existing members simply reopen the campaign.
5. Leave the host awake and the console running. Ctrl+C ends the session. Restarting creates a new link but preserves accounts, memberships and saves in the same folder.

Cloudflare Quick Tunnels provide temporary public endpoints for testing with no uptime guarantee. Cloudflare terminates HTTPS and forwards traffic to the local app. Anyone with the complete link can register accounts. Share only with trusted players and use unique passwords. Stop the host if the link leaks. Team codes persist across restarts. This build has no membership removal. For troubleshooting see [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), including limitations with existing cloudflared configuration files.

## Local and LAN play on Windows

1. Install [Node.js 24 LTS](https://nodejs.org/) on the host. No npm install is needed.
2. Extract the repository ZIP to a writable folder. Double-click **Start.cmd** and choose L for local testing or T for trusted LAN play.
3. Keep the console open and visit http://127.0.0.1:8787 on the host. Create an account and a campaign. The creator is the GM.
4. Expand **Team invitation codes**. Give each player the code for their own side privately. On LAN players open the host's private IPv4 address on port 8787 (for example http://192.168.1.20:8787), create accounts and join with their code. Allow the host through the firewall only on your private network.
5. Add formations, enter whole quantities and save. Edits appear on other active campaign screens within about three seconds. If an edit conflicts, copy your proposed values before closing and reopening the record.

From a terminal in this folder run `node server.mjs` or `node server.mjs --lan`. For solo testing use different browser profiles for GM and players.

## Access and storage

- GM sees both sides and can delete formations. Players can view and edit all formations on their own side. Each account can have one side per campaign.
- Accounts and campaigns persist in campaign.sqlite in the launch directory. Stop with Ctrl+C before copying that file for backup. Restore by putting it in the launch directory with the server stopped. Keep backups private and preserve the database when upgrading.
- Sessions expire after 24 hours or on server restart. No password recovery, invitation rotation or player removal yet.
- Local/LAN modes are for trusted networks only. LAN mode listens on all IPv4 interfaces. HTTP is unencrypted, registration is open and codes are reusable. Use unique passwords. Do not forward the port to the internet.

## Development checks

Run `node test.mjs` with port 8787 free. It uses a temporary database, starts and restarts the server, checks client syntax and exercises the multiplayer API.

Optional browser test requires Python, Playwright and its Chromium installation. Start a separate disposable server with CAMPAIGN_DB set to :memory: and run `python smoke.py` in another terminal. This creates three accounts and tests concurrent editing.

On POSIX systems, run `node test.mjs --mock-online` to repeat the API suite with a simulated tunnel, check origin and access key enforcement, and verify secure cookies. This does not contact Cloudflare.
