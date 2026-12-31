// ==============================================================================
// main/cache.js — Save I/O, In-Memory item-cache.json Singleton & Tooltip API
// ==============================================================================
const fs = require("fs");
const https = require("https");
const { BrowserWindow, session, net } = require("electron");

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

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function createCacheModule({ SAVE_FILE, BACKUP_FILE, ITEM_CACHE_FILE, SESSION_PARTITION, ITEM_CACHE_TTL_MS }) {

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

// In-Memory item-cache.json Singleton with Debounced Disk Persistence (v1.27.0)
// Eliminates synchronous readFileSync/JSON.parse thrashing on every tooltip lookup & 4s BagBrother poll
let memCache = null;
let memCacheLoaded = false;
let cacheWriteTimer = null;
let cacheDirty = false;
const CACHE_WRITE_DEBOUNCE_MS = 650;

function createEmptyCache() {
  return {
    items: {},
    enchants: {},
    nameToId: {},
    meta: { lastHotfixDate: "", lastInvalidatedAt: 0, lastReason: "" }
  };
}

function loadItemCacheFromDisk() {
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
      memCache = {
        items: data.items || {},
        enchants: cleanEnchants,
        nameToId: data.nameToId || {},
        meta
      };
      memCacheLoaded = true;
      return memCache;
    }
  } catch (_) {}
  memCache = createEmptyCache();
  memCacheLoaded = true;
  return memCache;
}

function readItemCache() {
  if (!memCacheLoaded || !memCache) {
    return loadItemCacheFromDisk();
  }
  return memCache;
}

function flushItemCacheNow() {
  if (cacheWriteTimer) {
    clearTimeout(cacheWriteTimer);
    cacheWriteTimer = null;
  }
  if (!memCache || !cacheDirty) return;
  try {
    const tmp = ITEM_CACHE_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(memCache, null, 2), "utf-8");
    fs.renameSync(tmp, ITEM_CACHE_FILE);
    cacheDirty = false;
  } catch (_) {}
}

function writeItemCache(cache, immediate = false) {
  if (cache && typeof cache === "object") {
    memCache = cache;
    memCacheLoaded = true;
  }
  cacheDirty = true;
  if (immediate) {
    flushItemCacheNow();
    return;
  }
  if (cacheWriteTimer) clearTimeout(cacheWriteTimer);
  cacheWriteTimer = setTimeout(() => {
    cacheWriteTimer = null;
    flushItemCacheNow();
  }, CACHE_WRITE_DEBOUNCE_MS);
  if (cacheWriteTimer && typeof cacheWriteTimer.unref === "function") {
    cacheWriteTimer.unref();
  }
}

function learnEnchants(enchMap) {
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
}

function clearItemCache() {
  if (cacheWriteTimer) {
    clearTimeout(cacheWriteTimer);
    cacheWriteTimer = null;
  }
  memCache = createEmptyCache();
  memCacheLoaded = true;
  cacheDirty = false;
  try {
    if (fs.existsSync(ITEM_CACHE_FILE)) fs.unlinkSync(ITEM_CACHE_FILE);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

function getAllCachedItems() {
  const cache = readItemCache();
  return {
    ok: true,
    items: cache.items || {},
    enchants: cache.enchants || {},
    meta: cache.meta || {}
  };
}

async function enrichRecipesForever(recipes) {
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

  return {
    KNOWN_ENCHANTS,
    sleep,
    readSaveFile,
    writeSaveFile,
    isPollutedEnchantText,
    readItemCache,
    writeItemCache,
    flushItemCacheNow,
    clearItemCache,
    learnEnchants,
    getAllCachedItems,
    isCacheEntryStale,
    getItemCacheInfo,
    invalidateItemCacheEntries,
    refreshAllCachedItems,
    fetchJsonUrl,
    decodeHtmlEntities,
    parseWowheadTooltipHtml,
    resolveSingleItem,
    resolveItemBatch,
    getCachedItemEntry,
    fetchTextUrl,
    fetchTextChromium,
    fetchRenderedWithOffscreenWindow,
    searchForeverItemIdByName,
    enrichRouteItemsForever,
    enrichRecipesForever,
    inferSlotFromItemName,
    normalizeWowheadSlotLabel
  };
}

module.exports = { createCacheModule, KNOWN_ENCHANTS, sleep };
