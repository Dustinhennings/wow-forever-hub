# WoW: Forever Companion Hub — Project Context (v1.27.1)

Keep this file in the root of `WoWForeverHub/` (and mirrored to `My Drive/WowHub/WoWForeverHub`) so any fresh AI coding session has accurate architecture, module boundaries, and guardrails with zero drift.

## Project Summary

A local Windows **Electron (`^45.0.0`)** desktop companion browser and character toolkit for **World of Warcraft: Forever (Classic Plus, Patch 1.60.1)**. Built with a zero-build-step vanilla HTML/CSS/JS renderer, modular CommonJS main-process services under `main/`, local JSON persistence (`save.json`), an in-memory `item-cache.json` singleton, and a bundled WoW addon (`WoWForeverHubSync`).

* **Current App Version:** `v1.27.1` (`APP_VERSION` in `main.js` = `1.27.0`, `HUB_MODULE_VERSION` in `renderer/addon-hub.js` = `1.27.1`)
* **Bundled Sync Addon:** `WoWForeverHubSync v2.5.1` (`Interface: 16001`)
* **Engine:** Electron `^45.0.0` (Node.js LTS, vanilla JS/CSS — no bundler required)
* **Primary Character:** Alliance Gnome Priest (Lv 60 `Stunna` / `Stunna Shadez`, Holy Main Spec / Shadow Off-Spec, 300 Alchemy / 300 Herbalism) plus leveling alts (`Stunnas` Warrior, `High Fee` Rogue, bank alts) — also shared on GitHub, so views remain class-aware and fork-friendly.

---

## Architecture & Folder Structure

### Root & Main Process (`main.js` + `main/`)
* `Launch WoW Hub.bat` — Checks `node_modules\electron\dist\electron.exe`, runs `npm install` + `npx install-electron` if missing, and launches `electron.exe .` directly.
* `package.json` — Electron `^45.0.0` dependency. Intentionally skipped by the in-app Patch ZIP updater.
* `preload.js` — `contextBridge` exposing the 64 `window.wowHub` IPC methods & event listeners.
* `wcl-api.js` — Warcraft Logs Forever v2 OAuth + GraphQL client.
* `main.js` (~53 KB) — Slim orchestrator owning `BrowserWindow`, persistent multi-tab `WebContentsView` pool (`persist:wowhub`), network + CSS adblocker, clean unintercepted Gemini drawer (`persist:gemini-native`), Gemini prompt injector/response capture, and all 64 `ipcMain` bindings. Flushes cache and stops watchers cleanly on `before-quit` and `app:relaunch`.
* `main/cache.js` — Atomic `save.json` I/O, **in-memory `item-cache.json` singleton** with 650ms debounced disk writes (`flushItemCacheNow()` on exit), Wowhead Forever tooltip API (`dataEnv=16&locale=0`), Chromium/offscreen fetch helpers, and Forever item ID enrichers.
* `main/hotfix-engine.js` — Patchless delta raid guide engine (`raid-guides-custom.json` + `.bak` Undo), multi-source hotfix digest scraper (ForeverChanges + Blizzard `#24315281`), and main-process orphan dev-note noise filter.
* `main/bis-scraper.js` — Universal multi-source BiS scraper (Wowhead, Icy Veins, wowtbc.gg, wowforeverbislist, classicwowforever, MythicSim, Zockify, SixtySim, Mobalytics, Google Sheets) + Wowhead DOM inspector.
* `main/sim-runner.js` — Offscreen automated MythicSim runner (`Quick Sim`, `Best Gear`, `Droptimizer`) with live `sim:progress` events and cancel support.
* `main/wow-sync.js` — `WoWForeverHubSync` addon installer, 4-second SavedVariables watcher (`WoWForeverHubSyncDB` + `WoWForeverHubSyncExtDB`), and full `BagBrother.lua` Lua table parser reading directly from the in-memory item cache.
* `main/patcher.js` — Safe flat-root Patch ZIP updater (`Expand-Archive` via PowerShell, `.backups/` snapshots, strict `PROTECTED_NAMES` guard; recognizes `main/`, `renderer/`, `addon/`, `README.md`, and `project_context.md`).

### Renderer (`renderer/`)
* `index.html`, `styles.css`, `app.js` — Base shell, modals, tab bar, paperdoll, roster, upgrade route, raid prep, professions, watchlist, and macros core.
* `addon-hub.js` — Dynamic modular asset loader, single source of truth for `#appVersionBadge`, **centralized `window.HubRouter`** (replaces stacked `switchMode` monkey-patches), zero-clone `updateAccountCooldownChip()`, `wowhub:mode-changed` & `wowhub:character-changed` event emitters, BagBrother Roster gold/name reconciliation, Lv 60 prep auto-collapse, and `save.json` hygiene pass.
* `bags-hub.js` / `bags-hub.css` — Live `BagBrother.lua` Inventory, Keyring, Bank & Mail viewer with instant in-place DOM search/filter toggling and persisted `Link Char` auto-follow.
* `gear-planner.js` / `gear-planner.css` — Unified 4-subtab Gear Planner shell (`Endgame BiS | Pre-BiS & Route | Leveling | Auto-Sim`).
* `gear-lists.js` / `gear-lists.css` — Multi-source BiS engine, ranked candidate ladders, By Boss matrix, Consensus Diff, Pre-Raid Anti-Downgrade check, and ForeverChanges `Δ FC` links.
* `route-hub.js` / `route-hub.css` — Alt Leveling Companion (Lv 1–54) + endgame Upgrade Route helpers.
* `sim-hub.js` / `sim-hub.css` — Offscreen Auto-Sim UI + local EP scorer (handles WoW: Forever split `+Healing / +Damage` tooltips and live enchant shorthands) + unified MythicSim export JSON with bag & bank swaps.
* `raid-hub.js` / `raid-guides.json` — Patchless delta raid guide UI, Live Hotfix Digest with 1-click `Stamp Current`, Watchers rep progress bar, and US Tuesday 7:00 AM PST automatic weekly reset.
* `wcl-analyzer.js` / `wcl-analyzer.css` — Warcraft Logs Forever v2 raid-night & single-pull analyzer with deduplicated report chips, grouped Inner Focus pairings, and class-gated Holy Priest diagnostics.
* `updates-hub.js` / `updates-hub.css` — Launch Update Center (actionable unapplied raid-match detection only), Startup Popup, cache refresh/prune protecting live BiS source snapshots, and dark-theme fallback hover tooltips.
* `pass1-fixes.css` — Paperdoll `minmax(0, 1fr)` grid fix, Herb Calc wrapping, tabular numerals, and WCL/Roster helper styles.
* `theme-v2.css` & `ui-polish.js` — 3-tier obsidian design system, 15px inline SVG chrome icons, context-aware omnibar, 34×34 hoverable Paperdoll WoW item icons + Avg iLvl/Enchant summary strip, 2-tier compressed Gear Planner header, collapsible WCL API Settings, 1-line Watchlist quick-add bar, and Raid Prep `Full | Compact` toggle.
* `pass3-hygiene.js` / `pass3-hygiene.css` — Inline Macro & `/way` editors with live `X/255` counters & spec filters, class-aware Professions & Raid boss labels, and top-bar Theme Preset switcher (**Obsidian**, **Carbon HC**, **Azeroth Gold**).

### Bundled WoW Addon (`addon/WoWForeverHubSync/`)
* `WoWForeverHubSync.toc`, `WoWForeverHubSync.lua`, `WoWForeverHubSync_Ext.lua` (`v2.5.1`, `Interface: 16001`) — Syncs Equipment Manager sets, live tooltip enchant names, dual-spec talent trees, profession skill ranks, persistent bank gear snapshots, Alchemy recipes, Watchers rep & shards, raid lockouts + `ENCOUNTER_END` kills, transmute/Salt/Mooncloth cooldowns, Gold, and Undermine Reals.

### Local-Only (Git-Ignored & Patch-Protected)
* `save.json`, `save.bak.json`, `item-cache.json`, `raid-guides-custom.json`, `raid-guides-custom.bak.json`, `.backups/`, `node_modules/`, `Sync to Drive.bat`.

---

## Non-Negotiable Technical Guardrails

1. **Electron 45+ Launch:** Always run `npm install` + `npx install-electron` and launch `electron.exe .` directly; never rely on Electron `postinstall` or pipe through `npx electron .`.
2. **Google Sign-In / Gemini Drawer:** Never alter or launder the User-Agent string, and keep `geminiView` on `persist:gemini-native` with zero `webRequest` interception.
3. **WebContentsView Modal Layering:** Always suspend native views via `window.wowHub.setViewsSuspended(true)` when opening modals/dialogs, and restore with `false` + `pushLayoutBounds()` on close.
4. **No Native `window.prompt()`:** Use HTML modals inside `renderer/index.html` (or dynamically mounted modal backdrops) for all user input.
5. **Centralized Navigation (`HubRouter`):** Register any new local panel with `window.HubRouter.register(mode, { navId, panelId, onEnter })` instead of wrapping `window.switchMode`.
6. **Incremental Patch ZIPs & Sync Loop:** Deliver updates as flat-root ZIPs containing ONLY modified files (never user data, dotfiles, `node_modules/`, or `package.json`). After applying via **Apply Patch ZIP**, run `Sync to Drive.bat` (mirroring `main/`, `renderer/`, `addon/`, and root files to `My Drive/WowHub/WoWForeverHub`) and commit/push via `cmd`.
7. **WoW: Forever Addon Safety (`16001`):** Guard combat/inventory/cooldown queries with `InCombatLockdown()` and `pcall()`; wrap `RegisterEvent` in `pcall()`; handle 32-bit unsigned millisecond `startTime` wraparound; respect Forever cooldowns (Greater Transmute 47h, Undeath→Water 23h, Lesser Transmute 1h).
8. **WoW: Forever Gameplay Ground Truth:** Keep all gearing, enchant, Pix Xizzix (Booty Bay, 250 Real cap), and Phase 1 raid data (Barrow Deeps, Hyjal Summit, Onyxia's Lair) strictly aligned to live WoW: Forever rather than Classic Era or SoD.
