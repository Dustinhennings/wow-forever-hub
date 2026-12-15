const https = require("https");

const WCL_TOKEN_URLS = [
  "https://forever.warcraftlogs.com/oauth/token",
  "https://www.warcraftlogs.com/oauth/token"
];
const WCL_API_URL = "https://forever.warcraftlogs.com/api/v2/client";

let cachedToken = null;
let cachedTokenExp = 0;
let cachedCredKey = "";
let cachedTokenOrigin = "";

function httpsRequest(urlStr, options, bodyStr = null, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: options.method || "GET",
        headers: {
          "User-Agent": "WoWForeverHub/1.12.0",
          ...(options.headers || {})
        }
      },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { data += chunk; });
        res.on("end", () => {
          resolve({ statusCode: res.statusCode, headers: res.headers, body: data });
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function requestTokenFrom(tokenUrl, id, secret) {
  const basic = Buffer.from(`${id}:${secret}`).toString("base64");
  const formBody = "grant_type=client_credentials";
  const res = await httpsRequest(
    tokenUrl,
    {
      method: "POST",
      headers: {
        "Authorization": `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": Buffer.byteLength(formBody),
        "Accept": "application/json"
      }
    },
    formBody
  );

  let parsed = null;
  try { parsed = JSON.parse(res.body); } catch (_) {}

  if (res.statusCode !== 200 || !parsed || !parsed.access_token) {
    const msg = (parsed && (parsed.error_description || parsed.error || parsed.message)) || `HTTP ${res.statusCode}`;
    throw new Error(`${tokenUrl} -> ${msg}`);
  }
  return parsed;
}

async function getAccessToken(clientId, clientSecret, forceRefresh = false) {
  const id = String(clientId || "").trim();
  const secret = String(clientSecret || "").trim();
  if (!id || !secret) {
    throw new Error("Missing Warcraft Logs Client ID or Client Secret. Click API Settings to enter them.");
  }

  const credKey = `${id}:${secret.slice(0, 6)}`;
  const now = Date.now();
  if (!forceRefresh && cachedToken && cachedCredKey === credKey && now < cachedTokenExp - 60000) {
    return cachedToken;
  }

  let lastErr = null;
  for (const url of WCL_TOKEN_URLS) {
    try {
      const parsed = await requestTokenFrom(url, id, secret);
      cachedToken = parsed.access_token;
      cachedCredKey = credKey;
      cachedTokenOrigin = url;
      cachedTokenExp = now + (Number(parsed.expires_in || 3600) * 1000);
      return cachedToken;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`WCL OAuth failed: ${lastErr ? lastErr.message : "Unknown error"}`);
}

async function graphqlQuery(clientId, clientSecret, query, variables = {}) {
  const token = await getAccessToken(clientId, clientSecret);
  const payload = JSON.stringify({ query, variables });

  const res = await httpsRequest(
    WCL_API_URL,
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload),
        "Accept": "application/json"
      }
    },
    payload
  );

  let parsed = null;
  try { parsed = JSON.parse(res.body); } catch (_) {}

  if (res.statusCode === 401) {
    cachedToken = null;
    const detail = (parsed && (parsed.error || parsed.message)) || res.body.slice(0, 160).replace(/\s+/g, " ").trim();
    throw new Error(`WCL 401 from ${WCL_API_URL} (token via ${cachedTokenOrigin}): ${detail || "Unauthorized"}`);
  }
  if (res.statusCode !== 200 || !parsed) {
    throw new Error(`WCL API HTTP ${res.statusCode}: ${res.body.slice(0, 200)}`);
  }
  if (parsed.errors && parsed.errors.length) {
    throw new Error(parsed.errors.map(e => e.message).join(" | "));
  }
  return parsed.data;
}

function extractReportCode(input) {
  const s = String(input || "").trim();
  if (!s) return "";
  const m = s.match(/reports\/([a-zA-Z0-9]{10,24})/i);
  if (m) return m[1];
  if (/^[a-zA-Z0-9]{10,24}$/.test(s)) return s;
  return "";
}

async function testAuth({ clientId, clientSecret }) {
  try {
    await getAccessToken(clientId, clientSecret, true);
    const data = await graphqlQuery(clientId, clientSecret, `query { rateLimitData { limitPerHour pointsSpentThisHour pointsResetIn } }`);
    return { ok: true, rateLimit: data && data.rateLimitData ? data.rateLimitData : null };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

async function fetchReportOverview({ clientId, clientSecret, reportInput }) {
  try {
    const code = extractReportCode(reportInput);
    if (!code) return { ok: false, error: "Could not find a valid Warcraft Logs report code in that URL." };

    const query = `
      query($code: String!) {
        reportData {
          report(code: $code) {
            code
            title
            startTime
            endTime
            zone { id name }
            fights(translate: true) {
              id
              encounterID
              name
              kill
              startTime
              endTime
              bossPercentage
              size
            }
            masterData(translate: true) {
              actors(type: "Player") {
                id
                name
                type
                subType
              }
            }
          }
        }
      }
    `;
    const data = await graphqlQuery(clientId, clientSecret, query, { code });
    const rep = data && data.reportData && data.reportData.report;
    if (!rep) return { ok: false, error: `Report "${code}" not found or is private.` };

    const fights = (rep.fights || []).map(f => ({
      id: f.id,
      encounterID: f.encounterID || 0,
      isBoss: (f.encounterID || 0) > 0,
      name: f.name || `Fight #${f.id}`,
      kill: !!f.kill,
      startTime: f.startTime,
      endTime: f.endTime,
      durationSec: Math.max(1, Math.round(((f.endTime || 0) - (f.startTime || 0)) / 1000)),
      bossPercentage: f.bossPercentage,
      size: f.size || 0
    }));

    const players = ((rep.masterData && rep.masterData.actors) || []).map(a => ({
      id: a.id,
      name: a.name,
      className: a.subType || ""
    }));

    return {
      ok: true,
      report: {
        code: rep.code,
        title: rep.title || rep.code,
        startTime: rep.startTime,
        zoneName: (rep.zone && rep.zone.name) || "Raid",
        fights,
        players
      }
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

async function fetchRaidNightAnalysis({ clientId, clientSecret, reportCode, fights, sourceId }) {
  try {
    const fightList = Array.isArray(fights) ? fights.slice(0, 30) : [];
    if (!fightList.length) {
      return { ok: false, error: "No boss pulls found in this report to analyze." };
    }
    const allIds = fightList.map(f => Number(f.id));
    const srcId = Number(sourceId);

    // 1. Overall aggregated healing table across all selected pulls + ability map
    const overallQuery = `
      query($code: String!, $fightIDs: [Int], $sourceID: Int) {
        reportData {
          report(code: $code) {
            playerTable: table(dataType: Healing, fightIDs: $fightIDs, sourceID: $sourceID)
            raidTable: table(dataType: Healing, fightIDs: $fightIDs)
            masterData(translate: true) {
              abilities {
                gameID
                name
              }
            }
          }
        }
      }
    `;

    const overallData = await graphqlQuery(clientId, clientSecret, overallQuery, {
      code: reportCode,
      fightIDs: allIds,
      sourceID: srcId
    });
    const overallRep = overallData && overallData.reportData && overallData.reportData.report;
    if (!overallRep) return { ok: false, error: "Could not load overall raid night data." };

    const abilityMap = {};
    ((overallRep.masterData && overallRep.masterData.abilities) || []).forEach(ab => {
      if (ab && ab.gameID) abilityMap[ab.gameID] = ab.name;
    });

    const overallPlayerEntries = (overallRep.playerTable && overallRep.playerTable.data && overallRep.playerTable.data.entries) || [];
    const overallRaidEntries = (overallRep.raidTable && overallRep.raidTable.data && overallRep.raidTable.data.entries) || [];
    const overallTotalTimeMs = (overallRep.playerTable && overallRep.playerTable.data && overallRep.playerTable.data.totalTime)
      || fightList.reduce((s, f) => s + Math.max(1000, (f.endTime - f.startTime)), 0);

    // 2. Per-fight batched queries (4 fights per GraphQL request to stay fast & well under rate limits)
    const BATCH_SIZE = 4;
    const perFight = [];

    for (let startIdx = 0; startIdx < fightList.length; startIdx += BATCH_SIZE) {
      const batch = fightList.slice(startIdx, startIdx + BATCH_SIZE);
      const fields = batch.map((f, idx) => {
        const fid = Number(f.id);
        const st = Number(f.startTime || 0);
        const en = Number(f.endTime || 0);
        return `
          p_${idx}: table(dataType: Healing, fightIDs: [${fid}], sourceID: ${srcId})
          r_${idx}: table(dataType: Healing, fightIDs: [${fid}])
          d_${idx}: table(dataType: Deaths, fightIDs: [${fid}])
          c_${idx}: events(dataType: Casts, fightIDs: [${fid}], sourceID: ${srcId}, startTime: ${st}, endTime: ${en}, limit: 800) { data }
        `;
      }).join("\n");

      const batchQuery = `
        query($code: String!) {
          reportData {
            report(code: $code) {
              ${fields}
            }
          }
        }
      `;

      const batchData = await graphqlQuery(clientId, clientSecret, batchQuery, { code: reportCode });
      const bRep = batchData && batchData.reportData && batchData.reportData.report;

      batch.forEach((f, idx) => {
        const pTbl = bRep && bRep[`p_${idx}`] && bRep[`p_${idx}`].data;
        const rTbl = bRep && bRep[`r_${idx}`] && bRep[`r_${idx}`].data;
        const dTbl = bRep && bRep[`d_${idx}`] && bRep[`d_${idx}`].data;
        const cEvs = bRep && bRep[`c_${idx}`] && bRep[`c_${idx}`].data;
        perFight.push({
          fightId: f.id,
          totalTimeMs: (pTbl && pTbl.totalTime) || Math.max(1000, (f.endTime - f.startTime)),
          playerEntries: (pTbl && pTbl.entries) || [],
          raidEntries: (rTbl && rTbl.entries) || [],
          deathEntries: (dTbl && dTbl.entries) || [],
          castEvents: cEvs || []
        });
      });
    }

    return {
      ok: true,
      mode: "raid-night",
      totalTimeMs: overallTotalTimeMs,
      playerEntries: overallPlayerEntries,
      raidEntries: overallRaidEntries,
      abilityMap,
      perFight
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

async function fetchFightAnalysis(payload) {
  if (payload && payload.mode === "raid-night") {
    return fetchRaidNightAnalysis(payload);
  }
  const { clientId, clientSecret, reportCode, fightId, sourceId, startTime, endTime } = payload || {};
  try {
    const query = `
      query($code: String!, $fightIDs: [Int], $sourceID: Int, $start: Float, $end: Float) {
        reportData {
          report(code: $code) {
            playerTable: table(dataType: Healing, fightIDs: $fightIDs, sourceID: $sourceID)
            raidTable: table(dataType: Healing, fightIDs: $fightIDs)
            deathTable: table(dataType: Deaths, fightIDs: $fightIDs)
            casts: events(dataType: Casts, fightIDs: $fightIDs, sourceID: $sourceID, startTime: $start, endTime: $end, limit: 1500) {
              data
            }
            masterData(translate: true) {
              abilities {
                gameID
                name
              }
            }
          }
        }
      }
    `;

    const data = await graphqlQuery(clientId, clientSecret, query, {
      code: reportCode,
      fightIDs: [Number(fightId)],
      sourceID: Number(sourceId),
      start: Number(startTime || 0),
      end: Number(endTime || 0)
    });

    const rep = data && data.reportData && data.reportData.report;
    if (!rep) return { ok: false, error: "Could not load fight data." };

    const abilityMap = {};
    ((rep.masterData && rep.masterData.abilities) || []).forEach(ab => {
      if (ab && ab.gameID) abilityMap[ab.gameID] = ab.name;
    });

    const playerEntries = (rep.playerTable && rep.playerTable.data && rep.playerTable.data.entries) || [];
    const raidEntries = (rep.raidTable && rep.raidTable.data && rep.raidTable.data.entries) || [];
    const deathEntries = (rep.deathTable && rep.deathTable.data && rep.deathTable.data.entries) || [];
    const totalTimeMs = (rep.playerTable && rep.playerTable.data && rep.playerTable.data.totalTime) || Math.max(1000, (endTime - startTime));
    const castEvents = (rep.casts && rep.casts.data) || [];

    return {
      ok: true,
      mode: "single",
      totalTimeMs,
      playerEntries,
      raidEntries,
      deathEntries,
      castEvents,
      abilityMap
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

async function fetchCharacterReports({ clientId, clientSecret, name, serverSlug, serverRegion }) {
  try {
    const query = `
      query($name: String!, $serverSlug: String!, $serverRegion: String!) {
        characterData {
          character(name: $name, serverSlug: $serverSlug, serverRegion: $serverRegion) {
            id
            name
            classID
            recentReports(limit: 10) {
              data {
                code
                title
                startTime
                zone { name }
              }
            }
          }
        }
      }
    `;
    const data = await graphqlQuery(clientId, clientSecret, query, {
      name: String(name || "").trim(),
      serverSlug: String(serverSlug || "normal").trim().toLowerCase(),
      serverRegion: String(serverRegion || "US").trim().toUpperCase()
    });
    const ch = data && data.characterData && data.characterData.character;
    if (!ch) {
      return { ok: false, error: `Character "${name}" not found on ${serverRegion}-${serverSlug}. Try pasting a report URL directly.` };
    }
    const reports = ((ch.recentReports && ch.recentReports.data) || []).map(r => ({
      code: r.code,
      title: r.title || r.code,
      startTime: r.startTime,
      zoneName: (r.zone && r.zone.name) || "Raid"
    }));
    return { ok: true, character: { id: ch.id, name: ch.name }, reports };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

module.exports = {
  extractReportCode,
  testAuth,
  fetchReportOverview,
  fetchFightAnalysis,
  fetchCharacterReports
};
