const fs = require("fs");
const path = require("path");

const root = __dirname;
const mainPath = path.join(root, "main.js");
const htmlPath = path.join(root, "renderer", "index.html");

// 1. Patch main.js
let mainSrc = fs.readFileSync(mainPath, "utf-8");
let mainChanged = false;

if (!mainSrc.includes('require("./wcl-api")')) {
  mainSrc = mainSrc.replace(
    'const { execFile } = require("child_process");',
    'const { execFile } = require("child_process");\nconst wclApi = require("./wcl-api");'
  );
  mainChanged = true;
}

if (!mainSrc.includes('ipcMain.handle("wcl:test-auth"')) {
  const wclHandlers = `
// Warcraft Logs Forever v2 API IPC (v1.11.0)
ipcMain.handle("wcl:test-auth", (_e, creds) => wclApi.testAuth(creds || {}));
ipcMain.handle("wcl:report-overview", (_e, payload) => wclApi.fetchReportOverview(payload || {}));
ipcMain.handle("wcl:fight-analysis", (_e, payload) => wclApi.fetchFightAnalysis(payload || {}));
ipcMain.handle("wcl:character-reports", (_e, payload) => wclApi.fetchCharacterReports(payload || {}));
`;
  mainSrc = mainSrc.replace('app.whenReady().then(', wclHandlers + '\napp.whenReady().then(');
  mainChanged = true;
}

if (/const APP_VERSION = "[^"]+";/.test(mainSrc)) {
  const updated = mainSrc.replace(/const APP_VERSION = "[^"]+";/, 'const APP_VERSION = "1.11.0";');
  if (updated !== mainSrc) { mainSrc = updated; mainChanged = true; }
}

if (mainChanged) {
  fs.writeFileSync(mainPath, mainSrc, "utf-8");
  console.log("Updated main.js with Warcraft Logs v2 API handlers (v1.11.0).");
} else {
  console.log("main.js already up to date.");
}

// 2. Patch renderer/index.html
let htmlSrc = fs.readFileSync(htmlPath, "utf-8");
let htmlChanged = false;

if (!htmlSrc.includes('wcl-analyzer.css')) {
  htmlSrc = htmlSrc.replace(
    '<link rel="stylesheet" href="styles.css" />',
    '<link rel="stylesheet" href="styles.css" />\n  <link rel="stylesheet" href="wcl-analyzer.css" />'
  );
  htmlChanged = true;
}

if (!htmlSrc.includes('id="nav-logs"')) {
  const navBtn = `
        <button class="side-item" id="nav-logs" onclick="switchMode('logs')">
          <span class="side-item-left"><span>📊</span><span class="side-item-label">Log Analyzer</span></span>
          <span class="side-badge" id="badge-logs">WCL</span>
        </button>`;
  htmlSrc = htmlSrc.replace(
    'onclick="switchMode(\'raid\')"',
    'onclick="switchMode(\'raid\')"'
  );
  const raidBtnEnd = htmlSrc.indexOf('</button>', htmlSrc.indexOf('id="nav-raid"'));
  if (raidBtnEnd !== -1) {
    htmlSrc = htmlSrc.slice(0, raidBtnEnd + 9) + navBtn + htmlSrc.slice(raidBtnEnd + 9);
    htmlChanged = true;
  }
}

if (!htmlSrc.includes('id="panel-logs"')) {
  const panelHtml = `
      <!-- LOCAL PANEL: WARCRAFT LOGS FOREVER ANALYZER (v1.11.0) -->
      <section class="local-panel" id="panel-logs">
        <div class="panel-inner">
          <div class="wcl-top-grid">
            <div class="card">
              <div class="card-head">
                <h2>📊 Warcraft Logs Forever Analyzer <span class="tag gold" id="wclAuthBadge">API Keys Needed</span></h2>
                <button class="mini-btn accent" onclick="wclFetchCharacterReports()">🔄 Fetch My Logs</button>
              </div>
              <div class="card-body">
                <div class="wcl-input-row">
                  <input type="text" id="wclReportUrlInput" style="flex:1;min-width:220px;" placeholder="Paste https://forever.warcraftlogs.com/reports/... or report code" />
                  <button class="bar-btn green" onclick="wclLoadReport()">Load Report</button>
                </div>
                <div class="wcl-recent-list" id="wclRecentReportsMount"></div>
                <div id="wclStatusMsg" class="wcl-status-msg" style="display:none;"></div>
              </div>
            </div>

            <div class="card">
              <div class="card-head">
                <h2>🔑 WCL API Settings <span class="tag muted">Local save.json only</span></h2>
                <button class="mini-btn green" onclick="wclTestConnection()">Test API</button>
              </div>
              <div class="card-body">
                <div class="form-grid">
                  <div class="field">
                    <label>Client ID</label>
                    <input type="text" id="wclClientIdInput" placeholder="WCL Client ID" onchange="wclSaveCredentials()" />
                  </div>
                  <div class="field">
                    <label>Client Secret</label>
                    <input type="password" id="wclClientSecretInput" placeholder="WCL Client Secret" onchange="wclSaveCredentials()" />
                  </div>
                  <div class="field">
                    <label>Character Name</label>
                    <input type="text" id="wclCharNameInput" placeholder="Stunna Shadez" onchange="wclSaveCredentials()" />
                  </div>
                  <div class="field">
                    <label>Server / Region</label>
                    <div style="display:flex;gap:5px;">
                      <input type="text" id="wclServerInput" style="flex:1;" placeholder="normal" onchange="wclSaveCredentials()" />
                      <select id="wclRegionSelect" onchange="wclSaveCredentials()">
                        <option value="US">US</option>
                        <option value="EU">EU</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="card" id="wclReportControls" style="display:none;">
            <div class="card-head">
              <h2>⚔️ Boss &amp; Player Selection</h2>
              <label style="font-size:11.5px;color:var(--muted);display:inline-flex;align-items:center;gap:5px;cursor:pointer;">
                <input type="checkbox" onchange="wclToggleIncludeTrash(this.checked)" /> Include Trash
              </label>
            </div>
            <div class="card-body">
              <div class="wcl-input-row">
                <select id="wclFightSelect" style="flex:1;min-width:220px;" onchange="wclRunFightAnalysis()"></select>
                <select id="wclPlayerSelect" style="min-width:200px;" onchange="wclRunFightAnalysis()"></select>
                <button class="bar-btn accent" onclick="wclRunFightAnalysis()">Analyze Pull</button>
              </div>
            </div>
          </div>

          <div id="wclResultsMount"></div>
        </div>
      </section>
`;
  const mainClose = htmlSrc.indexOf('</main>');
  if (mainClose !== -1) {
    htmlSrc = htmlSrc.slice(0, mainClose) + panelHtml + htmlSrc.slice(mainClose);
    htmlChanged = true;
  }
}

if (!htmlSrc.includes('wcl-analyzer.js')) {
  htmlSrc = htmlSrc.replace(
    '<script src="app.js"></script>',
    '<script src="app.js"></script>\n<script src="wcl-analyzer.js"></script>'
  );
  htmlChanged = true;
}

if (htmlChanged) {
  fs.writeFileSync(htmlPath, htmlSrc, "utf-8");
  console.log("Updated renderer/index.html with Log Analyzer tab (v1.11.0).");
} else {
  console.log("renderer/index.html already up to date.");
}
