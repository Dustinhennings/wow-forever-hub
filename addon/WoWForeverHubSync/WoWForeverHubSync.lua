-- WoWForeverHubSync v1.1.0 (Interface: 16001 — WoW: Forever)
-- Safely exports Alchemy Transmute CDs, Known Alchemy Recipes, Gold,
-- Tarnished Undermine Reals, and Weekly Raid Lockouts to SavedVariables & /hub.

local ADDON_NAME = "WoWForeverHubSync"
local ADDON_VERSION = "1.1.0"
local UINT32_SEC = 4294967.296 -- 2^32 ms in seconds (guards GetTime wraparound)
local REAL_CURRENCY_ID = 3469
local REAL_ITEM_ID = 226404

-- Known Alchemy Transmute spell IDs in WoW: Forever
local GREATER_TRANSMUTES = {
  { id = 1317279, name = "Legionite Bar", maxHrs = 48 },
  { id = 17187,   name = "Arcanite Bar", maxHrs = 48 },
  { id = 17560,   name = "Undeath -> Water", maxHrs = 24 },
  { id = 17561,   name = "Earth -> Water", maxHrs = 24 },
  { id = 17562,   name = "Water -> Air", maxHrs = 24 },
  { id = 17563,   name = "Air -> Fire", maxHrs = 24 },
  { id = 17564,   name = "Fire -> Earth", maxHrs = 24 },
  { id = 17565,   name = "Life -> Earth", maxHrs = 24 },
  { id = 17566,   name = "Earth -> Life", maxHrs = 24 },
  { id = 25146,   name = "Elemental Fire", maxHrs = 24 }
}

local LESSER_TRANSMUTES = {
  { id = 11479, name = "Iron -> Gold", maxHrs = 2 },
  { id = 11480, name = "Mithril -> Truesilver", maxHrs = 2 }
}

local cachedGold = 0
local goldVerified = false
local cachedReals = 0
local realsVerified = false
local cachedRecipes = {}
local cachedRaidLockouts = {}
local lastGreaterReadyAt = 0
local lastGreaterType = ""
local lastLesserReadyAt = 0

local function escapeJsonStr(s)
  s = tostring(s or "")
  s = s:gsub("\\", "\\\\")
  s = s:gsub('"', '\\"')
  s = s:gsub("\n", "\\n")
  s = s:gsub("\r", "")
  return s
end

local function encodeStrArray(arr)
  local parts = {}
  for i = 1, #arr do
    parts[i] = '"' .. escapeJsonStr(arr[i]) .. '"'
  end
  return "[" .. table.concat(parts, ",") .. "]"
end

local function encodeRaidLockouts(list)
  local parts = {}
  for i = 1, #list do
    local r = list[i]
    local item = string.format(
      '{"name":"%s","killed":%d,"total":%d,"bosses":%s}',
      escapeJsonStr(r.name),
      tonumber(r.killed) or 0,
      tonumber(r.total) or 0,
      encodeStrArray(r.bosses or {})
    )
    parts[i] = item
  end
  return "[" .. table.concat(parts, ",") .. "]"
end

local function safeSpellCooldown(spellId)
  if InCombatLockdown and InCombatLockdown() then return nil, nil end
  if C_Spell and C_Spell.GetSpellCooldown then
    local ok, info = pcall(C_Spell.GetSpellCooldown, spellId)
    if ok and type(info) == "table" and type(info.startTime) == "number" and type(info.duration) == "number" then
      return info.startTime, info.duration
    end
  end
  if GetSpellCooldown then
    local ok, startTime, duration = pcall(GetSpellCooldown, spellId)
    if ok and type(startTime) == "number" and type(duration) == "number" then
      return startTime, duration
    end
  end
  return nil, nil
end

local function computeReadyAtEpoch(startTime, duration, maxHrs)
  if not startTime or not duration or startTime <= 0 or duration <= 60 then
    return 0
  end
  local nowGame = GetTime()
  local remaining = (startTime + duration) - nowGame
  -- Guard 32-bit unsigned millisecond wraparound
  if remaining > (maxHrs * 3600) and remaining > (UINT32_SEC - 72 * 3600) then
    remaining = remaining - UINT32_SEC
  end
  if remaining <= 0 or remaining > (maxHrs * 3600 + 3600) then
    return 0
  end
  return math.floor(time() + remaining)
end

local function scanTransmuteCooldowns()
  if InCombatLockdown and InCombatLockdown() then return end

  local foundGreater = 0
  local foundGreaterName = ""
  for _, sp in ipairs(GREATER_TRANSMUTES) do
    local st, dur = safeSpellCooldown(sp.id)
    local readyAt = computeReadyAtEpoch(st, dur, sp.maxHrs)
    if readyAt > foundGreater then
      foundGreater = readyAt
      foundGreaterName = sp.name
    end
  end
  if foundGreater > time() then
    lastGreaterReadyAt = foundGreater
    lastGreaterType = foundGreaterName
  elseif lastGreaterReadyAt > 0 and lastGreaterReadyAt <= time() then
    lastGreaterReadyAt = 0
    lastGreaterType = ""
  end

  local foundLesser = 0
  for _, sp in ipairs(LESSER_TRANSMUTES) do
    local st, dur = safeSpellCooldown(sp.id)
    local readyAt = computeReadyAtEpoch(st, dur, sp.maxHrs)
    if readyAt > foundLesser then
      foundLesser = readyAt
    end
  end
  if foundLesser > time() then
    lastLesserReadyAt = foundLesser
  elseif lastLesserReadyAt > 0 and lastLesserReadyAt <= time() then
    lastLesserReadyAt = 0
  end
end

local function scanCurrencies()
  if InCombatLockdown and InCombatLockdown() then return end

  local okMoney, copper = pcall(GetMoney)
  if okMoney and type(copper) == "number" and copper >= 0 then
    cachedGold = math.floor(copper / 10000)
    goldVerified = true
  end

  local realsFound = nil
  if C_CurrencyInfo and C_CurrencyInfo.GetCurrencyInfo then
    local okCur, info = pcall(C_CurrencyInfo.GetCurrencyInfo, REAL_CURRENCY_ID)
    if okCur and type(info) == "table" and type(info.quantity) == "number" then
      realsFound = info.quantity
    end
  end
  if realsFound == nil and C_Item and C_Item.GetItemCount then
    local okCnt, cnt = pcall(C_Item.GetItemCount, REAL_ITEM_ID, true)
    if okCnt and type(cnt) == "number" then
      realsFound = cnt
    end
  elseif realsFound == nil and GetItemCount then
    local okCnt, cnt = pcall(GetItemCount, REAL_ITEM_ID, true)
    if okCnt and type(cnt) == "number" then
      realsFound = cnt
    end
  end

  if type(realsFound) == "number" and realsFound >= 0 then
    cachedReals = realsFound
    realsVerified = true
  end
end

local function scanKnownAlchemyRecipes()
  if InCombatLockdown and InCombatLockdown() then return end
  if not C_TradeSkillUI then return end

  local isAlchemy = false
  if C_TradeSkillUI.GetBaseProfessionInfo then
    local okInfo, pInfo = pcall(C_TradeSkillUI.GetBaseProfessionInfo)
    if okInfo and type(pInfo) == "table" then
      local pName = tostring(pInfo.professionName or "")
      if pName:lower():find("alchemy", 1, true) then
        isAlchemy = true
      end
    end
  end
  if not isAlchemy and C_TradeSkillUI.GetChildProfessionInfo then
    local okInfo, pInfo = pcall(C_TradeSkillUI.GetChildProfessionInfo)
    if okInfo and type(pInfo) == "table" then
      local pName = tostring(pInfo.professionName or "")
      if pName:lower():find("alchemy", 1, true) then
        isAlchemy = true
      end
    end
  end
  if not isAlchemy then return end

  if not C_TradeSkillUI.GetAllRecipeIDs or not C_TradeSkillUI.GetRecipeInfo then return end
  local okIds, recipeIDs = pcall(C_TradeSkillUI.GetAllRecipeIDs)
  if not okIds or type(recipeIDs) ~= "table" or #recipeIDs == 0 then return end

  local list = {}
  local seen = {}
  for _, rid in ipairs(recipeIDs) do
    local okR, rInfo = pcall(C_TradeSkillUI.GetRecipeInfo, rid)
    if okR and type(rInfo) == "table" and rInfo.learned and rInfo.name then
      local clean = tostring(rInfo.name):gsub("^%s+", ""):gsub("%s+$", "")
      if clean ~= "" and not seen[clean] then
        seen[clean] = true
        table.insert(list, clean)
      end
    end
  end

  if #list > 0 then
    table.sort(list)
    cachedRecipes = list
    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.knownRecipes = list
  end
end

local function scanRaidLockouts()
  if InCombatLockdown and InCombatLockdown() then return end
  if not GetNumSavedInstances or not GetSavedInstanceInfo then return end

  local okNum, num = pcall(GetNumSavedInstances)
  if not okNum or type(num) ~= "number" or num <= 0 then return end

  local lockouts = {}
  for i = 1, num do
    local okInst, name, _, reset, _, locked, extended, _, isRaid, _, _, numEnc, encProgress = pcall(GetSavedInstanceInfo, i)
    if okInst and name and isRaid and (locked or extended) and (tonumber(reset) or 0) > 0 then
      local killedBosses = {}
      local totalEnc = tonumber(numEnc) or 0
      if GetSavedInstanceEncounterInfo and totalEnc > 0 then
        for e = 1, totalEnc do
          local okEnc, bossName, _, isKilled = pcall(GetSavedInstanceEncounterInfo, i, e)
          if okEnc and bossName and isKilled then
            table.insert(killedBosses, tostring(bossName))
          end
        end
      end
      table.insert(lockouts, {
        name = tostring(name),
        killed = tonumber(encProgress) or #killedBosses,
        total = totalEnc,
        bosses = killedBosses
      })
    end
  end
  cachedRaidLockouts = lockouts
end

local function buildPayloadJson()
  local charName = UnitName("player") or ""
  local recipesToExport = (#cachedRecipes > 0) and cachedRecipes
    or ((WoWForeverHubSyncDB and type(WoWForeverHubSyncDB.knownRecipes) == "table") and WoWForeverHubSyncDB.knownRecipes or {})

  return string.format(
    '{"source":"wowhub-sync","version":"%s","charName":"%s","gold":%d,"goldVerified":%s,"reals":%d,"realsVerified":%s,"greaterReadyAt":%d,"greaterType":"%s","lesserReadyAt":%d,"knownRecipes":%s,"raidLockouts":%s,"timestamp":%d}',
    ADDON_VERSION,
    escapeJsonStr(charName),
    tonumber(cachedGold) or 0,
    goldVerified and "true" or "false",
    tonumber(cachedReals) or 0,
    realsVerified and "true" or "false",
    tonumber(lastGreaterReadyAt) or 0,
    escapeJsonStr(lastGreaterType),
    tonumber(lastLesserReadyAt) or 0,
    encodeStrArray(recipesToExport),
    encodeRaidLockouts(cachedRaidLockouts),
    time()
  )
end

local function saveSnapshot()
  scanCurrencies()
  scanTransmuteCooldowns()
  scanKnownAlchemyRecipes()
  scanRaidLockouts()
  WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
  WoWForeverHubSyncDB.json = buildPayloadJson()
  WoWForeverHubSyncDB.updatedAt = time()
end

-- Copyable /hub Popup Frame
local copyFrame = nil
local function showHubCopyPopup(jsonText)
  if not copyFrame then
    copyFrame = CreateFrame("Frame", "WoWForeverHubCopyFrame", UIParent, "BasicFrameTemplateWithInset")
    copyFrame:SetSize(560, 220)
    copyFrame:SetPoint("CENTER")
    copyFrame:SetFrameStrata("DIALOG")
    copyFrame:SetMovable(true)
    copyFrame:EnableMouse(true)
    copyFrame:RegisterForDrag("LeftButton")
    copyFrame:SetScript("OnDragStart", copyFrame.StartMoving)
    copyFrame:SetScript("OnDragStop", copyFrame.StopMovingOrSizing)

    copyFrame.title = copyFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
    copyFrame.title:SetPoint("LEFT", copyFrame.TitleBg, "LEFT", 8, 0)
    copyFrame.title:SetText("WoW Forever Hub Sync v" .. ADDON_VERSION .. " — Press Ctrl+C")

    local scroll = CreateFrame("ScrollFrame", nil, copyFrame, "UIPanelScrollFrameTemplate")
    scroll:SetPoint("TOPLEFT", 14, -34)
    scroll:SetPoint("BOTTOMRIGHT", -34, 14)

    local eb = CreateFrame("EditBox", nil, scroll)
    eb:SetMultiLine(true)
    eb:SetAutoFocus(true)
    eb:SetFontObject("ChatFontNormal")
    eb:SetWidth(500)
    eb:SetScript("OnEscapePressed", function() copyFrame:Hide() end)
    scroll:SetScrollChild(eb)
    copyFrame.editBox = eb
  end

  copyFrame.editBox:SetText(jsonText)
  copyFrame:Show()
  copyFrame.editBox:HighlightText()
  copyFrame.editBox:SetFocus()
end

-- Event Wiring (all wrapped in pcall for 16001 safety)
local frame = CreateFrame("Frame")
local EVENTS = {
  "ADDON_LOADED",
  "PLAYER_ENTERING_WORLD",
  "PLAYER_MONEY",
  "CURRENCY_DISPLAY_UPDATE",
  "BAG_UPDATE_DELAYED",
  "TRADE_SKILL_SHOW",
  "TRADE_SKILL_LIST_UPDATE",
  "TRADE_SKILL_DATA_SOURCE_CHANGED",
  "UPDATE_INSTANCE_INFO",
  "PLAYER_LOGOUT"
}
for _, ev in ipairs(EVENTS) do
  pcall(frame.RegisterEvent, frame, ev)
end

frame:SetScript("OnEvent", function(_, event, arg1)
  if event == "ADDON_LOADED" and arg1 == ADDON_NAME then
    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    if type(WoWForeverHubSyncDB.knownRecipes) == "table" then
      cachedRecipes = WoWForeverHubSyncDB.knownRecipes
    end
  elseif event == "PLAYER_ENTERING_WORLD" then
    if RequestRaidInfo then pcall(RequestRaidInfo) end
    saveSnapshot()
  elseif event == "TRADE_SKILL_SHOW" or event == "TRADE_SKILL_LIST_UPDATE" or event == "TRADE_SKILL_DATA_SOURCE_CHANGED" then
    scanKnownAlchemyRecipes()
    scanTransmuteCooldowns()
    saveSnapshot()
  elseif event == "UPDATE_INSTANCE_INFO" then
    scanRaidLockouts()
    saveSnapshot()
  elseif event == "PLAYER_LOGOUT" then
    -- Preserve last verified gold/reals during teardown; only refresh cooldowns & write DB
    scanTransmuteCooldowns()
    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.json = buildPayloadJson()
    WoWForeverHubSyncDB.updatedAt = time()
  else
    saveSnapshot()
  end
end)

SLASH_WOWFOREVERHUB1 = "/hub"
SlashCmdList["WOWFOREVERHUB"] = function()
  if RequestRaidInfo then pcall(RequestRaidInfo) end
  saveSnapshot()
  local json = buildPayloadJson()
  showHubCopyPopup(json)
  print("|cff38bdf8[WoWForeverHubSync v" .. ADDON_VERSION .. "]|r Snapshot ready (" .. tostring(#cachedRecipes) .. " Alchemy recipes, " .. tostring(#cachedRaidLockouts) .. " raid lockout(s)). Press Ctrl+C and paste into My Character -> Paste /msim or /hub!")
end
