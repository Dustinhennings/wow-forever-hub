# WoW: Forever Companion Hub

A lightweight **Electron desktop companion browser and character toolkit** for **World of Warcraft: Forever (Classic Plus, Patch 1.60.1)**—built for Windows so live guides, gear planners, sim runners, bags & bank, raid prep, Warcraft Logs analysis, transmute timers, and a Gemini AI drawer live in one dedicated window with zero browser tab clutter.

**Current App Version:** `v1.27.1` · **Bundled Sync Addon:** `WoWForeverHubSync v2.5.1` (`Interface: 16001`)

---

## Features

* **Persistent Multi-Tab Guides Browser + Ad Blocker:** Uses Electron `WebContentsView` with persistent logins, sub-tabs (`Ctrl+T` / `Ctrl+W`), a context-aware omnibar (`Ctrl+L`), and a network + CSS **ad & video-ad blocker** for Wowhead Forever, ForeverChanges, Method, Zockify, MythicSim, Timesaver.gg, Blizzard Armory, Forever Armoury, YouTube, and Reddit—plus 1-click **Pin Any Site**.
* **My Character Paperdoll & Auto-Sync:**
  * Syncs **Equipment Manager loadouts**, dual-spec talent trees, enchants, professions, gold, Tarnished Undermine Reals (250 cap), bags, and banked equippable gear automatically on logout or `/reload` via `WoWForeverHubSync`—or paste `/msim` / `/hub` exports anytime.
  * Displays **34×34 WoW item icons**, quality borders, live **WoW: Forever (`dataEnv=16`)** tooltips, an **Avg iLvl / Enchants / Slots** summary bar, and **1-click Launch MythicSim (Auto-Copy)**.
  * Tracks **Alchemy Transmute Cooldowns** (47h Greater shared cooldown for Legionite/Arcanite, 23h Undeath→Water, and separate 1h Lesser Transmute timer).
* **Live Bags & Bank (`BagBrother.lua` / Bagnon):**
  * Reads `BagBrother.lua` automatically every 4 seconds across all realms and characters—rendering authentic Bagnon grids for **Inventory**, **Keyring**, **Bank Tabs**, and **Mail** with quality borders, stack counts, enchant/BiS pips, and exact account gold.
  * Instant in-place cross-character search & filter pills (`All | Gear | BiS / Alts | Consumes & Mats | Keys`), Combined/Split Bag layouts, and a **Link Char** toggle that follows your sidebar character switcher.
* **Roster & Alts:** Account-wide overview of gold (exact copper totals reconciled with BagBrother), Undermine Reals, profession cooldowns (Transmutes, Salt Shaker, Mooncloth), offline **Rested XP** projections (with 0/5–5/5 Well Rested Legacy support), and a per-alt **Leveling Prep Checklist** (auto-collapsed on Lv 60 mains).
* **Unified Gear Planner (4 Sub-Tabs):**
  * **Endgame BiS:** Multi-source live BiS fetcher (Wowhead Forever, Icy Veins, wowtbc.gg, MythicSim, Zockify, SixtySim, Mobalytics, Google Sheets) with a compact 2-tier header, ranked ladders (`#1 BiS` + collapsible alts), **By Boss** matrix, **Consensus Diff**, **Pre-Raid Anti-Downgrade** protection, ForeverChanges (`Δ FC`) diff buttons, and target enchant checks.
  * **Pre-BiS & Route:** Direct 1-click pulls from an open MythicSim Droptimizer / Best Enchants tab or Gemini drawer, ranked/by-slot/by-source views, and automatic owned-gear checkoffs.
  * **Leveling (Lv 1–54):** Weak/empty slot radar, class AH suffix cheat sheet, Auctionator search helper, and in-range dungeon targets.
  * **Auto-Sim & Local Stat-Weight Scorer:** Offscreen MythicSim runner (`Quick Sim`, `Best Gear`, `Droptimizer`) plus an instant local EP scorer with editable WoW: Forever 1.60.1 weight profiles, Pawn import/export, cap-aware Hit/Expertise meters, and a Bag & Bank upgrade scanner.
* **Phase 1 Raid Prep Hub + Patchless Delta Guide Engine:**
  * Boss quick-cards, **Full / Compact** density toggle, weekly kill tracking (auto-resets US Tuesdays 7:00 AM PST), Watchers reputation & Vord'anaar Prison shard tracker, personal guild notes, and **Discord / WoW `/raid` / TL;DR** strat exporters for **Barrow Deeps (10p)**, **Hyjal Summit (20p)**, and **Onyxia's Lair (40p)**.
  * Pulls live hotfixes from ForeverChanges & Blizzard News into a **Live Hotfix Digest** with 1-click boss-ID delta merges (`raid-guides-custom.json`) and 1-click Undo—no Patch ZIP required for raid tuning updates.
* **Warcraft Logs Forever Analyzer (`WCL v2 API`):** Full raid-night and single-pull analysis (kills + wipes) with HPS, overheal, healer rank, spell breakdown, class-gated Holy Priest diagnostics (Prayer of Mending CPM, Litany of Light alternation, Flash Heal/Holy Binding vs. penalized Heal, grouped Inner Focus pairings), collapsible API settings, and 1-click Gemini coaching export.
* **Professions Hub:** Class-aware view showing synced primary/secondary professions on non-Alchemist alts (with 1-click reference toggle), plus a full **WoW: Forever Alchemy Recipe Tracker** (including Nina Surefire Merchant's Favor unlocks) and a **Raid Night Herb & Craft Calculator**.
* **Watchlist & To-Do + Page Clipper (`Ctrl+Shift+S`):** Compact 1-line quick-add bar with expandable URL, `/way`, and notes drawer, plus 1-click webpage and YouTube timestamp clipping.
* **Macros & `/way` Bookmarks:** Class-aware Macro Library with spec filter pills, inline **Edit** modals, live **`X / 255`** WoW character counters, editable TomTom `/way` bookmarks, and a persistent raid scratchpad.
* **Update Center, Theme Switcher & Gemini AI Drawer (`Ctrl+G`):**
  * Launch update watcher tracking actionable raid hotfixes, BiS source stamps, companion addon version, and 48h TTL item-cache health (backed by an in-memory `item-cache.json` singleton).
  * 3 built-in visual themes in the top status strip (**Obsidian**, **Carbon HC**, and **Azeroth Gold**).
  * Slide-out Gemini AI drawer on a clean unintercepted session (`persist:gemini-native`) with 1-click **AI Gear Review**, **Ask Page**, **Boss Tech**, **Pin Thread**, and **Capture Route/Delta**.

---

## Quick Start (Windows)

### Prerequisites
* **Node.js LTS** (`winget install OpenJS.NodeJS.LTS` or [nodejs.org](https://nodejs.org/))

### Option 1: One-Click Launcher
1. Clone or download this repository to a **local PC folder** (do not run directly out of Google Drive or OneDrive).
2. Double-click **`Launch WoW Hub.bat`**.
   * First launch automatically runs `npm install` and `npx install-electron`, then launches `node_modules\electron\dist\electron.exe .` directly.
   * All personal data saves locally to `save.json` (git-ignored and protected during patches).

### Option 2: Command Line (`cmd`)
```cmd
git clone https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
cd <YOUR-REPO>
npm install
npx install-electron
npm start
```

---

## In-Game Addons for Live Sync

1. **Bundled Companion Addon (`WoWForeverHubSync v2.5.1`):** Click **`Addon`** in the top status strip → **`Set WoW Folder`** (select `World of Warcraft\_forever_`) → **`Install Sync Addon`** → restart WoW or run `/reload`. Automatically syncs equipped gear, Equipment Manager sets, live tooltip enchant names, dual-spec talents, profession skill ranks, bank gear snapshots, Alchemy recipes, Watchers rep, raid lockouts, transmute/Salt/Mooncloth cooldowns, Gold, and Undermine Reals on logout or `/reload` (or mid-session via `/hub` and `/hubext`).
2. **Bagnon / BagBrother (Optional — powers Bags & Bank):** If Bagnon/BagBrother is installed, the Hub automatically reads `WTF\Account\<ACCOUNT>\SavedVariables\BagBrother.lua` every 4 seconds.
3. **MythicSim Exporter (Optional):** Install [MythicSim - Forever Sim Exporter](https://www.curseforge.com/wow/addons/mythicsim-forever-sim-exporter) if you want manual `/msim` overrides.

---

## Updating via Patch ZIP

Click **`Apply Patch ZIP`** in the top bar and select a downloaded flat-root patch archive (`WoW-Forever-Hub-Patch-vX.Y.Z.zip`). The updater automatically backs up replaced files to `.backups/` and strictly preserves `save.json`, `save.bak.json`, `item-cache.json`, `raid-guides-custom.json`, `package.json`, and `node_modules/`.

---

## Hotkeys

* `Ctrl + G` — Toggle Gemini AI side drawer
* `Ctrl + L` — Focus omnibar / quick-search
* `Ctrl + Shift + S` — Clip current webpage (with YouTube timestamp) to Watchlist
* `Ctrl + T` — Open a new browser sub-tab
* `Ctrl + W` — Close active browser sub-tab
* `Esc` — Close open modal

---

## License

MIT — see `LICENSE` for details.
