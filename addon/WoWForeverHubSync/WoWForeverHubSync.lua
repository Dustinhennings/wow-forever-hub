-- WoWForeverHubSync v2.2.4 (Interface: 16001 — WoW: Forever)
-- Zero-manual multi-character & Equipment Manager auto-sync:
--   • Equipped gear + enchants + bag equipment (auto-builds /msim in the Hub)
--   • All Equipment Manager sets keyed by persistent equipmentSetID (rename-safe!)
--   • Level, XP, Rested XP, Resting status, Zone, Class, Race (combat-safe)
--   • Alchemy Transmutes, LW Salt Shaker, Tailoring Mooncloth, Known Alchemy Recipes
--   • Gold, Tarnished Undermine Reals, and Weekly Raid Lockouts
-- Auto-syncs on login, /reload, logout, leaving combat, and equipment set changes.

local ADDON_NAME = "WoWForeverHubSync"
local ADDON_VERSION = "2.2.4"
local UINT32_SEC = 4294967.296 -- 2^32 ms in seconds (guards GetTime wraparound)
local REAL_CURRENCY_ID = 3469
local REAL_ITEM_ID = 226404
local SALT_SHAKER_ITEM_ID = 15846
local MOONCLOTH_SPELL_ID = 18560

local GEAR_SLOT_IDS = { 1, 2, 3, 15, 5, 9, 10, 6, 7, 8, 11, 12, 13, 14, 16, 17, 18 }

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
local lastSaltShakerReadyAt = 0
local lastMoonclothReadyAt = 0

local cachedLevel = 1
local cachedXp = 0
local cachedXpMax = 0
local cachedRestedXp = 0
local cachedIsResting = false
local cachedZone = ""
local cachedClass = ""
local cachedRace = ""
local cachedTalents = ""
local cachedActiveTalentGroup = 1
local cachedTalentSpecs = {}

local cachedEquipped = {}
local cachedBags = {}
local cachedEquipSets = {}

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

local function encodeGearList(list)
  local parts = {}
  for i = 1, #list do
    local g = list[i]
    if g and g.id and g.id > 0 then
      local enchStr = (g.enchant and g.enchant ~= "") and ('"' .. escapeJsonStr(g.enchant) .. '"') or '""'
      if g.slot then
        parts[#parts + 1] = string.format('{"slot":%d,"id":%d,"enchant":%s}', tonumber(g.slot) or 0, tonumber(g.id) or 0, enchStr)
      else
        parts[#parts + 1] = string.format('{"id":%d,"enchant":%s}', tonumber(g.id) or 0, enchStr)
      end
    end
  end
  return "[" .. table.concat(parts, ",") .. "]"
end

local function encodeEquipSets(sets)
  local parts = {}
  for i = 1, #sets do
    local s = sets[i]
    if s and s.setId ~= nil then
      parts[#parts + 1] = string.format(
        '{"setId":%d,"name":"%s","isEquipped":%s,"items":%s}',
        tonumber(s.setId) or 0,
        escapeJsonStr(s.name or ("Set " .. tostring(s.setId))),
        s.isEquipped and "true" or "false",
        encodeGearList(s.items or {})
      )
    end
  end
  return "[" .. table.concat(parts, ",") .. "]"
end

local function encodeTalentSpecs(specs)
  local parts = {}
  for i = 1, #specs do
    local sp = specs[i]
    if sp and sp.talents and sp.talents ~= "" then
      parts[#parts + 1] = string.format(
        '{"group":%d,"label":"%s","talents":"%s"}',
        tonumber(sp.group) or i,
        escapeJsonStr(sp.label or ("Spec " .. tostring(sp.group or i))),
        escapeJsonStr(sp.talents)
      )
    end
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

local function getCharKey()
  local okN, name = pcall(UnitName, "player")
  local okR, realm = pcall(GetRealmName)
  name = (okN and name and tostring(name)) or "Unknown"
  realm = (okR and realm and tostring(realm)) or ""
  if realm ~= "" then
    return realm .. "-" .. name, name, realm
  end
  return name, name, ""
end

local function parseItemLinkInfo(link)
  if type(link) ~= "string" or link == "" then return nil, "" end
  local itemIdStr, enchStr = link:match("item:(%d+):(%d*)")
  local itemId = tonumber(itemIdStr)
  if not itemId or itemId <= 0 then return nil, "" end
  local enchId = (enchStr and enchStr ~= "" and enchStr ~= "0") and enchStr or ""
  return itemId, enchId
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

local function safeItemCooldown(itemId)
  if InCombatLockdown and InCombatLockdown() then return nil, nil end
  if C_Container and C_Container.GetItemCooldown then
    local ok, startTime, duration = pcall(C_Container.GetItemCooldown, itemId)
    if ok and type(startTime) == "number" and type(duration) == "number" then
      return startTime, duration
    end
  end
  if GetItemCooldown then
    local ok, startTime, duration = pcall(GetItemCooldown, itemId)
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
  local okT, nowGame = pcall(GetTime)
  if not okT or type(nowGame) ~= "number" then return 0 end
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

-- Level & XP telemetry is safe to read even during combat (prevents alt level lag!)
local function scanCharacterTelemetry()
  local okL, lvl = pcall(UnitLevel, "player")
  if okL and type(lvl) == "number" and lvl > 0 then cachedLevel = lvl end

  local okX, xp = pcall(UnitXP, "player")
  if okX and type(xp) == "number" and xp >= 0 then cachedXp = xp end

  local okM, xpMax = pcall(UnitXPMax, "player")
  if okM and type(xpMax) == "number" and xpMax >= 0 then cachedXpMax = xpMax end

  local okE, exh = pcall(GetXPExhaustion)
  if okE and type(exh) == "number" and exh >= 0 then
    cachedRestedXp = exh
  elseif okE and exh == nil then
    cachedRestedXp = 0
  end

  local okRest, resting = pcall(IsResting)
  if okRest then cachedIsResting = resting and true or false end

  local okZ, z = pcall(GetRealZoneText)
  if okZ and type(z) == "string" and z ~= "" then
    cachedZone = z
  else
    local okZ2, z2 = pcall(GetZoneText)
    if okZ2 and type(z2) == "string" and z2 ~= "" then cachedZone = z2 end
  end

  local okC, cls = pcall(UnitClass, "player")
  if okC and type(cls) == "string" and cls ~= "" then cachedClass = cls end

  local okRc, rc = pcall(UnitRace, "player")
  if okRc and type(rc) == "string" and rc ~= "" then cachedRace = rc end
end


local function detectActiveSpecGroup16001()
  if C_SpecializationInfo and C_SpecializationInfo.GetActiveSpecGroup then
    local ok, g = pcall(C_SpecializationInfo.GetActiveSpecGroup)
    if ok and type(g) == "number" and g >= 1 then return g end
  end
  if GetActiveTalentGroup then
    local ok, g = pcall(GetActiveTalentGroup)
    if ok and type(g) == "number" and g >= 1 then return g end
  end
  return 1
end

local function detectNumSpecGroups16001()
  if C_SpecializationInfo and C_SpecializationInfo.GetNumSpecGroups then
    local ok, n = pcall(C_SpecializationInfo.GetNumSpecGroups)
    if ok and type(n) == "number" and n >= 1 then return n end
  end
  if GetNumTalentGroups then
    local ok, n = pcall(GetNumTalentGroups)
    if ok and type(n) == "number" and n >= 1 then return n end
  end
  return 2
end

local function readClassicTalentGroupString(groupIndex)
  if not GetNumTalentTabs or not GetNumTalents or not GetTalentInfo then return "", "" end
  local okTabs, numTabs = pcall(GetNumTalentTabs)
  if not okTabs or type(numTabs) ~= "number" or numTabs <= 0 then return "", "" end

  local trees = {}
  local bestTabName = ""
  local bestTabPts = -1
  local totalPts = 0

  for t = 1, numTabs do
    local tabName = "Tree " .. tostring(t)
    if GetTalentTabInfo then
      local okTN, tn = pcall(GetTalentTabInfo, t, false, false, groupIndex)
      if not okTN or type(tn) ~= "string" or tn == "" then
        okTN, tn = pcall(GetTalentTabInfo, t)
      end
      if okTN and type(tn) == "string" and tn ~= "" then tabName = tn end
    end

    local okNum, numTal = pcall(GetNumTalents, t)
    local nodes = {}
    local tabPts = 0
    if okNum and type(numTal) == "number" and numTal > 0 then
      for i = 1, numTal do
        local okI, _, _, tier, col, rank
        if groupIndex ~= nil then
          okI, _, _, tier, col, rank = pcall(GetTalentInfo, t, i, false, false, groupIndex)
        end
        if not okI or type(rank) ~= "number" then
          okI, _, _, tier, col, rank = pcall(GetTalentInfo, t, i)
        end
        local r = (okI and type(rank) == "number") and rank or 0
        local tr = (okI and type(tier) == "number") and tier or i
        local cl = (okI and type(col) == "number") and col or 0
        tabPts = tabPts + r
        totalPts = totalPts + r
        nodes[#nodes + 1] = { tier = tr, col = cl, idx = i, rank = r }
      end
    end

    table.sort(nodes, function(a, b)
      if a.tier ~= b.tier then return a.tier < b.tier end
      if a.col ~= b.col then return a.col < b.col end
      return a.idx < b.idx
    end)

    local buf = {}
    for _, nd in ipairs(nodes) do
      buf[#buf + 1] = tostring(nd.rank)
    end
    trees[#trees + 1] = table.concat(buf, "")

    if tabPts > bestTabPts then
      bestTabPts = tabPts
      bestTabName = tabName
    end
  end

  if #trees == 0 or totalPts == 0 then return "", "" end
  return table.concat(trees, "-"), bestTabName
end

local function readTraitsTalentString16001()
  if not C_Traits or not C_Traits.GetConfigInfo or not C_Traits.GetTreeNodes or not C_Traits.GetNodeInfo then
    return "", ""
  end
  local configID = nil
  if C_ClassTalents and C_ClassTalents.GetActiveConfigID then
    local okC, cid = pcall(C_ClassTalents.GetActiveConfigID)
    if okC and type(cid) == "number" and cid > 0 then configID = cid end
  end
  if not configID and C_Traits.GetActiveConfigID then
    local okC, cid = pcall(C_Traits.GetActiveConfigID)
    if okC and type(cid) == "number" and cid > 0 then configID = cid end
  end
  if not configID then return "", "" end

  local okCfg, cfgInfo = pcall(C_Traits.GetConfigInfo, configID)
  if not okCfg or type(cfgInfo) ~= "table" or type(cfgInfo.treeIDs) ~= "table" or #cfgInfo.treeIDs == 0 then
    return "", ""
  end

  local treeID = cfgInfo.treeIDs[1]
  local okNodes, nodeIDs = pcall(C_Traits.GetTreeNodes, treeID)
  if not okNodes or type(nodeIDs) ~= "table" or #nodeIDs == 0 then return "", "" end

  local nodes = {}
  local totalRanks = 0
  for i, nid in ipairs(nodeIDs) do
    local okN, nInfo = pcall(C_Traits.GetNodeInfo, configID, nid)
    if okN and type(nInfo) == "table" then
      local r = tonumber(nInfo.activeRank or nInfo.currentRank or 0) or 0
      totalRanks = totalRanks + r
      local posY = tonumber(nInfo.posY or 0) or 0
      local posX = tonumber(nInfo.posX or 0) or 0
      nodes[#nodes + 1] = { posY = posY, posX = posX, id = tonumber(nid) or i, rank = r }
    end
  end
  if totalRanks == 0 or #nodes == 0 then return "", "" end

  -- Split nodes into the 3 side-by-side class trees by finding the 2 largest horizontal posX gaps
  local xSeen = {}
  local xs = {}
  for _, nd in ipairs(nodes) do
    if not xSeen[nd.posX] then
      xSeen[nd.posX] = true
      xs[#xs + 1] = nd.posX
    end
  end
  table.sort(xs)

  local treeBuckets = { {}, {}, {} }
  if #xs >= 6 then
    local gaps = {}
    for i = 1, #xs - 1 do
      gaps[#gaps + 1] = { diff = xs[i + 1] - xs[i], mid = (xs[i] + xs[i + 1]) / 2 }
    end
    table.sort(gaps, function(a, b) return a.diff > b.diff end)
    local split1 = gaps[1].mid
    local split2 = gaps[2].mid
    if split1 > split2 then split1, split2 = split2, split1 end
    for _, nd in ipairs(nodes) do
      if nd.posX < split1 then
        treeBuckets[1][#treeBuckets[1] + 1] = nd
      elseif nd.posX < split2 then
        treeBuckets[2][#treeBuckets[2] + 1] = nd
      else
        treeBuckets[3][#treeBuckets[3] + 1] = nd
      end
    end
  else
    treeBuckets = { nodes }
  end

  local treeStrs = {}
  for _, bucket in ipairs(treeBuckets) do
    table.sort(bucket, function(a, b)
      if a.posY ~= b.posY then return a.posY < b.posY end
      if a.posX ~= b.posX then return a.posX < b.posX end
      return a.id < b.id
    end)
    local buf = {}
    for _, nd in ipairs(bucket) do
      buf[#buf + 1] = tostring(nd.rank)
    end
    treeStrs[#treeStrs + 1] = table.concat(buf, "")
  end

  local label = tostring(cfgInfo.name or "")
  if label == "" then
    label = "Spec " .. tostring(detectActiveSpecGroup16001())
  end
  return table.concat(treeStrs, "-"), label
end

local function sumDigitsInStr(s)
  local total = 0
  for ch in tostring(s or ""):gmatch("%d") do
    total = total + (tonumber(ch) or 0)
  end
  return total
end

local function classifyTalentString(tStr)
  local parts = {}
  for part in tostring(tStr or ""):gmatch("[^-]+") do
    parts[#parts + 1] = part
  end
  local holyPts = (parts[2] and sumDigitsInStr(parts[2])) or 0
  local shadowPts = (parts[3] and sumDigitsInStr(parts[3])) or 0
  if shadowPts > holyPts then
    return "shadow", "Shadow"
  end
  return "holy", "Holy"
end

local function scanTalents()
  local charKey = getCharKey()
  WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
  WoWForeverHubSyncDB.talentsByChar = WoWForeverHubSyncDB.talentsByChar or {}
  WoWForeverHubSyncDB.talentsByChar[charKey] = WoWForeverHubSyncDB.talentsByChar[charKey] or {}
  local savedMap = WoWForeverHubSyncDB.talentsByChar[charKey]
  for k, v in pairs(savedMap) do
    if type(v) ~= "table" or type(v.talents) ~= "string" or not v.talents:find("-", 1, true) then
      savedMap[k] = nil
    end
  end

  local candidates = {}
  local activeStr = readClassicTalentGroupString(nil)
  if activeStr ~= "" then candidates[#candidates + 1] = activeStr end
  local g1Str = readClassicTalentGroupString(1)
  if g1Str ~= "" then candidates[#candidates + 1] = g1Str end
  local g2Str = readClassicTalentGroupString(2)
  if g2Str ~= "" then candidates[#candidates + 1] = g2Str end
  if #candidates == 0 then
    local trStr = readTraitsTalentString16001()
    if trStr ~= "" then candidates[#candidates + 1] = trStr end
  end

  for idx, tStr in ipairs(candidates) do
    if idx == 1 then cachedTalents = tStr end
    local specKey, specLabel = classifyTalentString(tStr)
    savedMap[specKey] = {
      group = (specKey == "shadow") and 2 or 1,
      key = specKey,
      label = specLabel,
      talents = tStr
    }
  end

  local specs = {}
  if savedMap.holy and savedMap.holy.talents and savedMap.holy.talents ~= "" then
    specs[#specs + 1] = savedMap.holy
  end
  if savedMap.shadow and savedMap.shadow.talents and savedMap.shadow.talents ~= "" then
    specs[#specs + 1] = savedMap.shadow
  end
  for k, v in pairs(savedMap) do
    if k ~= "holy" and k ~= "shadow" and type(v) == "table" and v.talents and v.talents ~= "" then
      specs[#specs + 1] = v
    end
  end
  if #specs > 0 then
    cachedTalentSpecs = specs
  elseif cachedTalents ~= "" then
    local specKey, specLabel = classifyTalentString(cachedTalents)
    cachedTalentSpecs = { { group = (specKey == "shadow") and 2 or 1, key = specKey, label = specLabel, talents = cachedTalents } }
  end
end

local function scanEquippedAndBags()
  if InCombatLockdown and InCombatLockdown() then return end

  -- 1. Equipped 17 slots
  local eq = {}
  for _, slotId in ipairs(GEAR_SLOT_IDS) do
    local okL, link = pcall(GetInventoryItemLink, "player", slotId)
    local itemId, enchId = nil, ""
    if okL and type(link) == "string" and link ~= "" then
      itemId, enchId = parseItemLinkInfo(link)
    end
    if not itemId and GetInventoryItemID then
      local okId, idNum = pcall(GetInventoryItemID, "player", slotId)
      if okId and type(idNum) == "number" and idNum > 0 then
        itemId = idNum
      end
    end
    if itemId and itemId > 0 then
      eq[#eq + 1] = { slot = slotId, id = itemId, enchant = enchId }
    end
  end
  if #eq > 0 or #cachedEquipped == 0 then cachedEquipped = eq end

  -- 2. Bag equipment items (bags 0..4)
  local bags = {}
  local seenBag = {}
  local getNumSlots = (C_Container and C_Container.GetContainerNumSlots) or GetContainerNumSlots
  local getItemLink = (C_Container and C_Container.GetContainerItemLink) or GetContainerItemLink
  local getItemInfoInstant = (C_Item and C_Item.GetItemInfoInstant) or GetItemInfoInstant

  if getNumSlots and getItemLink then
    for bag = 0, 4 do
      local okN, numSlots = pcall(getNumSlots, bag)
      if okN and type(numSlots) == "number" and numSlots > 0 then
        for slot = 1, numSlots do
          local okLink, link = pcall(getItemLink, bag, slot)
          if okLink and type(link) == "string" and link ~= "" then
            local itemId, enchId = parseItemLinkInfo(link)
            if itemId and itemId > 0 then
              local isEquip = false
              if getItemInfoInstant then
                local okI, _, _, _, equipLoc = pcall(getItemInfoInstant, itemId)
                if okI and type(equipLoc) == "string" and equipLoc ~= "" and equipLoc ~= "INVTYPE_BAG" and equipLoc ~= "INVTYPE_NON_EQUIP" and equipLoc ~= "INVTYPE_NON_EQUIP_IGNORE" then
                  isEquip = true
                end
              end
              if isEquip then
                local k = tostring(itemId) .. ":" .. tostring(enchId)
                if not seenBag[k] then
                  seenBag[k] = true
                  bags[#bags + 1] = { id = itemId, enchant = enchId }
                end
              end
            end
          end
        end
      end
    end
  end
  cachedBags = bags
end

local function scanEquipmentSets()
  if InCombatLockdown and InCombatLockdown() then return end
  if not C_EquipmentSet or not C_EquipmentSet.GetEquipmentSetIDs then return end

  local okIds, setIds = pcall(C_EquipmentSet.GetEquipmentSetIDs)
  if not okIds or type(setIds) ~= "table" then return end

  local getItemLink = (C_Container and C_Container.GetContainerItemLink) or GetContainerItemLink
  local sets = {}

  for _, setId in ipairs(setIds) do
    local okInfo, name, _, _, isEquipped = pcall(C_EquipmentSet.GetEquipmentSetInfo, setId)
    if okInfo and name then
      local okItems, itemIds = pcall(C_EquipmentSet.GetItemIDs, setId)
      local okLocs, locs = pcall(C_EquipmentSet.GetItemLocations, setId)
      local setItems = {}

      for _, slotId in ipairs(GEAR_SLOT_IDS) do
        local itemId = (okItems and type(itemIds) == "table") and itemIds[slotId] or nil
        local enchId = ""

        -- NEVER overwrite itemId from location unpacking (16001 bag/slot packing differs for unequipped bag items!).
        -- C_EquipmentSet.GetItemIDs(setId)[slotId] is ALWAYS the authoritative itemId for slotId.
        -- Only read the location link to grab the enchant ID when the unpacked item ID matches itemId!
        if type(itemId) == "number" and itemId > 0 and okLocs and type(locs) == "table" and locs[slotId] and locs[slotId] ~= 0 and locs[slotId] ~= -1 then
          local loc = locs[slotId]
          local link = nil
          if EquipmentManager_GetLocationData then
            local okLD, ld = pcall(EquipmentManager_GetLocationData, loc)
            if okLD and type(ld) == "table" then
              if ld.isPlayer and ld.slot then
                local okL, l = pcall(GetInventoryItemLink, "player", ld.slot)
                if okL then link = l end
              elseif ld.isBags and ld.bag ~= nil and ld.slot and getItemLink then
                local okL, l = pcall(getItemLink, ld.bag, ld.slot)
                if okL then link = l end
              end
            end
          elseif EquipmentManager_UnpackLocation then
            local okU, player, bank, bags, voidOrSlot, slotOrBag, maybeBag = pcall(EquipmentManager_UnpackLocation, loc)
            if okU then
              local uSlot, uBag
              if type(voidOrSlot) == "boolean" then
                uSlot, uBag = slotOrBag, maybeBag
              else
                uSlot, uBag = voidOrSlot, slotOrBag
              end
              if player and uSlot then
                local okL, l = pcall(GetInventoryItemLink, "player", uSlot)
                if okL then link = l end
              elseif bags and uBag ~= nil and uSlot and getItemLink then
                local okL, l = pcall(getItemLink, uBag, uSlot)
                if okL then link = l end
              end
            end
          end
          if type(link) == "string" and link ~= "" then
            local parsedId, parsedEnch = parseItemLinkInfo(link)
            if parsedId and parsedId == itemId and parsedEnch and parsedEnch ~= "" then
              enchId = parsedEnch
            end
          end
        end

        if type(itemId) == "number" and itemId > 0 then
          -- Cross-reference live equipped & bag links so enchants (e.g. Insight on 2H staff) are never missed
          if enchId == "" then
            for _, eqItem in ipairs(cachedEquipped) do
              if eqItem.id == itemId and eqItem.enchant and eqItem.enchant ~= "" then
                enchId = eqItem.enchant
                break
              end
            end
          end
          if enchId == "" then
            for _, bagItem in ipairs(cachedBags) do
              if bagItem.id == itemId and bagItem.enchant and bagItem.enchant ~= "" then
                enchId = bagItem.enchant
                break
              end
            end
          end

          -- Guard: never put a Wand/Ranged item into slot 17 (Off-Hand)
          local skipSlot = false
          if slotId == 17 then
            local getInfoInst = (C_Item and C_Item.GetItemInfoInstant) or GetItemInfoInstant
            if getInfoInst then
              local okI, _, _, _, eqLoc = pcall(getInfoInst, itemId)
              if okI and (eqLoc == "INVTYPE_RANGED" or eqLoc == "INVTYPE_RANGEDRIGHT" or eqLoc == "INVTYPE_THROWN") then
                skipSlot = true
              end
            end
          end

          if not skipSlot then
            setItems[#setItems + 1] = { slot = slotId, id = itemId, enchant = enchId }
          end
        end
      end

      if isEquipped and #setItems == 0 and #cachedEquipped > 0 then
        setItems = cachedEquipped
      end
      sets[#sets + 1] = {
        setId = tonumber(setId) or 0,
        name = tostring(name),
        isEquipped = isEquipped and true or false,
        items = setItems
      }
    end
  end

  if #sets > 0 or #cachedEquipSets == 0 then cachedEquipSets = sets end
end

local function scanProfessionCooldowns()
  if InCombatLockdown and InCombatLockdown() then return end

  -- 1. Alchemy Greater Transmutes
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

  -- 2. Alchemy Lesser Transmutes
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

  -- 3. Leatherworking Salt Shaker (71h CD)
  local sst, sdur = safeItemCooldown(SALT_SHAKER_ITEM_ID)
  local sReady = computeReadyAtEpoch(sst, sdur, 74)
  if sReady > time() then
    lastSaltShakerReadyAt = sReady
  elseif lastSaltShakerReadyAt > 0 and lastSaltShakerReadyAt <= time() then
    lastSaltShakerReadyAt = 0
  end

  -- 4. Tailoring Mooncloth (95h CD)
  local mst, mdur = safeSpellCooldown(MOONCLOTH_SPELL_ID)
  local mReady = computeReadyAtEpoch(mst, mdur, 98)
  if mReady > time() then
    lastMoonclothReadyAt = mReady
  elseif lastMoonclothReadyAt > 0 and lastMoonclothReadyAt <= time() then
    lastMoonclothReadyAt = 0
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
    local charKey = getCharKey()
    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.recipesByChar = WoWForeverHubSyncDB.recipesByChar or {}
    WoWForeverHubSyncDB.recipesByChar[charKey] = list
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

local function buildSingleCharJson()
  local charKey, charName, realm = getCharKey()
  local savedRecs = (WoWForeverHubSyncDB and WoWForeverHubSyncDB.recipesByChar and WoWForeverHubSyncDB.recipesByChar[charKey]) or nil
  local recipesToExport = (#cachedRecipes > 0) and cachedRecipes
    or (type(savedRecs) == "table" and savedRecs or {})

  return string.format(
    '{"source":"wowhub-sync","version":"%s","charKey":"%s","charName":"%s","realm":"%s","className":"%s","race":"%s","talents":"%s","activeTalentGroup":%d,"talentSpecs":%s,"level":%d,"xp":%d,"xpMax":%d,"restedXp":%d,"isResting":%s,"zone":"%s","gold":%d,"goldVerified":%s,"reals":%d,"realsVerified":%s,"greaterReadyAt":%d,"greaterType":"%s","lesserReadyAt":%d,"saltShakerReadyAt":%d,"moonclothReadyAt":%d,"equipped":%s,"bags":%s,"equipmentSets":%s,"knownRecipes":%s,"raidLockouts":%s,"timestamp":%d}',
    ADDON_VERSION,
    escapeJsonStr(charKey),
    escapeJsonStr(charName),
    escapeJsonStr(realm),
    escapeJsonStr(cachedClass),
    escapeJsonStr(cachedRace),
    escapeJsonStr(cachedTalents),
    tonumber(cachedActiveTalentGroup) or 1,
    encodeTalentSpecs(cachedTalentSpecs),
    tonumber(cachedLevel) or 1,
    tonumber(cachedXp) or 0,
    tonumber(cachedXpMax) or 0,
    tonumber(cachedRestedXp) or 0,
    cachedIsResting and "true" or "false",
    escapeJsonStr(cachedZone),
    tonumber(cachedGold) or 0,
    goldVerified and "true" or "false",
    tonumber(cachedReals) or 0,
    realsVerified and "true" or "false",
    tonumber(lastGreaterReadyAt) or 0,
    escapeJsonStr(lastGreaterType),
    tonumber(lastLesserReadyAt) or 0,
    tonumber(lastSaltShakerReadyAt) or 0,
    tonumber(lastMoonclothReadyAt) or 0,
    encodeGearList(cachedEquipped),
    encodeGearList(cachedBags),
    encodeEquipSets(cachedEquipSets),
    encodeStrArray(recipesToExport),
    encodeRaidLockouts(cachedRaidLockouts),
    time()
  )
end

local function buildMultiCharEnvelopeJson()
  local charKey = getCharKey()
  WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
  WoWForeverHubSyncDB.charJsons = WoWForeverHubSyncDB.charJsons or {}
  WoWForeverHubSyncDB.charJsons[charKey] = buildSingleCharJson()

  local entries = {}
  for k, v in pairs(WoWForeverHubSyncDB.charJsons) do
    if type(k) == "string" and type(v) == "string" and v ~= "" then
      table.insert(entries, '"' .. escapeJsonStr(k) .. '":' .. v)
    end
  end
  return string.format(
    '{"source":"wowhub-sync","version":"%s","multiChar":true,"activeKey":"%s","characters":{%s},"timestamp":%d}',
    ADDON_VERSION,
    escapeJsonStr(charKey),
    table.concat(entries, ","),
    time()
  )
end

local function saveSnapshot()
  scanCharacterTelemetry()
  scanTalents()
  scanCurrencies()
  scanEquippedAndBags()
  scanEquipmentSets()
  scanProfessionCooldowns()
  scanKnownAlchemyRecipes()
  scanRaidLockouts()
  WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
  WoWForeverHubSyncDB.json = buildMultiCharEnvelopeJson()
  WoWForeverHubSyncDB.updatedAt = time()
end

-- Copyable /hub Popup Frame (optional manual fallback)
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
  "PLAYER_LEAVING_WORLD",
  "PLAYER_CAMPING",
  "GET_ITEM_INFO_RECEIVED",
  "PLAYER_REGEN_ENABLED",
  "PLAYER_MONEY",
  "CURRENCY_DISPLAY_UPDATE",
  "BAG_UPDATE_DELAYED",
  "PLAYER_EQUIPMENT_CHANGED",
  "EQUIPMENT_SETS_CHANGED",
  "EQUIPMENT_SWAP_FINISHED",
  "PLAYER_XP_UPDATE",
  "PLAYER_LEVEL_UP",
  "CHARACTER_POINTS_CHANGED",
  "PLAYER_TALENT_UPDATE",
  "ACTIVE_TALENT_GROUP_CHANGED",
  "TRAIT_CONFIG_UPDATED",
  "TRAIT_TREE_CURRENCY_INFO_UPDATED",
  "UPDATE_EXHAUSTION",
  "PLAYER_UPDATE_RESTING",
  "ZONE_CHANGED_NEW_AREA",
  "TRADE_SKILL_SHOW",
  "TRADE_SKILL_LIST_UPDATE",
  "TRADE_SKILL_DATA_SOURCE_CHANGED",
  "UPDATE_INSTANCE_INFO",
  "PLAYER_LOGOUT"
}
for _, ev in ipairs(EVENTS) do
  pcall(frame.RegisterEvent, frame, ev)
end

local itemInfoPending = false
local function scheduleItemInfoRefresh()
  if itemInfoPending then return end
  itemInfoPending = true
  if C_Timer and C_Timer.After then
    pcall(C_Timer.After, 1.5, function()
      itemInfoPending = false
      saveSnapshot()
    end)
  else
    itemInfoPending = false
    saveSnapshot()
  end
end

frame:SetScript("OnEvent", function(_, event, arg1)
  if event == "ADDON_LOADED" and arg1 == ADDON_NAME then
    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.recipesByChar = WoWForeverHubSyncDB.recipesByChar or {}
    local charKey = getCharKey()
    if type(WoWForeverHubSyncDB.recipesByChar[charKey]) == "table" then
      cachedRecipes = WoWForeverHubSyncDB.recipesByChar[charKey]
    elseif type(WoWForeverHubSyncDB.knownRecipes) == "table" then
      cachedRecipes = WoWForeverHubSyncDB.knownRecipes
    end
  elseif event == "PLAYER_ENTERING_WORLD" then
    if RequestRaidInfo then pcall(RequestRaidInfo) end
    saveSnapshot()
    if C_Timer and C_Timer.After then
      pcall(C_Timer.After, 2, saveSnapshot)
      pcall(C_Timer.After, 5, saveSnapshot)
    end
  elseif event == "GET_ITEM_INFO_RECEIVED" then
    scheduleItemInfoRefresh()
  elseif event == "PLAYER_CAMPING" or event == "PLAYER_LEAVING_WORLD" then
    -- Capture full gear, Equipment Manager sets, bags, XP & CDs BEFORE WoW tears down character state
    saveSnapshot()
  elseif event == "TRADE_SKILL_SHOW" or event == "TRADE_SKILL_LIST_UPDATE" or event == "TRADE_SKILL_DATA_SOURCE_CHANGED" then
    scanKnownAlchemyRecipes()
    scanProfessionCooldowns()
    saveSnapshot()
  elseif event == "UPDATE_INSTANCE_INFO" then
    scanRaidLockouts()
    saveSnapshot()
  elseif event == "PLAYER_LOGOUT" then
    -- Do NOT re-scan inventory/equipment sets during logout teardown; just flush our verified snapshot to disk
    scanCharacterTelemetry()
    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.json = buildMultiCharEnvelopeJson()
    WoWForeverHubSyncDB.updatedAt = time()
  else
    saveSnapshot()
  end
end)

SLASH_WOWFOREVERHUB1 = "/hub"
SlashCmdList["WOWFOREVERHUB"] = function()
  if RequestRaidInfo then pcall(RequestRaidInfo) end
  saveSnapshot()
  local json = buildMultiCharEnvelopeJson()
  showHubCopyPopup(json)
  local restedPct = (cachedXpMax > 0) and math.floor((cachedRestedXp / cachedXpMax) * 100) or 0
  print("|cff38bdf8[WoWForeverHubSync v" .. ADDON_VERSION .. "]|r Synced Lv" .. tostring(cachedLevel) .. " (" .. tostring(#cachedEquipped) .. " gear, " .. tostring(#cachedEquipSets) .. " sets, " .. tostring(restedPct) .. "% rested). Auto-saves on /reload & logout!")
end
