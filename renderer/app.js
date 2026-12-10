
const PAWN_STRINGS = {
  holy: `( Pawn: v1: "Forever-Priest-Holy-P1": Class=Priest, Spec=Holy, Healing=1.00, Spirit=0.95, Mp5=0.80, Intellect=0.45, HasteRating=0.55, CritRating=0.35, Stamina=0.25 )`,
  shadow: `( Pawn: v1: "Forever-Priest-Shadow-P1": Class=Priest, Spec=Shadow, HitRating=1.18, SpellDamage=1.00, ShadowSpellDamage=1.00, CritRating=0.91, HasteRating=0.63, Intellect=0.25, Mp5=0.10, Spirit=0.05, Stamina=0.05 )`
};

const GEAR_SLOTS = [
  { id: "head", label: "Head", col: "left", wowSlot: 1, enchantable: true },
  { id: "neck", label: "Neck", col: "left", wowSlot: 2, enchantable: true },
  { id: "shoulder", label: "Shoulders", col: "left", wowSlot: 3, enchantable: false },
  { id: "back", label: "Back", col: "left", wowSlot: 15, enchantable: true },
  { id: "chest", label: "Chest", col: "left", wowSlot: 5, enchantable: true },
  { id: "wrist", label: "Wrist", col: "left", wowSlot: 9, enchantable: true },
  { id: "hands", label: "Hands", col: "right", wowSlot: 10, enchantable: true },
  { id: "waist", label: "Waist", col: "right", wowSlot: 6, enchantable: false },
  { id: "legs", label: "Legs", col: "right", wowSlot: 7, enchantable: true },
  { id: "feet", label: "Feet", col: "right", wowSlot: 8, enchantable: true },
  { id: "ring1", label: "Ring 1", col: "right", wowSlot: 11, enchantable: false },
  { id: "ring2", label: "Ring 2", col: "right", wowSlot: 12, enchantable: false },
  { id: "trinket1", label: "Trinket 1", col: "right", wowSlot: 13, enchantable: false },
  { id: "trinket2", label: "Trinket 2", col: "right", wowSlot: 14, enchantable: false },
  { id: "mainhand", label: "Main Hand", col: "weapon", wowSlot: 16, enchantable: true },
  { id: "offhand", label: "Off-Hand", col: "weapon", wowSlot: 17, enchantable: true },
  { id: "ranged", label: "Wand / Ranged", col: "weapon", wowSlot: 18, enchantable: false }
];

const WOWSIMS_ORDER = [
  "head", "neck", "shoulder", "back", "chest", "wrist",
  "hands", "waist", "legs", "feet",
  "ring1", "ring2", "trinket1", "trinket2",
  "mainhand", "offhand", "ranged"
];

const DEFAULT_SITES = [
  { id: "site_wh", icon: "📘", label: "Wowhead Forever", url: "https://www.wowhead.com/forever" },
  { id: "site_fc", icon: "🔄", label: "ForeverChanges", url: "https://foreverchanges.pro/" },
  { id: "site_mt", icon: "⚔️", label: "Method Raid Guides", url: "https://www.method.gg/wow-forever/raids" },
  { id: "site_zh", icon: "✨", label: "Zockify Holy BiS", url: "https://www.zockify.com/forever/priest/holy/" },
  { id: "site_zg", icon: "⚙️", label: "Zockify Gear Planner", url: "https://www.zockify.com/forever/gear/" },
  { id: "site_ms", icon: "📊", label: "MythicSim (/msim)", url: "https://mythicsim.com/wow-forever/sim" },
  { id: "site_ts", icon: "💰", label: "Timesaver.gg Hub", url: "https://timesaver.gg/guides/wow-forever/raids" },
  { id: "site_ba", icon: "🛡️", label: "Blizzard Armory", url: "https://worldofwarcraft.blizzard.com/en-us/forever/us/armory" },
  { id: "site_fa", icon: "🧭", label: "Forever Armoury", url: "https://foreverarmoury.com/" },
  { id: "site_rd", icon: "💬", label: "r/wowforever", url: "https://www.reddit.com/r/wowforever/" },
  { id: "site_yt", icon: "▶️", label: "YouTube", url: "https://www.youtube.com/" }
];

// Dynamic Ground-Truth Anchor injected into AI prompts (auto-pipes equipped & owned items to block duplicate recommendations)
const PIX_XIZZIX_CASTER_ITEMS = [
  { id: 272439, name: "Serenity Field", role: "Holy BiS" },
  { id: 272438, name: "Weakness Analyzer", role: "Shadow/Dual" },
  { id: 272407, name: "Blessed Band of Light", role: "Holy BiS" },
  { id: 272406, name: "Channeler's Ring", role: "Shadow" },
  { id: 272413, name: "Drape of Recovery", role: "Holy" },
  { id: 272411, name: "Arcanoweave Cloak", role: "Shadow" },
  { id: 272394, name: "Penitent's Cinch", role: "Holy BiS" },
  { id: 272393, name: "Magician's Cord", role: "Shadow" }
];

function collectOwnedCharacterItems() {
  const c = (state && state.character) || {};
  const loadouts = c.loadouts || {};
  const ownedIds = new Set();
  const ownedLowerNames = new Set();
  const orderedNames = [];

  function addItem(it) {
    if (!it) return;
    if (it.id) ownedIds.add(Number(it.id));
    const nm = (it.name || "").trim();
    if (nm && !/^Item #\d+$/i.test(nm)) {
      const low = nm.toLowerCase();
      if (!ownedLowerNames.has(low)) {
        ownedLowerNames.add(low);
        orderedNames.push(nm);
      }
    } else if (it.id) {
      const pix = PIX_XIZZIX_CASTER_ITEMS.find(p => p.id === Number(it.id));
      if (pix && !ownedLowerNames.has(pix.name.toLowerCase())) {
        ownedLowerNames.add(pix.name.toLowerCase());
        orderedNames.push(pix.name);
      }
    }
  }

  // Prioritize active loadout first, then remaining loadouts, then unique bag items
  const activeKey = c.activeLoadout || "holy";
  const order = [activeKey, ...["holy", "shadow", "fr"].filter(k => k !== activeKey)];
  order.forEach(lk => {
    const map = loadouts[lk] || {};
    GEAR_SLOTS.forEach(s => addItem(map[s.id]));
  });
  (c.bagItems || []).forEach(addItem);

  return { ownedIds, ownedLowerNames, orderedNames };
}

function buildForeverRulesAnchor() {
  const { ownedIds, ownedLowerNames, orderedNames } = collectOwnedCharacterItems();

  function pixLabel(itemId, fallbackName, role) {
    const isOwned = ownedIds.has(itemId) || ownedLowerNames.has(fallbackName.toLowerCase());
    return `${fallbackName} (${role}${isOwned ? " — ALREADY OWNED" : ""})`;
  }

  const lines = [
    `=== WOW: FOREVER PHASE 1 GROUND-TRUTH RULES (DO NOT HALLUCINATE CLASSIC/SoD ITEMS) ===`,
    `- Current Phase (Dec 2026): Phase 1 raids ONLY — Barrow Deeps (10p, 8 bosses; 3 behind Watchers rep), Hyjal Summit (20p, 13 bosses), and Onyxia's Lair (40p). Molten Core, ZG, AQ, and AV Exalted (e.g., Lei of the Lifegiver) are NOT available unless explicitly verified in Forever Phase 1.`,
    `- Pix Xizzix (Booty Bay, 250 Real Cap) DOES NOT sell SoD Tier 1 or T0.5 tokens. Exact caster/healer items:`,
    `  • Trinkets (125 Reals, ilvl 65, Unique-Equipped 1): ${pixLabel(272439, "Serenity Field", "Holy BiS")} | ${pixLabel(272438, "Weakness Analyzer", "Shadow/Dual")}`,
    `  • Rings (75 Reals, ilvl 65): ${pixLabel(272407, "Blessed Band of Light", "Holy BiS")} | ${pixLabel(272406, "Channeler's Ring", "Shadow")}`,
    `  • Cloaks (75 Reals, ilvl 65): ${pixLabel(272413, "Drape of Recovery", "Holy")} | ${pixLabel(272411, "Arcanoweave Cloak", "Shadow")}`,
    `  • Belts (100 Reals, ilvl 60): ${pixLabel(272394, "Penitent's Cinch", "Holy BiS")} | ${pixLabel(272393, "Magician's Cord", "Shadow")}`,
    `- Unified Ratings: 10 Hit = 1%, 14 Crit = 1%, 10 Haste = 1%. +Healing converts ~35% to Spell Damage. Shadow Hit cap = 70 Hit Rating on gear (+5/5 Shadow Focus).`,
    `- Forever Enchants exist for Neck (Healing/Spell Power), Weapon (Insight / Revelation / 2H Spellblasting +65 SP), Off-Hand (Wisdom), Boots (Speed), Gloves (Minor Haste / Mystic Rugged Armor Kit +6 SP & Heal).`,
    `- World buffs & Darkmoon Faire buffs drop on raid entry. Drakefire Amulet only needs to be in bags for Onyxia.`
  ];

  if (orderedNames.length) {
    lines.push(`- ALREADY OWNED / EQUIPPED (DO NOT RECOMMEND): ${orderedNames.join(", ")}.`);
  }
  lines.push(`- DUPLICATE GUARDRAIL: Never recommend any Pix Xizzix item or drop listed in ALREADY OWNED. If a vendor item does not appear as a positive upgrade in the Droptimizer, assume I already own it or it is not an upgrade.`);
  lines.push(`=======================================================================================`);
  return lines.join("\n");
}

const IN_DEMAND_ROTATIONS = {
  elven: {
    short: "In Demand: Dire Maul",
    title: "In Demand - Ancient Elven Curiosities",
    items: [
      "Dire Maul East — Alzzin the Wildshaper → Felvine Seed",
      "Dire Maul West — Prince Tortheldrin → Ancient Memento",
      "Dire Maul North — King Gordok → Earthstone Diamond Pinky Ring"
    ]
  },
  blackrock: {
    short: "In Demand: Blackrock",
    title: "In Demand - Blackrock Legal Records",
    items: [
      "UBRS (10p) — General Drakkisath → Nefarion's Remit",
      "LBRS (5p) — Overlord Wyrmthalak → Overseer's License",
      "BRD (5p) — Emperor Dagran Thaurissan → Bronzebeard Wedding Contract"
    ]
  },
  plague: {
    short: "In Demand: Plaguelands",
    title: "In Demand - Plague Records",
    items: [
      "Scholomance — Darkmaster Gandling → Headmaster's Records",
      "Stratholme Undead — Baron Rivendare → Grain Shipment Records",
      "Stratholme Live — Grand Crusader Dathrohan → Dathrohan's Correspondence"
    ]
  },
  titan: {
    short: "In Demand: Titan Relics",
    title: "In Demand - Titan Relics",
    items: [
      "Temple of Atal'Hakkar — Shade of Eranikus → Ysera's Tear",
      "Blackmaw Hold (Azshara) — Varrox Bleakhoof → Mark of Xavius",
      "Shaper's Terrace (Un'Goro) — Nanaya → Freya's Sigil"
    ]
  }
};

/* ============================================================================
   PHASE 1 RAID PREP DATA
   ============================================================================ */
const RAIDS = {
  barrow: {
    name: "Barrow Deeps",
    subtitle: "10-Player · 8 Bosses (5 Open Now + 3 Watchers Rep Locked) · Tier 1 Drops · World Buffs Dropped on Entry",
    desc: "3 Entrances: Mount Hyjal (/way 70.0 62.0), Winterspring Ruins of Kel'Theril (Watchers QM Nelanna Keeneye), and behind Varrox Bleakhoof in Blackmaw Hold. The 5 open bosses drop Corrupted Shards tied to the Brooch of the Wardens (Honored Watchers) for Vord'anaar Prison.",
    wayCmd: "/way Mount Hyjal 70.0 62.0 Barrow Deeps Entrance",
    wayLabel: "Copy Hyjal Entrance /way",
    links: [
      { label: "Timesaver Guide", url: "https://timesaver.gg/guides/wow-forever/barrow-deeps" },
      { label: "Method Raids", url: "https://www.method.gg/wow-forever/raids" },
      { label: "Mobalytics Loot", url: "https://mobalytics.gg/wow-forever/raids/barrow-deeps-overview-bosses-and-loot" },
      { label: "YouTube Clears", url: "https://www.youtube.com/results?search_query=wow+forever+barrow+deeps+raid+guide" }
    ],
    bosses: [
      { id: "bd_chillhowl", name: "1. Chillhowl", status: "open", tag: "Open · 3–5m Kill", holy: "Heavy spot-heal on active tank after Rime Slam (Bitter Cold tank swap). Keep raid topped so Stalagmite Upheaval never one-shots low players; AoE heal during Frigid Squall + Blizzard.", danger: "Frigid Squall pulls players in for 10s then casts Furious Smash (20-yd blast + ice puddle) — run >20 yds away before cast ends! Stay 5+ yds spread for Snowlder Toss & Stalagmites.", guideUrl: "https://www.method.gg/wow-forever/raids/the-barrow-deeps/chillhowl", guideLabel: "Method Guide" },
      { id: "bd_well", name: "2. Well of Sorrow", status: "open", tag: "Open · ~3:50 Kill", holy: "High sustained raid-wide healing check: Power Overwhelming accounts for ~50% of damage taken and is the #1 applied debuff in logged kills. Keep Renew/PoM rolling and pre-cast Prayer of Healing on spikes.", danger: "Watch overlapping Power Overwhelming debuff stacks and spot-heal targets dropping below 60% immediately.", guideUrl: "https://www.method.gg/wow-forever/raids", guideLabel: "Method Hub" },
      { id: "bd_khalith", name: "3. Khalith the Dreadspinner", status: "open", tag: "Open · Shard Boss", holy: "Watch for spider/poison/web mechanics and tank spikes; keep Abolish Disease / Dispel Magic ready for cleanseable debuffs and maintain spread positioning.", danger: "Drops Corrupted Dreadspinner Shard toward the Brooch of the Wardens — click Ask Gemini for newly posted Method/log tech.", guideUrl: "https://www.method.gg/wow-forever/raids", guideLabel: "Method Hub" },
      { id: "bd_tangleclaw", name: "4. Elder Tangleclaw", status: "open", tag: "Open · Shard Boss", holy: "Keep tank buffer high (PW:S + Renew + Greater Heal pre-casts) and watch for nature/root mechanics affecting melee or healers.", danger: "Drops Corrupted Tangleclaw Shard — check Timesaver logs or Ask Gemini as full boss breakdowns publish.", guideUrl: "https://www.method.gg/wow-forever/raids", guideLabel: "Method Hub" },
      { id: "bd_amethrax", name: "5. Amethrax", status: "open", tag: "Open · ~3:30 Kill", holy: "Holy Priest is #1 in early healing logs (51% of top parses alongside Resto Druid 49%). Strong throughput & tank/raid recovery fight — pace mana for a clean 3.5-minute burn.", danger: "Drops the 5th Corrupted Shard (Amethrax). Bring Major Mana + Dark Runes so you finish strong.", guideUrl: "https://www.method.gg/wow-forever/raids", guideLabel: "Method Hub" },
      { id: "bd_dellynar", name: "6. Del'lynar Songwood", status: "locked", tag: "Watchers Rep Door", holy: "Inside Vord'anaar Prison (behind the Brooch of the Wardens door). Expected to unlock after guilds reach Honored with The Watchers + collect the 5 Corrupted Shards.", danger: "No public kill logs yet — click Ask Gemini once guilds breach Vord'anaar Prison for fresh day-1 strats.", guideUrl: "https://timesaver.gg/guides/wow-forever/barrow-deeps", guideLabel: "Timesaver" },
      { id: "bd_ravus", name: "7. Ravus and Darlissa", status: "locked", tag: "Watchers Rep Door", holy: "Dual-boss encounter inside Vord'anaar Prison. Expect split tank healing assignments and multi-target damage management once unlocked.", danger: "Behind the Brooch of the Wardens door — use Ask Gemini for live updates as soon as first kills post.", guideUrl: "https://timesaver.gg/guides/wow-forever/barrow-deeps", guideLabel: "Timesaver" },
      { id: "bd_sonya", name: "8. Sonya Darkhallow", status: "locked", tag: "Final Boss · Locked", holy: "Final boss of Barrow Deeps. Plan full consumables, flasks, and raid CD rotation once your group unlocks the Vord'anaar Prison door.", danger: "Locked behind The Watchers reputation gate (~1+ week post-launch).", guideUrl: "https://timesaver.gg/guides/wow-forever/barrow-deeps", guideLabel: "Timesaver" }
    ]
  },
  hyjal: {
    name: "Hyjal Summit",
    subtitle: "20-Player · 13 Bosses · 3 Branching Wings · Tier 1 + Legendary Healing Staff (Taldramir, the Whispering Wood)",
    desc: "Entrance at Mount Hyjal peak near Nordrassil (/way 89 32 — fly to Summit of Eternity / Fayran Elthas). Opens with Bandalar, then splits into 3 wings before The Wild King. First full clear logged in 4h 23m on Dec 9–10.",
    wayCmd: "/way Mount Hyjal 89.0 32.0 Hyjal Summit Entrance",
    wayLabel: "Copy Summit Entrance /way",
    links: [
      { label: "Timesaver Guide", url: "https://timesaver.gg/guides/wow-forever/hyjal-summit" },
      { label: "Method Raids", url: "https://www.method.gg/wow-forever/raids" },
      { label: "Mobalytics Loot", url: "https://mobalytics.gg/wow-forever/raids/hyjal-summit-overview-bosses-and-loot" },
      { label: "YouTube Clears", url: "https://www.youtube.com/results?search_query=wow+forever+hyjal+summit+raid+guide" }
    ],
    bosses: [
      { id: "hs_bandalar", name: "1. Bandalar", status: "open", tag: "Opener · ~3:45 Kill", holy: "Opening ancient guardian before the 3 wings branch. Holy Priest makes up 38% of top-100 healer parses here. Straightforward opener to warm up healer assignments.", danger: "Watch tank spikes and keep Prayer of Mending bouncing on melee.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_gloomlurker", name: "2. Old Gloomlurker", status: "open", tag: "~2:30–4:50 Kill", holy: "Gruesome Wail is 45% of total raid damage taken alongside Writhing Agony — pre-position for Prayer of Healing and keep Renew rolling before Wail hits.", danger: "Renewing Fog heals him while he stands near it — tank must reposition him cleanly out of fog.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_gharalis", name: "3. Gharalis the Abyssal", status: "open", tag: "High Wipe Risk", holy: "Boiling Scream accounts for 55% of damage taken AND is the most-applied debuff — tied with Vicious Bite as #1 death cause in early kills! Heavy spot-healing + raid triage.", danger: "Logs show wipes as close as 0.01% — save Inner Focus + trinkets + Major Mana/Dark Rune for final 25%.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_decay", name: "4. Ancient of Decay", status: "open", tag: "~3–4m Kill", holy: "Cleanse Disease/Magic aggressively if debuffs ramp raid damage; keep steady Greater Heal / Renew efficiency on tanks.", danger: "Watch decay/nature puddles and stack/spread cues from your raid lead.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_battalion", name: "5. Time-Lost Battalion", status: "open", tag: "Longest Fight (5–7m)", holy: "Longest Hyjal Summit encounter (up to 7:15)! Heavy sustained melee/tank damage (32%+ of total damage). Downrank Greater Heal, use 5-second rule gaps, and chain Major Mana + Dark Runes early.", danger: "Running OOM at minute 5 is the main healer fail state — equip Spirit/MP5 gear and drink Greater Mageblood.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_sylvestris", name: "6. Sylvestris Dusksong", status: "open", tag: "~4:20 Kill", holy: "Consistent 4-minute fight; watch for dispel-heavy debuffs and keep ranged/healer group topped cleanly.", danger: "Click Ask Gemini for fresh log breakdowns as more 20-man kills upload.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_anara", name: "7. Anara Chillwind", status: "open", tag: "Major Progression Wall", holy: "One of the deadliest bosses on launch night (95 pulls / only 3 kills in early sample!). Stay strictly spread out and watch raid frames like a hawk for debuff removals.", danger: "Marks turn into stars and black holes on removal — stacking or careless dispelling wipes the raid!", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_minderel", name: "8. Elder Minderel", status: "open", tag: "Fire Burn Window", holy: "Crystallize freezes him in ice and makes him vulnerable to Fire damage — stabilize raid before/during freeze transitions so casters can pump safely.", danger: "Watch frost/shatter spikes on frozen targets or clustered melee.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_stillwind", name: "9. Tracker Stillwind", status: "open", tag: "Cleared Dec 9–10", holy: "Watch for sudden burst shots / bleeds or traps on random raid targets — Flash Heal + PW:S triage on targeted ranged/healers.", danger: "Click Ask Gemini or Timesaver for full hunter/pet mechanic details from opening-night logs.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_kathris", name: "10. Kathris the Haunted", status: "open", tag: "Area Fear · Fear Ward!", holy: "Confirmed Area Fear encounter! Keep Fear Ward on your main tank on cooldown, coordinate Tremor Totems, and stay out of fear range when possible.", danger: "Tank fear into raid breath/cleave or healer lockouts during heavy damage.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_council", name: "11. Council of Thorns", status: "open", tag: "Multi-Boss Council", holy: "Multi-tank / council fight — verify your assigned tank and keep Prayer of Mending bouncing across tanks & melee while watching interrupts.", danger: "Split healing coverage gaps when tanks move apart; stay alert for cross-room range fade on Danders Frames.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_nythus", name: "12. Nythus the Dreambound", status: "open", tag: "Dream Buff / Damage Amp", holy: "Unstable Dream boosts mana regen & haste BUT increases damage taken! Enjoy extra cast speed while watching allies with Unstable Dream who take bigger hits.", danger: "Emerald Stasis triggers Dreamless Waking (stun + burn phase) — coordinate burst healing around dream transitions.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" },
      { id: "hs_wildking", name: "13. The Wild King", status: "open", tag: "Final Boss · T1 Chest!", holy: "Two-phase finale (Wild Form transformation) WITH Area Fear! Rotate Fear Ward on tanks on CD, pop Flask of Distilled Wisdom / Natural Swiftness, and save cooldowns for Wild Form.", danger: "Drops Corrupted Chestguard of the Sentinel (Priest Tier 1 token!). Manage mana across both phases.", guideUrl: "https://timesaver.gg/guides/wow-forever/hyjal-summit", guideLabel: "Timesaver Logs" }
    ]
  },
  onyxia: {
    name: "Onyxia's Lair",
    subtitle: "40-Player · 1 Boss (3 Phases) · 12-Min Enrage (Hotfixed Dec 10) · Drakefire Amulet Required in Bags",
    desc: "Entrance in Dustwallow Marsh (/way 52.8 76.2). Drakefire Amulet only needs to be in your bags to enter (equip it for +15 FR). Retuned for WoW: Forever — fights run 8 to 10+ minutes, so mana discipline and Fire Resistance matter.",
    wayCmd: "/way Dustwallow Marsh 52.8 76.2 Onyxia's Lair",
    wayLabel: "Copy Onyxia Entrance /way",
    links: [
      { label: "Timesaver Guide", url: "https://timesaver.gg/guides/wow-forever/onyxias-lair" },
      { label: "Timesaver Loot", url: "https://timesaver.gg/tools/wow-forever/bis/raids/onyxias-lair" },
      { label: "YouTube Forever Kills", url: "https://www.youtube.com/results?search_query=wow+forever+onyxia+raid+kill" }
    ],
    bosses: [
      { id: "ony_p1", name: "Phase 1 — Ground (100% → 65%)", status: "open", tag: "Mana Conservation", holy: "Conserve mana aggressively — logged Forever kills run 8:40 to 10:14! Use downranked Greater Heal on the MT, avoid unnecessary overhealing, and pre-pot Greater Fire Protection Potion 1–2 min before pull.", danger: "Stay off Onyxia's head (Flame Breath / Wing Buffet) and tail (Tail Sweep knocks you into whelp eggs!). Never draw aggro on pull.", guideUrl: "https://timesaver.gg/guides/wow-forever/onyxias-lair", guideLabel: "Timesaver Guide" },
      { id: "ony_p2", name: "Phase 2 — Airborne (65% → 40%)", status: "open", tag: "Hardest Healing Phase", holy: "Spread out across the room to minimize splash Fireball damage & threat wipes. Keep off-tanks alive gathering Whelps + elite Onyxian Lair Guards (12-yd Blast Nova), and have Fade + LIP ready if whelps snap onto you.", danger: "Deep Breath (reworked 5s cast): Check Onyxia's facing and move PERPENDICULAR to her flight path — don't blindly run to the closest wall!", guideUrl: "https://timesaver.gg/guides/wow-forever/onyxias-lair", guideLabel: "Timesaver Guide" },
      { id: "ony_p3", name: "Phase 3 — Landing & Execute (40% → 0%)", status: "open", tag: "Fear Ward + Lava!", holy: "Put Fear Ward on your Main Tank on cooldown (every 30s!) for Bellowing Roar. Watch your own feet while casting — Bellowing Roar triggers Lava Eruptions from the floor cracks!", danger: "Give MT 3–5 seconds to establish threat on landing before heavy healing/DPS. Pop second GFPP, Major Mana & Dark Runes to close out the final 40%.", guideUrl: "https://timesaver.gg/guides/wow-forever/onyxias-lair", guideLabel: "Timesaver Guide" }
    ]
  }
};

const DEFAULT_FR_ITEMS = [
  { id: "fr_neck", slot: "Neck", item: "Drakefire Amulet", fr: 15, source: "Onyxia Attunement (mandatory key in bags)", have: false },
  { id: "fr_feet", slot: "Feet", item: "Fire Striders", fr: 13, source: "Stratholme Live — Balnazzar (+43 Heal, +13 FR)", have: false },
  { id: "fr_trink", slot: "Trinket", item: "Flamebreak Talisman / Draconic Emblem", fr: 17, source: "Blackmaw Hold (+17 FR) or UBRS Drakkisath (+15 FR)", have: false },
  { id: "fr_cloak", slot: "Back", item: "Wildfire Cape", fr: 20, source: "UBRS — Pyroguard Emberseer", have: false },
  { id: "fr_enc", slot: "Back Enchant", item: "Enchant Cloak - Greater Fire Resistance", fr: 15, source: "Apply to Wildfire Cape (+35 FR total on cloak)", have: false },
  { id: "fr_oh", slot: "Off-Hand (Opt)", item: "Magmus Stone", fr: 15, source: "BRD — Magmus (+15 FR, +9 Heal)", have: false },
  { id: "fr_ring", slot: "Ring (Opt)", item: "Tidal Loop / BoE FR Ring", fr: 15, source: "Hydraxian Waterlords / AH", have: false }
];

const CONSUME_BUCKETS = [
  { id: "flask", title: "1. Flask (2h · Persists Through Death)", tag: "pick1", tagLabel: "PICK 1 ONLY", desc: "Stacks WITH all Elixirs, Food & Oils.", items: [
    { id: "c_fwis", name: "Flask of Distilled Wisdom", spec: "holy", effect: "+2,000 Max Mana" },
    { id: "c_fnat", name: "Flask of Natural Swiftness", spec: "holy", effect: "Stamina + Haste (Hyjal / Barrow Deeps)" },
    { id: "c_fsup", name: "Flask of Supreme Power", spec: "shadow", effect: "+150 Spell Damage" }
  ]},
  { id: "tput", title: "2. Healing / Spell Power Elixir", tag: "pick1", tagLabel: "PICK 1 PER STAT", desc: "Stacks with Flask & MP5 Elixir. Greater Arcane also stacks with Shadow Power.", items: [
    { id: "c_cleric", name: "Greater Cleric's Elixir", spec: "holy", effect: "+40 Healing Power (Holy BiS)" },
    { id: "c_arcane", name: "Greater Arcane Elixir", spec: "shadow", effect: "+35 Spell Damage" },
    { id: "c_shad", name: "Elixir of Shadow Power", spec: "shadow", effect: "+40 Shadow Dmg (STACKS w/ Arcane!)" }
  ]},
  { id: "mp5", title: "3. MP5 & Optional Crit Elixirs", tag: "pick1", tagLabel: "OVERWRITE WATCH", desc: "Greater Mageblood overwrites Mageblood. Sages/Owl stat is overwritten by DS/AI (only +2% Crit).", items: [
    { id: "c_gmage", name: "Greater Mageblood Elixir", spec: "both", effect: "+20 MP5 (Core Holy)" },
    { id: "c_sages", name: "Elixir of the Sages (Optional)", spec: "holy", effect: "+2% Crit only w/ Divine Spirit" },
    { id: "c_owl", name: "Elixir of the Owl (Optional)", spec: "shadow", effect: "+2% Crit only w/ Arcane Intellect" }
  ]},
  { id: "food", title: "4. Well Fed Food & Weapon Oil", tag: "pick1", tagLabel: "1 FOOD + 1 OIL", desc: "Guild Raid Feasts overwrite personal food (+44 Heal / +23 SP / +10 Sta).", items: [
    { id: "c_sage", name: "Sage's Tea (or Raid Feast)", spec: "holy", effect: "+44 Healing Power" },
    { id: "c_nightfin", name: "Nightfin Soup (or Raid Feast)", spec: "shadow", effect: "+22 Spell Damage" },
    { id: "c_oil", name: "Mana Oil / Wizard Oil", spec: "both", effect: "Stacks with all buffs (skip Brilliant pre-ZG)" }
  ]},
  { id: "pots", title: "5. Combat & Protection Potions", tag: "pick1", tagLabel: "SHARED 2-MIN CD", desc: "Pre-pot Greater Fire Protection BEFORE pull so CD is free for Major Mana!", items: [
    { id: "c_gfpp", name: "Greater Fire Protection Potion", spec: "both", effect: "Absorbs 1,950–3,250 Fire (Onyxia Mandatory)" },
    { id: "c_mmp", name: "Major Mana Potion (x15–20)", spec: "both", effect: "Restores 1,350–2,250 Mana" },
    { id: "c_mend", name: "Major Mender's Potion", spec: "holy", effect: "+88 Healing for 30s (Burst Alt)" },
    { id: "c_lip", name: "Limited Invulnerability Potion", spec: "both", effect: "6s Physical Immunity (whelp aggro)" }
  ]},
  { id: "offcd", title: "6. Off-CD Mana & Class Reagents", tag: "green", tagLabel: "SEPARATE CD", desc: "Dark/Demonic Runes do NOT share cooldown with potions — chain both back-to-back!", items: [
    { id: "c_rune", name: "Dark Rune / Demonic Rune (x10–15)", spec: "both", effect: "Instant Mana (separate CD from pots)" },
    { id: "c_candle", name: "Sacred Candles (x60) & Bandages", spec: "both", effect: "Prayer of Fortitude / Shadow Prot" }
  ]}
];

const DEFAULT_MACROS = [
  { id: "m_fh", title: "Mouseover Flash Heal", spec: "Holy", code: "#showtooltip Flash Heal\n/cast [@mouseover,help,nodead][help,nodead][@player] Flash Heal" },
  { id: "m_gh", title: "Greater Heal (Shift = Rank 1)", spec: "Holy", code: "#showtooltip Greater Heal\n/cast [mod:shift,@mouseover,help,nodead][mod:shift,help,nodead][mod:shift,@player] Greater Heal(Rank 1); [@mouseover,help,nodead][help,nodead][@player] Greater Heal" },
  { id: "m_poh", title: "Inner Focus + Trinket + Prayer of Healing", spec: "Holy", code: "#showtooltip Prayer of Healing\n/use 13\n/use 14\n/cast Inner Focus\n/cast Prayer of Healing" },
  { id: "m_disp", title: "Smart Dispel Magic / Ctrl Abolish Disease", spec: "Shared", code: "#showtooltip\n/cast [mod:ctrl,@mouseover,help,nodead][mod:ctrl,help,nodead][mod:ctrl,@player] Abolish Disease; [mod:shift,@player][@mouseover,exists,nodead][exists,nodead][@player] Dispel Magic" },
  { id: "m_fade", title: "Emergency Stopcast Fade", spec: "Shared", code: "#showtooltip Fade\n/stopcasting\n/cast Fade" },
  { id: "m_fw", title: "Mouseover Fear Ward (Onyxia P3 / Wild King)", spec: "Shared", code: "#showtooltip Fear Ward\n/cast [@mouseover,help,nodead][help,nodead][@player] Fear Ward" },
  { id: "m_mf", title: "No-Clip Mind Flay (Shift = Force Recast)", spec: "Shadow", code: "#showtooltip Mind Flay\n/cast [mod:shift] Mind Flay; [nochanneling:Mind Flay] Mind Flay" },
  { id: "m_swd", title: "Cancel-Cast Shadow Word: Death", spec: "Shadow", code: "#showtooltip Shadow Word: Death\n/stopcasting\n/cast [@mouseover,harm,nodead][harm,nodead] Shadow Word: Death" }
];

const DEFAULT_WAYS = [
  { id: "w_bd", label: "Barrow Deeps (Mount Hyjal Entrance)", cmd: "/way Mount Hyjal 70.0 62.0 Barrow Deeps" },
  { id: "w_hs", label: "Hyjal Summit Entrance (Nordrassil)", cmd: "/way Mount Hyjal 89.0 32.0 Hyjal Summit" },
  { id: "w_ony", label: "Onyxia's Lair (Dustwallow Marsh)", cmd: "/way Dustwallow Marsh 52.8 76.2 Onyxia's Lair" },
  { id: "w_pix", label: "Pix Xizzix (Booty Bay Reals)", cmd: "/way #1434 28.4 75.8 Pix Xizzix" },
  { id: "w_nina", label: "Nina Surefire (Alchemy Favor)", cmd: "/way Redridge Mountains 10.8 72.4 Nina Surefire" },
  { id: "w_dmf_m", label: "Darkmoon Faire (Mulgore)", cmd: "/way Mulgore 37.0 38.0 Darkmoon Faire" },
  { id: "w_dmf_e", label: "Darkmoon Faire (Elwynn Forest)", cmd: "/way Elwynn Forest 42.0 70.0 Darkmoon Faire" }
];

function defaultState() {
  return {
    activeMode: "web",
    activeSiteId: "site_wh",
    activeRaidTab: "barrow",
    lastUrl: "https://www.wowhead.com/forever",
    adblockEnabled: true,
    geminiOpen: false,
    geminiWidth: 440,
    pinnedGeminiUrl: "",
    v12SitesAdded: true,
    wowForeverDir: "",
    pinnedSites: JSON.parse(JSON.stringify(DEFAULT_SITES)),
    character: {
      name: "",
      raceClass: "Alliance Priest (Level 60)",
      profs: "300 Herbalism / 299 Alchemy",
      talents: "Holy Main Spec / Shadow Off-Spec",
      reals: 0,
      gold: 0,
      activeLoadout: "holy",
      lastMsimRaw: "",
      bagItems: [],
      loadouts: { holy: {}, shadow: {}, fr: {} }
    },
    transmutes: {
      greaterReadyAt: 0,
      greaterType: "",
      lesserReadyAt: 0
    },
    weeklyQuests: {
      inDemandRotation: "elven",
      inDemand: false,
      pvp: false
    },
    watchlist: [],
    bossKills: {},
    bossNotes: {},
    frItems: JSON.parse(JSON.stringify(DEFAULT_FR_ITEMS)),
    consumeChecked: {},
    macros: JSON.parse(JSON.stringify(DEFAULT_MACROS)),
    waypoints: JSON.parse(JSON.stringify(DEFAULT_WAYS)),
    scratchpad: ""
  };
}

let state = defaultState();
let currentWebUrl = "https://www.wowhead.com/forever";
let blockedAds = 0;
let editingSlotId = null;
let watchFilter = "open";
let consumeFilter = "all";
let bossFilter = "all";
let selectedReviewPreset = "roadmap";
let saveDebounce = null;
let xmuteAlerted = { greater: false, lesser: false };

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(window._tt);
  window._tt = setTimeout(() => el.classList.remove("show"), 3000);
}

function scheduleSave() {
  clearTimeout(saveDebounce);
  saveDebounce = setTimeout(async () => {
    try {
      const res = await window.wowHub.saveState(state);
      if (res && res.savedAt) {
        document.getElementById("saveIndicator").textContent = `Saved ${res.savedAt}`;
      }
    } catch (_) {}
  }, 150);
}

function refreshWowhead() {
  if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") {
    window.$WowheadPower.refreshLinks();
  }
}

/* ============================================================================
   LAYOUT SYNC & PATCHER
   ============================================================================ */
function pushLayoutBounds() {
  const webEl = document.getElementById("webViewport");
  const gemEl = document.getElementById("geminiViewport");
  const wr = webEl.getBoundingClientRect();
  const gr = gemEl.getBoundingClientRect();
  window.wowHub.syncLayout({
    web: { x: Math.round(wr.left), y: Math.round(wr.top), width: Math.round(wr.width), height: Math.round(wr.height) },
    gemini: { x: Math.round(gr.left), y: Math.round(gr.top), width: Math.round(gr.width), height: Math.round(gr.height) }
  });
}

function setupResizeSync() {
  const ro = new ResizeObserver(() => pushLayoutBounds());
  ro.observe(document.getElementById("webViewport"));
  ro.observe(document.getElementById("geminiViewport"));
  ro.observe(document.body);
  window.addEventListener("resize", pushLayoutBounds);
}

async function triggerApplyPatch() {
  const res = await window.wowHub.applyPatchZip();
  if (!res || res.canceled) return;
  if (!res.ok) {
    showToast(`Patch failed: ${res.error || "Unknown error"}`);
    return;
  }
  document.getElementById("patchFileList").textContent = (res.updatedFiles || []).join("\n");
  openModal("patchModal");
}

/* ============================================================================
   LIVE WOWHEAD FOREVER ITEM & ENCHANT RESOLUTION (dataEnv=16)
   ============================================================================ */
function extractEnchantId(str) {
  if (!str) return "";
  const m = String(str).match(/Enchant\s*#(\d+)|^\s*(\d{2,6})\s*$/i);
  return m ? (m[1] || m[2]) : "";
}

async function resolveAllCharacterItems(silent = false) {
  const entries = [];
  const loadouts = (state.character && state.character.loadouts) || {};
  ["holy", "shadow", "fr"].forEach(lk => {
    const map = loadouts[lk] || {};
    Object.values(map).forEach(item => {
      if (item && item.id) {
        const enchId = item.enchantId || extractEnchantId(item.enchant);
        entries.push({ id: item.id, enchantId: enchId || "" });
      }
    });
  });
  (state.character.bagItems || []).forEach(b => {
    if (b && b.id) entries.push({ id: b.id, enchantId: "" });
  });

  if (!entries.length) {
    if (!silent) showToast("No item IDs to resolve yet — paste /msim first!");
    return;
  }

  const btn = document.getElementById("btnResolveAll");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Resolving..."; }
  if (!silent) showToast(`Fetching live WoW: Forever stats for ${entries.length} items...`);

  try {
    const res = await window.wowHub.resolveItems(entries);
    if (res && res.ok && res.results) {
      let resolvedCount = 0;
      ["holy", "shadow", "fr"].forEach(lk => {
        const map = loadouts[lk] || {};
        Object.keys(map).forEach(slotId => {
          const item = map[slotId];
          if (!item || !item.id) return;
          const enchId = item.enchantId || extractEnchantId(item.enchant);
          const rec = res.results[`${item.id}:${enchId || ""}`] || res.results[String(item.id)];
          if (rec && rec.name) {
            item.name = rec.name;
            item.ilvl = rec.ilvl || item.ilvl || null;
            item.stats = rec.stats || item.stats || [];
            if (enchId) item.enchantId = enchId;
            if (rec.enchantText && (!item.enchant || /^Enchant\s*#\d+$/i.test(item.enchant))) {
              item.enchant = rec.enchantText;
            }
            resolvedCount++;
          }
        });
      });

      (state.character.bagItems || []).forEach(b => {
        if (!b || !b.id) return;
        const rec = res.results[`${b.id}:`] || res.results[String(b.id)];
        if (rec && rec.name) {
          b.name = rec.name;
          b.ilvl = rec.ilvl || null;
          b.stats = rec.stats || [];
        }
      });

      renderCharacter();
      scheduleSave();
      if (!silent) showToast(`✅ Resolved live Forever names & stats for ${resolvedCount} equipped slots!`);
    }
  } catch (err) {
    if (!silent) showToast("Could not reach Wowhead tooltip API — check internet connection.");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "🔄 Resolve Stats"; }
  }
}

/* ============================================================================
   GEMINI CONTEXT BRIDGE + PINNED THREAD + PRESETS
   ============================================================================ */
function updatePinGeminiButton() {
  const btn = document.getElementById("btnPinGemini");
  if (!btn) return;
  const pinned = !!state.pinnedGeminiUrl;
  btn.classList.toggle("pinned", pinned);
  btn.textContent = pinned ? "📌 Pinned" : "📌 Pin";
  btn.title = pinned
    ? `Pinned to: ${state.pinnedGeminiUrl} (click to unpin)`
    : "Pin current Gemini conversation so the drawer always reopens this thread";
}

async function togglePinGeminiThread() {
  if (state.pinnedGeminiUrl) {
    state.pinnedGeminiUrl = "";
    updatePinGeminiButton();
    scheduleSave();
    showToast("Unpinned Gemini thread (will open default home on next launch).");
    return;
  }
  const url = await window.wowHub.getGeminiUrl();
  if (!url || !/^https:\/\/gemini\.google\.com\/app\/.+/i.test(url)) {
    showToast("Open an active Gemini chat thread first, then click 📌 Pin!");
    return;
  }
  state.pinnedGeminiUrl = url;
  updatePinGeminiButton();
  scheduleSave();
  showToast("📌 Pinned this Gemini chat thread! Future reviews stay in this conversation.");
}

async function sendContextToGemini(promptText, label) {
  state.geminiOpen = true;
  const drawer = document.getElementById("geminiDrawer");
  drawer.style.width = `${state.geminiWidth || 440}px`;
  drawer.classList.add("open");
  document.getElementById("btnGemini").classList.add("gemini-active");
  setTimeout(pushLayoutBounds, 20);
  scheduleSave();

  showToast(`Sending ${label} to Gemini...`);
  const res = await window.wowHub.sendPromptToGemini(promptText, state.pinnedGeminiUrl || "");
  setTimeout(pushLayoutBounds, 40);

  if (res && res.injected) {
    showToast(`✨ ${label} loaded in Gemini — press Enter to send!`);
  } else {
    showToast(`📋 ${label} copied to clipboard — press Ctrl+V in Gemini!`);
  }
}

function getDeduplicatedBagItems() {
  const equippedIds = new Set();
  const loadouts = (state.character && state.character.loadouts) || {};
  ["holy", "shadow", "fr"].forEach(lk => {
    Object.values(loadouts[lk] || {}).forEach(it => {
      if (it && it.id) equippedIds.add(Number(it.id));
    });
  });
  return (state.character.bagItems || []).filter(b => b && b.id && !equippedIds.has(Number(b.id)));
}

function formatLoadoutRich(title, map) {
  const lines = [];
  GEAR_SLOTS.forEach(s => {
    const e = map && map[s.id];
    if (e && (e.name || e.id)) {
      const nameStr = e.name || `Item #${e.id}`;
      const ilvlStr = e.ilvl ? ` (ilvl ${e.ilvl})` : "";
      const statStr = e.stats && e.stats.length ? ` — ${e.stats.slice(0, 4).join(", ")}` : "";
      const enchStr = e.enchant
        ? ` [Enchant: ${e.enchant}]`
        : s.enchantable
          ? ` [NO ENCHANT]`
          : "";
      lines.push(`- ${s.label}: ${nameStr}${ilvlStr}${statStr}${enchStr}`);
    } else {
      lines.push(`- ${s.label}: (empty)`);
    }
  });
  return `### ${title}\n` + lines.join("\n");
}

function openGearReviewModal() {
  document.getElementById("reviewCustomQuestion").value = "";
  openModal("gearReviewModal");
}

function selectReviewPreset(preset, btn) {
  selectedReviewPreset = preset;
  document.querySelectorAll("#reviewPresetGrid .preset-btn").forEach(b => b.classList.remove("selected"));
  btn.classList.add("selected");
}

async function submitGearReviewPrompt() {
  closeAllModals();

  // Auto-resolve any unresolved item IDs first so Gemini never sees raw "Item #254137"
  const c = state.character || {};
  const needsResolve = ["holy", "shadow"].some(lk =>
    Object.values((c.loadouts && c.loadouts[lk]) || {}).some(it => it && it.id && (!it.name || /^Item #\d+$/i.test(it.name) || !it.stats || !it.stats.length))
  );
  if (needsResolve) {
    await resolveAllCharacterItems(true);
  }

  const holyMap = (c.loadouts && c.loadouts.holy) || {};
  const shadowMap = (c.loadouts && c.loadouts.shadow) || {};
  const uniqueBags = getDeduplicatedBagItems().map(b => {
    const nm = b.name || `Item #${b.id}`;
    return b.ilvl ? `${nm} (ilvl ${b.ilvl})` : nm;
  });

  const customQ = document.getElementById("reviewCustomQuestion").value.trim();

  const presetInstructions = {
    roadmap: `Give me a prioritized upgrade roadmap: (1) my top 5 highest-impact Holy upgrades right now across dungeons, quests, Pix Xizzix, and Phase 1 raids, (2) what to spend my Undermine Reals on next, and (3) any missing enchants or profession fixes.`,
    reals: `Focus strictly on my Tarnished Undermine Reals (${c.reals || 0} held, 250 cap). Based on my exact current Holy gear, what should I buy from Pix Xizzix next—or should I hold Reals—and why?`,
    enchants: `Audit every slot marked [NO ENCHANT] or weak enchant on my Holy set using ONLY WoW: Forever Phase 1 available enchants (Neck Healing Power, Weapon Insight, Off-Hand Wisdom, Boots Speed, Gloves Minor Haste/Mystic Rugged Kit, Bracer Healing, Chest Greater Stats, Libram of Voracity). Flag any quick profession or raid-prep fixes too.`,
    shadow: `Review my Shadow off-spec loadout specifically: calculate my current Spell Hit Rating toward the 70 Hit Rating (7%) gear cap, highlight the easiest/cheapest Shadow upgrades, and note crossover pieces I can share with Holy.`
  };

  const prompt = [
    buildForeverRulesAnchor(),
    ``,
    `**Character:** ${c.name || "Alliance Priest"} | ${c.raceClass || "Gnome Priest (Level 60)"}`,
    `**Professions:** ${c.profs || "300 Herbalism / 299 Alchemy"}`,
    `**Currencies:** ${c.reals || 0} Tarnished Undermine Reals | ${c.gold || 0}g available`,
    `**Talents / Spec:** ${c.talents || "Holy Main Spec / Shadow Off-Spec"}`,
    ``,
    formatLoadoutRich("Holy (Main Spec)", holyMap),
    (selectedReviewPreset === "shadow" || Object.keys(shadowMap).length > 0) ? `\n${formatLoadoutRich("Shadow (Off-Spec)", shadowMap)}` : "",
    uniqueBags.length ? `\n**Unique Bag Swaps (excluding Shadow set):** ${uniqueBags.join(", ")}` : "",
    ``,
    `**Task:** ${presetInstructions[selectedReviewPreset] || presetInstructions.roadmap}`,
    customQ ? `**Extra Constraint / Question:** ${customQ}` : ""
  ].filter(Boolean).join("\n");

  sendContextToGemini(prompt, "Resolved Gear Review");
}

async function askGeminiAboutCurrentPage() {
  const ctx = await window.wowHub.getPageContext();
  if (!ctx || !ctx.url) {
    showToast("Open a guide or MythicSim page first to ask Gemini about it.");
    return;
  }
  const isSim = /mythicsim\.com/i.test(ctx.url);
  const isWowSite = /wowhead\.com|mythicsim\.com|zockify\.com|timesaver\.gg|method\.gg|mobalytics\.gg|foreverchanges\.pro/i.test(ctx.url);
  const c = state.character || {};
  const isSelection = ctx.mode === "selection";

  // Ensure equipped item names are resolved before injecting ALREADY OWNED into WoW/MythicSim prompts
  if (isWowSite) {
    const needsResolve = ["holy", "shadow", "fr"].some(lk =>
      Object.values((c.loadouts && c.loadouts[lk]) || {}).some(it => it && it.id && (!it.name || /^Item #\d+$/i.test(it.name)))
    );
    if (needsResolve) {
      await resolveAllCharacterItems(true);
    }
  }

  const lead = isSim
    ? `I just ran a MythicSim simulation / Droptimizer for my ${c.raceClass || "Alliance Priest (Level 60)"} (${c.profs || "300 Herbalism / Alchemy"}, ${c.reals || 0} Undermine Reals, ${c.gold || 0}g). Using the ranked upgrades below, group the best realistic upgrades into my fastest dungeon, quest, and Pix Xizzix farming route (flag any items marked Classic data that may not exist in Forever):`
    : isSelection
      ? `Analyze this highlighted excerpt from a WoW: Forever page for my ${c.raceClass || "Alliance Holy Priest"}:`
      : `I'm reading this WoW: Forever page inside my companion app. Summarize the most actionable takeaways for my ${c.raceClass || "Alliance Holy Priest"} (plus any Shadow crossover or gold-saving tips):`;

  const pixNote = isSim
    ? (ctx.pixCount > 0 ? ` · ${ctx.pixCount} Pix Xizzix rows` : ` · 0 Pix Xizzix rows`)
    : "";

  const label = isSelection
    ? "Highlighted Selection"
    : isSim
      ? `MythicSim (${ctx.charCount || 0} chars${pixNote})`
      : `Page Context (${ctx.charCount || 0} chars)`;

  const prompt = [
    isWowSite ? buildForeverRulesAnchor() : "",
    isWowSite ? "" : null,
    lead,
    ``,
    `**Page Title:** ${ctx.title}`,
    `**URL:** ${ctx.url}`,
    ctx.snippet ? `\n**${isSelection ? "Selected Text" : isSim ? "Extracted Sim Results" : "Visible Page Content"}:**\n${ctx.snippet}` : ""
  ].filter(x => x !== null && x !== "").join("\n");

  sendContextToGemini(prompt, label);
}

function askGeminiForBoss(raidName, bossName, notes) {
  const noteLine = notes ? `\nMy guild/personal notes: ${notes}` : "";
  const prompt = [
    `Search the latest WoW: Forever (December 2026) raid logs, hotfixes, and boss guides for **${bossName}** in **${raidName}**.`,
    `Give me a concise **Alliance Holy Priest** cheat sheet covering:`,
    `1. Hardest-hitting mechanics & when to burst/AoE heal`,
    `2. Dispels (Magic/Disease), Fear Ward timings, and positioning traps`,
    `3. Mana pacing & cooldown timing + any newly discovered tech or hotfixes.${noteLine}`
  ].join("\n");
  sendContextToGemini(prompt, `${bossName} Tech`);
}

function askGeminiRaidAudit() {
  const ownedFr = (state.frItems || []).filter(r => r.have);
  const unbuffed = ownedFr.reduce((s, r) => s + (Number(r.fr) || 0), 0);
  const buffed = unbuffed + 60;
  const stockedNames = [];
  CONSUME_BUCKETS.forEach(b => b.items.forEach(it => { if (state.consumeChecked[it.id]) stockedNames.push(it.name); }));

  const prompt = [
    buildForeverRulesAnchor(),
    ``,
    `Audit my WoW: Forever Phase 1 Raid Prep for Alliance Holy Priest:`,
    `- **Onyxia FR:** ${unbuffed} Unbuffed / ${buffed} Buffed (+60 Paladin Aura)`,
    `- **FR Pieces Ready:** ${ownedFr.length ? ownedFr.map(r => `${r.item} (+${r.fr})`).join(", ") : "None checked yet"}`,
    `- **Consumables Stocked:** ${stockedNames.length ? stockedNames.join(", ") : "None checked yet"}`,
    `Am I missing anything critical or wasting gold on overlapping consumables?`
  ].join("\n");
  sendContextToGemini(prompt, "Raid Prep Audit");
}

function launchMythicSimWithCopy() {
  if (state.character.lastMsimRaw) {
    window.wowHub.copyText(state.character.lastMsimRaw);
    openSite("https://mythicsim.com/wow-forever/sim", "site_ms");
    showToast("📋 /msim copied! Paste (Ctrl+V) into MythicSim → run Best Gear or Droptimizer!");
  } else {
    openSite("https://mythicsim.com/wow-forever/sim", "site_ms");
    showToast("Opened MythicSim! Paste your /msim into My Character first for 1-click auto-copy.");
  }
}

/* ============================================================================
   TRANSMUTE COOLDOWN TRACKER
   ============================================================================ */
const WOW_UINT32_MS = 4294967296; // 2^32 ms (~49d 17h 2m 47s) WoW GetTime() wraparound

function sanitizeReadyAtMs(readyAtMs, maxHours) {
  let ts = Number(readyAtMs) || 0;
  if (!ts) return 0;
  const now = Date.now();
  const maxMs = maxHours * 3600000;
  // Auto-unwrap any 32-bit GetSpellCooldown wraparound (fixes 50-day bug immediately!)
  if (ts - now > maxMs && ts - now > (WOW_UINT32_MS - 72 * 3600000)) {
    ts -= WOW_UINT32_MS;
  }
  if (ts <= now || ts - now > maxMs) return 0;
  return ts;
}

function startGreaterXmute(label, hours) {
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  state.transmutes.greaterReadyAt = Date.now() + hours * 3600000;
  state.transmutes.greaterType = label;
  xmuteAlerted.greater = false;
  updateTransmuteUI();
  scheduleSave();
  showToast(`⚗️ Started ${hours}h cooldown for ${label}!`);
}

function startLesserXmute() {
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  state.transmutes.lesserReadyAt = Date.now() + 3600000;
  xmuteAlerted.lesser = false;
  updateTransmuteUI();
  scheduleSave();
  showToast("⚗️ Started 1h Lesser Transmute cooldown!");
}

function openCustomXmuteModal() {
  const xm = state.transmutes || {};
  const remMs = Math.max(0, (xm.greaterReadyAt || 0) - Date.now());
  const h = remMs > 0 ? Math.floor(remMs / 3600000) : 24;
  const m = remMs > 0 ? Math.floor((remMs % 3600000) / 60000) : 0;
  document.getElementById("xmuteHoursInput").value = h;
  document.getElementById("xmuteMinsInput").value = m;
  if (xm.greaterType) {
    const sel = document.getElementById("xmuteTypeSelect");
    for (const opt of sel.options) {
      if (opt.value === xm.greaterType) sel.value = opt.value;
    }
  }
  openModal("xmuteModal");
}

function saveCustomXmute(e) {
  e.preventDefault();
  const type = document.getElementById("xmuteTypeSelect").value;
  const hrs = Math.max(0, parseInt(document.getElementById("xmuteHoursInput").value, 10) || 0);
  const mins = Math.max(0, Math.min(59, parseInt(document.getElementById("xmuteMinsInput").value, 10) || 0));
  const totalMs = (hrs * 3600 + mins * 60) * 1000;
  if (totalMs <= 0) {
    showToast("Enter at least 1 minute remaining (or click Reset for Ready).");
    return;
  }
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  if (type === "Lesser Transmute") {
    state.transmutes.lesserReadyAt = Date.now() + totalMs;
    xmuteAlerted.lesser = false;
  } else {
    state.transmutes.greaterReadyAt = Date.now() + totalMs;
    state.transmutes.greaterType = type;
    xmuteAlerted.greater = false;
  }
  closeAllModals();
  updateTransmuteUI();
  scheduleSave();
  showToast(`⏱ Set ${type} cooldown to ${hrs}h ${mins}m remaining!`);
}

function applyWowHubSyncPayload(data, isAuto = false) {
  if (!data || typeof data !== "object") return false;
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };

  if (data.charName && !state.character.name) state.character.name = data.charName;
  if (typeof data.gold === "number" && data.gold >= 0) {
    // Only overwrite non-zero gold with 0 if the addon explicitly verified it during live gameplay (not session teardown)
    if (data.gold > 0 || data.goldVerified === true || !state.character.gold) {
      state.character.gold = data.gold;
    }
  }
  if (typeof data.reals === "number" && data.reals >= 0) {
    if (data.reals > 0 || data.realsVerified === true || !state.character.reals) {
      state.character.reals = Math.min(250, data.reals);
    }
  }

  const gReadyMs = sanitizeReadyAtMs(data.greaterReadyAt ? Number(data.greaterReadyAt) * 1000 : 0, 50);
  const lReadyMs = sanitizeReadyAtMs(data.lesserReadyAt ? Number(data.lesserReadyAt) * 1000 : 0, 3);

  state.transmutes.greaterReadyAt = gReadyMs > Date.now() ? gReadyMs : 0;
  state.transmutes.greaterType = gReadyMs > Date.now() ? (data.greaterType || "Greater Transmute") : "";
  state.transmutes.lesserReadyAt = lReadyMs > Date.now() ? lReadyMs : 0;
  xmuteAlerted.greater = false;
  xmuteAlerted.lesser = false;

  renderCharacter();
  updateTransmuteUI();
  updateWowSyncBanner(data.timestamp);
  scheduleSave();
  showToast(isAuto ? "🔄 Auto-synced live Transmute CDs, Gold & Reals from WoW!" : "✅ Synced live Transmute CDs, Gold & Reals from WoW!");
  return true;
}

function updateWowSyncBanner(lastTsSec) {
  const el = document.getElementById("wowSyncStatusText");
  if (!el) return;
  const dir = state.wowForeverDir;
  const when = lastTsSec ? ` · Last WoW sync: ${new Date(lastTsSec * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "";
  if (dir) {
    el.innerHTML = `<strong style="color:var(--green);">Auto-Sync Linked:</strong> <code>${esc(dir)}</code>${when} — updates automatically whenever you <code>/reload</code> or log out (or paste <code>/hub</code> anytime).`;
  } else {
    el.innerHTML = `<strong>Auto-Sync from WoW:</strong> Click <strong>Set WoW Folder</strong> → <strong>Install Sync Addon</strong> to auto-pull live Legionite/Arcanite CDs, Gold &amp; Reals on <code>/reload</code> (or type <code>/hub</code> in-game and paste into <strong>📥 Paste /msim or /hub</strong>).`;
  }
}

async function pickWowFolderUI() {
  const res = await window.wowHub.pickWowFolder();
  if (!res || res.canceled) return;
  if (res.ok && res.wowDir) {
    state.wowForeverDir = res.wowDir;
    updateWowSyncBanner();
    scheduleSave();
    showToast(`Linked WoW folder: ${res.wowDir}`);
  }
}

async function installWowSyncAddonUI() {
  let dir = state.wowForeverDir;
  if (!dir) {
    const picked = await window.wowHub.pickWowFolder();
    if (!picked || picked.canceled || !picked.wowDir) return;
    dir = picked.wowDir;
    state.wowForeverDir = dir;
    scheduleSave();
  }
  const res = await window.wowHub.installSyncAddon(dir);
  if (res && res.ok) {
    state.wowForeverDir = res.wowDir;
    updateWowSyncBanner();
    scheduleSave();
    showToast("✅ Installed WoWForeverHubSync addon! Restart WoW once, open Alchemy, then /reload or /hub.");
  } else {
    showToast(`Install failed: ${(res && res.error) || "Unknown error"}`);
  }
}

async function syncFromWowNowUI() {
  const res = await window.wowHub.syncFromWow(state.wowForeverDir || "");
  if (res && res.ok && res.data) {
    if (res.wowDir && !state.wowForeverDir) state.wowForeverDir = res.wowDir;
    applyWowHubSyncPayload(res.data, false);
  } else {
    showToast((res && res.error) || "Could not read WoW SavedVariables.");
  }
}

function clearXmute(which) {
  if (!state.transmutes) state.transmutes = { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  if (which === "greater") { state.transmutes.greaterReadyAt = 0; state.transmutes.greaterType = ""; }
  else state.transmutes.lesserReadyAt = 0;
  updateTransmuteUI();
  scheduleSave();
  showToast("Transmute timer reset to Ready.");
}

function jumpToTransmutes() {
  switchMode("character");
  setTimeout(() => {
    const el = document.getElementById("transmuteCard");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 60);
}

function updateTransmuteUI() {
  const xm = state.transmutes || { greaterReadyAt: 0, greaterType: "", lesserReadyAt: 0 };
  const now = Date.now();

  // Greater
  const gDiff = (xm.greaterReadyAt || 0) - now;
  const gBox = document.getElementById("greaterXmuteBox");
  const gTimer = document.getElementById("greaterXmuteTimer");
  const gSub = document.getElementById("greaterXmuteSub");
  const chipBtn = document.getElementById("xmuteChipBtn");
  const chipTxt = document.getElementById("xmuteChipText");

  if (gDiff <= 0) {
    if (xm.greaterReadyAt > 0 && !xmuteAlerted.greater) {
      xmuteAlerted.greater = true;
      showToast("⚗️ Your Greater Alchemy Transmute is READY!");
    }
    if (gBox) gBox.classList.add("ready");
    if (gTimer) gTimer.textContent = "READY NOW";
    if (gSub) gSub.textContent = "Legionite (47h), Arcanite (47h) & Undeath→Water (23h) share this cooldown in WoW: Forever.";
    if (chipBtn) { chipBtn.classList.add("live"); chipBtn.classList.remove("gold"); }
    if (chipTxt) chipTxt.textContent = "Ready";
  } else {
    const readyStr = new Date(xm.greaterReadyAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
    if (gBox) gBox.classList.remove("ready");
    if (gTimer) gTimer.textContent = formatDiff(gDiff);
    if (gSub) gSub.textContent = `${xm.greaterType || "Greater"} on CD — ready ${readyStr}`;
    if (chipBtn) { chipBtn.classList.remove("live"); chipBtn.classList.add("gold"); }
    if (chipTxt) chipTxt.textContent = formatDiff(gDiff);
  }

  // Lesser
  const lDiff = (xm.lesserReadyAt || 0) - now;
  const lBox = document.getElementById("lesserXmuteBox");
  const lTimer = document.getElementById("lesserXmuteTimer");
  const lSub = document.getElementById("lesserXmuteSub");
  if (lDiff <= 0) {
    if (lBox) lBox.classList.add("ready");
    if (lTimer) lTimer.textContent = "READY NOW";
    if (lSub) lSub.textContent = "Separate 1-hour timer (does NOT lock Arcanite / Undeath→Water).";
  } else {
    if (lBox) lBox.classList.remove("ready");
    if (lTimer) lTimer.textContent = formatDiff(lDiff);
    if (lSub) lSub.textContent = `Ready at ${new Date(xm.lesserReadyAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }
}

/* ============================================================================
   RESET TIMERS, WEEKLY QUESTS & DARKMOON FAIRE SCHEDULE
   ============================================================================ */
function formatDiff(ms) {
  if (ms < 0) ms = 0;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
}

// Compute WoW: Forever Darkmoon Faire window for a given (year, monthIndex 0..11) in PST (UTC-8)
function computeDmfMonth(year, monthIndex) {
  const firstDayUtc = Date.UTC(year, monthIndex, 1, 8, 0, 0); // 1st of month 00:00 PST
  const firstDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); // 0=Sun..5=Fri
  const daysToFri = (5 - firstDow + 7) % 7;
  const setupMs = firstDayUtc + daysToFri * 86400000;
  const openMs = setupMs + 3 * 86400000;                  // Monday 00:00 PST
  const lastSunMs = setupMs + 9 * 86400000;               // Sunday
  const closeMs = setupMs + 10 * 86400000 + 4 * 3600000;  // Following Monday 04:00 AM PST
  const location = ((year * 12 + monthIndex) % 2 === 1) ? "Mulgore" : "Elwynn Forest";
  return { year, monthIndex, location, setupMs, openMs, lastSunMs, closeMs };
}

function getDmfStatus(nowMs) {
  const d = new Date(nowMs);
  const baseY = d.getUTCFullYear();
  const baseM = d.getUTCMonth();
  const windows = [];
  for (let offset = -1; offset <= 5; offset++) {
    const dt = new Date(Date.UTC(baseY, baseM + offset, 1));
    windows.push(computeDmfMonth(dt.getUTCFullYear(), dt.getUTCMonth()));
  }

  for (const w of windows) {
    if (nowMs >= w.openMs && nowMs < w.closeMs) {
      return { phase: "open", current: w, remainingMs: w.closeMs - nowMs, upcoming: windows.filter(x => x.closeMs > nowMs).slice(0, 5) };
    }
    if (nowMs >= w.setupMs && nowMs < w.openMs) {
      return { phase: "setup", current: w, remainingMs: w.openMs - nowMs, upcoming: windows.filter(x => x.closeMs > nowMs).slice(0, 5) };
    }
  }
  const next = windows.find(w => w.openMs > nowMs) || windows[1];
  return { phase: "away", current: next, remainingMs: next.openMs - nowMs, upcoming: windows.filter(x => x.closeMs > nowMs).slice(0, 5) };
}

function fmtPstDate(ms) {
  return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" });
}
function fmtPstMonth(ms) {
  return new Date(ms).toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "long", year: "numeric" });
}

function updateResetTimers() {
  const now = new Date();
  const nowMs = now.getTime();

  const nextDaily = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 15, 0, 0));
  if (nextDaily <= now) nextDaily.setUTCDate(nextDaily.getUTCDate() + 1);

  const nextWeekly = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 15, 0, 0));
  const daysToTue = (2 - now.getUTCDay() + 7) % 7;
  nextWeekly.setUTCDate(nextWeekly.getUTCDate() + daysToTue);
  if (nextWeekly <= now) nextWeekly.setUTCDate(nextWeekly.getUTCDate() + 7);

  document.getElementById("dailyResetTimer").textContent = formatDiff(nextDaily - now);
  document.getElementById("weeklyResetTimer").textContent = formatDiff(nextWeekly - now);

  // Weekly In Demand hint on bar
  const wq = state.weeklyQuests || { inDemandRotation: "elven", inDemand: false };
  const rot = IN_DEMAND_ROTATIONS[wq.inDemandRotation] || IN_DEMAND_ROTATIONS.elven;
  document.getElementById("weeklyQuestHint").textContent = wq.inDemand ? "· ✓" : `· ${rot.short}`;

  // DMF Chip
  const dmf = getDmfStatus(nowMs);
  const dmfBtn = document.getElementById("dmfChipBtn");
  const dmfTxt = document.getElementById("dmfChipText");
  if (dmf.phase === "open") {
    dmfBtn.classList.add("live");
    dmfBtn.classList.remove("gold");
    dmfTxt.textContent = `${dmf.current.location} (${formatDiff(dmf.remainingMs)} left)`;
  } else if (dmf.phase === "setup") {
    dmfBtn.classList.remove("live");
    dmfBtn.classList.add("gold");
    dmfTxt.textContent = `Setup ${dmf.current.location} (${formatDiff(dmf.remainingMs)})`;
  } else {
    dmfBtn.classList.remove("live", "gold");
    dmfTxt.textContent = `${dmf.current.location} in ${formatDiff(dmf.remainingMs)}`;
  }

  updateTransmuteUI();
}

function openResetModal(tab) {
  renderResetModalContent();
  switchResetModalTab(tab || "weekly");
  openModal("resetModal");
}

function switchResetModalTab(tab) {
  ["weekly", "daily", "dmf"].forEach(k => {
    document.getElementById(`rmTab-${k}`).classList.toggle("active", k === tab);
    document.getElementById(`rmPanel-${k}`).style.display = k === tab ? "block" : "none";
  });
}

function renderResetModalContent() {
  const wq = state.weeklyQuests || { inDemandRotation: "elven", inDemand: false, pvp: false };
  document.getElementById("activeInDemandSelect").value = wq.inDemandRotation || "elven";
  document.getElementById("weeklyInDemandDone").checked = !!wq.inDemand;
  document.getElementById("weeklyPvpDone").checked = !!wq.pvp;

  const rot = IN_DEMAND_ROTATIONS[wq.inDemandRotation] || IN_DEMAND_ROTATIONS.elven;
  document.getElementById("inDemandDetailsBox").innerHTML = `
    <div style="font-weight:700;color:var(--gold);margin-bottom:5px;">${esc(rot.title)}</div>
    <ul style="margin:0;padding-left:18px;color:#cbd5e1;line-height:1.6;">
      ${rot.items.map(x => `<li>${esc(x)}</li>`).join("")}
    </ul>
  `;

  // Weekly raid summary from live bossKills
  const kills = state.bossKills || {};
  const bdKilled = RAIDS.barrow.bosses.filter(b => kills[b.id]).length;
  const hsKilled = RAIDS.hyjal.bosses.filter(b => kills[b.id]).length;
  const onyKilled = kills.ony_p3 ? 1 : 0;
  document.getElementById("weeklyRaidSummary").innerHTML = `
    <div style="padding:8px 10px;border-radius:7px;background:#0b0e16;border:1px solid var(--border);">
      <div style="font-size:11px;color:var(--muted);">Barrow Deeps (10p)</div>
      <strong style="color:${bdKilled >= 5 ? "var(--green)" : "#fff"};">${bdKilled} / 8 Bosses</strong>
    </div>
    <div style="padding:8px 10px;border-radius:7px;background:#0b0e16;border:1px solid var(--border);">
      <div style="font-size:11px;color:var(--muted);">Hyjal Summit (20p)</div>
      <strong style="color:${hsKilled >= 13 ? "var(--green)" : "#fff"};">${hsKilled} / 13 Bosses</strong>
    </div>
    <div style="padding:8px 10px;border-radius:7px;background:#0b0e16;border:1px solid var(--border);">
      <div style="font-size:11px;color:var(--muted);">Onyxia's Lair (40p)</div>
      <strong style="color:${onyKilled ? "var(--green)" : "#fff"};">${onyKilled} / 1 Cleared</strong>
    </div>
  `;

  // Darkmoon Faire Banner & 5-Month Table
  const dmf = getDmfStatus(Date.now());
  const banner = document.getElementById("dmfStatusBanner");
  banner.classList.toggle("live", dmf.phase === "open");
  if (dmf.phase === "open") {
    banner.innerHTML = `
      <div>
        <strong style="color:var(--green);font-size:14px;">🎪 LIVE RIGHT NOW in ${esc(dmf.current.location)}!</strong>
        <div style="font-size:12px;color:var(--muted);">Closes Monday ${fmtPstDate(dmf.current.closeMs)} at 4:00 AM PST</div>
      </div>
      <span class="tag green" style="font-size:12px;padding:4px 10px;">${formatDiff(dmf.remainingMs)} remaining</span>
    `;
  } else if (dmf.phase === "setup") {
    banner.innerHTML = `
      <div>
        <strong style="color:var(--gold);font-size:14px;">🎪 Setting Up in ${esc(dmf.current.location)}</strong>
        <div style="font-size:12px;color:var(--muted);">Vendors &amp; buffs open Monday ${fmtPstDate(dmf.current.openMs)}</div>
      </div>
      <span class="tag holy" style="font-size:12px;padding:4px 10px;">Opens in ${formatDiff(dmf.remainingMs)}</span>
    `;
  } else {
    banner.innerHTML = `
      <div>
        <strong style="color:#fff;font-size:14px;">🎪 Next Faire: ${esc(dmf.current.location)}</strong>
        <div style="font-size:12px;color:var(--muted);">Setup starts ${fmtPstDate(dmf.current.setupMs)} · Opens Monday ${fmtPstDate(dmf.current.openMs)}</div>
      </div>
      <span class="tag accent" style="font-size:12px;padding:4px 10px;">Opens in ${formatDiff(dmf.remainingMs)}</span>
    `;
  }

  document.getElementById("dmfScheduleBody").innerHTML = dmf.upcoming.map(w => `
    <tr>
      <td style="font-weight:700;color:#fff;">${fmtPstMonth(w.openMs)}</td>
      <td><span class="tag ${w.location === "Elwynn Forest" ? "accent" : "fire"}">${w.location}</span></td>
      <td style="color:var(--muted);">Fri ${fmtPstDate(w.setupMs)}</td>
      <td style="font-weight:600;">Mon ${fmtPstDate(w.openMs)} – Sun ${fmtPstDate(w.lastSunMs)}</td>
      <td style="color:var(--muted);">Mon ${fmtPstDate(w.closeMs)} 4:00 AM</td>
    </tr>
  `).join("");
}

function setInDemandRotation(val) {
  if (!state.weeklyQuests) state.weeklyQuests = { inDemandRotation: "elven", inDemand: false, pvp: false };
  state.weeklyQuests.inDemandRotation = val;
  renderResetModalContent();
  updateResetTimers();
  scheduleSave();
}

function toggleWeeklyCheck(key, val) {
  if (!state.weeklyQuests) state.weeklyQuests = { inDemandRotation: "elven", inDemand: false, pvp: false };
  state.weeklyQuests[key] = val;
  updateResetTimers();
  scheduleSave();
}

/* ============================================================================
   MODE SWITCHING, SITES & OMNIBAR
   ============================================================================ */
function switchMode(mode) {
  state.activeMode = mode;
  const isWeb = mode === "web";

  document.getElementById("webViewport").style.display = isWeb ? "flex" : "none";
  ["character", "raid", "watchlist", "macros"].forEach(id => {
    document.getElementById(`panel-${id}`).classList.toggle("active", mode === id);
    document.getElementById(`nav-${id}`).classList.toggle("active", mode === id);
  });

  renderPinnedSites();
  window.wowHub.setWebVisible(isWeb);
  setTimeout(pushLayoutBounds, 20);
  if (mode === "character") setTimeout(refreshWowhead, 60);
  scheduleSave();
}

function openSite(url, siteId = null) {
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  state.activeSiteId = siteId;
  state.lastUrl = url;
  currentWebUrl = url;
  document.getElementById("omniInput").value = url;
  switchMode("web");
  window.wowHub.navigate(url);
}

function handleOmnibarSubmit(e) {
  e.preventDefault();
  const raw = document.getElementById("omniInput").value.trim();
  if (!raw) return;

  if (/^https?:\/\//i.test(raw) || (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw) && !raw.includes(" "))) {
    openSite(raw, null);
    return;
  }

  const engine = document.getElementById("searchEngine").value;
  const q = encodeURIComponent(raw);
  let target = `https://www.wowhead.com/forever/search?q=${q}`;
  if (engine === "youtube") target = `https://www.youtube.com/results?search_query=${encodeURIComponent("wow forever " + raw)}`;
  else if (engine === "google") target = `https://www.google.com/search?q=${encodeURIComponent("wow forever " + raw)}`;
  else if (engine === "armory") {
    const slug = raw.toLowerCase().trim().replace(/\s+/g, "-");
    target = slug.includes("-")
      ? `https://worldofwarcraft.blizzard.com/en-us/forever/us/armory/character/${encodeURIComponent(slug)}`
      : `https://foreverarmoury.com/search?q=${q}`;
  }
  openSite(target, null);
}

function renderPinnedSites() {
  const list = document.getElementById("pinnedSitesList");
  list.innerHTML = (state.pinnedSites || []).map(s => {
    const active = state.activeMode === "web" && state.activeSiteId === s.id;
    return `
      <button class="side-item ${active ? "active" : ""}" onclick="openSite('${esc(s.url)}', '${s.id}')" title="${esc(s.url)}">
        <span class="side-item-left">
          <span>${esc(s.icon || "🌐")}</span>
          <span class="side-item-label">${esc(s.label)}</span>
        </span>
        <span class="side-del" title="Remove pin" onclick="event.stopPropagation(); removePinnedSite('${s.id}')">×</span>
      </button>
    `;
  }).join("");
}

function removePinnedSite(id) {
  state.pinnedSites = state.pinnedSites.filter(s => s.id !== id);
  renderPinnedSites();
  scheduleSave();
  showToast("Removed pinned site.");
}

async function pinCurrentPage() {
  const info = await window.wowHub.clipCurrentPage();
  const url = (info && info.url) || currentWebUrl;
  const title = ((info && info.title) || url).replace(/\s*[-|–]\s*(Wowhead|YouTube|Zockify|Method).*$/i, "").slice(0, 26);
  document.getElementById("siteLabel").value = title || "New Site";
  document.getElementById("siteIcon").value = /youtube/i.test(url) ? "▶️" : /wowhead/i.test(url) ? "📘" : "⭐";
  document.getElementById("siteUrl").value = url;
  openModal("siteModal");
}

function openAddSiteModal() {
  document.getElementById("siteLabel").value = "";
  document.getElementById("siteIcon").value = "🌐";
  document.getElementById("siteUrl").value = "";
  openModal("siteModal");
}

function saveNewSite(e) {
  e.preventDefault();
  const label = document.getElementById("siteLabel").value.trim();
  const icon = document.getElementById("siteIcon").value.trim() || "🌐";
  const url = document.getElementById("siteUrl").value.trim();
  if (!label || !url) return;
  state.pinnedSites.push({ id: "site_" + Date.now(), icon, label, url });
  closeAllModals();
  renderPinnedSites();
  scheduleSave();
  showToast(`Pinned "${label}"!`);
}

/* ============================================================================
   GEMINI DRAWER & ADBLOCK
   ============================================================================ */
function toggleGemini(forceState) {
  state.geminiOpen = typeof forceState === "boolean" ? forceState : !state.geminiOpen;
  const drawer = document.getElementById("geminiDrawer");
  drawer.style.width = `${state.geminiWidth || 440}px`;
  drawer.classList.toggle("open", state.geminiOpen);
  document.getElementById("btnGemini").classList.toggle("gemini-active", state.geminiOpen);
  window.wowHub.setGeminiOpen(state.geminiOpen, state.pinnedGeminiUrl || "");
  setTimeout(pushLayoutBounds, 25);
  scheduleSave();
}

function setGeminiWidth(px) {
  state.geminiWidth = px;
  document.getElementById("geminiDrawer").style.width = `${px}px`;
  setTimeout(pushLayoutBounds, 25);
  scheduleSave();
}

async function toggleAdblock() {
  state.adblockEnabled = !state.adblockEnabled;
  await window.wowHub.setAdblockEnabled(state.adblockEnabled);
  updateAdblockBtn();
  scheduleSave();
  showToast(state.adblockEnabled ? "Ad & Video Blocker ON" : "Ad Blocker paused");
}

function updateAdblockBtn() {
  const btn = document.getElementById("btnAdblock");
  btn.classList.toggle("green", state.adblockEnabled);
  btn.textContent = state.adblockEnabled ? `🛡️ ${blockedAds}` : "🛡️ Off";
}

/* ============================================================================
   MODALS
   ============================================================================ */
function openModal(id) {
  window.wowHub.setViewsSuspended(true);
  document.getElementById(id).classList.add("open");
}

function closeAllModals() {
  document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.remove("open"));
  window.wowHub.setViewsSuspended(false);
  setTimeout(pushLayoutBounds, 20);
}

/* ============================================================================
   CLIP CURRENT PAGE TO WATCHLIST
   ============================================================================ */
async function triggerClipCurrentPage() {
  const info = await window.wowHub.clipCurrentPage();
  const url = (info && info.url) || currentWebUrl || "";
  const title = (info && info.title) || "Saved WoW Page";
  document.getElementById("clipTitle").value = title;
  document.getElementById("clipUrl").value = url;
  document.getElementById("clipNotes").value = (info && info.note) || "";
  const cat = document.getElementById("clipCategory");
  if (/youtube\.com|youtu\.be/i.test(url)) cat.value = "Video / Guide";
  else if (/quest=/i.test(url)) cat.value = "Quest / Attunement";
  else if (/item=/i.test(url)) cat.value = "Gear / Drop";
  else cat.value = "General";
  openModal("clipModal");
}

function saveClippedItem(e) {
  e.preventDefault();
  state.watchlist.unshift({
    id: "wl_" + Date.now(),
    title: document.getElementById("clipTitle").value.trim(),
    url: document.getElementById("clipUrl").value.trim(),
    category: document.getElementById("clipCategory").value,
    priority: document.getElementById("clipPriority").value,
    way: "",
    notes: document.getElementById("clipNotes").value.trim(),
    done: false
  });
  closeAllModals();
  renderWatchlist();
  scheduleSave();
  showToast("Clipped straight to your Watchlist!");
}

/* ============================================================================
   MY CHARACTER TAB (Paperdoll + Live Resolved Stats + /msim Import)
   ============================================================================ */
function updateCharMeta() {
  state.character.name = document.getElementById("charName").value;
  state.character.raceClass = document.getElementById("charRaceClass").value;
  state.character.profs = document.getElementById("charProfs").value;
  state.character.talents = document.getElementById("charTalents").value;
  state.character.reals = Math.max(0, Math.min(250, parseInt(document.getElementById("charReals").value, 10) || 0));
  state.character.gold = Math.max(0, parseInt(document.getElementById("charGold").value, 10) || 0);
  scheduleSave();
}

function switchLoadout(key) {
  state.character.activeLoadout = key;
  ["holy", "shadow", "fr"].forEach(k => {
    document.getElementById(`loadout-${k}`).classList.toggle("active", k === key);
  });
  renderCharacter();
  scheduleSave();
}

function getActiveLoadoutMap() {
  const k = state.character.activeLoadout || "holy";
  if (!state.character.loadouts[k]) state.character.loadouts[k] = {};
  return state.character.loadouts[k];
}

function renderCharacter() {
  const c = state.character;
  document.getElementById("charName").value = c.name || "";
  document.getElementById("charRaceClass").value = c.raceClass || "";
  document.getElementById("charProfs").value = c.profs || "";
  document.getElementById("charTalents").value = c.talents || "";
  document.getElementById("charReals").value = c.reals || 0;
  document.getElementById("charGold").value = c.gold || 0;

  ["holy", "shadow", "fr"].forEach(k => {
    document.getElementById(`loadout-${k}`).classList.toggle("active", k === (c.activeLoadout || "holy"));
  });

  const gear = getActiveLoadoutMap();
  let filledCount = 0;

  function slotCardHtml(slotDef) {
    const entry = gear[slotDef.id];
    const hasItem = entry && (entry.id || entry.name);
    if (hasItem) filledCount++;

    let itemHtml = `<span class="pd-empty">Empty — click to set</span>`;
    if (hasItem) {
      const ilvlBadge = entry.ilvl ? `<span class="pd-ilvl">${entry.ilvl}</span>` : "";
      if (entry.id) {
        const label = esc(entry.name || `Item #${entry.id}`);
        itemHtml = `<a class="wow-link" href="https://www.wowhead.com/forever/item=${entry.id}" data-wowhead="item=${entry.id}&domain=forever" onclick="event.preventDefault(); event.stopPropagation(); openSite('https://www.wowhead.com/forever/item=${entry.id}')">${label}</a>${ilvlBadge}`;
      } else {
        itemHtml = `<strong style="color:#fff;">${esc(entry.name)}</strong>${ilvlBadge}`;
      }
    }

    const statsLine = entry && entry.stats && entry.stats.length
      ? `<span class="pd-stats" title="${esc(entry.stats.join(" | "))}">${esc(entry.stats.slice(0, 3).join(" · "))}</span>`
      : "";
    const enchHtml = entry && entry.enchant
      ? `<span class="pd-enchant">✦ ${esc(entry.enchant)}</span>`
      : (hasItem && slotDef.enchantable ? `<span class="pd-missing-ench">⚠ Missing enchant</span>` : "");

    return `
      <div class="pd-slot ${hasItem ? "filled" : ""}" onclick="openSlotModal('${slotDef.id}')">
        <span class="pd-slot-name">${slotDef.label}</span>
        <div class="pd-slot-main">${itemHtml}${statsLine}${enchHtml}</div>
        <span style="font-size:11px;color:var(--muted);">✎</span>
      </div>
    `;
  }

  document.getElementById("charPaperdoll").innerHTML = `
    <div class="pd-col">${GEAR_SLOTS.filter(s => s.col === "left").map(slotCardHtml).join("")}</div>
    <div class="pd-col">${GEAR_SLOTS.filter(s => s.col === "right").map(slotCardHtml).join("")}</div>
  `;
  document.getElementById("charPaperdollWeapons").innerHTML = GEAR_SLOTS.filter(s => s.col === "weapon").map(slotCardHtml).join("");
  document.getElementById("badge-char").textContent = `${filledCount}/${GEAR_SLOTS.length}`;

  // Deduplicated Bag Items View
  const bags = getDeduplicatedBagItems();
  const bagCard = document.getElementById("bagItemsCard");
  if (bags.length) {
    bagCard.style.display = "block";
    document.getElementById("bagCountTag").textContent = `${bags.length} unique swap items`;
    document.getElementById("bagItemsList").innerHTML = bags.map(b => {
      const id = b.id || b;
      const lbl = esc(b.name || `Item #${id}`);
      return `<span class="tag muted" style="padding:4px 8px;"><a class="wow-link" href="https://www.wowhead.com/forever/item=${id}" data-wowhead="item=${id}&domain=forever" onclick="event.preventDefault(); openSite('https://www.wowhead.com/forever/item=${id}')">${lbl}</a></span>`;
    }).join("");
  } else {
    bagCard.style.display = "none";
  }

  updateTransmuteUI();
  setTimeout(refreshWowhead, 60);
}

function openSlotModal(slotId) {
  editingSlotId = slotId;
  const def = GEAR_SLOTS.find(s => s.id === slotId);
  const entry = getActiveLoadoutMap()[slotId] || {};
  document.getElementById("slotModalTitle").textContent = `Edit ${def ? def.label : slotId} (${(state.character.activeLoadout || "holy").toUpperCase()})`;
  document.getElementById("slotItemIdInput").value = entry.id ? String(entry.id) : "";
  document.getElementById("slotItemNameInput").value = entry.name || "";
  document.getElementById("slotEnchantInput").value = entry.enchant || "";
  document.getElementById("slotNotesInput").value = entry.notes || "";
  openModal("slotModal");
}

function extractItemId(raw) {
  if (!raw) return null;
  const m = String(raw).match(/item=(\d+)|^\s*(\d{2,7})\s*$/i);
  return m ? parseInt(m[1] || m[2], 10) : null;
}

async function saveSlotEdit(e) {
  e.preventDefault();
  if (!editingSlotId) return;
  const id = extractItemId(document.getElementById("slotItemIdInput").value.trim());
  const name = document.getElementById("slotItemNameInput").value.trim();
  const enchant = document.getElementById("slotEnchantInput").value.trim();
  const notes = document.getElementById("slotNotesInput").value.trim();
  const map = getActiveLoadoutMap();
  if (!id && !name) {
    delete map[editingSlotId];
  } else {
    map[editingSlotId] = { id, name, enchant, enchantId: extractEnchantId(enchant), notes, ilvl: null, stats: [] };
  }
  closeAllModals();
  renderCharacter();
  scheduleSave();
  if (id) {
    await resolveAllCharacterItems(true);
    showToast("Gear slot saved & live stats resolved!");
  } else {
    showToast("Gear slot updated!");
  }
}

function clearCurrentSlot() {
  if (!editingSlotId) return;
  delete getActiveLoadoutMap()[editingSlotId];
  closeAllModals();
  renderCharacter();
  scheduleSave();
  showToast("Slot cleared.");
}

function openImportModal() {
  const lbl = state.character.activeLoadout === "shadow" ? "Shadow (Off-Spec)" : state.character.activeLoadout === "fr" ? "Onyxia FR" : "Holy (Main Spec)";
  document.getElementById("importTargetLabel").textContent = lbl;
  document.getElementById("importText").value = "";
  openModal("importModal");
}

function mapSlotName(raw) {
  const s = String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const alias = {
    head: "head", helm: "head", "1": "head",
    neck: "neck", "2": "neck",
    shoulder: "shoulder", shoulders: "shoulder", "3": "shoulder",
    back: "back", cloak: "back", "15": "back",
    chest: "chest", robe: "chest", "5": "chest",
    wrist: "wrist", bracer: "wrist", bracers: "wrist", "9": "wrist",
    hands: "hands", gloves: "hands", "10": "hands",
    waist: "waist", belt: "waist", "6": "waist",
    legs: "legs", "7": "legs",
    feet: "feet", boots: "feet", "8": "feet",
    finger1: "ring1", ring1: "ring1", "11": "ring1",
    finger2: "ring2", ring2: "ring2", "12": "ring2",
    trinket1: "trinket1", "13": "trinket1",
    trinket2: "trinket2", "14": "trinket2",
    mainhand: "mainhand", mh: "mainhand", weapon: "mainhand", "16": "mainhand",
    offhand: "offhand", oh: "offhand", "17": "offhand",
    ranged: "ranged", wand: "ranged", relic: "ranged", "18": "ranged"
  };
  return alias[s] || null;
}

async function runCharacterImport() {
  const raw = document.getElementById("importText").value.trim();
  if (!raw) return;

  const gearMap = getActiveLoadoutMap();
  let importedCount = 0;

  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.source === "wowhub-sync") {
      closeAllModals();
      applyWowHubSyncPayload(parsed, false);
      return;
    }
    state.character.lastMsimRaw = raw;

    if (parsed.name) state.character.name = parsed.name;
    if (parsed.race || parsed.class) {
      const lvl = parsed.level ? ` (Level ${parsed.level})` : "";
      state.character.raceClass = `${parsed.race || ""} ${parsed.class || ""}${lvl}`.trim();
    }
    if (Array.isArray(parsed.professions) && parsed.professions.length) {
      state.character.profs = parsed.professions
        .map(p => (typeof p === "string" ? p : `${p.level || ""} ${p.name || ""}`.trim()))
        .join(" / ");
    }
    if (parsed.talents && typeof parsed.talents === "string") {
      state.character.talents = `Talents: ${parsed.talents}`;
    }

    const itemsArr =
      (parsed.gear && Array.isArray(parsed.gear.items) && parsed.gear.items) ||
      (Array.isArray(parsed.items) && parsed.items) ||
      (Array.isArray(parsed.equipment) && parsed.equipment) ||
      null;

    if (itemsArr) {
      itemsArr.forEach((it, idx) => {
        if (!it || (!it.id && !it.itemId)) return;
        const itemId = parseInt(it.id || it.itemId, 10);
        const slotId =
          (it.slot != null && mapSlotName(it.slot)) ||
          (it.slotId != null && mapSlotName(it.slotId)) ||
          WOWSIMS_ORDER[idx] ||
          null;
        if (slotId && itemId) {
          const enchId = it.enchant ? String(it.enchant) : "";
          gearMap[slotId] = {
            id: itemId,
            name: it.name || "",
            enchantId: enchId,
            enchant: it.enchantName || (enchId ? `Enchant #${enchId}` : ""),
            notes: "Imported via /msim",
            ilvl: null,
            stats: []
          };
          importedCount++;
        }
      });
    } else {
      const obj = parsed.equipment || parsed.slots || parsed.gear || {};
      Object.entries(obj).forEach(([k, val]) => {
        const slotId = mapSlotName(k);
        if (!slotId || !val) return;
        const itemId = parseInt(typeof val === "object" ? (val.id || val.itemId) : val, 10);
        if (itemId) {
          const enchId = typeof val === "object" && val.enchant ? String(val.enchant) : "";
          gearMap[slotId] = {
            id: itemId,
            name: (typeof val === "object" && val.name) || "",
            enchantId: enchId,
            enchant: (typeof val === "object" && val.enchantName) || (enchId ? `Enchant #${enchId}` : ""),
            notes: "Imported via JSON",
            ilvl: null,
            stats: []
          };
          importedCount++;
        }
      });
    }

    const rawBags =
      (parsed.bags && Array.isArray(parsed.bags.items) && parsed.bags.items) ||
      (Array.isArray(parsed.bags) && parsed.bags) ||
      (Array.isArray(parsed.bagItems) && parsed.bagItems) ||
      [];
    if (rawBags.length) {
      state.character.bagItems = rawBags
        .map(b => (typeof b === "object" ? { id: parseInt(b.id || b.itemId, 10), name: b.name || "" } : { id: parseInt(b, 10), name: "" }))
        .filter(b => b.id && !isNaN(b.id));
    }
  } catch (_) {
    const matches = [...raw.matchAll(/item=(\d+)/gi)].map(m => parseInt(m[1], 10));
    matches.slice(0, WOWSIMS_ORDER.length).forEach((id, idx) => {
      gearMap[WOWSIMS_ORDER[idx]] = { id, name: "", enchant: "", enchantId: "", notes: "Imported from links", ilvl: null, stats: [] };
      importedCount++;
    });
  }

  closeAllModals();
  renderCharacter();
  scheduleSave();

  if (importedCount > 0) {
    showToast(`Imported ${importedCount} slots — resolving live WoW: Forever stats...`);
    await resolveAllCharacterItems(false);
  } else {
    showToast("No item IDs found — check pasted /msim JSON.");
  }
}

function clearBagItems() {
  state.character.bagItems = [];
  renderCharacter();
  scheduleSave();
}

function openArmoryForChar() {
  const name = (state.character.name || "").trim();
  if (name && name.includes(" ")) {
    const slug = name.toLowerCase().replace(/\s+/g, "-");
    openSite(`https://worldofwarcraft.blizzard.com/en-us/forever/us/armory/character/${encodeURIComponent(slug)}`);
  } else {
    openSite("https://worldofwarcraft.blizzard.com/en-us/forever/us/armory");
    showToast("Tip: Enter your full First + Last name for a direct Armory link!");
  }
}

/* ============================================================================
   RAID PREP HUB
   ============================================================================ */
function switchRaidTab(tabKey) {
  state.activeRaidTab = tabKey;
  ["barrow", "hyjal", "onyxia", "prep"].forEach(k => {
    document.getElementById(`raidTab-${k}`).classList.toggle("active", k === tabKey);
  });
  const isPrep = tabKey === "prep";
  document.getElementById("raidBossesView").style.display = isPrep ? "none" : "block";
  document.getElementById("raidPrepView").style.display = isPrep ? "block" : "none";
  if (isPrep) renderRaidPrepSubtab();
  else renderRaidBosses();
  scheduleSave();
}

function setBossFilter(f, btn) {
  bossFilter = f;
  document.querySelectorAll("#bossFilterTabs .pill-tab").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderRaidBosses();
}

function updateRaidBadge() {
  const allBossIds = [...RAIDS.barrow.bosses.map(b => b.id), ...RAIDS.hyjal.bosses.map(b => b.id), "ony_p3"];
  const killed = allBossIds.filter(id => state.bossKills && state.bossKills[id]).length;
  document.getElementById("badge-raid").textContent = `${killed}/${allBossIds.length}`;
}

function renderRaidBosses() {
  const key = state.activeRaidTab && RAIDS[state.activeRaidTab] ? state.activeRaidTab : "barrow";
  const raid = RAIDS[key];
  const kills = state.bossKills || {};
  const notes = state.bossNotes || {};

  document.getElementById("raidBannerMount").innerHTML = `
    <div class="raid-banner">
      <div class="raid-banner-info">
        <h3>${esc(raid.name)} <span class="tag accent" style="margin-left:6px;">${esc(raid.subtitle)}</span></h3>
        <p>${esc(raid.desc)}</p>
      </div>
      <div class="raid-banner-actions">
        <button class="mini-btn gold" onclick="copySimple('${esc(raid.wayCmd)}', 'Copied entrance /way!')">📍 ${esc(raid.wayLabel)}</button>
        ${raid.links.map(l => `<button class="mini-btn accent" onclick="openSite('${esc(l.url)}')">${esc(l.label)} ↗</button>`).join("")}
      </div>
    </div>
  `;

  const list = raid.bosses.filter(b => {
    const isKilled = !!kills[b.id];
    if (bossFilter === "remaining" && isKilled) return false;
    if (bossFilter === "killed" && !isKilled) return false;
    return true;
  });

  if (!list.length) {
    document.getElementById("bossGrid").innerHTML = `<div class="card"><div class="card-body" style="text-align:center;color:var(--muted);">No bosses match this filter.</div></div>`;
    updateRaidBadge();
    return;
  }

  document.getElementById("bossGrid").innerHTML = list.map(b => {
    const killed = !!kills[b.id];
    const isLocked = b.status === "locked";
    const userNote = notes[b.id] || "";
    const tagClass = isLocked ? "shadow" : killed ? "green" : "fire";
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`wow forever ${raid.name} ${b.name.replace(/^\d+\.\s*/, "")} guide`)}`;

    return `
      <div class="boss-card ${killed ? "killed" : ""} ${isLocked ? "locked" : ""}">
        <div class="boss-head">
          <div class="boss-title-wrap">
            <input type="checkbox" ${killed ? "checked" : ""} title="Mark boss/phase cleared this week" onchange="toggleBossKill('${b.id}', this.checked)" />
            <span class="boss-title">${esc(b.name)}</span>
          </div>
          <span class="tag ${tagClass}">${killed ? "Cleared ✓" : esc(b.tag)}</span>
        </div>
        <div class="boss-body">
          <div class="boss-line"><strong>Holy Priest:</strong> ${esc(b.holy)}</div>
          <div class="boss-line danger-line"><strong>Watch Out:</strong> ${esc(b.danger)}</div>
          <input type="text" class="boss-notes-input" placeholder="My guild strat / tank assignment / CD notes..." value="${esc(userNote)}" oninput="updateBossNote('${b.id}', this.value)" />
        </div>
        <div class="boss-foot">
          <div class="boss-links">
            <button class="mini-btn accent" onclick="openSite('${esc(b.guideUrl)}')">${esc(b.guideLabel)}</button>
            <button class="mini-btn" onclick="openSite('${esc(ytUrl)}')">▶ YouTube POV</button>
          </div>
          <button class="mini-btn purple" onclick="askBossById('${key}','${b.id}')">✨ Ask Gemini</button>
        </div>
      </div>
    `;
  }).join("");

  updateRaidBadge();
}

function toggleBossKill(bossId, val) {
  if (!state.bossKills) state.bossKills = {};
  state.bossKills[bossId] = val;
  renderRaidBosses();
  scheduleSave();
}
function updateBossNote(bossId, val) {
  if (!state.bossNotes) state.bossNotes = {};
  state.bossNotes[bossId] = val;
  scheduleSave();
}
function askBossById(raidKey, bossId) {
  const raid = RAIDS[raidKey];
  const boss = raid && raid.bosses.find(b => b.id === bossId);
  if (!boss) return;
  askGeminiForBoss(raid.name, boss.name.replace(/^\d+\.\s*/, ""), (state.bossNotes && state.bossNotes[bossId]) || "");
}
function resetWeeklyKills() {
  state.bossKills = {};
  renderRaidBosses();
  scheduleSave();
  showToast("Weekly raid boss kills reset!");
}

function renderRaidPrepSubtab() {
  let unbuffed = 0;
  document.getElementById("frBody").innerHTML = (state.frItems || []).map(r => {
    if (r.have) unbuffed += Number(r.fr) || 0;
    return `
      <tr class="${r.have ? "done" : ""}">
        <td style="text-align:center;" class="keep-bright"><input type="checkbox" ${r.have ? "checked" : ""} onchange="toggleFr('${r.id}', this.checked)" /></td>
        <td style="font-weight:700;color:#fff;">${esc(r.slot)}</td>
        <td>${esc(r.item)}</td>
        <td style="font-weight:700;color:var(--fire);">+${r.fr} FR</td>
        <td style="color:var(--muted);">${esc(r.source)}</td>
        <td style="text-align:right;" class="keep-bright">${r.custom ? `<button class="mini-btn danger" onclick="deleteFr('${r.id}')">×</button>` : ""}</td>
      </tr>
    `;
  }).join("");

  const buffed = unbuffed + 60;
  document.getElementById("frUnbuffedVal").textContent = `${unbuffed} FR`;
  document.getElementById("frBuffedVal").textContent = `${buffed} FR`;
  document.getElementById("frBuffedVal").style.color = buffed >= 135 ? "var(--green)" : "var(--gold)";
  document.getElementById("frStatusSub").textContent = buffed >= 135 ? "✓ Safe Onyxia target hit (135+)" : `Need ${135 - buffed} more FR for 135+ floor`;
  document.getElementById("frFoot").innerHTML = `
    <tr>
      <td colspan="3" style="color:var(--muted);">Total w/ Alliance Paladin Fire Resistance Aura (+60 FR)</td>
      <td style="color:var(--fire);">${unbuffed} Unbuffed</td>
      <td colspan="2" style="color:${buffed >= 135 ? "var(--green)" : "var(--gold)"};">${buffed} Total Buffed FR</td>
    </tr>
  `;

  document.getElementById("consumeGrid").innerHTML = CONSUME_BUCKETS.map(b => {
    const rows = b.items.filter(it => {
      if (consumeFilter === "holy") return it.spec === "holy" || it.spec === "both";
      if (consumeFilter === "shadow") return it.spec === "shadow" || it.spec === "both";
      return true;
    });
    if (!rows.length) return "";
    return `
      <div class="macro-box">
        <div class="macro-head">
          <strong style="color:#fff;font-size:13px;">${b.title}</strong>
          <span class="tag ${b.tag}">${b.tagLabel}</span>
        </div>
        <div style="font-size:11.5px;color:var(--muted);">${b.desc}</div>
        <table>
          <tbody>
            ${rows.map(it => {
              const checked = !!state.consumeChecked[it.id];
              const sTag = it.spec === "holy" ? "holy" : it.spec === "shadow" ? "shadow" : "accent";
              return `
                <tr class="${checked ? "done" : ""}">
                  <td style="width:28px;" class="keep-bright"><input type="checkbox" ${checked ? "checked" : ""} onchange="toggleConsume('${it.id}', this.checked)" /></td>
                  <td><strong style="color:#fff;">${esc(it.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(it.effect)}</div></td>
                  <td style="text-align:right;"><span class="tag ${sTag}">${it.spec === "both" ? "Shared" : it.spec}</span></td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }).join("");
}

function toggleFr(id, have) { const r = state.frItems.find(x => x.id === id); if (r) { r.have = have; renderRaidPrepSubtab(); scheduleSave(); } }
function openAddFrModal() { openModal("frModal"); }
function saveNewFr(e) {
  e.preventDefault();
  state.frItems.push({ id: "fr_" + Date.now(), slot: document.getElementById("frSlotInput").value.trim(), item: document.getElementById("frItemInput").value.trim(), fr: parseInt(document.getElementById("frValInput").value, 10) || 10, source: document.getElementById("frSourceInput").value.trim(), have: true, custom: true });
  e.target.reset(); closeAllModals(); renderRaidPrepSubtab(); scheduleSave(); showToast("Added custom FR piece!");
}
function deleteFr(id) { state.frItems = state.frItems.filter(x => x.id !== id); renderRaidPrepSubtab(); scheduleSave(); }
function setConsumeFilter(f, btn) { consumeFilter = f; btn.parentElement.querySelectorAll(".pill-tab").forEach(b => b.classList.remove("active")); btn.classList.add("active"); renderRaidPrepSubtab(); }
function toggleConsume(id, checked) { state.consumeChecked[id] = checked; renderRaidPrepSubtab(); scheduleSave(); }
function copyPawn(spec) { window.wowHub.copyText(PAWN_STRINGS[spec]); showToast(`Copied ${spec.toUpperCase()} Pawn string!`); }

/* ============================================================================
   WATCHLIST & MACROS
   ============================================================================ */
function addWatchItem(e) {
  e.preventDefault();
  const title = document.getElementById("wTitle").value.trim();
  if (!title) return;
  state.watchlist.unshift({ id: "wl_" + Date.now(), title, category: document.getElementById("wCategory").value, priority: document.getElementById("wPriority").value, url: document.getElementById("wUrl").value.trim(), way: document.getElementById("wWay").value.trim(), notes: document.getElementById("wNotes").value.trim(), done: false });
  e.target.reset(); renderWatchlist(); scheduleSave(); showToast("Added to Watchlist!");
}
function setWatchFilter(f, btn) { watchFilter = f; document.querySelectorAll("#watchFilters .pill-tab").forEach(b => b.classList.remove("active")); btn.classList.add("active"); renderWatchlist(); }
function renderWatchlist() {
  const q = (document.getElementById("watchSearch").value || "").trim().toLowerCase();
  const openCount = (state.watchlist || []).filter(w => !w.done).length;
  document.getElementById("badge-watch").textContent = String(openCount);
  const items = (state.watchlist || []).filter(w => {
    if (watchFilter === "open" && w.done) return false;
    if (watchFilter !== "all" && watchFilter !== "open" && w.category !== watchFilter) return false;
    if (q && !(w.title + " " + (w.notes || "") + " " + w.category).toLowerCase().includes(q)) return false;
    return true;
  });
  const tbody = document.getElementById("watchBody");
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--muted);">Nothing here yet — use 📌 Clip on any guide/video or add an item above.</td></tr>`;
    return;
  }
  tbody.innerHTML = items.map(w => {
    const pTag = w.priority === "High" ? "fire" : w.priority === "Someday" ? "muted" : "accent";
    let actions = "";
    if (w.url) {
      const lbl = /youtu/i.test(w.url) ? "▶ Watch" : /wowhead/i.test(w.url) ? "📘 Open" : "🌐 Open";
      actions += `<button class="mini-btn accent" onclick="openSite('${esc(w.url)}')">${lbl}</button> `;
    }
    if (w.way) actions += `<button class="mini-btn" onclick="copySimple('${esc(w.way)}','Copied /way!')">Copy /way</button>`;
    if (!actions) actions = `<span style="color:var(--muted);">—</span>`;
    return `
      <tr class="${w.done ? "done" : ""}">
        <td style="text-align:center;" class="keep-bright"><input type="checkbox" ${w.done ? "checked" : ""} onchange="toggleWatch('${w.id}', this.checked)" /></td>
        <td><span class="tag ${pTag}">${esc(w.priority)}</span></td>
        <td><span class="tag muted">${esc(w.category)}</span></td>
        <td><strong style="color:#fff;">${esc(w.title)}</strong>${w.notes ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${esc(w.notes)}</div>` : ""}</td>
        <td class="keep-bright" style="white-space:nowrap;">${actions}</td>
        <td class="keep-bright" style="text-align:right;"><button class="mini-btn danger" onclick="deleteWatch('${w.id}')">Delete</button></td>
      </tr>
    `;
  }).join("");
}
function toggleWatch(id, done) { const it = state.watchlist.find(w => w.id === id); if (it) { it.done = done; renderWatchlist(); scheduleSave(); } }
function deleteWatch(id) { state.watchlist = state.watchlist.filter(w => w.id !== id); renderWatchlist(); scheduleSave(); }

function renderMacrosTab() {
  document.getElementById("macroGrid").innerHTML = (state.macros || []).map(m => {
    const sTag = m.spec === "Holy" ? "holy" : m.spec === "Shadow" ? "shadow" : "accent";
    return `
      <div class="macro-box">
        <div class="macro-head">
          <div><span class="tag ${sTag}" style="margin-right:6px;">${esc(m.spec)}</span><strong style="color:#fff;">${esc(m.title)}</strong></div>
          <div style="display:flex;gap:4px;"><button class="mini-btn accent" onclick="copyMacroById('${m.id}')">Copy</button><button class="mini-btn danger" onclick="deleteMacro('${m.id}')">×</button></div>
        </div>
        <pre class="macro-code">${esc(m.code)}</pre>
      </div>
    `;
  }).join("");
  document.getElementById("wayBody").innerHTML = (state.waypoints || []).map(w => `
    <tr>
      <td style="font-weight:600;color:#fff;">${esc(w.label)}</td>
      <td style="font-family:monospace;font-size:11.5px;color:var(--muted);">${esc(w.cmd)}</td>
      <td style="text-align:right;white-space:nowrap;"><button class="mini-btn accent" onclick="copyWayById('${w.id}')">Copy</button> <button class="mini-btn danger" onclick="deleteWay('${w.id}')">×</button></td>
    </tr>
  `).join("");
  document.getElementById("scratchpadInput").value = state.scratchpad || "";
}
function copyMacroById(id) { const m = state.macros.find(x => x.id === id); if (m) { window.wowHub.copyText(m.code); showToast(`Copied "${m.title}"!`); } }
function openAddMacroModal() { openModal("macroModal"); }
function saveNewMacro(e) { e.preventDefault(); state.macros.unshift({ id: "m_" + Date.now(), title: document.getElementById("mTitle").value.trim(), spec: document.getElementById("mSpec").value, code: document.getElementById("mCode").value.trim() }); e.target.reset(); closeAllModals(); renderMacrosTab(); scheduleSave(); showToast("Macro saved!"); }
function deleteMacro(id) { state.macros = state.macros.filter(x => x.id !== id); renderMacrosTab(); scheduleSave(); }
function copyWayById(id) { const w = state.waypoints.find(x => x.id === id); if (w) { window.wowHub.copyText(w.cmd); showToast(`Copied ${w.label} /way!`); } }
function openAddWayModal() { openModal("wayModal"); }
function saveNewWay(e) { e.preventDefault(); state.waypoints.push({ id: "w_" + Date.now(), label: document.getElementById("wayLabelInput").value.trim(), cmd: document.getElementById("wayCmdInput").value.trim() }); e.target.reset(); closeAllModals(); renderMacrosTab(); scheduleSave(); showToast("Waypoint saved!"); }
function deleteWay(id) { state.waypoints = state.waypoints.filter(x => x.id !== id); renderMacrosTab(); scheduleSave(); }
function updateScratchpad(val) { state.scratchpad = val; scheduleSave(); }
function copySimple(text, msg) { window.wowHub.copyText(text); showToast(msg || "Copied!"); }

/* ============================================================================
   BOOTSTRAP
   ============================================================================ */
async function init() {
  try {
    const info = await window.wowHub.getAppInfo();
    if (info && info.version) document.getElementById("appVersionBadge").textContent = `v${info.version}`;
  } catch (_) {}

  const loaded = await window.wowHub.loadState();
  if (loaded && Object.keys(loaded).length > 0) {
    state = {
      ...defaultState(),
      ...loaded,
      bossKills: loaded.bossKills || {},
      bossNotes: loaded.bossNotes || {},
      transmutes: {
        ...defaultState().transmutes,
        ...(loaded.transmutes || {}),
        greaterReadyAt: sanitizeReadyAtMs(loaded.transmutes && loaded.transmutes.greaterReadyAt, 50),
        lesserReadyAt: sanitizeReadyAtMs(loaded.transmutes && loaded.transmutes.lesserReadyAt, 3)
      },
      weeklyQuests: { ...defaultState().weeklyQuests, ...(loaded.weeklyQuests || {}) },
      character: {
        ...defaultState().character,
        ...(loaded.character || {}),
        loadouts: { ...defaultState().character.loadouts, ...((loaded.character && loaded.character.loadouts) || {}) }
      }
    };
    // One-time v1.2 migration: add ForeverChanges.pro & Method Raids to existing users' sidebar if missing
    if (!loaded.v12SitesAdded) {
      state.v12SitesAdded = true;
      const hasFc = (state.pinnedSites || []).some(s => /foreverchanges\.pro/i.test(s.url));
      if (!hasFc) {
        state.pinnedSites.splice(1, 0, { id: "site_fc", icon: "🔄", label: "ForeverChanges", url: "https://foreverchanges.pro/" });
      }
      const hasMt = (state.pinnedSites || []).some(s => /method\.gg\/wow-forever/i.test(s.url));
      if (!hasMt) {
        state.pinnedSites.splice(2, 0, { id: "site_mt", icon: "⚔️", label: "Method Raid Guides", url: "https://www.method.gg/wow-forever/raids" });
      }
      scheduleSave();
    }
  } else {
    scheduleSave();
  }

  window.wowHub.onWebUpdated(info => {
    if (!info) return;
    currentWebUrl = info.url || currentWebUrl;
    if (document.activeElement !== document.getElementById("omniInput")) {
      document.getElementById("omniInput").value = currentWebUrl;
    }
    document.getElementById("btnBack").disabled = !info.canGoBack;
    document.getElementById("btnFwd").disabled = !info.canGoForward;
  });

  window.wowHub.onAdblockStats(count => {
    blockedAds = count;
    updateAdblockBtn();
  });

  window.wowHub.onShortcut(action => {
    if (action === "toggle-gemini") toggleGemini();
    else if (action === "focus-omnibar") { const el = document.getElementById("omniInput"); el.focus(); el.select(); }
    else if (action === "clip-page") triggerClipCurrentPage();
    else if (action === "focus-web") switchMode("web");
  });

  await window.wowHub.setAdblockEnabled(state.adblockEnabled !== false);
  updateAdblockBtn();
  updatePinGeminiButton();
  renderPinnedSites();
  renderCharacter();
  renderWatchlist();
  renderRaidBosses();
  renderRaidPrepSubtab();
  renderMacrosTab();
  updateResetTimers();
  setInterval(updateResetTimers, 30000);

  setupResizeSync();

  if (state.geminiOpen) toggleGemini(true);
  if (state.lastUrl) {
    currentWebUrl = state.lastUrl;
    document.getElementById("omniInput").value = state.lastUrl;
    window.wowHub.navigate(state.lastUrl);
  }
  switchRaidTab(state.activeRaidTab || "barrow");
  switchMode(state.activeMode || "web");
  setTimeout(pushLayoutBounds, 120);

  // Start WoW SavedVariables auto-watcher & listen for live updates on /reload or logout
  window.wowHub.onWowSyncData(payload => {
    if (payload && payload.ok && payload.data) {
      applyWowHubSyncPayload(payload.data, true);
    }
  });
  window.wowHub.startWowWatcher(state.wowForeverDir || "").then(res => {
    if (res && res.ok && res.wowDir && !state.wowForeverDir) {
      state.wowForeverDir = res.wowDir;
      scheduleSave();
    }
    updateWowSyncBanner();
  }).catch(() => {});

  // Silently resolve any existing raw item IDs in save.json on startup!
  setTimeout(() => resolveAllCharacterItems(true), 800);
}

init();
