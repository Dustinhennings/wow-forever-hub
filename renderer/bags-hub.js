// ==============================================================================
// BagBrother Live Bags, Bank & Mail Viewer (v1.26.0)
// • Reads WTF\Account\<ACCOUNT>\SavedVariables\BagBrother.lua directly (4s watch)
// • Renders exact in-game Bagnon slot order with Wowhead icons, quality borders,
//   stack counts, enchant pip, BiS pip & native Wowhead Forever hover tooltips
// • Cross-character universal search (Bags + Bank + Mail across every alt!)
// • Visual filter dimming (All | Gear | BiS / Alts | Consumes & Mats | Keys)
// • Combined Bagnon Grid OR Split-by-Bag layout + Empty-Slot toggle
// • v1.26.0: Instant in-place DOM search/filter toggling (zero DOM teardown on
//   typing!) + persisted "Link Char" active-character auto-follow toggle
// ==============================================================================
(function () {
  let bbCharacters = [];
  let bbMtimeMs = 0;
  let bbLastError = "";
  let bbSelectedCharKey = "";
  let bbActiveBankTab = "all"; // "all" | "mail" | "<bagId>"
  let bbBagLayout = "combined"; // "combined" | "split"
  let bbShowEmpty = true;
  let bbSearchText = "";
  let bbFilterMode = "all"; // "all" | "gear" | "bis" | "consumes" | "keys"
  let bbResolvingIcons = false;
  let bbResolvedProgress = "";
  let bbBootLoaded = false;
  let bbWowheadRefreshTimer = null;
  let bbLinkActiveChar = true;

  try {
    const savedLink = localStorage.getItem("wowhub_bb_link_char");
    if (savedLink === "0") bbLinkActiveChar = false;
  } catch (_) {}

  const CLASS_COLORS = {
    PRIEST: "#f8fafc",
    WARRIOR: "#c79c6e",
    ROGUE: "#fff569",
    MAGE: "#69ccf0",
    WARLOCK: "#9482c9",
    DRUID: "#ff7d0a",
    PALADIN: "#f58cba",
    HUNTER: "#abd473",
    SHAMAN: "#0070de"
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatGoldCopper(copperRaw) {
    const total = Math.max(0, Math.floor(Number(copperRaw) || 0));
    const g = Math.floor(total / 10000);
    const s = Math.floor((total % 10000) / 100);
    const c = total % 100;
    const parts = [];
    if (g > 0) parts.push(`<span class="bb-g">${g.toLocaleString()}g</span>`);
    if (s > 0 || g > 0) parts.push(`<span class="bb-s">${String(s).padStart(g > 0 ? 2 : 1, "0")}s</span>`);
    parts.push(`<span class="bb-c">${String(c).padStart((g > 0 || s > 0) ? 2 : 1, "0")}c</span>`);
    return parts.join(" ");
  }

  function qualityBorderClass(q) {
    const n = Number(q);
    if (n === 0) return "q0";
    if (n === 1) return "q1";
    if (n === 2) return "q2";
    if (n === 3) return "q3";
    if (n === 4) return "q4";
    if (n === 5) return "q5";
    return "q-unknown";
  }

  function iconUrl(iconName) {
    if (!iconName) return "";
    const clean = String(iconName).trim().toLowerCase().replace(/\.jpg$/i, "");
    return clean ? `https://wow.zamimg.com/images/wow/icons/large/${encodeURIComponent(clean)}.jpg` : "";
  }

  function normNm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  window.bbGetAccountTotals = function () {
    if (!bbCharacters.length) return null;
    const totalCopper = bbCharacters.reduce((sum, c) => sum + (Number(c.money) || 0), 0);
    const byName = {};
    bbCharacters.forEach(c => {
      if (c && c.name) {
        const low = c.name.toLowerCase();
        byName[low] = c;
        const first = low.split(/\s+/)[0];
        if (first && !byName[first]) byName[first] = c;
      }
    });
    return {
      totalCopper,
      charCount: bbCharacters.length,
      mtimeMs: bbMtimeMs,
      characters: bbCharacters,
      byName
    };
  };

  function emitBagBrotherUpdated() {
    try {
      window.dispatchEvent(new CustomEvent("wowhub:bagbrother-updated", {
        detail: { count: bbCharacters.length, mtimeMs: bbMtimeMs }
      }));
    } catch (_) {}
  }

  function collectTrackedBisIndex() {
    const ids = new Set();
    const names = new Set();
    try {
      const byChar = (typeof state === "object" && state && state.gearListsByChar) || {};
      Object.values(byChar).forEach(bucket => {
        if (!bucket || typeof bucket !== "object") return;
        const addSlots = (slotsObj) => {
          if (!slotsObj || typeof slotsObj !== "object") return;
          Object.values(slotsObj).forEach(entry => {
            if (!entry || typeof entry !== "object") return;
            const cands = Array.isArray(entry.candidates) ? entry.candidates : [entry];
            cands.forEach(c => {
              if (!c) return;
              if (c.id) ids.add(Number(c.id));
              if (c.name) {
                const nn = normNm(c.name);
                if (nn) names.add(nn);
              }
            });
          });
        };
        (bucket.sets || []).forEach(s => addSlots(s && s.slots));
        (bucket.sources || []).forEach(src => addSlots(src && src.snapshot && src.snapshot.slots));
      });
    } catch (_) {}
    return { ids, names };
  }

  function isItemOnBis(item, bisIdx) {
    if (!item) return false;
    if (item.id && bisIdx.ids.has(Number(item.id))) return true;
    const nn = normNm(item.name);
    return !!(nn && bisIdx.names.has(nn));
  }

  function isEquippableMeta(item) {
    if (!item) return false;
    if (item.equipSlot && String(item.equipSlot).trim()) return true;
    if (item.enchantId) return true;
    return false;
  }

  function isKeyItem(item, containerKind) {
    if (containerKind === "keyring") return true;
    const nm = String((item && item.name) || "").toLowerCase();
    return /\b(key|skeleton key|scepter of celebras|drakefire amulet|seal of ascension|mallet of zul'farrak)\b/.test(nm);
  }

  function isConsumeOrMat(item) {
    if (!item || isEquippableMeta(item)) return false;
    const nm = String(item.name || "").toLowerCase();
    if (!nm) return (item.count || 1) > 1;
    return /\b(potion|elixir|flask|oil|rune|lotus|dreamfoil|silversage|plaguebloom|icecap|gromsblood|sungrass|blindweed|fadeleaf|ghost mushroom|arthas|stranglekelp|swiftthistle|cloth|leather|hide|ore|bar|essence|shard|dust|crystal|pearl|scroll|bandage|water|food|soup|steak|squid|dumpling|candle|powder|poison|vial|tea|juice|wine|bread|meat|fish|scale|sinew|acid|orb|sapphire|diamond|emerald|ruby)\b/.test(nm) || (item.count || 1) > 1;
  }

  function matchesSearchAndFilter(item, containerKind, bisIdx) {
    if (!item) return false;
    const q = bbSearchText.trim().toLowerCase();
    if (q) {
      const hay = `${item.name || ""} ${item.id || ""} ${item.equipSlot || ""} ${item.enchantText || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (bbFilterMode === "gear") return isEquippableMeta(item);
    if (bbFilterMode === "bis") return isItemOnBis(item, bisIdx);
    if (bbFilterMode === "consumes") return isConsumeOrMat(item);
    if (bbFilterMode === "keys") return isKeyItem(item, containerKind);
    return true;
  }

  function findBagCharForName(activeNmRaw) {
    if (!bbCharacters.length) return null;
    const activeNm = String(activeNmRaw || "").toLowerCase().trim();
    if (!activeNm) return null;
    const exact = bbCharacters.find(c => c.name.toLowerCase() === activeNm);
    if (exact) return exact;
    const firstTok = activeNm.split(/\s+/)[0];
    return bbCharacters.find(c => {
      const cn = c.name.toLowerCase();
      return cn === firstTok || cn.startsWith(firstTok + " ") || cn.includes(activeNm) || activeNm.includes(cn);
    }) || null;
  }

  function getSelectedCharacter() {
    if (!bbCharacters.length) return null;
    if (bbSelectedCharKey) {
      const found = bbCharacters.find(c => c.key === bbSelectedCharKey);
      if (found) return found;
    }
    const activeNm = (typeof state === "object" && state && state.character && state.character.name) || "";
    const matched = findBagCharForName(activeNm);
    if (matched) { bbSelectedCharKey = matched.key; return matched; }
    bbSelectedCharKey = bbCharacters[0].key;
    return bbCharacters[0];
  }

  function getInventoryTotals(ch) {
    if (!ch) return { used: 0, total: 0, free: 0, bankUsed: 0, bankTotal: 0 };
    let used = 0, total = 0;
    (ch.bags || []).forEach(b => {
      total += Number(b.size) || 0;
      used += (b.items || []).length;
    });
    let bankUsed = 0, bankTotal = 0;
    (ch.bankTabs || []).forEach(t => {
      bankTotal += Number(t.size) || 0;
      bankUsed += (t.items || []).length;
    });
    return { used, total, free: Math.max(0, total - used), bankUsed, bankTotal };
  }

  function updateSidebarBadge() {
    const badge = document.getElementById("badge-bags");
    if (!badge) return;
    const ch = getSelectedCharacter();
    if (!ch) { badge.textContent = "Bagnon"; return; }
    const t = getInventoryTotals(ch);
    badge.textContent = `${t.used}/${t.total}`;
  }

  // ---------------------------------------------------------------------------
  // Sidebar & Panel Mounting + Unified Router Registration
  // ---------------------------------------------------------------------------
  function ensureBagsMounted() {
    const navChar = document.getElementById("nav-character");
    if (!document.getElementById("nav-bags") && navChar && navChar.parentNode) {
      const btn = document.createElement("button");
      btn.className = "side-item";
      btn.id = "nav-bags";
      btn.setAttribute("onclick", "switchMode('bags')");
      btn.innerHTML = `<span class="side-item-left"><span>🎒</span><span class="side-item-label">Bags &amp; Bank</span></span><span class="side-badge" id="badge-bags">Bagnon</span>`;
      navChar.insertAdjacentElement("afterend", btn);
    }

    if (!document.getElementById("panel-bags")) {
      const mainStage = document.querySelector("main.main-stage");
      const panelChar = document.getElementById("panel-character");
      if (!mainStage) return;
      const sec = document.createElement("section");
      sec.className = "local-panel";
      sec.id = "panel-bags";
      sec.innerHTML = `<div class="panel-inner" id="bagsHubMount"></div>`;
      if (panelChar && panelChar.parentNode === mainStage) {
        panelChar.insertAdjacentElement("afterend", sec);
      } else {
        mainStage.appendChild(sec);
      }
    }
  }

  function onEnterBagsPanel() {
    ensureBagsMounted();
    if (!bbCharacters.length && !bbLastError) {
      syncBagBrotherUI(true);
    } else {
      renderBagsHub();
      resolveMissingIconsForChar(getSelectedCharacter(), false);
    }
  }

  function installSwitchModeHook() {
    ensureBagsMounted();
    if (window.HubRouter && typeof window.HubRouter.register === "function") {
      window.HubRouter.register("bags", {
        navId: "nav-bags",
        panelId: "panel-bags",
        onEnter: onEnterBagsPanel
      });
      return;
    }
    if (typeof window.switchMode !== "function" || window.switchMode._bagsHubHooked) return;
    const origSwitch = window.switchMode;
    const wrapped = function (mode) {
      ensureBagsMounted();
      const navEl = document.getElementById("nav-bags");
      const panel = document.getElementById("panel-bags");
      if (mode === "bags") {
        try {
          if (typeof state === "object" && state) state.activeMode = "bags";
          document.querySelectorAll(".side-item").forEach(el => el.classList.remove("active"));
          if (navEl) navEl.classList.add("active");
          document.querySelectorAll(".local-panel").forEach(el => el.classList.remove("active"));
          if (panel) panel.classList.add("active");
          const tabBar = document.getElementById("browserTabBar");
          if (tabBar) tabBar.style.display = "none";
          const webVp = document.getElementById("webViewport");
          if (webVp) webVp.style.display = "none";
          if (window.wowHub && typeof window.wowHub.setWebVisible === "function") {
            window.wowHub.setWebVisible(false);
          }
          onEnterBagsPanel();
          return;
        } catch (_) {}
      }
      if (navEl) navEl.classList.remove("active");
      if (panel) panel.classList.remove("active");
      return origSwitch.apply(this, arguments);
    };
    wrapped._bagsHubHooked = true;
    window.switchMode = wrapped;
  }

  // ---------------------------------------------------------------------------
  // Sync & Progressive Background Icon/Name Resolution
  // ---------------------------------------------------------------------------
  async function syncBagBrotherUI(silent = false) {
    if (!window.wowHub || typeof window.wowHub.readBagBrother !== "function") {
      bbLastError = "BagBrother IPC unavailable — restart app after applying Patch ZIP.";
      renderBagsHub();
      return;
    }
    const wowDir = (typeof state === "object" && state && state.wowForeverDir) || "";
    try {
      const res = await window.wowHub.readBagBrother(wowDir);
      if (res && res.ok && Array.isArray(res.characters)) {
        bbCharacters = res.characters;
        bbMtimeMs = Number(res.mtimeMs) || Date.now();
        bbLastError = "";
        updateSidebarBadge();
        emitBagBrotherUpdated();
        renderBagsHub();
        if (!silent && typeof showToast === "function") {
          showToast(`🎒 Synced BagBrother: ${bbCharacters.length} character(s) loaded!`);
        }
        resolveMissingIconsForChar(getSelectedCharacter(), false);
      } else {
        bbLastError = (res && res.error) || "Could not read BagBrother.lua.";
        renderBagsHub();
        if (!silent && typeof showToast === "function") showToast(bbLastError);
      }
    } catch (err) {
      bbLastError = err.message || String(err);
      renderBagsHub();
    }
  }

  function applyResolvedMapToAllChars(resultsMap) {
    if (!resultsMap || typeof resultsMap !== "object") return 0;
    let updated = 0;
    function patchItem(it) {
      if (!it || !it.id) return;
      const info = resultsMap[`${it.id}:${it.enchantId || ""}`] || resultsMap[String(it.id)];
      if (!info || !info.name) return;
      let hit = false;
      if (!it.name && info.name) { it.name = info.name; hit = true; }
      if (!it.icon && info.icon) { it.icon = info.icon; hit = true; }
      if (it.quality == null && info.quality != null) { it.quality = info.quality; hit = true; }
      if (!it.ilvl && info.ilvl) { it.ilvl = info.ilvl; hit = true; }
      if (!it.equipSlot && info.slot) { it.equipSlot = info.slot; hit = true; }
      if (it.enchantId && !it.enchantText && info.enchantText) { it.enchantText = info.enchantText; hit = true; }
      if (hit) updated++;
    }
    bbCharacters.forEach(ch => {
      (ch.bags || []).forEach(b => {
        if (b.linkId && !b.icon && resultsMap[String(b.linkId)] && resultsMap[String(b.linkId)].icon) {
          b.icon = resultsMap[String(b.linkId)].icon;
          if (resultsMap[String(b.linkId)].name && b.bagId !== 0) b.name = resultsMap[String(b.linkId)].name;
        }
        (b.items || []).forEach(patchItem);
      });
      if (ch.keyring) (ch.keyring.items || []).forEach(patchItem);
      (ch.bankTabs || []).forEach(t => (t.items || []).forEach(patchItem));
      (ch.mail || []).forEach(patchItem);
      (ch.equip || []).forEach(patchItem);
    });
    return updated;
  }

  async function resolveMissingIconsForChar(ch, resolveAllChars = false) {
    if (bbResolvingIcons || !window.wowHub || typeof window.wowHub.resolveItems !== "function") return;
    const targets = resolveAllChars ? bbCharacters : (ch ? [ch] : []);
    const seen = new Set();
    const queue = [];

    function enqueue(id, enchantId) {
      const nId = Number(id);
      if (!nId) return;
      const k = `${nId}:${enchantId || ""}`;
      if (seen.has(k)) return;
      seen.add(k);
      queue.push({ id: nId, enchantId: enchantId || "" });
    }

    targets.forEach(c => {
      (c.bags || []).forEach(b => {
        if (b.linkId && !b.icon) enqueue(b.linkId, "");
        (b.items || []).forEach(it => { if (!it.icon || !it.name) enqueue(it.id, it.enchantId); });
      });
      if (c.keyring) (c.keyring.items || []).forEach(it => { if (!it.icon || !it.name) enqueue(it.id, it.enchantId); });
      (c.bankTabs || []).forEach(t => {
        (t.items || []).forEach(it => { if (!it.icon || !it.name) enqueue(it.id, it.enchantId); });
      });
      (c.mail || []).forEach(it => { if (!it.icon || !it.name) enqueue(it.id, it.enchantId); });
    });

    if (!queue.length) return;
    bbResolvingIcons = true;
    const BATCH = 28;
    try {
      for (let i = 0; i < queue.length; i += BATCH) {
        const slice = queue.slice(i, i + BATCH);
        bbResolvedProgress = `${Math.min(i + slice.length, queue.length)}/${queue.length}`;
        renderBagsHub();
        const res = await window.wowHub.resolveItems(slice, false);
        if (res && res.ok && res.results) {
          applyResolvedMapToAllChars(res.results);
        }
      }
    } catch (_) {
    } finally {
      bbResolvingIcons = false;
      bbResolvedProgress = "";
      renderBagsHub();
    }
  }

  // ---------------------------------------------------------------------------
  // Cross-Character Search Summary + In-Place DOM Filter Engine (0ms!)
  // ---------------------------------------------------------------------------
  function computeCrossCharSearchMatches(bisIdx) {
    const q = bbSearchText.trim().toLowerCase();
    if (!q && bbFilterMode === "all") return [];
    const out = [];
    bbCharacters.forEach(ch => {
      let bagQty = 0, bankQty = 0, mailQty = 0, keyQty = 0;
      (ch.bags || []).forEach(b => {
        (b.items || []).forEach(it => {
          if (matchesSearchAndFilter(it, "bags", bisIdx)) bagQty += (it.count || 1);
        });
      });
      if (ch.keyring) {
        (ch.keyring.items || []).forEach(it => {
          if (matchesSearchAndFilter(it, "keyring", bisIdx)) keyQty += (it.count || 1);
        });
      }
      (ch.bankTabs || []).forEach(t => {
        (t.items || []).forEach(it => {
          if (matchesSearchAndFilter(it, "bank", bisIdx)) bankQty += (it.count || 1);
        });
      });
      (ch.mail || []).forEach(it => {
        if (matchesSearchAndFilter(it, "mail", bisIdx)) mailQty += (it.count || 1);
      });
      const total = bagQty + bankQty + mailQty + keyQty;
      if (total > 0) out.push({ ch, total, bagQty, bankQty, mailQty, keyQty });
    });
    return out;
  }

  function buildCrossBarInnerHtml(ch, bisIdx) {
    const hasActiveFilter = !!(bbSearchText.trim() || bbFilterMode !== "all");
    if (!hasActiveFilter) return "";
    const crossMatches = computeCrossCharSearchMatches(bisIdx);
    return `
      <div class="bb-cross-bar">
        <span style="font-size:11.5px;color:var(--muted);font-weight:700;">Account Matches:</span>
        ${crossMatches.length
          ? crossMatches.map(m => {
              const parts = [];
              if (m.bagQty) parts.push(`Bags: ${m.bagQty}`);
              if (m.bankQty) parts.push(`Bank: ${m.bankQty}`);
              if (m.mailQty) parts.push(`Mail: ${m.mailQty}`);
              if (m.keyQty) parts.push(`Keys: ${m.keyQty}`);
              const clsColor = CLASS_COLORS[String(m.ch.className || "").toUpperCase()] || "#fff";
              return `<button type="button" class="bb-match-chip ${ch && m.ch.key === ch.key ? "active" : ""}" onclick="bbSelectChar('${esc(m.ch.key)}')"><strong style="color:${clsColor};">${esc(m.ch.name)}</strong>: <span style="color:var(--gold);font-weight:800;">${m.total}</span> <span style="color:var(--muted);">(${parts.join(", ")})</span></button>`;
            }).join("")
          : `<span style="font-size:11.8px;color:#fca5a5;">No matching items found across any character.</span>`}
      </div>
    `;
  }

  function applyInPlaceFilterAndSearch() {
    const mount = document.getElementById("bagsHubMount");
    if (!mount) return;
    const q = bbSearchText.trim().toLowerCase();
    const hasActiveFilter = !!(q || bbFilterMode !== "all");

    // 1. Toggle .match / .dimmed on existing slot DOM elements in O(n) with zero reflow rebuild
    mount.querySelectorAll(".bb-slot.filled").forEach(el => {
      if (!hasActiveFilter) {
        el.classList.remove("match", "dimmed");
        return;
      }
      let ok = true;
      if (q) {
        const hay = el.getAttribute("data-bb-hay") || "";
        if (!hay.includes(q)) ok = false;
      }
      if (ok && bbFilterMode === "gear") ok = el.getAttribute("data-bb-gear") === "1";
      else if (ok && bbFilterMode === "bis") ok = el.getAttribute("data-bb-bis") === "1";
      else if (ok && bbFilterMode === "consumes") ok = el.getAttribute("data-bb-cons") === "1";
      else if (ok && bbFilterMode === "keys") ok = el.getAttribute("data-bb-keyitem") === "1";

      el.classList.toggle("match", ok);
      el.classList.toggle("dimmed", !ok);
    });

    // 2. Sync active filter pill state in place
    mount.querySelectorAll("#bbFilterTabs .pill-tab").forEach(btn => {
      const f = btn.getAttribute("data-bb-filter") || "all";
      btn.classList.toggle("active", f === bbFilterMode);
    });

    // 3. Update ONLY the cross-character match summary strip
    const crossMount = document.getElementById("bbCrossBarMount");
    if (crossMount) {
      crossMount.innerHTML = buildCrossBarInnerHtml(getSelectedCharacter(), collectTrackedBisIndex());
    }
  }

  // ---------------------------------------------------------------------------
  // Slot Cell & Grid Renderers
  // ---------------------------------------------------------------------------
  function renderSlotCell(item, containerKind, bisIdx, hasActiveFilter) {
    if (!item) {
      return `<div class="bb-slot empty"></div>`;
    }
    const matched = !hasActiveFilter || matchesSearchAndFilter(item, containerKind, bisIdx);
    const dimCls = hasActiveFilter ? (matched ? "match" : "dimmed") : "";
    const qCls = qualityBorderClass(item.quality);
    const url = `https://www.wowhead.com/forever/item=${item.id}`;
    const imgSrc = iconUrl(item.icon);
    const isBis = isItemOnBis(item, bisIdx);
    const isGear = isEquippableMeta(item);
    const isCons = isConsumeOrMat(item);
    const isKey = isKeyItem(item, containerKind);
    const hay = `${item.name || ""} ${item.id || ""} ${item.equipSlot || ""} ${item.enchantText || ""}`.toLowerCase();
    const whAttr = `item=${item.id}&domain=forever${item.enchantId ? "&ench=" + encodeURIComponent(item.enchantId) : ""}`;

    return `
      <a class="bb-slot filled ${qCls} ${dimCls}" href="${esc(url)}" data-wowhead="${esc(whAttr)}" data-wh-icon-size="0" data-wh-rename-link="false" data-bb-hay="${esc(hay)}" data-bb-gear="${isGear ? "1" : "0"}" data-bb-bis="${isBis ? "1" : "0"}" data-bb-cons="${isCons ? "1" : "0"}" data-bb-keyitem="${isKey ? "1" : "0"}" onclick="event.preventDefault(); openSite('${esc(url)}')">
        ${imgSrc
          ? `<img class="bb-icon-img" src="${esc(imgSrc)}" alt="" loading="lazy" />`
          : `<span class="bb-icon-fallback">${esc((item.name || "#" + item.id).slice(0, 3))}</span>`}
        ${item.count > 1 ? `<span class="bb-stack">${item.count}</span>` : ""}
        ${item.enchantId ? `<span class="bb-ench-pip">E</span>` : ""}
        ${isBis ? `<span class="bb-bis-pip">★</span>` : ""}
      </a>
    `;
  }

  function renderBagGrid(bagObj, containerKind, bisIdx, hasActiveFilter) {
    const slotMap = new Map();
    (bagObj.items || []).forEach(it => slotMap.set(Number(it.slot), it));
    const size = Math.max(Number(bagObj.size) || 0, (bagObj.items || []).reduce((m, it) => Math.max(m, Number(it.slot) || 0), 0));
    const cells = [];
    for (let s = 1; s <= size; s++) {
      const it = slotMap.get(s) || null;
      if (!it && !bbShowEmpty) continue;
      cells.push(renderSlotCell(it, containerKind, bisIdx, hasActiveFilter));
    }
    if (!cells.length) return `<div class="bb-empty-mini">Empty</div>`;
    return `<div class="bb-grid">${cells.join("")}</div>`;
  }

  function renderInventoryPane(ch, bisIdx, hasActiveFilter) {
    const totals = getInventoryTotals(ch);
    const bagStripHtml = (ch.bags || []).map(b => {
      const bIcon = b.bagId === 0 ? "inv_misc_bag_08" : (b.icon || "inv_misc_bag_07");
      return `
        <div class="bb-bag-pill" title="${esc(b.name)} (${(b.items || []).length}/${b.size})">
          <img src="${esc(iconUrl(bIcon))}" alt="" />
          <span>${b.bagId === 0 ? "Pack" : `B${b.bagId}`}</span>
          <strong>${(b.items || []).length}/${b.size}</strong>
        </div>
      `;
    }).join("");

    let bodyHtml = "";
    if (bbBagLayout === "split") {
      bodyHtml = (ch.bags || []).map(b => `
        <div class="bb-sub-block">
          <div class="bb-sub-head">
            <span>${esc(b.name)}</span>
            <span class="bb-sub-cnt">${(b.items || []).length} / ${b.size}</span>
          </div>
          ${renderBagGrid(b, "bags", bisIdx, hasActiveFilter)}
        </div>
      `).join("");
    } else {
      const allCells = [];
      (ch.bags || []).forEach(b => {
        const slotMap = new Map();
        (b.items || []).forEach(it => slotMap.set(Number(it.slot), it));
        for (let s = 1; s <= (Number(b.size) || 0); s++) {
          const it = slotMap.get(s) || null;
          if (!it && !bbShowEmpty) continue;
          allCells.push(renderSlotCell(it, "bags", bisIdx, hasActiveFilter));
        }
      });
      bodyHtml = allCells.length
        ? `<div class="bb-grid">${allCells.join("")}</div>`
        : `<div class="bb-empty-mini">Inventory is empty.</div>`;
    }

    let keyringHtml = "";
    if (ch.keyring && (ch.keyring.items || []).length > 0) {
      const krCells = ch.keyring.items.map(it => renderSlotCell(it, "keyring", bisIdx, hasActiveFilter)).join("");
      keyringHtml = `
        <div class="bb-sub-block" style="margin-top:10px;">
          <div class="bb-sub-head">
            <span>🗝️ Keyring</span>
            <span class="bb-sub-cnt">${ch.keyring.items.length} keys</span>
          </div>
          <div class="bb-grid">${krCells}</div>
        </div>
      `;
    }

    return `
      <div class="card bb-pane-card">
        <div class="card-head">
          <h2>🎒 ${esc(ch.name)}'s Inventory <span class="tag green">${totals.free} free</span></h2>
          <div style="display:flex;gap:5px;align-items:center;">
            <span style="font-size:11.5px;color:var(--muted);">${totals.used}/${totals.total}</span>
            <span class="bb-money-pill">${formatGoldCopper(ch.money)}</span>
          </div>
        </div>
        <div class="card-body">
          <div class="bb-bag-strip">${bagStripHtml}</div>
          ${bodyHtml}
          ${keyringHtml}
        </div>
      </div>
    `;
  }

  function renderBankPane(ch, bisIdx, hasActiveFilter) {
    const totals = getInventoryTotals(ch);
    const tabs = ch.bankTabs || [];
    const mailItems = ch.mail || [];

    const tabBtns = [
      `<button type="button" class="pill-tab ${bbActiveBankTab === "all" ? "active accent" : ""}" onclick="bbSelectBankTab('all')">All Bank (${totals.bankUsed}/${totals.bankTotal})</button>`,
      ...tabs.map(t => `<button type="button" class="pill-tab ${bbActiveBankTab === String(t.bagId) ? "active gold" : ""}" onclick="bbSelectBankTab('${t.bagId}')">${esc(t.name)} (${(t.items || []).length}/${t.size})</button>`),
      `<button type="button" class="pill-tab ${bbActiveBankTab === "mail" ? "active shadow" : ""}" onclick="bbSelectBankTab('mail')">📬 Mail (${mailItems.length})</button>`
    ].join("");

    let bodyHtml = "";
    if (bbActiveBankTab === "mail") {
      if (!mailItems.length) {
        bodyHtml = `<div class="bb-empty-mini">No cached mailbox items for ${esc(ch.name)}.</div>`;
      } else {
        bodyHtml = `<div class="bb-grid">${mailItems.map(it => renderSlotCell(it, "mail", bisIdx, hasActiveFilter)).join("")}</div>`;
      }
    } else if (bbActiveBankTab === "all") {
      if (!tabs.length) {
        bodyHtml = `<div class="bb-empty-mini">No bank tabs cached for ${esc(ch.name)} yet — visit a Banker in-game once and /reload.</div>`;
      } else if (bbBagLayout === "split") {
        bodyHtml = tabs.map(t => `
          <div class="bb-sub-block">
            <div class="bb-sub-head">
              <span>🏦 ${esc(t.name)}</span>
              <span class="bb-sub-cnt">${(t.items || []).length} / ${t.size}</span>
            </div>
            ${renderBagGrid(t, "bank", bisIdx, hasActiveFilter)}
          </div>
        `).join("");
      } else {
        const allCells = [];
        tabs.forEach(t => {
          const slotMap = new Map();
          (t.items || []).forEach(it => slotMap.set(Number(it.slot), it));
          for (let s = 1; s <= (Number(t.size) || 0); s++) {
            const it = slotMap.get(s) || null;
            if (!it && !bbShowEmpty) continue;
            allCells.push(renderSlotCell(it, "bank", bisIdx, hasActiveFilter));
          }
        });
        bodyHtml = allCells.length
          ? `<div class="bb-grid">${allCells.join("")}</div>`
          : `<div class="bb-empty-mini">Bank is empty.</div>`;
      }
    } else {
      const picked = tabs.find(t => String(t.bagId) === bbActiveBankTab) || tabs[0];
      bodyHtml = picked ? renderBagGrid(picked, "bank", bisIdx, hasActiveFilter) : `<div class="bb-empty-mini">Tab not found.</div>`;
    }

    const bankFree = Math.max(0, totals.bankTotal - totals.bankUsed);
    return `
      <div class="card bb-pane-card">
        <div class="card-head">
          <h2>🏦 ${esc(ch.name)}'s Bank &amp; Mail <span class="tag accent">${bankFree} bank free</span></h2>
          <span style="font-size:11.5px;color:var(--muted);">${tabs.length} tab${tabs.length === 1 ? "" : "s"} · ${totals.bankUsed}/${totals.bankTotal}</span>
        </div>
        <div class="card-body">
          <div class="pill-tabs compact" style="margin-bottom:10px;flex-wrap:wrap;">${tabBtns}</div>
          ${bodyHtml}
        </div>
      </div>
    `;
  }

  function scheduleWowheadRefresh() {
    clearTimeout(bbWowheadRefreshTimer);
    bbWowheadRefreshTimer = setTimeout(() => {
      try {
        if (window.$WowheadPower && typeof window.$WowheadPower.refreshLinks === "function") {
          window.$WowheadPower.refreshLinks();
        }
      } catch (_) {}
    }, 180);
  }

  function renderBagsHub() {
    ensureBagsMounted();
    updateSidebarBadge();
    const mount = document.getElementById("bagsHubMount");
    if (!mount) return;

    if (!bbCharacters.length) {
      mount.innerHTML = `
        <div class="card">
          <div class="card-head">
            <h2>🎒 Live Bags &amp; Bank (BagBrother / Bagnon)</h2>
            <button type="button" class="bar-btn green" onclick="bbSyncNow()">↻ Sync BagBrother.lua</button>
          </div>
          <div class="card-body" style="text-align:center;padding:28px 18px;">
            <div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:6px;">${bbLastError ? "Could not load BagBrother.lua yet" : "Loading BagBrother inventory..."}</div>
            <div style="font-size:12px;color:var(--muted);max-width:520px;margin:0 auto 14px;line-height:1.5;">${esc(bbLastError || "Point the Hub to your WoW _forever_ folder via 🧩 Addon so it can read SavedVariables\\BagBrother.lua automatically every 4 seconds.")}</div>
            <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
              <button type="button" class="bar-btn green" onclick="bbSyncNow()">↻ Read BagBrother.lua</button>
              <button type="button" class="bar-btn accent" onclick="if(typeof openAddonSyncModal==='function') openAddonSyncModal()">🧩 Check WoW Folder</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const ch = getSelectedCharacter();
    const bisIdx = collectTrackedBisIndex();
    const hasActiveFilter = !!(bbSearchText.trim() || bbFilterMode !== "all");
    const totalAccountCopper = bbCharacters.reduce((sum, c) => sum + (Number(c.money) || 0), 0);
    const syncedStr = bbMtimeMs ? new Date(bbMtimeMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

    const charPillsHtml = bbCharacters.map(c => {
      const isAct = ch && c.key === ch.key;
      const clsColor = CLASS_COLORS[String(c.className || "").toUpperCase()] || "#e6ebf5";
      return `
        <button type="button" class="bb-char-pill ${isAct ? "active" : ""}" onclick="bbSelectChar('${esc(c.key)}')">
          <span class="bb-char-name" style="color:${clsColor};">${esc(c.name)}</span>
          <span class="bb-char-meta">Lv${c.level} · ${Math.floor((c.money || 0) / 10000)}g</span>
        </button>
      `;
    }).join("");

    mount.innerHTML = `
      <div class="card">
        <div class="card-head bb-top-head">
          <h2>🎒 Live Bags &amp; Bank <span class="tag accent">BagBrother Auto-Sync${syncedStr ? " · " + esc(syncedStr) : ""}</span></h2>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
            <span class="bb-acct-gold" title="Combined gold across all BagBrother characters">Account Gold: ${formatGoldCopper(totalAccountCopper)}</span>
            <button type="button" class="mini-btn ${bbLinkActiveChar ? "accent" : ""}" onclick="bbToggleLinkActiveChar()" title="Auto-follow the sidebar Active Character when switching alts">${bbLinkActiveChar ? "🔗 Link Char: ON" : "Link Char: OFF"}</button>
            <button type="button" class="bar-btn" onclick="bbLoadAllIcons()" ${bbResolvingIcons ? "disabled" : ""} title="Fetch missing Wowhead Forever icons & names across all characters">${bbResolvingIcons ? `⏳ Icons ${esc(bbResolvedProgress)}` : "🎨 Load All Icons"}</button>
            <button type="button" class="bar-btn green" onclick="bbSyncNow()">↻ Sync Now</button>
          </div>
        </div>
        <div class="card-body">
          <div class="bb-char-row">${charPillsHtml}</div>

          <div class="bb-controls-row">
            <input type="text" id="bbSearchInput" class="bb-search-input" value="${esc(bbSearchText)}" placeholder="🔍 Search Bags, Bank & Mail across ALL characters (item name, slot, or ID)..." oninput="bbSetSearch(this.value)" />
            <div class="pill-tabs compact" id="bbFilterTabs">
              <button type="button" data-bb-filter="all" class="pill-tab ${bbFilterMode === "all" ? "active" : ""}" onclick="bbSetFilter('all')">All</button>
              <button type="button" data-bb-filter="gear" class="pill-tab ${bbFilterMode === "gear" ? "active accent" : ""}" onclick="bbSetFilter('gear')">🛡️ Gear</button>
              <button type="button" data-bb-filter="bis" class="pill-tab ${bbFilterMode === "bis" ? "active gold" : ""}" onclick="bbSetFilter('bis')">🏆 BiS / Alts</button>
              <button type="button" data-bb-filter="consumes" class="pill-tab ${bbFilterMode === "consumes" ? "active green" : ""}" onclick="bbSetFilter('consumes')">🧪 Consumes &amp; Mats</button>
              <button type="button" data-bb-filter="keys" class="pill-tab ${bbFilterMode === "keys" ? "active shadow" : ""}" onclick="bbSetFilter('keys')">🗝️ Keys</button>
            </div>
            <div class="bb-layout-toggles">
              <button type="button" class="mini-btn ${bbBagLayout === "combined" ? "accent" : ""}" onclick="bbSetLayout('combined')" title="Single unified grid like Bagnon">Combined</button>
              <button type="button" class="mini-btn ${bbBagLayout === "split" ? "accent" : ""}" onclick="bbSetLayout('split')" title="Separate grid per bag & bank tab">Split Bags</button>
              <button type="button" class="mini-btn ${bbShowEmpty ? "gold" : ""}" onclick="bbToggleEmpty()" title="Show or hide empty bag/bank slots">${bbShowEmpty ? "Empty: ON" : "Empty: OFF"}</button>
            </div>
          </div>

          <div id="bbCrossBarMount">${buildCrossBarInnerHtml(ch, bisIdx)}</div>
        </div>
      </div>

      <div class="bb-dual-grid">
        ${renderInventoryPane(ch, bisIdx, hasActiveFilter)}
        ${renderBankPane(ch, bisIdx, hasActiveFilter)}
      </div>
    `;

    scheduleWowheadRefresh();
  }

  // ---------------------------------------------------------------------------
  // Global Window Actions
  // ---------------------------------------------------------------------------
  window.bbSyncNow = () => syncBagBrotherUI(false);
  window.bbLoadAllIcons = () => resolveMissingIconsForChar(null, true);
  window.bbToggleLinkActiveChar = () => {
    bbLinkActiveChar = !bbLinkActiveChar;
    try { localStorage.setItem("wowhub_bb_link_char", bbLinkActiveChar ? "1" : "0"); } catch (_) {}
    if (bbLinkActiveChar) {
      const activeNm = (typeof state === "object" && state && state.character && state.character.name) || "";
      const matched = findBagCharForName(activeNm);
      if (matched) { bbSelectedCharKey = matched.key; bbActiveBankTab = "all"; }
    }
    renderBagsHub();
  };
  window.bbSelectChar = (key) => {
    bbSelectedCharKey = key;
    bbActiveBankTab = "all";
    renderBagsHub();
    resolveMissingIconsForChar(getSelectedCharacter(), false);
  };
  window.bbSelectBankTab = (tab) => { bbActiveBankTab = String(tab || "all"); renderBagsHub(); };
  window.bbSetLayout = (l) => { bbBagLayout = l === "split" ? "split" : "combined"; renderBagsHub(); };
  window.bbToggleEmpty = () => { bbShowEmpty = !bbShowEmpty; renderBagsHub(); };
  window.bbSetFilter = (f) => {
    bbFilterMode = f || "all";
    if (document.querySelector("#bagsHubMount .bb-slot.filled")) {
      applyInPlaceFilterAndSearch();
    } else {
      renderBagsHub();
    }
  };
  window.bbSetSearch = (val) => {
    bbSearchText = val || "";
    if (document.querySelector("#bagsHubMount .bb-slot.filled")) {
      applyInPlaceFilterAndSearch();
    } else {
      renderBagsHub();
    }
  };

  window.addEventListener("wowhub:character-changed", ev => {
    if (!bbLinkActiveChar || !bbCharacters.length) return;
    const nm = (ev && ev.detail && ev.detail.name) || (typeof state === "object" && state && state.character && state.character.name) || "";
    const matched = findBagCharForName(nm);
    if (matched && matched.key !== bbSelectedCharKey) {
      bbSelectedCharKey = matched.key;
      bbActiveBankTab = "all";
      updateSidebarBadge();
      const panel = document.getElementById("panel-bags");
      if (panel && panel.classList.contains("active")) {
        renderBagsHub();
        resolveMissingIconsForChar(matched, false);
      }
    }
  });

  function boot() {
    ensureBagsMounted();
    installSwitchModeHook();

    if (window.wowHub && typeof window.wowHub.onBagBrotherData === "function") {
      window.wowHub.onBagBrotherData((payload) => {
        if (payload && payload.ok && Array.isArray(payload.characters)) {
          bbCharacters = payload.characters;
          bbMtimeMs = Number(payload.mtimeMs) || Date.now();
          bbLastError = "";
          updateSidebarBadge();
          emitBagBrotherUpdated();
          const panel = document.getElementById("panel-bags");
          if (panel && panel.classList.contains("active")) {
            renderBagsHub();
            resolveMissingIconsForChar(getSelectedCharacter(), false);
          }
        }
      });
    }

    setTimeout(() => {
      ensureBagsMounted();
      installSwitchModeHook();
      if (!bbBootLoaded) {
        bbBootLoaded = true;
        syncBagBrotherUI(true);
      }
    }, 850);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
