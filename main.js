const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  shell,
  clipboard,
  dialog,
  net
} = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const crypto = require("crypto");
const https = require("https");
const { execFile } = require("child_process");
const wclApi = require("./wcl-api");

const APP_VERSION = "1.23.0";
const APP_DIR = __dirname;
const SAVE_FILE = path.join(APP_DIR, "save.json");
const BACKUP_FILE = path.join(APP_DIR, "save.bak.json");
const ITEM_CACHE_FILE = path.join(APP_DIR, "item-cache.json");
const BUNDLED_RAID_GUIDES_FILE = path.join(APP_DIR, "renderer", "raid-guides.json");
const CUSTOM_RAID_GUIDES_FILE = path.join(APP_DIR, "raid-guides-custom.json");
const CUSTOM_RAID_GUIDES_BACKUP_FILE = path.join(APP_DIR, "raid-guides-custom.bak.json");
const SESSION_PARTITION = "persist:wowhub";
const GEMINI_PARTITION = "persist:gemini-native";
const ITEM_CACHE_TTL_MS = 48 * 3600 * 1000; // 48-hour stale-while-revalidate TTL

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

// Known WoW Classic & Forever Enchant ID fallbacks (auto-augmented from live WoW tooltips & Wowhead)
const KNOWN_ENCHANTS = {
  "931": "Enchant Gloves - Minor Haste (+1% Haste)",
  "2566": "Enchant Bracer - Healing Power (+24 Healing)",
  "2565": "Enchant Bracer - Mana Regeneration (+4 MP5)",
  "1886": "Enchant Bracer - Superior Stamina (+9 Stamina)",
  "1885": "Enchant Bracer - Superior Strength",
  "1891": "Enchant Chest - Greater Stats (+4 All Stats)",
  "1892": "Enchant Chest - Major Health (+100 Health)",
  "1893": "Enchant Chest - Major Mana (+100 Mana)",
  "911": "Enchant Boots - Minor Speed (+4% Move Speed)",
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
  "8216": "Enchant Weapon - Insight (Forever)",
  "8492": "Mystic Rugged Armor Kit (+6 Spell Power & +40 Armor)",
  "8737": "Enchant Boots - Speed (+8% Move Speed)"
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
  "sixtysim.com",
  "foreverarmoury.com",
  "foreverstatus.com",
  "blizzard.com",
  "battle.net",
  "icy-veins.com",
  "method.gg",
  "mobalytics.gg",
  "wowtbc.gg",
  "wowforeverbislist.com",
  "classicwowforever.com",
  "wowsims.com",
  "docs.google.com",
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
const webTabs = new Map();
let activeTabId = null;
let geminiView = null;

let adblockEnabled = true;
let blockedCount = 0;

let webVisible = true;
let geminiOpen = false;
let viewsSuspended = false;
let geminiLoaded = false;

let lastLayout = {
  web: { x: 240, y: 120, width: 1000, height: 800 },
  gemini: { x: 1000, y: 86, width: 440, height: 800 }
};

// ==============================================================================
// Save & Item Cache Helpers (48h TTL + Hotfix Auto-Invalidation)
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

function isPollutedEnchantText(str) {
  const s = String(str || "").trim();
  if (!s || s.length < 3) return true;
  if (/^Enchant\s*#\d+$/i.test(s)) return true;
  if (/^(Equip|Use|Chance on hit|Set):/i.test(s)) return true;
  if (/^Restores\s+\+?\d+\s+mana\s+per\s+5/i.test(s)) return true;
  if (/^(Increases|Improves|Reduces)\s+(healing|damage|your\s+chance)/i.test(s)) return true;
  if (/\(\d+\/\d+\)/.test(s) || /^Made by /i.test(s)) return true;
  return false;
}

function readItemCache() {
  try {
    if (fs.existsSync(ITEM_CACHE_FILE)) {
      const data = JSON.parse(fs.readFileSync(ITEM_CACHE_FILE, "utf-8"));
      const cleanEnchants = {};
      for (const [k, v] of Object.entries(data.enchants || {})) {
        if (typeof v === "string" && !isPollutedEnchantText(v)) {
          cleanEnchants[k] = v.trim();
        }
      }
      const meta = (data.meta && typeof data.meta === "object")
        ? {
            lastHotfixDate: String(data.meta.lastHotfixDate || ""),
            lastInvalidatedAt: Number(data.meta.lastInvalidatedAt || 0),
            lastReason: String(data.meta.lastReason || "")
          }
        : { lastHotfixDate: "", lastInvalidatedAt: 0, lastReason: "" };
      return {
        items: data.items || {},
        enchants: cleanEnchants,
        nameToId: data.nameToId || {},
        meta
      };
    }
  } catch (_) {}
  return {
    items: {},
    enchants: {},
    nameToId: {},
    meta: { lastHotfixDate: "", lastInvalidatedAt: 0, lastReason: "" }
  };
}

function writeItemCache(cache) {
  try {
    const tmp = ITEM_CACHE_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), "utf-8");
    fs.renameSync(tmp, ITEM_CACHE_FILE);
  } catch (_) {}
}

function isCacheEntryStale(entry, cacheMeta, nowMs = Date.now()) {
  if (!entry || !entry.name) return true;
  const fetchedAt = Number(entry.fetchedAt) || 0;
  if (!fetchedAt) return true;
  if (nowMs - fetchedAt > ITEM_CACHE_TTL_MS) return true;
  const invAt = Number((cacheMeta && cacheMeta.lastInvalidatedAt) || 0);
  if (invAt > 0 && fetchedAt < invAt) return true;
  return false;
}

function getItemCacheInfo() {
  const cache = readItemCache();
  const entries = Object.values(cache.items || {});
  const now = Date.now();
  let staleCount = 0;
  let oldestFetchedAt = 0;
  let newestFetchedAt = 0;
  for (const e of entries) {
    const ts = Number(e && e.fetchedAt) || 0;
    if (ts > 0) {
      if (!oldestFetchedAt || ts < oldestFetchedAt) oldestFetchedAt = ts;
      if (ts > newestFetchedAt) newestFetchedAt = ts;
    }
    if (isCacheEntryStale(e, cache.meta, now)) staleCount++;
  }
  return {
    ok: true,
    itemCount: entries.length,
    staleCount,
    enchantCount: Object.keys(cache.enchants || {}).length,
    oldestFetchedAt,
    newestFetchedAt,
    ttlHours: Math.round(ITEM_CACHE_TTL_MS / 3600000),
    lastHotfixDate: (cache.meta && cache.meta.lastHotfixDate) || "",
    lastInvalidatedAt: (cache.meta && cache.meta.lastInvalidatedAt) || 0,
    lastReason: (cache.meta && cache.meta.lastReason) || ""
  };
}

function invalidateItemCacheEntries(reason = "Manual refresh", hotfixDate = "") {
  const cache = readItemCache();
  if (!cache.meta) cache.meta = { lastHotfixDate: "", lastInvalidatedAt: 0, lastReason: "" };
  cache.meta.lastInvalidatedAt = Date.now();
  cache.meta.lastReason = String(reason || "Hotfix refresh");
  if (hotfixDate) cache.meta.lastHotfixDate = String(hotfixDate);
  writeItemCache(cache);
  return { ok: true, info: getItemCacheInfo() };
}

async function refreshAllCachedItems(opts = {}) {
  const forceAll = !!(opts && opts.forceAll);
  const pruneDays = (opts && typeof opts.pruneOlderThanDays === "number")
    ? opts.pruneOlderThanDays
    : 7;
  const pruneCutoffMs = pruneDays > 0 ? (Date.now() - pruneDays * 86400 * 1000) : 0;
  const protectedSet = new Set(
    ((opts && Array.isArray(opts.protectedIds)) ? opts.protectedIds : [])
      .map(id => String(parseInt(id, 10)))
      .filter(s => s && s !== "NaN")
  );

  const cache = readItemCache();
  if (!cache.meta) cache.meta = { lastHotfixDate: "", lastInvalidatedAt: 0, lastReason: "" };

  let pruned = 0;
  const toFetchIds = [];
  const allKeys = Object.keys(cache.items || {});
  const nowMs = Date.now();

  for (const idKey of allKeys) {
    const entry = cache.items[idKey];
    const isProtected = protectedSet.has(idKey);
    const fetchedAt = Number(entry && entry.fetchedAt) || 0;
    const missingName = !(entry && entry.name);

    // Prune unreferenced entries that are old (> pruneDays) or invalid
    if (!isProtected && (missingName || (pruneCutoffMs > 0 && (!fetchedAt || fetchedAt < pruneCutoffMs)))) {
      delete cache.items[idKey];
      pruned++;
      continue;
    }

    const isStale = isCacheEntryStale(entry, cache.meta, nowMs);
    if (forceAll || isStale || !(entry && Array.isArray(entry.tooltipLines) && entry.tooltipLines.length > 0)) {
      const idNum = parseInt(idKey, 10);
      if (idNum && !isNaN(idNum)) {
        toFetchIds.push({ id: idNum, idKey, isProtected });
      } else if (!isProtected) {
        delete cache.items[idKey];
        pruned++;
      }
    }
  }

  let refreshed = 0;
  let failed = 0;
  const CONCURRENCY = 6;
  let cursor = 0;

  async function worker() {
    while (cursor < toFetchIds.length) {
      const task = toFetchIds[cursor++];
      const prevTs = Number((cache.items[task.idKey] && cache.items[task.idKey].fetchedAt) || 0);
      const resolved = await resolveSingleItem(task.id, "", cache, true);
      const newTs = Number((cache.items[task.idKey] && cache.items[task.idKey].fetchedAt) || 0);
      if (resolved && resolved.name && newTs > prevTs) {
        refreshed++;
      } else if (!task.isProtected && !(resolved && resolved.name)) {
        // Dead/removed unreferenced item ID — drop it cleanly
        delete cache.items[task.idKey];
        pruned++;
      } else if (newTs > 0 && newTs === prevTs) {
        failed++;
      } else {
        failed++;
      }
    }
  }

  if (toFetchIds.length > 0) {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, toFetchIds.length) }, () => worker()));
  }

  // Clear stale invalidation marker once everything remaining is freshly resolved
  const remaining = Object.values(cache.items || {});
  const invAt = Number(cache.meta.lastInvalidatedAt || 0);
  if (failed === 0 && invAt > 0) {
    const anyBelowInv = remaining.some(e => (Number(e && e.fetchedAt) || 0) < invAt);
    if (!anyBelowInv) {
      cache.meta.lastInvalidatedAt = 0;
    }
  }

  const parts = [];
  if (refreshed > 0) parts.push(`Refreshed ${refreshed}`);
  if (pruned > 0) parts.push(`Pruned ${pruned} unused`);
  if (failed > 0) parts.push(`${failed} failed`);
  cache.meta.lastReason = parts.length ? parts.join(" · ") : "Cache verified current";

  writeItemCache(cache);
  return {
    ok: true,
    refreshed,
    pruned,
    failed,
    info: getItemCacheInfo()
  };
}

// ==============================================================================
// Live Wowhead Forever Tooltip Resolver (dataEnv=16&locale=0) + Chromium Fetch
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
          let nextUrl = res.headers.location;
          if (!/^https?:\/\//i.test(nextUrl)) {
            try { nextUrl = new URL(nextUrl, urlStr).toString(); } catch (_) {}
          }
          fetchJsonUrl(nextUrl, timeoutMs).then(resolve).catch(reject);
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
  const NAMED = {
    nbsp: " ",
    quot: '"',
    apos: "'",
    lt: "<",
    gt: ">",
    ndash: "–",
    mdash: "—",
    rsquo: "’",
    lsquo: "‘",
    rdquo: "”",
    ldquo: "“",
    hellip: "…",
    times: "×",
    minus: "−",
    middot: "·"
  };
  return String(str || "")
    .replace(/&amp;(#x?[0-9a-f]+;|[a-z]+;)/gi, "&$1")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return (!isNaN(code) && code >= 0 && code <= 0x10ffff) ? String.fromCodePoint(code) : _m;
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return (!isNaN(code) && code >= 0 && code <= 0x10ffff) ? String.fromCodePoint(code) : _m;
    })
    .replace(/&([a-z]+);/gi, (m, name) => {
      const k = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED, k) ? NAMED[k] : m;
    })
    .replace(/&amp;/gi, "&");
}

function parseWowheadTooltipHtml(html, expectedItemName) {
  if (!html) return { ilvl: null, slot: "", stats: [], tooltipLines: [], enchantText: "" };

  let enchantText = "";
  const rawQ2Matches = [...html.matchAll(/<span class="q2">([\s\S]{3,200}?)<\/span>/gi)];
  for (const m of rawQ2Matches) {
    const innerRaw = m[1] || "";
    const hasExplicitMarker = /<!--\s*e\s*-->/i.test(innerRaw) || /Enchanted:/i.test(innerRaw);
    if (!hasExplicitMarker) continue;
    const clean = decodeHtmlEntities(
      innerRaw
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
    ).replace(/^Enchanted:\s*/i, "").trim();
    if (!isPollutedEnchantText(clean)) {
      enchantText = clean;
      break;
    }
  }

  const text = decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, "")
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
  const tooltipLines = [];

  const slotPattern = /^(Head|Neck|Shoulder|Back|Chest|Wrist|Hands|Waist|Legs|Feet|Finger|Trinket|One-Hand|Two-Hand|Main Hand|Off Hand|Held In Off-hand|Ranged|Wand|Shield)$/i;

  for (const line of rawLines) {
    if (expectedItemName && line.toLowerCase() === expectedItemName.toLowerCase()) continue;

    const ilvlMatch = line.match(/Item Level\s+(\d+)/i);
    if (ilvlMatch) {
      ilvl = parseInt(ilvlMatch[1], 10);
      tooltipLines.push({ text: line, kind: "ilvl" });
      continue;
    }

    if (!slot && slotPattern.test(line)) {
      slot = line;
      tooltipLines.push({ text: line, kind: "slot" });
      continue;
    }

    if (/^Sell Price/i.test(line) || /^Durability/i.test(line)) continue;

    if (/^(Binds when|Unique)/i.test(line)) {
      tooltipLines.push({ text: line, kind: "bind" });
      continue;
    }
    if (/^(Cloth|Leather|Mail|Plate|Wand|Staff|Dagger|Sword|Mace|Axe|Polearm|Bow|Crossbow|Gun|Shield)$/i.test(line)) {
      tooltipLines.push({ text: line, kind: "type" });
      continue;
    }
    if (/^\d+\s+Armor$/i.test(line)) {
      tooltipLines.push({ text: line, kind: "armor" });
      continue;
    }
    if (/^(\d+\s*-\s*\d+\s+Damage|Speed\s+\d|\([\d.]+\s+damage per second\))/i.test(line)) {
      tooltipLines.push({ text: line, kind: "damage" });
      continue;
    }
    if (/^(Requires Level|Classes:|Races:)/i.test(line)) {
      tooltipLines.push({ text: line, kind: "req" });
      continue;
    }
    if (/^"[^"]+"$/.test(line)) {
      tooltipLines.push({ text: line, kind: "flavor" });
      continue;
    }

    if (/^(\+\d+|-\d+|Equip:|Use:|Chance on hit:|Set:|\(\d+\)\s*Set:)/i.test(line)) {
      if (!stats.includes(line)) stats.push(line);
      const kind = /^(Equip:|Use:|Chance on hit:)/i.test(line)
        ? "effect"
        : (/Set:/i.test(line) ? "set" : "stat");
      tooltipLines.push({ text: line, kind });
      continue;
    }

    if (enchantText && line.toLowerCase().includes(enchantText.toLowerCase())) {
      continue;
    }
    if (tooltipLines.length < 18 && line.length >= 3 && line.length <= 160) {
      tooltipLines.push({ text: line, kind: "meta" });
    }
  }

  return {
    ilvl,
    slot,
    stats: stats.slice(0, 10),
    tooltipLines: tooltipLines.slice(0, 20),
    enchantText
  };
}

async function resolveSingleItem(itemId, enchantId, cache, forceRefresh = false) {
  const idKey = String(itemId);
  const enchKey = enchantId ? String(enchantId) : "";
  const cachedBase = cache.items[idKey];
  const rawCachedEnch = enchKey ? (KNOWN_ENCHANTS[enchKey] || cache.enchants[enchKey] || "") : "";
  const cachedEnch = (rawCachedEnch && !isPollutedEnchantText(rawCachedEnch)) ? rawCachedEnch : "";
  const stale = isCacheEntryStale(cachedBase, cache.meta);

  if (!forceRefresh && cachedBase && !stale && (!enchKey || cachedEnch)) {
    return {
      id: Number(itemId),
      name: cachedBase.name,
      quality: cachedBase.quality,
      icon: cachedBase.icon || "",
      ilvl: cachedBase.ilvl,
      slot: cachedBase.slot,
      stats: cachedBase.stats || [],
      tooltipLines: cachedBase.tooltipLines || [],
      fetchedAt: cachedBase.fetchedAt || 0,
      stale: false,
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
        tooltipLines: parsed.tooltipLines,
        fetchedAt: Date.now()
      };
      cache.items[idKey] = baseRecord;

      let finalEnch = cachedEnch;
      if (enchKey && parsed.enchantText && !/^Enchant\s*#\d+$/i.test(parsed.enchantText)) {
        finalEnch = parsed.enchantText;
        cache.enchants[enchKey] = parsed.enchantText;
      }

      return {
        id: Number(itemId),
        name: baseRecord.name,
        quality: baseRecord.quality,
        icon: baseRecord.icon,
        ilvl: baseRecord.ilvl,
        slot: baseRecord.slot,
        stats: baseRecord.stats,
        tooltipLines: baseRecord.tooltipLines,
        fetchedAt: baseRecord.fetchedAt,
        stale: false,
        enchantId: enchKey || null,
        enchantText: finalEnch || (enchKey ? `Enchant #${enchKey}` : "")
      };
    }
  } catch (_) {}

  // Graceful stale-while-revalidate fallback if offline / rate-limited
  return {
    id: Number(itemId),
    name: cachedBase ? cachedBase.name : "",
    quality: cachedBase ? cachedBase.quality : 1,
    icon: cachedBase ? (cachedBase.icon || "") : "",
    ilvl: cachedBase ? cachedBase.ilvl : null,
    slot: cachedBase ? cachedBase.slot : "",
    stats: cachedBase ? (cachedBase.stats || []) : [],
    tooltipLines: cachedBase ? (cachedBase.tooltipLines || []) : [],
    fetchedAt: cachedBase ? (cachedBase.fetchedAt || 0) : 0,
    stale: !!(cachedBase && stale),
    enchantId: enchKey || null,
    enchantText: cachedEnch || (enchKey ? `Enchant #${enchKey}` : "")
  };
}

async function resolveItemBatch(entries, forceRefresh = false) {
  const cache = readItemCache();
  const list = Array.isArray(entries) ? entries : [];
  const results = {};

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

  const CONCURRENCY = 6;
  let cursor = 0;
  async function worker() {
    while (cursor < uniqueTasks.length) {
      const task = uniqueTasks[cursor++];
      const resolved = await resolveSingleItem(task.id, task.ench, cache, !!forceRefresh);
      results[task.key] = resolved;
      if (!results[String(task.id)]) results[String(task.id)] = resolved;
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, uniqueTasks.length) }, () => worker()));
  writeItemCache(cache);
  return { ok: true, results, count: uniqueTasks.length };
}

async function getCachedItemEntry(itemId, enchantId = "", fetchIfMissing = true) {
  const id = parseInt(itemId, 10);
  if (!id || isNaN(id)) return { ok: false, error: "Invalid item ID" };
  const ench = enchantId ? String(enchantId).replace(/[^\d]/g, "") : "";
  const cache = readItemCache();
  const cachedBase = cache.items[String(id)];
  const rawCachedEnch = ench ? (KNOWN_ENCHANTS[ench] || cache.enchants[ench] || "") : "";
  const cachedEnch = (rawCachedEnch && !isPollutedEnchantText(rawCachedEnch)) ? rawCachedEnch : "";
  const stale = isCacheEntryStale(cachedBase, cache.meta);

  // Return immediately when cached and has tooltipLines (or caller only wants local lookup)
  if (cachedBase && !stale && (Array.isArray(cachedBase.tooltipLines) && cachedBase.tooltipLines.length > 0)) {
    return {
      ok: true,
      item: {
        id,
        name: cachedBase.name,
        quality: cachedBase.quality,
        icon: cachedBase.icon || "",
        ilvl: cachedBase.ilvl,
        slot: cachedBase.slot,
        stats: cachedBase.stats || [],
        tooltipLines: cachedBase.tooltipLines || [],
        fetchedAt: cachedBase.fetchedAt || 0,
        stale: false,
        enchantId: ench || null,
        enchantText: cachedEnch || (ench ? `Enchant #${ench}` : "")
      }
    };
  }

  if (!fetchIfMissing && cachedBase) {
    return {
      ok: true,
      item: {
        id,
        name: cachedBase.name,
        quality: cachedBase.quality,
        icon: cachedBase.icon || "",
        ilvl: cachedBase.ilvl,
        slot: cachedBase.slot,
        stats: cachedBase.stats || [],
        tooltipLines: cachedBase.tooltipLines || [],
        fetchedAt: cachedBase.fetchedAt || 0,
        stale,
        enchantId: ench || null,
        enchantText: cachedEnch || (ench ? `Enchant #${ench}` : "")
      }
    };
  }

  const resolved = await resolveSingleItem(id, ench, cache, !cachedBase || stale || !(cachedBase.tooltipLines && cachedBase.tooltipLines.length));
  if (resolved && resolved.name) writeItemCache(cache);
  return { ok: !!(resolved && resolved.name), item: resolved };
}

// ==============================================================================
// Chromium Network Fetch + Hidden Offscreen Fallback (JS-Rendered Sites!)
// ==============================================================================
function fetchTextUrl(urlStr, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlStr,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/json,*/*"
        }
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          let nextUrl = res.headers.location;
          if (!/^https?:\/\//i.test(nextUrl)) {
            try {
              nextUrl = new URL(nextUrl, urlStr).toString();
            } catch (_) {
              nextUrl = "https://www.wowhead.com" + nextUrl;
            }
          }
          fetchTextUrl(nextUrl, timeoutMs).then(resolve).catch(reject);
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
        res.on("end", () => resolve(body));
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error("Timeout")));
    req.on("error", reject);
  });
}

async function fetchTextChromium(urlStr, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const ses = session.fromPartition(SESSION_PARTITION);
    const fetchFn = (ses && typeof ses.fetch === "function")
      ? ses.fetch.bind(ses)
      : (net && typeof net.fetch === "function" ? net.fetch.bind(net) : null);
    if (!fetchFn) {
      return { body: await fetchTextUrl(urlStr, timeoutMs), finalUrl: urlStr };
    }
    const res = await fetchFn(urlStr, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9"
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text();
    return { body, finalUrl: res.url || urlStr };
  } catch (err) {
    // Fallback to direct Node https only if Chromium fetch isn't available or threw non-HTTP error
    if (err && /HTTP\s+\d+/.test(String(err.message || ""))) throw err;
    const body = await fetchTextUrl(urlStr, timeoutMs);
    return { body, finalUrl: urlStr };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRenderedWithOffscreenWindow(urlStr, timeoutMs = 13000) {
  let win = null;
  let timer = null;
  try {
    win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 800,
      webPreferences: {
        partition: SESSION_PARTITION,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

    const loadPromise = new Promise((resolve, reject) => {
      let settled = false;
      const done = (fn, val) => {
        if (settled) return;
        settled = true;
        fn(val);
      };
      timer = setTimeout(() => done(reject, new Error("Offscreen render timeout")), timeoutMs);
      win.webContents.once("did-finish-load", () => {
        setTimeout(() => done(resolve, true), 1200);
      });
      win.webContents.on("did-fail-load", (_e, code, desc, _url, isMainFrame) => {
        if (!isMainFrame || code === -3 || code === -20) return; // ignore subframe/adblock cancels
        done(reject, new Error(`Load failed (${code}): ${desc || ""}`));
      });
      win.loadURL(urlStr).catch(err => done(reject, err));
    });

    await loadPromise;
    if (win.isDestroyed()) throw new Error("Offscreen window closed");
    const finalUrl = win.webContents.getURL() || urlStr;
    const extracted = await win.webContents.executeJavaScript(`(() => {
      const root = document.querySelector('main, article') || document.body;
      const text = (root ? root.innerText : '').replace(/\\r/g, '');
      const links = [...document.querySelectorAll('a[href]')].slice(0, 120).map(a => a.getAttribute('href') || '');
      return { text: text.slice(0, 80000), html: (root ? root.innerHTML : '').slice(0, 120000), links };
    })()`);
    return {
      text: (extracted && extracted.text) || "",
      html: (extracted && extracted.html) || "",
      links: (extracted && extracted.links) || [],
      finalUrl
    };
  } finally {
    if (timer) clearTimeout(timer);
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch (_) {}
    }
  }
}

// ==============================================================================
// Patchless Delta Raid Guides Engine & Structured Hotfix Digest (v1.20.0)
// • Supports targeted wowhub-raid-delta JSON merges + legacy full JSON payloads
// • Categorizes live hotfix lines & maps directly to boss IDs (bd_*, hs_*, ony_*)
// • Auto-snapshots raid-guides-custom.bak.json before every merge (1-click Undo)
// • Preserves untouched bosses, kill checkboxes & personal guild strat notes
// ==============================================================================
const RAID_BOSS_MATCH_RULES = [
  // Barrow Deeps (8)
  { raidKey: "barrow", bossId: "bd_chillhowl", label: "1. Chillhowl", re: /\b(chillhowl|snowdrift|rime slam|frigid squall|stalagmite upheaval|furious smash|snowlder toss)\b/i },
  { raidKey: "barrow", bossId: "bd_tangleclaw", label: "2. Elder Tangleclaw", re: /\b(elder tangleclaw|tangleclaw|crushing waters|totemic resurgence|raging rumblers?)\b/i },
  { raidKey: "barrow", bossId: "bd_khalith", label: "3. Khalith the Dreadspinner", re: /\b(khalith|dreadspinner|broodweaver arrax|\barrax\b|ruinous blight|dreadful pierce|coiled gallows)\b/i },
  { raidKey: "barrow", bossId: "bd_well", label: "4. Well of Sorrow", re: /\b(well of sorrow|corrupted tears?|merciless flood|power overwhelming|violent swell|hydraulic press)\b/i },
  { raidKey: "barrow", bossId: "bd_amethrax", label: "5. Amethrax", re: /\b(amethrax|jagged wounds|unstable amethyst|crystal breaker|geode pulse|amethyst expulsion)\b/i },
  { raidKey: "barrow", bossId: "bd_ravus", label: "6. Ravus and Darlissa", re: /\b(ravus|darlissa|\bravish\b|passion nova|out with a bang)\b/i },
  { raidKey: "barrow", bossId: "bd_dellynar", label: "7. Del'lynar Songwood", re: /\b(del'?lynar|songwood|ru?inic tempest|arcane orb|inexorable advance)\b/i },
  { raidKey: "barrow", bossId: "bd_sonya", label: "8. Sonya Darkhallow", re: /\b(sonya darkhallow|darkhallow|seat of the raven|cache of the wardens|avatar of vengeance|fan of knives|deepening shadows)\b/i },
  // Hyjal Summit (13)
  { raidKey: "hyjal", bossId: "hs_bandalar", label: "1. Bandalar", re: /\b(bandalar|thorns aura|heaven'?s wrath|wild slash)\b/i },
  { raidKey: "hyjal", bossId: "hs_gloomlurker", label: "2. Old Gloomlurker", re: /\b(old gloomlurker|gloomlurker|mournful blow|gruesome wail|mist-forgotten horrors?|renewing fog|writhing agony)\b/i },
  { raidKey: "hyjal", bossId: "hs_gharalis", label: "3. Gharalis the Abyssal", re: /\b(gharalis|boiling scream|reeking miasma|vicious bite|piercing wail|rotting spit)\b/i },
  { raidKey: "hyjal", bossId: "hs_kathris", label: "4. Kathris the Haunted", re: /\b(kathris|fragmented souls?|tortured mind|soul rip|shrouding bolt)\b/i },
  { raidKey: "hyjal", bossId: "hs_anara", label: "5. Anara Chillwind", re: /\b(anara chillwind|\banara\b|lunar mark|umbral mark|lunar bombardment|starfall|singularity|lunar cascade)\b/i },
  { raidKey: "hyjal", bossId: "hs_minderel", label: "6. Elder Minderel", re: /\b(elder minderel|minderel|ala'?ro|lucent beam|\benfeeble\b|druid of the claw)\b/i },
  { raidKey: "hyjal", bossId: "hs_stillwind", label: "7. Tracker Stillwind", re: /\b(tracker stillwind|stillwind|serrated barb|biting chill|howling wind)\b/i },
  { raidKey: "hyjal", bossId: "hs_decay", label: "8. Ancient of Decay", re: /\b(ancient of decay|\bmycosis\b|spore explosion|breath of decay|putrefaction)\b/i },
  { raidKey: "hyjal", bossId: "hs_battalion", label: "9. Time-Lost Battalion", re: /\b(time-lost battalion|prismatic aegis|boulder toss|basaltus|astraea|phasic rend|avalanche wave|fel kindling)\b/i },
  { raidKey: "hyjal", bossId: "hs_sylvestris", label: "10. Sylvestris Dusksong", re: /\b(sylvestris|dusksong|stormwraith|\bruination\b|storm leap|elune'?s grace)\b/i },
  { raidKey: "hyjal", bossId: "hs_council", label: "11. Council of Thorns", re: /\b(council of thorns|sendariel|starsong|\bbaelin\b|\bmave\b)\b/i },
  { raidKey: "hyjal", bossId: "hs_nythus", label: "12. Nythus the Dreambound", re: /\b(nythus|dreambound|rootbound agony|emerald lightning|crushing brambles|crushing embrace|unstable dream|emerald stasis)\b/i },
  { raidKey: "hyjal", bossId: "hs_wildking", label: "13. The Wild King", re: /\b(wild king|valdrus blackthorne|wild spirits?|dreamfall|dire laceration|silken tombs?|assimilation|savage slam|dreadful screech|malignancy|convoke the spirits)\b/i },
  // Onyxia's Lair (3 phases)
  { raidKey: "onyxia", bossId: "ony_p1", label: "Phase 1 — Ground", re: /\b(onyxia'?s lair|\bonyxia\b.*(health|hp|flame breath|tail sweep|wing buffet|phase 1))\b/i },
  { raidKey: "onyxia", bossId: "ony_p2", label: "Phase 2 — Airborne", re: /\b(onyxian lair guards?|onyxian whelps?|deep breath|phase 2)\b/i },
  { raidKey: "onyxia", bossId: "ony_p3", label: "Phase 3 — Landing", re: /\b(bellowing roar|lava cracks?|phase 3)\b/i }
];

function matchHotfixTextToBoss(text, activeRaidHint = "") {
  const s = String(text || "");
  if (!s) return { raidKey: "", bossId: "", bossLabel: "", isTrash: false };

  // Prefer explicit boss match first
  for (const r of RAID_BOSS_MATCH_RULES) {
    if (r.re.test(s)) {
      if (r.bossId.startsWith("ony_")) {
        return { raidKey: "onyxia", bossId: r.bossId, bossLabel: r.label, isTrash: false };
      }
      return { raidKey: r.raidKey, bossId: r.bossId, bossLabel: r.label, isTrash: false };
    }
  }

  // Fallback raid-level match (trash, new raid drops, NPCs)
  const low = s.toLowerCase();
  const hLow = String(activeRaidHint || "").toLowerCase();
  if (/\b(barrow deeps|crystal revenants?|blackmaw totemics?|legashi satyrs?|hungering felhounds?|umbrinoth|ravenlock)\b/.test(low) || hLow.includes("barrow")) {
    return { raidKey: "barrow", bossId: "", bossLabel: "Barrow Deeps (General)", isTrash: true };
  }
  if (/\b(hyjal summit|underdusk frenzies?|jereman|snow giants?)\b/.test(low) || hLow.includes("hyjal")) {
    return { raidKey: "hyjal", bossId: "", bossLabel: "Hyjal Summit (General)", isTrash: true };
  }
  if (/\b(onyxia|drakefire amulet)\b/.test(low) || hLow.includes("onyxia")) {
    return { raidKey: "onyxia", bossId: "ony_p1", bossLabel: "Onyxia's Lair (General)", isTrash: true };
  }
  return { raidKey: "", bossId: "", bossLabel: "", isTrash: false };
}

function normTipKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readJsonFileSafe(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch (_) {}
  return null;
}

function loadRaidGuidesData() {
  const bundled = readJsonFileSafe(BUNDLED_RAID_GUIDES_FILE);
  const custom = readJsonFileSafe(CUSTOM_RAID_GUIDES_FILE);

  if (custom && custom.raids && (!bundled || (Number(custom.updatedAt) || 0) >= (Number(bundled.updatedAt) || 0))) {
    return { ok: true, isCustom: true, hasBackup: fs.existsSync(CUSTOM_RAID_GUIDES_BACKUP_FILE), guides: custom };
  }
  if (bundled && bundled.raids) {
    return { ok: true, isCustom: false, hasBackup: fs.existsSync(CUSTOM_RAID_GUIDES_BACKUP_FILE), guides: bundled };
  }
  return { ok: false, error: "Bundled raid-guides.json not found." };
}

function getRaidGuidesStatus() {
  const loaded = loadRaidGuidesData();
  const bak = readJsonFileSafe(CUSTOM_RAID_GUIDES_BACKUP_FILE);
  return {
    ok: !!(loaded && loaded.ok),
    isCustom: !!(loaded && loaded.isCustom),
    hasBackup: !!(bak && bak.raids),
    hotfixDate: (loaded && loaded.guides && loaded.guides.hotfixDate) || "",
    hotfixLabel: (loaded && loaded.guides && loaded.guides.hotfixLabel) || "",
    updatedAt: Number((loaded && loaded.guides && loaded.guides.updatedAt) || 0),
    mergeHistory: (loaded && loaded.guides && Array.isArray(loaded.guides.mergeHistory))
      ? loaded.guides.mergeHistory.slice(0, 10)
      : [],
    backupMeta: bak && bak.raids
      ? { hotfixDate: bak.hotfixDate || "", hotfixLabel: bak.hotfixLabel || "", updatedAt: Number(bak.updatedAt || 0) }
      : null
  };
}

function backupCurrentCustomGuides() {
  try {
    if (fs.existsSync(CUSTOM_RAID_GUIDES_FILE)) {
      fs.copyFileSync(CUSTOM_RAID_GUIDES_FILE, CUSTOM_RAID_GUIDES_BACKUP_FILE);
      return true;
    }
    // If no custom file existed yet, snapshot bundled so Undo can revert cleanly
    if (fs.existsSync(BUNDLED_RAID_GUIDES_FILE)) {
      fs.copyFileSync(BUNDLED_RAID_GUIDES_FILE, CUSTOM_RAID_GUIDES_BACKUP_FILE);
      return true;
    }
  } catch (_) {}
  return false;
}

function preserveExistingBossNotes(targetRaids, prevRaids) {
  if (!targetRaids || !prevRaids) return;
  for (const rKey of ["barrow", "hyjal", "onyxia"]) {
    const prevBosses = (prevRaids[rKey] && Array.isArray(prevRaids[rKey].bosses)) ? prevRaids[rKey].bosses : [];
    const nextBosses = (targetRaids[rKey] && Array.isArray(targetRaids[rKey].bosses)) ? targetRaids[rKey].bosses : [];
    const prevNoteMap = new Map();
    prevBosses.forEach(b => {
      if (b && b.id && b.guildNote) prevNoteMap.set(b.id, b.guildNote);
    });
    nextBosses.forEach(b => {
      if (b && b.id && !b.guildNote && prevNoteMap.has(b.id)) {
        b.guildNote = prevNoteMap.get(b.id);
      }
    });
  }
}

function saveCustomRaidGuides(payload) {
  if (!payload || typeof payload !== "object" || !payload.raids || typeof payload.raids !== "object") {
    return { ok: false, error: "Invalid raid guides payload (missing raids object)." };
  }
  const required = ["barrow", "hyjal", "onyxia"];
  for (const key of required) {
    if (!payload.raids[key] || !Array.isArray(payload.raids[key].bosses)) {
      return { ok: false, error: `Invalid raid guides payload: missing raids.${key}.bosses array.` };
    }
  }
  const curLoaded = loadRaidGuidesData();
  const prevGuides = (curLoaded && curLoaded.guides) || null;
  if (prevGuides && prevGuides.raids) preserveExistingBossNotes(payload.raids, prevGuides.raids);

  const prevHistory = (prevGuides && Array.isArray(prevGuides.mergeHistory)) ? prevGuides.mergeHistory : [];
  const nextDate = String(payload.hotfixDate || new Date().toISOString().slice(0, 10)).trim();
  const nextLabel = String(payload.hotfixLabel || "Full Guide Update").trim();

  backupCurrentCustomGuides();
  const toSave = {
    schemaVersion: 2,
    hotfixDate: nextDate,
    hotfixLabel: nextLabel,
    updatedAt: Date.now(),
    sourceNote: String(payload.sourceNote || "Updated via Patchless Guide Updater").trim(),
    mergeHistory: [
      { at: Date.now(), kind: "full", hotfixDate: nextDate, hotfixLabel: nextLabel, summary: "Applied full raid-guides JSON" },
      ...prevHistory
    ].slice(0, 10),
    raids: payload.raids
  };
  const tmp = CUSTOM_RAID_GUIDES_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(toSave, null, 2), "utf-8");
  fs.renameSync(tmp, CUSTOM_RAID_GUIDES_FILE);
  return { ok: true, isCustom: true, hasBackup: true, guides: toSave };
}

function mergeRaidGuidesDelta(deltaPayload) {
  if (!deltaPayload || typeof deltaPayload !== "object") {
    return { ok: false, error: "Invalid delta payload." };
  }
  const curLoaded = loadRaidGuidesData();
  if (!curLoaded || !curLoaded.ok || !curLoaded.guides || !curLoaded.guides.raids) {
    return { ok: false, error: "Could not load base raid-guides.json." };
  }

  const base = JSON.parse(JSON.stringify(curLoaded.guides));
  const raidsPatch = deltaPayload.raids || {};
  const changeLog = [];

  // Normalize boss patches passed as either:
  //  A) raids: { barrow: { desc, appendDesc, subtitle, bosses: [...] | { bd_well: {...} } } }
  //  B) bosses: { bd_well: {...} } or bosses: [{ id: "bd_well", ... }]
  //  C) directEntries: [{ raidKey, bossId, text, date, source }] (from Live Hotfix Digest!)
  function applyBossPatch(rKey, bPatch) {
    if (!rKey || !base.raids[rKey] || !bPatch || typeof bPatch !== "object") return;
    const list = base.raids[rKey].bosses || [];
    let target = null;
    if (bPatch.id) {
      target = list.find(b => b.id === bPatch.id);
    }
    if (!target && bPatch.name) {
      const nLow = String(bPatch.name).replace(/^\d+\.\s*/, "").toLowerCase().trim();
      target = list.find(b => String(b.name || "").replace(/^\d+\.\s*/, "").toLowerCase().trim() === nLow);
    }
    if (!target) {
      // Allow fuzzy match via rule matcher
      const hint = matchHotfixTextToBoss(`${bPatch.id || ""} ${bPatch.name || ""}`, rKey);
      if (hint.bossId) target = list.find(b => b.id === hint.bossId);
    }
    if (!target) {
      changeLog.push({ raidKey: rKey, bossId: bPatch.id || "?", bossName: bPatch.name || bPatch.id || "Unknown", field: "skipped", detail: "Boss ID not found in base guide" });
      return;
    }

    const touchFields = ["tag", "holy", "danger", "trash", "wing", "status", "guideUrl", "guideLabel", "consumes", "name"];
    for (const f of touchFields) {
      if (bPatch[f] !== undefined && String(bPatch[f]).trim() !== "" && String(bPatch[f]) !== String(target[f] || "")) {
        const oldVal = target[f] || "";
        target[f] = String(bPatch[f]).trim();
        changeLog.push({ raidKey: rKey, bossId: target.id, bossName: target.name, field: f, before: String(oldVal), after: target[f] });
      }
    }

    // Preserve guildNote unless explicitly supplied
    if (typeof bPatch.guildNote === "string" && bPatch.guildNote.trim()) {
      target.guildNote = bPatch.guildNote.trim();
    }

    // Raid tips: replace only if replaceTips === true; otherwise idempotently append deduped lines!
    if (!Array.isArray(target.raidTips)) target.raidTips = [];
    if (bPatch.replaceTips === true && Array.isArray(bPatch.raidTips)) {
      const cleanTips = bPatch.raidTips.map(x => String(x || "").trim()).filter(Boolean);
      if (cleanTips.length) {
        target.raidTips = cleanTips;
        changeLog.push({ raidKey: rKey, bossId: target.id, bossName: target.name, field: "raidTips", detail: `Replaced with ${cleanTips.length} tip(s)` });
      }
    } else {
      const existingKeys = new Set(target.raidTips.map(normTipKey));
      const toAdd = [
        ...(Array.isArray(bPatch.appendTips) ? bPatch.appendTips : []),
        ...(Array.isArray(bPatch.raidTips) ? bPatch.raidTips : [])
      ].map(x => String(x || "").trim()).filter(Boolean);
      for (const tip of toAdd) {
        const tk = normTipKey(tip);
        if (!tk || existingKeys.has(tk)) continue;
        // Skip near-exact substring duplicates already documented
        const alreadyCovered = [...existingKeys].some(ek => ek.length >= 25 && (ek.includes(tk) || (tk.length >= 25 && tk.includes(ek))));
        if (alreadyCovered) continue;
        existingKeys.add(tk);
        // Put newest hotfix tips right at the top!
        if (/hotfix|dec\s+\d+|jan\s+\d+|fixed|reduced|increased/i.test(tip)) {
          target.raidTips.unshift(tip);
        } else {
          target.raidTips.push(tip);
        }
        changeLog.push({ raidKey: rKey, bossId: target.id, bossName: target.name, field: "raidTips+", after: tip });
      }
    }
  }

  // Path A: raids.{barrow|hyjal|onyxia}
  for (const rKey of ["barrow", "hyjal", "onyxia"]) {
    const rp = raidsPatch[rKey];
    if (!rp || typeof rp !== "object") continue;
    const baseRaid = base.raids[rKey];
    if (rp.subtitle && String(rp.subtitle).trim() !== String(baseRaid.subtitle || "")) {
      const before = baseRaid.subtitle || "";
      baseRaid.subtitle = String(rp.subtitle).trim();
      changeLog.push({ raidKey: rKey, bossId: "", bossName: baseRaid.name, field: "subtitle", before, after: baseRaid.subtitle });
    }
    if (rp.desc && String(rp.desc).trim() !== String(baseRaid.desc || "")) {
      const before = baseRaid.desc || "";
      baseRaid.desc = String(rp.desc).trim();
      changeLog.push({ raidKey: rKey, bossId: "", bossName: baseRaid.name, field: "desc", before, after: baseRaid.desc });
    }
    if (rp.appendDesc) {
      const extras = Array.isArray(rp.appendDesc) ? rp.appendDesc : [rp.appendDesc];
      for (const ex of extras) {
        const clean = String(ex || "").trim();
        if (!clean) continue;
        if (!normTipKey(baseRaid.desc || "").includes(normTipKey(clean))) {
          baseRaid.desc = `${(baseRaid.desc || "").trim()} ${clean}`.trim();
          changeLog.push({ raidKey: rKey, bossId: "", bossName: baseRaid.name, field: "desc+", after: clean });
        }
      }
    }
    if (Array.isArray(rp.bosses)) {
      rp.bosses.forEach(bp => applyBossPatch(rKey, bp));
    } else if (rp.bosses && typeof rp.bosses === "object") {
      Object.entries(rp.bosses).forEach(([bid, bp]) => applyBossPatch(rKey, { id: bid, ...(bp || {}) }));
    }
  }

  // Path B: flat deltaPayload.bosses map/array
  if (deltaPayload.bosses) {
    const arr = Array.isArray(deltaPayload.bosses)
      ? deltaPayload.bosses
      : Object.entries(deltaPayload.bosses).map(([id, obj]) => ({ id, ...(obj || {}) }));
    arr.forEach(bp => {
      const bid = String(bp.id || "");
      let rKey = bp.raidKey || (bid.startsWith("bd_") ? "barrow" : bid.startsWith("hs_") ? "hyjal" : bid.startsWith("ony_") ? "onyxia" : "");
      if (!rKey) {
        const m = matchHotfixTextToBoss(`${bid} ${bp.name || ""}`);
        rKey = m.raidKey;
      }
      if (rKey) applyBossPatch(rKey, bp);
    });
  }

  // Path C: directEntries from Live Hotfix Digest checkboxes!
  if (Array.isArray(deltaPayload.directEntries)) {
    for (const ent of deltaPayload.directEntries) {
      if (!ent || !ent.text) continue;
      const cleanTxt = String(ent.text).trim();
      const dateTag = ent.date ? `[${ent.date}] ` : "";
      const prefixed = /^(dec|jan|feb|mar|\[\d{4}-)/i.test(cleanTxt) ? cleanTxt : `${dateTag}${cleanTxt}`;
      const rKey = ent.raidKey || matchHotfixTextToBoss(cleanTxt).raidKey;
      if (!rKey || !base.raids[rKey]) continue;
      if (ent.bossId) {
        applyBossPatch(rKey, { id: ent.bossId, appendTips: [prefixed] });
      } else {
        const baseRaid = base.raids[rKey];
        if (!normTipKey(baseRaid.desc || "").includes(normTipKey(cleanTxt))) {
          baseRaid.desc = `${(baseRaid.desc || "").trim()} ${prefixed}`.trim();
          changeLog.push({ raidKey: rKey, bossId: "", bossName: baseRaid.name, field: "desc+", after: prefixed });
        }
      }
    }
  }

  const realChanges = changeLog.filter(c => c.field !== "skipped");
  const nextDate = String(deltaPayload.hotfixDate || base.hotfixDate || new Date().toISOString().slice(0, 10)).trim();
  const effectiveDate = nextDate > (base.hotfixDate || "") ? nextDate : (base.hotfixDate || nextDate);
  const nextLabel = String(deltaPayload.hotfixLabel || (effectiveDate !== base.hotfixDate ? `Hotfix Delta (${effectiveDate})` : base.hotfixLabel)).trim();

  if (realChanges.length === 0 && !deltaPayload.forceStamp) {
    return {
      ok: true,
      noOp: true,
      changeLog,
      guides: base,
      isCustom: !!curLoaded.isCustom,
      hasBackup: fs.existsSync(CUSTOM_RAID_GUIDES_BACKUP_FILE)
    };
  }

  backupCurrentCustomGuides();
  const prevHistory = Array.isArray(base.mergeHistory) ? base.mergeHistory : [];
  const touchedBosses = [...new Set(realChanges.map(c => c.bossName).filter(Boolean))];
  base.schemaVersion = 2;
  base.hotfixDate = effectiveDate;
  base.hotfixLabel = nextLabel;
  base.updatedAt = Date.now();
  base.sourceNote = String(deltaPayload.sourceNote || `Delta merged (${realChanges.length} change${realChanges.length === 1 ? "" : "s"})`).trim();
  base.mergeHistory = [
    {
      at: Date.now(),
      kind: "delta",
      hotfixDate: effectiveDate,
      hotfixLabel: nextLabel,
      changeCount: realChanges.length,
      summary: touchedBosses.slice(0, 5).join(", ") + (touchedBosses.length > 5 ? ` +${touchedBosses.length - 5} more` : ""),
      changes: realChanges.slice(0, 20)
    },
    ...prevHistory
  ].slice(0, 10);

  const tmp = CUSTOM_RAID_GUIDES_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(base, null, 2), "utf-8");
  fs.renameSync(tmp, CUSTOM_RAID_GUIDES_FILE);

  return {
    ok: true,
    isCustom: true,
    hasBackup: true,
    changeLog: realChanges,
    guides: base
  };
}

function undoLastRaidGuideMerge() {
  if (!fs.existsSync(CUSTOM_RAID_GUIDES_BACKUP_FILE)) {
    return { ok: false, error: "No backup snapshot available to restore." };
  }
  const bak = readJsonFileSafe(CUSTOM_RAID_GUIDES_BACKUP_FILE);
  if (!bak || !bak.raids) {
    return { ok: false, error: "Backup snapshot is empty or invalid." };
  }
  bak.updatedAt = Date.now();
  const tmp = CUSTOM_RAID_GUIDES_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(bak, null, 2), "utf-8");
  fs.renameSync(tmp, CUSTOM_RAID_GUIDES_FILE);
  try { fs.unlinkSync(CUSTOM_RAID_GUIDES_BACKUP_FILE); } catch (_) {}
  return { ok: true, isCustom: true, hasBackup: false, guides: bak };
}

const MONTH_MAP = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12
};

function parseMonthDayYearToIso(monthName, dayStr, yearStr) {
  const m = MONTH_MAP[String(monthName || "").toLowerCase()];
  const d = parseInt(dayStr, 10);
  const y = parseInt(yearStr, 10);
  if (!m || !d || d < 1 || d > 31 || !y || y < 2026 || y > 2035) return "";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function getMaxAllowedIsoDate() {
  const d = new Date(Date.now() + 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function stripNonContentHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
}

function htmlToCleanLines(html) {
  const stripped = stripNonContentHtml(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h1|h2|h3|h4|div|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(stripped)
    .split("\n")
    .map(l => l.replace(/\s+/g, " ").trim())
    .filter(l => l.length >= 2);
}

function extractBestDateFromContent(html, text, links = []) {
  const maxIso = getMaxAllowedIsoDate();
  let bestIso = "";
  let bestPretty = "";
  const consider = (iso, pretty) => {
    if (!iso || iso < "2026-10-01" || iso > maxIso) return;
    if (iso > bestIso) {
      bestIso = iso;
      bestPretty = pretty || iso;
    }
  };

  const slugSource = [String(html || ""), ...(links || [])].join(" ");
  for (const m of slugSource.matchAll(/hotfix-(\d{4}-\d{2}-\d{2})/gi)) {
    consider(m[1], m[1]);
  }
  for (const m of slugSource.matchAll(/\b(202\d-\d{2}-\d{2})\b/g)) {
    consider(m[1], m[1]);
  }

  const visible = String(text || "") || htmlToCleanLines(html).join("\n");
  for (const m of visible.matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(202\d)\b/gi)) {
    const iso = parseMonthDayYearToIso(m[1], m[2], m[3]);
    consider(iso, `${m[1]} ${m[2]}, ${m[3]}`);
  }
  for (const m of visible.matchAll(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(202\d)\b/gi)) {
    const iso = parseMonthDayYearToIso(m[2], m[1], m[3]);
    consider(iso, `${m[1]} ${m[2]} ${m[3]}`);
  }

  return { bestIso, bestPretty };
}

function classifyHotfixCategory(ln, raidMatch) {
  if (raidMatch && raidMatch.raidKey) return "raid";
  const low = String(ln || "").toLowerCase();
  if (/\b(raid|boss|barrow|hyjal|onyxia|enrage|trash|encounter|cache of the wardens)\b/.test(low)) return "raid";
  if (/\b(warrior|priest|rogue|mage|warlock|hunter|paladin|shaman|druid|talent|pyroblast|arcane blast|arcane wrath|mutilate|hemorrhage|shadow weaving|mind flay|holy shock|frostbolt|winter's chill|sunder armor|expose armor)\b/.test(low)) return "class";
  if (/\b(herb|lotus|alchemy|blacksmithing|enchanting|engineering|leatherworking|cooking|tailoring|potion|elixir|flask|recipe|formula|dreamless sleep)\b/.test(low)) return "profession";
  if (/\b(item level|epic|trinket|weapon|armor|armplates|bindings|belt|spaulders|girdle|war horn|gauntlets|handguards|breastplate|sword|polearm|mace|staff|ring|amulet|drops?)\b/.test(low)) return "item";
  return "general";
}

function extractStructuredHotfixDigest(lines, sourceName, sourceUrl, fallbackDate = "", maxItems = 26) {
  const skipRe = /^(patch notes|changes|talents|builds|spells|legacy|professions|races|dungeons|raids|items|sets|quests|bis|transmog|map|guides|addon|menu|search|sign in|log in|latest update|read this update|all patch notes|cookie|privacy|copyright|©|found in the game|blue posts|table of contents|share|reply)/i;
  const clientNoiseRe = /(\bprefer tcp\b|\budp connections\b|\bnetwork option\b|\blogin screen\b|\bbattle\.net app\b|\bpatcher\b|\bclient adds the text\b|streamer mode)/i;
  const dateHeadingRe = /^(?:WoW:\s*Forever\s+Hotfixes\s*[-–]\s*)?(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s*(202\d)/i;
  const stubHeaderRe = /^changed\s+(weapons|armor|consumables|spells|items|quests|dungeons|raids|classes|talents|professions|other items|mounts|pets|zones|npcs)\b/i;

  const entries = [];
  const seen = new Set();
  const maxIso = getMaxAllowedIsoDate();
  let curDate = fallbackDate || "";
  let curRaidHint = "";

  for (let i = 0; i < Math.min(lines.length, 420); i++) {
    const ln = decodeHtmlEntities(lines[i]).replace(/\s+/g, " ").trim();
    if (!ln || ln.length < 3) continue;

    // Track active section date header
    const dm = ln.match(dateHeadingRe);
    if (dm && ln.length < 85) {
      const iso = parseMonthDayYearToIso(dm[1], dm[2], dm[3]);
      if (iso && iso >= "2026-11-01" && iso <= maxIso) curDate = iso;
      continue;
    }

    // Track active raid section heading
    if (/^(the\s+)?barrow\s+deeps$/i.test(ln)) { curRaidHint = "barrow"; continue; }
    if (/^hyjal\s+summit$/i.test(ln)) { curRaidHint = "hyjal"; continue; }
    if (/^onyxia'?s\s+lair$/i.test(ln)) { curRaidHint = "onyxia"; continue; }
    if (/^(classes|npcs|quests|items|professions|feast of winter veil|camping|dungeons|pv[pe]|battlegrounds|world)$/i.test(ln)) {
      curRaidHint = "";
      continue;
    }

    if (ln.length < 22 || ln.length > 260) continue;
    if (skipRe.test(ln) || clientNoiseRe.test(ln)) continue;
    if (/^(hotfix|build\s+1\.60|ptr build)/i.test(ln)) continue;
    if (stubHeaderRe.test(ln) && ln.length < 60 && !/\d|%|→/.test(ln)) continue;

    const k = normTipKey(ln);
    if (!k || k.length < 12 || seen.has(k)) continue;
    const isRelevant = /\b(raid|boss|barrow|hyjal|onyxia|health|damage|melee|healing|cooldown|spell|weapon|armor|trinket|potion|elixir|flask|nerf|buff|reduced|increased|fixed|hotfix|enrage|drop|loot|herb|lotus|epic|item level|casting|clearcasting|power overwhelming|underdusk|cache of the wardens|seat of the raven|warrior|priest|rogue|mage|warlock|hunter|paladin|shaman|druid)\b|\d+%|→|−/i.test(ln);
    if (!isRelevant) continue;

    seen.add(k);
    const rm = matchHotfixTextToBoss(ln, curRaidHint);
    const category = classifyHotfixCategory(ln, rm);
    entries.push({
      text: ln,
      category,
      date: curDate || fallbackDate || "",
      source: sourceName,
      url: sourceUrl,
      raidKey: rm.raidKey || "",
      bossId: rm.bossId || "",
      bossLabel: rm.bossLabel || "",
      isTrash: !!rm.isTrash
    });
    if (entries.length >= maxItems) break;
  }

  // Prioritize raid/boss matches first so boss alerts never get truncated
  entries.sort((a, b) => {
    const aScore = (a.bossId ? 3 : (a.raidKey ? 2 : (a.category === "class" ? 1 : 0)));
    const bScore = (b.bossId ? 3 : (b.raidKey ? 2 : (b.category === "class" ? 1 : 0)));
    if (b.date !== a.date && b.date && a.date) return b.date.localeCompare(a.date);
    return bScore - aScore;
  });
  return entries.slice(0, maxItems);
}

function extractHotfixDigest(lines, maxItems = 5) {
  return extractStructuredHotfixDigest(lines, "", "", "", maxItems).map(e => e.text);
}

async function fetchSourceResilient(urls, validatorFn) {
  let lastError = "Unreachable";
  for (const url of urls) {
    try {
      const { body, finalUrl } = await fetchTextChromium(url, 9000);
      const lines = htmlToCleanLines(body);
      const parsed = validatorFn(body, lines.join("\n"), [], finalUrl, lines);
      if (parsed) return { ok: true, method: "chromium-fetch", url: finalUrl, ...parsed };
      lastError = "No matching date found in response (JS shell?)";
    } catch (err) {
      lastError = err.message || String(err);
    }

    try {
      const ren = await fetchRenderedWithOffscreenWindow(url, 12000);
      const lines = ren.text.split("\n").map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
      const parsed = validatorFn(ren.html, ren.text, ren.links, ren.finalUrl, lines);
      if (parsed) return { ok: true, method: "offscreen-render", url: ren.finalUrl, ...parsed };
      lastError = "Page loaded, no update marker found";
    } catch (err) {
      lastError = err.message || lastError;
    }
  }
  return { ok: false, error: lastError };
}

async function checkLatestRaidHotfixes() {
  const loaded = loadRaidGuidesData();
  const currentGuideDate = (loaded && loaded.ok && loaded.guides && loaded.guides.hotfixDate) || "2026-12-17";
  const foundCandidates = [];
  const sources = [];
  const sourcesChecked = [];
  const mergedStructured = [];
  const seenStructKeys = new Set();

  function addStructured(arr) {
    for (const e of (arr || [])) {
      const k = normTipKey(e.text);
      if (!k || seenStructKeys.has(k)) continue;
      seenStructKeys.add(k);
      mergedStructured.push(e);
    }
  }

  // Source 1: ForeverChanges Patch Notes
  const fcRes = await fetchSourceResilient(
    ["https://foreverchanges.pro/patch-notes", "https://foreverchanges.pro/"],
    (html, text, links, finalUrl, lines) => {
      const { bestIso, bestPretty } = extractBestDateFromContent(html, text, links);
      if (!bestIso) return null;
      return {
        date: bestIso,
        label: `ForeverChanges (${bestPretty})`,
        structuredDigest: extractStructuredHotfixDigest(lines, "ForeverChanges", finalUrl, bestIso, 24),
        targetUrl: finalUrl
      };
    }
  );
  if (fcRes.ok) {
    sourcesChecked.push("foreverchanges.pro");
    sources.push({ name: "ForeverChanges", ok: true, latestDate: fcRes.date, label: fcRes.label, url: fcRes.targetUrl, method: fcRes.method });
    foundCandidates.push({ date: fcRes.date, label: fcRes.label, url: "https://foreverchanges.pro/patch-notes", source: "foreverchanges.pro" });
    addStructured(fcRes.structuredDigest);
  } else {
    sources.push({ name: "ForeverChanges", ok: false, error: fcRes.error, url: "https://foreverchanges.pro/patch-notes" });
  }

  // Source 2: Blizzard official WoW: Forever Hotfixes post (#24315281) & forum thread
  const blizRes = await fetchSourceResilient(
    [
      "https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-december-18-2026",
      "https://news.blizzard.com/en-us/article/24315281/",
      "https://us.forums.blizzard.com/en/wow/t/wow-forever-hotfixes-december-18-2026/2403040"
    ],
    (html, text, links, finalUrl, lines) => {
      const { bestIso, bestPretty } = extractBestDateFromContent(html, text, links);
      if (!bestIso) return null;
      return {
        date: bestIso,
        label: `Blizzard Hotfixes (${bestPretty})`,
        structuredDigest: extractStructuredHotfixDigest(lines, "Blizzard", finalUrl, bestIso, 22),
        targetUrl: finalUrl
      };
    }
  );
  if (blizRes.ok) {
    sourcesChecked.push("news.blizzard.com");
    sources.push({ name: "Blizzard News", ok: true, latestDate: blizRes.date, label: blizRes.label, url: blizRes.targetUrl, method: blizRes.method });
    foundCandidates.push({ date: blizRes.date, label: blizRes.label, url: blizRes.targetUrl, source: "news.blizzard.com" });
    addStructured(blizRes.structuredDigest);
  } else {
    sources.push({ name: "Blizzard News", ok: false, error: blizRes.error, url: "https://news.blizzard.com/en-us/article/24315281/" });
  }

  if (!foundCandidates.length) {
    const errSummary = sources.map(s => `${s.name}: ${s.error}`).join(" | ");
    return { ok: false, currentGuideDate, sources, error: `Could not reach hotfix sources (${errSummary})` };
  }

  foundCandidates.sort((a, b) => b.date.localeCompare(a.date));
  const top = foundCandidates[0];
  mergedStructured.sort((a, b) => {
    const aB = a.bossId ? 2 : (a.raidKey ? 1 : 0);
    const bB = b.bossId ? 2 : (b.raidKey ? 1 : 0);
    if (bB !== aB) return bB - aB;
    return String(b.date || "").localeCompare(String(a.date || ""));
  });
  const finalStructured = mergedStructured.slice(0, 40);
  const matchedBossIds = [...new Set(finalStructured.map(e => e.bossId).filter(Boolean))];
  const raidMatchCount = finalStructured.filter(e => e.raidKey).length;
  const digest = finalStructured.slice(0, 5).map(e => e.text);

  let cacheInvalidated = false;
  try {
    const cache = readItemCache();
    const prevHotfix = (cache.meta && cache.meta.lastHotfixDate) || "";
    if (!prevHotfix) {
      cache.meta.lastHotfixDate = top.date;
      writeItemCache(cache);
    } else if (top.date > prevHotfix) {
      cache.meta.lastHotfixDate = top.date;
      cache.meta.lastInvalidatedAt = Date.now();
      cache.meta.lastReason = `New hotfix detected (${top.date})`;
      writeItemCache(cache);
      cacheInvalidated = true;
    }
  } catch (_) {}

  return {
    ok: true,
    currentGuideDate,
    latestDate: top.date,
    latestLabel: top.label,
    latestUrl: top.url,
    source: top.source,
    hasUpdate: top.date > currentGuideDate,
    digest,
    structuredDigest: finalStructured,
    raidMatchCount,
    matchedBossIds,
    cacheInvalidated,
    sources,
    sourcesChecked,
    checkedAt: Date.now()
  };
}

async function checkMythicSimBisStamp() {
  const bisUrl = "https://mythicsim.com/wow-forever/bis";
  const res = await fetchSourceResilient([bisUrl], (html, text) => {
    const plain = String(text || "") || htmlToCleanLines(html).join(" ");
    const dateM = plain.match(/Tier\s*1\s*sim\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(202\d)/i)
      || plain.match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(202\d)/i);
    const engM = plain.match(/Engine\s+([0-9a-f]{6,12})/i);
    if (!dateM && !engM) return null;
    const iso = dateM ? parseMonthDayYearToIso(dateM[2], dateM[1], dateM[3]) : "";
    const engineHash = engM ? engM[1].toLowerCase() : "";
    const stamp = `${iso || "unknown"}|${engineHash || "nohash"}`;
    const prettyDate = dateM ? `${dateM[1]} ${dateM[2]} ${dateM[3]}` : "";
    return {
      latestDate: iso,
      engineHash,
      stamp,
      latestLabel: [prettyDate && `Sim ${prettyDate}`, engineHash && `Engine ${engineHash}`].filter(Boolean).join(" · "),
      url: bisUrl
    };
  });

  if (!res.ok) {
    return { ok: false, url: bisUrl, error: res.error };
  }
  return {
    ok: true,
    latestDate: res.latestDate || "",
    engineHash: res.engineHash || "",
    stamp: res.stamp,
    latestLabel: res.latestLabel,
    url: bisUrl,
    method: res.method
  };
}

// ==============================================================================
// Consolidated Universal BiS Engine & Multi-Source Normalizer (v1.21.0)
// • Holistic all-classes pipeline: Shared Enchant Harvester (incl. Neck!),
//   Item-column scoping, global Mat/Token denylist, strict Pre-Raid Raid-Drop
//   filter, multi-column Google Sheets matrix parser (incl. iframe/table.waffle),
//   resilient Chromium Forever ID enrichment (fixes wowtbc.gg & Mobalytics tooltips)
// ==============================================================================
function hashBisSlots(slotsObj) {
  const keys = Object.keys(slotsObj || {}).sort();
  const parts = [];
  for (const k of keys) {
    const entry = slotsObj[k];
    if (!entry) continue;
    const cands = Array.isArray(entry.candidates)
      ? entry.candidates.map(c => String(c.name || "").toLowerCase().trim()).filter(Boolean)
      : [String(entry.name || "").toLowerCase().trim()].filter(Boolean);
    if (cands.length) parts.push(`${k}:${cands.slice(0, 4).join(",")}`);
  }
  if (!parts.length) return "";
  return crypto.createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 12);
}

function detectBisProvider(urlStr, explicitProvider) {
  const u = String(urlStr || "").toLowerCase();
  if (u.includes("docs.google.com/spreadsheets")) return "gsheet";
  if (u.includes("wowforeverbislist.com")) return "wowforeverbislist";
  if (u.includes("classicwowforever.com")) return "classicwowforever";
  if (u.includes("wowhead.com")) return "wowhead";
  if (u.includes("icy-veins.com")) return "icyveins";
  if (u.includes("wowtbc.gg")) return "wowtbc";
  if (u.includes("mythicsim.com")) return "mythicsim";
  if (u.includes("zockify.com")) return "zockify";
  if (u.includes("sixtysim.com")) return "sixtysim";
  if (u.includes("mobalytics.gg")) return "mobalytics";
  if (explicitProvider && ["gsheet", "wowforeverbislist", "classicwowforever", "wowhead", "icyveins", "wowtbc", "mythicsim", "zockify", "mobalytics", "sixtysim", "generic"].includes(explicitProvider)) {
    return explicitProvider;
  }
  return "generic";
}

function normalizeParsedBisSlot(rawLabel, usedRingCount, usedTrinketCount) {
  const s = String(rawLabel || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return null;
  if (/^(head|helm|helmet|hat|crown|cowl|headpiece)$/.test(s)) return { slotId: "head", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(neck|amulet|necklace|pendant|choker)$/.test(s)) return { slotId: "neck", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(shoulder|shoulders|mantle|pauldrons|spaulders)$/.test(s)) return { slotId: "shoulder", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(back|cloak|cape|shroud|drape)$/.test(s)) return { slotId: "back", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(chest|robe|robes|tunic|vest|body|chestpiece)$/.test(s)) return { slotId: "chest", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(wrist|wrists|bracer|bracers|bindings|cuffs)$/.test(s)) return { slotId: "wrist", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(hands|hand|gloves|mitts|gauntlets|handwraps)$/.test(s)) return { slotId: "hands", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(waist|belt|sash|cord|cinch|girdle)$/.test(s)) return { slotId: "waist", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(legs|leg|pants|skirt|leggings|trousers|pantaloons)$/.test(s)) return { slotId: "legs", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(feet|foot|boots|shoes|sandals|slippers|treads)$/.test(s)) return { slotId: "feet", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(ring\s*1|finger\s*1|ring\s*a)$/.test(s)) return { slotId: "ring1", ring: Math.max(usedRingCount, 1), trink: usedTrinketCount };
  if (/^(ring\s*2|finger\s*2|ring\s*b)$/.test(s)) return { slotId: "ring2", ring: Math.max(usedRingCount, 2), trink: usedTrinketCount };
  if (/^(ring|rings|finger|fingers)$/.test(s)) {
    const next = usedRingCount === 0 ? "ring1" : "ring2";
    return { slotId: next, multi: true, slotBase: "ring", ring: usedRingCount + 1, trink: usedTrinketCount };
  }
  if (/^(trinket\s*1|trinket\s*a)$/.test(s)) return { slotId: "trinket1", ring: usedRingCount, trink: Math.max(usedTrinketCount, 1) };
  if (/^(trinket\s*2|trinket\s*b)$/.test(s)) return { slotId: "trinket2", ring: usedRingCount, trink: Math.max(usedTrinketCount, 2) };
  if (/^(trinket|trinkets)$/.test(s)) {
    const next = usedTrinketCount === 0 ? "trinket1" : "trinket2";
    return { slotId: next, multi: true, slotBase: "trinket", ring: usedRingCount, trink: usedTrinketCount + 1 };
  }
  if (/^(main\s*hand|mainhand|mh|weapon|weapons|two\s*hand|two\s*handed|2h|2h\s*weapon|staff|staves|one\s*hand|1h|weapon\s*1|mh\s*weapon)$/.test(s)) return { slotId: "mainhand", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(off\s*hand|offhand|oh|held\s*in\s*off\s*hand|shield|off\s*hand\s*weapon|weapon\s*2)$/.test(s)) return { slotId: "offhand", ring: usedRingCount, trink: usedTrinketCount };
  if (/^(ranged|wand|wands|relic|idol|totem|libram|bow|gun|crossbow|thrown|ranged\s*weapon|ranged\s*relic)$/.test(s)) return { slotId: "ranged", ring: usedRingCount, trink: usedTrinketCount };
  return null;
}

const RAID_ITEM_OR_SOURCE_RE = /\b(hyjal\s+summit|barrow\s+deeps|onyxia'?s\s+lair|onyxia\b|elder\s+minderel|anara\s+chillwind|old\s+gloomlurker|kathris|gharalis|bandalar|tracker\s+stillwind|ancient\s+of\s+decay|time-lost\s+battalion|sylvestris\s+dusksong|council\s+of\s+thorns|nythus|wild\s+king|chillhowl|elder\s+tangleclaw|khalith|well\s+of\s+sorrow|amethrax|ravus|darlissa|del'?lynar\s+songwood|sonya\s+darkhallow|umbrinoth|of\s+conviction|headdress\s+of\s+enduring\s+faith|shroud\s+of\s+vitality|lucid\s+slumber\s+leggings|belt\s+of\s+restorative\s+gales|shackles\s+of\s+lost\s+sisters|astraea'?s\s+promise|votive\s+ring|matron'?s\s+call|taldramir|shoulders\s+of\s+the\s+first\s+priestess|circlet\s+of\s+preserved\s+moments|umbrinoth'?s\s+heart|tier\s*1\b|t1\s+set|molten\s+core|blackwing\s+lair|naxxramas|ahn'?qiraj)\b/i;

function isExplicitRaidCandidate(cand) {
  if (!cand) return false;
  const hay = `${cand.name || ""} ${cand.source || ""}`;
  return RAID_ITEM_OR_SOURCE_RE.test(hay);
}

function guessBisCategory(sourceStr, itemName) {
  const s = `${sourceStr || ""} ${itemName || ""}`.toLowerCase();
  if (RAID_ITEM_OR_SOURCE_RE.test(s) || /\braid\b|\bt1\b/.test(s)) return "Raid";
  if (/pix|xizzix|undermine real|serenity field|weakness analyzer|blessed band of light|channeler's ring|drape of recovery|arcanoweave cloak|penitent's cinch|magician's cord|adaptive combat assistant|valiant's waistguard|assassin's waistguard|howler's furs|cutthroat's signet/.test(s)) return "Pix Xizzix";
  if (/quest|virtuous|darkmantle|heroism|t0\.5|dungeon set 2|in dreams|azshara|saving the best|earnest proposition|just compensation|anthion|holy bologna|codex of defense|voodoo feathers/.test(s)) return "Quest";
  if (/craft|tailor|leatherwork|blacksmith|engineer|enchanting|boe|world drop|auction|\bah\b|darkmoon|torch of light|devilsaur|lionheart/.test(s)) return "Crafted / AH";
  if (/reputation|watchers|honored|revered|exalted|argent|timbermaw|thorium|cenarion|hydraxian|stormpike|frostwolf|alterac valley|pvp|rank\s*\d+|marshal|warlord/.test(s)) return "Reputation";
  if (/scholo|strat|dire maul|dm[ewn]?|brd|ubrs|lbrs|sunken|blackmaw|shaper|maraudon|dungeon/.test(s)) return "Dungeon";
  return "Raid";
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  const s = String(csvText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") { row.push(cell.trim()); cell = ""; }
      else if (ch === "\n") {
        row.push(cell.trim());
        if (row.some(c => c.length > 0)) rows.push(row);
        row = [];
        cell = "";
      } else cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some(c => c.length > 0)) rows.push(row);
  }
  return rows;
}

function buildGoogleSheetCsvUrl(rawUrl) {
  const str = String(rawUrl || "").trim();
  const gidM = str.match(/[#?&]gid=(\d+)/i);
  const gid = gidM ? gidM[1] : "";
  const pubM = str.match(/docs\.google\.com\/spreadsheets(?:\/u\/\d+)?\/d\/e\/([a-zA-Z0-9_-]+)/i);
  if (pubM) {
    const base = `https://docs.google.com/spreadsheets/d/e/${pubM[1]}/pub`;
    return gid ? `${base}?gid=${gid}&single=true&output=csv` : `${base}?output=csv`;
  }
  const stdM = str.match(/docs\.google\.com\/spreadsheets(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)/i);
  if (stdM) {
    const base = `https://docs.google.com/spreadsheets/d/${stdM[1]}/export?format=csv`;
    return gid ? `${base}&gid=${gid}` : base;
  }
  return "";
}

// Multi-column & offset-tolerant spreadsheet matrix parser (handles blank col A, side-by-side blocks, missing headers!)
function parseSlotRowsFromMatrix(rows, preferredPhase = "raid") {
  const slots = {};
  let ringCount = 0;
  let trinkCount = 0;
  let colMap = null;

  const isEnchantLike = (txt) => /^(Enchant\s|Lesser Arcanum|Arcanum of|Mystic Rugged|Forceful Rugged|Chromatic Mantle|Shadow Mantle|Armor Kit|Brilliant Mana Oil|Wizard Oil|\+\d+\s*(Heal|SP|Int|Spi|All Stats|MP5|Haste|Speed))/i.test(String(txt || "").trim());
  const isJunkCell = (txt) => {
    const t = String(txt || "").trim();
    if (!t || t.length < 3 || t.length > 78) return true;
    if (/^\d+(?:\.\d+)?%?$/.test(t)) return true;
    if (/^(item|name|bis|empty|none|tbd|n\/a|\?|-|—|slot|source|enchant|notes?|alt|yes|no|true|false|done|got|have|need)$/i.test(t)) return true;
    if (/^https?:\/\//i.test(t)) return true;
    return false;
  };

  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 2) continue;
    const low = r.map(c => String(c || "").toLowerCase().trim());

    // Detect explicit header row anywhere in the row
    const hasSlotHdr = low.findIndex(c => /^(slot|gear slot|equip slot|piece)$/.test(c));
    if (hasSlotHdr !== -1) {
      const findCol = (re) => low.findIndex((c, idx) => idx > hasSlotHdr && idx <= hasSlotHdr + 8 && re.test(c));
      let itemCol = -1;
      if (preferredPhase === "preraid") {
        itemCol = findCol(/pre[- ]?raid|pre[- ]?bis|attainable|budget|dungeon/);
      } else {
        itemCol = findCol(/raid|phase\s*1|\bp1\b|bis|tier\s*1|\bt1\b/);
      }
      if (itemCol === -1) itemCol = findCol(/^(item|name|gear|best|upgrade|bis)/);
      if (itemCol === -1) itemCol = hasSlotHdr + 1;
      colMap = {
        slot: hasSlotHdr,
        item: itemCol,
        source: findCol(/source|boss|drop|where|location|zone|dungeon|raid|vendor/),
        enchant: findCol(/enchant|arcanum|oil/),
        alt: findCol(/alt|alternative|2nd|runner|backup|option|other/)
      };
      continue;
    }

    // Scan for a slot cell: check colMap.slot first, then ANY cell in cols 0..6!
    let sIdx = -1;
    let mapped = null;
    if (colMap && r[colMap.slot]) {
      const m = normalizeParsedBisSlot(r[colMap.slot], ringCount, trinkCount);
      if (m) { sIdx = colMap.slot; mapped = m; }
    }
    if (!mapped) {
      for (let c = 0; c < Math.min(r.length - 1, 7); c++) {
        const m = normalizeParsedBisSlot(r[c], ringCount, trinkCount);
        if (m) { sIdx = c; mapped = m; break; }
      }
    }
    if (!mapped || sIdx === -1) continue;

    // Pick item cell: use colMap.item if aligned, else first valid non-enchant non-junk cell right of sIdx
    let iIdx = (colMap && sIdx === colMap.slot && colMap.item > sIdx) ? colMap.item : -1;
    if (iIdx === -1 || isJunkCell(r[iIdx]) || isEnchantLike(r[iIdx])) {
      iIdx = -1;
      for (let c = sIdx + 1; c < Math.min(r.length, sIdx + 5); c++) {
        if (!isJunkCell(r[c]) && !isEnchantLike(r[c]) && !normalizeParsedBisSlot(r[c], 0, 0)) {
          iIdx = c;
          break;
        }
      }
    }
    if (iIdx === -1) continue;

    const rawItem = String(r[iIdx] || "").replace(/^#\d+\s*/, "").trim();
    if (isJunkCell(rawItem) || isEnchantLike(rawItem)) continue;

    let src = colMap && sIdx === colMap.slot && colMap.source >= 0 ? String(r[colMap.source] || "").trim() : "";
    let ench = colMap && sIdx === colMap.slot && colMap.enchant >= 0 ? String(r[colMap.enchant] || "").trim() : "";
    let altRaw = colMap && sIdx === colMap.slot && colMap.alt >= 0 ? String(r[colMap.alt] || "").trim() : "";

    // Auto-discover enchant & source in neighboring columns right of item
    for (let c = iIdx + 1; c < Math.min(r.length, iIdx + 5); c++) {
      const val = String(r[c] || "").trim();
      if (!val || normalizeParsedBisSlot(val, 0, 0)) break;
      if (!ench && isEnchantLike(val)) { ench = val; continue; }
      if (!src && !isJunkCell(val) && !isEnchantLike(val)) { src = val; continue; }
    }

    const itemLines = rawItem.split(/\n+|\s+\/\s+/).map(x => x.trim()).filter(x => !isJunkCell(x) && !isEnchantLike(x));
    const altLines = altRaw ? altRaw.split(/\n+|\s+\/\s+|\s*;\s*/).map(x => x.trim()).filter(x => !isJunkCell(x) && !isEnchantLike(x)) : [];
    const allNames = [];
    const seenLow = new Set();
    [...itemLines, ...altLines].forEach(nm => {
      const k = nm.toLowerCase();
      if (!seenLow.has(k) && allNames.length < 6) { seenLow.add(k); allNames.push(nm); }
    });
    if (!allNames.length) continue;

    ringCount = mapped.ring;
    trinkCount = mapped.trink;
    const slotKey = mapped.slotId;
    if (!slots[slotKey]) {
      slots[slotKey] = {
        enchant: ench && ench.length <= 75 ? ench : "",
        candidates: allNames.map((nm, idx) => ({
          rank: idx + 1,
          id: null,
          name: nm.slice(0, 72),
          source: idx === 0 ? src.slice(0, 80) : "",
          category: guessBisCategory(src, nm),
          delta: "",
          notes: ""
        }))
      };
    } else {
      const existing = slots[slotKey];
      const existingSeen = new Set(existing.candidates.map(c => c.name.toLowerCase()));
      allNames.forEach(nm => {
        if (!existingSeen.has(nm.toLowerCase()) && existing.candidates.length < 8) {
          existingSeen.add(nm.toLowerCase());
          existing.candidates.push({
            rank: existing.candidates.length + 1,
            id: null,
            name: nm.slice(0, 72),
            source: "",
            category: guessBisCategory(src, nm),
            delta: "",
            notes: ""
          });
        }
      });
      if (!existing.enchant && ench) existing.enchant = ench;
    }
  }
  return slots;
}

async function enrichBisSlotsForeverIds(slots, opts = {}) {
  const cache = readItemCache();
  let idHits = 0;
  const missingForEnrich = [];
  for (const [slotId, entry] of Object.entries(slots)) {
    for (const cand of (entry.candidates || []).slice(0, 3)) {
      if (cand.id) {
        idHits++;
        const cached = cache.items[String(cand.id)];
        if (cached && cached.name) {
          cand.ilvl = cached.ilvl || null;
          cand.quality = cached.quality ?? null;
          cand.stats = Array.isArray(cached.stats) ? cached.stats.slice(0, 5).join(" · ") : "";
        }
      } else if (missingForEnrich.length < 48) {
        missingForEnrich.push({ slotId, cand });
      }
    }
  }

  if (missingForEnrich.length > 0 && opts.resolveIds !== false) {
    let cur = 0;
    async function worker() {
      while (cur < missingForEnrich.length) {
        const item = missingForEnrich[cur++];
        const foundId = await searchForeverItemIdByName(item.cand.name, cache);
        if (foundId) {
          item.cand.id = foundId;
          idHits++;
          const check = await resolveSingleItem(foundId, "", cache, false);
          if (check && check.name) {
            item.cand.ilvl = check.ilvl || null;
            item.cand.quality = check.quality ?? null;
            item.cand.stats = Array.isArray(check.stats) ? check.stats.slice(0, 5).join(" · ") : "";
          }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(5, missingForEnrich.length) }, () => worker()));
    writeItemCache(cache);
  }
  return idHits;
}

async function fetchGoogleSheetBis(url, phase, opts = {}) {
  const csvUrl = buildGoogleSheetCsvUrl(url);
  if (!csvUrl) return null;
  try {
    const { body } = await fetchTextChromium(csvUrl, 10000);
    if (!body || /<html/i.test(body.slice(0, 300))) return null;
    const rows = parseCsvRows(body);
    const hasWowSims = /wowsims\.com\/forever/i.test(body);
    const slots = parseSlotRowsFromMatrix(rows, phase);
    const slotCount = Object.keys(slots).length;
    if (slotCount < 3) {
      if (hasWowSims) {
        return {
          ok: false,
          provider: "gsheet",
          url,
          slotCount,
          error: "This Google Sheet stores WowSims links & theorycraft math rather than a Slot/Item table — click ↗ to open it or paste rows via Import Sheet / JSON."
        };
      }
      return null;
    }

    const idHits = await enrichBisSlotsForeverIds(slots, opts);
    const contentHash = hashBisSlots(slots);
    return {
      ok: true,
      provider: "gsheet",
      url,
      title: "Google Sheet BiS",
      phase,
      preRaidOnly: false,
      slotCount,
      idHits,
      remoteDate: new Date().toISOString().slice(0, 10),
      engineHash: "",
      contentHash,
      remoteStamp: `${new Date().toISOString().slice(0, 10)}|${contentHash}`,
      fetchedAt: Date.now(),
      slots
    };
  } catch (_) {
    return null;
  }
}

async function fetchBisSourceData(opts = {}) {
  const url = String((opts && opts.url) || "").trim();
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, error: "Invalid BiS source URL (must start with http:// or https://)." };
  }
  const provider = detectBisProvider(url, opts && opts.provider);
  const phase = (opts && opts.phase === "preraid") ? "preraid" : "raid";
  const specLabel = String((opts && opts.specLabel) || "").trim();
  const faction = String((opts && opts.faction) || "Alliance").trim();

  if (provider === "gsheet") {
    const csvAttempt = await fetchGoogleSheetBis(url, phase, opts);
    if (csvAttempt) return csvAttempt;
  }

  let win = null;
  let timer = null;
  try {
    win = new BrowserWindow({
      show: false,
      width: 1360,
      height: 940,
      webPreferences: {
        partition: SESSION_PARTITION,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

    const loadOk = await new Promise((resolve, reject) => {
      let settled = false;
      let finishWaitTimer = null;
      const done = (fn, val) => {
        if (settled) return;
        settled = true;
        if (finishWaitTimer) clearTimeout(finishWaitTimer);
        fn(val);
      };
      timer = setTimeout(() => done(resolve, true), 16000);
      win.webContents.once("dom-ready", () => {
        finishWaitTimer = setTimeout(() => done(resolve, true), 4500);
      });
      win.webContents.once("did-finish-load", () => {
        if (finishWaitTimer) clearTimeout(finishWaitTimer);
        setTimeout(() => done(resolve, true), 1400);
      });
      win.webContents.on("did-fail-load", (_e, code, desc, _failedUrl, isMainFrame) => {
        if (!isMainFrame || code === -3 || code === -20) return;
        done(reject, new Error(`Load failed (${code}): ${desc || ""}`));
      });
      win.loadURL(url).catch(err => {
        const msg = String((err && err.message) || err);
        if (/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT|-3|-20/i.test(msg)) return;
        done(reject, err);
      });
    });
    if (!loadOk || win.isDestroyed()) throw new Error("BiS page failed to render");

    // Wait for JS/SPA hydration (handles React/Next.js/Google Waffle grids)
    for (let poll = 0; poll < 10; poll++) {
      try {
        const readyScore = await win.webContents.executeJavaScript(`(() => {
          const itemLinks = document.querySelectorAll('a[href*="item="], a[data-wowhead*="item="], a[href*="/items/"], a[href*="/item/"]').length;
          const tbls = document.querySelectorAll('table').length;
          const txtLen = ((document.body && document.body.innerText) || '').length;
          return { itemLinks, tbls, txtLen };
        })()`);
        if (readyScore && (readyScore.itemLinks >= 10 || (readyScore.tbls >= 2 && readyScore.txtLen > 1800) || (poll >= 4 && readyScore.txtLen > 3000))) {
          break;
        }
      } catch (_) {}
      await sleep(450);
    }

    // Click requested Phase / Spec / Faction tabs cleanly before scraping (NOW includes Wowhead Pre-Raid tabs!)
    const tabPrefs = JSON.stringify({ provider, phase, specLabel, faction });
    try {
      const switched = await win.webContents.executeJavaScript(`(() => {
        const prefs = ${tabPrefs};
        const btns = [...document.querySelectorAll('button, [role="tab"], a, .tabs a, [data-tab]')].filter(el => el.offsetParent !== null);
        function clickMatching(re) {
          for (const b of btns) {
            const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
            if (t.length <= 40 && re.test(t)) {
              try { b.click(); return t; } catch (_) {}
            }
          }
          return '';
        }
        const clicked = [];
        if (prefs.provider === 'zockify' && prefs.specLabel) {
          const sl = prefs.specLabel.toLowerCase();
          if (/holy|shadow|disc|arms|fury|prot|combat|assassin|sub/.test(sl)) {
            const r = clickMatching(new RegExp('^' + sl.split(/\\s+/)[0] + '(\\\\b|\\\\s+priest|\\\\s+warrior|\\\\s+rogue)?$', 'i'));
            if (r) clicked.push(r);
          }
        }
        if (prefs.faction && /alliance|horde/i.test(prefs.faction) && prefs.provider === 'zockify') {
          const rf = clickMatching(new RegExp('^' + prefs.faction + '$', 'i'));
          if (rf) clicked.push(rf);
        }
        if (!['icyveins', 'gsheet', 'wowforeverbislist', 'classicwowforever'].includes(prefs.provider)) {
          if (prefs.phase === 'preraid') {
            const rp = clickMatching(/^(pre[-\\s]?raid(\\s+bis)?|pre[-\\s]?bis|pre[-\\s]?raid\\s+gear|dungeon\\s+bis)$/i);
            if (rp) clicked.push(rp);
          } else {
            const rr = clickMatching(/^(raid(\\s+bis)?|tier\\s*1(\\s+bis)?|phase\\s*1(\\s+bis)?|endgame(\\s+bis)?|t1|overall\\s+bis)$/i);
            if (rr) clicked.push(rr);
          }
        }
        // Expand any collapsed Wowhead [toggler] / accordion sections so lazy alt tables hydrate!
        if (prefs.provider === 'wowhead') {
          const togglers = [...document.querySelectorAll('.toggler, a[data-toggle], .guide-toggler, details:not([open]) > summary, [data-markup-toggler]')];
          let expanded = 0;
          for (const tg of togglers) {
            if (expanded >= 35) break;
            if (tg.offsetParent === null) continue;
            const cls = String(tg.className || '');
            if (/\bopen\b|\bactive\b/i.test(cls)) continue;
            try { tg.click(); expanded++; } catch (_) {}
          }
          if (expanded > 0) clicked.push('togglers:' + expanded);
        }
        return clicked;
      })()`);
      if (Array.isArray(switched) && switched.length > 0) {
        await sleep(900);
      }
    } catch (_) {}

    // Extract with Consolidated Universal Pipeline + Shared Enchant Harvester
    const extracted = await win.webContents.executeJavaScript(`(() => {
      try {
      const prefs = ${tabPrefs};
      const root = document.querySelector('main, article, #guide-body, .guide-body, #__next, #root, #app') || document.body;
      const fullText = (root ? (root.innerText || '') : '').replace(/\\r/g, '');
      const title = document.title || '';
      const preRaidOnly = /pre[-\\s]?raid only/i.test(fullText.slice(0, 3000)) || (prefs.provider === 'mobalytics' && /pre[-\\s]?raid/i.test(title + ' ' + fullText.slice(0, 600)));

      let remoteDate = '';
      let engineHash = '';
      const dM = fullText.match(/Tier\\s*1\\s*sim\\s+(\\d{1,2}\\s+[A-Za-z]+\\s+202\\d)/i)
        || fullText.match(/Updated(?:\\s+on)?\\s*[:\\-]?\\s*([A-Za-z]+\\s+\\d{1,2},?\\s+202\\d|\\d{1,2}\\s+[A-Za-z]+\\s+202\\d|\\d{4}-\\d{2}-\\d{2})/i)
        || fullText.match(/checked\\s+(\\d{1,2}\\s+[A-Za-z]+\\s+202\\d)/i)
        || fullText.match(/\\b(\\d{1,2}\\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\s+202\\d)\\b/i);
      if (dM) remoteDate = dM[1].trim();
      const eM = fullText.match(/Engine\\s+([0-9a-f]{6,12})/i);
      if (eM) engineHash = eM[1].toLowerCase();

      const SLOT_HDR_RE = /^(Head|Helm|Headpiece|Neck|Necklace|Amulet|Shoulder|Shoulders|Back|Cloak|Chest|Chestpiece|Robe|Wrist|Wrists|Bracer|Bracers|Hands|Gloves|Waist|Belt|Legs|Pants|Feet|Boots|Finger|Ring|Rings|Ring\\s*1|Ring\\s*2|Trinket|Trinkets|Trinket\\s*1|Trinket\\s*2|Main\\s*Hand|Weapon|Weapons|Two-Hand|Two-Handed|2H|One-Hand|Off-Hand|Off\\s*Hand|Held In Off-hand|Shield|Ranged|Wand|Wands|Relic|Idol|Totem|Libram)(?:\\s*\\([^)]{1,55}\\))?$/i;
      const ENCHANT_TXT_RE = /^(?:Enchant(?:\\s+2H\\s+Weapon|\\s+Weapon|\\s+Off[-\\s]?Hand|\\s+Necklace|\\s+Cloak|\\s+Chest|\\s+Bracer|\\s+Gloves|\\s+Boots)?\\s*[-—:]|Lesser Arcanum|Arcanum of|Mystic Rugged|Forceful Rugged|Wild Leather|Chromatic Mantle|Shadow Mantle|Brilliant Mana Oil|Wizard Oil|Intellect \\+\\d|Spirit \\+\\d|Healing Spells \\+\\d|Spell Power \\+\\d|All Stats \\+\\d|Defense \\+\\d|Agility \\+\\d|Strength \\+\\d|Crusader\\b)/i;
      const ZONE_HINT_RE = /^(Barrow Deeps|The Barrow Deeps|Hyjal Summit|Onyxia'?s Lair|Blackrock Depths|Blackrock Spire|Upper Blackrock Spire|Lower Blackrock Spire|Stratholme|Scholomance|Dire Maul|Sunken Temple|Maraudon|Quest|Crafted|Enchanting|Tailoring|Leatherworking|Blacksmithing|Reputation|Vendor|World Drop|PvP|Raid|Dungeon)$/i;
      const NOISE_ITEM_RE = /^(view|copy|share|open|wowhead|sim|edit|compare|full guide|overview|list|bis|pre-raid|raid|phase \\d+|empty|none|no off hand|two-handed weapon equipped|situational|biome|alliance|horde|show \\d+ more|more|less|alternatives?|\\d+\\s+alternatives?|show\\s+alternatives?|hide\\s+alternatives?|view\\s+alternatives?|compare\\s+alternatives?|list\\s*#\\d+|notes?|source|slot|item|rank|enchant|enchantment|build|talents?|consumables?|rotations?|faq|guide|loadout|check my upgrades|add a drop|advertisement|follow|add to favorites|class bis lists|priest guides|warrior guides|rogue guides|discipline priest bis|holy priest bis|shadow priest bis|arms warrior bis|fury warrior bis|protection warrior bis|combat rogue bis|new|trending|verified|creator|pve|pvp|leveling|favorites|gamebase|planner|classes|talent calculator|classic data|experimental|\\d+\\s+simmed|legendary|epic|rare|uncommon|best|upgrade|upgrades|drop|switch|select|reset|save|close|done|cancel)$/i;
      const MAT_OR_TOKEN_RE = /^(?:Corrupted\\s+.+\\s+of\\s+the\\s+Sentinel|Rugged\\s+Leather|Cured\\s+Rugged\\s+Hide|Thick\\s+Leather|Heavy\\s+Leather|Enchanted\\s+(?:Leather|Thorium)|Living\\s+Essence|Essence\\s+of\\s+(?:Water|Air|Fire|Earth|Undeath)|Larval\\s+Acid|Bolt\\s+of\\s+(?:Runecloth|Mageweave|Silk|Wool|Linen)|Runecloth|Mooncloth|Felcloth|Ironweb\\s+Spider\\s+Silk|Spider\\s+Silk|Righteous\\s+Orb|Arcanite\\s+Bar|Thorium\\s+Bar|Dark\\s+Iron\\s+(?:Bar|Ore)|Truesilver\\s+Bar|Mithril\\s+Bar|Nexus\\s+Crystal|Large\\s+Brilliant\\s+Shard|Small\\s+Brilliant\\s+Shard|Greater\\s+Eternal\\s+Essence|Illusion\\s+Dust|Black\\s+Lotus|Golden\\s+Pearl|Black\\s+Pearl|Pristine\\s+Black\\s+Diamond|Guardian\\s+Stone|Skin\\s+of\\s+Shadow|Heart\\s+of\\s+the\\s+Wild|Fiery\\s+Core|Lava\\s+Core|Blood\\s+of\\s+the\\s+Mountain|Sulfuron\\s+Ingot|Elementium\\s+Ore|Devilsaur\\s+Leather|Core\\s+Leather|Wicked\\s+Claw|Rugged\\s+Hide|Deeprock\\s+Salt|Refined\\s+Deeprock\\s+Salt|Powerful\\s+Mojo|Demonic\\s+Rune|Dark\\s+Rune|Ghost\\s+Dye|Purple\\s+Dye|Bleach|Rune\\s+Thread|Heavy\\s+Silken\\s+Thread|Arcane\\s+Crystal|Blue\\s+Sapphire|Azerothian\\s+Diamond|Huge\\s+Emerald|Large\\s+Opal|Star\\s+Ruby|Tarnished\\s+Undermine\\s+Real)$/i;

      const BARE_ENCHANT_LABEL_RE = /^(?:Healing Power|Spell Power|Minor Haste|Greater Stats|Major Intellect|Major Health|Major Mana|Greater Resistance|Superior Defense|Greater Fire Resistance|Fire Resistance|Mana Regen(?:eration)?|Minor Speed|Speed|Insight|Wisdom|Recovery|Revelation|Deflection|Crusader|Superior Strength|Superior Stamina|Superior Agility|Lesser Agility|Threat|Arcanum of Focus|Lesser Arcanum of (?:Voracity|Constitution|Rumination|Rapidity)|Mystic Rugged Armor Kit|Forceful Rugged Armor Kit)$/i;
      const SET_BADGE_NAME_RE = /^(?:Vestments of Conviction|Vestments of Prophecy|Vestments of Transcendence|Virtuous Vestments|Vestments of the Devout|Battlegear of Might|Battlegear of Wrath|Battlegear of Heroism|Nightslayer Armor|Bloodfang Armor|Darkmantle Armor|Shadowcraft Armor|Arcanist Regalia|Netherwind Regalia|Sorcerer's Regalia|Felheart Raiment|Nemesis Raiment|Deathmist Raiment|Cenarion Raiment|Stormrage Raiment|Feralheart Raiment|Giantstalker's Armor|Dragonstalker Armor|Beastmaster Armor|Lawbringer Armor|Judgement Armor|Soulforge Armor|The Earthfury|The Ten Storms|The Five Thunders|Dreadmist Raiment|Magister's Regalia|Lightforge Armor|Wildheart Raiment|Elements|Valor)$/i;
      const GLUED_SET_SUFFIX_RE = /(?<=[a-z0-9')\]])(?:\\s*)(?:Vestments of Conviction|Vestments of Prophecy|Virtuous Vestments|Vestments of the Devout|Battlegear of Might|Battlegear of Heroism|Nightslayer Armor|Darkmantle Armor|Arcanist Regalia|Sorcerer's Regalia|Felheart Raiment|Deathmist Raiment|Cenarion Raiment|Feralheart Raiment|Giantstalker's Armor|Beastmaster Armor|Lawbringer Armor|Soulforge Armor|The Earthfury|The Five Thunders|Tier\\s*1\\s*Set|T0\\.5\\s*Set)$/i;

      function cleanItemName(raw) {
        return String(raw || '')
          .split(/\\s*·\\s*/)[0]
          .replace(/Classic data/gi, '')
          .replace(/List\\s*#\\d+/gi, '')
          .replace(/^#\\d+\\s*/, '')
          .replace(GLUED_SET_SUFFIX_RE, '')
          .replace(/^(?:Empty|None)$/i, '')
          .replace(/\\s+/g, ' ')
          .trim();
      }

      function isBadCandidateName(nm) {
        if (!nm || nm.length < 3 || nm.length > 70) return true;
        if (NOISE_ITEM_RE.test(nm)) return true;
        if (BARE_ENCHANT_LABEL_RE.test(nm)) return true;
        if (SET_BADGE_NAME_RE.test(nm)) return true;
        if (/^\\d+\\s*(alt|option|more|simmed|item|slot|drop|real|ep|hps|dps)/i.test(nm)) return true;
        if (/^(show|hide|view|toggle|expand|collapse|compare)\\s+/i.test(nm)) return true;
        if (/^(off[-\\s]?handempty|empty|no\\s+off\\s*hand)$/i.test(nm)) return true;
        if (ENCHANT_TXT_RE.test(nm)) return true;
        if (/^(Formula|Pattern|Plans|Recipe|Schematic):/i.test(nm)) return true;
        if (MAT_OR_TOKEN_RE.test(nm)) return true;
        return false;
      }

      function parseItemId(el) {
        if (!el || !el.getAttribute) return null;
        const raw = (el.getAttribute('href') || '') + ' ' + (el.getAttribute('data-wowhead') || '') + ' ' + (el.getAttribute('data-wh-href') || '') + ' ' + (el.getAttribute('data-item-id') || '');
        const m = raw.match(/item=(\\d{2,7})/i) || raw.match(/\\/items?\\/(\\d{2,7})/i) || raw.match(/^(\\d{2,7})$/);
        return m ? parseInt(m[1], 10) : null;
      }

      function isItemLink(a) {
        if (!a || !a.getAttribute) return false;
        const h = (a.getAttribute('href') || '') + ' ' + (a.getAttribute('data-wowhead') || '') + ' ' + (a.getAttribute('data-wh-href') || '');
        if (/spell=|quest=|npc=|zone=|object=|achievement=|faction=/i.test(h)) return false;
        return /item=\\d+|\\/items?\\/\\d+|\\/forever\\/item=|\\/database\\/item|\\/wow-forever\\/items?\\//i.test(h);
      }

      function isMatOrTokenAnchor(a) {
        if (!a) return false;
        const nm = cleanItemName(a.innerText || '');
        if (MAT_OR_TOKEN_RE.test(nm)) return true;
        const nextTxt = (a.nextSibling && a.nextSibling.nodeType === 3) ? String(a.nextSibling.textContent || '') : '';
        const prevTxt = (a.previousSibling && a.previousSibling.nodeType === 3) ? String(a.previousSibling.textContent || '') : '';
        if (/^\\s*(?:x\\s*\\d+|\\(\\s*\\d+\\s*\\))/i.test(nextTxt)) return true;
        if (/(?:\\d+\\s*x)\\s*$/i.test(prevTxt)) return true;
        return false;
      }

      function isEnchantTable(tbl) {
        const firstRow = tbl.querySelector('thead tr, tr');
        const hTxt = firstRow ? (firstRow.innerText || '').toLowerCase() : '';
        if (/\\benchant(ment)?\\b/.test(hTxt) && !/\\bitem\\b|\\bgear\\b|\\bbis\\b/.test(hTxt)) return true;
        const dataRows = [...tbl.querySelectorAll('tbody tr, tr')].slice(1, 10);
        if (dataRows.length >= 3) {
          let enchHits = 0;
          for (const tr of dataRows) {
            const tds = [...tr.querySelectorAll('td')];
            if (tds.length >= 2 && ENCHANT_TXT_RE.test((tds[1].innerText || '').trim())) enchHits++;
          }
          if (enchHits >= Math.ceil(dataRows.length * 0.55)) return true;
        }
        return false;
      }

      function normEnchantSlotKey(raw) {
        const s = String(raw || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\\s+/g, ' ').trim();
        if (/^(head|helm|helmet)$/.test(s)) return 'head';
        if (/^(neck|necklace|amulet)$/.test(s)) return 'neck';
        if (/^(shoulder|shoulders)$/.test(s)) return 'shoulder';
        if (/^(back|cloak)$/.test(s)) return 'back';
        if (/^(chest|robe|robes)$/.test(s)) return 'chest';
        if (/^(wrist|wrists|bracer|bracers)$/.test(s)) return 'wrist';
        if (/^(hand|hands|gloves)$/.test(s)) return 'hands';
        if (/^(leg|legs|pants)$/.test(s)) return 'legs';
        if (/^(feet|foot|boots)$/.test(s)) return 'feet';
        if (/^(main hand|weapon|2h|two hand|two handed|1h|one hand|staff)$/.test(s)) return 'mainhand';
        if (/^(off hand|held in off hand|shield)$/.test(s)) return 'offhand';
        return '';
      }

      // SHARED ENCHANT HARVESTER — runs for EVERY site so Head, Neck, Cloak, Chest, etc. ALWAYS get enchants!
      const pageEnchants = {};
      for (const tbl of document.querySelectorAll('table')) {
        if (!isEnchantTable(tbl)) continue;
        for (const tr of tbl.querySelectorAll('tr')) {
          const tds = [...tr.querySelectorAll('th, td')];
          if (tds.length < 2) continue;
          const sk = normEnchantSlotKey((tds[0].innerText || '').replace(/\\s+/g, ' ').trim());
          const en = (tds[1].innerText || '').replace(/\\s+/g, ' ').trim().split('\\n')[0].trim();
          if (sk && en && en.length >= 4 && en.length <= 85 && !/^enchant(ment)?$/i.test(en) && !pageEnchants[sk]) {
            pageEnchants[sk] = en;
          }
        }
      }
      // Also scan explicit "Enchant Necklace - ..." / "Enchant Bracer - ..." mentions in text
      for (const ln of fullText.split('\\n')) {
        const clean = ln.replace(/\\s+/g, ' ').trim();
        if (clean.length < 8 || clean.length > 140) continue;
        const m = clean.match(/\\b(Enchant\\s+(Necklace|Cloak|Chest|Bracer|Gloves|Boots|Weapon|2H\\s+Weapon|Off-?Hand)\\s*[-—:]\\s*[A-Za-z0-9 +()%]+?)(?:\\.|\\s{2,}|$)/i);
        if (m) {
          const sk = normEnchantSlotKey(m[2]);
          if (sk && !pageEnchants[sk]) pageEnchants[sk] = m[1].trim().slice(0, 75);
        }
      }

      // Pre-build name -> itemId index from ALL item links on the page (huge help for Icy Veins / classicwowforever!)
      const linkIdByName = new Map();
      for (const a of root.querySelectorAll('a')) {
        if (!isItemLink(a) || isMatOrTokenAnchor(a)) continue;
        const nm = cleanItemName(a.innerText || '');
        const id = parseItemId(a);
        if (nm && id && !linkIdByName.has(nm.toLowerCase())) linkIdByName.set(nm.toLowerCase(), id);
      }

      function detectTableItemColIdx(tbl, defaultIdx = 1) {
        const hdr = tbl && tbl.querySelector('thead tr, tr');
        if (!hdr) return defaultIdx;
        const cells = [...hdr.querySelectorAll('th, td')].map(c => (c.innerText || '').toLowerCase().replace(/\\s+/g, ' ').trim());
        const idx = cells.findIndex(t => /^(item|gear|best|bis|name|upgrade|alternative|option|piece|helm|neck|shoulder|cloak|chest|wrist|glove|belt|leg|boot|ring|trinket|weapon|wand)s?$/.test(t) || /\\bitem\\b/.test(t));
        return idx >= 0 ? idx : defaultIdx;
      }

      function getRowItemAnchors(tr, cells, itemColIdx = 1) {
        if (!tr || !cells || !cells.length) return [];
        const targetCell = cells[itemColIdx] || cells[1] || cells[0];
        let anchors = [...targetCell.querySelectorAll('a')].filter(a => isItemLink(a) && !isMatOrTokenAnchor(a));
        if (!anchors.length && itemColIdx !== 0 && cells[0]) {
          anchors = [...cells[0].querySelectorAll('a')].filter(a => isItemLink(a) && !isMatOrTokenAnchor(a));
        }
        return anchors;
      }

      function getPrecedingHeadingText(el) {
        let cur = el;
        while (cur && cur !== root) {
          let sib = cur.previousElementSibling;
          let steps = 0;
          while (sib && steps < 12) {
            if (/^H[1-4]$/.test(sib.tagName)) return (sib.innerText || '').replace(/\\s+/g, ' ').trim();
            const innerH = sib.querySelector && sib.querySelector('h1, h2, h3, h4');
            if (innerH) return (innerH.innerText || '').replace(/\\s+/g, ' ').trim();
            sib = sib.previousElementSibling;
            steps++;
          }
          cur = cur.parentElement;
        }
        return '';
      }

      const rawSlots = [];

      function addSlotCandidate(map, order, slotLabel, cand, enchant = '') {
        if (!slotLabel || !cand || !cand.name) return;
        const nm = cleanItemName(cand.name);
        if (isBadCandidateName(nm)) return;
        const key = slotLabel.toLowerCase().replace(/\\s+/g, ' ').trim();
        const normEnchKey = normEnchantSlotKey(slotLabel);
        const finalEnch = enchant || (normEnchKey ? (pageEnchants[normEnchKey] || '') : '');
        if (!map.has(key)) {
          const obj = { slotLabel: slotLabel.trim(), enchant: finalEnch, candidates: [], seen: new Set() };
          map.set(key, obj);
          order.push(obj);
        }
        const b = map.get(key);
        if (!b.enchant && finalEnch) b.enchant = finalEnch;
        const low = nm.toLowerCase();
        const resolvedId = cand.id || linkIdByName.get(low) || null;
        const idTag = resolvedId ? ('id:' + resolvedId) : '';
        if (!b.seen.has(low) && (!idTag || !b.seen.has(idTag)) && b.candidates.length < 8) {
          b.seen.add(low);
          if (idTag) b.seen.add(idTag);
          b.candidates.push({
            name: nm,
            id: resolvedId,
            source: String(cand.source || '').trim().slice(0, 85),
            delta: String(cand.delta || '').trim()
          });
        }
      }

      // -----------------------------------------------------------------------
      // GOOGLE SHEETS OFFSCREEN WAFFLE FALLBACK (handles iframes + row-number th!)
      // -----------------------------------------------------------------------
      if (prefs.provider === 'gsheet') {
        const waffleRows = [];
        const docs = [document];
        for (const ifr of document.querySelectorAll('iframe')) {
          try { if (ifr.contentDocument) docs.push(ifr.contentDocument); } catch (_) {}
        }
        for (const d of docs) {
          for (const tr of d.querySelectorAll('table.waffle tr, table tr')) {
            const tds = [...tr.querySelectorAll('td')].map(c => (c.innerText || '').replace(/\\s+/g, ' ').trim());
            if (tds.some(Boolean)) waffleRows.push(tds);
          }
          if (waffleRows.length >= 10) break;
        }
        return { title, finalUrl: location.href, preRaidOnly: false, remoteDate, engineHash, pageEnchants, waffleRows: waffleRows.slice(0, 220), rawSlots: [] };
      }

      // -----------------------------------------------------------------------
      // PARSER 0: MythicSim
      // -----------------------------------------------------------------------
      if (prefs.provider === 'mythicsim') {
        const sMap = new Map();
        const sOrder = [];
        for (const tbl of root.querySelectorAll('table')) {
          if (isEnchantTable(tbl)) continue;
          for (const tr of tbl.querySelectorAll('tr')) {
            const tds = [...tr.querySelectorAll('th, td')];
            if (tds.length < 2) continue;
            const c0Head = (tds[0].innerText || '').replace(/\\s+/g, ' ').trim().split(/\\(|\\n/)[0].trim();
            if (!SLOT_HDR_RE.test(c0Head)) continue;
            const anchors = getRowItemAnchors(tr, tds, 1);
            if (!anchors.length) continue;
            const rowTxt = (tr.innerText || '').replace(/\\s+/g, ' ').trim();
            const dM = rowTxt.match(/([+-]\\d+(?:\\.\\d+)?\\s*(?:%|HPS|DPS))/i);
            const srcCell = tds.length >= 3 ? (tds[2].innerText || '').replace(/\\s+/g, ' ').trim() : '';
            for (const a of anchors) {
              const nm = cleanItemName(a.innerText || '');
              const cleanSrc = isBadCandidateName(srcCell) ? '' : srcCell.replace(nm, '').trim();
              addSlotCandidate(sMap, sOrder, c0Head, { name: nm, id: parseItemId(a), source: cleanSrc, delta: dM ? dM[1] : '' });
            }
          }
        }
        if (sOrder.length < 5) {
          const allLinks = [...root.querySelectorAll('a')].filter(a => isItemLink(a) && !isMatOrTokenAnchor(a));
          for (const a of allLinks) {
            const nm = cleanItemName(a.innerText || '');
            if (isBadCandidateName(nm)) continue;
            let cur = a.closest('tr, li, section, [role="row"], div');
            let slotLbl = '', srcHint = '', delta = '';
            for (let d = 0; d < 5 && cur && cur !== root; d++) {
              const lines = (cur.innerText || '').split('\\n').map(x => x.trim()).filter(Boolean);
              if (lines.length <= 16) {
                for (const ln of lines) {
                  const head = ln.split(/\\(|·|•/)[0].trim();
                  if (!slotLbl && SLOT_HDR_RE.test(head)) { slotLbl = head; break; }
                }
                if (slotLbl) {
                  const dm = lines.join(' ').match(/([+-]\\d+(?:\\.\\d+)?\\s*(?:%|HPS|DPS))/i);
                  if (dm) delta = dm[1];
                  const sc = lines.find(ln => ln !== nm && ln !== slotLbl && !isBadCandidateName(ln) && !SLOT_HDR_RE.test(ln) && !/^[+-]\\d/.test(ln) && ln.length <= 55 && !/\\b(alt|alternative|source|wowhead|sim|ilvl)\\b/i.test(ln));
                  if (sc) srcHint = sc;
                  break;
                }
              }
              cur = cur.parentElement;
            }
            if (slotLbl) addSlotCandidate(sMap, sOrder, slotLbl, { name: nm, id: parseItemId(a), source: srcHint, delta });
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // PARSER 1: Icy Veins (Wrapper-immune line scanner + DOM walker!)
      // Handles: "Halo of Conviction Helm. Onyxia in Onyxia's Lair Arcanum of Focus."
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'icyveins') {
        const sMap = new Map();
        const sOrder = [];
        const SLOT_WORDS = '(Helm|Head|Neck|Shoulders|Shoulder|Cloak|Back|Chest|Bracers|Bracer|Wrist|Hands|Gloves|Waist|Belt|Legs|Feet|Boots|Ring|Trinket|Main Hand|Off Hand|Two-Hand|Ranged|Wand)';
        const FULL_LINE_RE = new RegExp('^(.+?)\\\\s+' + SLOT_WORDS + '\\\\.?\\\\s*(.*)$', 'i');
        const lines = fullText.split('\\n').map(l => l.replace(/[ \\t]+/g, ' ').trim()).filter(Boolean);

        function parseIcyLinesFrom(headingRe) {
          const startIdx = lines.findIndex(l => l.length <= 75 && headingRe.test(l));
          if (startIdx === -1) return 0;
          let added = 0;
          for (let i = startIdx + 1; i < Math.min(lines.length, startIdx + 65); i++) {
            const ln = lines[i];
            if (/^(complete pre-raid|affordable pre-raid|full raid|best enchants|main hand|head|neck|shoulders|back|chest|wrist|hands|waist|legs|feet|rings|trinkets|tier 1|gear overview|changelog|comments)$/i.test(ln) && added >= 4) break;
            // Pattern A: Single line "Virtuous Crown Helm. T0.5 Questline Arcanum of Focus."
            const fm = ln.match(FULL_LINE_RE);
            if (fm) {
              const nm = cleanItemName(fm[1]);
              const slotLbl = fm[2];
              let srcTxt = (fm[3] || '').trim();
              let enchTxt = '';
              const eM = srcTxt.match(/((?:Enchant|Lesser Arcanum|Arcanum of|Mystic Rugged|Forceful Rugged|Wild Leather|Chromatic Mantle|Shadow Mantle)[^.]+)$/i);
              if (eM) { enchTxt = eM[1].trim(); srcTxt = srcTxt.slice(0, eM.index).trim(); }
              srcTxt = srcTxt.replace(/\\.\\s*$/, '').replace(/Sold by Pix Xizzix for\\s*\\d*\\s*(?:Undermine\\s+Real)?s?$/i, 'Pix Xizzix (Booty Bay)').trim();
              if (!isBadCandidateName(nm)) {
                addSlotCandidate(sMap, sOrder, slotLbl, { name: nm, id: linkIdByName.get(nm.toLowerCase()) || null, source: srcTxt }, enchTxt);
                added++;
                continue;
              }
            }
            // Pattern B: Multi-line card (Item -> Slot -> Source -> Enchant on separate lines)
            const next1 = (lines[i + 1] || '').replace(/\\.$/, '').trim();
            if (SLOT_HDR_RE.test(next1) && !isBadCandidateName(cleanItemName(ln)) && !SLOT_HDR_RE.test(ln)) {
              const nm = cleanItemName(ln);
              let srcTxt = (lines[i + 2] || '').trim();
              let enchTxt = '';
              if (ENCHANT_TXT_RE.test(srcTxt)) { enchTxt = srcTxt; srcTxt = ''; }
              else if (ENCHANT_TXT_RE.test(lines[i + 3] || '')) { enchTxt = lines[i + 3].trim(); }
              addSlotCandidate(sMap, sOrder, next1, { name: nm, id: linkIdByName.get(nm.toLowerCase()) || null, source: srcTxt }, enchTxt);
              added++;
              i++;
            }
          }
          return added;
        }

        if (prefs.phase === 'preraid') {
          parseIcyLinesFrom(/complete\\s+pre[-\\s]?raid\\s+best\\s+in\\s+slot/i) || parseIcyLinesFrom(/pre[-\\s]?raid\\s+best\\s+in\\s+slot/i);
          parseIcyLinesFrom(/affordable\\s+pre[-\\s]?raid/i);
        } else {
          parseIcyLinesFrom(/full\\s+raid\\s+best\\s+in\\s+slot/i) || parseIcyLinesFrom(/raid\\s+best\\s+in\\s+slot/i);
        }

        // Merge per-slot alternative lists using document-order TreeWalker (immune to wrapper divs!)
        let curSlot = '';
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        let el;
        while ((el = walker.nextNode())) {
          if (/^H[2-4]$/.test(el.tagName)) {
            const ht = (el.innerText || '').replace(/^[\\d.]+\\s*/, '').replace(/\\s+/g, ' ').trim();
            if (/enchant|consumable|gem|profession|talent|stat\\s+priority/i.test(ht)) { curSlot = ''; continue; }
            const headPart = ht.split(/\\(|\\n/)[0].trim();
            curSlot = SLOT_HDR_RE.test(headPart) ? headPart : '';
          } else if (curSlot && el.tagName === 'LI') {
            const a = [...el.querySelectorAll('a')].find(x => isItemLink(x) && !isMatOrTokenAnchor(x));
            if (!a) continue;
            const nm = cleanItemName(a.innerText || '');
            const liTxt = (el.innerText || '').replace(/\\s+/g, ' ').trim();
            const src = liTxt.replace(nm, '').replace(/^[\\s\\-—:·]+/, '').trim();
            if (!isBadCandidateName(nm)) {
              addSlotCandidate(sMap, sOrder, curSlot, { name: nm, id: parseItemId(a), source: src });
            }
          } else if (curSlot && el.tagName === 'TABLE' && !isEnchantTable(el)) {
            const itemCol = detectTableItemColIdx(el, 0);
            for (const tr of el.querySelectorAll('tbody tr, tr')) {
              const tds = [...tr.querySelectorAll('td')];
              if (tds.length < 2) continue;
              const anchors = getRowItemAnchors(tr, tds, itemCol);
              const src = tds[tds.length - 1] ? (tds[tds.length - 1].innerText || '').replace(/\\s+/g, ' ').trim() : '';
              for (const a of anchors.slice(0, 1)) {
                addSlotCandidate(sMap, sOrder, curSlot, { name: a.innerText || '', id: parseItemId(a), source: src });
              }
            }
            curSlot = '';
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // PARSER 2: Wowhead (textContent-safe across hidden tabs & togglers + WH.Gatherer!)
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'wowhead') {
        const sMap = new Map();
        const sOrder = [];
        const targetIsPre = prefs.phase === 'preraid';

        // textContent works even inside display:none tabs & collapsed [toggler] accordions!
        function whTxt(el) {
          if (!el) return '';
          return String(el.textContent || el.innerText || '').replace(/\\s+/g, ' ').trim();
        }

        // Pull Wowhead's hydrated item name dictionary (WH.Gatherer / g_items) for unhydrated links
        function whItemNameFromGlobal(id) {
          if (!id) return '';
          try {
            const g1 = window.WH && window.WH.Gatherer && window.WH.Gatherer.data && window.WH.Gatherer.data[3] && window.WH.Gatherer.data[3][id];
            if (g1 && (g1.name_enus || g1.name)) return String(g1.name_enus || g1.name).replace(/^\\d/, '').trim();
            const g2 = window.g_items && window.g_items[id];
            if (g2 && (g2.name_enus || g2.name)) return String(g2.name_enus || g2.name).replace(/^\\d/, '').trim();
          } catch (_) {}
          return '';
        }

        function whAnchorName(a) {
          if (!a) return '';
          const t = cleanItemName(whTxt(a));
          if (t && !isBadCandidateName(t)) return t;
          const id = parseItemId(a);
          const g = id ? cleanItemName(whItemNameFromGlobal(id)) : '';
          if (g && !isBadCandidateName(g)) return g;
          // Fallback: derive readable name from slug /forever/item=280918/halo-of-conviction
          const href = a.getAttribute('href') || '';
          const sm = href.match(/item=\\d+\\/([a-z0-9-]{3,65})/i);
          if (sm) {
            return sm[1].split('-').map(w => w ? w[0].toUpperCase() + w.slice(1) : '').join(' ');
          }
          return '';
        }

        function whIsMatOrToken(a) {
          if (!a) return false;
          const nm = whAnchorName(a);
          if (!nm || MAT_OR_TOKEN_RE.test(nm)) return true;
          const nextTxt = (a.nextSibling && a.nextSibling.nodeType === 3) ? String(a.nextSibling.textContent || '') : '';
          const prevTxt = (a.previousSibling && a.previousSibling.nodeType === 3) ? String(a.previousSibling.textContent || '') : '';
          if (/^\\s*(?:x\\s*\\d+|\\(\\s*\\d+\\s*\\))/i.test(nextTxt)) return true;
          if (/(?:\\d+\\s*x)\\s*$/i.test(prevTxt)) return true;
          return false;
        }

        function whDetectItemCol(tbl, defaultIdx = 1) {
          const hdr = tbl && tbl.querySelector('thead tr, tr');
          if (!hdr) return defaultIdx;
          const cells = [...hdr.querySelectorAll('th, td')].map(c => whTxt(c).toLowerCase());
          const idx = cells.findIndex(t => /^(item|gear|best|bis|name|upgrade|alternative|option|piece|helm|neck|shoulder|cloak|chest|wrist|glove|belt|leg|boot|ring|trinket|weapon|wand)s?$/.test(t) || /\\bitem\\b/.test(t));
          return idx >= 0 ? idx : defaultIdx;
        }

        function whCellItemAnchors(cell) {
          if (!cell) return [];
          return [...cell.querySelectorAll('a')].filter(a => isItemLink(a) && !whIsMatOrToken(a));
        }

        function whIsEnchantTbl(tbl) {
          const firstRow = tbl.querySelector('thead tr, tr');
          const hTxt = firstRow ? whTxt(firstRow).toLowerCase() : '';
          if (/\\benchant(ment)?\\b/.test(hTxt) && !/\\bitem\\b|\\bgear\\b|\\bbis\\b/.test(hTxt)) return true;
          const dataRows = [...tbl.querySelectorAll('tbody tr, tr')].slice(1, 10);
          if (dataRows.length >= 3) {
            let enchHits = 0;
            for (const tr of dataRows) {
              const tds = [...tr.querySelectorAll('td')];
              if (tds.length >= 2 && ENCHANT_TXT_RE.test(whTxt(tds[1]))) enchHits++;
            }
            if (enchHits >= Math.ceil(dataRows.length * 0.55)) return true;
          }
          return false;
        }

        function headingPhaseOf(txt) {
          const low = String(txt || '').toLowerCase();
          if (/pre[-\\s]?raid|pre[-\\s]?bis|low effort|dungeon\\s+bis/.test(low)) return 'preraid';
          if (/phase\\s*1|raid\\s+bis|tier\\s*1|\\bt1\\b|endgame|overall\\s+bis|best\\s+in\\s+slot\\s+gear/.test(low)) return 'raid';
          return '';
        }

        function extractWowheadSlotFromLabel(rawTxt) {
          const full = String(rawTxt || '').replace(/\\s+/g, ' ').trim();
          if (!full || full.length > 95) return '';
          if (/enchant|consumable|gem|profession|talent|stat\\s+priority|set\\s+bonus|tier\\s+set|overview|introduction|changelog|faq/i.test(full)) return '';
          const direct = full.split(/\\(|\\n/)[0].trim();
          if (SLOT_HDR_RE.test(direct)) return direct;

          let s = full
            .replace(/\\([^)]*\\)/g, ' ')
            .replace(/\\b(?:for|in|from|on|alternatives?|options?)\\b.*$/i, '')
            .split(/\\s+[—–\\-:|]\\s+|\\//)[0]
            .replace(/^(?:show|view|see|click\\s+to\\s+expand|best|top|recommended|bis|phase\\s*\\d+|tier\\s*\\d+|t\\d+|pre[-\\s]?raid|pre[-\\s]?bis|wow:?\\s*forever|holy|shadow|discipline|disc|arms|fury|protection|prot|combat|assassination|subtlety|frost|fire|arcane|restoration|resto|balance|feral|elemental|enhancement|retribution|affliction|demonology|destruction|marksmanship|beast\\s+mastery|survival|priest|warrior|rogue|mage|warlock|hunter|paladin|shaman|druid|healer|tank|dps|caster|melee)\\s+/ig, '')
            .replace(/^(?:best|top|recommended|bis|phase\\s*\\d+|tier\\s*\\d+|t\\d+|pre[-\\s]?raid|pre[-\\s]?bis|holy|shadow|discipline|disc|arms|fury|protection|prot|combat|assassination|subtlety|frost|fire|arcane|restoration|resto|balance|feral|elemental|enhancement|retribution|priest|warrior|rogue|mage|warlock|hunter|paladin|shaman|druid)\\s+/ig, '')
            .replace(/\\s+(?:slot|gear|bis|options?|alternatives?|items?|upgrades?|list|guide|drops?|pieces?)$/ig, '')
            .replace(/\\s+/g, ' ')
            .trim();

          const low = s.toLowerCase();
          if (/^(?:helms?|helmets?|headpieces?|head|hats?|crowns?|cowls?)$/.test(low)) return 'Head';
          if (/^(?:necks?|necklaces?|amulets?|pendants?)$/.test(low)) return 'Neck';
          if (/^(?:shoulders?|mantles?|pauldrons?|spaulders?)$/.test(low)) return 'Shoulders';
          if (/^(?:backs?|cloaks?|capes?|shrouds?)$/.test(low)) return 'Back';
          if (/^(?:chests?|chestpieces?|robes?|tunics?|vests?)$/.test(low)) return 'Chest';
          if (/^(?:wrists?|bracers?|bindings?)$/.test(low)) return 'Wrist';
          if (/^(?:hands?|gloves?|gauntlets?|mitts?)$/.test(low)) return 'Hands';
          if (/^(?:waists?|belts?|sashes?|cords?|girdles?)$/.test(low)) return 'Waist';
          if (/^(?:legs?|pants?|leggings?|trousers?|skirts?)$/.test(low)) return 'Legs';
          if (/^(?:feet|foot|boots?|shoes?|sandals?)$/.test(low)) return 'Feet';
          if (/^(?:rings?|fingers?)$/.test(low)) return 'Ring';
          if (/^ring\\s*1$/.test(low)) return 'Ring 1';
          if (/^ring\\s*2$/.test(low)) return 'Ring 2';
          if (/^(?:trinkets?)$/.test(low)) return 'Trinket';
          if (/^trinket\\s*1$/.test(low)) return 'Trinket 1';
          if (/^trinket\\s*2$/.test(low)) return 'Trinket 2';
          if (/^(?:main[-\\s]?hands?|weapons?|two[-\\s]?hands?|two[-\\s]?handed|2h|2h\\s+weapons?|one[-\\s]?hands?|1h|staves?|staffs?|maces?|daggers?|swords?|axes?)$/.test(low)) return 'Main Hand';
          if (/^(?:off[-\\s]?hands?|held\\s+in\\s+off[-\\s]?hand|shields?)$/.test(low)) return 'Off Hand';
          if (/^(?:wands?|ranged|ranged\\s+weapons?|relics?|idols?|totems?|librams?|bows?|guns?|crossbows?)$/.test(low)) return 'Wand';
          return SLOT_HDR_RE.test(s) ? s : '';
        }

        function extractPerSlotTableRows(tbl, slotLabel) {
          if (!tbl || whIsEnchantTbl(tbl)) return;
          const rows = [...tbl.querySelectorAll('tbody tr, tr')];
          if (!rows.length) return;
          const detectedCol = whDetectItemCol(tbl, -1);
          for (const tr of rows) {
            const cells = [...tr.querySelectorAll('th, td')];
            if (!cells.length) continue;
            if (cells.every(c => c.tagName === 'TH') && !tr.querySelector('a[href*="item="], a[data-wowhead*="item="]')) continue;
            let itemCol = detectedCol;
            if (itemCol < 0 || itemCol >= cells.length || !whCellItemAnchors(cells[itemCol]).length) {
              itemCol = cells.findIndex(c => whCellItemAnchors(c).length > 0);
            }
            if (itemCol < 0) continue;
            const rowAnchors = whCellItemAnchors(cells[itemCol]);
            let src = '';
            for (let ci = itemCol + 1; ci < cells.length; ci++) {
              const t = whTxt(cells[ci]);
              if (t && t.length >= 2 && !/^\\d+$/.test(t) && !/^(bis|alt|option|tier|rank)\\s*\\d*$/i.test(t)) { src = t; break; }
            }
            for (const a of rowAnchors.slice(0, 2)) {
              const nm = whAnchorName(a);
              if (nm) addSlotCandidate(sMap, sOrder, slotLabel, { name: nm, id: parseItemId(a), source: src.toLowerCase() === nm.toLowerCase() ? '' : src });
            }
          }
        }

        function extractPerSlotContainer(containerEl, slotLabel) {
          if (!containerEl) return;
          const tbls = containerEl.tagName === 'TABLE' ? [containerEl] : [...containerEl.querySelectorAll('table')];
          if (tbls.length > 0) {
            tbls.forEach(tbl => extractPerSlotTableRows(tbl, slotLabel));
          } else {
            const lis = [...(containerEl.matches && containerEl.matches('li') ? [containerEl] : []), ...containerEl.querySelectorAll('li')];
            if (lis.length > 0) {
              for (const li of lis) {
                const a = [...li.querySelectorAll('a')].find(x => isItemLink(x) && !whIsMatOrToken(x));
                if (!a) continue;
                const nm = whAnchorName(a);
                const src = whTxt(li).replace(nm, '').replace(/^[\\s\\-—·|:]+/, '').trim();
                if (nm) addSlotCandidate(sMap, sOrder, slotLabel, { name: nm, id: parseItemId(a), source: src.toLowerCase() === nm.toLowerCase() ? '' : src });
              }
            } else {
              // Paragraph / inline card list inside a collapsed toggler
              const links = [...containerEl.querySelectorAll('a')].filter(x => isItemLink(x) && !whIsMatOrToken(x));
              for (const a of links.slice(0, 8)) {
                const nm = whAnchorName(a);
                if (nm) addSlotCandidate(sMap, sOrder, slotLabel, { name: nm, id: parseItemId(a), source: '' });
              }
            }
          }
        }

        const headings = [...root.querySelectorAll('h2, h3, h4')];

        // 2A. Summary overview table matching requested phase (using textContent!)
        for (const h of headings) {
          const hPhase = headingPhaseOf(whTxt(h));
          if (!hPhase || (targetIsPre && hPhase !== 'preraid') || (!targetIsPre && hPhase !== 'raid')) continue;
          let cur = h.nextElementSibling || (h.parentElement && h.parentElement.nextElementSibling);
          for (let step = 0; step < 14 && cur; step++) {
            if (/^H2$/i.test(cur.tagName)) break;
            const tbls = cur.tagName === 'TABLE' ? [cur] : [...cur.querySelectorAll('table')];
            for (const tbl of tbls) {
              if (whIsEnchantTbl(tbl)) continue;
              const itemCol = whDetectItemCol(tbl, 1);
              for (const tr of tbl.querySelectorAll('tr')) {
                const cells = [...tr.querySelectorAll('th, td')];
                if (cells.length < 2) continue;
                const c0 = whTxt(cells[0]);
                const c0Head = c0.split(/\\(|\\n/)[0].trim();
                if (!SLOT_HDR_RE.test(c0Head)) continue;
                const enchM = c0.match(/\\(([^)]{2,45})\\)/);
                const ench = enchM ? enchM[1].trim() : '';
                const anchors = whCellItemAnchors(cells[itemCol] || cells[1]);
                const src = cells.length >= 3 ? whTxt(cells[2]) : '';
                for (const a of anchors) {
                  const nm = whAnchorName(a);
                  if (nm) addSlotCandidate(sMap, sOrder, c0Head, { name: nm, id: parseItemId(a), source: src }, ench);
                }
              }
            }
            cur = cur.nextElementSibling;
          }
        }

        // 2B-tabs. Scan Wowhead [tabs] widgets (even hidden display:none panels via textContent!)
        for (const tabList of root.querySelectorAll('ul.tabs, [role="tablist"], .markup-tabs-header, .tabs')) {
          const tabBtns = [...tabList.querySelectorAll('li, a, button, [role="tab"]')].filter(el => el.tagName !== 'LI' || !el.querySelector('a, button'));
          const tabItems = tabBtns.length ? tabBtns : [...tabList.children];
          const container = tabList.parentElement;
          const panelsWrap = (tabList.nextElementSibling && /tabbed-contents|tab-content|tabs-container/i.test(tabList.nextElementSibling.className || ''))
            ? tabList.nextElementSibling
            : (container && container.querySelector('.tabbed-contents, .tab-content, [role="tabpanel"]'));
          if (!panelsWrap) continue;
          const panels = panelsWrap.matches('[role="tabpanel"]') ? [...container.querySelectorAll('[role="tabpanel"]')] : [...panelsWrap.children];
          tabItems.forEach((btn, idx) => {
            const slotLbl = extractWowheadSlotFromLabel(whTxt(btn));
            if (!slotLbl) return;
            const panel = panels[idx];
            if (panel) extractPerSlotContainer(panel, slotLbl);
          });
        }

        // 2B-togglers. Scan Wowhead [toggler] accordions (<a class="toggler">Head...</a> -> target div!)
        const togglerTriggers = [...root.querySelectorAll('a.toggler, .guide-toggler, [data-toggle], [data-markup-toggler], details > summary')];
        for (const tg of togglerTriggers) {
          const slotLbl = extractWowheadSlotFromLabel(whTxt(tg));
          if (!slotLbl) continue;
          const targetId = tg.getAttribute('data-toggle') || tg.getAttribute('data-markup-toggler') || '';
          let panel = targetId ? document.getElementById(targetId) : null;
          if (!panel) panel = tg.nextElementSibling;
          if (!panel && tg.parentElement) panel = tg.parentElement.nextElementSibling;
          if (panel) extractPerSlotContainer(panel, slotLbl);
        }

        // 2B-headings. Scan ALL per-slot headings (h2/h3/h4) without letting an earlier Pre-Raid H2 silence H3 slot ladders!
        let inNonGearSection = false;
        for (const h of headings) {
          const htRaw = whTxt(h);
          const htLow = htRaw.toLowerCase();
          if (/^H2$/i.test(h.tagName)) {
            inNonGearSection = /enchant|consumable|gem|profession|talent|stat\\s+priority|set\\s+bonus|macro|addon/.test(htLow);
          }
          if (inNonGearSection) continue;

          const slotMatch = extractWowheadSlotFromLabel(htRaw);
          if (!slotMatch) continue;

          let cur = h.nextElementSibling;
          if (!cur && h.parentElement && h.parentElement !== root && /^DIV|HEADER|SECTION$/i.test(h.parentElement.tagName)) {
            cur = h.parentElement.nextElementSibling;
          }
          for (let k = 0; k < 16 && cur; k++) {
            if (/^H[1-4]$/.test(cur.tagName)) break;
            if (cur.querySelector && cur.querySelector('h2, h3') && k > 0) break;
            extractPerSlotContainer(cur, slotMatch);
            cur = cur.nextElementSibling;
          }
        }

        // 2C. Phase-aware overview table sweep (catches multi-phase summary tables!)
        for (const tbl of root.querySelectorAll('table')) {
          if (whIsEnchantTbl(tbl)) continue;
          const prevH = getPrecedingHeadingText(tbl);
          const hp = headingPhaseOf(prevH);
          if (targetIsPre && hp === 'raid') continue;
          const rows = [...tbl.querySelectorAll('tr')];
          if (rows.length < 3) continue;
          const itemCol = whDetectItemCol(tbl, 1);
          for (const tr of rows) {
            const tds = [...tr.querySelectorAll('th, td')];
            if (tds.length < 2) continue;
            const c0Head = whTxt(tds[0]).split(/\\(|\\n/)[0].trim();
            if (!SLOT_HDR_RE.test(c0Head)) continue;
            const anchors = whCellItemAnchors(tds[itemCol] || tds[1]);
            const src = tds.length >= 3 ? whTxt(tds[2]) : '';
            for (const a of anchors) {
              const nm = whAnchorName(a);
              if (nm) addSlotCandidate(sMap, sOrder, c0Head, { name: nm, id: parseItemId(a), source: src });
            }
          }
        }

        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });

        // Compact DOM diagnostic if Wowhead only yielded sparse alternatives
        const totalAlts = rawSlots.reduce((acc, s) => acc + Math.max(0, (s.candidates || []).length - 1), 0);
        if (totalAlts < 6) {
          const hSample = headings.map(h => whTxt(h)).filter(t => t && t.length <= 50).slice(0, 10).join(' | ');
          window.__whDiagNote = 'Wowhead DOM: ' + root.querySelectorAll('table').length + ' tables, ' + togglerTriggers.length + ' togglers, ' + root.querySelectorAll('a[href*="item="]').length + ' item links (' + totalAlts + ' alts parsed). Headings: ' + hSample;
        }
      }

      // -----------------------------------------------------------------------
      // PARSER 3: wowtbc.gg
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'wowtbc') {
        const sMap = new Map();
        const sOrder = [];
        for (const tr of root.querySelectorAll('tr')) {
          const cells = [...tr.querySelectorAll('th, td')];
          if (cells.length < 3) continue;
          const cellTexts = cells.map(c => (c.innerText || '').replace(/\\s+/g, ' ').trim());
          const slotIdx = cellTexts.findIndex(t => SLOT_HDR_RE.test(t.split('(')[0].trim()));
          if (slotIdx === -1) continue;
          const slotLbl = cellTexts[slotIdx].split('(')[0].trim();
          const enchCell = cellTexts.find((t, i) => i !== slotIdx && ENCHANT_TXT_RE.test(t)) || '';
          const itemAnchor = [...tr.querySelectorAll('a')].find(a => isItemLink(a) && !isMatOrTokenAnchor(a) && !ENCHANT_TXT_RE.test((a.innerText || '').trim()));
          let itemName = itemAnchor ? cleanItemName(itemAnchor.innerText || '') : '';
          let itemId = itemAnchor ? parseItemId(itemAnchor) : null;
          if (!itemName) {
            const guessIdx = slotIdx >= 2 ? 0 : (slotIdx === 1 ? 0 : 1);
            itemName = cleanItemName(cellTexts[guessIdx] || '');
          }
          const srcParts = cellTexts.filter((t, i) => i !== slotIdx && t !== enchCell && t !== itemName && !NOISE_ITEM_RE.test(t) && t.length >= 2 && t.length <= 55);
          if (itemName && !isBadCandidateName(itemName)) {
            addSlotCandidate(sMap, sOrder, slotLbl, { name: itemName, id: itemId, source: srcParts.reverse().join(' — ') }, enchCell);
          }
        }
        if (sOrder.length < 5) {
          const lines = fullText.split('\\n').map(l => l.replace(/[ \\t]+/g, ' ').trim()).filter(Boolean);
          for (let i = 0; i < lines.length; i++) {
            const ln = lines[i];
            if (!SLOT_HDR_RE.test(ln.split('(')[0].trim())) continue;
            const slotLbl = ln.split('(')[0].trim();
            const prev1 = lines[i - 1] || '';
            const prev2 = lines[i - 2] || '';
            const next1 = lines[i + 1] || '';
            const next2 = lines[i + 2] || '';
            const nextLooksLikeSource = ZONE_HINT_RE.test(next2) || ZONE_HINT_RE.test(next1) || /\\b(Barrow Deeps|Hyjal Summit|Onyxia|Blackrock|Stratholme|Scholomance|Dire Maul|Quest|Reputation|Crafted)\\b/i.test(next1 + ' ' + next2);
            if (nextLooksLikeSource && prev1 && !SLOT_HDR_RE.test(prev1) && !ZONE_HINT_RE.test(prev1) && !NOISE_ITEM_RE.test(prev1)) {
              const ench = ENCHANT_TXT_RE.test(prev1) ? prev1 : '';
              const itemNm = ench ? prev2 : prev1;
              const srcParts = [];
              if (next2 && !SLOT_HDR_RE.test(next2) && !NOISE_ITEM_RE.test(next2) && ZONE_HINT_RE.test(next2)) srcParts.push(next2);
              if (next1 && !SLOT_HDR_RE.test(next1) && !NOISE_ITEM_RE.test(next1)) srcParts.push(next1);
              if (itemNm && !isBadCandidateName(itemNm)) {
                addSlotCandidate(sMap, sOrder, slotLbl, { name: itemNm, id: linkIdByName.get(cleanItemName(itemNm).toLowerCase()) || null, source: srcParts.join(' — ') }, ench);
              }
            }
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // PARSER 4: Zockify (Wrapper-immune TreeWalker across headings + cards!)
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'zockify') {
        const sMap = new Map();
        const sOrder = [];
        const targetIsPre = prefs.phase === 'preraid';
        let inTargetPhase = true;
        let curSlot = '';
        let curEnch = '';
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        let el;
        while ((el = walker.nextNode())) {
          if (/^H2$/i.test(el.tagName)) {
            const t = (el.innerText || '').toLowerCase();
            if (/pre[-\\s]?raid\\s+bis/.test(t)) inTargetPhase = targetIsPre;
            else if (/raid\\s+bis/.test(t)) inTargetPhase = !targetIsPre;
            else if (/enchant|consumable|talent|rotation|macro|stat\\s+priority/.test(t)) inTargetPhase = false;
            curSlot = ''; curEnch = '';
          }
          if (!inTargetPhase) continue;
          if (/^(H3|H4|STRONG|DT|TH)$/i.test(el.tagName)) {
            const ht = (el.innerText || '').replace(/\\s+/g, ' ').trim();
            const hHead = ht.split(/\\(|\\n|—|:/)[0].trim();
            if (SLOT_HDR_RE.test(hHead)) {
              curSlot = hHead;
              const em = ht.match(/\\(([^)]{3,55})\\)/);
              curEnch = (em && /\\+\\d|intellect|spirit|healing|spell|mp5|armor|haste|crit|resistance|speed/i.test(em[1])) ? em[1].trim() : '';
            }
          } else if (curSlot && el.tagName === 'A' && !isMatOrTokenAnchor(el)) {
            const href = el.getAttribute('href') || '';
            if (/quest=|npc=|zone=/i.test(href)) continue;
            const nm = cleanItemName(el.innerText || '');
            if (!isBadCandidateName(nm) && (isItemLink(el) || /wowhead|zockify|item/i.test(href) || el.closest('li, td'))) {
              addSlotCandidate(sMap, sOrder, curSlot, { name: nm, id: parseItemId(el), source: '' }, curEnch);
            }
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // PARSER 5: wowforeverbislist.com (DOM-first anchor extraction + hardened text fallback!)
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'wowforeverbislist') {
        const sMap = new Map();
        const sOrder = [];

        // 5A. Walk document in order: slot labels -> item <a> links (never glued to set badges or "· Healing Power"!)
        let domSlot = '';
        let stopDom = false;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        let el;
        while ((el = walker.nextNode()) && !stopDom) {
          const tag = el.tagName;
          const ownTxt = (el.childNodes.length === 1 && el.childNodes[0].nodeType === 3)
            ? el.childNodes[0].textContent.replace(/\\s+/g, ' ').trim()
            : '';
          if (/^H[2-3]$/.test(tag) && /^(set bonuses|stat totals|stat priority|enchants)/i.test((el.textContent || '').trim()) && sOrder.length >= 8) {
            stopDom = true;
            break;
          }
          if (ownTxt && ownTxt.length <= 24 && SLOT_HDR_RE.test(ownTxt.split('(')[0].trim())) {
            domSlot = ownTxt.split('(')[0].trim();
            continue;
          }
          if (domSlot && tag === 'A' && isItemLink(el) && !isMatOrTokenAnchor(el)) {
            const nm = cleanItemName(el.textContent || el.innerText || '');
            if (isBadCandidateName(nm)) continue;
            // Read nearest row/card container for Drop/Vendor/Quest source, EP delta, and "· Enchant"
            let rowEl = el.closest('tr, li, article, [class*="row"], [class*="item"], [class*="alt"], [class*="card"]') || el.parentElement;
            if (rowEl && rowEl.querySelectorAll('a[href*="item="]').length > 3 && el.parentElement) {
              rowEl = el.parentElement;
            }
            const rTxt = rowEl ? (rowEl.innerText || rowEl.textContent || '').replace(/\\s+/g, ' ').trim() : '';
            let src = '';
            let delta = '';
            let ench = '';
            const srcM = rTxt.match(/(?:Drop|Vendor|Quest|Crafted|Reputation|PvP):\\s*([^\\n]+?)(?=\\s*(?:-?\\d+(?:\\.\\d+)?\\s*EP|⇅|$))/i);
            if (srcM) src = srcM[1].trim();
            const dM = rTxt.match(/(-?\\d+(?:\\.\\d+)?\\s*EP)/i);
            if (dM) delta = dM[1].trim();
            const eM = rTxt.match(/·\\s*([A-Za-z0-9 +'-]{3,42}?)(?=\\s*(?:Drop:|Vendor:|Quest:|Crafted:|Reputation:|-?\\d+(?:\\.\\d+)?\\s*EP|$))/);
            if (eM && (BARE_ENCHANT_LABEL_RE.test(eM[1].trim()) || ENCHANT_TXT_RE.test(eM[1].trim()))) {
              ench = eM[1].trim();
            }
            addSlotCandidate(sMap, sOrder, domSlot, { name: nm, id: parseItemId(el), source: src, delta }, ench);
          }
        }

        // 5B. Hardened text-line fallback (splits "Item · Enchant", strips glued set names, never lets enchant/set pills overwrite item!)
        if (sOrder.length < 5) {
          const lines = fullText.split('\\n').map(l => l.replace(/[ \\t]+/g, ' ').trim()).filter(Boolean);
          let curSlot = '', pendingName = '', pendingId = null, pendingEnch = '';
          for (let i = 0; i < lines.length; i++) {
            const ln = lines[i];
            if (/^(set bonuses|stat totals|stat priority|enchants|holy priest stat)/i.test(ln)) break;
            if (SLOT_HDR_RE.test(ln.split('(')[0].trim())) {
              curSlot = ln.split('(')[0].trim();
              pendingName = ''; pendingId = null; pendingEnch = '';
              continue;
            }
            if (!curSlot) continue;
            if (/^(?:Drop|Vendor|Quest|Crafted|Reputation|PvP):/i.test(ln)) {
              if (pendingName) {
                const src = ln.replace(/-?\\d+(?:\\.\\d+)?\\s*EP.*$/i, '').replace(/^(?:Drop|Vendor|Quest|Crafted|Reputation|PvP):\\s*/i, '').trim();
                const dM = ln.match(/(-?\\d+(?:\\.\\d+)?\\s*EP)/i);
                addSlotCandidate(sMap, sOrder, curSlot, { name: pendingName, id: pendingId, source: src, delta: dM ? dM[1] : '' }, pendingEnch);
                pendingName = ''; pendingId = null; pendingEnch = '';
              }
              continue;
            }
            // Check for "Item Name · Enchant Label" on a single line
            const dotParts = ln.split(/\\s*·\\s*/);
            if (dotParts.length >= 2) {
              const maybeEnch = dotParts[dotParts.length - 1].trim();
              if (BARE_ENCHANT_LABEL_RE.test(maybeEnch) || ENCHANT_TXT_RE.test(maybeEnch)) {
                pendingEnch = maybeEnch;
              }
            }
            const rawTrim = ln.replace(/^·\\s*/, '').trim();
            if (BARE_ENCHANT_LABEL_RE.test(rawTrim) || ENCHANT_TXT_RE.test(rawTrim)) {
              pendingEnch = rawTrim;
              continue;
            }
            if (SET_BADGE_NAME_RE.test(rawTrim)) continue;
            if (/EP\\b|⇅/.test(ln)) continue;
            const clean = cleanItemName(ln);
            if (!isBadCandidateName(clean) && clean.length <= 58) {
              pendingName = clean;
              pendingId = linkIdByName.get(clean.toLowerCase()) || null;
            }
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // PARSER 6: classicwowforever.com (DOM slot-card walker + #2-#6 alts!)
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'classicwowforever') {
        const sMap = new Map();
        const sOrder = [];
        // Walk every card/section that contains a slot badge + item links
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        let curSlot = '';
        let stop = false;
        let el;
        while ((el = walker.nextNode()) && !stop) {
          const tag = el.tagName;
          const ownTxt = (el.childNodes.length === 1 && el.childNodes[0].nodeType === 3) ? el.childNodes[0].textContent.trim() : '';
          if (/^H[2-3]$/.test(tag) && /enchant|consumable|pre-raid/i.test(el.innerText || '') && sOrder.length >= 10) { stop = true; break; }
          if (ownTxt && ownTxt.length <= 24 && SLOT_HDR_RE.test(ownTxt.split('(')[0].trim())) {
            curSlot = ownTxt.split('(')[0].trim();
            continue;
          }
          if (curSlot && tag === 'A' && isItemLink(el) && !isMatOrTokenAnchor(el)) {
            const nm = cleanItemName(el.innerText || '');
            if (!isBadCandidateName(nm)) {
              addSlotCandidate(sMap, sOrder, curSlot, { name: nm, id: parseItemId(el), source: '' });
            }
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // PARSER 7: Mobalytics (__NEXT_DATA__ + Visual Paperdoll Slot Scan!)
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'mobalytics') {
        const sMap = new Map();
        const sOrder = [];
        try {
          const nextEl = document.getElementById('__NEXT_DATA__');
          if (nextEl && nextEl.textContent) {
            const visited = new Set();
            const parsed = JSON.parse(nextEl.textContent);
            function walk(obj, depth) {
              if (!obj || typeof obj !== 'object' || depth > 14 || visited.has(obj)) return;
              visited.add(obj);
              if (Array.isArray(obj)) { for (const it of obj) walk(it, depth + 1); return; }
              const slotField = obj.slot || obj.slotName || obj.equipmentSlot || obj.itemSlot || '';
              const nameField = obj.name || obj.itemName || obj.title || (obj.item && obj.item.name) || '';
              const idField = obj.wowheadId || obj.gameId || obj.itemId || (obj.item && (obj.item.wowheadId || obj.item.gameId || obj.item.id)) || null;
              if (typeof slotField === 'string' && typeof nameField === 'string' && SLOT_HDR_RE.test(slotField.trim()) && nameField.trim().length >= 3 && nameField.trim().length <= 68) {
                const numId = (typeof idField === 'number' && idField > 100 && idField < 400000) ? idField : null;
                addSlotCandidate(sMap, sOrder, slotField.trim(), { name: nameField.trim(), id: numId, source: '' });
              }
              for (const k of Object.keys(obj)) {
                if (typeof obj[k] === 'object') walk(obj[k], depth + 1);
              }
            }
            walk(parsed, 0);
          }
        } catch (_) {}

        if (sOrder.length < 5) {
          const normText = fullText
            .replace(/(Off-Hand|Main-Hand|Main Hand|Ring\\s*1|Ring\\s*2|Trinket\\s*1|Trinket\\s*2|Shoulders|Bracers|Head|Neck|Shoulder|Cloak|Back|Chest|Wrist|Hands|Gloves|Waist|Belt|Legs|Feet|Boots|Ranged|Wand)(Empty|[A-Z])/g, '$1\\n$2');
          const lines = normText.split('\\n').map(l => l.replace(/[ \\t]+/g, ' ').trim()).filter(Boolean);
          let curSlot = '';
          for (let i = 0; i < lines.length; i++) {
            const ln = lines[i];
            if (SLOT_HDR_RE.test(ln)) { curSlot = ln; continue; }
            if (curSlot && !/^(empty|none)$/i.test(ln) && !isBadCandidateName(ln) && !/[.?!]$/.test(ln)) {
              addSlotCandidate(sMap, sOrder, curSlot, { name: ln, id: linkIdByName.get(cleanItemName(ln).toLowerCase()) || null, source: '' });
              curSlot = '';
            } else if (/^(empty|none)$/i.test(ln)) curSlot = '';
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // PARSER 7B: SixtySim (Clean flat Phase 1 BiS + 6-9 ranked alts w/ HPS/DPS deltas!)
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'sixtysim') {
        const sMap = new Map();
        const sOrder = [];
        const lines = fullText.split('\\n').map(l => l.replace(/[ \\t]+/g, ' ').trim()).filter(Boolean);
        let curSlot = '';
        let inPhase1 = false;
        const SLOT_START_RE = /^(Head|Neck|Shoulder|Shoulders|Back|Chest|Wrist|Hands|Waist|Legs|Feet|Finger|Ring\\s*[12]?|Trinket\\s*[12]?|Main\\s*Hand|Off[-\\s]?Hand|Two[-\\s]?Hand|Weapon|Wand|Ranged)\\b\\s*(.*)$/i;

        // First walk DOM lists/cards under Phase 1 gear section (gives exact item IDs & links!)
        const allSections = [...root.querySelectorAll('section, article, div, ul, ol')];
        for (const h of root.querySelectorAll('h1, h2, h3, h4')) {
          const ht = (h.innerText || h.textContent || '').trim().toLowerCase();
          const wantPre = prefs.phase === 'preraid';
          if ((wantPre && /pre[-\\s]?raid/.test(ht)) || (!wantPre && /phase\\s*1\\s*gear|phase\\s*1\\s*bis|raid\\s*bis/.test(ht))) {
            let cur = h.nextElementSibling;
            for (let step = 0; step < 25 && cur; step++) {
              if (/^H[1-2]$/.test(cur.tagName)) break;
              for (const li of cur.querySelectorAll('li')) {
                const liTxt = (li.textContent || '').replace(/\\s+/g, ' ').trim();
                const sm = liTxt.match(SLOT_START_RE);
                if (!sm) continue;
                const slotLbl = sm[1].trim();
                const anchors = [...li.querySelectorAll('a')].filter(a => !isMatOrTokenAnchor(a));
                for (const a of anchors) {
                  const nm = cleanItemName(a.textContent || '');
                  if (isBadCandidateName(nm)) continue;
                  // Look at surrounding text for -X.XX HPS/DPS delta & drop source
                  const par = a.closest('div, p, tr, span') || a.parentElement;
                  const pTxt = par ? (par.textContent || '').replace(/\\s+/g, ' ').trim() : liTxt;
                  const dm = pTxt.match(/([−\\-+]\\d+(?:\\.\\d+)?\\s*(?:HPS|DPS|%))/i);
                  let src = '';
                  const smSrc = pTxt.match(/(?:drops\\s+from|sold\\s+by|crafted|quest\\s+reward:|tier\\s*1\\s*piece\\s+for|world\\s+drop|reissued\\s+Dungeon\\s+Set\\s+2)[^−\\-+\\n]{0,70}/i);
                  if (smSrc) src = smSrc[0].trim();
                  let ench = '';
                  const em = pTxt.match(/(Enchant\\s+[A-Za-z -]+|Lesser Arcanum[A-Za-z ()]+|Arcanum of[A-Za-z ()]+|Mystic Rugged[A-Za-z ]+)/i);
                  if (em) ench = em[1].trim();
                  addSlotCandidate(sMap, sOrder, slotLbl, { name: nm, id: parseItemId(a), source: src, delta: dm ? dm[1] : '' }, ench);
                }
              }
              cur = cur.nextElementSibling;
            }
          }
        }
        // Fallback text-line scanner if SixtySim renders items without <a> tags
        if (sOrder.length < 5) {
          for (let i = 0; i < lines.length; i++) {
            const ln = lines[i];
            if (/^phase\\s*1\\s*gear/i.test(ln)) { inPhase1 = true; continue; }
            if (inPhase1 && /^pre[-\\s]?raid|^enchants|^consumables/i.test(ln) && sOrder.length >= 10) break;
            if (!inPhase1) continue;
            if (SLOT_HDR_RE.test(ln)) { curSlot = ln; continue; }
            if (!curSlot) continue;
            const dm = ln.match(/([−\\-+]\\d+(?:\\.\\d+)?\\s*(?:HPS|DPS))/i);
            const nmCandidate = cleanItemName(ln.replace(/\\d{2,3}$/, '').split(/[−\\-+]/)[0]);
            if (nmCandidate && !isBadCandidateName(nmCandidate) && !/^(drops|sold|crafted|tier|reissued|world|quest|enchant|\\d+\\s+more)/i.test(nmCandidate)) {
              addSlotCandidate(sMap, sOrder, curSlot, { name: nmCandidate, id: linkIdByName.get(nmCandidate.toLowerCase()) || null, source: '', delta: dm ? dm[1] : '' });
            }
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      // -----------------------------------------------------------------------
      // UNIVERSAL FALLBACK (All Classes, Any Site: Table + DOM TreeWalker!)
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5) {
        const sMap = new Map();
        const sOrder = [];
        const tables = [...root.querySelectorAll('table')].filter(t => t.offsetParent !== null && !isEnchantTable(t));
        for (const tbl of tables) {
          const rows = [...tbl.querySelectorAll('tr')];
          if (rows.length < 3) continue;
          const itemCol = detectTableItemColIdx(tbl, 1);
          let hits = 0;
          for (const tr of rows) {
            const cells = [...tr.querySelectorAll('th, td')];
            if (cells.length < 2) continue;
            const c0Text = (cells[0].innerText || '').replace(/\\s+/g, ' ').trim();
            const c0Head = c0Text.split(/\\(|\\n/)[0].trim();
            if (!SLOT_HDR_RE.test(c0Head)) continue;
            const enchM = c0Text.match(/\\(([^)]{2,45})\\)/);
            const enchant = enchM ? enchM[1].trim() : '';
            const itemAnchors = getRowItemAnchors(tr, cells, itemCol);
            const srcCell = cells.length >= 3 ? (cells[2].innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80) : '';
            if (itemAnchors.length > 0) {
              for (const a of itemAnchors) {
                addSlotCandidate(sMap, sOrder, c0Head, { name: a.innerText || '', id: parseItemId(a), source: srcCell }, enchant);
                hits++;
              }
            } else {
              const c1Text = cleanItemName((cells[itemCol] || cells[1]).innerText || '');
              if (!isBadCandidateName(c1Text)) {
                addSlotCandidate(sMap, sOrder, c0Head, { name: c1Text, id: null, source: srcCell }, enchant);
                hits++;
              }
            }
          }
          if (hits >= 5) break;
        }
        // Final DOM TreeWalker fallback for card-based guides without <table>
        if (sOrder.length < 5) {
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
          let curSlot = '';
          let el;
          while ((el = walker.nextNode())) {
            const ownTxt = (el.childNodes.length === 1 && el.childNodes[0].nodeType === 3) ? el.childNodes[0].textContent.trim() : '';
            if (ownTxt && ownTxt.length <= 28 && SLOT_HDR_RE.test(ownTxt.split('(')[0].trim())) {
              curSlot = ownTxt.split('(')[0].trim();
            } else if (curSlot && el.tagName === 'A' && isItemLink(el) && !isMatOrTokenAnchor(el)) {
              const nm = cleanItemName(el.innerText || '');
              if (!isBadCandidateName(nm)) addSlotCandidate(sMap, sOrder, curSlot, { name: nm, id: parseItemId(el), source: '' });
            }
          }
        }
        for (const h of sOrder) rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
      }

      return {
        title,
        finalUrl: location.href,
        preRaidOnly,
        remoteDate,
        engineHash,
        pageEnchants,
        diagNote: window.__whDiagNote || '',
        rawSlots: rawSlots.slice(0, 40)
      };
      } catch (e) {
        return { __execError: (e && (e.message || String(e))) || 'Unknown scraper error' };
      }
    })()`);

    if (extracted && extracted.__execError) {
      throw new Error(`Scraper error on ${provider}: ${extracted.__execError}`);
    }

    // Handle Google Sheets offscreen waffleRows if CSV returned HTML
    let slots = {};
    if (provider === "gsheet" && extracted && Array.isArray(extracted.waffleRows) && extracted.waffleRows.length > 0) {
      slots = parseSlotRowsFromMatrix(extracted.waffleRows, phase);
    } else {
      let ringCount = 0;
      let trinkCount = 0;
      const pageEnchants = (extracted && extracted.pageEnchants) || {};

      for (const rs of (extracted && extracted.rawSlots) || []) {
        const mapped = normalizeParsedBisSlot(rs.slotLabel, ringCount, trinkCount);
        if (!mapped) continue;
        ringCount = mapped.ring;
        trinkCount = mapped.trink;

        const cands = (rs.candidates || []).filter(c => c && c.name);
        if (!cands.length) continue;

        const fallbackEnch = rs.enchant || pageEnchants[mapped.slotId] || "";
        if (mapped.multi && cands.length >= 2) {
          const s1 = mapped.slotBase + "1";
          const s2 = mapped.slotBase + "2";
          if (!slots[s1]) {
            slots[s1] = {
              enchant: fallbackEnch,
              candidates: cands.map((c, idx) => ({ rank: idx + 1, id: c.id || null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" }))
            };
          }
          if (!slots[s2]) {
            const shifted = [cands[1], cands[0], ...cands.slice(2)];
            slots[s2] = {
              enchant: fallbackEnch,
              candidates: shifted.map((c, idx) => ({ rank: idx + 1, id: c.id || null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" }))
            };
          }
        } else {
          if (!slots[mapped.slotId]) {
            slots[mapped.slotId] = {
              enchant: fallbackEnch,
              candidates: cands.map((c, idx) => ({ rank: idx + 1, id: c.id || null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" }))
            };
          } else {
            const existing = slots[mapped.slotId];
            const seen = new Set(existing.candidates.map(x => String(x.name || "").toLowerCase()));
            for (const c of cands) {
              if (!seen.has(c.name.toLowerCase()) && existing.candidates.length < 8) {
                seen.add(c.name.toLowerCase());
                existing.candidates.push({ rank: existing.candidates.length + 1, id: c.id || null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" });
              }
            }
            if (!existing.enchant && fallbackEnch) existing.enchant = fallbackEnch;
          }
        }
      }
    }

    // UNIVERSAL PRE-RAID PHASE GUARD (All Classes): strip explicit Phase 1 Raid drops from Pre-Raid lists!
    let strippedRaidDrops = 0;
    if (phase === "preraid") {
      for (const [slotId, entry] of Object.entries(slots)) {
        if (!entry || !Array.isArray(entry.candidates)) continue;
        const nonRaid = entry.candidates.filter(c => !isExplicitRaidCandidate(c));
        if (nonRaid.length > 0 && nonRaid.length < entry.candidates.length) {
          strippedRaidDrops += (entry.candidates.length - nonRaid.length);
          entry.candidates = nonRaid.map((c, i) => ({ ...c, rank: i + 1 }));
        } else if (nonRaid.length === 0 && entry.candidates.length > 0) {
          // Entire slot only had Raid drops (e.g. guide only lists Raid on this tab) -> drop slot so it doesn't show Raid BiS as Pre-Raid!
          strippedRaidDrops += entry.candidates.length;
          delete slots[slotId];
        }
      }
    }

    const slotCount = Object.keys(slots).length;
    if (slotCount < 3) {
      return {
        ok: false,
        provider,
        url,
        slotCount,
        error: phase === "preraid" && strippedRaidDrops >= 5
          ? `This ${provider} page only exposed Raid items to the scraper (filtered ${strippedRaidDrops} raid drop(s)). Click ↗ to open the Pre-Raid tab or paste rows via Import Sheet.`
          : `Only parsed ${slotCount} slot(s) from ${provider}. Click ↗ to view the page or paste rows via Import Sheet / JSON.`
      };
    }

    const idHits = await enrichBisSlotsForeverIds(slots, opts);
    const contentHash = hashBisSlots(slots);
    const remoteStamp = [extracted.remoteDate || "", extracted.engineHash || "", contentHash].filter(Boolean).join("|");

    return {
      ok: true,
      provider,
      url: extracted.finalUrl || url,
      title: extracted.title || "",
      phase: (extracted.preRaidOnly && (provider === "mythicsim" || provider === "mobalytics")) ? "preraid" : phase,
      preRaidOnly: !!extracted.preRaidOnly,
      slotCount,
      idHits,
      remoteDate: extracted.remoteDate || "",
      engineHash: extracted.engineHash || "",
      contentHash,
      remoteStamp,
      fetchedAt: Date.now(),
      diagNote: (extracted && extracted.diagNote) || "",
      slots
    };
  } catch (err) {
    return { ok: false, provider, url, error: err.message || String(err) };
  } finally {
    if (timer) clearTimeout(timer);
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch (_) {}
    }
  }
}


// ==============================================================================
// Wowhead Live DOM & Markup Inspector (v1.23.0 — Zero-Guesswork Diagnostic)
// Captures exact headings, tables, tabs/togglers, WH.Markup BBCode snippets,
// and exact ancestor paths around key items so Wowhead parsing is deterministic!
// ==============================================================================
async function inspectWowheadPageStructure(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!/^https?:\/\/.*wowhead\.com/i.test(url)) {
    return { ok: false, error: "Please pass a valid Wowhead guide URL." };
  }
  let win = null;
  let timer = null;
  try {
    win = new BrowserWindow({
      show: false,
      width: 1360,
      height: 940,
      webPreferences: {
        partition: SESSION_PARTITION,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

    await new Promise((resolve, reject) => {
      let settled = false;
      let finishWaitTimer = null;
      const done = (fn, val) => {
        if (settled) return;
        settled = true;
        if (finishWaitTimer) clearTimeout(finishWaitTimer);
        fn(val);
      };
      timer = setTimeout(() => done(resolve, true), 16000);
      win.webContents.once("dom-ready", () => {
        finishWaitTimer = setTimeout(() => done(resolve, true), 4500);
      });
      win.webContents.once("did-finish-load", () => {
        if (finishWaitTimer) clearTimeout(finishWaitTimer);
        setTimeout(() => done(resolve, true), 1500);
      });
      win.webContents.on("did-fail-load", (_e, code, desc, _failedUrl, isMainFrame) => {
        if (!isMainFrame || code === -3 || code === -20) return;
        done(reject, new Error(`Load failed (${code}): ${desc || ""}`));
      });
      win.loadURL(url).catch(err => {
        const msg = String((err && err.message) || err);
        if (/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT|-3|-20/i.test(msg)) return;
        done(reject, err);
      });
    });

    if (win.isDestroyed()) throw new Error("Inspector window closed");

    const report = await win.webContents.executeJavaScript(`(() => {
      const root = document.querySelector('#guide-body, .guide-body, main, article') || document.body;
      const txt = (el) => (el ? String(el.textContent || '').replace(/\\s+/g, ' ').trim() : '');
      const describeEl = (el) => {
        if (!el || !el.tagName) return '';
        let s = el.tagName.toLowerCase();
        if (el.id) s += '#' + el.id;
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/).slice(0, 3).join('.') : '';
        if (cls) s += '.' + cls;
        return s;
      };
      const ancestorPath = (el) => {
        const p = [];
        let c = el;
        for (let i = 0; i < 8 && c && c !== document.body; i++) {
          p.unshift(describeEl(c));
          c = c.parentElement;
        }
        return p.join(' > ');
      };

      // 1. Check for raw WH.Markup.printHtml BBCode inside <script> tags
      let bbcodeHit = null;
      for (const sc of document.querySelectorAll('script')) {
        const s = sc.textContent || '';
        if (s.includes('WH.Markup.printHtml') || s.includes('[table') || s.includes('[tabs')) {
          const idxHead = s.search(/Head|Helm|Halo of Conviction|Headdress of Enduring Faith/i);
          bbcodeHit = {
            totalLen: s.length,
            hasPrintHtml: s.includes('WH.Markup.printHtml'),
            hasTabsTag: s.includes('[tabs'),
            hasTogglerTag: s.includes('[toggler'),
            hasTableTag: s.includes('[table'),
            headSnippet: idxHead >= 0 ? s.slice(Math.max(0, idxHead - 250), idxHead + 1800) : s.slice(0, 1600)
          };
          break;
        }
      }

      // 2. Headings outline
      const headings = [...root.querySelectorAll('h1, h2, h3, h4')].slice(0, 60).map(h => ({
        tag: h.tagName,
        text: txt(h).slice(0, 90),
        parent: describeEl(h.parentElement)
      }));

      // 3. Tabs / Tablists / Togglers
      const tabWidgets = [...root.querySelectorAll('ul.tabs, [role="tablist"], .tabs, .markup-tabs-header, [class*="tab"]')].filter(el => el.children.length >= 2 && el.children.length <= 25).slice(0, 15).map(el => ({
        el: describeEl(el),
        nextSib: describeEl(el.nextElementSibling),
        labels: [...el.children].slice(0, 18).map(c => txt(c).slice(0, 35))
      }));

      const togglers = [...root.querySelectorAll('a.toggler, [data-toggle], [data-markup-toggler], .guide-toggler, details > summary, [class*="toggl"]')].slice(0, 25).map(el => ({
        el: describeEl(el),
        text: txt(el).slice(0, 70),
        dataToggle: el.getAttribute('data-toggle') || el.getAttribute('data-markup-toggler') || '',
        nextSib: describeEl(el.nextElementSibling)
      }));

      // 4. All tables inside root
      const tables = [...root.querySelectorAll('table')].slice(0, 30).map((tbl, i) => {
        const rows = [...tbl.querySelectorAll('tr')];
        const sampleRows = rows.slice(0, 4).map(tr => {
          const cells = [...tr.querySelectorAll('th, td')].map(c => {
            const links = [...c.querySelectorAll('a[href*="item="], a[data-wowhead*="item="]')].map(a => {
              const h = a.getAttribute('href') || a.getAttribute('data-wowhead') || '';
              const m = h.match(/item=(\\d+)/);
              return (txt(a) || '(empty)') + (m ? '#' + m[1] : '');
            });
            return txt(c).slice(0, 45) + (links.length ? ' [' + links.slice(0, 2).join(', ') + ']' : '');
          });
          return cells.join(' | ');
        });
        return {
          idx: i,
          el: describeEl(tbl),
          path: ancestorPath(tbl),
          visible: tbl.offsetParent !== null,
          rowCount: rows.length,
          sampleRows
        };
      });

      // 5. Find exact DOM location of key Head items & any links on the page
      const allItemLinks = [...root.querySelectorAll('a[href*="item="], a[data-wowhead*="item="]')];
      const probeNames = ['halo of conviction', 'headdress of enduring faith', 'virtuous crown', 'hood of twisted renewal', 'circlet of preserved moments'];
      const probeHits = [];
      for (const a of allItemLinks) {
        const nm = txt(a).toLowerCase();
        const href = (a.getAttribute('href') || '') + ' ' + (a.getAttribute('data-wowhead') || '');
        if (probeNames.some(p => nm.includes(p) || href.toLowerCase().includes(p.replace(/\\s+/g, '-')))) {
          const row = a.closest('tr, li, p, div');
          probeHits.push({
            text: txt(a).slice(0, 50),
            href: href.slice(0, 110),
            visible: a.offsetParent !== null,
            path: ancestorPath(a),
            rowText: row ? txt(row).slice(0, 140) : ''
          });
          if (probeHits.length >= 16) break;
        }
      }

      // 6. Check for related guide links (e.g., separate Pre-Raid URL or slot sub-pages!)
      const guideLinks = [...document.querySelectorAll('a[href*="/forever/guide/"]')].map(a => ({
        text: txt(a).slice(0, 60),
        href: a.getAttribute('href') || ''
      })).filter((v, idx, arr) => v.text && arr.findIndex(x => x.href === v.href) === idx).slice(0, 20);

      return {
        url: location.href,
        title: document.title || '',
        rootEl: describeEl(root),
        totalItemLinks: allItemLinks.length,
        bbcodeHit,
        headings,
        tabWidgets,
        togglers,
        tables,
        probeHits,
        guideLinks
      };
    })()`);

    return { ok: true, report };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    if (timer) clearTimeout(timer);
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch (_) {}
    }
  }
}

async function checkTrackedBisSources(sourcesList) {
  const list = Array.isArray(sourcesList) ? sourcesList.slice(0, 12) : [];
  const results = [];
  for (const src of list) {
    if (!src || !src.url || !/^https?:\/\//i.test(src.url)) continue;
    const provider = detectBisProvider(src.url, src.provider);
    if (provider === "mythicsim") {
      const stampRes = await checkMythicSimBisStamp().catch(e => ({ ok: false, error: e.message || String(e), url: src.url }));
      const prevStamp = String(src.remoteStamp || "");
      const hasUpdate = !!(stampRes.ok && prevStamp && stampRes.stamp && !prevStamp.startsWith(stampRes.stamp));
      results.push({ id: src.id || src.url, name: src.name || "MythicSim BiS", provider, url: src.url, ok: !!stampRes.ok, hasUpdate, latestStamp: stampRes.stamp || "", latestLabel: stampRes.latestLabel || stampRes.stamp || "", error: stampRes.error || "" });
    } else if (provider === "gsheet") {
      continue;
    } else {
      try {
        let res = { ok: false, error: "Unreachable" };
        try {
          const { body } = await fetchTextChromium(src.url, 6500);
          const lines = htmlToCleanLines(body);
          const text = lines.join("\n");
          const { bestIso, bestPretty } = extractBestDateFromContent(body, text, []);
          const snippetHash = crypto.createHash("sha1").update(String(text || "").slice(0, 6000).replace(/\s+/g, " ")).digest("hex").slice(0, 10);
          res = { ok: true, latestDate: bestIso || "", latestLabel: bestPretty ? `Updated ${bestPretty}` : `Page Checked`, stamp: `${bestIso || "nodate"}|${snippetHash}` };
        } catch (fetchErr) {
          res = { ok: false, error: fetchErr.message || String(fetchErr) };
        }
        const prevDate = String(src.remoteDate || "");
        const prevStamp = String(src.remoteCheckStamp || "");
        const hasUpdate = !!(res.ok && ((res.latestDate && prevDate && res.latestDate > prevDate) || (!res.latestDate && prevStamp && res.stamp !== prevStamp)));
        results.push({ id: src.id || src.url, name: src.name || provider, provider, url: src.url, ok: !!res.ok, hasUpdate, latestDate: res.latestDate || "", latestStamp: res.stamp || "", latestLabel: res.latestLabel || "", error: res.ok ? "" : (res.error || "Unreachable") });
      } catch (err) {
        results.push({ id: src.id || src.url, name: src.name || provider, provider, url: src.url, ok: false, hasUpdate: false, error: err.message || String(err) });
      }
    }
  }
  return { ok: true, results, checkedAt: Date.now() };
}

// ==============================================================================
// In-App Automated MythicSim Runner (v1.19.0)
// Runs Quick Sim, Best Gear & Droptimizer in a hidden offscreen Chromium window
// ==============================================================================
let activeSimWindow = null;
let activeSimCancelled = false;

function emitSimProgress(stage, pct, detail = "") {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("sim:progress", {
        stage: String(stage || ""),
        pct: Math.max(0, Math.min(100, Number(pct) || 0)),
        detail: String(detail || "")
      });
    }
  } catch (_) {}
}

async function runMythicSimAutoWindow(opts = {}) {
  const mode = (opts.mode === "bestgear" || opts.mode === "droptimizer") ? opts.mode : "quick";
  const exportJson = String(opts.exportJson || "").trim();
  const simUrl = "https://mythicsim.com/wow-forever/sim";

  if (!exportJson || exportJson.length < 15) {
    return {
      ok: false,
      fallbackUrl: simUrl,
      error: "No character export JSON ready yet. Sync via 🧩 Addon or paste your in-game /msim export into the override box."
    };
  }

  // Cancel any prior run cleanly
  if (activeSimWindow && !activeSimWindow.isDestroyed()) {
    try { activeSimWindow.destroy(); } catch (_) {}
    activeSimWindow = null;
  }
  activeSimCancelled = false;

  let win = null;
  let loadTimer = null;

  try {
    emitSimProgress("Loading MythicSim...", 10, "Opening hidden runner session");
    win = new BrowserWindow({
      show: false,
      width: 1320,
      height: 920,
      webPreferences: {
        partition: SESSION_PARTITION,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false
      }
    });
    activeSimWindow = win;
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

    await new Promise((resolve, reject) => {
      let settled = false;
      let finishWait = null;
      const done = (fn, val) => {
        if (settled) return;
        settled = true;
        if (finishWait) clearTimeout(finishWait);
        fn(val);
      };
      loadTimer = setTimeout(() => done(resolve, true), 16000);
      win.webContents.once("dom-ready", () => {
        finishWait = setTimeout(() => done(resolve, true), 4500);
      });
      win.webContents.once("did-finish-load", () => {
        if (finishWait) clearTimeout(finishWait);
        setTimeout(() => done(resolve, true), 1200);
      });
      win.webContents.on("did-fail-load", (_e, code, desc, _failedUrl, isMainFrame) => {
        if (!isMainFrame || code === -3 || code === -20) return;
        done(reject, new Error(`Failed to load MythicSim (${code}): ${desc || ""}`));
      });
      win.loadURL(simUrl).catch(err => {
        const msg = String((err && err.message) || err);
        if (/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT|-3|-20/i.test(msg)) return;
        done(reject, err);
      });
    });

    if (activeSimCancelled || !win || win.isDestroyed()) {
      return { ok: false, cancelled: true, error: "Sim cancelled." };
    }

    // 1. Wait for MythicSim SPA hydration
    emitSimProgress("Waiting for sim UI...", 22, "Detecting Import form");
    let hasForm = false;
    for (let i = 0; i < 12; i++) {
      if (activeSimCancelled || win.isDestroyed()) return { ok: false, cancelled: true, error: "Sim cancelled." };
      try {
        hasForm = await win.webContents.executeJavaScript(`(() => {
          const btns = [...document.querySelectorAll('button, [role="tab"], a')].map(e => (e.innerText || '').trim().toLowerCase());
          const hasTa = !!document.querySelector('textarea');
          return hasTa || btns.some(t => t === 'import' || t.includes('quick sim') || t.includes('droptimizer'));
        })()`);
        if (hasForm) break;
      } catch (_) {}
      await sleep(450);
    }

    // 2. Click Import tab if needed & inject character JSON
    emitSimProgress("Importing character gear...", 36, "Injecting synced export JSON");
    const serializedJson = JSON.stringify(exportJson);
    const importRes = await win.webContents.executeJavaScript(`(() => {
      function clickByText(patterns) {
        const els = [...document.querySelectorAll('button, [role="tab"], [role="button"], a')].filter(el => el.offsetParent !== null);
        for (const p of patterns) {
          for (const el of els) {
            const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
            if (t.length <= 42 && p.test(t)) {
              try { el.click(); return t; } catch (_) {}
            }
          }
        }
        return '';
      }
      if (!document.querySelector('textarea')) {
        clickByText([/^import$/i, /import character/i, /paste/i]);
      }
      const ta = document.querySelector('textarea');
      if (!ta) return { ok: false, reason: 'Could not find MythicSim import textarea' };
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      if (nativeSetter) nativeSetter.call(ta, ${serializedJson});
      else ta.value = ${serializedJson};
      ta.focus();
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true };
    })()`);

    if (!importRes || !importRes.ok) {
      return {
        ok: false,
        fallbackUrl: simUrl,
        error: `${(importRes && importRes.reason) || "MythicSim import box not found."} Use "Open MythicSim Tab ↗" to run manually.`
      };
    }

    await sleep(650);
    if (activeSimCancelled || win.isDestroyed()) return { ok: false, cancelled: true, error: "Sim cancelled." };

    // 3. Select requested mode tab & trigger Import / Run button
    const modeLabel = mode === "droptimizer" ? "Droptimizer" : (mode === "bestgear" ? "Best Gear" : "Quick Sim");
    emitSimProgress(`Starting ${modeLabel}...`, 48, "Submitting simulation job");
    const triggerRes = await win.webContents.executeJavaScript(`(() => {
      const mode = ${JSON.stringify(mode)};
      const els = [...document.querySelectorAll('button, [role="tab"], [role="button"]')].filter(el => el.offsetParent !== null && !el.disabled);
      function clickFirst(patterns) {
        for (const p of patterns) {
          for (const el of els) {
            const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
            if (t.length <= 44 && p.test(t)) {
              try { el.click(); return t; } catch (_) {}
            }
          }
        }
        return '';
      }
      // First load/parse character if an explicit Load/Import submit exists next to textarea
      const loadClicked = clickFirst([/^load character$/i, /^load export$/i, /^import character$/i, /^parse$/i]);
      const modePatterns = mode === 'droptimizer'
        ? [/^droptimizer/i, /droptimizer/i]
        : (mode === 'bestgear' ? [/^best gear/i, /^top gear/i] : [/^quick sim/i, /^simulate/i]);
      const modeClicked = clickFirst(modePatterns);
      const runClicked = clickFirst([/^run\\s+sim/i, /^simulate$/i, /^run\\s+droptimizer/i, /^run\\s+best\\s+gear/i, /^run$/i, /^find\\s+upgrades/i, /^start/i]);
      return { loadClicked, modeClicked, runClicked };
    })()`);

    // Second pass after load/mode transition if the Run button only renders once character loads
    await sleep(900);
    if (activeSimCancelled || win.isDestroyed()) return { ok: false, cancelled: true, error: "Sim cancelled." };
    await win.webContents.executeJavaScript(`(() => {
      const mode = ${JSON.stringify(mode)};
      const els = [...document.querySelectorAll('button, [role="button"]')].filter(el => el.offsetParent !== null && !el.disabled);
      function clickFirst(patterns) {
        for (const p of patterns) {
          for (const el of els) {
            const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
            if (t.length <= 44 && p.test(t)) {
              try { el.click(); return t; } catch (_) {}
            }
          }
        }
        return '';
      }
      if (mode === 'droptimizer') clickFirst([/^droptimizer/i]);
      else if (mode === 'bestgear') clickFirst([/^best gear/i, /^top gear/i]);
      clickFirst([/^run\\s+sim/i, /^simulate$/i, /^run\\s+droptimizer/i, /^run\\s+best\\s+gear/i, /^calculate/i, /^run$/i]);
    })()`).catch(() => {});

    // 4. Poll up to 42 seconds for simulation results + error messages
    const maxPolls = 42;
    let lastErrorHint = "";
    for (let p = 0; p < maxPolls; p++) {
      if (activeSimCancelled || !win || win.isDestroyed()) {
        return { ok: false, cancelled: true, error: "Sim cancelled." };
      }
      const pct = Math.min(94, 52 + Math.round((p / maxPolls) * 42));
      emitSimProgress(`Simulating (${modeLabel})...`, pct, `Waiting for MythicSim engine (${p + 1}s)`);

      const snap = await win.webContents.executeJavaScript(`(() => {
        const mode = ${JSON.stringify(mode)};
        const root = document.querySelector('main, article, #root, #app') || document.body;
        const txt = (root ? (root.innerText || '') : '').replace(/\\r/g, '');
        const engM = txt.match(/Engine\\s+([0-9a-f]{6,12})/i);
        const engineHash = engM ? engM[1].toLowerCase() : '';

        // Detect explicit MythicSim import error
        const errM = txt.match(/(could not parse[^\\n]{0,120}|unmarshal[^\\n]{0,120}|invalid json[^\\n]{0,120}|no items found[^\\n]{0,100}|unsupported[^\\n]{0,100})/i);
        if (errM) return { ready: false, errorHint: errM[1].trim() };

        // Look for baseline score (e.g. "412.6 HPS" or "845.2 DPS")
        const eqM = txt.match(/(?:Equipped|Baseline|Current|Estimated|Mean|Average)\\s+(?:HPS|DPS)[:\\s]*(\\d{2,5}(?:\\.\\d+)?)\\s*(HPS|DPS)?/i)
          || txt.match(/\\b(\\d{3,5}(?:\\.\\d+)?)\\s*(HPS|DPS)\\b/i);
        const metric = eqM ? (eqM[2] || (/DPS/i.test(eqM[0]) ? 'DPS' : 'HPS')).toUpperCase() : 'HPS';
        const scoreVal = eqM ? parseFloat(eqM[1]) : 0;
        const scoreStr = eqM ? (eqM[1] + ' ' + metric) : '';

        // Expand any "Show N more" rows if ready
        if (mode !== 'quick') {
          for (const b of document.querySelectorAll('button')) {
            const bt = (b.innerText || '').trim();
            if (/^show\\s+\\d+\\s+more$/i.test(bt) && b.offsetParent !== null) {
              try { b.click(); } catch (_) {}
            }
          }
        }

        // Scrape positive upgrade rows
        const upgrades = [];
        const seen = new Set();
        for (const a of root.querySelectorAll('a[href*="item="], a[data-wowhead*="item="]')) {
          const nm = (a.innerText || '').replace(/\\s+/g, ' ').trim();
          if (!nm || nm.length < 3 || nm.length > 72) continue;
          const href = (a.getAttribute('href') || '') + ' ' + (a.getAttribute('data-wowhead') || '');
          const idM = href.match(/item=(\\d+)/i);
          const itemId = idM ? parseInt(idM[1], 10) : null;
          const row = a.closest('tr, li, [role="row"]') || a.parentElement;
          const rTxt = row ? (row.innerText || '').replace(/\\s+/g, ' ').trim() : '';
          const gM = rTxt.match(/\\+\\s*(\\d+(?:\\.\\d+)?)\\s*(HPS|DPS)?/i);
          const pM = rTxt.match(/\\+\\s*(\\d+(?:\\.\\d+)?%)/);
          if (!gM && !pM) continue;
          const gainNum = gM ? parseFloat(gM[1]) : parseFloat(pM[1]);
          if (isNaN(gainNum) || gainNum <= 0) continue;
          const k = nm.toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          upgrades.push({
            item: nm,
            itemId,
            slot: '',
            source: 'MythicSim ' + (mode === 'bestgear' ? 'Best Gear' : 'Droptimizer'),
            category: 'Raid',
            gain: gM ? ('+' + gM[1] + ' ' + (gM[2] || metric) + (pM ? ' (+' + pM[1] + ')' : '')) : ('+' + pM[1]),
            gainNum
          });
        }
        upgrades.sort((a, b) => b.gainNum - a.gainNum);

        // Parse optional stat weights if present in results
        const weights = {};
        const wRegexes = [
          ['hit', /\\b(?:spell\\s+)?hit(?:\\s+rating)?\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['crit', /\\b(?:spell\\s+)?crit(?:\\s+rating)?\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['haste', /\\b(?:spell\\s+)?haste(?:\\s+rating)?\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['expertise', /\\bexpertise(?:\\s+rating)?\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['str', /\\bstrength\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['agi', /\\bagility\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['int', /\\bintellect\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['spi', /\\bspirit\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['sp', /\\bspell\\s+(?:damage|power)\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['heal', /\\bhealing(?:\\s+power)?\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['mp5', /\\bmana\\s+per\\s+5\\s*[:\\s]+(\\d+\\.\\d+)/i],
          ['ap', /\\battack\\s+power\\s*[:\\s]+(\\d+\\.\\d+)/i]
        ];
        if (/stat\\s+weights|ep\\s*:/i.test(txt)) {
          for (const [key, re] of wRegexes) {
            const m = txt.match(re);
            if (m) {
              const v = parseFloat(m[1]);
              if (!isNaN(v) && v >= 0 && v < 25) weights[key] = v;
            }
          }
        }

        const isDone = (mode === 'quick' && scoreVal > 0 && /edit and re-sim|share|ability breakdown|stat weights|dps|hps/i.test(txt))
          || (mode !== 'quick' && upgrades.length > 0);
        return {
          ready: isDone,
          scoreVal,
          scoreStr,
          metric,
          upgrades: upgrades.slice(0, 80),
          weights,
          engineHash,
          finalUrl: location.href,
          triggerMeta: ${JSON.stringify(triggerRes)}
        };
      })()`);

      if (snap && snap.errorHint) {
        lastErrorHint = snap.errorHint;
        if (/unmarshal|invalid json|could not parse/i.test(lastErrorHint)) {
          return {
            ok: false,
            fallbackUrl: simUrl,
            error: `MythicSim rejected the export JSON: ${lastErrorHint}. Paste a fresh in-game /msim export in the override box and try again.`
          };
        }
      }

      if (snap && snap.ready) {
        emitSimProgress("Done!", 100, snap.scoreStr || `${snap.upgrades.length} upgrade(s) found`);
        if (snap.upgrades && snap.upgrades.length > 0) {
          await enrichRouteItemsForever(snap.upgrades).catch(() => {});
        }
        return {
          ok: true,
          mode,
          metric: snap.metric || "HPS",
          baselineScore: snap.scoreStr || "",
          baselineVal: snap.scoreVal || 0,
          upgrades: snap.upgrades || [],
          weights: snap.weights || {},
          engineHash: snap.engineHash || "",
          resultUrl: snap.finalUrl || simUrl,
          ranAt: Date.now()
        };
      }
      await sleep(1000);
    }

    return {
      ok: false,
      fallbackUrl: simUrl,
      error: lastErrorHint
        ? `Timed out waiting for MythicSim results (${lastErrorHint}). Try opening MythicSim directly or pasting a fresh /msim export.`
        : "MythicSim did not return finished results within 42s (their button layout or queue time may have shifted). Click 'Open MythicSim Tab ↗' to run visibly."
    };
  } catch (err) {
    return {
      ok: false,
      fallbackUrl: simUrl,
      error: err.message || String(err)
    };
  } finally {
    if (loadTimer) clearTimeout(loadTimer);
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch (_) {}
    }
    if (activeSimWindow === win) activeSimWindow = null;
  }
}

async function checkAllUpdates(opts = {}) {
  const wowDir = (opts && opts.wowDir) || "";
  const trackedSources = (opts && Array.isArray(opts.trackedSources)) ? opts.trackedSources : [];
  const [hotfixes, bis, trackedBis] = await Promise.all([
    checkLatestRaidHotfixes().catch(e => ({ ok: false, error: e.message || String(e), sources: [] })),
    checkMythicSimBisStamp().catch(e => ({ ok: false, error: e.message || String(e), url: "https://mythicsim.com/wow-forever/bis" })),
    trackedSources.length
      ? checkTrackedBisSources(trackedSources).catch(() => ({ ok: false, results: [] }))
      : Promise.resolve({ ok: true, results: [] })
  ]);
  const addon = getCompanionAddonStatus(wowDir);
  const cache = getItemCacheInfo();
  return {
    ok: true,
    appVersion: APP_VERSION,
    checkedAt: Date.now(),
    hotfixes,
    bis,
    trackedBis: (trackedBis && trackedBis.results) || [],
    addon,
    cache
  };
}

// ==============================================================================
// Adblocker & Persistent Multi-Tab WebContentsView Pool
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

function getActiveTab() {
  if (!activeTabId) return null;
  return webTabs.get(activeTabId) || null;
}

function getActiveWebView() {
  const tab = getActiveTab();
  return tab ? tab.view : null;
}

function serializeTabs() {
  return [...webTabs.values()].map(t => ({
    id: t.id,
    url: t.url || "",
    title: t.title || t.label || t.url || "Tab",
    label: t.label || "",
    isSubTab: !!t.isSubTab,
    isLoading: !!t.isLoading,
    isActive: t.id === activeTabId
  }));
}

function sendTabsState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("web:tabs-changed", {
    activeTabId,
    tabs: serializeTabs()
  });
}

function sendWebState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const tab = getActiveTab();
  if (!tab || !tab.view || tab.view.webContents.isDestroyed()) {
    mainWindow.webContents.send("web:updated", {
      tabId: null,
      url: "",
      title: "",
      canGoBack: false,
      canGoForward: false,
      isLoading: false
    });
    return;
  }
  const wc = tab.view.webContents;
  mainWindow.webContents.send("web:updated", {
    tabId: tab.id,
    url: wc.getURL() || tab.url || "",
    title: wc.getTitle() || tab.title || "",
    canGoBack: wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack(),
    canGoForward: wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward(),
    isLoading: wc.isLoading()
  });
}

function applyViewBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const content = mainWindow.contentView;

  const showWeb = webVisible && !viewsSuspended && lastLayout.web.width > 10 && lastLayout.web.height > 10;
  const activeView = getActiveWebView();

  for (const tab of webTabs.values()) {
    if (!tab.view) continue;
    const isTarget = showWeb && tab.view === activeView;
    const isAttached = content.children.includes(tab.view);
    if (isTarget) {
      if (!isAttached) content.addChildView(tab.view);
      tab.view.setBounds(lastLayout.web);
    } else if (isAttached) {
      content.removeChildView(tab.view);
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

function setupSession(ses) {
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

function wireShortcutsOnWebContents(wc) {
  wc.on("before-input-event", (event, input) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (input.type !== "keyDown") return;
    const key = (input.key || "").toLowerCase();
    if (input.control && key === "g") {
      event.preventDefault();
      mainWindow.webContents.send("app:shortcut", "toggle-gemini");
    } else if (input.control && key === "l") {
      event.preventDefault();
      mainWindow.webContents.send("app:shortcut", "focus-omnibar");
    } else if (input.control && input.shift && key === "s") {
      event.preventDefault();
      mainWindow.webContents.send("app:shortcut", "clip-page");
    } else if (input.control && key === "w") {
      const tab = getActiveTab();
      if (tab && tab.isSubTab) {
        event.preventDefault();
        closeTabById(tab.id);
      }
    } else if (input.control && key === "t") {
      event.preventDefault();
      openSubTab("https://www.wowhead.com/forever", "New Tab");
      mainWindow.webContents.send("app:shortcut", "focus-web");
    }
  });
}

function createOrSelectTab({ tabId, url, label, isSubTab = false, forceNavigate = false }) {
  const id = tabId || `sub_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  let tab = webTabs.get(id);

  if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
    activeTabId = id;
    tab.lastActiveAt = Date.now();
    if (label && !tab.isSubTab) tab.label = label;
    if (forceNavigate && url) {
      tab.url = url;
      tab.view.webContents.loadURL(url);
    }
    applyViewBounds();
    sendTabsState();
    sendWebState();
    return { tabId: id, created: false };
  }

  const targetUrl = url || "https://www.wowhead.com/forever";
  const view = new WebContentsView({
    webPreferences: {
      partition: SESSION_PARTITION,
      contextIsolation: true,
      sandbox: true
    }
  });

  tab = {
    id,
    view,
    url: targetUrl,
    title: label || targetUrl,
    label: label || "",
    isSubTab: !!isSubTab,
    pinnedUrl: targetUrl,
    isLoading: true,
    canGoBack: false,
    canGoForward: false,
    lastActiveAt: Date.now()
  };
  webTabs.set(id, tab);
  activeTabId = id;

  attachWebTabEvents(tab);
  view.webContents.loadURL(targetUrl);

  applyViewBounds();
  sendTabsState();
  sendWebState();
  return { tabId: id, created: true };
}

function openSubTab(url, label = "") {
  const id = `sub_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  return createOrSelectTab({ tabId: id, url, label, isSubTab: true, forceNavigate: false });
}

function closeTabById(tabId) {
  const tab = webTabs.get(tabId);
  if (!tab) return { ok: false };

  if (mainWindow && !mainWindow.isDestroyed() && tab.view) {
    const content = mainWindow.contentView;
    if (content.children.includes(tab.view)) {
      content.removeChildView(tab.view);
    }
  }
  if (tab.view && tab.view.webContents && !tab.view.webContents.isDestroyed()) {
    try { tab.view.webContents.close(); } catch (_) {}
  }
  webTabs.delete(tabId);

  if (activeTabId === tabId) {
    let nextTab = null;
    for (const cand of webTabs.values()) {
      if (!nextTab || (cand.lastActiveAt || 0) > (nextTab.lastActiveAt || 0)) {
        nextTab = cand;
      }
    }
    activeTabId = nextTab ? nextTab.id : null;
  }

  applyViewBounds();
  sendTabsState();
  sendWebState();
  return { ok: true, activeTabId };
}

function attachWebTabEvents(tab) {
  const wc = tab.view.webContents;
  wireShortcutsOnWebContents(wc);

  wc.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 540,
          height: 700,
          autoHideMenuBar: true,
          webPreferences: {
            partition: SESSION_PARTITION,
            contextIsolation: true
          }
        }
      };
    }
    openSubTab(url, "");
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("app:shortcut", "focus-web");
    }
    return { action: "deny" };
  });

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

  function syncTabMeta() {
    if (wc.isDestroyed()) return;
    tab.url = wc.getURL() || tab.url;
    tab.title = wc.getTitle() || tab.label || tab.url;
    tab.isLoading = wc.isLoading();
    tab.canGoBack = wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack();
    tab.canGoForward = wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward();
    sendTabsState();
    if (tab.id === activeTabId) sendWebState();
  }

  wc.on("did-start-loading", syncTabMeta);
  wc.on("did-stop-loading", syncTabMeta);
  wc.on("did-navigate", syncTabMeta);
  wc.on("did-navigate-in-page", syncTabMeta);
  wc.on("page-title-updated", syncTabMeta);
}

function attachGeminiViewEvents(view) {
  const wc = view.webContents;
  wireShortcutsOnWebContents(wc);

  wc.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 540,
          height: 700,
          autoHideMenuBar: true,
          webPreferences: {
            partition: GEMINI_PARTITION,
            contextIsolation: true
          }
        }
      };
    }
    openSubTab(url, "");
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("app:shortcut", "focus-web");
    }
    return { action: "deny" };
  });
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

  // Clean, unintercepted session for Google / Gemini sign-in
  geminiView = new WebContentsView({
    webPreferences: {
      partition: GEMINI_PARTITION,
      contextIsolation: true,
      sandbox: true
    }
  });
  attachGeminiViewEvents(geminiView);

  mainWindow.loadFile(path.join(APP_DIR, "renderer", "index.html"));
  wireShortcutsOnWebContents(mainWindow.webContents);

  mainWindow.on("closed", () => {
    webTabs.clear();
    activeTabId = null;
    mainWindow = null;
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
    viewsSuspended = false;
    applyViewBounds();
  }
}

// ==============================================================================
// IPC Handlers
// ==============================================================================
ipcMain.handle("app:info", () => ({
  version: APP_VERSION,
  dir: APP_DIR,
  addonVersion: readTocVersion(path.join(APP_DIR, "addon", "WoWForeverHubSync", "WoWForeverHubSync.toc"))
}));
ipcMain.handle("app:apply-patch", () => handleApplyPatchZip());
ipcMain.handle("app:relaunch", () => {
  app.relaunch();
  app.exit(0);
});

ipcMain.handle("state:load", () => readSaveFile());
ipcMain.handle("state:save", (_e, data) => ({ ok: true, savedAt: writeSaveFile(data) }));
ipcMain.handle("items:resolve-batch", (_e, entries, forceRefresh) => resolveItemBatch(entries, !!forceRefresh));
ipcMain.handle("items:get-cached", (_e, itemId, enchantId, fetchIfMissing) => getCachedItemEntry(itemId, enchantId, fetchIfMissing !== false));
ipcMain.handle("items:get-cache-info", () => getItemCacheInfo());
ipcMain.handle("items:invalidate-stale", (_e, reason, hotfixDate) => invalidateItemCacheEntries(reason, hotfixDate));
ipcMain.handle("items:refresh-cache-all", (_e, opts) => refreshAllCachedItems(opts || {}));
ipcMain.handle("items:learn-enchants", (_e, enchMap) => {
  if (!enchMap || typeof enchMap !== "object") return { ok: false, count: 0 };
  const cache = readItemCache();
  let learned = 0;
  for (const [id, name] of Object.entries(enchMap)) {
    const cleanId = String(id || "").replace(/[^\d]/g, "");
    const cleanName = String(name || "").trim();
    if (cleanId && cleanName && !isPollutedEnchantText(cleanName)) {
      if (cache.enchants[cleanId] !== cleanName) {
        cache.enchants[cleanId] = cleanName;
        learned++;
      }
    }
  }
  if (learned > 0) writeItemCache(cache);
  return { ok: true, count: learned };
});
ipcMain.handle("items:clear-cache", () => {
  try {
    if (fs.existsSync(ITEM_CACHE_FILE)) fs.unlinkSync(ITEM_CACHE_FILE);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
ipcMain.handle("items:get-all-cached", () => {
  const cache = readItemCache();
  return {
    ok: true,
    items: cache.items || {},
    enchants: cache.enchants || {},
    meta: cache.meta || {}
  };
});

// Unified Launch Updates + Patchless Raid Guides & Hotfix Watcher IPC
ipcMain.handle("updates:check-all", (_e, opts) => checkAllUpdates(opts || {}));
ipcMain.handle("raid:load-guides", () => loadRaidGuidesData());
ipcMain.handle("raid:save-guides", (_e, payload) => saveCustomRaidGuides(payload));
ipcMain.handle("raid:reset-guides", () => {
  try {
    if (fs.existsSync(CUSTOM_RAID_GUIDES_FILE)) fs.unlinkSync(CUSTOM_RAID_GUIDES_FILE);
  } catch (_) {}
  return loadRaidGuidesData();
});
ipcMain.handle("raid:check-hotfixes", () => checkLatestRaidHotfixes());
ipcMain.handle("raid:merge-delta", (_e, payload) => mergeRaidGuidesDelta(payload || {}));
ipcMain.handle("raid:undo-guides", () => undoLastRaidGuideMerge());
ipcMain.handle("raid:guides-status", () => getRaidGuidesStatus());

// Multi-Source BiS Fetcher & Watcher IPC (v1.18.0)
ipcMain.handle("bis:fetch-source", (_e, opts) => fetchBisSourceData(opts || {}));
ipcMain.handle("bis:check-sources", (_e, sources) => checkTrackedBisSources(sources || []));
ipcMain.handle("bis:inspect-wowhead", (_e, url) => inspectWowheadPageStructure(url));

// Automated Offscreen MythicSim Runner IPC (v1.19.0)
ipcMain.handle("sim:run-mythicsim", (_e, opts) => runMythicSimAutoWindow(opts || {}));
ipcMain.handle("sim:cancel", () => {
  activeSimCancelled = true;
  if (activeSimWindow && !activeSimWindow.isDestroyed()) {
    try { activeSimWindow.destroy(); } catch (_) {}
  }
  activeSimWindow = null;
  return { ok: true };
});

ipcMain.handle("items:enrich-recipes", async (_e, recipes) => {
  const cache = readItemCache();
  if (!cache.nameToId) cache.nameToId = {};
  const list = Array.isArray(recipes) ? recipes : [];
  const idMap = {};
  const CONCURRENCY = 5;
  let cursor = 0;

  async function worker() {
    while (cursor < list.length) {
      const rec = list[cursor++];
      if (!rec || !rec.id || !rec.name) continue;
      let foundId = await searchForeverItemIdByName(rec.name, cache);
      if (!foundId && !/^recipe:/i.test(rec.name)) {
        foundId = await searchForeverItemIdByName("Recipe: " + rec.name, cache);
      }
      if (foundId) idMap[rec.id] = foundId;
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, () => worker()));
  writeItemCache(cache);
  return { ok: true, idMap, count: Object.keys(idMap).length };
});
ipcMain.handle("items:enrich-route", async (_e, items) => {
  const enriched = await enrichRouteItemsForever(items || []);
  return { ok: true, items: enriched };
});

// Persistent Multi-Tab IPC
ipcMain.handle("web:select-tab", (_e, opts) => createOrSelectTab(opts || {}));
ipcMain.handle("web:open-subtab", (_e, opts) => {
  const o = opts || {};
  return openSubTab(o.url || "https://www.wowhead.com/forever", o.label || "");
});
ipcMain.handle("web:close-tab", (_e, tabId) => closeTabById(tabId));
ipcMain.handle("web:reset-tab", (_e, payload) => {
  const { tabId, url } = payload || {};
  if (!tabId || !url) return { ok: false };
  return createOrSelectTab({ tabId, url, isSubTab: false, forceNavigate: true });
});
ipcMain.handle("web:get-tabs", () => ({ activeTabId, tabs: serializeTabs() }));

ipcMain.handle("web:navigate", (_e, url) => {
  const active = getActiveTab();
  if (active && active.view && !active.view.webContents.isDestroyed()) {
    active.url = url;
    active.view.webContents.loadURL(url);
  } else {
    openSubTab(url, "");
  }
});

ipcMain.handle("web:back", () => {
  const v = getActiveWebView();
  if (!v) return;
  const wc = v.webContents;
  if (wc.navigationHistory && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  else if (wc.canGoBack()) wc.goBack();
});

ipcMain.handle("web:forward", () => {
  const v = getActiveWebView();
  if (!v) return;
  const wc = v.webContents;
  if (wc.navigationHistory && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  else if (wc.canGoForward()) wc.goForward();
});

ipcMain.handle("web:reload", () => {
  const v = getActiveWebView();
  if (v) v.webContents.reload();
});

ipcMain.handle("web:set-visible", (_e, visible) => {
  webVisible = !!visible;
  applyViewBounds();
});

ipcMain.handle("web:clip-current", async () => {
  const v = getActiveWebView();
  if (!v) return null;
  const wc = v.webContents;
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

async function searchForeverItemIdByName(itemName, cache) {
  const clean = String(itemName || "").trim();
  if (!clean || clean.length < 3) return null;
  if (!cache.nameToId) cache.nameToId = {};
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const key = clean.toLowerCase().replace(/[^a-z0-9']+/g, " ").trim();
  if (cache.nameToId[key]) return cache.nameToId[key];

  // Step 0: Instant reverse lookup inside local item-cache.json (0 network cost!)
  const targetNorm = norm(clean);
  if (cache.items && typeof cache.items === "object") {
    for (const [idStr, rec] of Object.entries(cache.items)) {
      if (rec && rec.name && norm(rec.name) === targetNorm) {
        const idNum = parseInt(idStr, 10);
        if (idNum) {
          cache.nameToId[key] = idNum;
          return idNum;
        }
      }
    }
  }

  // Step 1: Fast Wowhead Forever JSON autocomplete suggestions via Chromium session
  try {
    const sugUrl = `https://www.wowhead.com/forever/search/suggestions-template?q=${encodeURIComponent(clean)}`;
    const { body } = await fetchTextChromium(sugUrl, 6500);
    if (body && body.trim().startsWith("{")) {
      const parsed = JSON.parse(body);
      const list = Array.isArray(parsed && parsed.results) ? parsed.results : [];
      for (const r of list) {
        // type 3 = Item on Wowhead
        if (r && (r.type === 3 || r.typeName === "Item") && r.id && r.name && norm(r.name) === targetNorm) {
          const candId = parseInt(r.id, 10);
          if (candId) { cache.nameToId[key] = candId; return candId; }
        }
      }
      // Relaxed startsWith/exact fallback on first Item match if exact name normalized closely
      const itemHit = list.find(r => r && (r.type === 3 || r.typeName === "Item") && r.id && r.name && norm(r.name).includes(targetNorm));
      if (itemHit) {
        const candId = parseInt(itemHit.id, 10);
        if (candId) { cache.nameToId[key] = candId; return candId; }
      }
    }
  } catch (_) {}

  // Step 2: Chromium HTML search fallback on wowhead.com/forever/search
  try {
    const url = `https://www.wowhead.com/forever/search?q=${encodeURIComponent(clean)}`;
    const { body: html } = await fetchTextChromium(url, 8000);
    const jsonMatches2 = [...html.matchAll(/"id"\s*:\s*(\d{2,7})[^{}\n]{0,200}?"name(?:_enus)?"\s*:\s*"([^"]+)"/gi)];
    for (const m of jsonMatches2) {
      const candId = parseInt(m[1], 10);
      const candName = norm(decodeHtmlEntities(m[2]).replace(/^[\d]/, ""));
      if (candId && (candName === targetNorm || candName.endsWith(targetNorm))) {
        cache.nameToId[key] = candId;
        return candId;
      }
    }
    const slugTarget = targetNorm.replace(/\s+/g, "-");
    const slugNoApos = clean.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const linkMatches = [...html.matchAll(/\/forever\/item=(\d{2,7})(?:\/([a-z0-9-]+))?/gi)];
    for (const m of linkMatches) {
      const candId = parseInt(m[1], 10);
      const slug = (m[2] || "").toLowerCase();
      if (candId && slug && (slug === slugTarget || slug === slugNoApos)) {
        cache.nameToId[key] = candId;
        return candId;
      }
    }
    const canonM = html.match(/rel="canonical"\s+href="https:\/\/www\.wowhead\.com\/forever\/item=(\d{2,7})/i);
    if (canonM) {
      const candId = parseInt(canonM[1], 10);
      if (candId) {
        cache.nameToId[key] = candId;
        return candId;
      }
    }
  } catch (_) {}
  return null;
}

async function enrichRouteItemsForever(itemsList) {
  const cache = readItemCache();
  if (!cache.nameToId) cache.nameToId = {};
  const list = Array.isArray(itemsList) ? itemsList : [];
  const CONCURRENCY = 5;
  let cursor = 0;

  async function worker() {
    while (cursor < list.length) {
      const it = list[cursor++];
      if (!it || !it.item || it.category === "Enchant") continue;

      let resolved = null;
      let foreverId = it.itemId ? parseInt(it.itemId, 10) : null;

      if (foreverId && !it.classicData) {
        resolved = await resolveSingleItem(foreverId, "", cache);
        if (!resolved || !resolved.name) {
          foreverId = null;
          resolved = null;
        }
      }

      if (!resolved || it.classicData) {
        const foundId = await searchForeverItemIdByName(it.item, cache);
        if (foundId) {
          const check = await resolveSingleItem(foundId, "", cache);
          if (check && check.name) {
            foreverId = foundId;
            resolved = check;
            it.itemId = foundId;
            it.foreverVerified = true;
            if (it.classicData) {
              it.classicData = false;
              it.notes = it.notes ? it.notes : "Verified in WoW: Forever DB";
            }
          }
        }
      }

      if (foreverId && !it.itemId) it.itemId = foreverId;

      if (resolved && resolved.slot) {
        it.slot = normalizeWowheadSlotLabel(resolved.slot);
      } else if (it.slot) {
        it.slot = normalizeWowheadSlotLabel(it.slot);
      } else {
        it.slot = inferSlotFromItemName(it.item);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, () => worker()));
  writeItemCache(cache);
  return list;
}

function inferSlotFromItemName(name) {
  const s = String(name || "").toLowerCase();
  if (/\b(robe|robes|vestments|vest|tunic|raiment|padded armor|chestguard|breastplate|hauberk|jerkin|shroud of the)\b/.test(s)) return "Chest";
  if (/\b(belt|cord|sash|cinch|girdle|waistguard|waistband)\b/.test(s)) return "Waist";
  if (/\b(gloves|gauntlets|handwraps|handguards|mitts|grips)\b/.test(s)) return "Hands";
  if (/\b(necklace|pendant|amulet|choker|collar|talisman of|medallion|locket|chain of)\b/.test(s)) {
    if (/mindtap talisman|flamebreak talisman/i.test(s)) return "Trinket";
    return "Neck";
  }
  if (/\b(ring|band|signet|seal|loop|circle of)\b/.test(s)) return "Ring";
  if (/\b(boots|sandals|slippers|treads|striders|greaves|sabatons|footpads)\b/.test(s)) return "Feet";
  if (/\b(cloak|cape|drape|shawl|wrap)\b/.test(s)) return "Back";
  if (/\b(shoulders|spaulders|mantle|epaulets|pauldrons|amice)\b/.test(s)) return "Shoulders";
  if (/\b(hat|helm|helmet|crown|cowl|hood|circlet|diadem|cap|headpiece|headdress|headgear|coif|tiara|visor)\b/.test(s)) return "Head";
  if (/\b(pants|leggings|trousers|legplates|legwraps|kilt|skirt|breeches|legguards)\b/.test(s)) return "Legs";
  if (/\b(bracers|bracer|wrists|wristguards|cuffs|bindings|armguards|vambraces)\b/.test(s)) return "Wrist";
  if (/\b(wand|rod of|baton)\b/.test(s)) return "Wand";
  if (/\b(staff|stave|spire|gavel|mace|hammer|scepter|dagger|blade|fang|spellblade|sword|axe)\b/.test(s)) return "Main Hand";
  if (/\b(off-hand|tome|grimoire|codex|orb|lantern|shield|buckler|aegis|stone|focus|handbook|ledger)\b/.test(s)) return "Off-Hand";
  if (/\b(trinket|charm|lodestone|recombobulator|emblem|eye of|heart of|shard of|briarwood|serenity field|weakness analyzer|royal seal|eye of the beast|mindtap|second wind|bauble|prayer beads|beads|figurine|darkmoon card|brooch|insignia|compass)\b/.test(s)) return "Trinket";
  return "";
}

function normalizeWowheadSlotLabel(rawSlot) {
  const s = String(rawSlot || "").trim().toLowerCase().replace(/\s+[12]$/, "");
  if (!s) return "";
  if (s === "finger" || s === "ring") return "Ring";
  if (s === "shoulder" || s === "shoulders") return "Shoulders";
  if (s === "cloak" || s === "back") return "Back";
  if (s === "held in off-hand" || s === "off hand" || s === "off-hand" || s === "shield") return "Off-Hand";
  if (s === "two-hand" || s === "one-hand" || s === "main hand" || s === "staff") return "Main Hand";
  if (s === "ranged" || s === "wand") return "Wand";
  return rawSlot.charAt(0).toUpperCase() + rawSlot.slice(1);
}

ipcMain.handle("web:pull-mythicsim", async () => {
  let targetTab = null;
  const active = getActiveTab();
  if (active && active.view && !active.view.webContents.isDestroyed() && /mythicsim\.com/i.test(active.view.webContents.getURL() || active.url || "")) {
    targetTab = active;
  } else {
    for (const t of webTabs.values()) {
      if (!t.view || t.view.webContents.isDestroyed()) continue;
      const u = t.view.webContents.getURL() || t.url || "";
      if (/mythicsim\.com/i.test(u)) {
        if (!targetTab || (t.lastActiveAt || 0) > (targetTab.lastActiveAt || 0)) {
          targetTab = t;
        }
      }
    }
  }

  if (!targetTab) {
    return { ok: false, noTab: true, error: "No open MythicSim tab found. Click Launch MythicSim, run a Droptimizer sim, then click Pull from MythicSim!" };
  }

  const wc = targetTab.view.webContents;
  const url = wc.getURL() || targetTab.url || "";
  const title = wc.getTitle() || "";

  try {
    try {
      const clickedMore = await wc.executeJavaScript(`(() => {
        const btns = [...document.querySelectorAll('button, a, [role="button"]')];
        let count = 0;
        for (const b of btns) {
          const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
          if (/^show\\s+\\d+\\s+more$/i.test(t) && b.offsetParent !== null) {
            try { b.click(); count++; } catch (_) {}
          }
        }
        return count;
      })()`);
      if (clickedMore > 0) await sleep(300);
    } catch (_) {}

    const data = await wc.executeJavaScript(`(() => {
      const root = document.querySelector('main, article, #root, #app') || document.body;
      if (!root) return { ok: false, error: 'Empty page' };

      const fullText = (root.innerText || '').replace(/\\r/g, '');

      let equippedScore = '';
      let metric = 'HPS';
      const eqMatch = fullText.match(/(?:Equipped|Baseline|Current)\\s+(?:HPS|DPS)[:\\s]*(\\d{2,5}(?:\\.\\d+)?)\\s*(HPS|DPS)?/i)
        || fullText.match(/(\\d{3,5}(?:\\.\\d+)?)\\s*(HPS|DPS)/i);
      if (eqMatch) {
        metric = (eqMatch[2] || (/DPS/i.test(eqMatch[0]) ? 'DPS' : 'HPS')).toUpperCase();
        equippedScore = eqMatch[1] + ' ' + metric;
      }
      const isShadow = /shadow\\s+priest|spec[=:\\s]+shadow/i.test(document.title + ' ' + fullText.slice(0, 600)) || metric === 'DPS';
      const spec = isShadow ? 'shadow' : 'holy';

      const IGNORE_SECTION_RE = /(ability breakdown|spell breakdown|healing breakdown|damage breakdown|mana breakdown|stat weights|combat log|buff uptime|cast breakdown)/i;
      const IGNORE_SPELL_RE = /^(greater heal|flash heal|prayer of mending|prayer of healing|renew\\b|power word: shield|holy binding|circle of healing|holy nova|desperate prayer|mind blast|mind flay|shadow word:|vampiric|smite|holy fire|auto attack|melee|wand)/i;
      const UI_NOISE_RE = /^(show \\d+ more|show more|show all|show less|hide|expand|collapse|droptimizer|droptimizer beta|rank by|by source|by slot|classic data|view on wowhead|copy|share|edit and re-sim|equipped|best gear|top gear|not simmed)$/i;
      const SLOT_EXACT_RE = /^(Head|Neck|Shoulder|Shoulders|Back|Cloak|Chest|Wrist|Bracer|Bracers|Hands|Gloves|Waist|Belt|Legs|Feet|Boots|Finger|Ring|Trinket|Main Hand|One-Hand|Two-Hand|Staff|Off-Hand|Off Hand|Held In Off-hand|Wand|Ranged)(?:\\s*[12])?$/i;
      const SOURCE_BADGE_RE = /^(Vendor|Raid|Dungeon|Quest|Crafted|Reputation|PvP|World|World Boss|Profession|BoE)$/i;

      function parsePositiveGain(str) {
        const s = String(str || '');
        const m = s.match(/\\+\\s*(\\d+(?:\\.\\d+)?)\\s*(HPS|DPS)?/i);
        const pctM = s.match(/\\+\\s*(\\d+(?:\\.\\d+)?%)/);
        if (!m && !pctM) return null;
        if (m && !m[2] && !pctM) return null;
        const num = m ? parseFloat(m[1]) : parseFloat(pctM[1]);
        if (isNaN(num) || num <= 0) return null;
        const unit = m && m[2] ? m[2].toUpperCase() : (m ? metric : '%');
        const pct = pctM ? ('+' + pctM[1]) : '';
        const display = m
          ? ('+' + num.toFixed(1).replace(/\\.0$/, '') + ' ' + unit + (pct ? ' (' + pct + ')' : ''))
          : pct;
        return { gainNum: num, gainPct: pct, gain: display };
      }

      function inferCategory(sourceStr, itemStr, badgeHint) {
        const b = String(badgeHint || '').toLowerCase();
        const s = ((sourceStr || '') + ' ' + (itemStr || '')).toLowerCase();
        if (/\\bvirtuous\\b|dungeon set|t0\\.5|tier 0\\.5|deliana|mokvar/i.test(s)) return 'Quest';
        if (/pix xizzix|undermine real|real vendor|booty bay/i.test(s)) return 'Pix Xizzix';
        if (b === 'raid' || /hyjal|barrow deeps|onyxia|raid|chillhowl|tangleclaw|khalith|well of sorrow|amethrax|bandalar|gloomlurker|gharalis|kathris|anara|minderel|stillwind|ancient of decay|time-lost|sylvestris|council of thorns|nythus|wild king/i.test(s)) return 'Raid';
        if (b === 'quest' || /\\bquest\\b|in dreams|azshara|tribute quest/i.test(s)) return 'Quest';
        if (b === 'crafted' || b === 'profession' || b === 'boe' || b === 'world' || /craft|tailor|alchemy|blacksmith|leatherwork|engineer|auction|boe|world drop/i.test(s)) return 'Crafted / AH';
        if (b === 'reputation' || b === 'pvp' || /reputation|honored|revered|exalted|argent|timbermaw|watchers|cenarion|thorium|field marshal|knight-captain|lieutenant commander|marshal/i.test(s)) return 'Reputation';
        if (b === 'vendor') return 'Crafted / AH';
        return 'Dungeon';
      }

      function cleanSourceText(str) {
        const s = String(str || '').replace(/\\s+/g, ' ').trim();
        if (!s || s.length < 3 || UI_NOISE_RE.test(s) || /^show \\d+/i.test(s) || SLOT_EXACT_RE.test(s)) return '';
        return s;
      }

      function findCardHeaderInfo(rowEl) {
        let cur = rowEl ? rowEl.parentElement : null;
        for (let depth = 0; depth < 6 && cur && cur !== root; depth++) {
          const allTextLines = (cur.innerText || '')
            .split('\\n')
            .map(l => l.replace(/[ \\t]+/g, ' ').trim())
            .filter(Boolean);
          if (allTextLines.length >= 2) {
            const firstLine = allTextLines[0];
            const badgeMatch = (firstLine + ' ' + (allTextLines[1] || '')).match(/\\b(Vendor|Raid|Dungeon|Quest|Crafted|Reputation|PvP|World Boss|World)\\b/i);
            const hasSimCount = allTextLines.slice(0, 4).some(l => /\\d+\\s+simmed|Best\\s*[·•]/i.test(l));
            if (badgeMatch || hasSimCount) {
              const badge = badgeMatch ? badgeMatch[1] : '';
              const titleLine = firstLine.replace(/\\b(Vendor|Raid|Dungeon|Quest|Crafted|Reputation|PvP|World Boss|World)\\b/gi, '').replace(/\\+\\d+(\\.\\d+)?\\s*(HPS|DPS)?/gi, '').trim();
              if (titleLine && titleLine.length >= 3 && titleLine.length <= 60 && !UI_NOISE_RE.test(titleLine)) {
                return { cardTitle: titleLine, cardBadge: badge };
              }
            }
          }
          cur = cur.parentElement;
        }
        const grp = rowEl && rowEl.closest('details, section, .group, .source-group');
        if (grp) {
          const hdr = grp.querySelector('summary, h2, h3, h4');
          const txt = hdr ? (hdr.innerText || hdr.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 70) : '';
          return { cardTitle: cleanSourceText(txt), cardBadge: '' };
        }
        return { cardTitle: '', cardBadge: '' };
      }

      const items = [];
      const seen = new Set();

      function pushItem(rec) {
        if (!rec || !rec.item || rec.item.length < 3 || rec.item.length > 75) return;
        const cleanName = rec.item.replace(/Classic data/i, '').replace(/\\s+/g, ' ').trim();
        if (!cleanName || cleanName.length < 3) return;
        if (/^(item|upgrade|source|boss|slot|gain|hps|dps|rank|equipped|droptimizer|best gear|quick sim|ability|spell|total)/i.test(cleanName)) return;
        if (IGNORE_SPELL_RE.test(cleanName)) return;
        if (IGNORE_SECTION_RE.test(rec.source || '')) return;
        if (!rec.gainNum || rec.gainNum <= 0) return;
        const cleanSrc = cleanSourceText(rec.source) || 'MythicSim Droptimizer';
        const key = (cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') + '|' + cleanSrc.toLowerCase().slice(0, 24));
        if (seen.has(key)) return;
        seen.add(key);
        items.push({
          item: cleanName,
          itemId: rec.itemId || null,
          slot: (rec.slot || '').trim(),
          source: cleanSrc,
          category: inferCategory(cleanSrc, cleanName, rec.cardBadge || ''),
          gain: rec.gain,
          gainNum: rec.gainNum,
          gainPct: rec.gainPct || '',
          classicData: !!rec.classicData,
          notes: rec.notes || ''
        });
      }

      const itemLinks = [...root.querySelectorAll('a[href*="item="], a[data-wowhead*="item="]')];
      for (const a of itemLinks) {
        const itemName = (a.innerText || a.textContent || '').replace(/\\s+/g, ' ').trim();
        if (!itemName || itemName.length < 3) continue;
        const href = (a.getAttribute('href') || '') + ' ' + (a.getAttribute('data-wowhead') || '');
        const idM = href.match(/item=(\\d+)/i);
        const itemId = idM ? parseInt(idM[1], 10) : null;

        let rowEl = a.closest('tr, li, [role="row"]') || a.parentElement;
        let bestRowEl = null;
        let gainInfo = null;
        let rowText = '';

        for (let up = 0; up < 5 && rowEl && rowEl !== root; up++) {
          const linkCount = rowEl.querySelectorAll('a[href*="item="], a[data-wowhead*="item="]').length;
          if (linkCount > 1) break;
          const txt = (rowEl.innerText || rowEl.textContent || '').replace(/\\s+/g, ' ').trim();
          const g = parsePositiveGain(txt);
          if (g && txt.length <= 280) {
            bestRowEl = rowEl;
            gainInfo = g;
            rowText = txt;
            break;
          }
          rowEl = rowEl.parentElement;
        }
        if (!gainInfo || !bestRowEl) continue;

        const { cardTitle, cardBadge } = findCardHeaderInfo(bestRowEl);
        if (IGNORE_SECTION_RE.test(cardTitle)) continue;

        const rawSegments = (bestRowEl.innerText || '')
          .split(/[\\n|·•]+/)
          .map(p => p.replace(/\\s+/g, ' ').trim())
          .filter(Boolean);

        let slot = '';
        let rowSource = '';
        for (const seg of rawSegments) {
          if (seg === itemName) continue;
          if (UI_NOISE_RE.test(seg) || /^show \\d+/i.test(seg) || SOURCE_BADGE_RE.test(seg)) continue;
          if (!slot && SLOT_EXACT_RE.test(seg)) {
            slot = seg;
            continue;
          }
          if (!rowSource && seg.length >= 3 && seg.length <= 80 && !/^[+\\-]\\s*\\d/.test(seg) && !/^#\\d+$/.test(seg) && !/^ilvl\\s*\\d+/i.test(seg)) {
            rowSource = seg;
          }
        }

        let finalSource = cardTitle || rowSource || 'MythicSim Droptimizer';
        if (cardTitle && rowSource && !rowSource.toLowerCase().includes(cardTitle.toLowerCase())) {
          finalSource = cardTitle + ' — ' + rowSource;
        }

        pushItem({
          item: itemName,
          itemId,
          slot,
          source: finalSource,
          cardBadge,
          gain: gainInfo.gain,
          gainNum: gainInfo.gainNum,
          gainPct: gainInfo.gainPct,
          classicData: /classic data/i.test(rowText),
          notes: ''
        });
      }

      const isEnchPage = /best enchants/i.test(fullText.slice(0, 1200));
      const enchantItems = [];
      if (items.length === 0 || isEnchPage) {
        const ENCH_NAME_RE = /\\b(Enchant\\s+[A-Za-z -]+|Lesser Arcanum[A-Za-z ']+|Arcanum of[A-Za-z ']+|Brilliant Mana Oil|Lesser Mana Oil|Minor Mana Oil|Wizard Oil|Mana Oil|Rugged Armor Kit|Heavy Armor Kit|Core Armor Kit)\\b/i;
        const SLOT_HDR_RE = /^(Head|Neck|Shoulder|Shoulders|Back|Cloak|Chest|Wrist|Bracer|Bracers|Hands|Gloves|Waist|Belt|Legs|Feet|Boots|Main Hand|Weapon|Two-Hand|Off-Hand|Off Hand|Shield)$/i;
        const lines = fullText.split('\\n').map(l => l.replace(/[ \\t]+/g, ' ').trim()).filter(Boolean);
        let curSlot = '';
        const seenEnch = new Set();
        for (let i = 0; i < lines.length; i++) {
          const ln = lines[i];
          if (SLOT_HDR_RE.test(ln)) { curSlot = ln; continue; }
          const em = ln.match(ENCH_NAME_RE);
          if (em) {
            const gainHere = parsePositiveGain(ln) || (i + 1 < lines.length ? parsePositiveGain(lines[i + 1]) : null);
            if (gainHere) {
              const eName = em[1].trim();
              const eKey = (eName.toLowerCase() + '|' + curSlot.toLowerCase());
              if (!seenEnch.has(eKey)) {
                seenEnch.add(eKey);
                enchantItems.push({
                  item: eName,
                  itemId: null,
                  slot: curSlot || '',
                  source: 'MythicSim Best Enchants',
                  category: 'Enchant',
                  gain: gainHere.gain,
                  gainNum: gainHere.gainNum,
                  gainPct: gainHere.gainPct,
                  classicData: false,
                  notes: 'Pulled from MythicSim Best Enchants'
                });
              }
            }
          }
        }
      }

      if (enchantItems.length > 0 && (items.length === 0 || isEnchPage)) {
        enchantItems.sort((a, b) => (b.gainNum || 0) - (a.gainNum || 0));
        return {
          ok: true,
          mode: 'enchants',
          spec,
          metric,
          equippedScore,
          count: enchantItems.length,
          items: enchantItems.slice(0, 60)
        };
      }

      items.sort((a, b) => (b.gainNum || 0) - (a.gainNum || 0));
      return {
        ok: true,
        mode: 'droptimizer',
        spec,
        metric,
        equippedScore,
        count: items.length,
        items: items.slice(0, 250)
      };
    })()`);

    if (!data || !data.ok) {
      return { ok: false, error: (data && data.error) || "Could not read MythicSim results." };
    }
    if (!data.items || data.items.length === 0) {
      return {
        ok: false,
        empty: true,
        error: "No Droptimizer upgrade rows found yet on the MythicSim tab. Make sure you clicked 'Droptimizer' (not Quick Sim) and waited for the upgrade list to finish loading!"
      };
    }

    if (data.mode !== "enchants") await enrichRouteItemsForever(data.items);

    return { ...data, url, title };
  } catch (err) {
    return { ok: false, error: err.message || "Error reading MythicSim tab." };
  }
});

ipcMain.handle("web:get-context", async () => {
  const v = getActiveWebView();
  if (!v) return null;
  const wc = v.webContents;
  const url = wc.getURL() || "";
  const title = wc.getTitle() || url;
  let result = { snippet: "", mode: "page", charCount: 0, pixCount: 0 };

  try {
    result = await wc.executeJavaScript(`(() => {
      const host = (location.hostname || '').toLowerCase();
      const isMythicSim = host.includes('mythicsim.com');
      const MAX_CHARS = isMythicSim ? 12000 : 8500;

      const sel = (window.getSelection && window.getSelection().toString() || '').trim();
      if (sel.length >= 25) {
        const cleanSel = sel.replace(/[ \\t]+/g, ' ').replace(/\\n{3,}/g, '\\n\\n').slice(0, MAX_CHARS);
        return { snippet: cleanSel, mode: 'selection', charCount: cleanSel.length, pixCount: 0 };
      }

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

      if (isMythicSim) {
        const rawText = (root.innerText || '').replace(/\\r/g, '');
        const lines = rawText
          .split('\\n')
          .map(l => l.replace(/[ \\t]+/g, ' ').trim())
          .filter(Boolean);

        const BOILERPLATE_RE = /^(How the healing sim works|How the sim works|Every heal lands on a target|Shields count in full|Prayer of Mending and Chain Heal|Those rates are an estimate|Your HPS is what your mana|Burst HPS, experimental|The shares come from level|Simmed at level 60|A ring or trinket shows|Your picks held|A quick estimate picked|Crafted, reputation, PvP|Each row names the standing|Items marked Classic data|Runs on the MythicSim Rust engine|What do I paste|Where do I get the MythicSim|What does the sim assume|Edit and re-sim|Share$|Experimental\\.?$)/i;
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

        const visibleTableRows = extractTableRows(root, false);
        const allTableRows = extractTableRows(root, true);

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

        for (const row of allTableRows) {
          if (PIX_RE.test(row)) addPixRow(row);
        }

        if (pixRows.length === 0) {
          const rowCandidates = [...root.querySelectorAll('li, [role="row"], details, tr, a')];
          for (const el of rowCandidates) {
            const txt = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
            if (txt.length >= 6 && txt.length <= 260 && PIX_RE.test(txt)) {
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
    return { ok: false, error: "Open the Gemini AI drawer and run a review first (or paste manually)." };
  }
  const wc = geminiView.webContents;
  const url = wc.getURL() || "";
  if (!/gemini\.google\.com/i.test(url)) {
    return { ok: false, error: "Gemini drawer is not currently on gemini.google.com." };
  }

  try {
    const res = await wc.executeJavaScript(`(() => {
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

      let rawText = '';
      if (latestEl) {
        const clone = latestEl.cloneNode(true);
        clone.querySelectorAll('button, mat-icon, .code-block-decoration, .header-formatted').forEach(el => el.remove());
        rawText = (clone.innerText || clone.textContent || '').replace(/\\r/g, '').trim();
      } else {
        rawText = (document.body.innerText || '').replace(/\\r/g, '').trim().slice(-24000);
      }

      const allPageCodeBlocks = [...document.querySelectorAll('pre, code')]
        .map(el => (el.innerText || el.textContent || '').trim())
        .filter(txt => (txt.includes('"steps"') || txt.includes('"raids"') || txt.includes('"slots"')) && txt.includes('{') && txt.includes('}'));

      return {
        rawText: rawText.slice(0, 32000),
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
let lastBagBrotherMtimeMs = 0;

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

function readTocVersion(tocPath) {
  try {
    if (!tocPath || !fs.existsSync(tocPath)) return "";
    const raw = fs.readFileSync(tocPath, "utf-8");
    const m = raw.match(/^\s*##\s*Version:\s*([^\r\n]+)/im);
    return m ? m[1].trim().replace(/^v/i, "") : "";
  } catch (_) {
    return "";
  }
}

function compareSemver(a, b) {
  const pa = String(a || "").replace(/^v/i, "").split(".").map(n => parseInt(n, 10) || 0);
  const pb = String(b || "").replace(/^v/i, "").split(".").map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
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

function getCompanionAddonStatus(wowDir) {
  const dir = normalizeWowForeverDir(wowDir || watchedWowDir || detectDefaultWowForeverDir());
  const hasWowDir = !!(dir && fs.existsSync(dir));
  const bundledToc = path.join(APP_DIR, "addon", "WoWForeverHubSync", "WoWForeverHubSync.toc");
  const bundledVersion = readTocVersion(bundledToc);
  const installedToc = hasWowDir
    ? path.join(dir, "Interface", "AddOns", "WoWForeverHubSync", "WoWForeverHubSync.toc")
    : "";
  const installed = !!(installedToc && fs.existsSync(installedToc));
  const installedVersion = installed ? readTocVersion(installedToc) : "";
  const savedVars = hasWowDir ? findLatestSyncLuaFile(dir) : null;

  let status = "no-folder";
  if (hasWowDir) {
    if (!installed) {
      status = "not-installed";
    } else if (bundledVersion && (!installedVersion || compareSemver(bundledVersion, installedVersion) > 0)) {
      status = "update-available";
    } else {
      status = "up-to-date";
    }
  }

  return {
    ok: true,
    wowDir: hasWowDir ? dir : "",
    hasWowDir,
    bundledVersion,
    installed,
    installedVersion,
    needsUpdate: status === "update-available" || status === "not-installed",
    status,
    hasSavedVars: !!savedVars,
    savedVarsMtimeMs: savedVars ? savedVars.mtimeMs : 0
  };
}

function extractSavedVarJson(raw, varName) {
  const re = new RegExp(`${varName}\\s*=\\s*\\{([\\s\\S]*?)^\\}`, "m");
  const blockM = raw.match(re);
  if (!blockM) return null;
  const jsonM = blockM[1].match(/\["json"\]\s*=\s*"((?:\\.|[^"\\])*)"/);
  if (!jsonM) return null;
  const unescaped = jsonM[1].replace(/\\(["\\nrt])/g, (_m, ch) => {
    if (ch === '"') return '"';
    if (ch === "\\") return "\\";
    if (ch === "n") return "\n";
    if (ch === "r") return "\r";
    if (ch === "t") return "\t";
    return ch;
  });
  return JSON.parse(unescaped);
}

function mergeExtDataIntoSyncPayload(baseData, extData) {
  if (!baseData || !extData || !extData.chars || typeof extData.chars !== "object") {
    return baseData;
  }
  const extEntries = Object.values(extData.chars);
  if (!extEntries.length) return baseData;

  function attachExt(targetObj, extObj) {
    if (!targetObj || !extObj) return;
    if (Array.isArray(extObj.professions) && extObj.professions.length > 0) {
      targetObj.professions = extObj.professions;
    }
    if (Array.isArray(extObj.bankItems) && extObj.bankItems.length > 0) {
      targetObj.bankItems = extObj.bankItems;
      targetObj.bankScannedAt = Number(extObj.bankScannedAt) || 0;
    }
    if (extObj.version) targetObj.extVersion = extObj.version;
  }

  function findExtMatch(charKey, charName) {
    const kLow = String(charKey || "").toLowerCase();
    const nLow = String(charName || "").toLowerCase();
    for (const e of extEntries) {
      if (!e || typeof e !== "object") continue;
      const eKey = String(e.charKey || "").toLowerCase();
      const eName = String(e.charName || "").toLowerCase();
      if (kLow && eKey && kLow === eKey) return e;
      if (nLow && eName && nLow === eName) return e;
      if (nLow && eKey && eKey.endsWith("-" + nLow)) return e;
    }
    return null;
  }

  if (baseData.multiChar && baseData.characters && typeof baseData.characters === "object") {
    for (const [ck, cd] of Object.entries(baseData.characters)) {
      if (!cd || typeof cd !== "object") continue;
      const match = findExtMatch(ck, cd.charName);
      if (match) attachExt(cd, match);
    }
  } else {
    const match = findExtMatch(baseData.charKey, baseData.charName);
    if (match) attachExt(baseData, match);
  }
  baseData.extVersion = extData.version || baseData.extVersion || "";
  return baseData;
}

function parseHubSyncLuaFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf-8");
  let baseData = null;
  try {
    baseData = extractSavedVarJson(raw, "WoWForeverHubSyncDB");
  } catch (_) {}
  if (!baseData) {
    const m = raw.match(/\["json"\]\s*=\s*"((?:\\.|[^"\\])*)"/);
    if (!m) return null;
    const unescaped = m[1].replace(/\\(["\\nrt])/g, (_m, ch) => ch === "n" ? "\n" : ch === "r" ? "\r" : ch === "t" ? "\t" : ch);
    baseData = JSON.parse(unescaped);
  }
  try {
    const extData = extractSavedVarJson(raw, "WoWForeverHubSyncExtDB");
    if (extData) {
      baseData = mergeExtDataIntoSyncPayload(baseData, extData);
    }
  } catch (_) {}
  return baseData;
}

function readWowSyncNow(wowDir) {
  const dir = normalizeWowForeverDir(wowDir || watchedWowDir || detectDefaultWowForeverDir());
  if (!dir || !fs.existsSync(dir)) {
    return { ok: false, error: "WoW _forever_ folder not set yet. Click '🧩 Addon' in the top bar to link it." };
  }
  const found = findLatestSyncLuaFile(dir);
  if (!found) {
    return {
      ok: false,
      wowDir: dir,
      error: "WoWForeverHubSync.lua not found yet — install the companion addon via 🧩 Addon, log in, and log out or type /reload!"
    };
  }
  try {
    const data = parseHubSyncLuaFile(found.path);
    if (!data) {
      return { ok: false, wowDir: dir, error: "Sync file exists but has no snapshot yet — log out or type /reload in WoW." };
    }
    lastSyncMtimeMs = found.mtimeMs;
    return { ok: true, wowDir: dir, filePath: found.path, mtimeMs: found.mtimeMs, data };
  } catch (err) {
    return { ok: false, wowDir: dir, error: `Could not parse sync file: ${err.message}` };
  }
}

// ==============================================================================
// BagBrother.lua (Bagnon) Direct SavedVariables Reader (v1.22.0)
// Parses BrotherBags cleanly across all realms/characters: Bags 0..5, Keyring -1,
// Bank Tabs 6+, Mail, Equipment & Gold — pre-hydrated with item-cache.json icons!
// ==============================================================================
function findLatestBagBrotherLuaFile(wowDir) {
  const acctRoot = path.join(wowDir, "WTF", "Account");
  if (!fs.existsSync(acctRoot)) return null;
  let newestFile = null;
  let newestMtime = 0;
  try {
    const accounts = fs.readdirSync(acctRoot, { withFileTypes: true });
    for (const ent of accounts) {
      if (!ent.isDirectory() || ent.name.toLowerCase() === "savedvariables") continue;
      const candidate = path.join(acctRoot, ent.name, "SavedVariables", "BagBrother.lua");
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

function parseLuaTableText(src) {
  const s = String(src || "");
  const n = s.length;
  let i = 0;

  function skipWs() {
    while (i < n) {
      const ch = s[i];
      if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
        i++;
      } else if (ch === "-" && i + 1 < n && s[i + 1] === "-") {
        i += 2;
        while (i < n && s[i] !== "\n") i++;
      } else {
        break;
      }
    }
  }

  function parseString() {
    const q = s[i++];
    let out = "";
    while (i < n) {
      const ch = s[i++];
      if (ch === "\\") {
        if (i < n) {
          const esc = s[i++];
          if (esc === "n") out += "\n";
          else if (esc === "r") out += "\r";
          else if (esc === "t") out += "\t";
          else out += esc;
        }
      } else if (ch === q) {
        return out;
      } else {
        out += ch;
      }
    }
    return out;
  }

  function parseValue() {
    skipWs();
    if (i >= n) return null;
    const ch = s[i];
    if (ch === "{") return parseTable();
    if (ch === '"' || ch === "'") return parseString();
    const numM = s.slice(i, i + 32).match(/^-?\d+(?:\.\d+)?/);
    if (numM) {
      i += numM[0].length;
      return numM[0].includes(".") ? parseFloat(numM[0]) : parseInt(numM[0], 10);
    }
    const idM = s.slice(i, i + 40).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (idM) {
      i += idM[0].length;
      const w = idM[0];
      if (w === "true") return true;
      if (w === "false") return false;
      if (w === "nil") return null;
      return w;
    }
    i++;
    return null;
  }

  function parseTable() {
    if (s[i] !== "{") return null;
    i++;
    const obj = {};
    let autoIdx = 1;
    while (i < n) {
      skipWs();
      if (i >= n) break;
      const ch = s[i];
      if (ch === "}") { i++; return obj; }
      if (ch === "," || ch === ";") { i++; continue; }
      if (ch === "[") {
        i++;
        const key = parseValue();
        skipWs();
        if (i < n && s[i] === "]") i++;
        skipWs();
        if (i < n && s[i] === "=") i++;
        const val = parseValue();
        if (key !== null && key !== undefined && val !== null && val !== undefined) {
          obj[String(key)] = val;
        }
      } else {
        const keyEqM = s.slice(i, i + 64).match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=/);
        if (keyEqM) {
          i += keyEqM[0].length;
          const val = parseValue();
          if (val !== null && val !== undefined) obj[keyEqM[1]] = val;
        } else {
          const val = parseValue();
          if (val !== null && val !== undefined) obj[String(autoIdx)] = val;
          autoIdx++;
        }
      }
    }
    return obj;
  }

  const startIdx = s.indexOf("BrotherBags");
  if (startIdx === -1) return null;
  const eqIdx = s.indexOf("=", startIdx);
  if (eqIdx === -1) return null;
  i = eqIdx + 1;
  return parseValue();
}

function parseBagBrotherItemToken(rawToken, slotNum, cacheItems, cacheEnchants) {
  if (typeof rawToken !== "string" || !rawToken.trim()) return null;
  const parts = rawToken.trim().split(";");
  const itemPart = parts[0] || "";
  const count = parts.length >= 2 ? (parseInt(parts[1], 10) || 1) : 1;
  const fields = itemPart.split(":");
  const itemId = parseInt(fields[0], 10);
  if (!itemId || isNaN(itemId)) return null;
  const enchRaw = fields.length >= 2 ? String(fields[1] || "").replace(/[^\d]/g, "") : "";
  const enchId = (enchRaw && enchRaw !== "0") ? enchRaw : "";
  const cached = cacheItems[String(itemId)] || null;
  const enchText = enchId ? (KNOWN_ENCHANTS[enchId] || cacheEnchants[enchId] || "") : "";

  return {
    slot: Number(slotNum) || 0,
    id: itemId,
    count,
    enchantId: enchId,
    enchantText: enchText,
    name: cached ? (cached.name || "") : "",
    icon: cached ? (cached.icon || "") : "",
    quality: cached && cached.quality != null ? cached.quality : null,
    ilvl: cached ? (cached.ilvl || null) : null,
    equipSlot: cached ? (cached.slot || "") : ""
  };
}

function parseBagBrotherLuaFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf-8");
  const root = parseLuaTableText(raw);
  if (!root || typeof root !== "object") return null;

  const cache = readItemCache();
  const cacheItems = cache.items || {};
  const cacheEnchants = cache.enchants || {};
  const characters = [];

  for (const [realm, realmChars] of Object.entries(root)) {
    if (realm === "account" || !realmChars || typeof realmChars !== "object") continue;
    for (const [charName, cdata] of Object.entries(realmChars)) {
      if (!cdata || typeof cdata !== "object") continue;
      if (!cdata.class && !cdata.level) continue; // skip guild bank stubs like "Ad Nauseam*"

      const bags = [];
      for (const bagId of [0, 1, 2, 3, 4, 5]) {
        const b = cdata[String(bagId)];
        if (!b || typeof b !== "object") continue;
        const size = Number(b.size) || 0;
        if (size <= 0) continue;
        const rawItems = (b.items && typeof b.items === "object") ? b.items : {};
        const items = [];
        for (const [slotStr, tok] of Object.entries(rawItems)) {
          const slotNum = parseInt(slotStr, 10);
          if (!slotNum || isNaN(slotNum)) continue;
          const parsed = parseBagBrotherItemToken(tok, slotNum, cacheItems, cacheEnchants);
          if (parsed) items.push(parsed);
        }
        items.sort((a, b2) => a.slot - b2.slot);
        const linkId = b.link ? parseInt(String(b.link).split(":")[0], 10) || null : null;
        const bagMeta = linkId ? cacheItems[String(linkId)] : null;
        bags.push({
          bagId,
          name: bagId === 0 ? "Backpack" : (bagMeta && bagMeta.name ? bagMeta.name : `Bag ${bagId}`),
          size,
          linkId,
          icon: bagMeta ? (bagMeta.icon || "") : "",
          items
        });
      }

      // Keyring (-1)
      let keyring = null;
      const kr = cdata["-1"];
      if (kr && typeof kr === "object" && kr.items && typeof kr.items === "object") {
        const krItems = [];
        for (const [slotStr, tok] of Object.entries(kr.items)) {
          const parsed = parseBagBrotherItemToken(tok, parseInt(slotStr, 10) || 0, cacheItems, cacheEnchants);
          if (parsed) krItems.push(parsed);
        }
        krItems.sort((a, b2) => a.slot - b2.slot);
        if (krItems.length > 0) {
          keyring = { bagId: -1, name: "Keyring", size: Number(kr.size) || krItems.length, items: krItems };
        }
      }

      // Bank Tabs (bagId >= 6 or bankType != null)
      const bankTabs = [];
      const numericKeys = Object.keys(cdata)
        .map(k => parseInt(k, 10))
        .filter(k => !isNaN(k) && k >= 6)
        .sort((a, b2) => a - b2);
      for (const tabId of numericKeys) {
        const tb = cdata[String(tabId)];
        if (!tb || typeof tb !== "object") continue;
        const size = Number(tb.size) || 0;
        if (size <= 0) continue;
        const rawItems = (tb.items && typeof tb.items === "object") ? tb.items : {};
        const items = [];
        for (const [slotStr, tok] of Object.entries(rawItems)) {
          const slotNum = parseInt(slotStr, 10);
          if (!slotNum || isNaN(slotNum)) continue;
          const parsed = parseBagBrotherItemToken(tok, slotNum, cacheItems, cacheEnchants);
          if (parsed) items.push(parsed);
        }
        items.sort((a, b2) => a.slot - b2.slot);
        const linkId = tb.link ? parseInt(String(tb.link).split(":")[0], 10) || null : null;
        const tabMeta = linkId ? cacheItems[String(linkId)] : null;
        bankTabs.push({
          bagId: tabId,
          name: String(tb.name || `Tab ${tabId - 5}`),
          size,
          linkId,
          icon: tabMeta ? (tabMeta.icon || "") : "",
          items
        });
      }

      // Mail
      const mail = [];
      if (cdata.mail && typeof cdata.mail === "object") {
        for (const [slotStr, tok] of Object.entries(cdata.mail)) {
          const parsed = parseBagBrotherItemToken(tok, parseInt(slotStr, 10) || 0, cacheItems, cacheEnchants);
          if (parsed) mail.push(parsed);
        }
        mail.sort((a, b2) => a.slot - b2.slot);
      }

      // Equipped summary
      const equip = [];
      if (cdata.equip && typeof cdata.equip === "object") {
        for (const [slotStr, tok] of Object.entries(cdata.equip)) {
          const parsed = parseBagBrotherItemToken(tok, parseInt(slotStr, 10) || 0, cacheItems, cacheEnchants);
          if (parsed) equip.push(parsed);
        }
        equip.sort((a, b2) => a.slot - b2.slot);
      }

      const guildName = (cdata.guild && typeof cdata.guild === "object" && typeof cdata.guild["1"] === "string")
        ? cdata.guild["1"]
        : "";

      characters.push({
        key: `${realm}-${charName}`,
        realm,
        name: charName,
        className: String(cdata.class || ""),
        race: String(cdata.race || ""),
        level: Number(cdata.level) || 1,
        faction: cdata.faction === false ? "Horde" : "Alliance",
        money: Number(cdata.money) || 0,
        guild: guildName,
        bags,
        keyring,
        bankTabs,
        mail,
        equip
      });
    }
  }

  characters.sort((a, b) => (b.level - a.level) || (b.money - a.money) || a.name.localeCompare(b.name));
  return { characters };
}

function readBagBrotherNow(wowDir) {
  const dir = normalizeWowForeverDir(wowDir || watchedWowDir || detectDefaultWowForeverDir());
  if (!dir || !fs.existsSync(dir)) {
    return { ok: false, error: "WoW _forever_ folder not set yet. Click '🧩 Addon' in the top bar to link it." };
  }
  const found = findLatestBagBrotherLuaFile(dir);
  if (!found) {
    return {
      ok: false,
      wowDir: dir,
      notFound: true,
      error: "BagBrother.lua not found in WTF\\Account\\<ACCOUNT>\\SavedVariables\\. Make sure Bagnon / BagBrother is installed and you have logged out or /reloaded once."
    };
  }
  try {
    const parsed = parseBagBrotherLuaFile(found.path);
    if (!parsed || !Array.isArray(parsed.characters)) {
      return { ok: false, wowDir: dir, error: "BagBrother.lua exists but contains no BrotherBags character data yet." };
    }
    lastBagBrotherMtimeMs = found.mtimeMs;
    return {
      ok: true,
      wowDir: dir,
      filePath: found.path,
      mtimeMs: found.mtimeMs,
      characters: parsed.characters
    };
  } catch (err) {
    return { ok: false, wowDir: dir, error: `Could not parse BagBrother.lua: ${err.message}` };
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
    const foundBb = findLatestBagBrotherLuaFile(watchedWowDir);
    if (foundBb && foundBb.mtimeMs > lastBagBrotherMtimeMs) {
      try {
        const bbData = parseBagBrotherLuaFile(foundBb.path);
        if (bbData && Array.isArray(bbData.characters)) {
          lastBagBrotherMtimeMs = foundBb.mtimeMs;
          mainWindow.webContents.send("wow:bagbrother-data", {
            ok: true,
            auto: true,
            mtimeMs: foundBb.mtimeMs,
            characters: bbData.characters
          });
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
  const installedFiles = [];
  for (const ent of fs.readdirSync(srcAddonDir, { withFileTypes: true })) {
    if (!ent.isFile()) continue;
    if (!/\.(toc|lua|xml)$/i.test(ent.name)) continue;
    fs.copyFileSync(path.join(srcAddonDir, ent.name), path.join(dstAddonDir, ent.name));
    installedFiles.push(ent.name);
  }
  startWowSavedVarsWatcher(dir);
  const status = getCompanionAddonStatus(dir);
  return { ok: true, wowDir: dir, installedPath: dstAddonDir, installedFiles, version: status.bundledVersion || "", status };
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
    return { ok: true, wowDir: norm, status: getCompanionAddonStatus(norm) };
  } finally {
    viewsSuspended = false;
    applyViewBounds();
  }
});

ipcMain.handle("wow:addon-status", (_e, wowDir) => getCompanionAddonStatus(wowDir));
ipcMain.handle("wow:install-addon", (_e, wowDir) => installCompanionAddonToWow(wowDir));
ipcMain.handle("wow:sync-now", (_e, wowDir) => readWowSyncNow(wowDir));
ipcMain.handle("wow:watch-start", (_e, wowDir) => startWowSavedVarsWatcher(wowDir));
ipcMain.handle("wow:bagbrother-read", (_e, wowDir) => readBagBrotherNow(wowDir));

// Warcraft Logs Forever v2 API IPC
ipcMain.handle("wcl:test-auth", (_e, creds) => wclApi.testAuth(creds || {}));
ipcMain.handle("wcl:report-overview", (_e, payload) => wclApi.fetchReportOverview(payload || {}));
ipcMain.handle("wcl:fight-analysis", (_e, payload) => wclApi.fetchFightAnalysis(payload || {}));
ipcMain.handle("wcl:character-reports", (_e, payload) => wclApi.fetchCharacterReports(payload || {}));

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
