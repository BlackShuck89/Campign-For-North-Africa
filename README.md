# North Africa • Campaign Desk 0.1

Self-hosted multiplayer record keeper for tabletop campaigns. Enter your own formations and stock counts. No game materials or automatic rules adjudication are included.

## Start on Windows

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
- Trusted networks only. LAN mode listens on all IPv4 interfaces. HTTP is unencrypted, registration is open and codes are reusable. Use unique passwords. Do not forward the port to the internet.

## Development checks

Run `node test.mjs` with port 8787 free. It uses a temporary database, starts and restarts the server, checks client syntax and exercises the multiplayer API.

Optional browser test requires Python, Playwright and its Chromium installation. Start a separate disposable server with CAMPAIGN_DB set to :memory: and run `python smoke.py` in another terminal. This creates three accounts and tests concurrent editing.
