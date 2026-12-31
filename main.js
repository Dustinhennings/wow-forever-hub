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
const wclApi = require("./wcl-api");
const { createCacheModule } = require("./main/cache");
const { createHotfixEngine } = require("./main/hotfix-engine");
const { createBisScraper } = require("./main/bis-scraper");
const { createSimRunner } = require("./main/sim-runner");
const { createWowSync } = require("./main/wow-sync");
const { createPatcher } = require("./main/patcher");

const APP_VERSION = "1.27.0";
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
// Modular Core Services (main/*)
// ==============================================================================
const getMainWindow = () => mainWindow;
const setViewsSuspendedState = (suspended) => {
  viewsSuspended = !!suspended;
  applyViewBounds();
};

const cacheMod = createCacheModule({
  SAVE_FILE,
  BACKUP_FILE,
  ITEM_CACHE_FILE,
  SESSION_PARTITION,
  ITEM_CACHE_TTL_MS
});
const { sleep } = cacheMod;

const hotfixMod = createHotfixEngine({
  BUNDLED_RAID_GUIDES_FILE,
  CUSTOM_RAID_GUIDES_FILE,
  CUSTOM_RAID_GUIDES_BACKUP_FILE,
  cache: cacheMod
});

const bisMod = createBisScraper({
  SESSION_PARTITION,
  cache: cacheMod,
  hotfix: hotfixMod
});

const simMod = createSimRunner({
  SESSION_PARTITION,
  getMainWindow,
  cache: cacheMod
});

const wowSyncMod = createWowSync({
  APP_DIR,
  getMainWindow,
  cache: cacheMod
});

const patcherMod = createPatcher({
  APP_DIR,
  getMainWindow,
  setViewsSuspended: setViewsSuspendedState
});

async function checkAllUpdates(opts = {}) {
  const wowDir = (opts && opts.wowDir) || "";
  const trackedSources = (opts && Array.isArray(opts.trackedSources)) ? opts.trackedSources : [];
  const [hotfixes, bis, trackedBis] = await Promise.all([
    hotfixMod.checkLatestRaidHotfixes().catch(e => ({ ok: false, error: e.message || String(e), sources: [] })),
    hotfixMod.checkMythicSimBisStamp().catch(e => ({ ok: false, error: e.message || String(e), url: "https://mythicsim.com/wow-forever/bis" })),
    trackedSources.length
      ? bisMod.checkTrackedBisSources(trackedSources).catch(() => ({ ok: false, results: [] }))
      : Promise.resolve({ ok: true, results: [] })
  ]);
  const addon = wowSyncMod.getCompanionAddonStatus(wowDir);
  const cache = cacheMod.getItemCacheInfo();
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
// IPC Handlers (1:1 Compatible with preload.js)
// ==============================================================================
ipcMain.handle("app:info", () => ({
  version: APP_VERSION,
  dir: APP_DIR,
  addonVersion: wowSyncMod.readTocVersion(path.join(APP_DIR, "addon", "WoWForeverHubSync", "WoWForeverHubSync.toc"))
}));
ipcMain.handle("app:apply-patch", () => patcherMod.handleApplyPatchZip());
ipcMain.handle("app:relaunch", () => {
  cacheMod.flushItemCacheNow();
  app.relaunch();
  app.exit(0);
});

ipcMain.handle("state:load", () => cacheMod.readSaveFile());
ipcMain.handle("state:save", (_e, data) => ({ ok: true, savedAt: cacheMod.writeSaveFile(data) }));
ipcMain.handle("items:resolve-batch", (_e, entries, forceRefresh) => cacheMod.resolveItemBatch(entries, !!forceRefresh));
ipcMain.handle("items:get-cached", (_e, itemId, enchantId, fetchIfMissing) => cacheMod.getCachedItemEntry(itemId, enchantId, fetchIfMissing !== false));
ipcMain.handle("items:get-cache-info", () => cacheMod.getItemCacheInfo());
ipcMain.handle("items:invalidate-stale", (_e, reason, hotfixDate) => cacheMod.invalidateItemCacheEntries(reason, hotfixDate));
ipcMain.handle("items:refresh-cache-all", (_e, opts) => cacheMod.refreshAllCachedItems(opts || {}));
ipcMain.handle("items:learn-enchants", (_e, enchMap) => cacheMod.learnEnchants(enchMap));
ipcMain.handle("items:clear-cache", () => cacheMod.clearItemCache());
ipcMain.handle("items:get-all-cached", () => cacheMod.getAllCachedItems());
ipcMain.handle("items:enrich-recipes", (_e, recipes) => cacheMod.enrichRecipesForever(recipes));
ipcMain.handle("items:enrich-route", async (_e, items) => {
  const enriched = await cacheMod.enrichRouteItemsForever(items || []);
  return { ok: true, items: enriched };
});

// Unified Launch Updates + Patchless Raid Guides & Hotfix Watcher IPC
ipcMain.handle("updates:check-all", (_e, opts) => checkAllUpdates(opts || {}));
ipcMain.handle("raid:load-guides", () => hotfixMod.loadRaidGuidesData());
ipcMain.handle("raid:save-guides", (_e, payload) => hotfixMod.saveCustomRaidGuides(payload));
ipcMain.handle("raid:reset-guides", () => hotfixMod.resetRaidGuides());
ipcMain.handle("raid:check-hotfixes", () => hotfixMod.checkLatestRaidHotfixes());
ipcMain.handle("raid:merge-delta", (_e, payload) => hotfixMod.mergeRaidGuidesDelta(payload || {}));
ipcMain.handle("raid:undo-guides", () => hotfixMod.undoLastRaidGuideMerge());
ipcMain.handle("raid:guides-status", () => hotfixMod.getRaidGuidesStatus());

// Multi-Source BiS Fetcher & Watcher IPC
ipcMain.handle("bis:fetch-source", (_e, opts) => bisMod.fetchBisSourceData(opts || {}));
ipcMain.handle("bis:check-sources", (_e, sources) => bisMod.checkTrackedBisSources(sources || []));
ipcMain.handle("bis:inspect-wowhead", (_e, url) => bisMod.inspectWowheadPageStructure(url));

// Automated Offscreen MythicSim Runner IPC
ipcMain.handle("sim:run-mythicsim", (_e, opts) => simMod.runMythicSimAutoWindow(opts || {}));
ipcMain.handle("sim:cancel", () => simMod.cancelMythicSimAuto());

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

    if (data.mode !== "enchants") await cacheMod.enrichRouteItemsForever(data.items);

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

// WoW: Forever Companion Addon & SavedVariables IPC
ipcMain.handle("wow:pick-folder", async () => {
  setViewsSuspendedState(true);
  try {
    const defaultPath = wowSyncMod.getWatchedWowDir() || wowSyncMod.detectDefaultWowForeverDir() || "C:\\Program Files (x86)\\World of Warcraft";
    const picked = await dialog.showOpenDialog(mainWindow, {
      title: "Select your World of Warcraft _forever_ folder",
      defaultPath: fs.existsSync(defaultPath) ? defaultPath : undefined,
      properties: ["openDirectory"]
    });
    if (picked.canceled || !picked.filePaths || !picked.filePaths.length) return { canceled: true };
    const norm = wowSyncMod.normalizeWowForeverDir(picked.filePaths[0]);
    wowSyncMod.startWowSavedVarsWatcher(norm);
    return { ok: true, wowDir: norm, status: wowSyncMod.getCompanionAddonStatus(norm) };
  } finally {
    setViewsSuspendedState(false);
  }
});

ipcMain.handle("wow:addon-status", (_e, wowDir) => wowSyncMod.getCompanionAddonStatus(wowDir));
ipcMain.handle("wow:install-addon", (_e, wowDir) => wowSyncMod.installCompanionAddonToWow(wowDir));
ipcMain.handle("wow:sync-now", (_e, wowDir) => wowSyncMod.readWowSyncNow(wowDir));
ipcMain.handle("wow:watch-start", (_e, wowDir) => wowSyncMod.startWowSavedVarsWatcher(wowDir));
ipcMain.handle("wow:bagbrother-read", (_e, wowDir) => wowSyncMod.readBagBrotherNow(wowDir));

// Warcraft Logs Forever v2 API IPC
ipcMain.handle("wcl:test-auth", (_e, creds) => wclApi.testAuth(creds || {}));
ipcMain.handle("wcl:report-overview", (_e, payload) => wclApi.fetchReportOverview(payload || {}));
ipcMain.handle("wcl:fight-analysis", (_e, payload) => wclApi.fetchFightAnalysis(payload || {}));
ipcMain.handle("wcl:character-reports", (_e, payload) => wclApi.fetchCharacterReports(payload || {}));

app.on("before-quit", () => {
  wowSyncMod.stopWowSavedVarsWatcher();
  cacheMod.flushItemCacheNow();
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
