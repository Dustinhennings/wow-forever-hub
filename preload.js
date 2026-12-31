const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("wowHub", {
  // App metadata & self-patching
  getAppInfo: () => ipcRenderer.invoke("app:info"),
  applyPatchZip: () => ipcRenderer.invoke("app:apply-patch"),
  relaunchApp: () => ipcRenderer.invoke("app:relaunch"),

  // State persistence (save.json in app directory)
  loadState: () => ipcRenderer.invoke("state:load"),
  saveState: (data) => ipcRenderer.invoke("state:save", data),

  // Live Wowhead Forever item & enchant resolution (dataEnv=16 + 48h TTL item-cache.json)
  resolveItems: (entries, forceRefresh = false) => ipcRenderer.invoke("items:resolve-batch", entries, !!forceRefresh),
  getCachedItem: (itemId, enchantId = "", fetchIfMissing = true) => ipcRenderer.invoke("items:get-cached", itemId, enchantId, fetchIfMissing !== false),
  getItemCacheInfo: () => ipcRenderer.invoke("items:get-cache-info"),
  getAllCachedItems: () => ipcRenderer.invoke("items:get-all-cached"),
  invalidateItemCache: (reason, hotfixDate) => ipcRenderer.invoke("items:invalidate-stale", reason, hotfixDate),
  refreshAllCachedItems: (opts) => ipcRenderer.invoke("items:refresh-cache-all", opts || {}),
  learnEnchants: (enchMap) => ipcRenderer.invoke("items:learn-enchants", enchMap),
  clearItemCache: () => ipcRenderer.invoke("items:clear-cache"),
  enrichRouteItems: (items) => ipcRenderer.invoke("items:enrich-route", items),
  enrichRecipes: (recipes) => ipcRenderer.invoke("items:enrich-recipes", recipes),

  // Unified Launch Update Checker + Patchless Raid Guides & Hotfix Watcher
  checkAllUpdates: (opts) => ipcRenderer.invoke("updates:check-all", opts || {}),
  loadRaidGuides: () => ipcRenderer.invoke("raid:load-guides"),
  saveRaidGuides: (payload) => ipcRenderer.invoke("raid:save-guides", payload),
  resetRaidGuides: () => ipcRenderer.invoke("raid:reset-guides"),
  checkRaidHotfixes: () => ipcRenderer.invoke("raid:check-hotfixes"),
  mergeRaidGuidesDelta: (payload) => ipcRenderer.invoke("raid:merge-delta", payload || {}),
  undoRaidGuides: () => ipcRenderer.invoke("raid:undo-guides"),
  getRaidGuidesStatus: () => ipcRenderer.invoke("raid:guides-status"),

  // Multi-Source BiS Fetcher & Watcher (v1.18.0)
  fetchBisSource: (opts) => ipcRenderer.invoke("bis:fetch-source", opts || {}),
  checkBisSources: (sources) => ipcRenderer.invoke("bis:check-sources", sources || []),
  inspectWowheadPage: (url) => ipcRenderer.invoke("bis:inspect-wowhead", url),

  // In-App Auto-Sim Runner (v1.19.0)
  runMythicSimAuto: (opts) => ipcRenderer.invoke("sim:run-mythicsim", opts || {}),
  cancelMythicSimAuto: () => ipcRenderer.invoke("sim:cancel"),
  onSimProgress: (cb) => ipcRenderer.on("sim:progress", (_e, payload) => cb(payload)),

  // Live WoW: Forever SavedVariables Sync & Companion Addon Installer
  pickWowFolder: () => ipcRenderer.invoke("wow:pick-folder"),
  getAddonStatus: (wowDir) => ipcRenderer.invoke("wow:addon-status", wowDir),
  installSyncAddon: (wowDir) => ipcRenderer.invoke("wow:install-addon", wowDir),
  syncFromWow: (wowDir) => ipcRenderer.invoke("wow:sync-now", wowDir),
  startWowWatcher: (wowDir) => ipcRenderer.invoke("wow:watch-start", wowDir),
  onWowSyncData: (cb) => ipcRenderer.on("wow:sync-data", (_e, payload) => cb(payload)),
  readBagBrother: (wowDir) => ipcRenderer.invoke("wow:bagbrother-read", wowDir),
  onBagBrotherData: (cb) => ipcRenderer.on("wow:bagbrother-data", (_e, payload) => cb(payload)),

  // Warcraft Logs Forever v2 API
  wclTestAuth: (creds) => ipcRenderer.invoke("wcl:test-auth", creds),
  wclReportOverview: (payload) => ipcRenderer.invoke("wcl:report-overview", payload),
  wclFightAnalysis: (payload) => ipcRenderer.invoke("wcl:fight-analysis", payload),
  wclCharacterReports: (payload) => ipcRenderer.invoke("wcl:character-reports", payload),

  // Persistent Multi-Tab Browser WebContentsView controls
  selectTab: (opts) => ipcRenderer.invoke("web:select-tab", opts),
  openSubTab: (opts) => ipcRenderer.invoke("web:open-subtab", opts),
  closeTab: (tabId) => ipcRenderer.invoke("web:close-tab", tabId),
  resetTab: (tabId, url) => ipcRenderer.invoke("web:reset-tab", { tabId, url }),
  getTabs: () => ipcRenderer.invoke("web:get-tabs"),
  navigate: (url) => ipcRenderer.invoke("web:navigate", url),
  goBack: () => ipcRenderer.invoke("web:back"),
  goForward: () => ipcRenderer.invoke("web:forward"),
  reload: () => ipcRenderer.invoke("web:reload"),
  setWebVisible: (visible) => ipcRenderer.invoke("web:set-visible", visible),
  clipCurrentPage: () => ipcRenderer.invoke("web:clip-current"),
  getPageContext: () => ipcRenderer.invoke("web:get-context"),
  pullMythicSim: () => ipcRenderer.invoke("web:pull-mythicsim"),

  // Gemini AI Drawer & 1-Click Context Bridge + Pinned Thread
  setGeminiOpen: (open, pinnedUrl) => ipcRenderer.invoke("gemini:set-open", { open, pinnedUrl }),
  reloadGemini: () => ipcRenderer.invoke("gemini:reload"),
  resetGeminiHome: () => ipcRenderer.invoke("gemini:home"),
  getGeminiUrl: () => ipcRenderer.invoke("gemini:get-url"),
  openGeminiUrl: (url) => ipcRenderer.invoke("gemini:open-url", url),
  sendPromptToGemini: (promptText, pinnedUrl) => ipcRenderer.invoke("gemini:send-prompt", { promptText, pinnedUrl }),
  captureGeminiResponse: () => ipcRenderer.invoke("gemini:capture-response"),

  // Layout synchronization
  syncLayout: (layout) => ipcRenderer.send("layout:sync", layout),
  setViewsSuspended: (suspended) => ipcRenderer.invoke("views:suspend", suspended),

  // Ad blocker controls
  setAdblockEnabled: (enabled) => ipcRenderer.invoke("adblock:set", enabled),

  // System utilities
  openAppFolder: () => ipcRenderer.invoke("shell:open-folder"),
  openExternal: (url) => ipcRenderer.invoke("shell:open-external", url),
  copyText: (text) => ipcRenderer.invoke("clipboard:write", text),

  // Event listeners from main process
  onWebUpdated: (cb) => ipcRenderer.on("web:updated", (_e, payload) => cb(payload)),
  onTabsChanged: (cb) => ipcRenderer.on("web:tabs-changed", (_e, payload) => cb(payload)),
  onAdblockStats: (cb) => ipcRenderer.on("adblock:stats", (_e, count) => cb(count)),
  onShortcut: (cb) => ipcRenderer.on("app:shortcut", (_e, action) => cb(action))
});
