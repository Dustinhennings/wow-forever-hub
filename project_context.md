# WoW: Forever Companion Hub — Project Context (v1.2.3)

Drop this file into your `WoWForeverHub/` folder (and optionally upload it to a Gemini Gem or attach it when starting a fresh AI coding chat).

## Project Summary

A local Electron desktop companion browser and character toolkit for **World of Warcraft: Forever (Classic Plus, Patch 1.60.1)** built for Windows. Designed to replace browser tab clutter with one persistent window backed by `save.json` and a bundled in-game sync addon (`WoWForeverHubSync`).

* **Current Version:** `v1.2.3` (Sync Addon `v1.0.2`)

* **Engine:** Electron `^45.0.0` (Node.js LTS, vanilla HTML/CSS/JS renderer — zero build step)

* **Primary Character:** Alliance Gnome Priest (Level 60, Holy Main Spec / Shadow Off-Spec, 300 Herbalism / ~300 Alchemy) — also forked/shared on GitHub so defaults should stay cleanly organized for other classes.

## Folder Structure

* `Launch WoW Hub.bat` — Checks `node_modules\electron\dist\electron.exe`, runs `npm install` + `npx install-electron` if missing, launches `electron.exe .` directly.

* `package.json` — Electron `^45.0.0` dependency (`npm start`). Excluded from in-app Patch ZIPs.

* `main.js` — Main process: `BrowserWindow`, two `WebContentsView` children (`webView` + `geminiView`), network ad/video blocker, Wowhead Forever tooltip resolver (`dataEnv=16` -> `item-cache.json`), WoW SavedVariables watcher + addon installer, and safe `Apply Patch ZIP` updater.

* `preload.js` — `contextBridge` exposing `window.wowHub`.

* `renderer/index.html`, `renderer/styles.css`, `renderer/app.js` — Top status strip (Daily/Weekly resets, DMF, Transmute CD, Patch button), omnibar, pinned sites sidebar, 4 local panels (`My Character`, `Raid Prep Hub`, `Watchlist & To-Do`, `Macros & /way`), and slide-out Gemini AI drawer (`Ctrl+G`).

* `addon/WoWForeverHubSync/` — Bundled WoW: Forever addon (`v1.0.2`, `Interface: 16001`) syncing Greater/Lesser Alchemy transmute cooldowns (Legionite `1317279` [47h], Arcanite [47h], Undeath→Water [23h], Lesser [1h]), Gold, and Undermine Reals (Currency ID `3469` / Item ID `226404`) via SavedVariables (`/reload`) or `/hub`.

* **Local-only (git-ignored & patch-protected):** `save.json`, `save.bak.json`, `item-cache.json`, `.backups/`, `node_modules/`.

## Non-Negotiable Technical Rules

1. **Electron 45+ Launch:** Never revert to `npx electron .` inside `.bat` or rely on Electron `postinstall`; always use `npx install-electron` and launch `electron.exe` directly.

2. **Google Sign-In:** Never launder/modify the User-Agent string; keep `geminiView` on `persist:gemini-native` with zero `webRequest` interception.

3. **WebContentsView Layering:** Always call `window.wowHub.setViewsSuspended(true)` when opening modals/dialogs and restore with `false` + `pushLayoutBounds()` on close.

4. **No `window.prompt()`:** Always use native HTML modals in `renderer/index.html`.

5. **Patch ZIP Updates:** Deliver future updates as flat-root ZIPs (`WoW-Forever-Hub-Patch-vX.Y.zip`) containing ONLY modified code files (never `save.json`, `item-cache.json`, `node_modules/`, or `package.json`).

6. **WoW: Forever Addon Quirks (`16001`):**
   * Runs on Mainline's UI engine—never register legacy Classic events like `TRADE_SKILL_UPDATE` unguarded; always wrap `RegisterEvent` in `pcall()` and use `TRADE_SKILL_LIST_UPDATE` / `TRADE_SKILL_DATA_SOURCE_CHANGED`.
   * Guard against WoW's 32-bit unsigned millisecond `startTime` wraparound ($2^{32}\text{ ms} \approx 49\text{d } 17\text{h } 2\text{m } 47\text{s}$) when computing remaining cooldowns after a PC reboot.
   * Forever profession cooldowns are trimmed by 1 hour: Greater Transmutes (Legionite / Arcanite) are **47h**, Elemental Transmutes (Undeath→Water) are **23h**, and Lesser Transmutes are **1h**.

## Planned / Potential Next Features (Backlog Ideas)

* [ ] **Class / Spec Selector (Multi-Class Support):** Make default Pawn strings, macros, pinned class guides, and Raid Prep tips selectable by class/spec so GitHub forkers can switch off Priest in one click.

* [ ] **Boss Loot Wishlist:** Tag specific drops from Barrow Deeps, Hyjal Summit, and Onyxia inside the Raid Prep Hub.

* [ ] **Multi-Character Profiles:** Switch between main and alts (each with their own `/msim` loadouts and Alchemy/Tailoring cooldowns).

* [ ] **Direct Addon Gear Export (Optional):** Expand `WoWForeverHubSync` to also read equipped gear or weekly quest completion automatically on `/reload`.