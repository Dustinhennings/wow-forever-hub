// ==============================================================================
// main/sim-runner.js — In-App Automated Offscreen MythicSim Runner
// ==============================================================================
const { BrowserWindow } = require("electron");

function createSimRunner({ SESSION_PARTITION, getMainWindow, cache }) {
  const { sleep, enrichRouteItemsForever } = cache;

let activeSimWindow = null;
let activeSimCancelled = false;

function emitSimProgress(stage, pct, detail = "") {
  try {
    const winRef = getMainWindow();
    if (winRef && !winRef.isDestroyed()) {
      winRef.webContents.send("sim:progress", {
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

  function cancelMythicSimAuto() {
    activeSimCancelled = true;
    if (activeSimWindow && !activeSimWindow.isDestroyed()) {
      try { activeSimWindow.destroy(); } catch (_) {}
    }
    activeSimWindow = null;
    return { ok: true };
  }

  return {
    runMythicSimAutoWindow,
    cancelMythicSimAuto
  };
}

module.exports = { createSimRunner };
