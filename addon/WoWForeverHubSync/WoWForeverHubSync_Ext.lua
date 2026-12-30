-- ============================================================================
-- WoWForeverHubSync_Ext.lua (v2.5.0 — Interface: 16001 / WoW: Forever 1.60.1)
-- Modular extension loaded after WoWForeverHubSync.lua without modifying it:
--   • Live Profession Skill Ranks (GetProfessions / GetProfessionInfo +
--     C_TradeSkillUI fallback — never calls removed Classic GetSkillLineInfo!)
--   • Persistent Bank Equippable Gear Snapshot (BANKFRAME_OPENED / C_Container)
--   • Combat-safe (InCombatLockdown + pcall everywhere)
--   • Separate SavedVariables table (WoWForeverHubSyncExtDB) serialized as JSON
-- ============================================================================

local EXT_VERSION = "2.5.0"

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

  -- Keep existing professions if API returns nothing temporarily (e.g. zoning)
  if type(entry.professions) == "table" then
    for _, p in ipairs(entry.professions) do
      if type(p) == "table" and type(p.name) == "string" then
        upsertProfession(byLow, p.name, p.rank, p.maxRank, p.primary)
      end
    end
  end

  local foundAny = false

  -- Path 1: Mainline / Forever 12.1 GetProfessions() + GetProfessionInfo()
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

  -- Path 2: C_TradeSkillUI.GetAllProfessionTradeSkillLines (catches Forever/secondary edges)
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

  -- Path 3: Active open crafting window (instant 299 -> 300 skill-up capture!)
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

local function collectBankBagIds()
  local ids = {}
  local seen = {}
  local function add(bagId)
    if type(bagId) == "number" and not seen[bagId] then
      seen[bagId] = true
      ids[#ids + 1] = bagId
    end
  end

  if Enum and Enum.BagIndex then
    if type(Enum.BagIndex.Bank) == "number" then add(Enum.BagIndex.Bank) end
    for i = 1, 7 do
      local k = "BankBag_" .. i
      if type(Enum.BagIndex[k]) == "number" then add(Enum.BagIndex[k]) end
    end
    for i = 1, 6 do
      local k = "CharacterBankTab_" .. i
      if type(Enum.BagIndex[k]) == "number" then add(Enum.BagIndex[k]) end
    end
  end

  -- Safe Classic / fallback indices
  add(-1)
  local firstBankBag = (NUM_TOTAL_EQUIPPED_BAG_SLOTS or NUM_BAG_SLOTS or 4) + 1
  local numBankBags = NUM_BANKBAGSLOTS or 7
  for i = firstBankBag, firstBankBag + numBankBags - 1 do
    add(i)
  end
  return ids
end

local bankIsOpen = false

local function scanBankGear(entry)
  if not bankIsOpen then return false end
  if InCombatLockdown and InCombatLockdown() then return false end
  if not (C_Container and C_Container.GetContainerNumSlots) then return false end

  local found = {}
  local seenItem = {}
  local totalSlotsSeen = 0

  for _, bagId in ipairs(collectBankBagIds()) do
    local okN, numSlots = pcall(C_Container.GetContainerNumSlots, bagId)
    if okN and type(numSlots) == "number" and numSlots > 0 then
      totalSlotsSeen = totalSlotsSeen + numSlots
      for slot = 1, numSlots do
        local itemId = 0
        local itemLink = nil
        if C_Container.GetContainerItemID then
          local okId, rawId = pcall(C_Container.GetContainerItemID, bagId, slot)
          if okId and type(rawId) == "number" then itemId = rawId end
        end
        if C_Container.GetContainerItemLink then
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
            local dedupeKey = tostring(itemId) .. ":" .. tostring(enchId)
            if not seenItem[dedupeKey] then
              seenItem[dedupeKey] = true
              found[#found + 1] = {
                id = itemId,
                equipLoc = equipLoc,
                enchant = enchId,
              }
            end
          end
        end
      end
    end
  end

  -- Only commit if the bank actually reported slots (prevents blank wipe during close/teardown)
  if totalSlotsSeen > 0 then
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

local function runExtScan(includeBank)
  local entry = ensureExtCharEntry()
  scanProfessionRanks(entry)
  if includeBank and bankIsOpen then
    scanBankGear(entry)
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
safeRegister("PLAYER_LOGOUT")

local lastBankScan = 0

extFrame:SetScript("OnEvent", function(_self, event)
  if event == "BANKFRAME_OPENED" then
    bankIsOpen = true
    runExtScan(true)
    lastBankScan = time()
  elseif event == "BANKFRAME_CLOSED" then
    if bankIsOpen then
      runExtScan(true)
    end
    bankIsOpen = false
  elseif event == "PLAYERBANKSLOTS_CHANGED" then
    if bankIsOpen and (time() - lastBankScan >= 1) then
      lastBankScan = time()
      runExtScan(true)
    end
  elseif event == "PLAYER_LOGOUT" then
    runExtScan(false)
  else
    runExtScan(false)
  end
end)

-- Slash command for quick verification: /hubext [scan]
SLASH_WOWHUBEXT1 = "/hubext"
SlashCmdList["WOWHUBEXT"] = function(msg)
  local cmd = tostring(msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  local entry = runExtScan(bankIsOpen)
  local profParts = {}
  for _, p in ipairs(entry.professions or {}) do
    local tag = p.primary and "" or " (Sec)"
    profParts[#profParts + 1] = string.format("%s %d/%d%s", p.name, p.rank, p.maxRank, tag)
  end
  local profLine = (#profParts > 0) and table.concat(profParts, ", ") or "none detected yet"
  local bankCount = #(entry.bankItems or {})
  local prefix = "|cff38bdf8[WoWHubSync v" .. EXT_VERSION .. "]|r "
  DEFAULT_CHAT_FRAME:AddMessage(prefix .. "Professions: " .. profLine)
  DEFAULT_CHAT_FRAME:AddMessage(prefix .. "Cached Bank Gear: " .. tostring(bankCount) .. " equippable item(s)" .. (cmd == "scan" and " (rescanned)" or ""))
end
