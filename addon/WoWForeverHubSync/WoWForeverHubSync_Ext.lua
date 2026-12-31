-- ============================================================================
-- WoWForeverHubSync_Ext.lua (v2.5.1 — Interface: 16001 / WoW: Forever 1.60.1)
-- Modular extension loaded after WoWForeverHubSync.lua without modifying it:
--   • Live Profession Skill Ranks (GetProfessions / GetProfessionInfo +
--     C_TradeSkillUI fallback — never calls removed Classic GetSkillLineInfo!)
--   • Persistent Bank Equippable Gear Snapshot supporting BOTH WoW: Forever
--     Character Bank Tabs (C_Bank + PLAYER_INTERACTION_MANAGER_FRAME_SHOW)
--     AND Classic Bank bags (BANK_CONTAINER + bank bag slots)
--   • Extracts item names synchronously from hyperlinks ([Item Name])
--   • Combat-safe (InCombatLockdown + pcall everywhere)
--   • Separate SavedVariables table (WoWForeverHubSyncExtDB) serialized as JSON
-- ============================================================================

local EXT_VERSION = "2.5.1"

local PRIMARY_PROF_NAMES = {
  ["alchemy"] = true,
  ["blacksmithing"] = true,
  ["enchanting"] = true,
  ["engineering"] = true,
  ["herbalism"] = true,
  ["leatherworking"] = true,
  ["mining"] = true,
  ["skinning"] = true,
  ["tailoring"] = true,
  ["jewelcrafting"] = true,
  ["inscription"] = true,
}

local function jsonEscape(str)
  local s = tostring(str or "")
  s = s:gsub("\\", "\\\\")
  s = s:gsub('"', '\\"')
  s = s:gsub("\r", "\\r")
  s = s:gsub("\n", "\\n")
  s = s:gsub("\t", "\\t")
  return s
end

local function encodeJsonValue(v)
  local t = type(v)
  if t == "string" then
    return '"' .. jsonEscape(v) .. '"'
  elseif t == "number" then
    if v ~= v or v == math.huge or v == -math.huge then
      return "0"
    end
    if math.floor(v) == v then return string.format("%.0f", v) end
    return tostring(v)
  elseif t == "boolean" then
    return v and "true" or "false"
  elseif t == "table" then
    local isArray = true
    local maxIdx = 0
    local count = 0
    for k, _ in pairs(v) do
      if type(k) ~= "number" or k < 1 or math.floor(k) ~= k then
        isArray = false
        break
      end
      if k > maxIdx then maxIdx = k end
      count = count + 1
    end
    if isArray and count == maxIdx then
      local parts = {}
      for i = 1, maxIdx do
        parts[i] = encodeJsonValue(v[i])
      end
      return "[" .. table.concat(parts, ",") .. "]"
    else
      local keys = {}
      for k, _ in pairs(v) do
        keys[#keys + 1] = k
      end
      table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
      local parts = {}
      for _, k in ipairs(keys) do
        parts[#parts + 1] = '"' .. jsonEscape(k) .. '":' .. encodeJsonValue(v[k])
      end
      return "{" .. table.concat(parts, ",") .. "}"
    end
  end
  return "null"
end

local function getExtCharIdentity()
  local name = ""
  local realm = ""
  local okN, rawName = pcall(UnitName, "player")
  if okN and type(rawName) == "string" then name = rawName end
  local okR, rawRealm = pcall(GetRealmName)
  if okR and type(rawRealm) == "string" then realm = rawRealm end
  if name == "" then name = "Unknown" end
  if realm == "" then realm = "Forever" end
  local key = realm .. "-" .. name
  return key, name, realm
end

local function ensureExtCharEntry()
  WoWForeverHubSyncExtDB = WoWForeverHubSyncExtDB or {}
  WoWForeverHubSyncExtDB.chars = WoWForeverHubSyncExtDB.chars or {}
  local key, name, realm = getExtCharIdentity()
  local entry = WoWForeverHubSyncExtDB.chars[key]
  if type(entry) ~= "table" then
    entry = {
      charKey = key,
      charName = name,
      realm = realm,
      professions = {},
      bankItems = {},
      bankScannedAt = 0,
      version = EXT_VERSION,
    }
    WoWForeverHubSyncExtDB.chars[key] = entry
  end
  entry.charKey = key
  entry.charName = name
  entry.realm = realm
  entry.version = EXT_VERSION
  return entry
end

local function upsertProfession(byLowName, name, rank, maxRank, primaryFlag)
  if type(name) ~= "string" or name == "" then return end
  local r = tonumber(rank) or 0
  local m = tonumber(maxRank) or 0
  if m <= 0 and r <= 0 then return end
  local low = name:lower()
  local isPrimary = primaryFlag
  if isPrimary == nil then
    isPrimary = PRIMARY_PROF_NAMES[low] and true or false
  end
  local existing = byLowName[low]
  if not existing or r > existing.rank or (r == existing.rank and m > existing.maxRank) then
    byLowName[low] = {
      name = name,
      rank = r,
      maxRank = m,
      primary = isPrimary and true or false,
    }
  end
end

local function scanProfessionRanks(entry)
  if InCombatLockdown and InCombatLockdown() then return false end
  local byLow = {}

  if type(entry.professions) == "table" then
    for _, p in ipairs(entry.professions) do
      if type(p) == "table" and type(p.name) == "string" then
        upsertProfession(byLow, p.name, p.rank, p.maxRank, p.primary)
      end
    end
  end

  local foundAny = false

  if GetProfessions and GetProfessionInfo then
    local ok, p1, p2, p3, p4, p5, p6 = pcall(GetProfessions)
    if ok then
      local slots = {
        { idx = p1, primary = true },
        { idx = p2, primary = true },
        { idx = p3, primary = false },
        { idx = p4, primary = false },
        { idx = p5, primary = false },
        { idx = p6, primary = false },
      }
      for _, sl in ipairs(slots) do
        if type(sl.idx) == "number" then
          local okI, pname, _icon, skillLevel, maxSkillLevel = pcall(GetProfessionInfo, sl.idx)
          if okI and type(pname) == "string" and pname ~= "" then
            upsertProfession(byLow, pname, skillLevel, maxSkillLevel, sl.primary)
            foundAny = true
          end
        end
      end
    end
  end

  if C_TradeSkillUI and C_TradeSkillUI.GetAllProfessionTradeSkillLines and C_TradeSkillUI.GetProfessionInfoBySkillLineID then
    local okL, lineIds = pcall(C_TradeSkillUI.GetAllProfessionTradeSkillLines)
    if okL and type(lineIds) == "table" then
      for _, lineId in ipairs(lineIds) do
        local okP, info = pcall(C_TradeSkillUI.GetProfessionInfoBySkillLineID, lineId)
        if okP and type(info) == "table" and type(info.professionName) == "string" and info.professionName ~= "" then
          local sl = tonumber(info.skillLevel) or 0
          local ml = tonumber(info.maxSkillLevel) or 0
          if sl > 0 or ml > 0 then
            upsertProfession(byLow, info.professionName, sl, ml, nil)
            foundAny = true
          end
        end
      end
    end
  end

  if C_TradeSkillUI and C_TradeSkillUI.GetBaseProfessionInfo then
    local okB, binfo = pcall(C_TradeSkillUI.GetBaseProfessionInfo)
    if okB and type(binfo) == "table" and type(binfo.professionName) == "string" and binfo.professionName ~= "" then
      local sl = tonumber(binfo.skillLevel) or 0
      local ml = tonumber(binfo.maxSkillLevel) or 0
      if sl > 0 then
        upsertProfession(byLow, binfo.professionName, sl, ml, nil)
        foundAny = true
      end
    end
  end

  local list = {}
  for _, rec in pairs(byLow) do
    list[#list + 1] = rec
  end
  table.sort(list, function(a, b)
    if a.primary ~= b.primary then return a.primary end
    return a.name < b.name
  end)

  if #list > 0 then
    entry.professions = list
  end
  return foundAny
end

local function isEquippableItem(itemId)
  if not itemId or itemId <= 0 then return false, "" end
  local equipLoc = ""
  if C_Item and C_Item.GetItemInfoInstant then
    local ok, _, _, _, loc = pcall(C_Item.GetItemInfoInstant, itemId)
    if ok and type(loc) == "string" then equipLoc = loc end
  elseif GetItemInfoInstant then
    local ok, _, _, _, loc = pcall(GetItemInfoInstant, itemId)
    if ok and type(loc) == "string" then equipLoc = loc end
  end
  if equipLoc == "" or equipLoc == "INVTYPE_NON_EQUIP" or equipLoc == "INVTYPE_NON_EQUIP_IGNORE" or equipLoc == "INVTYPE_BAG" or equipLoc == "INVTYPE_QUIVER" then
    return false, ""
  end
  return true, equipLoc
end

local function parseEnchantFromLink(link)
  if type(link) ~= "string" then return 0 end
  local ench = link:match("item:%d+:(%d+)")
  local num = tonumber(ench) or 0
  return num > 0 and num or 0
end

local function parseNameFromLink(link, itemId)
  if type(link) == "string" then
    local bracketed = link:match("%[(.-)%]")
    if bracketed and bracketed ~= "" then return bracketed end
  end
  if itemId and itemId > 0 then
    if C_Item and C_Item.GetItemNameByID then
      local ok, nm = pcall(C_Item.GetItemNameByID, itemId)
      if ok and type(nm) == "string" and nm ~= "" then return nm end
    end
    if GetItemInfo then
      local ok, nm = pcall(GetItemInfo, itemId)
      if ok and type(nm) == "string" and nm ~= "" then return nm end
    end
  end
  return ""
end

local function collectBankBagIds()
  local ids = {}
  local seen = {}
  local function add(bagId)
    if type(bagId) == "number" and not seen[bagId] then
      seen[bagId] = true
      ids[#ids + 1] = bagId
    end
  end

  -- 1. Authoritative Retail / WoW: Forever 16001 Character Bank Tabs (C_Bank)
  if C_Bank then
    local charBankType = (Enum and Enum.BankType and Enum.BankType.Character) or 0
    if C_Bank.FetchPurchasedBankTabIDs then
      local okIds, tabIds = pcall(C_Bank.FetchPurchasedBankTabIDs, charBankType)
      if okIds and type(tabIds) == "table" then
        for _, tid in ipairs(tabIds) do
          add(tid)
        end
      end
    end
    if C_Bank.FetchPurchasedBankTabData then
      local okData, tabData = pcall(C_Bank.FetchPurchasedBankTabData, charBankType)
      if okData and type(tabData) == "table" then
        for _, tab in ipairs(tabData) do
          if type(tab) == "table" and type(tab.ID) == "number" then
            add(tab.ID)
          end
        end
      end
    end
  end

  -- 2. Dynamic Enum.BagIndex scan (handles CharacterBankTab_1..6, Characterbanktab_1..6, Bank, BankBag_1..7)
  if Enum and Enum.BagIndex then
    for k, val in pairs(Enum.BagIndex) do
      if type(k) == "string" and type(val) == "number" then
        local low = k:lower()
        if low:find("bank") and not low:find("account") and not low:find("warband") then
          add(val)
        end
      end
    end
  end

  -- 3. Classic Bank fallback (BANK_CONTAINER = -1 and bank bag slots 5..11 or 6..12)
  add(BANK_CONTAINER or -1)
  local firstBankBag = (NUM_TOTAL_EQUIPPED_BAG_SLOTS or NUM_BAG_SLOTS or 4) + 1
  local numBankBags = NUM_BANKBAGSLOTS or 7
  for i = firstBankBag, firstBankBag + numBankBags - 1 do
    add(i)
  end
  return ids
end

local bankIsOpen = false
local lastBankBagsScanned = 0
local lastBankSlotsScanned = 0

local function isBankCurrentlyOpen()
  if bankIsOpen then return true end
  if BankFrame and BankFrame.IsShown then
    local ok, shown = pcall(BankFrame.IsShown, BankFrame)
    if ok and shown then return true end
  end
  if C_PlayerInteractionManager and C_PlayerInteractionManager.IsInteractingWithNpcOfType then
    local bankerType = (Enum and Enum.PlayerInteractionType and Enum.PlayerInteractionType.Banker) or 8
    local ok, interacting = pcall(C_PlayerInteractionManager.IsInteractingWithNpcOfType, bankerType)
    if ok and interacting then return true end
  end
  return false
end

local function scanBankGear(entry, forceProbe)
  if not forceProbe and not isBankCurrentlyOpen() then return false end
  if InCombatLockdown and InCombatLockdown() then return false end
  if not (C_Container and C_Container.GetContainerNumSlots) then return false end

  local found = {}
  local seenItem = {}
  local totalSlotsSeen = 0
  local nonEmptyBags = 0

  for _, bagId in ipairs(collectBankBagIds()) do
    local okN, numSlots = pcall(C_Container.GetContainerNumSlots, bagId)
    if okN and type(numSlots) == "number" and numSlots > 0 then
      nonEmptyBags = nonEmptyBags + 1
      totalSlotsSeen = totalSlotsSeen + numSlots
      for slot = 1, numSlots do
        local itemId = 0
        local itemLink = nil
        if C_Container.GetContainerItemInfo then
          local okInfo, info = pcall(C_Container.GetContainerItemInfo, bagId, slot)
          if okInfo and type(info) == "table" then
            if type(info.itemID) == "number" then itemId = info.itemID end
            if type(info.hyperlink) == "string" then itemLink = info.hyperlink end
          end
        end
        if itemId == 0 and C_Container.GetContainerItemID then
          local okId, rawId = pcall(C_Container.GetContainerItemID, bagId, slot)
          if okId and type(rawId) == "number" then itemId = rawId end
        end
        if not itemLink and C_Container.GetContainerItemLink then
          local okLk, rawLk = pcall(C_Container.GetContainerItemLink, bagId, slot)
          if okLk and type(rawLk) == "string" then itemLink = rawLk end
        end
        if itemId == 0 and itemLink then
          local mId = itemLink:match("item:(%d+)")
          if mId then itemId = tonumber(mId) or 0 end
        end
        if itemId > 0 then
          local equippable, equipLoc = isEquippableItem(itemId)
          if equippable then
            local enchId = parseEnchantFromLink(itemLink)
            local itemName = parseNameFromLink(itemLink, itemId)
            local dedupeKey = tostring(itemId) .. ":" .. tostring(enchId)
            if not seenItem[dedupeKey] then
              seenItem[dedupeKey] = true
              found[#found + 1] = {
                id = itemId,
                name = itemName,
                equipLoc = equipLoc,
                enchant = enchId,
              }
            end
          end
        end
      end
    end
  end

  if totalSlotsSeen > 0 then
    lastBankBagsScanned = nonEmptyBags
    lastBankSlotsScanned = totalSlotsSeen
    entry.bankItems = found
    entry.bankScannedAt = time()
    return true
  end
  return false
end

local function flushExtJson()
  WoWForeverHubSyncExtDB = WoWForeverHubSyncExtDB or {}
  WoWForeverHubSyncExtDB.chars = WoWForeverHubSyncExtDB.chars or {}
  local payload = {
    version = EXT_VERSION,
    timestamp = time(),
    chars = WoWForeverHubSyncExtDB.chars,
  }
  WoWForeverHubSyncExtDB.json = encodeJsonValue(payload)
end

local function runExtScan(includeBank, forceProbe)
  local entry = ensureExtCharEntry()
  scanProfessionRanks(entry)
  if includeBank and (forceProbe or isBankCurrentlyOpen()) then
    scanBankGear(entry, forceProbe)
  end
  flushExtJson()
  return entry
end

-- Event frame (guarded RegisterEvent for WoW: Forever 16001 safety)
local extFrame = CreateFrame("Frame")
local function safeRegister(ev)
  pcall(extFrame.RegisterEvent, extFrame, ev)
end

safeRegister("PLAYER_ENTERING_WORLD")
safeRegister("SKILL_LINES_CHANGED")
safeRegister("CHAT_MSG_SKILL")
safeRegister("TRADE_SKILL_SHOW")
safeRegister("TRADE_SKILL_LIST_UPDATE")
safeRegister("TRADE_SKILL_DATA_SOURCE_CHANGED")
safeRegister("BANKFRAME_OPENED")
safeRegister("BANKFRAME_CLOSED")
safeRegister("PLAYERBANKSLOTS_CHANGED")
safeRegister("PLAYER_INTERACTION_MANAGER_FRAME_SHOW")
safeRegister("PLAYER_INTERACTION_MANAGER_FRAME_HIDE")
safeRegister("BAG_UPDATE_DELAYED")
safeRegister("BANK_TABS_CHANGED")
safeRegister("BANK_TAB_SETTINGS_UPDATED")
safeRegister("PLAYER_LOGOUT")

local lastBankScan = 0

local function onBankOpened()
  bankIsOpen = true
  lastBankScan = time()
  runExtScan(true, true)
  -- Delayed rescan 0.5s later in case C_Bank Character Bank Tabs hydrate asynchronously
  if C_Timer and C_Timer.After then
    C_Timer.After(0.5, function()
      if isBankCurrentlyOpen() then
        runExtScan(true, true)
      end
    end)
  end
end

local function onBankClosed()
  if bankIsOpen then
    runExtScan(true, true)
  end
  bankIsOpen = false
end

local function isBankerInteraction(interactionType)
  local bankerEnum = (Enum and Enum.PlayerInteractionType and Enum.PlayerInteractionType.Banker) or 8
  return interactionType == bankerEnum
end

extFrame:SetScript("OnEvent", function(_self, event, arg1)
  if event == "BANKFRAME_OPENED" then
    onBankOpened()
  elseif event == "BANKFRAME_CLOSED" then
    onBankClosed()
  elseif event == "PLAYER_INTERACTION_MANAGER_FRAME_SHOW" then
    if isBankerInteraction(arg1) then
      onBankOpened()
    end
  elseif event == "PLAYER_INTERACTION_MANAGER_FRAME_HIDE" then
    if isBankerInteraction(arg1) then
      onBankClosed()
    end
  elseif event == "PLAYERBANKSLOTS_CHANGED" or event == "BAG_UPDATE_DELAYED" or event == "BANK_TABS_CHANGED" or event == "BANK_TAB_SETTINGS_UPDATED" then
    if isBankCurrentlyOpen() and (time() - lastBankScan >= 1) then
      lastBankScan = time()
      runExtScan(true, true)
    end
  elseif event == "PLAYER_LOGOUT" then
    runExtScan(false, false)
  else
    runExtScan(false, false)
  end
end)

-- Slash command for quick verification: /hubext [scan]
SLASH_WOWHUBEXT1 = "/hubext"
SlashCmdList["WOWHUBEXT"] = function(msg)
  local cmd = tostring(msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  local openNow = isBankCurrentlyOpen()
  local entry = runExtScan(openNow or cmd == "scan", openNow or cmd == "scan")
  local profParts = {}
  for _, p in ipairs(entry.professions or {}) do
    local tag = p.primary and "" or " (Sec)"
    profParts[#profParts + 1] = string.format("%s %d/%d%s", p.name, p.rank, p.maxRank, tag)
  end
  local profLine = (#profParts > 0) and table.concat(profParts, ", ") or "none detected yet"
  local bankItems = entry.bankItems or {}
  local bankCount = #bankItems
  local prefix = "|cff38bdf8[WoWHubSync v" .. EXT_VERSION .. "]|r "
  DEFAULT_CHAT_FRAME:AddMessage(prefix .. "Professions: " .. profLine)
  local bankExtra = ""
  if lastBankSlotsScanned > 0 then
    bankExtra = string.format(" (scanned %d tab/bag(s), %d slots)", lastBankBagsScanned, lastBankSlotsScanned)
  elseif bankCount == 0 and not openNow then
    bankExtra = " — open your Bank once, then /reload"
  end
  DEFAULT_CHAT_FRAME:AddMessage(prefix .. "Cached Bank Gear: " .. tostring(bankCount) .. " equippable item(s)" .. bankExtra)
  if bankCount > 0 then
    local sample = {}
    for i = 1, math.min(5, bankCount) do
      local it = bankItems[i]
      sample[#sample + 1] = (it.name and it.name ~= "") and it.name or ("#" .. tostring(it.id))
    end
    local more = bankCount > 5 and (" +" .. tostring(bankCount - 5) .. " more") or ""
    DEFAULT_CHAT_FRAME:AddMessage(prefix .. "Bank Sample: " .. table.concat(sample, ", ") .. more)
  end
end
