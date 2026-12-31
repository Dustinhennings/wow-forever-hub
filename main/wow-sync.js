// ==============================================================================
// main/wow-sync.js — Companion Addon Installer, SavedVariables & BagBrother.lua
// ==============================================================================
const fs = require("fs");
const path = require("path");

function createWowSync({ APP_DIR, getMainWindow, cache }) {
  const { KNOWN_ENCHANTS, readItemCache } = cache;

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
    const winRef = getMainWindow();
    if (!winRef || winRef.isDestroyed() || !watchedWowDir) return;
    const found = findLatestSyncLuaFile(watchedWowDir);
    if (found && found.mtimeMs > lastSyncMtimeMs) {
      try {
        const data = parseHubSyncLuaFile(found.path);
        if (data) {
          lastSyncMtimeMs = found.mtimeMs;
          winRef.webContents.send("wow:sync-data", { ok: true, auto: true, data });
        }
      } catch (_) {}
    }
    const foundBb = findLatestBagBrotherLuaFile(watchedWowDir);
    if (foundBb && foundBb.mtimeMs > lastBagBrotherMtimeMs) {
      try {
        const bbData = parseBagBrotherLuaFile(foundBb.path);
        if (bbData && Array.isArray(bbData.characters)) {
          lastBagBrotherMtimeMs = foundBb.mtimeMs;
          winRef.webContents.send("wow:bagbrother-data", {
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

  function getWatchedWowDir() {
    return watchedWowDir;
  }

  function stopWowSavedVarsWatcher() {
    if (wowPollTimer) {
      clearInterval(wowPollTimer);
      wowPollTimer = null;
    }
  }

  return {
    detectDefaultWowForeverDir,
    normalizeWowForeverDir,
    readTocVersion,
    compareSemver,
    getCompanionAddonStatus,
    readWowSyncNow,
    readBagBrotherNow,
    startWowSavedVarsWatcher,
    stopWowSavedVarsWatcher,
    installCompanionAddonToWow,
    getWatchedWowDir
  };
}

module.exports = { createWowSync };
