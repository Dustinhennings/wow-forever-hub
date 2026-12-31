// ==============================================================================
// main/patcher.js — Safe Flat-Root Patch ZIP Updater (v1.27.1)
// ==============================================================================
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { dialog } = require("electron");

// Files strictly protected during in-app patching
const PROTECTED_NAMES = new Set([
  "save.json",
  "save.bak.json",
  "save.json.tmp",
  "item-cache.json",
  "item-cache.json.tmp",
  "raid-guides-custom.json",
  "raid-guides-custom.json.tmp",
  "raid-guides-custom.bak.json",
  "raid-guides-custom.bak.json.tmp",
  "node_modules",
  "package-lock.json",
  ".backups"
]);

function createPatcher({ APP_DIR, getMainWindow, setViewsSuspended }) {

function expandZipWindows(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    const safeZip = zipPath.replace(/'/g, "''");
    const safeDest = destDir.replace(/'/g, "''");
    const cmd = `Expand-Archive -LiteralPath '${safeZip}' -DestinationPath '${safeDest}' -Force`;
    execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", cmd], { timeout: 30000 }, (err, _stdout, stderr) => {
      if (err) reject(new Error(stderr || err.message));
      else resolve();
    });
  });
}

function findPatchRoot(dir) {
  const hasAppFile = (d) =>
    fs.existsSync(path.join(d, "main.js")) ||
    fs.existsSync(path.join(d, "README.md")) ||
    fs.existsSync(path.join(d, "project_context.md")) ||
    fs.existsSync(path.join(d, "preload.js")) ||
    fs.existsSync(path.join(d, "wcl-api.js")) ||
    fs.existsSync(path.join(d, "renderer", "index.html")) ||
    fs.existsSync(path.join(d, "renderer", "app.js")) ||
    fs.existsSync(path.join(d, "renderer", "styles.css")) ||
    fs.existsSync(path.join(d, "renderer", "wcl-analyzer.js")) ||
    fs.existsSync(path.join(d, "renderer", "addon-hub.js")) ||
    fs.existsSync(path.join(d, "renderer", "raid-hub.js")) ||
    fs.existsSync(path.join(d, "renderer", "raid-guides.json")) ||
    fs.existsSync(path.join(d, "renderer", "updates-hub.js")) ||
    fs.existsSync(path.join(d, "renderer", "gear-lists.js")) ||
    fs.existsSync(path.join(d, "renderer", "gear-planner.js")) ||
    fs.existsSync(path.join(d, "renderer", "gear-planner.css")) ||
    fs.existsSync(path.join(d, "renderer", "sim-hub.js")) ||
    fs.existsSync(path.join(d, "renderer", "sim-hub.css")) ||
    fs.existsSync(path.join(d, "renderer", "bags-hub.js")) ||
    fs.existsSync(path.join(d, "renderer", "bags-hub.css")) ||
    fs.existsSync(path.join(d, "renderer", "theme-v2.css")) ||
    fs.existsSync(path.join(d, "renderer", "ui-polish.js")) ||
    fs.existsSync(path.join(d, "renderer", "pass1-fixes.css")) ||
    fs.existsSync(path.join(d, "renderer", "pass3-hygiene.js")) ||
    fs.existsSync(path.join(d, "renderer", "pass3-hygiene.css")) ||
    fs.existsSync(path.join(d, "main", "cache.js")) ||
    fs.existsSync(path.join(d, "main", "hotfix-engine.js")) ||
    fs.existsSync(path.join(d, "main", "bis-scraper.js")) ||
    fs.existsSync(path.join(d, "main", "sim-runner.js")) ||
    fs.existsSync(path.join(d, "main", "wow-sync.js")) ||
    fs.existsSync(path.join(d, "main", "patcher.js")) ||
    fs.existsSync(path.join(d, "addon", "WoWForeverHubSync", "WoWForeverHubSync.lua")) ||
    fs.existsSync(path.join(d, "addon", "WoWForeverHubSync", "WoWForeverHubSync.toc")) ||
    fs.existsSync(path.join(d, "addon", "WoWForeverHubSync", "WoWForeverHubSync_Ext.lua"));

  if (hasAppFile(dir)) return dir;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).filter(e => !e.name.startsWith("__MACOSX"));
  if (entries.length === 1 && entries[0].isDirectory()) {
    const nested = path.join(dir, entries[0].name);
    if (hasAppFile(nested)) return nested;
  }
  return null;
}

function copySafePatchTree(srcRoot, dstRoot, backupRoot, rel = "") {
  const updated = [];
  const entries = fs.readdirSync(path.join(srcRoot, rel), { withFileTypes: true });
  for (const ent of entries) {
    if (PROTECTED_NAMES.has(ent.name) || ent.name.startsWith(".")) continue;
    const relPath = rel ? path.join(rel, ent.name) : ent.name;
    const srcPath = path.join(srcRoot, relPath);
    const dstPath = path.join(dstRoot, relPath);

    if (ent.isDirectory()) {
      fs.mkdirSync(dstPath, { recursive: true });
      updated.push(...copySafePatchTree(srcRoot, dstRoot, backupRoot, relPath));
    } else {
      if (ent.name === "package.json") continue;
      if (fs.existsSync(dstPath)) {
        const bakPath = path.join(backupRoot, relPath);
        fs.mkdirSync(path.dirname(bakPath), { recursive: true });
        try { fs.copyFileSync(dstPath, bakPath); } catch (_) {}
      }
      fs.mkdirSync(path.dirname(dstPath), { recursive: true });
      fs.copyFileSync(srcPath, dstPath);
      updated.push(relPath.replace(/\\/g, "/"));
    }
  }
  return updated;
}

async function handleApplyPatchZip() {
  setViewsSuspended(true);
  try {
    const picked = await dialog.showOpenDialog(getMainWindow(), {
      title: "Select WoW Forever Hub Patch ZIP",
      filters: [{ name: "Patch ZIP Archive", extensions: ["zip"] }],
      properties: ["openFile"]
    });
    if (picked.canceled || !picked.filePaths || !picked.filePaths.length) {
      return { canceled: true };
    }

    const zipPath = picked.filePaths[0];
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wowhub-patch-"));
    try {
      await expandZipWindows(zipPath, tmpDir);
      const patchRoot = findPatchRoot(tmpDir);
      if (!patchRoot) {
        return {
          ok: false,
          error: "That ZIP doesn't contain WoW Forever Hub app or addon files (expected main.js, preload.js, renderer/, or addon/)."
        };
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const backupDir = path.join(APP_DIR, ".backups", `pre-patch-${stamp}`);
      const updatedFiles = copySafePatchTree(patchRoot, APP_DIR, backupDir);
      if (!updatedFiles.length) {
        return { ok: false, error: "No patchable app or addon files were found in that ZIP." };
      }
      return { ok: true, updatedFiles, backupDir };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    setViewsSuspended(false);
  }
}

  return {
    PROTECTED_NAMES,
    expandZipWindows,
    findPatchRoot,
    copySafePatchTree,
    handleApplyPatchZip
  };
}

module.exports = { createPatcher, PROTECTED_NAMES };
