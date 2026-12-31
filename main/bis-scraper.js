// ==============================================================================
// main/bis-scraper.js — Universal Multi-Source BiS Engine & Wowhead Inspector
// ==============================================================================
const crypto = require("crypto");
const { BrowserWindow } = require("electron");

function createBisScraper({ SESSION_PARTITION, cache, hotfix }) {
  const { readItemCache, writeItemCache, resolveSingleItem, searchForeverItemIdByName, fetchTextChromium, sleep } = cache;
  const { htmlToCleanLines, extractBestDateFromContent, checkMythicSimBisStamp } = hotfix;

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
        if (!existingSeen.has(nm.toLowerCase()) && existing.candidates.length < 12) {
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
        if (!['wowhead', 'icyveins', 'gsheet', 'wowforeverbislist', 'classicwowforever'].includes(prefs.provider)) {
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
        if (!b.seen.has(low) && (!idTag || !b.seen.has(idTag)) && b.candidates.length < 12) {
          b.seen.add(low);
          if (idTag) b.seen.add(idTag);
          b.candidates.push({
            name: nm,
            id: resolvedId,
            quality: cand.quality != null ? cand.quality : null,
            source: String(cand.source || '').trim().slice(0, 95),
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
      // PARSER 2: Wowhead (Deterministic v1.23.1 - built from verified live DOM!)
      // Reads:
      //   (1) Tabbed summary tables (Slot | Name | Source) & Enchant tables
      //       (Slot | Enchant | Source) scoped strictly to Raid BiS vs Pre-Raid BiS
      //   (2) Every per-slot (Rank | Item | Source) table in #guide-body, mapped
      //       via its nearest preceding heading ("Best in Slot <Slot> Armor/Jewelry/...")
      // -----------------------------------------------------------------------
      if (rawSlots.length < 5 && prefs.provider === 'wowhead') {
        const sMap = new Map();
        const sOrder = [];
        const whEnchants = {};
        const targetIsPre = prefs.phase === 'preraid';
        const guideRoot = document.querySelector('#guide-body, .guide-body') || root;

        function whTxt(el) {
          if (!el) return '';
          return String(el.textContent || el.innerText || '').replace(/\\s+/g, ' ').trim();
        }

        function whCleanSource(raw) {
          return String(raw || '')
            .replace(/\\(\\s+/g, '(')
            .replace(/\\s+\\)/g, ')')
            .replace(/\\s+:/g, ':')
            .replace(/\\s+/g, ' ')
            .trim();
        }

        function whQualityFromEl(a) {
          if (!a) return null;
          const cls = String(a.className || '');
          const m = cls.match(/\\bq([0-5])\\b/);
          return m ? parseInt(m[1], 10) : null;
        }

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
          const href = a.getAttribute('href') || '';
          const sm = href.match(/item=\\d+\\/([a-z0-9-]{3,65})/i);
          if (sm) return sm[1].split('-').map(w => w ? w[0].toUpperCase() + w.slice(1) : '').join(' ');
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

        function whCellItemAnchors(cell) {
          if (!cell) return [];
          return [...cell.querySelectorAll('a')].filter(a => isItemLink(a) && !whIsMatOrToken(a));
        }

        function mapWhHeadingToSlot(headingEl) {
          if (!headingEl) return '';
          const idRaw = String(headingEl.id || '').toLowerCase().trim();
          const txtRaw = whTxt(headingEl);
          const txtLow = txtRaw.toLowerCase();
          if (/enchant|consumable|gem|profession|talent|stat\\s+priority|set\\s+bonus|macro|addon|drop\\s+the\\s+ads/.test(txtLow)) return '';

          // 1. Parse explicit Wowhead heading text: "Best in Slot <Slot> Armor/Jewelry/Weapons/Offhands/Wands for ..."
          const bisM = txtRaw.match(/best\\s+in\\s+slot\\s+(.+?)\\s+(?:for|in)\\b/i);
          const core = (bisM ? bisM[1] : txtRaw)
            .replace(/\\b(?:armor|jewelry|gear|slot|bis|options?|items?|upgrades?|list|guide)\\b/ig, ' ')
            .replace(/\\s+/g, ' ')
            .trim()
            .toLowerCase();

          const probe = core || idRaw;
          if (/^(?:head|helm|helms|helmet|headpiece)$/.test(probe) || idRaw === 'head' || idRaw === 'helm') return 'Head';
          if (/^(?:neck|necklace|amulet)$/.test(probe) || idRaw === 'neck') return 'Neck';
          if (/^(?:shoulder|shoulders)$/.test(probe) || idRaw === 'shoulder' || idRaw === 'shoulders') return 'Shoulders';
          if (/^(?:back|cloak|cloaks)$/.test(probe) || idRaw === 'back' || idRaw === 'cloak') return 'Back';
          if (/^(?:chest|chestpiece|robe|robes)$/.test(probe) || idRaw === 'chest') return 'Chest';
          if (/^(?:wrist|wrists|bracer|bracers)$/.test(probe) || idRaw === 'wrist' || idRaw === 'wrists' || idRaw === 'bracers') return 'Wrist';
          if (/^(?:hand|hands|glove|gloves)$/.test(probe) || idRaw === 'hand' || idRaw === 'hands' || idRaw === 'gloves') return 'Hands';
          if (/^(?:waist|belt|belts)$/.test(probe) || idRaw === 'waist' || idRaw === 'belt') return 'Waist';
          if (/^(?:leg|legs|pants|leggings)$/.test(probe) || idRaw === 'leg' || idRaw === 'legs') return 'Legs';
          if (/^(?:feet|foot|boot|boots)$/.test(probe) || idRaw === 'feet' || idRaw === 'boots') return 'Feet';
          if (/^(?:ring|rings|finger|fingers)$/.test(probe) || idRaw === 'ring' || idRaw === 'rings') return 'Ring';
          if (/^(?:trinket|trinkets)$/.test(probe) || idRaw === 'trinket' || idRaw === 'trinkets') return 'Trinket';
          if (/^(?:one[-\\s]?handed\\s+weapons?|two[-\\s]?handed\\s+weapons?|main[-\\s]?hand\\s*weapons?|main[-\\s]?hands?|weapons?|staves|staffs|1h\\s+weapons?|2h\\s+weapons?|dual[-\\s]?wield\\s+weapons?)$/.test(probe) || /^(?:main-?hand|weapons?|one-?handed|two-?handed)/.test(idRaw)) return 'Main Hand';
          if (/^(?:off[-\\s]?hands?|offhands?|held\\s+in\\s+off[-\\s]?hand|shields?)$/.test(probe) || /^(?:off-?hands?|offhands?|shields?)/.test(idRaw)) return 'Off Hand';
          if (/^(?:wands?|ranged|ranged\\s+weapons?|bows?|guns?|crossbows?|thrown|relics?|idols?|totems?|librams?)$/.test(probe) || /^(?:wands?|ranged|relics?|idols?|totems?|librams?)/.test(idRaw)) return 'Wand';
          return '';
        }

        function findNearestPrecedingHeading(el) {
          const headings = [...guideRoot.querySelectorAll('h2, h3, h4')];
          let best = null;
          for (const h of headings) {
            if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) {
              best = h;
            } else {
              break;
            }
          }
          return best;
        }

        function findPhaseTabContainer(wantPre) {
          const candidates = [...guideRoot.querySelectorAll('[id^="tab-"]')];
          const preHit = candidates.find(el => /pre[-_]?raid/i.test(el.id));
          const raidHit = candidates.find(el => /raid[-_]?bis/i.test(el.id) && !/pre[-_]?raid/i.test(el.id));
          if (wantPre && preHit) return preHit;
          if (!wantPre && raidHit) return raidHit;

          for (const wrap of guideRoot.querySelectorAll('.tabs-wrapper')) {
            const tabBar = wrap.querySelector(':scope > .tabs');
            const contentWrap = wrap.querySelector(':scope > .tabbed-contents');
            if (!tabBar || !contentWrap) continue;
            const tabLabels = [...tabBar.children].map(c => whTxt(c).toLowerCase()).filter(Boolean);
            const panels = [...contentWrap.children];
            const idx = tabLabels.findIndex(lbl => wantPre ? /pre[-\\s]?raid|pre[-\\s]?bis/.test(lbl) : (/raid\\s*bis|tier\\s*1|phase\\s*1/.test(lbl) && !/pre/.test(lbl)));
            if (idx >= 0 && panels[idx]) return panels[idx];
          }
          return null;
        }

        function getTableHeaders(tbl) {
          const firstTr = tbl.querySelector('thead tr, tr');
          if (!firstTr) return [];
          return [...firstTr.querySelectorAll('th, td')].map(c => whTxt(c).toLowerCase());
        }

        // 2A. Harvest Enchants & Summary #1 BiS strictly from the matching Phase tab panel
        const phasePanel = findPhaseTabContainer(targetIsPre);
        if (phasePanel) {
          for (const tbl of phasePanel.querySelectorAll('table')) {
            const hdrs = getTableHeaders(tbl);
            if (hdrs.length < 2) continue;

            // Enchant table: Slot | Enchant | Source
            if (hdrs[0] === 'slot' && /enchant/.test(hdrs[1] || '')) {
              for (const tr of [...tbl.querySelectorAll('tr')].slice(1)) {
                const cells = [...tr.querySelectorAll('th, td')];
                if (cells.length < 2) continue;
                const sk = normEnchantSlotKey(whTxt(cells[0]));
                const en = whTxt(cells[1]);
                if (sk && en && en.length >= 3 && !whEnchants[sk]) whEnchants[sk] = en;
              }
              continue;
            }

            // Gear summary table: Slot | Name/Item | Source
            if (hdrs[0] === 'slot' && /^(name|item|gear|bis)$/.test(hdrs[1] || '')) {
              let sumRing = 0;
              let sumTrink = 0;
              for (const tr of [...tbl.querySelectorAll('tr')].slice(1)) {
                const cells = [...tr.querySelectorAll('th, td')];
                if (cells.length < 2) continue;
                let slotLbl = whTxt(cells[0]).split(/\\(|\\n/)[0].trim();
                if (!SLOT_HDR_RE.test(slotLbl)) continue;
                if (/^rings?$/i.test(slotLbl)) { sumRing++; slotLbl = sumRing === 1 ? 'Ring 1' : 'Ring 2'; }
                if (/^trinkets?$/i.test(slotLbl)) { sumTrink++; slotLbl = sumTrink === 1 ? 'Trinket 1' : 'Trinket 2'; }
                const anchors = whCellItemAnchors(cells[1]);
                const src = cells[2] ? whCleanSource(whTxt(cells[2])) : '';
                const ench = whEnchants[normEnchantSlotKey(slotLbl)] || '';
                for (const a of anchors.slice(0, 1)) {
                  const nm = whAnchorName(a);
                  if (nm) {
                    addSlotCandidate(sMap, sOrder, slotLbl, {
                      name: nm,
                      id: parseItemId(a),
                      quality: whQualityFromEl(a),
                      source: src,
                      delta: targetIsPre ? 'Pre-Raid BiS' : 'BiS'
                    }, ench);
                  }
                }
              }
            }
          }
          for (const entry of sOrder) {
            const ek = normEnchantSlotKey(entry.slotLabel);
            if (ek && whEnchants[ek] && !entry.enchant) entry.enchant = whEnchants[ek];
          }
        }

        // 2B. Parse EVERY per-slot Rank | Item | Source table in #guide-body
        const allTables = [...guideRoot.querySelectorAll('table')];
        for (const tbl of allTables) {
          if (tbl.closest('.tabs-wrapper')) continue;
          const hdrs = getTableHeaders(tbl);
          if (hdrs.length < 2) continue;
          const rankCol = hdrs.findIndex(h => /^rank$/.test(h));
          const itemCol = hdrs.findIndex(h => /^(item|name|gear|weapon|wand|trinket|ring)$/.test(h));
          if (rankCol === -1 || itemCol === -1) continue;
          const srcCol = hdrs.findIndex(h => /^(source|drop|where|location|acquisition)$/.test(h));

          const prevH = findNearestPrecedingHeading(tbl);
          const slotLbl = mapWhHeadingToSlot(prevH);
          if (!slotLbl) continue;

          const targetSlotLabels = slotLbl === 'Ring'
            ? (sMap.has('ring 1') || sMap.has('ring 2') ? ['Ring 1', 'Ring 2'] : ['Ring'])
            : (slotLbl === 'Trinket'
                ? (sMap.has('trinket 1') || sMap.has('trinket 2') ? ['Trinket 1', 'Trinket 2'] : ['Trinket'])
                : [slotLbl]);

          for (const tr of [...tbl.querySelectorAll('tr')].slice(1)) {
            const cells = [...tr.querySelectorAll('th, td')];
            if (cells.length <= itemCol) continue;
            const rankTxt = whTxt(cells[rankCol]);
            const anchors = whCellItemAnchors(cells[itemCol]);
            if (!anchors.length) continue;
            const a = anchors[0];
            const nm = whAnchorName(a);
            if (!nm || isBadCandidateName(nm)) continue;
            const src = (srcCol >= 0 && cells[srcCol]) ? whCleanSource(whTxt(cells[srcCol])) : '';

            if (targetIsPre && /^legendary$/i.test(rankTxt)) continue;

            const candObj = {
              name: nm,
              id: parseItemId(a),
              quality: whQualityFromEl(a),
              source: src,
              delta: rankTxt && rankTxt.length <= 24 ? rankTxt : ''
            };

            const ench = whEnchants[normEnchantSlotKey(slotLbl)] || '';
            for (const tgtLbl of targetSlotLabels) {
              addSlotCandidate(sMap, sOrder, tgtLbl, candObj, ench);
            }
          }
        }

        for (const [k, v] of Object.entries(whEnchants)) {
          if (!pageEnchants[k]) pageEnchants[k] = v;
        }
        for (const h of sOrder) {
          const ek = normEnchantSlotKey(h.slotLabel);
          if (ek && whEnchants[ek] && !h.enchant) h.enchant = whEnchants[ek];
          rawSlots.push({ slotLabel: h.slotLabel, enchant: h.enchant, candidates: h.candidates });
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
              candidates: cands.map((c, idx) => ({ rank: idx + 1, id: c.id || null, quality: c.quality != null ? c.quality : null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" }))
            };
          }
          if (!slots[s2]) {
            const shifted = [cands[1], cands[0], ...cands.slice(2)];
            slots[s2] = {
              enchant: fallbackEnch,
              candidates: shifted.map((c, idx) => ({ rank: idx + 1, id: c.id || null, quality: c.quality != null ? c.quality : null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" }))
            };
          }
        } else {
          if (!slots[mapped.slotId]) {
            slots[mapped.slotId] = {
              enchant: fallbackEnch,
              candidates: cands.map((c, idx) => ({ rank: idx + 1, id: c.id || null, quality: c.quality != null ? c.quality : null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" }))
            };
          } else {
            const existing = slots[mapped.slotId];
            const seen = new Set(existing.candidates.map(x => String(x.name || "").toLowerCase()));
            for (const c of cands) {
              if (!seen.has(c.name.toLowerCase()) && existing.candidates.length < 12) {
                seen.add(c.name.toLowerCase());
                existing.candidates.push({ rank: existing.candidates.length + 1, id: c.id || null, quality: c.quality != null ? c.quality : null, name: c.name, source: c.source || "", category: guessBisCategory(c.source, c.name), delta: c.delta || "", notes: "" });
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

  return {
    hashBisSlots,
    detectBisProvider,
    normalizeParsedBisSlot,
    isExplicitRaidCandidate,
    guessBisCategory,
    parseCsvRows,
    buildGoogleSheetCsvUrl,
    parseSlotRowsFromMatrix,
    enrichBisSlotsForeverIds,
    fetchGoogleSheetBis,
    fetchBisSourceData,
    inspectWowheadPageStructure,
    checkTrackedBisSources
  };
}

module.exports = { createBisScraper };
