const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  shell,
  clipboard,
  dialog
} = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const https = require("https");
const { execFile } = require("child_process");

const APP_VERSION = "1.3.0";
const APP_DIR = __dirname;
const SAVE_FILE = path.join(APP_DIR, "save.json");
const BACKUP_FILE = path.join(APP_DIR, "save.bak.json");
const ITEM_CACHE_FILE = path.join(APP_DIR, "item-cache.json");
const SESSION_PARTITION = "persist:wowhub";
const GEMINI_PARTITION = "persist:gemini-native";

// Files strictly protected during in-app patching
const PROTECTED_NAMES = new Set([
  "save.json",
  "save.bak.json",
  "save.json.tmp",
  "item-cache.json",
  "item-cache.json.tmp",
  "node_modules",
  "package-lock.json",
  ".backups"
]);

// Known WoW Classic & Forever Enchant ID fallbacks (auto-augmented from Wowhead tooltip lines)
const KNOWN_ENCHANTS = {
  "931": "Enchant Gloves - Minor Haste (+1% Haste)",
  "2566": "Enchant Bracer - Healing Power (+24 Healing)",
  "2565": "Enchant Bracer - Mana Regeneration (+4 MP5)",
  "1886": "Enchant Bracer - Superior Stamina (+9 Stamina)",
  "1885": "Enchant Bracer - Superior Strength",
  "1891": "Enchant Chest - Greater Stats (+4 All Stats)",
  "1892": "Enchant Chest - Major Health (+100 Health)",
  "1893": "Enchant Chest - Major Mana (+100 Mana)",
  "911": "Enchant Boots - Minor Speed",
  "929": "Enchant Boots - Greater Stamina (+7 Stamina)",
  "1887": "Enchant Boots - Greater Agility",
  "1888": "Enchant Cloak - Greater Resistance (+5 All Resist)",
  "1889": "Enchant Cloak - Superior Defense (+70 Armor)",
  "2463": "Enchant Cloak - Fire Resistance (+7 FR)",
  "2619": "Enchant Cloak - Greater Fire Resistance (+15 FR)",
  "2504": "Enchant Weapon - Spell Power (+30 SP)",
  "2505": "Enchant Weapon - Healing Power (+55 Healing)",
  "2568": "Enchant Weapon - Mighty Intellect (+22 Int)",
  "2567": "Enchant Weapon - Mighty Spirit (+20 Spi)",
  "2544": "Arcanum of Focus (+8 Spell Damage & Healing)",
  "1506": "Lesser Arcanum of Voracity (+8 Stat)",
  "1503": "Lesser Arcanum of Constitution (+100 HP)",
  "1504": "Lesser Arcanum of Rumination (+150 Mana)",
  "8219": "Enchant Necklace - Healing Power (Forever)",
  "8216": "Enchant Weapon - Insight (Forever)"
};

// Network-layer ad, tracker & video-ad blocker
const AD_HOST_SUBSTRINGS = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "googletagservices.com",
  "googletagmanager.com",
  "adservice.google.",
  "amazon-adsystem.com",
  "playwire.com",
  "intergient.com",
  "nitropay.com",
  "nc0.co",
  "primis.tech",
  "connatix.com",
  "taboola.com",
  "outbrain.com",
  "pubmatic.com",
  "rubiconproject.com",
  "openx.net",
  "criteo.com",
  "criteo.net",
  "adnxs.com",
  "casalemedia.com",
  "scorecardresearch.com",
  "quantserve.com",
  "moatads.com",
  "adsrvr.org",
  "bidswitch.net",
  "sharethrough.com",
  "33across.com",
  "indexww.com",
  "lijit.com",
  "sovrn.com",
  "teads.tv",
  "yieldmo.com",
  "media.net",
  "prebid",
  "adform.net",
  "adroll.com",
  "mgid.com",
  "revcontent.com",
  "vdo.ai",
  "aniview.com",
  "exelator.com",
  "rlcdn.com",
  "tapad.com",
  "bluekai.com",
  "demdex.net",
  "omtrdc.net",
  "hotjar.com",
  "fullstory.com",
  "bugsnag.com",
  "newrelic.com"
];

const ALLOW_HOST_SUBSTRINGS = [
  "wowhead.com",
  "zamimg.com",
  "zockify.com",
  "timesaver.gg",
  "mythicsim.com",
  "foreverchanges.pro",
  "sixtyupgrades.com",
  "foreverarmoury.com",
  "foreverstatus.com",
  "blizzard.com",
  "battle.net",
  "icy-veins.com",
  "method.gg",
  "mobalytics.gg",
  "warcraftlogs.com",
  "curseforge.com",
  "reddit.com",
  "redd.it",
  "gemini.google.com",
  "accounts.google.com",
  "apis.google.com",
  "gstatic.com",
  "googleusercontent.com",
  "youtube.com",
  "youtu.be",
  "ytimg.com",
  "googlevideo.com"
];

let mainWindow = null;
let webView = null;
let geminiView = null;

let adblockEnabled = true;
let blockedCount = 0;

let webVisible = true;
let geminiOpen = false;
let viewsSuspended = false;
let geminiLoaded = false;

let lastLayout = {
  web: { x: 240, y: 86, width: 1000, height: 800 },
  gemini: { x: 1000, y: 86, width: 440, height: 800 }
};

// ==============================================================================
// Save & Item Cache Helpers
// ==============================================================================
function readSaveFile() {
  try {
    if (fs.existsSync(SAVE_FILE)) {
      return JSON.parse(fs.readFileSync(SAVE_FILE, "utf-8"));
    }
  } catch (err) {
    try {
      if (fs.existsSync(BACKUP_FILE)) {
        return JSON.parse(fs.readFileSync(BACKUP_FILE, "utf-8"));
      }
    } catch (_) {}
  }
  return {};
}

function writeSaveFile(data) {
  const json = JSON.stringify(data, null, 2);
  const tmp = SAVE_FILE + ".tmp";
  if (fs.existsSync(SAVE_FILE)) {
    try { fs.copyFileSync(SAVE_FILE, BACKUP_FILE); } catch (_) {}
  }
  fs.writeFileSync(tmp, json, "utf-8");
  fs.renameSync(tmp, SAVE_FILE);
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
}

function readItemCache() {
  try {
    if (fs.existsSync(ITEM_CACHE_FILE)) {
      const data = JSON.parse(fs.readFileSync(ITEM_CACHE_FILE, "utf-8"));
      return { items: data.items || {}, enchants: data.enchants || {} };
    }
  } catch (_) {}
  return { items: {}, enchants: {} };
}

function writeItemCache(cache) {
  try {
    const tmp = ITEM_CACHE_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), "utf-8");
    fs.renameSync(tmp, ITEM_CACHE_FILE);
  } catch (_) {}
}

// ==============================================================================
// Live Wowhead Forever Tooltip Resolver (dataEnv=16&locale=0)
// ==============================================================================
function fetchJsonUrl(urlStr, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlStr,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept": "application/json,text/plain,*/*"
        }
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          fetchJsonUrl(res.headers.location, timeoutMs).then(resolve).catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", chunk => { body += chunk; });
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error("Timeout"));
    });
    req.on("error", reject);
  });
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function parseWowheadTooltipHtml(html, expectedItemName) {
  if (!html) return { ilvl: null, slot: "", stats: [], enchantText: "" };

  // Extract explicit enchant span if present (Wowhead renders applied enchants with class="q2" before Durability/Requires)
  let enchantText = "";
  const enchMatches = [...html.matchAll(/<span class="q2">([^<]{3,90})<\/span>/gi)].map(m =>
    decodeHtmlEntities(m[1]).trim()
  );
  for (const cand of enchMatches) {
    if (!/^(Equip|Use|Chance on hit|Set):/i.test(cand) && !/\(\d+\/\d+\)/.test(cand)) {
      enchantText = cand;
      break;
    }
  }

  // Convert block breaks to newlines and strip HTML tags
  const text = decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(tr|td|th|div|p|li|table)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  );

  const rawLines = text
    .split("\n")
    .map(l => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  let ilvl = null;
  let slot = "";
  const stats = [];

  const slotPattern = /^(Head|Neck|Shoulder|Back|Chest|Wrist|Hands|Waist|Legs|Feet|Finger|Trinket|One-Hand|Two-Hand|Main Hand|Off Hand|Held In Off-hand|Ranged|Wand)$/i;

  for (const line of rawLines) {
    if (expectedItemName && line.toLowerCase() === expectedItemName.toLowerCase()) continue;

    const ilvlMatch = line.match(/Item Level\s+(\d+)/i);
    if (ilvlMatch) {
      ilvl = parseInt(ilvlMatch[1], 10);
      continue;
    }

    if (!slot && slotPattern.test(line)) {
      slot = line;
      continue;
    }

    // Skip noise lines
    if (/^(Binds when|Unique|Requires Level|Durability|Sell Price|Classes:|Races:|Item Level|\d+\s+Armor$|Cloth$|Leather$|Mail$|Plate$|\d+\s*-\s*\d+\s+Damage|Speed\s+\d|\([\d.]+\s+damage per second\)|"[^"]+"$)/i.test(line)) {
      continue;
    }

    // Keep primary stats, resistances, Equip/Use/Set effects
    if (/^(\+\d+|\-\d+|Equip:|Use:|Chance on hit:|Set:|\(\d\)\s*Set:)/i.test(line)) {
      if (!stats.includes(line)) stats.push(line);
    }
  }

  return { ilvl, slot, stats: stats.slice(0, 10), enchantText };
}

async function resolveSingleItem(itemId, enchantId, cache) {
  const idKey = String(itemId);
  const enchKey = enchantId ? String(enchantId) : "";
  const cachedBase = cache.items[idKey];
  const cachedEnch = enchKey ? (cache.enchants[enchKey] || KNOWN_ENCHANTS[enchKey] || "") : "";

  // If we already have base item cached AND either no enchant or enchant is already known, return immediately!
  if (cachedBase && (!enchKey || cachedEnch)) {
    return {
      id: Number(itemId),
      name: cachedBase.name,
      quality: cachedBase.quality,
      ilvl: cachedBase.ilvl,
      slot: cachedBase.slot,
      stats: cachedBase.stats || [],
      enchantId: enchKey || null,
      enchantText: cachedEnch || ""
    };
  }

  const qs = enchKey ? `dataEnv=16&locale=0&ench=${encodeURIComponent(enchKey)}` : "dataEnv=16&locale=0";
  const url = `https://nether.wowhead.com/tooltip/item/${encodeURIComponent(idKey)}?${qs}`;

  try {
    const data = await fetchJsonUrl(url, 8000);
    if (data && data.name) {
      const parsed = parseWowheadTooltipHtml(data.tooltip || "", data.name);
      const baseRecord = {
        name: data.name,
        quality: data.quality ?? 1,
        icon: data.icon || "",
        ilvl: parsed.ilvl,
        slot: parsed.slot,
        stats: parsed.stats,
        fetchedAt: Date.now()
      };
      cache.items[idKey] = baseRecord;

      let finalEnch = cachedEnch;
      if (enchKey && parsed.enchantText) {
        finalEnch = parsed.enchantText;
        cache.enchants[enchKey] = parsed.enchantText;
      }

      return {
        id: Number(itemId),
        name: baseRecord.name,
        quality: baseRecord.quality,
        ilvl: baseRecord.ilvl,
        slot: baseRecord.slot,
        stats: baseRecord.stats,
        enchantId: enchKey || null,
        enchantText: finalEnch || (enchKey ? `Enchant #${enchKey}` : "")
      };
    }
  } catch (_) {}

  // Fallback if Wowhead timed out or returned non-200
  return {
    id: Number(itemId),
    name: cachedBase ? cachedBase.name : "",
    quality: cachedBase ? cachedBase.quality : 1,
    ilvl: cachedBase ? cachedBase.ilvl : null,
    slot: cachedBase ? cachedBase.slot : "",
    stats: cachedBase ? cachedBase.stats : [],
    enchantId: enchKey || null,
    enchantText: cachedEnch || (enchKey ? `Enchant #${enchKey}` : "")
  };
}

async function resolveItemBatch(entries) {
  const cache = readItemCache();
  const list = Array.isArray(entries) ? entries : [];
  const results = {};

  // Deduplicate requests by (id, enchantId)
  const uniqueTasks = [];
  const seen = new Set();
  for (const e of list) {
    const id = parseInt(e && e.id, 10);
    if (!id || isNaN(id)) continue;
    const ench = e.enchantId ? String(e.enchantId).replace(/[^\d]/g, "") : "";
    const key = `${id}:${ench}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueTasks.push({ id, ench, key });
    }
  }

  // Run with bounded concurrency (6 concurrent HTTPS lookups)
  const CONCURRENCY = 6;
  let cursor = 0;
  async function worker() {
    while (cursor < uniqueTasks.length) {
      const task = uniqueTasks[cursor++];
      const resolved = await resolveSingleItem(task.id, task.ench, cache);
      results[task.key] = resolved;
      if (!results[String(task.id)]) results[String(task.id)] = resolved;
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, uniqueTasks.length) }, () => worker()));
  writeItemCache(cache);
  return { ok: true, results, count: uniqueTasks.length };
}

// ==============================================================================
// Adblocker & Browser Session Management
// ==============================================================================
function isAuthPopupUrl(url) {
  return /accounts\.google\.com|battle\.net|blizzard\.com\/oauth|discord\.com\/oauth2|login\.live\.com|appleid\.apple\.com/i.test(
    url
  );
}

function shouldBlockUrl(urlStr) {
  if (!adblockEnabled) return false;
  let host = "";
  try {
    host = new URL(urlStr).hostname.toLowerCase();
  } catch (_) {
    return false;
  }
  for (const ok of ALLOW_HOST_SUBSTRINGS) {
    if (host === ok || host.endsWith("." + ok)) return false;
  }
  for (const bad of AD_HOST_SUBSTRINGS) {
    if (host.includes(bad)) return true;
  }
  if (/\/(pagead|adserver|doubleclick|prebid|vast|vpaid)\//i.test(urlStr)) {
    return true;
  }
  return false;
}

function applyViewBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const content = mainWindow.contentView;

  const showWeb = webVisible && !viewsSuspended && lastLayout.web.width > 10 && lastLayout.web.height > 10;
  if (webView) {
    if (showWeb) {
      if (!content.children.includes(webView)) content.addChildView(webView);
      webView.setBounds(lastLayout.web);
    } else if (content.children.includes(webView)) {
      content.removeChildView(webView);
    }
  }

  const showGemini = geminiOpen && !viewsSuspended && lastLayout.gemini.width > 10 && lastLayout.gemini.height > 10;
  if (geminiView) {
    if (showGemini) {
      if (!content.children.includes(geminiView)) content.addChildView(geminiView);
      geminiView.setBounds(lastLayout.gemini);
    } else if (content.children.includes(geminiView)) {
      content.removeChildView(geminiView);
    }
  }
}

function sendWebState() {
  if (!mainWindow || mainWindow.isDestroyed() || !webView) return;
  const wc = webView.webContents;
  mainWindow.webContents.send("web:updated", {
    url: wc.getURL(),
    title: wc.getTitle(),
    canGoBack: wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack(),
    canGoForward: wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward(),
    isLoading: wc.isLoading()
  });
}

function setupSession(ses) {
  // Keep Electron's authentic default User-Agent so Google Sign-In never blocks authentication
  let lastStatSent = 0;
  ses.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => {
    if (shouldBlockUrl(details.url)) {
      blockedCount++;
      const now = Date.now();
      if (mainWindow && !mainWindow.isDestroyed() && now - lastStatSent > 350) {
        lastStatSent = now;
        mainWindow.webContents.send("adblock:stats", blockedCount);
      }
      callback({ cancel: true });
    } else {
      callback({ cancel: false });
    }
  });
}

function attachWebViewEvents(view, isGemini) {
  const wc = view.webContents;

  wc.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 540,
          height: 700,
          autoHideMenuBar: true,
          webPreferences: {
            partition: isGemini ? GEMINI_PARTITION : SESSION_PARTITION,
            contextIsolation: true
          }
        }
      };
    }
    if (!isGemini) {
      wc.loadURL(url);
      return { action: "deny" };
    }
    if (webView) {
      webView.webContents.loadURL(url);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("app:shortcut", "focus-web");
      }
    }
    return { action: "deny" };
  });

  if (!isGemini) {
    wc.on("dom-ready", () => {
      const url = wc.getURL() || "";
      if (/wowhead\.com|icy-veins\.com|zockify\.com|method\.gg|mobalytics\.gg|foreverchanges\.pro/i.test(url)) {
        wc.insertCSS(`
          .blocks-ad, .ad-wrapper, .video-ad-container, [id*="playwire"],
          [class*="playwire"], [id*="nitropay"], [data-pw-desk], .sidebar-ad,
          .fixed-footer-ad, .sticky-ad, #ad-leaderboard, .ad-container {
            display: none !important;
          }
        `).catch(() => {});
      }
    });

    wc.on("did-start-loading", sendWebState);
    wc.on("did-stop-loading", sendWebState);
    wc.on("did-navigate", sendWebState);
    wc.on("did-navigate-in-page", sendWebState);
    wc.on("page-title-updated", sendWebState);
  }
}

function createWindow() {
  const ses = session.fromPartition(SESSION_PARTITION);
  setupSession(ses);

  mainWindow = new BrowserWindow({
    width: 1560,
    height: 940,
    minWidth: 1020,
    minHeight: 680,
    backgroundColor: "#0b0d13",
    title: `WoW: Forever Companion Hub v${APP_VERSION}`,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(APP_DIR, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      partition: SESSION_PARTITION
    }
  });

  webView = new WebContentsView({
    webPreferences: {
      partition: SESSION_PARTITION,
      contextIsolation: true,
      sandbox: true
    }
  });
  attachWebViewEvents(webView, false);

  // Dedicated clean session for Gemini with untouched Electron UA & zero interception
  geminiView = new WebContentsView({
    webPreferences: {
      partition: GEMINI_PARTITION,
      contextIsolation: true,
      sandbox: true
    }
  });
  attachWebViewEvents(geminiView, true);

  mainWindow.loadFile(path.join(APP_DIR, "renderer", "index.html"));
  webView.webContents.loadURL("https://www.wowhead.com/forever");

  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.control && input.key.toLowerCase() === "g") {
      event.preventDefault();
      mainWindow.webContents.send("app:shortcut", "toggle-gemini");
    } else if (input.control && input.key.toLowerCase() === "l") {
      event.preventDefault();
      mainWindow.webContents.send("app:shortcut", "focus-omnibar");
    } else if (input.control && input.shift && input.key.toLowerCase() === "s") {
      event.preventDefault();
      mainWindow.webContents.send("app:shortcut", "clip-page");
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    webView = null;
    geminiView = null;
  });
}

// ==============================================================================
// Gemini Context Injector
// ==============================================================================
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function tryInjectPromptIntoGemini(promptText) {
  if (!geminiView) return false;
  const wc = geminiView.webContents;
  const serialized = JSON.stringify(String(promptText || ""));

  for (let attempt = 0; attempt < 9; attempt++) {
    try {
      const injected = await wc.executeJavaScript(`(() => {
        const selectors = [
          'rich-textarea div.ql-editor[contenteditable="true"]',
          'div.ql-editor[contenteditable="true"]',
          '[role="textbox"][contenteditable="true"]',
          'textarea[aria-label*="prompt" i]',
          'textarea'
        ];
        let el = null;
        for (const sel of selectors) {
          const found = document.querySelector(sel);
          if (found && found.offsetParent !== null) { el = found; break; }
        }
        if (!el) return false;
        el.focus();
        const text = ${serialized};
        if (el.tagName === 'TEXTAREA') {
          el.value = text;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }
        try {
          const sel = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(el);
          sel.removeAllRanges();
          sel.addRange(range);
          const ok = document.execCommand('insertText', false, text);
          if (ok && el.innerText.trim().length > 0) {
            el.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          }
        } catch (_) {}
        el.innerText = text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return el.innerText.trim().length > 0;
      })()`);
      if (injected) return true;
    } catch (_) {}
    await sleep(500);
  }
  return false;
}

// ==============================================================================
// Built-In Safe Patch ZIP Updater
// ==============================================================================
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
    fs.existsSync(path.join(d, "preload.js")) ||
    fs.existsSync(path.join(d, "renderer", "index.html")) ||
    fs.existsSync(path.join(d, "renderer", "app.js"));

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
  viewsSuspended = true;
  applyViewBounds();
  try {
    const picked = await dialog.showOpenDialog(mainWindow, {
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
          error: "That ZIP doesn't contain WoW Forever Hub app files (expected main.js, preload.js, or renderer/)."
        };
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const backupDir = path.join(APP_DIR, ".backups", `pre-patch-${stamp}`);
      const updatedFiles = copySafePatchTree(patchRoot, APP_DIR, backupDir);
      if (!updatedFiles.length) {
        return { ok: false, error: "No patchable app files were found in that ZIP." };
      }
      return { ok: true, updatedFiles, backupDir };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    viewsSuspended = false;
    applyViewBounds();
  }
}

// ==============================================================================
// IPC Handlers
// ==============================================================================
ipcMain.handle("app:info", () => ({ version: APP_VERSION, dir: APP_DIR }));
ipcMain.handle("app:apply-patch", () => handleApplyPatchZip());
ipcMain.handle("app:relaunch", () => {
  app.relaunch();
  app.exit(0);
});

ipcMain.handle("state:load", () => readSaveFile());
ipcMain.handle("state:save", (_e, data) => ({ ok: true, savedAt: writeSaveFile(data) }));
ipcMain.handle("items:resolve-batch", (_e, entries) => resolveItemBatch(entries));

ipcMain.handle("web:navigate", (_e, url) => {
  if (webView) webView.webContents.loadURL(url);
});

ipcMain.handle("web:back", () => {
  if (!webView) return;
  const wc = webView.webContents;
  if (wc.navigationHistory && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  else if (wc.canGoBack()) wc.goBack();
});

ipcMain.handle("web:forward", () => {
  if (!webView) return;
  const wc = webView.webContents;
  if (wc.navigationHistory && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  else if (wc.canGoForward()) wc.goForward();
});

ipcMain.handle("web:reload", () => {
  if (webView) webView.webContents.reload();
});

ipcMain.handle("web:set-visible", (_e, visible) => {
  webVisible = !!visible;
  applyViewBounds();
});

ipcMain.handle("web:clip-current", async () => {
  if (!webView) return null;
  const wc = webView.webContents;
  let url = wc.getURL() || "";
  let title = wc.getTitle() || url;
  let extraNote = "";

  if (/youtube\.com\/watch|youtu\.be/i.test(url)) {
    try {
      const secs = await wc.executeJavaScript(
        `(() => { const v = document.querySelector('video'); return v ? Math.floor(v.currentTime) : 0; })()`
      );
      if (secs && secs > 5) {
        const u = new URL(url);
        u.searchParams.set("t", `${secs}s`);
        url = u.toString();
        const mins = Math.floor(secs / 60);
        const rem = String(secs % 60).padStart(2, "0");
        extraNote = `Clipped at ${mins}:${rem}`;
      }
    } catch (_) {}
  }
  return { url, title, note: extraNote };
});

ipcMain.handle("web:get-context", async () => {
  if (!webView) return null;
  const wc = webView.webContents;
  const url = wc.getURL() || "";
  const title = wc.getTitle() || url;
  let result = { snippet: "", mode: "page", charCount: 0, pixCount: 0 };

  try {
    result = await wc.executeJavaScript(`(() => {
      const host = (location.hostname || '').toLowerCase();
      const isMythicSim = host.includes('mythicsim.com');
      const MAX_CHARS = isMythicSim ? 12000 : 8500;

      // 1. If the user highlighted specific text, send that exact selection!
      const sel = (window.getSelection && window.getSelection().toString() || '').trim();
      if (sel.length >= 25) {
        const cleanSel = sel.replace(/[ \\t]+/g, ' ').replace(/\\n{3,}/g, '\\n\\n').slice(0, MAX_CHARS);
        return { snippet: cleanSel, mode: 'selection', charCount: cleanSel.length, pixCount: 0 };
      }

      // Helper: serialize tables cleanly into pipe-delimited rows (optional includeHidden for collapsed accordions)
      function extractTableRows(root, includeHidden = false) {
        const tables = [...root.querySelectorAll('table')];
        const allRows = [];
        for (const tbl of tables) {
          if (!includeHidden && tbl.offsetParent === null) continue;
          const rows = [...tbl.querySelectorAll('tr')].map(tr => {
            const cells = [...tr.querySelectorAll('th, td')]
              .map(c => (c.innerText || c.textContent || '').replace(/\\s+/g, ' ').trim())
              .filter(Boolean);
            return cells.join(' | ');
          }).filter(Boolean);
          if (rows.length >= 2) {
            allRows.push(...rows);
          }
        }
        return allRows;
      }

      const root = document.querySelector('main, article, .guide-body, .text, #main-contents') || document.body;
      if (!root) return { snippet: '', mode: 'page', charCount: 0, pixCount: 0 };

      // 2. MythicSim-aware smart extractor:
      //    - Strips methodology & FAQ boilerplate
      //    - Scans the ENTIRE DOM (even past truncation & inside collapsed sections) for Pix Xizzix / Vendor rows
      //      and pins them right beneath SIM SUMMARY so Real gear deltas are never truncated!
      //    - Avoids duplicating table + raw text dumps so far more ranked rows fit in the 12,000-char budget
      if (isMythicSim) {
        const rawText = (root.innerText || '').replace(/\\r/g, '');
        const lines = rawText
          .split('\\n')
          .map(l => l.replace(/[ \\t]+/g, ' ').trim())
          .filter(Boolean);

        const BOILERPLATE_RE = /^(How the healing sim works|How the sim works|Every heal lands on a target|Shields count in full|Prayer of Mending and Chain Heal|Those rates are an estimate|Your HPS is what your mana|Burst HPS, experimental|The shares come from level|Simmed at level 60|A ring or trinket shows|Your picks held|A quick estimate picked|Crafted, reputation, PvP|Each row names the standing|Items marked Classic data|Runs on the MythicSim Rust engine|What do I paste|Where do I get the MythicSim|What does the sim assume|Edit and re-sim|Share$|Experimental\\.?$)/i;

        // Matches Pix Xizzix vendor tag (all classes) + specific caster/healer Real items
        const PIX_RE = /(Pix Xizzix|Undermine Real|Serenity Field|Weakness Analyzer|Blessed Band of Light|Channeler'?s Ring|Drape of Recovery|Arcanoweave Cloak|Penitent'?s Cinch|Magician'?s Cord)/i;

        const summaryLines = [];
        const resultLines = [];
        let inResults = false;
        let seenBoilerplate = false;

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];

          if (/^(Rank by (HPS|DPS) gain|By source|By slot|Best Enchants|Top Gear|Best Gear results|Upgrade|Source\\s+Item)/i.test(line)) {
            inResults = true;
          }

          if (BOILERPLATE_RE.test(line)) {
            seenBoilerplate = true;
            continue;
          }

          if (!inResults && seenBoilerplate && line.length > 140 && !/[+-]\\d+(\\.\\d+)?\\s*(HPS|DPS|%)/i.test(line)) {
            continue;
          }

          if (!inResults) {
            if (summaryLines.length < 18 || /[+-]\\d+(\\.\\d+)?\\s*(HPS|DPS|%)|Equipped (HPS|DPS)|Burst HPS|Droptimizer/i.test(line)) {
              summaryLines.push(line);
            }
          } else {
            resultLines.push(line);
          }
        }

        // Pull structured table rows (visible + hidden/collapsed)
        const visibleTableRows = extractTableRows(root, false);
        const allTableRows = extractTableRows(root, true);

        // Extract every Pix Xizzix / Undermine Real row anywhere on the page before truncation!
        const pixSeen = new Set();
        const pixRows = [];
        function addPixRow(str) {
          const norm = str.replace(/\\s+/g, ' ').trim();
          if (!norm || norm.length < 4 || BOILERPLATE_RE.test(norm)) return;
          const key = norm.toLowerCase();
          if (!pixSeen.has(key)) {
            pixSeen.add(key);
            pixRows.push(norm);
          }
        }

        // 2a. Check all HTML table rows (including inside collapsed <details> / hidden sections)
        for (const row of allTableRows) {
          if (PIX_RE.test(row)) addPixRow(row);
        }

        // 2b. Check card/div/list row containers in the DOM (MythicSim Droptimizer often renders flex/grid rows instead of <table>)
        if (pixRows.length === 0) {
          const rowCandidates = [...root.querySelectorAll('li, [role="row"], details, tr, a')];
          for (const el of rowCandidates) {
            const txt = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
            if (txt.length >= 6 && txt.length <= 260 && PIX_RE.test(txt)) {
              // If it's just an <a> with the item name, grab its immediate parent row so HPS/DPS delta stays attached
              if (el.tagName === 'A' && el.parentElement) {
                const pTxt = (el.parentElement.innerText || el.parentElement.textContent || '').replace(/\\s+/g, ' ').trim();
                if (pTxt.length <= 260) {
                  addPixRow(pTxt);
                  continue;
                }
              }
              addPixRow(txt);
            }
          }
        }

        // 2c. Final fallback: scan resultLines with +/-2 line context window so multi-line cards keep their +HPS/+% numbers
        if (pixRows.length === 0 && resultLines.length) {
          for (let i = 0; i < resultLines.length; i++) {
            if (PIX_RE.test(resultLines[i])) {
              const start = Math.max(0, i - 1);
              const end = Math.min(resultLines.length, i + 4);
              addPixRow(resultLines.slice(start, end).join(' | '));
            }
          }
        }

        const bodyParts = [];
        if (summaryLines.length) {
          bodyParts.push('--- SIM SUMMARY ---\\n' + summaryLines.slice(0, 22).join('\\n'));
        }

        if (pixRows.length > 0) {
          bodyParts.push('--- PIX XIZZIX / UNDERMINE REAL ITEMS IN THIS SIM ---\\n' + pixRows.slice(0, 25).join('\\n'));
        } else {
          bodyParts.push('--- PIX XIZZIX / UNDERMINE REAL ITEMS IN THIS SIM ---\\n(None found in DOM — either Vendor / Quest & World sources were unchecked in Droptimizer, the Vendor group is unmounted until expanded, or no Pix Xizzix items ranked as upgrades.)');
        }

        // Choose ONE primary ranked dump (table OR lines — never duplicate both!)
        const tableDump = visibleTableRows.join('\\n');
        const linesDump = resultLines.join('\\n');
        const primaryDump = (tableDump.length >= 200 && tableDump.length >= linesDump.length * 0.6)
          ? tableDump
          : (linesDump || tableDump);

        if (primaryDump) {
          bodyParts.push('--- RANKED UPGRADES ---\\n' + primaryDump);
        }

        let out = bodyParts.join('\\n\\n').trim();
        if (!out) {
          out = lines.filter(l => !BOILERPLATE_RE.test(l)).join('\\n');
        }
        out = out.slice(0, MAX_CHARS);
        return { snippet: out, mode: 'mythicsim', charCount: out.length, pixCount: pixRows.length };
      }

      // 3. General webpage extractor (preserves newlines & strips nav/footer clutter)
      const clone = root.cloneNode(true);
      clone.querySelectorAll('script, style, noscript, nav, footer, .sidebar, .ad-wrapper, .blocks-ad, [role="navigation"]').forEach(el => el.remove());

      clone.querySelectorAll('tr').forEach(tr => {
        const cells = [...tr.querySelectorAll('th, td')]
          .map(c => (c.innerText || c.textContent || '').replace(/\\s+/g, ' ').trim())
          .filter(Boolean);
        if (cells.length >= 2) {
          tr.textContent = cells.join(' | ') + '\\n';
        }
      });

      const raw = (clone.innerText || clone.textContent || '').replace(/\\r/g, '');
      const clean = raw
        .split('\\n')
        .map(l => l.replace(/[ \\t]+/g, ' ').trim())
        .filter(Boolean)
        .join('\\n')
        .slice(0, MAX_CHARS);

      return { snippet: clean, mode: 'page', charCount: clean.length, pixCount: 0 };
    })()`);
  } catch (_) {}

  return {
    url,
    title,
    snippet: (result && result.snippet) || "",
    mode: (result && result.mode) || "page",
    charCount: (result && result.charCount) || 0,
    pixCount: (result && result.pixCount) || 0
  };
});

ipcMain.handle("gemini:set-open", (_e, payload) => {
  const open = typeof payload === "object" ? !!payload.open : !!payload;
  const pinnedUrl = typeof payload === "object" ? (payload.pinnedUrl || "") : "";
  geminiOpen = open;
  if (geminiOpen && !geminiLoaded && geminiView) {
    geminiLoaded = true;
    const target = /^https:\/\/gemini\.google\.com\//i.test(pinnedUrl)
      ? pinnedUrl
      : "https://gemini.google.com/app";
    geminiView.webContents.loadURL(target);
  }
  applyViewBounds();
});

ipcMain.handle("gemini:reload", () => {
  if (geminiView) geminiView.webContents.reload();
});

ipcMain.handle("gemini:home", () => {
  if (geminiView) {
    geminiLoaded = true;
    geminiView.webContents.loadURL("https://gemini.google.com/app");
  }
});

ipcMain.handle("gemini:get-url", () => {
  if (!geminiView) return "";
  return geminiView.webContents.getURL() || "";
});

ipcMain.handle("gemini:open-url", (_e, url) => {
  if (!geminiView || !url) return;
  geminiLoaded = true;
  geminiView.webContents.loadURL(url);
});

ipcMain.handle("gemini:capture-response", async () => {
  if (!geminiView || !geminiLoaded) {
    return { ok: false, error: "Open the Gemini AI drawer and run a review first (or use Paste AI Route)." };
  }
  const wc = geminiView.webContents;
  const url = wc.getURL() || "";
  if (!/gemini\.google\.com/i.test(url)) {
    return { ok: false, error: "Gemini drawer is not currently on gemini.google.com." };
  }

  try {
    const res = await wc.executeJavaScript(`(() => {
      // Find the latest assistant response container in Gemini's live web UI
      const containerSelectors = [
        'model-response',
        'message-content.model-response-text',
        '.model-response-text',
        '.response-content',
        '[data-test-id="model-response"]',
        'article'
      ];
      let latestEl = null;
      for (const sel of containerSelectors) {
        const list = [...document.querySelectorAll(sel)].filter(el => (el.innerText || '').trim().length > 30);
        if (list.length) {
          latestEl = list[list.length - 1];
          break;
        }
      }

      const scope = latestEl || document.body;
      const codeBlocks = [...scope.querySelectorAll('pre, code')]
        .map(el => (el.innerText || el.textContent || '').trim())
        .filter(txt => txt.length > 20);

      // Clean readable text of latest assistant response
      let rawText = '';
      if (latestEl) {
        const clone = latestEl.cloneNode(true);
        clone.querySelectorAll('button, mat-icon, .code-block-decoration, .header-formatted').forEach(el => el.remove());
        rawText = (clone.innerText || clone.textContent || '').replace(/\\r/g, '').trim();
      } else {
        rawText = (document.body.innerText || '').replace(/\\r/g, '').trim().slice(-12000);
      }

      // Also scan document-wide <pre>/<code> in case Gemini nested the code block outside the matched wrapper
      const allPageCodeBlocks = [...document.querySelectorAll('pre, code')]
        .map(el => (el.innerText || el.textContent || '').trim())
        .filter(txt => txt.includes('"steps"') && txt.includes('{') && txt.includes('}'));

      return {
        rawText: rawText.slice(0, 16000),
        codeBlocks: codeBlocks.slice(-8),
        routeCodeBlocks: allPageCodeBlocks.slice(-4)
      };
    })()`);

    if (!res || (!res.rawText && !(res.routeCodeBlocks && res.routeCodeBlocks.length))) {
      return { ok: false, error: "No Gemini response detected yet. Wait for Gemini to finish replying, then click Capture again." };
    }
    return {
      ok: true,
      url,
      rawText: res.rawText || "",
      codeBlocks: res.codeBlocks || [],
      routeCodeBlocks: res.routeCodeBlocks || []
    };
  } catch (err) {
    return { ok: false, error: err.message || "Could not read Gemini drawer content." };
  }
});

ipcMain.handle("gemini:send-prompt", async (_e, payload) => {
  const promptText = typeof payload === "object" ? payload.promptText : payload;
  const pinnedUrl = typeof payload === "object" ? (payload.pinnedUrl || "") : "";
  const cleanPrompt = String(promptText || "").trim();
  clipboard.writeText(cleanPrompt);

  geminiOpen = true;
  if (!geminiLoaded && geminiView) {
    geminiLoaded = true;
    const target = /^https:\/\/gemini\.google\.com\//i.test(pinnedUrl)
      ? pinnedUrl
      : "https://gemini.google.com/app";
    geminiView.webContents.loadURL(target);
  }
  applyViewBounds();

  const injected = await tryInjectPromptIntoGemini(cleanPrompt);
  if (geminiView && injected) {
    try { geminiView.webContents.focus(); } catch (_) {}
  }
  return { injected, copiedToClipboard: true };
});

ipcMain.on("layout:sync", (_e, layout) => {
  if (layout && layout.web) lastLayout.web = layout.web;
  if (layout && layout.gemini) lastLayout.gemini = layout.gemini;
  applyViewBounds();
});

ipcMain.handle("views:suspend", (_e, suspended) => {
  viewsSuspended = !!suspended;
  applyViewBounds();
});

ipcMain.handle("adblock:set", (_e, enabled) => {
  adblockEnabled = !!enabled;
  return { enabled: adblockEnabled, blockedCount };
});

ipcMain.handle("shell:open-folder", () => shell.openPath(APP_DIR));
ipcMain.handle("shell:open-external", (_e, url) => shell.openExternal(url));
ipcMain.handle("clipboard:write", (_e, text) => {
  clipboard.writeText(String(text || ""));
  return true;
});


// ==============================================================================
// WoW: Forever Companion Addon Installer & SavedVariables Auto-Sync Watcher
// ==============================================================================
let watchedWowDir = "";
let wowPollTimer = null;
let lastSyncMtimeMs = 0;

function detectDefaultWowForeverDir() {
  const candidates = [
    "C:\\Program Files (x86)\\World of Warcraft\\_forever_",
    "C:\\Program Files\\World of Warcraft\\_forever_",
    "D:\\World of Warcraft\\_forever_",
    "D:\\Games\\World of Warcraft\\_forever_",
    "E:\\World of Warcraft\\_forever_"
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

function normalizeWowForeverDir(pickedPath) {
  if (!pickedPath) return "";
  const base = path.basename(pickedPath).toLowerCase();
  if (base === "_forever_") return pickedPath;
  const sub = path.join(pickedPath, "_forever_");
  if (fs.existsSync(sub)) return sub;
  return pickedPath;
}

function findLatestSyncLuaFile(wowDir) {
  const acctRoot = path.join(wowDir, "WTF", "Account");
  if (!fs.existsSync(acctRoot)) return null;
  let newestFile = null;
  let newestMtime = 0;
  try {
    const accounts = fs.readdirSync(acctRoot, { withFileTypes: true });
    for (const ent of accounts) {
      if (!ent.isDirectory() || ent.name.toLowerCase() === "savedvariables") continue;
      const candidate = path.join(acctRoot, ent.name, "SavedVariables", "WoWForeverHubSync.lua");
      if (fs.existsSync(candidate)) {
        const st = fs.statSync(candidate);
        if (st.mtimeMs > newestMtime) {
          newestMtime = st.mtimeMs;
          newestFile = { path: candidate, mtimeMs: st.mtimeMs };
        }
      }
    }
  } catch (_) {}
  return newestFile;
}

function parseHubSyncLuaFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf-8");
  const m = raw.match(/\["json"\]\s*=\s*"((?:\\.|[^"\\])*)"/);
  if (!m) return null;
  const unescaped = m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  return JSON.parse(unescaped);
}

function readWowSyncNow(wowDir) {
  const dir = normalizeWowForeverDir(wowDir || watchedWowDir || detectDefaultWowForeverDir());
  if (!dir || !fs.existsSync(dir)) {
    return { ok: false, error: "WoW _forever_ folder not set yet. Click 'Set WoW Folder' first." };
  }
  const found = findLatestSyncLuaFile(dir);
  if (!found) {
    return {
      ok: false,
      wowDir: dir,
      error: "WoWForeverHubSync.lua not found yet — install the companion addon, log in, open Alchemy once, and type /reload!"
    };
  }
  try {
    const data = parseHubSyncLuaFile(found.path);
    if (!data) {
      return { ok: false, wowDir: dir, error: "Sync file exists but has no snapshot yet — type /reload in WoW." };
    }
    lastSyncMtimeMs = found.mtimeMs;
    return { ok: true, wowDir: dir, filePath: found.path, mtimeMs: found.mtimeMs, data };
  } catch (err) {
    return { ok: false, wowDir: dir, error: `Could not parse sync file: ${err.message}` };
  }
}

function startWowSavedVarsWatcher(wowDir) {
  const dir = normalizeWowForeverDir(wowDir || detectDefaultWowForeverDir());
  watchedWowDir = dir;
  if (wowPollTimer) {
    clearInterval(wowPollTimer);
    wowPollTimer = null;
  }
  if (!dir || !fs.existsSync(dir)) return { ok: false, wowDir: "" };

  wowPollTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed() || !watchedWowDir) return;
    const found = findLatestSyncLuaFile(watchedWowDir);
    if (found && found.mtimeMs > lastSyncMtimeMs) {
      try {
        const data = parseHubSyncLuaFile(found.path);
        if (data) {
          lastSyncMtimeMs = found.mtimeMs;
          mainWindow.webContents.send("wow:sync-data", { ok: true, auto: true, data });
        }
      } catch (_) {}
    }
  }, 4000);

  return { ok: true, wowDir: dir };
}

function installCompanionAddonToWow(wowDir) {
  const dir = normalizeWowForeverDir(wowDir || watchedWowDir || detectDefaultWowForeverDir());
  if (!dir || !fs.existsSync(dir)) {
    return { ok: false, error: "Please select your World of Warcraft\\_forever_ folder first." };
  }
  const srcAddonDir = path.join(APP_DIR, "addon", "WoWForeverHubSync");
  if (!fs.existsSync(srcAddonDir)) {
    return { ok: false, error: "Bundled addon folder missing from app directory." };
  }
  const dstAddonDir = path.join(dir, "Interface", "AddOns", "WoWForeverHubSync");
  fs.mkdirSync(dstAddonDir, { recursive: true });
  for (const fn of ["WoWForeverHubSync.toc", "WoWForeverHubSync.lua"]) {
    fs.copyFileSync(path.join(srcAddonDir, fn), path.join(dstAddonDir, fn));
  }
  startWowSavedVarsWatcher(dir);
  return { ok: true, wowDir: dir, installedPath: dstAddonDir };
}

ipcMain.handle("wow:pick-folder", async () => {
  viewsSuspended = true;
  applyViewBounds();
  try {
    const defaultPath = watchedWowDir || detectDefaultWowForeverDir() || "C:\\Program Files (x86)\\World of Warcraft";
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: "Select your World of Warcraft _forever_ folder",
      defaultPath: fs.existsSync(defaultPath) ? defaultPath : undefined,
      properties: ["openDirectory"]
    });
    if (picked.canceled || !picked.filePaths || !picked.filePaths.length) return { canceled: true };
    const norm = normalizeWowForeverDir(picked.filePaths[0]);
    startWowSavedVarsWatcher(norm);
    return { ok: true, wowDir: norm };
  } finally {
    viewsSuspended = false;
    applyViewBounds();
  }
});

ipcMain.handle("wow:install-addon", (_e, wowDir) => installCompanionAddonToWow(wowDir));
ipcMain.handle("wow:sync-now", (_e, wowDir) => readWowSyncNow(wowDir));
ipcMain.handle("wow:watch-start", (_e, wowDir) => startWowSavedVarsWatcher(wowDir));

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
