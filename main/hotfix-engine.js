// ==============================================================================
// main/hotfix-engine.js — Patchless Delta Raid Guides & Hotfix Digest (v1.27.0)
// ==============================================================================
const fs = require("fs");

const ORPHAN_DEV_NOTE_INLINE_RE = /\s*(?:\[\d{4}-\d{2}-\d{2}\]\s*)?Developers?'?\s+notes?:\s*(?:This\s+hotfix\s+did\s+not\s+work[^.\n]*\.?|We'?ve\s+removed\s+it[^.\n]*\.?)/gi;
const ORPHAN_DEV_NOTE_LINE_RE = /^(?:\[\d{4}-\d{2}-\d{2}\]\s*)?developers?'?\s+notes?:\s*(?:this\s+hotfix\s+did\s+not\s+work|we'?ve\s+removed\s+it|reverted)/i;

function isOrphanDevNoteLine(str) {
  return ORPHAN_DEV_NOTE_LINE_RE.test(String(str || '').trim());
}

function sanitizeLoadedGuidesObject(guidesObj) {
  if (!guidesObj || !guidesObj.raids) return guidesObj;
  for (const rKey of ['barrow', 'hyjal', 'onyxia']) {
    const r = guidesObj.raids[rKey];
    if (!r) continue;
    if (typeof r.desc === 'string' && ORPHAN_DEV_NOTE_INLINE_RE.test(r.desc)) {
      r.desc = r.desc.replace(ORPHAN_DEV_NOTE_INLINE_RE, '').replace(/\s{2,}/g, ' ').trim();
    }
    if (Array.isArray(r.bosses)) {
      r.bosses.forEach(b => {
        if (b && Array.isArray(b.raidTips)) {
          b.raidTips = b.raidTips.filter(t => !isOrphanDevNoteLine(t));
        }
      });
    }
  }
  return guidesObj;
}

function createHotfixEngine({ BUNDLED_RAID_GUIDES_FILE, CUSTOM_RAID_GUIDES_FILE, CUSTOM_RAID_GUIDES_BACKUP_FILE, cache }) {
  const { readItemCache, writeItemCache, decodeHtmlEntities, fetchTextChromium, fetchRenderedWithOffscreenWindow } = cache;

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
    sanitizeLoadedGuidesObject(custom);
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
      if (isOrphanDevNoteLine(cleanTxt)) continue;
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
  const orphanDevNoteRe = /^(?:\[\d{4}-\d{2}-\d{2}\]\s*)?developers?'?\s+notes?:\s*(?:this\s+hotfix\s+did\s+not\s+work|we'?ve\s+removed\s+it|reverted)/i;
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
    if (skipRe.test(ln) || clientNoiseRe.test(ln) || orphanDevNoteRe.test(ln)) continue;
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

  function resetRaidGuides() {
    try {
      if (fs.existsSync(CUSTOM_RAID_GUIDES_FILE)) fs.unlinkSync(CUSTOM_RAID_GUIDES_FILE);
    } catch (_) {}
    return loadRaidGuidesData();
  }

  return {
    RAID_BOSS_MATCH_RULES,
    matchHotfixTextToBoss,
    normTipKey,
    loadRaidGuidesData,
    getRaidGuidesStatus,
    saveCustomRaidGuides,
    mergeRaidGuidesDelta,
    undoLastRaidGuideMerge,
    resetRaidGuides,
    htmlToCleanLines,
    extractBestDateFromContent,
    extractStructuredHotfixDigest,
    extractHotfixDigest,
    fetchSourceResilient,
    checkLatestRaidHotfixes,
    checkMythicSimBisStamp
  };
}

module.exports = { createHotfixEngine };
