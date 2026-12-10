# WoW: Forever Companion Hub

A lightweight **Electron desktop companion browser & toolkit** for **World of Warcraft: Forever (Classic Plus)**—built so you can keep live guides, gear planners, sim tools, raid prep, transmute timers, and an AI assistant in one dedicated window with zero Chrome profile clutter.

## Features

* **Live Guides & Sites Browser (Zero Iframe Blocks):** Uses Electron `WebContentsView` with persistent logins and a built-in network **ad & video-ad blocker** (`🛡️`) for Wowhead Forever, ForeverChanges, Method, Zockify, MythicSim, Timesaver.gg, Blizzard Armory, YouTube, and Reddit—plus 1-click **Pin Any Site** (`⭐`).
* **My Character + Live `/msim` Auto-Import:**
  * Separate **Main Spec**, **Off-Spec**, and **Fire Resistance** paperdoll loadouts.
  * Paste a JSON export from **MythicSim - Forever Sim Exporter** (`/msim` in-game) to populate all 17 slots, enchants, professions, and bag items.
  * Automatically resolves live **WoW: Forever (`dataEnv=16`)** item names, item levels, stat lines, and enchant names via Wowhead's tooltip API and caches them locally in `item-cache.json`.
  * 1-click **Launch MythicSim (Auto-Copy)** button for fast Droptimizer / Best Gear simming.
* **Bundled In-Game Sync Addon (`addon/WoWForeverHubSync/`):**
  * Syncs **Alchemy Transmute Cooldowns** (Legionite Bar 48h, Arcanite Bar 48h, Undeath → Water 23h, and separate 1h Lesser Transmutes), **Gold**, and **Tarnished Undermine Reals** straight from WoW SavedVariables on `/reload` or logout—or instantly mid-session via `/hub`.
* **Phase 1 Raid Prep Hub:** Boss quick-cards, weekly kill tracking, editable guild/personal notes, and live guide/YouTube POV links for **Barrow Deeps (10p)**, **Hyjal Summit (20p)**, and **Onyxia's Lair (40p)**, plus an **Onyxia Fire Resistance Calculator** and **Consumable Stacking Cheat Sheet**.
* **Reset Bar & Darkmoon Faire Tracker:** Live countdowns for US **Daily Real Reset**, **Weekly Raid Reset** (with Pix Xizzix *In Demand* rotation & *Field of Honor* checklists), **Darkmoon Faire** location/countdown, and **Alchemy Transmute** status.
* **Slide-Out Gemini AI Drawer (`Ctrl+G`) + Context Bridge:** Uses your existing Gemini web session with 1-click **AI Gear Review** (includes resolved item stats + WoW: Forever Phase 1 rules), **Ask About Current Page**, **Boss Tech Lookup**, and **Pin Thread**.
* **Watchlist & To-Do + Page Clipper (`Ctrl+Shift+S`):** Clip any webpage or YouTube video (automatically captures the current YouTube timestamp!) straight to your local `save.json`.

---

## Quick Start (Windows)

### Prerequisites
* **Node.js LTS** (`winget install OpenJS.NodeJS.LTS` or [nodejs.org](https://nodejs.org/))

### Option 1: One-Click Launcher
1. Clone or download this repo to a local folder.
2. Double-click **`Launch WoW Hub.bat`**.
   * First launch installs Electron (`npm install` + `npx install-electron`) automatically and opens the app.
   * All personal data saves locally to `save.json` (git-ignored).

### Option 2: Command Line
```bash
git clone https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
cd <YOUR-REPO>
npm install
npx install-electron
npm start
```

---

## Optional: In-Game Addons for Live Sync

1. **Gear & Talents:** Install [MythicSim - Forever Sim Exporter](https://www.curseforge.com/wow/addons/mythicsim-forever-sim-exporter) from CurseForge → type `/msim` in-game → copy → click **📥 Paste /msim or /hub** in the **My Character** tab.
2. **Transmute CDs, Gold & Reals:** In **My Character**, click **📁 Set WoW Folder** (select `World of Warcraft\_forever_`) → click **🧩 Install Sync Addon** → restart WoW once. Open Alchemy once and type `/reload` (auto-syncs automatically) or `/hub` to copy/paste mid-session.

---

## Forking & Customizing for Another Class

Most defaults are currently tuned for an **Alliance Priest (Holy / Shadow)**, and everything is cleanly localized in `renderer/app.js` if you want to fork it for another class:
* **`PAWN_STRINGS`:** Swap in your class's WoW: Forever Pawn stat weights.
* **`DEFAULT_SITES`:** Update the default Zockify / guide URLs for your class & spec.
* **`DEFAULT_MACROS`:** Replace with your class's raid macros.
* **`RAIDS`:** Edit boss card tips for Tank / Melee / Ranged DPS perspectives.

---

## Hotkeys
* `Ctrl + G` — Toggle Gemini AI side drawer
* `Ctrl + L` — Focus address / quick-search bar
* `Ctrl + Shift + S` — Clip current page or YouTube timestamp to Watchlist

## License
MIT
