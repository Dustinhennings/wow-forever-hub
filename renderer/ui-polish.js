// ==============================================================================
// WoW: Forever Companion Hub — Visual & UX Polish Engine (v1.26.1)
// • Crisp 15px Lucide-style inline SVG icon set across sidebar, top bar & omnibar
// • Context-aware Omnibar (hides browser-only controls on local panels)
// • My Character Paperdoll: 34x34 WoW item icons, quality borders & Avg iLvl /
//   Enchant summary strip powered by item-cache.json
// • Log Analyzer: auto-collapses WCL API Settings once API Ready (full-width workspace)
// • Watchlist & To-Do: transforms add form into a 1-line quick-add bar + drawer
// • Raid Prep Hub: adds Compact / Full boss card density toggle
// ==============================================================================
(function () {
  const SVG_ATTR = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

  const ICONS = {
    user: `<svg ${SVG_ATTR}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    bag: `<svg ${SVG_ATTR}><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
    users: `<svg ${SVG_ATTR}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    target: `<svg ${SVG_ATTR}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>`,
    swords: `<svg ${SVG_ATTR}><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/></svg>`,
    chart: `<svg ${SVG_ATTR}><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>`,
    flask: `<svg ${SVG_ATTR}><path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/></svg>`,
    pin: `<svg ${SVG_ATTR}><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`,
    zap: `<svg ${SVG_ATTR}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    clock: `<svg ${SVG_ATTR}><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`,
    calendar: `<svg ${SVG_ATTR}><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`,
    tent: `<svg ${SVG_ATTR}><path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/></svg>`,
    puzzle: `<svg ${SVG_ATTR}><path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z"/></svg>`,
    upload: `<svg ${SVG_ATTR}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>`,
    star: `<svg ${SVG_ATTR}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    shield: `<svg ${SVG_ATTR}><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>`,
    fileText: `<svg ${SVG_ATTR}><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>`,
    sparkles: `<svg ${SVG_ATTR}><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`,
    settings: `<svg ${SVG_ATTR}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    bell: `<svg ${SVG_ATTR}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`
  };

  function svgSpan(key, extraCls = "") {
    const raw = ICONS[key] || "";
    return raw ? `<span class="hub-svg-ico ${extraCls}">${raw}</span>` : "";
  }

  window.HUB_SVG_ICONS = ICONS;
  window.hubSvgSpan = svgSpan;

  const MODE_LABELS = {
    character: "My Character",
    bags: "Bags & Bank",
    roster: "Roster & Alts",
    gearplanner: "Gear Planner",
    gearlists: "Gear Planner",
    route: "Gear Planner",
    leveling: "Gear Planner",
    sim: "Gear Planner",
    raid: "Raid Prep Hub",
    logs: "Log Analyzer",
    professions: "Professions",
    watchlist: "Watchlist & To-Do",
    macros: "Macros & /way"
  };

  let itemCacheById = {};
  let cacheLoaded = false;
  let iconFetchInFlight = false;
  let wclCredsManuallyToggled = false;
  let wclCredsOpen = false;
  let raidCompactMode = false;

  try {
    raidCompactMode = localStorage.getItem("wowhub_raid_compact") === "1";
  } catch (_) {}

  // ---------------------------------------------------------------------------
  // 1. Apply Uniform Inline SVG Icons to Sidebar, Top Strip & Omnibar
  // ---------------------------------------------------------------------------
  function applySidebarSvgIcons() {
    const map = [
      ["nav-character", "user"],
      ["nav-bags", "bag"],
      ["nav-roster", "users"],
      ["nav-gearplanner", "target"],
      ["nav-route", "target"],
      ["nav-raid", "swords"],
      ["nav-logs", "chart"],
      ["nav-professions", "flask"],
      ["nav-watchlist", "pin"],
      ["nav-macros", "zap"]
    ];
    map.forEach(([id, key]) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const left = btn.querySelector(".side-item-left");
      if (!left || left.dataset.svgApplied === "1") return;
      const firstSpan = left.querySelector("span:first-child");
      if (firstSpan && !firstSpan.classList.contains("side-item-label")) {
        firstSpan.className = "hub-svg-ico";
        firstSpan.innerHTML = ICONS[key] || "";
        left.dataset.svgApplied = "1";
      }
    });
  }

  function replaceLeadingEmojiWithSvg(el, iconKey, sm = true) {
    if (!el || el.dataset.svgApplied === "1") return;
    const nodes = [...el.childNodes];
    for (const nd of nodes) {
      if (nd.nodeType === 3 && nd.textContent.trim()) {
        nd.textContent = nd.textContent.replace(/^[\s\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF\uFE0F⏱⚗⚔✨📌⭐🛡📄🧩⬆️🔔]+/g, "").trimStart();
        if (nd.textContent && !nd.textContent.startsWith(" ")) {
          // keep clean spacing via flex gap
        }
        break;
      }
    }
    const span = document.createElement("span");
    span.className = sm ? "hub-svg-ico sm" : "hub-svg-ico";
    span.innerHTML = ICONS[iconKey] || "";
    el.insertBefore(span, el.firstChild);
    el.dataset.svgApplied = "1";
  }

  function applyChromeSvgIcons() {
    // Top Status Strip chips
    const dailyBtn = document.querySelector(".status-chip-btn[onclick*=\"openResetModal('daily')\"]");
    const weeklyBtn = document.querySelector(".status-chip-btn[onclick*=\"openResetModal('weekly')\"]");
    const dmfBtn = document.getElementById("dmfChipBtn");
    const xmuteBtn = document.getElementById("xmuteChipBtn");
    const patchBtn = document.querySelector(".status-link.patch-btn");

    replaceLeadingEmojiWithSvg(dailyBtn, "clock", true);
    replaceLeadingEmojiWithSvg(weeklyBtn, "calendar", true);
    replaceLeadingEmojiWithSvg(dmfBtn, "tent", true);
    replaceLeadingEmojiWithSvg(xmuteBtn, "flask", true);
    replaceLeadingEmojiWithSvg(patchBtn, "upload", true);

    // Omnibar buttons + mark browser-only controls for Context-Aware Omnibar
    const omnibar = document.querySelector(".omnibar");
    if (omnibar) {
      const clipBtn = omnibar.querySelector("button[onclick*='triggerClipCurrentPage']");
      const pinBtn = omnibar.querySelector("button[onclick*='pinCurrentPage']");
      const adBtn = document.getElementById("btnAdblock");
      const askBtn = omnibar.querySelector("button[onclick*='askGeminiAboutCurrentPage']");
      const gemBtn = document.getElementById("btnGemini");

      if (clipBtn) { clipBtn.classList.add("omni-web-only"); replaceLeadingEmojiWithSvg(clipBtn, "pin", true); }
      if (pinBtn) { pinBtn.classList.add("omni-web-only"); replaceLeadingEmojiWithSvg(pinBtn, "star", true); }
      if (adBtn) { adBtn.classList.add("omni-web-only"); }
      if (askBtn) { askBtn.classList.add("omni-web-only"); replaceLeadingEmojiWithSvg(askBtn, "fileText", true); }
      if (gemBtn) { replaceLeadingEmojiWithSvg(gemBtn, "sparkles", true); }

      // Add subtle active-panel context badge before search bar when on local panels
      if (!document.getElementById("omniContextPill")) {
        const pill = document.createElement("span");
        pill.id = "omniContextPill";
        pill.className = "omni-context-pill";
        pill.innerHTML = `<span class="omni-context-dot"></span><span id="omniContextLabel">My Character</span>`;
        const searchWrap = omnibar.querySelector(".search-wrap");
        if (searchWrap) omnibar.insertBefore(pill, searchWrap);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Context-Aware Omnibar Sync
  // ---------------------------------------------------------------------------
  function syncOmnibarContext(modeHint) {
    const mode = String(modeHint || (typeof state === "object" && state && state.activeMode) || "web");
    const isWeb = mode === "web";
    document.body.classList.toggle("hub-web-mode", isWeb);
    document.body.classList.toggle("hub-local-mode", !isWeb);

    const lbl = document.getElementById("omniContextLabel");
    if (lbl && !isWeb) {
      lbl.textContent = MODE_LABELS[mode] || "Workspace";
    }
    const inp = document.getElementById("omniInput");
    if (inp) {
      if (!isWeb) {
        inp.placeholder = "Quick-search Wowhead Forever, YouTube, Armory or paste URL (Ctrl+L)...";
        if (/^https?:\/\//i.test(inp.value) && document.activeElement !== inp) {
          inp.dataset.savedWebUrl = inp.value;
          inp.value = "";
        }
      } else {
        inp.placeholder = "Enter URL or search Wowhead Forever (Ctrl+L)...";
        if (!inp.value && inp.dataset.savedWebUrl) {
          inp.value = inp.dataset.savedWebUrl;
        }
      }
    }
  }

  window.addEventListener("wowhub:mode-changed", ev => {
    const mode = ev && ev.detail && ev.detail.mode;
    syncOmnibarContext(mode);
    applySidebarSvgIcons();
    if (mode === "logs") syncWclApiCollapse();
    if (mode === "watchlist") enhanceWatchlistQuickAdd();
    if (mode === "raid") ensureRaidCompactToggle();
    if (mode === "character") enhancePaperdollIconsAndSummary();
    if (mode === "gearplanner" || mode === "gearlists") { installGearListsHeaderHook(); compressGearListsHeader(); }
  });

  // ---------------------------------------------------------------------------
  // 3. My Character Paperdoll — 34x34 WoW Item Icons + Avg iLvl / Enchant Strip
  // ---------------------------------------------------------------------------
  async function loadItemCacheForIcons(force = false) {
    if (cacheLoaded && !force) return itemCacheById;
    if (!window.wowHub || typeof window.wowHub.getAllCachedItems !== "function") return itemCacheById;
    try {
      const res = await window.wowHub.getAllCachedItems();
      if (res && res.ok && res.items) {
        itemCacheById = res.items;
        cacheLoaded = true;
      }
    } catch (_) {}
    return itemCacheById;
  }

  function iconUrlFromName(iconName) {
    if (!iconName) return "";
    const clean = String(iconName).trim().toLowerCase().replace(/\.jpg$/i, "");
    return clean ? `https://wow.zamimg.com/images/wow/icons/large/${encodeURIComponent(clean)}.jpg` : "";
  }

  function enhancePaperdollIconsAndSummary() {
    if (typeof state !== "object" || !state || !state.character) return;
    const c = state.character;
    const activeKey = c.activeLoadout || "holy";
    const gear = (c.loadouts && c.loadouts[activeKey]) || {};
    const slots = (typeof GEAR_SLOTS !== "undefined" && Array.isArray(GEAR_SLOTS)) ? GEAR_SLOTS : [];
    const has2H = (typeof isTwoHandMainHand === "function") && isTwoHandMainHand(gear);

    // Compute Avg iLvl, Filled & Enchant counts
    let filled = 0;
    let ilvlSum = 0;
    let ilvlCount = 0;
    let enchEligible = 0;
    let enchFilled = 0;
    const missingIconIds = [];

    slots.forEach(s => {
      const entry = gear[s.id];
      const hasItem = !!(entry && (entry.id || entry.name));
      if (!hasItem) return;
      filled++;
      const cached = entry.id ? itemCacheById[String(entry.id)] : null;
      const ilvl = Number(entry.ilvl || (cached && cached.ilvl) || 0);
      if (ilvl > 0) { ilvlSum += ilvl; ilvlCount++; }
      if (s.enchantable && !(s.id === "offhand" && has2H)) {
        enchEligible++;
        if (entry.enchant && String(entry.enchant).trim()) enchFilled++;
      }
      if (entry.id && (!cached || !cached.icon)) {
        missingIconIds.push({ id: Number(entry.id), enchantId: entry.enchantId || "" });
      }
    });

    // Inject Avg iLvl + Enchant summary strip in Paperdoll card header
    const pdGrid = document.getElementById("charPaperdoll");
    const pdCard = pdGrid ? pdGrid.closest(".card") : null;
    const pdHead = pdCard ? pdCard.querySelector(".card-head") : null;
    if (pdHead) {
      let strip = document.getElementById("pdSummaryStrip");
      if (!strip) {
        strip = document.createElement("div");
        strip.id = "pdSummaryStrip";
        strip.className = "pd-summary-strip";
        const hintSpan = pdHead.querySelector("span");
        if (hintSpan) pdHead.insertBefore(strip, hintSpan);
        else pdHead.appendChild(strip);
      }
      const avgIlvl = ilvlCount > 0 ? (ilvlSum / ilvlCount).toFixed(1) : "—";
      const allEnch = enchEligible > 0 && enchFilled >= enchEligible;
      strip.innerHTML = `
        <span class="pd-summary-pill gold">Avg iLvl <strong>${avgIlvl}</strong></span>
        <span class="pd-summary-pill ${allEnch ? "ok" : "warn"}">Enchants <strong>${enchFilled}/${enchEligible}</strong></span>
        <span class="pd-summary-pill">Slots <strong>${filled}/${slots.length || 17}</strong></span>
      `;
    }

    // Inject crisp 34x34 WoW item icons & quality borders into each .pd-slot
    const allSlotEls = document.querySelectorAll("#charPaperdoll .pd-slot, #charPaperdollWeapons .pd-slot");
    allSlotEls.forEach(slotEl => {
      const oc = slotEl.getAttribute("onclick") || "";
      const m = oc.match(/openSlotModal\('([^']+)'\)/);
      if (!m) return;
      const slotId = m[1];
      const entry = gear[slotId];
      const hasItem = !!(entry && (entry.id || entry.name));
      const cached = (entry && entry.id) ? itemCacheById[String(entry.id)] : null;
      const quality = (cached && cached.quality != null) ? Number(cached.quality) : (entry && entry.quality != null ? Number(entry.quality) : null);
      const iconName = (cached && cached.icon) || (entry && entry.icon) || "";
      const imgUrl = iconUrlFromName(iconName);

      // Clean old quality classes
      slotEl.classList.remove("pd-q0", "pd-q1", "pd-q2", "pd-q3", "pd-q4", "pd-q5");
      if (hasItem && quality != null) slotEl.classList.add(`pd-q${quality}`);

      const itemUrl = (hasItem && entry.id) ? `https://www.wowhead.com/forever/item=${entry.id}` : "";
      const enchParam = (hasItem && entry.enchantId) ? `&ench=${encodeURIComponent(entry.enchantId)}` : "";
      const whAttr = (hasItem && entry.id) ? `item=${entry.id}&domain=forever${enchParam}` : "";

      // Keep item link visible/hoverable while stripping Wowhead's duplicate tiny inline icon
      const link = slotEl.querySelector("a.wow-link");
      if (link) {
        link.setAttribute("data-wh-icon-size", "0");
        link.setAttribute("data-wh-rename-link", "false");
        if (whAttr) link.setAttribute("data-wowhead", whAttr);
        link.style.backgroundImage = "none";
        link.style.paddingLeft = "0";
        link.classList.remove("q0", "q1", "q2", "q3", "q4", "q5");
        if (quality != null) link.classList.add(`q${quality}`);
      }

      // Render 34x34 icon as a hoverable Wowhead anchor when an item ID exists
      const oldIco = slotEl.querySelector(".pd-ico-box");
      const wantTag = (hasItem && entry.id) ? "A" : "SPAN";
      let icoBox = oldIco;
      if (!icoBox || icoBox.tagName !== wantTag) {
        const fresh = document.createElement(wantTag.toLowerCase());
        fresh.className = "pd-ico-box";
        const mainDiv = slotEl.querySelector(".pd-slot-main");
        if (oldIco) {
          oldIco.replaceWith(fresh);
        } else if (mainDiv) {
          slotEl.insertBefore(fresh, mainDiv);
        } else {
          slotEl.appendChild(fresh);
        }
        icoBox = fresh;
      }

      if (wantTag === "A") {
        icoBox.href = itemUrl;
        icoBox.setAttribute("data-wowhead", whAttr);
        icoBox.setAttribute("data-wh-icon-size", "0");
        icoBox.setAttribute("data-wh-rename-link", "false");
        icoBox.onclick = ev => {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof openSite === "function") openSite(itemUrl);
        };
      }

      if (!hasItem) {
        icoBox.className = "pd-ico-box empty";
        icoBox.innerHTML = "·";
      } else if (imgUrl) {
        icoBox.className = `pd-ico-box ${quality != null ? `q${quality}` : ""}`;
        icoBox.innerHTML = `<img src="${imgUrl}" alt="" loading="lazy" />`;
      } else {
        const initials = String(entry.name || "?").trim().slice(0, 2).toUpperCase();
        icoBox.className = `pd-ico-box empty ${quality != null ? `q${quality}` : ""}`;
        icoBox.textContent = initials;
      }
    });

    try {
      if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") {
        window.$WowheadPower.refreshLinks();
      }
    } catch (_) {}

    // Silently hydrate missing icons once in background
    if (missingIconIds.length > 0 && !iconFetchInFlight && window.wowHub && typeof window.wowHub.resolveItems === "function") {
      iconFetchInFlight = true;
      window.wowHub.resolveItems(missingIconIds, false).then(async () => {
        await loadItemCacheForIcons(true);
        enhancePaperdollIconsAndSummary();
      }).catch(() => {}).finally(() => {
        iconFetchInFlight = false;
      });
    }
  }

  function installPaperdollHook() {
    if (typeof window.renderCharacter === "function" && !window.renderCharacter._v125PolishHook) {
      const orig = window.renderCharacter;
      const wrapped = function () {
        const out = orig.apply(this, arguments);
        try { enhancePaperdollIconsAndSummary(); } catch (_) {}
        return out;
      };
      wrapped._v125PolishHook = true;
      window.renderCharacter = wrapped;
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Log Analyzer — Collapsible WCL API Settings (Full-Width Workspace)
  // ---------------------------------------------------------------------------
  function syncWclApiCollapse() {
    const grid = document.querySelector("#panel-logs .wcl-top-grid");
    if (!grid) return;
    const cfg = (typeof state === "object" && state && state.wcl) || {};
    const isAuthed = !!(cfg.clientId && cfg.clientSecret);

    if (!wclCredsManuallyToggled) {
      wclCredsOpen = !isAuthed;
    }
    grid.classList.toggle("wcl-creds-collapsed", !wclCredsOpen);

    // Mount toggle button right next to "Fetch My Logs"
    const firstHead = grid.querySelector(".card:first-child .card-head");
    if (firstHead) {
      let btn = document.getElementById("wclToggleApiBtn");
      if (!btn) {
        let actionsWrap = firstHead.querySelector(".wcl-head-actions");
        if (!actionsWrap) {
          actionsWrap = document.createElement("div");
          actionsWrap.className = "wcl-head-actions";
          actionsWrap.style.cssText = "display:flex;gap:6px;align-items:center;";
          const fetchBtn = firstHead.querySelector("button");
          if (fetchBtn) {
            firstHead.insertBefore(actionsWrap, fetchBtn);
            actionsWrap.appendChild(fetchBtn);
          } else {
            firstHead.appendChild(actionsWrap);
          }
        }
        btn = document.createElement("button");
        btn.type = "button";
        btn.id = "wclToggleApiBtn";
        btn.className = "mini-btn";
        btn.title = "Show or hide Warcraft Logs API credentials";
        btn.onclick = () => {
          wclCredsManuallyToggled = true;
          wclCredsOpen = !wclCredsOpen;
          syncWclApiCollapse();
        };
        actionsWrap.appendChild(btn);
      }
      btn.innerHTML = `${svgSpan("settings", "sm")} ${wclCredsOpen ? "Hide API" : "API Settings"}`;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Watchlist & To-Do — 1-Line Quick-Add Bar + Expandable Details Drawer
  // ---------------------------------------------------------------------------
  function enhanceWatchlistQuickAdd() {
    const panel = document.getElementById("panel-watchlist");
    if (!panel) return;
    const form = panel.querySelector("form[onsubmit*='addWatchItem']");
    if (!form || form.dataset.v125QuickAdd === "1") return;
    form.dataset.v125QuickAdd = "1";

    const card = form.closest(".card");
    if (card) card.classList.add("wl-quick-card");

    const titleEl = document.getElementById("wTitle");
    const catEl = document.getElementById("wCategory");
    const prioEl = document.getElementById("wPriority");
    const urlEl = document.getElementById("wUrl");
    const wayEl = document.getElementById("wWay");
    const notesEl = document.getElementById("wNotes");
    if (!titleEl || !catEl || !prioEl || !urlEl || !wayEl || !notesEl) return;

    titleEl.classList.add("wl-q-title");
    titleEl.placeholder = "Quick-add a task, dungeon goal, or guide to track...";
    catEl.classList.add("wl-q-cat");
    prioEl.classList.add("wl-q-prio");

    const urlField = urlEl.closest(".field");
    const wayField = wayEl.closest(".field");
    const notesField = notesEl.closest(".field");
    if (urlField) urlField.classList.remove("span-2");

    const quickRow = document.createElement("div");
    quickRow.className = "wl-quick-row";

    const toggleDetailsBtn = document.createElement("button");
    toggleDetailsBtn.type = "button";
    toggleDetailsBtn.className = "bar-btn";
    toggleDetailsBtn.id = "wlToggleDetailsBtn";
    toggleDetailsBtn.textContent = "+ URL / Notes";

    const submitBtn = document.createElement("button");
    submitBtn.type = "submit";
    submitBtn.className = "bar-btn green";
    submitBtn.textContent = "+ Add";

    quickRow.appendChild(titleEl);
    quickRow.appendChild(catEl);
    quickRow.appendChild(prioEl);
    quickRow.appendChild(toggleDetailsBtn);
    quickRow.appendChild(submitBtn);

    const drawer = document.createElement("div");
    drawer.className = "wl-details-drawer";
    drawer.id = "wlDetailsDrawer";
    if (urlField) drawer.appendChild(urlField);
    if (wayField) drawer.appendChild(wayField);
    if (notesField) drawer.appendChild(notesField);

    toggleDetailsBtn.onclick = () => {
      const open = drawer.classList.toggle("open");
      toggleDetailsBtn.textContent = open ? "▾ Hide Details" : "+ URL / Notes";
      if (open) urlEl.focus();
    };

    form.innerHTML = "";
    form.className = "wl-quick-form";
    form.appendChild(quickRow);
    form.appendChild(drawer);

    form.addEventListener("submit", () => {
      drawer.classList.remove("open");
      toggleDetailsBtn.textContent = "+ URL / Notes";
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Raid Prep Hub — Compact / Full Boss Card Density Toggle
  // ---------------------------------------------------------------------------
  function applyRaidCompactClass() {
    const grid = document.getElementById("bossGrid");
    if (grid) grid.classList.toggle("boss-compact-mode", raidCompactMode);
    const fullBtn = document.getElementById("raidDensityFull");
    const cmpBtn = document.getElementById("raidDensityCompact");
    if (fullBtn) fullBtn.classList.toggle("active", !raidCompactMode);
    if (cmpBtn) cmpBtn.classList.toggle("active", raidCompactMode);
  }

  function ensureRaidCompactToggle() {
    const filterTabs = document.getElementById("bossFilterTabs");
    if (!filterTabs || !filterTabs.parentElement) return;
    if (!document.getElementById("raidDensityToggle")) {
      const wrap = document.createElement("div");
      wrap.id = "raidDensityToggle";
      wrap.className = "pill-tabs compact";
      wrap.style.marginLeft = "6px";
      wrap.innerHTML = `
        <button type="button" class="pill-tab" id="raidDensityFull" title="Show full mechanics, trash notes & healer tips">Full</button>
        <button type="button" class="pill-tab" id="raidDensityCompact" title="Compact mid-raid view (Healer Tip + Watch Out + Notes)">Compact</button>
      `;
      filterTabs.insertAdjacentElement("afterend", wrap);
      document.getElementById("raidDensityFull").onclick = () => {
        raidCompactMode = false;
        try { localStorage.setItem("wowhub_raid_compact", "0"); } catch (_) {}
        applyRaidCompactClass();
      };
      document.getElementById("raidDensityCompact").onclick = () => {
        raidCompactMode = true;
        try { localStorage.setItem("wowhub_raid_compact", "1"); } catch (_) {}
        applyRaidCompactClass();
      };
    }
    applyRaidCompactClass();
  }


  // ---------------------------------------------------------------------------
  // 6B. Gear Planner — 2-Tier Compressed Endgame BiS Header (~220px Saved)
  // ---------------------------------------------------------------------------
  function compressGearListsHeader() {
    const mount = document.getElementById("gearListsPanelMount");
    if (!mount) return;
    const card = mount.querySelector(":scope > .card");
    if (!card || card.dataset.v125Compressed === "1") return;
    const topBar = card.querySelector(":scope > .card-head.gl-top-bar");
    const body = card.querySelector(":scope > .card-body");
    if (!topBar || !body) return;
    card.dataset.v125Compressed = "1";

    const sourcesStrip = body.querySelector(".gl-sources-strip");
    const hero = body.querySelector(".gl-hero");
    const filterBar = body.querySelector(".gl-filter-bar");
    const customSetTabs = body.querySelector(".gl-set-tabs");

    // Gather all action buttons from topBar, custom-set action row, and sourcesStrip
    const primaryRightBtns = [];
    const secondaryMenuBtns = [];

    const classifyBtn = (btn) => {
      if (!btn || btn.tagName !== "BUTTON") return;
      const oc = btn.getAttribute("onclick") || "";
      if (oc.includes("glPullAllVisibleSources") || oc.includes("glCloneSourceToCustomSet") || oc.includes("glAskGeminiAuditSet")) {
        btn.classList.remove("bar-btn");
        btn.classList.add("mini-btn");
        primaryRightBtns.push(btn);
      } else {
        secondaryMenuBtns.push(btn);
      }
    };

    // Pull All & Inspect/Add from sources strip header
    if (sourcesStrip) {
      const stripHead = sourcesStrip.querySelector(".gl-strip-head-row");
      if (stripHead) {
        stripHead.querySelectorAll("button").forEach(b => {
          if (b.classList.contains("pill-tab")) return;
          classifyBtn(b);
        });
      }
    }

    // Custom set actions (Clone, Duplicate, Missing -> Route, Discord, JSON, Rename, Delete)
    if (customSetTabs && customSetTabs.parentElement) {
      const row = customSetTabs.parentElement;
      [...row.children].forEach(ch => {
        if (ch === customSetTabs) return;
        ch.querySelectorAll("button").forEach(classifyBtn);
      });
    }

    // Top bar actions (+ New Set, Import Sheet / JSON, BiS Sources, Resolve IDs, Ask Gemini)
    topBar.querySelectorAll("button").forEach(classifyBtn);

    // If no Clone button exists (e.g. viewing a custom set), promote "+ New Set" into primary bar
    if (!primaryRightBtns.some(b => (b.getAttribute("onclick") || "").includes("glCloneSourceToCustomSet"))) {
      const newSetIdx = secondaryMenuBtns.findIndex(b => (b.getAttribute("onclick") || "").includes("glOpenNewSetModal"));
      if (newSetIdx !== -1) {
        const [nb] = secondaryMenuBtns.splice(newSetIdx, 1);
        nb.classList.remove("bar-btn");
        nb.classList.add("mini-btn");
        primaryRightBtns.unshift(nb);
      }
    }

    // Build Tier 1: Spec pills + Live Source chips + Custom Plans | Primary Actions + More dropdown
    const tier1 = document.createElement("div");
    tier1.className = "gl-compact-tier1";

    const t1Left = document.createElement("div");
    t1Left.className = "gl-tier1-left";

    if (sourcesStrip) {
      const specPills = sourcesStrip.querySelector(".pill-tabs");
      if (specPills) t1Left.appendChild(specPills);
      const srcRow = sourcesStrip.querySelector(".gl-sources-row");
      if (srcRow) t1Left.appendChild(srcRow);
    }
    if (customSetTabs && customSetTabs.querySelector("button.gl-set-tab")) {
      t1Left.appendChild(customSetTabs);
    }

    const t1Right = document.createElement("div");
    t1Right.className = "gl-tier1-right";
    primaryRightBtns.forEach(b => t1Right.appendChild(b));

    if (secondaryMenuBtns.length > 0) {
      const moreWrap = document.createElement("div");
      moreWrap.className = "gl-more-wrap";
      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "mini-btn";
      moreBtn.textContent = "More ▾";
      moreBtn.title = "Import, BiS Sources, Resolve IDs, Export & Set tools";
      const moreMenu = document.createElement("div");
      moreMenu.className = "gl-more-menu";
      moreMenu.id = "glCompactMoreMenu";

      secondaryMenuBtns.forEach(b => {
        b.addEventListener("click", () => moreMenu.classList.remove("open"));
        moreMenu.appendChild(b);
      });

      moreBtn.addEventListener("click", ev => {
        ev.stopPropagation();
        moreMenu.classList.toggle("open");
      });

      moreWrap.appendChild(moreBtn);
      moreWrap.appendChild(moreMenu);
      t1Right.appendChild(moreWrap);
    }

    tier1.appendChild(t1Left);
    tier1.appendChild(t1Right);

    // Build Tier 2: Inline Active Set Summary + Progress Bar + Filter Bar
    let tier2 = null;
    if (hero || filterBar) {
      tier2 = document.createElement("div");
      tier2.className = "gl-compact-tier2";

      if (hero) {
        const sumRow = document.createElement("div");
        sumRow.className = "gl-summary-inline";

        const sumLeft = document.createElement("div");
        sumLeft.className = "gl-summary-left";

        const heroTitle = hero.querySelector(".gl-hero-title");
        const heroDesc = hero.querySelector(".gl-hero-desc");
        const descText = heroDesc ? heroDesc.textContent.trim() : "";

        if (heroTitle) {
          [...heroTitle.children].forEach((ch, idx) => {
            if (idx === 0) {
              ch.className = "gl-summary-title";
              if (descText) ch.title = descText;
            }
            sumLeft.appendChild(ch);
          });
        }
        const srcChips = hero.querySelector(".gl-source-chips");
        if (srcChips) {
          // Drop the verbose "Still hunting (#1):" prefix label to save horizontal room
          const firstSpan = srcChips.querySelector(":scope > span:not(.gl-src-chip):not(.tag)");
          if (firstSpan) firstSpan.remove();
          sumLeft.appendChild(srcChips);
        }

        const sumRight = document.createElement("div");
        sumRight.className = "gl-summary-right";

        const progStrong = hero.querySelector(".gl-prog-row strong");
        const progTrack = hero.querySelector(".gl-prog-track");
        if (progStrong || progTrack) {
          const progWrap = document.createElement("div");
          progWrap.className = "gl-inline-prog";
          progWrap.title = "Equipped, bags & bank checked";
          if (progTrack) progWrap.appendChild(progTrack);
          if (progStrong) {
            const val = document.createElement("span");
            val.className = "gl-inline-prog-val";
            val.textContent = progStrong.textContent.trim();
            progWrap.appendChild(val);
          }
          sumRight.appendChild(progWrap);
        }

        sumRow.appendChild(sumLeft);
        sumRow.appendChild(sumRight);
        tier2.appendChild(sumRow);
      }

      if (filterBar) {
        tier2.appendChild(filterBar);
      }
    }

    // Replace bloated topBar + body with clean Tier 1 (+ Tier 2)
    card.insertBefore(tier1, topBar);
    if (tier2) card.insertBefore(tier2, topBar);
    topBar.remove();
    body.remove();
  }

  function installGearListsHeaderHook() {
    if (typeof window.renderGearListsTab === "function" && !window.renderGearListsTab._v125CompactHook) {
      const orig = window.renderGearListsTab;
      const wrapped = function () {
        const out = orig.apply(this, arguments);
        try { compressGearListsHeader(); } catch (_) {}
        return out;
      };
      wrapped._v125CompactHook = true;
      window.renderGearListsTab = wrapped;
    }
  }

  document.addEventListener("click", () => {
    const m = document.getElementById("glCompactMoreMenu");
    if (m) m.classList.remove("open");
  });

  // ---------------------------------------------------------------------------
  // 7. Boot
  // ---------------------------------------------------------------------------
  function bootPolish() {
    applySidebarSvgIcons();
    applyChromeSvgIcons();
    installPaperdollHook();
    installGearListsHeaderHook();
    compressGearListsHeader();
    enhanceWatchlistQuickAdd();
    ensureRaidCompactToggle();
    syncOmnibarContext();
    syncWclApiCollapse();

    loadItemCacheForIcons(false).then(() => {
      enhancePaperdollIconsAndSummary();
    });

    // Re-apply once dynamic modules finish mounting (e.g. nav-bags, nav-gearplanner)
    setTimeout(() => {
      applySidebarSvgIcons();
      applyChromeSvgIcons();
      installPaperdollHook();
    installGearListsHeaderHook();
    compressGearListsHeader();
      enhancePaperdollIconsAndSummary();
      syncOmnibarContext();
      syncWclApiCollapse();
      ensureRaidCompactToggle();
    }, 600);

    setTimeout(() => {
      applySidebarSvgIcons();
      syncOmnibarContext();
      syncWclApiCollapse();
    }, 1250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootPolish);
  } else {
    bootPolish();
  }
})();
