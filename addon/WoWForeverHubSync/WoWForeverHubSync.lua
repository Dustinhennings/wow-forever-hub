-- WoW Forever Hub Sync (Interface 16001)
-- Captures Alchemy Transmute cooldowns (Legionite, Arcanite, Undeath->Water, Lesser),
-- Gold, and Tarnished Undermine Reals. Writes JSON to SavedVariables on /reload or logout,
-- and provides /hub for instant mid-session copy/paste without reloading.

WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}

local GREATER_TRANSMUTES = {
  { id = 1317279, name = "Legionite" },
  { id = 17187,   name = "Arcanite" },
  { id = 17560,   name = "Undeath -> Water" },
  { id = 17561,   name = "Water -> Air" },
  { id = 17562,   name = "Life -> Earth" },
  { id = 17563,   name = "Earth -> Life" },
  { id = 17559,   name = "Air -> Fire" },
  { id = 17565,   name = "Water -> Undeath" },
  { id = 17566,   name = "Earth -> Water" }
}

local LESSER_TRANSMUTES = {
  { id = 11479, name = "Iron -> Gold" },
  { id = 11480, name = "Mithril -> Truesilver" }
}

local function EscapeJson(str)
  str = tostring(str or "")
  str = str:gsub("\\", "\\\\"):gsub('"', '\\"'):gsub("\n", "\\n"):gsub("\r", "")
  return str
end

local function SafeGetSpellRemaining(spellId)
  if InCombatLockdown and InCombatLockdown() then return 0 end
  local ok, rem = pcall(function()
    if C_Spell and C_Spell.GetSpellCooldown then
      local info = C_Spell.GetSpellCooldown(spellId)
      if info and info.startTime and info.duration and info.startTime > 0 and info.duration > 30 then
        local left = (info.startTime + info.duration) - GetTime()
        if left > 0 then return math.floor(left) end
      end
      return 0
    elseif GetSpellCooldown then
      local start, duration = GetSpellCooldown(spellId)
      if start and duration and start > 0 and duration > 30 then
        local left = (start + duration) - GetTime()
        if left > 0 then return math.floor(left) end
      end
      return 0
    end
    return 0
  end)
  if ok and type(rem) == "number" and rem > 0 then
    return rem
  end
  return 0
end

local function ScanTradeSkillCooldowns()
  local gRem, gName, lRem, lName = 0, "", 0, ""
  if InCombatLockdown and InCombatLockdown() then return gRem, gName, lRem, lName end

  -- Classic TradeSkill API
  pcall(function()
    if GetNumTradeSkills and GetTradeSkillInfo and GetTradeSkillCooldown then
      local n = GetNumTradeSkills() or 0
      for i = 1, n do
        local name, skillType = GetTradeSkillInfo(i)
        if name and skillType ~= "header" and name:lower():find("transmute:") then
          local cd = GetTradeSkillCooldown(i)
          if type(cd) == "number" and cd > 30 then
            local clean = name:gsub("^Transmute:%s*", "")
            if clean:lower():find("iron") or clean:lower():find("mithril") then
              if cd > lRem then lRem = math.floor(cd); lName = clean end
            else
              if cd > gRem then gRem = math.floor(cd); gName = clean end
            end
          end
        end
      end
    end
  end)

  -- Modern 12.x C_TradeSkillUI API fallback
  pcall(function()
    if C_TradeSkillUI and C_TradeSkillUI.GetAllRecipeIDs and C_TradeSkillUI.GetRecipeInfo and C_TradeSkillUI.GetRecipeCooldown then
      local ids = C_TradeSkillUI.GetAllRecipeIDs()
      if type(ids) == "table" then
        for _, rid in ipairs(ids) do
          local info = C_TradeSkillUI.GetRecipeInfo(rid)
          if info and info.name and info.name:lower():find("transmute:") then
            local cd = C_TradeSkillUI.GetRecipeCooldown(rid)
            if type(cd) == "number" and cd > 30 then
              local clean = info.name:gsub("^Transmute:%s*", "")
              if clean:lower():find("iron") or clean:lower():find("mithril") then
                if cd > lRem then lRem = math.floor(cd); lName = clean end
              else
                if cd > gRem then gRem = math.floor(cd); gName = clean end
              end
            end
          end
        end
      end
    end
  end)

  return gRem, gName, lRem, lName
end

local function GetUndermineReals()
  local total = 0
  -- 1. Check Currency API
  pcall(function()
    if C_CurrencyInfo and C_CurrencyInfo.GetCurrencyListSize and C_CurrencyInfo.GetCurrencyListInfo then
      local n = C_CurrencyInfo.GetCurrencyListSize() or 0
      for i = 1, n do
        local info = C_CurrencyInfo.GetCurrencyListInfo(i)
        if info and info.name and info.name:lower():find("undermine real") and info.quantity then
          total = info.quantity
          break
        end
      end
    end
  end)
  if total > 0 then return total end

  -- 2. Check Bag item count (Classic/Forever bag item fallback)
  pcall(function()
    if C_Container and C_Container.GetContainerNumSlots and C_Container.GetContainerItemInfo then
      for bag = 0, 4 do
        local slots = C_Container.GetContainerNumSlots(bag) or 0
        for slot = 1, slots do
          local info = C_Container.GetContainerItemInfo(bag, slot)
          if info and info.itemName and info.itemName:lower():find("undermine real") then
            total = total + (info.stackCount or 1)
          end
        end
      end
    end
  end)
  return total
end

local function CaptureSnapshot()
  if InCombatLockdown and InCombatLockdown() then return nil end

  local nowSec = time()
  local charName = UnitName("player") or "Unknown"
  local realmName = GetRealmName() or ""
  local gold = math.floor((GetMoney() or 0) / 10000)
  local reals = GetUndermineReals()

  -- Preserve previously detected readyAt timestamps if trade skill window isn't open right now
  local prev = WoWForeverHubSyncDB.last or {}
  local gRem, gName = 0, ""
  local lRem, lName = 0, ""

  -- Check direct spell cooldowns
  for _, sp in ipairs(GREATER_TRANSMUTES) do
    local r = SafeGetSpellRemaining(sp.id)
    if r > gRem then gRem = r; gName = sp.name end
  end
  for _, sp in ipairs(LESSER_TRANSMUTES) do
    local r = SafeGetSpellRemaining(sp.id)
    if r > lRem then lRem = r; lName = sp.name end
  end

  -- Check open TradeSkill window
  local tsGRem, tsGName, tsLRem, tsLName = ScanTradeSkillCooldowns()
  if tsGRem > gRem then gRem = tsGRem; gName = tsGName end
  if tsLRem > lRem then lRem = tsLRem; lName = tsLName end

  -- Fallback to stored future timestamp if API didn't expose it while Alchemy window is closed
  local gReadyAt = (gRem > 0) and (nowSec + gRem) or 0
  if gReadyAt == 0 and prev.greaterReadyAt and prev.greaterReadyAt > nowSec then
    gReadyAt = prev.greaterReadyAt
    gName = prev.greaterType or "Greater"
    gRem = gReadyAt - nowSec
  end

  local lReadyAt = (lRem > 0) and (nowSec + lRem) or 0
  if lReadyAt == 0 and prev.lesserReadyAt and prev.lesserReadyAt > nowSec then
    lReadyAt = prev.lesserReadyAt
    lName = prev.lesserType or "Lesser"
    lRem = lReadyAt - nowSec
  end

  local json = string.format(
    '{"source":"wowhub-sync","version":1,"charName":"%s","realm":"%s","timestamp":%d,"gold":%d,"reals":%d,"greaterReadyAt":%d,"greaterType":"%s","greaterRemSec":%d,"lesserReadyAt":%d,"lesserType":"%s","lesserRemSec":%d}',
    EscapeJson(charName),
    EscapeJson(realmName),
    nowSec,
    gold,
    reals,
    gReadyAt,
    EscapeJson(gName),
    gRem,
    lReadyAt,
    EscapeJson(lName),
    lRem
  )

  WoWForeverHubSyncDB.last = {
    charName = charName,
    realm = realmName,
    timestamp = nowSec,
    gold = gold,
    reals = reals,
    greaterReadyAt = gReadyAt,
    greaterType = gName,
    lesserReadyAt = lReadyAt,
    lesserType = lName
  }
  WoWForeverHubSyncDB.json = json
  return json, gRem, gName, lRem, gold, reals
end

-- Simple /hub Copy Popup Frame
local copyFrame = nil
local function ShowCopyPopup(jsonStr, summaryText)
  if not copyFrame then
    copyFrame = CreateFrame("Frame", "WoWForeverHubCopyFrame", UIParent, "BackdropTemplate")
    copyFrame:SetSize(480, 175)
    copyFrame:SetPoint("CENTER")
    copyFrame:SetBackdrop({
      bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
      edgeFile = "Interface\\DialogFrame\\UI-DialogBox-Border",
      tile = true, tileSize = 32, edgeSize = 24,
      insets = { left = 6, right = 6, top = 6, bottom = 6 }
    })
    copyFrame:SetMovable(true)
    copyFrame:EnableMouse(true)
    copyFrame:RegisterForDrag("LeftButton")
    copyFrame:SetScript("OnDragStart", copyFrame.StartMoving)
    copyFrame:SetScript("OnDragStop", copyFrame.StopMovingOrSizing)
    copyFrame:SetFrameStrata("DIALOG")

    local title = copyFrame:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
    title:SetPoint("TOP", 0, -14)
    title:SetText("WoW Forever Hub Sync (/hub)")

    copyFrame.sub = copyFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
    copyFrame.sub:SetPoint("TOP", title, "BOTTOM", 0, -6)

    local editBox = CreateFrame("EditBox", nil, copyFrame, "InputBoxTemplate")
    editBox:SetSize(430, 32)
    editBox:SetPoint("CENTER", 0, -4)
    editBox:SetAutoFocus(true)
    editBox:SetScript("OnEscapePressed", function() copyFrame:Hide() end)
    copyFrame.editBox = editBox

    local closeBtn = CreateFrame("Button", nil, copyFrame, "UIPanelButtonTemplate")
    closeBtn:SetSize(90, 24)
    closeBtn:SetPoint("BOTTOM", 0, 14)
    closeBtn:SetText("Close")
    closeBtn:SetScript("OnClick", function() copyFrame:Hide() end)
  end

  copyFrame.sub:SetText(summaryText .. "  |  Press Ctrl+C, then paste in app!")
  copyFrame.editBox:SetText(jsonStr)
  copyFrame:Show()
  copyFrame.editBox:SetFocus()
  copyFrame.editBox:HighlightText()
end

local function FormatSec(sec)
  if sec <= 0 then return "READY" end
  local h = math.floor(sec / 3600)
  local m = math.floor((sec % 3600) / 60)
  return string.format("%dh %dm", h, m)
end

-- Event Listener
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:RegisterEvent("PLAYER_LOGOUT")
f:RegisterEvent("TRADE_SKILL_SHOW")
f:RegisterEvent("TRADE_SKILL_UPDATE")
f:RegisterEvent("UNIT_SPELLCAST_SUCCEEDED")
f:RegisterEvent("PLAYER_MONEY")
f:RegisterEvent("CURRENCY_DISPLAY_UPDATE")

f:SetScript("OnEvent", function(_, event, unit, _, spellId)
  if event == "UNIT_SPELLCAST_SUCCEEDED" then
    if unit ~= "player" then return end
    -- Immediately stamp exact timer if player just cast a known transmute
    local nowSec = time()
    if spellId == 1317279 then
      WoWForeverHubSyncDB.last = WoWForeverHubSyncDB.last or {}
      WoWForeverHubSyncDB.last.greaterReadyAt = nowSec + (48 * 3600)
      WoWForeverHubSyncDB.last.greaterType = "Legionite"
    elseif spellId == 17187 then
      WoWForeverHubSyncDB.last = WoWForeverHubSyncDB.last or {}
      WoWForeverHubSyncDB.last.greaterReadyAt = nowSec + (48 * 3600)
      WoWForeverHubSyncDB.last.greaterType = "Arcanite"
    elseif spellId == 17560 then
      WoWForeverHubSyncDB.last = WoWForeverHubSyncDB.last or {}
      WoWForeverHubSyncDB.last.greaterReadyAt = nowSec + (23 * 3600)
      WoWForeverHubSyncDB.last.greaterType = "Undeath -> Water"
    elseif spellId == 11479 or spellId == 11480 then
      WoWForeverHubSyncDB.last = WoWForeverHubSyncDB.last or {}
      WoWForeverHubSyncDB.last.lesserReadyAt = nowSec + 3600
      WoWForeverHubSyncDB.last.lesserType = "Lesser"
    end
  end
  CaptureSnapshot()
end)

SLASH_WOWHUBSYNC1 = "/hub"
SlashCmdList["WOWHUBSYNC"] = function()
  local json, gRem, gName, lRem, gold, reals = CaptureSnapshot()
  if not json then
    print("|cffff6666WoW Forever Hub Sync:|r Exit combat first, then run /hub.")
    return
  end
  local gLabel = (gRem > 0) and ((gName ~= "" and gName or "Greater") .. ": " .. FormatSec(gRem)) or "Greater Xmute: READY"
  local summary = string.format("%s | Gold: %dg | Reals: %d", gLabel, gold, reals)
  ShowCopyPopup(json, summary)
end
