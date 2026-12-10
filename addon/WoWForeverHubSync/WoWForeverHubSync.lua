-- WoW Forever Hub Sync v1.0.3 (Interface 16001 / Mainline-based Forever UI)
-- Captures Alchemy Transmute cooldowns (Legionite 47h, Arcanite 47h, Undeath->Water 23h, Lesser 1h),
-- Gold, and Tarnished Undermine Reals.
-- v1.0.3 Fix: Never capture on PLAYER_LOGOUT (WoW returns GetMoney() == 0 during logout/reload teardown)
--             and refresh after PLAYER_ENTERING_WORLD so fresh-login balances are always loaded.

WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}

local ADDON_VERSION = "1.0.3"
local UNDERMINE_REAL_CURRENCY_ID = 3469
local UNDERMINE_REAL_ITEM_ID = 226404
local UINT32_SEC = 4294967.296      -- 2^32 / 1000 (WoW 32-bit ms clock wraparound)
local MAX_GREATER_SEC = 48 * 3600   -- Forever Greater Transmutes are 47h (1.958d)
local MAX_LESSER_SEC = 2 * 3600     -- Forever Lesser Transmutes are 1h

local GREATER_TRANSMUTES = {
  { id = 1317279, name = "Legionite Bar" },
  { id = 17187,   name = "Arcanite Bar" },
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

local sessionReady = false

local function EscapeJson(str)
  str = tostring(str or "")
  str = str:gsub("\\", "\\\\"):gsub('"', '\\"'):gsub("\n", "\\n"):gsub("\r", "")
  return str
end

local function FormatSec(sec)
  if not sec or sec <= 0 then return "READY" end
  local h = math.floor(sec / 3600)
  local m = math.floor((sec % 3600) / 60)
  return string.format("%dh %dm", h, m)
end

local function UnwrapRemaining(rawRem, maxAllowed)
  if type(rawRem) ~= "number" then return 0 end
  local rem = rawRem
  if rem > maxAllowed and rem > (UINT32_SEC - 72 * 3600) then
    rem = rem - UINT32_SEC
  end
  if rem > 30 and rem <= maxAllowed then
    return math.floor(rem)
  end
  return 0
end

local function SafeGetSpellRemaining(spellId, maxAllowed)
  if InCombatLockdown and InCombatLockdown() then return 0 end
  local ok, rem = pcall(function()
    local now = GetTime()
    local start, duration = 0, 0
    if C_Spell and C_Spell.GetSpellCooldown then
      local info = C_Spell.GetSpellCooldown(spellId)
      if info and type(info.startTime) == "number" and type(info.duration) == "number" then
        start = info.startTime
        duration = info.duration
      end
    elseif GetSpellCooldown then
      local s, d = GetSpellCooldown(spellId)
      if type(s) == "number" and type(d) == "number" then
        start = s
        duration = d
      end
    end

    if start > 0 and duration > 30 then
      if start > (now + 60) then
        start = start - UINT32_SEC
      end
      local left = (start + duration) - now
      return UnwrapRemaining(left, math.min(maxAllowed, duration + 60))
    end
    return 0
  end)
  if ok and type(rem) == "number" and rem > 0 then
    return rem
  end
  return 0
end

local function ClassifyTransmuteName(rawName)
  local clean = tostring(rawName or ""):gsub("^Transmute:%s*", "")
  local low = clean:lower()
  if low:find("iron") or low:find("mithril") then
    return "lesser", clean
  end
  return "greater", clean
end

local function ScanTradeSkillCooldowns()
  local gRem, gName, lRem, lName = 0, "", 0, ""
  if InCombatLockdown and InCombatLockdown() then return gRem, gName, lRem, lName end

  pcall(function()
    if C_TradeSkillUI and C_TradeSkillUI.GetRecipeInfo and C_TradeSkillUI.GetRecipeCooldown then
      local ids = nil
      if C_TradeSkillUI.GetAllRecipeIDs then
        ids = C_TradeSkillUI.GetAllRecipeIDs()
      end
      if (not ids or #ids == 0) and C_TradeSkillUI.GetFilteredRecipeIDs then
        ids = C_TradeSkillUI.GetFilteredRecipeIDs()
      end
      if type(ids) == "table" then
        for _, rid in ipairs(ids) do
          local info = C_TradeSkillUI.GetRecipeInfo(rid)
          if info and info.name and info.name:lower():find("transmute:") then
            local rawCd = C_TradeSkillUI.GetRecipeCooldown(rid)
            local bucket, clean = ClassifyTransmuteName(info.name)
            if bucket == "lesser" then
              local cd = UnwrapRemaining(rawCd, MAX_LESSER_SEC)
              if cd > lRem then lRem = cd; lName = clean end
            else
              local cd = UnwrapRemaining(rawCd, MAX_GREATER_SEC)
              if cd > gRem then gRem = cd; gName = clean end
            end
          end
        end
      end
    end
  end)

  if gRem == 0 and lRem == 0 then
    pcall(function()
      if GetNumTradeSkills and GetTradeSkillInfo and GetTradeSkillCooldown then
        local n = GetNumTradeSkills() or 0
        for i = 1, n do
          local name, skillType = GetTradeSkillInfo(i)
          if name and skillType ~= "header" and name:lower():find("transmute:") then
            local rawCd = GetTradeSkillCooldown(i)
            local bucket, clean = ClassifyTransmuteName(name)
            if bucket == "lesser" then
              local cd = UnwrapRemaining(rawCd, MAX_LESSER_SEC)
              if cd > lRem then lRem = cd; lName = clean end
            else
              local cd = UnwrapRemaining(rawCd, MAX_GREATER_SEC)
              if cd > gRem then gRem = cd; gName = clean end
            end
          end
        end
      end
    end)
  end

  return gRem, gName, lRem, lName
end

local function GetUndermineReals()
  local total = 0

  -- 1. Direct Currency ID lookup (WoW Forever Currency ID 3469)
  pcall(function()
    if C_CurrencyInfo and C_CurrencyInfo.GetCurrencyInfo then
      local info = C_CurrencyInfo.GetCurrencyInfo(UNDERMINE_REAL_CURRENCY_ID)
      if info and type(info.quantity) == "number" and info.quantity > 0 then
        total = info.quantity
      end
    end
  end)
  if total > 0 then return total end

  -- 2. Direct Bag/Bank Item Count lookup (WoW Forever Item ID 226404)
  pcall(function()
    if C_Item and C_Item.GetItemCount then
      local cnt = C_Item.GetItemCount(UNDERMINE_REAL_ITEM_ID, true)
      if type(cnt) == "number" and cnt > 0 then total = cnt end
    elseif GetItemCount then
      local cnt = GetItemCount(UNDERMINE_REAL_ITEM_ID, true)
      if type(cnt) == "number" and cnt > 0 then total = cnt end
    end
  end)
  if total > 0 then return total end

  -- 3. Currency list name scan fallback
  pcall(function()
    if C_CurrencyInfo and C_CurrencyInfo.GetCurrencyListSize and C_CurrencyInfo.GetCurrencyListInfo then
      local n = C_CurrencyInfo.GetCurrencyListSize() or 0
      for i = 1, n do
        local info = C_CurrencyInfo.GetCurrencyListInfo(i)
        if info and info.name and info.name:lower():find("undermine real") and type(info.quantity) == "number" then
          total = info.quantity
          break
        end
      end
    end
  end)
  if total > 0 then return total end

  -- 4. Bag name scan fallback
  pcall(function()
    if C_Container and C_Container.GetContainerNumSlots and C_Container.GetContainerItemInfo then
      for bag = 0, 4 do
        local slots = C_Container.GetContainerNumSlots(bag) or 0
        for slot = 1, slots do
          local info = C_Container.GetContainerItemInfo(bag, slot)
          if info and (info.itemID == UNDERMINE_REAL_ITEM_ID or (info.itemName and info.itemName:lower():find("undermine real"))) then
            total = total + (info.stackCount or 1)
          end
        end
      end
    end
  end)

  return total
end

local function CaptureSnapshot(sourceEvent)
  if InCombatLockdown and InCombatLockdown() then return nil end

  local nowSec = time()
  local charName = UnitName("player") or "Unknown"
  local realmName = GetRealmName() or ""

  WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
  local prev = WoWForeverHubSyncDB.last or {}
  local sameChar = (prev.charName == charName and prev.realm == realmName)

  -- Safely read money: GetMoney() returns 0 before PLAYER_ENTERING_WORLD and during logout teardown
  local rawCopper = 0
  pcall(function()
    if GetMoney then rawCopper = GetMoney() or 0 end
  end)
  local gold = math.floor(rawCopper / 10000)
  local goldVerified = (rawCopper > 0) or (sourceEvent == "PLAYER_MONEY") or (sourceEvent == "MANUAL_HUB" and sessionReady)

  if gold == 0 and not goldVerified and sameChar and type(prev.gold) == "number" and prev.gold > 0 then
    gold = prev.gold
  end

  local reals = GetUndermineReals()
  local realsVerified = (reals > 0) or (sourceEvent == "CURRENCY_DISPLAY_UPDATE") or (sourceEvent == "BAG_UPDATE_DELAYED") or (sourceEvent == "MANUAL_HUB" and sessionReady)

  if reals == 0 and not realsVerified and sameChar and type(prev.reals) == "number" and prev.reals > 0 then
    reals = prev.reals
  end

  local gRem, gName = 0, ""
  local lRem, lName = 0, ""

  for _, sp in ipairs(GREATER_TRANSMUTES) do
    local r = SafeGetSpellRemaining(sp.id, MAX_GREATER_SEC)
    if r > gRem then gRem = r; gName = sp.name end
  end
  for _, sp in ipairs(LESSER_TRANSMUTES) do
    local r = SafeGetSpellRemaining(sp.id, MAX_LESSER_SEC)
    if r > lRem then lRem = r; lName = sp.name end
  end

  local tsGRem, tsGName, tsLRem, tsLName = ScanTradeSkillCooldowns()
  if tsGRem > gRem then gRem = tsGRem; gName = tsGName end
  if tsLRem > lRem then lRem = tsLRem; lName = tsLName end

  local gReadyAt = (gRem > 0) and (nowSec + gRem) or 0
  if gReadyAt == 0 and sameChar and prev.greaterReadyAt and prev.greaterReadyAt > nowSec then
    local validRem = UnwrapRemaining(prev.greaterReadyAt - nowSec, MAX_GREATER_SEC)
    if validRem > 0 then
      gReadyAt = nowSec + validRem
      gName = prev.greaterType or "Greater"
      gRem = validRem
    end
  end

  local lReadyAt = (lRem > 0) and (nowSec + lRem) or 0
  if lReadyAt == 0 and sameChar and prev.lesserReadyAt and prev.lesserReadyAt > nowSec then
    local validRem = UnwrapRemaining(prev.lesserReadyAt - nowSec, MAX_LESSER_SEC)
    if validRem > 0 then
      lReadyAt = nowSec + validRem
      lName = prev.lesserType or "Lesser"
      lRem = validRem
    end
  end

  local json = string.format(
    '{"source":"wowhub-sync","version":1,"charName":"%s","realm":"%s","timestamp":%d,"gold":%d,"goldVerified":%s,"reals":%d,"realsVerified":%s,"greaterReadyAt":%d,"greaterType":"%s","greaterRemSec":%d,"lesserReadyAt":%d,"lesserType":"%s","lesserRemSec":%d}',
    EscapeJson(charName),
    EscapeJson(realmName),
    nowSec,
    gold,
    goldVerified and "true" or "false",
    reals,
    realsVerified and "true" or "false",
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
    local template = BackdropTemplateMixin and "BackdropTemplate" or nil
    copyFrame = CreateFrame("Frame", "WoWForeverHubCopyFrame", UIParent, template)
    copyFrame:SetSize(490, 178)
    copyFrame:SetPoint("CENTER")
    if copyFrame.SetBackdrop then
      copyFrame:SetBackdrop({
        bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
        edgeFile = "Interface\\DialogFrame\\UI-DialogBox-Border",
        tile = true, tileSize = 32, edgeSize = 24,
        insets = { left = 6, right = 6, top = 6, bottom = 6 }
      })
    end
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
    editBox:SetSize(440, 32)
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

  copyFrame.sub:SetText(summaryText .. "  |  Ctrl+C then paste in app")
  copyFrame.editBox:SetText(jsonStr)
  copyFrame:Show()
  copyFrame.editBox:SetFocus()
  copyFrame.editBox:HighlightText()
end

-- Register slash command FIRST
SLASH_WOWHUBSYNC1 = "/hub"
SlashCmdList["WOWHUBSYNC"] = function(msg)
  local cmd = tostring(msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  local json, gRem, gName, lRem, gold, reals = CaptureSnapshot("MANUAL_HUB")
  if not json then
    print("|cffff6666WoW Forever Hub Sync:|r Exit combat first, then run /hub.")
    return
  end
  local gLabel = (gRem > 0) and ((gName ~= "" and gName or "Greater") .. ": " .. FormatSec(gRem)) or "Greater Xmute: READY"
  if cmd == "debug" then
    local rawC = GetMoney and (GetMoney() or 0) or -1
    print("|cff38bdf8WoW Forever Hub Sync v" .. ADDON_VERSION .. " Debug:|r " .. gLabel .. " | Lesser: " .. FormatSec(lRem) .. " | Gold: " .. gold .. "g (rawCopper=" .. tostring(rawC) .. ") | Reals: " .. reals .. " | GetTime=" .. math.floor(GetTime()))
    return
  end
  local summary = string.format("%s | Gold: %dg | Reals: %d", gLabel, gold, reals)
  ShowCopyPopup(json, summary)
end

-- Guarded Event Registration (Intentionally EXCLUDES PLAYER_LOGOUT because GetMoney() returns 0 during teardown!)
local f = CreateFrame("Frame")
local EVENTS = {
  "PLAYER_ENTERING_WORLD",
  "TRADE_SKILL_SHOW",
  "TRADE_SKILL_LIST_UPDATE",
  "TRADE_SKILL_DATA_SOURCE_CHANGED",
  "UNIT_SPELLCAST_SUCCEEDED",
  "PLAYER_MONEY",
  "CURRENCY_DISPLAY_UPDATE",
  "BAG_UPDATE_DELAYED"
}

for _, evt in ipairs(EVENTS) do
  pcall(f.RegisterEvent, f, evt)
end

local greeted = false
f:SetScript("OnEvent", function(_, event, unit, _, spellId)
  if event == "PLAYER_ENTERING_WORLD" then
    sessionReady = true
    local function finishEntrySync()
      local _, gRem, gName, _, gold, reals = CaptureSnapshot("PLAYER_ENTERING_WORLD")
      if not greeted then
        greeted = true
        local gStr = (gRem and gRem > 0) and ((gName ~= "" and gName or "Greater") .. " CD: " .. FormatSec(gRem)) or "Xmute: READY"
        print(string.format("|cff38bdf8WoW Forever Hub Sync v%s loaded.|r %s | %dg | %d Reals — type |cfff5c451/hub|r or |cfff5c451/reload|r", ADDON_VERSION, gStr, gold or 0, reals or 0))
      end
    end
    finishEntrySync()
    if C_Timer and C_Timer.After then
      C_Timer.After(2, function() CaptureSnapshot("POST_LOAD_REFRESH") end)
    end
    return
  end

  if event == "UNIT_SPELLCAST_SUCCEEDED" then
    if unit ~= "player" then return end
    local nowSec = time()
    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.last = WoWForeverHubSyncDB.last or {}
    if spellId == 1317279 then
      WoWForeverHubSyncDB.last.greaterReadyAt = nowSec + (47 * 3600)
      WoWForeverHubSyncDB.last.greaterType = "Legionite Bar"
    elseif spellId == 17187 then
      WoWForeverHubSyncDB.last.greaterReadyAt = nowSec + (47 * 3600)
      WoWForeverHubSyncDB.last.greaterType = "Arcanite Bar"
    elseif spellId == 17560 then
      WoWForeverHubSyncDB.last.greaterReadyAt = nowSec + (23 * 3600)
      WoWForeverHubSyncDB.last.greaterType = "Undeath -> Water"
    elseif spellId == 11479 or spellId == 11480 then
      WoWForeverHubSyncDB.last.lesserReadyAt = nowSec + 3600
      WoWForeverHubSyncDB.last.lesserType = "Lesser"
    end
  end

  CaptureSnapshot(event)
end)
