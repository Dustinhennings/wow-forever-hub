-- WoWForeverHubSync v2.4.0 (Interface: 16001 — WoW: Forever)
-- Zero-manual multi-character & Equipment Manager auto-sync:
--   • Equipped gear + live in-game tooltip enchant names + bag gear
--   • All Equipment Manager sets keyed by persistent equipmentSetID (rename-safe!)
--   • Level, XP, Rested XP, Resting status, Zone, Class, Race (combat-safe)
--   • Phase 1 Reputations (The Watchers + Argent Dawn, Timbermaw, Cenarion, Thorium, Hydraxian)
--   • Barrow Deeps Vord'anaar Prison unlock items (5 Corrupted Shards, Intricate Filigree, Brooch of the Wardens)
--   • Alchemy Transmutes, LW Salt Shaker, Tailoring Mooncloth, Per-Char Alchemy Recipes
--   • Gold, Tarnished Undermine Reals, Weekly Raid Lockouts + ENCOUNTER_END boss kill log
--
-- v2.4.0 New Features:
--   • Reads real green enchant names directly from live WoW tooltips (C_TooltipInfo + hidden
--     GameTooltip fallback) so custom WoW: Forever enchants (like #8492 / #8737) never show as raw IDs.
--   • Scans Phase 1 reputations including The Watchers + auto-checks Brooch of the Wardens & Shards.
--   • Tracks boss kills via ENCOUNTER_END stamped with the current US Tuesday 15:00 UTC reset,
--     and exports resetAt timestamps on raidLockouts so weekly clears auto-reset every Tuesday.

local ADDON_NAME = "WoWForeverHubSync"
local ADDON_VERSION = "2.4.1"
local UINT32_SEC = 4294967.296 -- 2^32 ms in seconds (guards GetTime wraparound)
local REAL_CURRENCY_ID = 3469
local REAL_ITEM_ID = 226404
local SALT_SHAKER_ITEM_ID = 15846
local MOONCLOTH_SPELL_ID = 18560

local GEAR_SLOT_IDS = { 1, 2, 3, 15, 5, 9, 10, 6, 7, 8, 11, 12, 13, 14, 16, 17, 18 }

local GREATER_TRANSMUTES = {
    { id = 1317279, name = "Legionite Bar",    maxHrs = 48 },
    { id = 17187,   name = "Arcanite Bar",     maxHrs = 48 },
    { id = 17560,   name = "Undeath -> Water", maxHrs = 24 },
    { id = 17561,   name = "Earth -> Water",   maxHrs = 24 },
    { id = 17562,   name = "Water -> Air",     maxHrs = 24 },
    { id = 17563,   name = "Air -> Fire",      maxHrs = 24 },
    { id = 17564,   name = "Fire -> Earth",    maxHrs = 24 },
    { id = 17565,   name = "Life -> Earth",    maxHrs = 24 },
    { id = 17566,   name = "Earth -> Life",    maxHrs = 24 },
    { id = 25146,   name = "Elemental Fire",   maxHrs = 24 },
}

local LESSER_TRANSMUTES = {
    { id = 11479, name = "Iron -> Gold",          maxHrs = 2 },
    { id = 11480, name = "Mithril -> Truesilver", maxHrs = 2 },
}

local TRACKED_FACTIONS = {
    ["the watchers"] = "The Watchers",
    ["argent dawn"] = "Argent Dawn",
    ["timbermaw hold"] = "Timbermaw Hold",
    ["cenarion circle"] = "Cenarion Circle",
    ["thorium brotherhood"] = "Thorium Brotherhood",
    ["hydraxian waterlords"] = "Hydraxian Waterlords",
    ["darkmoon faire"] = "Darkmoon Faire",
    ["brood of nozdormu"] = "Brood of Nozdormu",
}

local STANDING_NAMES = {
    [1] = "Hated",
    [2] = "Hostile",
    [3] = "Unfriendly",
    [4] = "Neutral",
    [5] = "Friendly",
    [6] = "Honored",
    [7] = "Revered",
    [8] = "Exalted",
}

local WATCHERS_SHARD_NAMES = {
    { key = "bd_chillhowl",  pattern = "corrupted chillhowl shard" },
    { key = "bd_tangleclaw", pattern = "corrupted tangleclaw shard" },
    { key = "bd_khalith",    pattern = "corrupted dreadspinner shard" },
    { key = "bd_well",       pattern = "corrupted sorrowful shard" },
    { key = "bd_amethrax",   pattern = "corrupted amethrax shard" },
}

-- Session lifecycle guards
local isTearingDown = false
local sessionReady = false
local moneyEventSeen = false
local loginAt = 0
local lastXpScanAt = 0
local lastBagScanAt = 0
local lastRepScanAt = 0
local lastFullScanAt = 0
local raidInfoRequested = false

-- Cached live character state (never overwritten by teardown zeroes)
local cachedGold = 0
local goldVerified = false
local cachedReals = 0
local realsVerified = false
local cachedRecipes = {}
local cachedRaidLockouts = {}
local cachedEncounterKills = {}
local cachedReputations = {}
local cachedWatchersItems = { brooch = false, filigree = false, shards = {} }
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

-- Hidden tooltip scanner fallback (only created lazily if C_TooltipInfo unavailable)
local scanTooltip = nil

-- ============================================================================
-- Weekly Reset Window (US Tuesday 15:00 UTC / 7:00 AM PST)
-- ============================================================================

local function getCurrentWeeklyResetEpoch()
    local now = time()
    -- Reference Tuesday 2026-01-06 15:00:00 UTC = 1767711600
    local refTue = 1767711600
    local weekSec = 604800
    local diff = now - refTue
    local weeks = math.floor(diff / weekSec)
    return refTue + weeks * weekSec
end

-- ============================================================================
-- JSON Encoders
-- ============================================================================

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
            local enchNamePart = (g.enchantName and g.enchantName ~= "")
                and (',"enchantName":"' .. escapeJsonStr(g.enchantName) .. '"')
                or ""
            if g.slot then
                parts[#parts + 1] = string.format(
                    '{"slot":%d,"id":%d,"enchant":%s%s}',
                    tonumber(g.slot) or 0,
                    tonumber(g.id) or 0,
                    enchStr,
                    enchNamePart
                )
            else
                parts[#parts + 1] = string.format(
                    '{"id":%d,"enchant":%s%s}',
                    tonumber(g.id) or 0,
                    enchStr,
                    enchNamePart
                )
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
        parts[i] = string.format(
            '{"name":"%s","killed":%d,"total":%d,"resetAt":%d,"bosses":%s}',
            escapeJsonStr(r.name),
            tonumber(r.killed) or 0,
            tonumber(r.total) or 0,
            tonumber(r.resetAt) or 0,
            encodeStrArray(r.bosses or {})
        )
    end
    return "[" .. table.concat(parts, ",") .. "]"
end

local function encodeEncounterKills(list)
    local parts = {}
    for i = 1, #list do
        local k = list[i]
        if k and k.name and k.name ~= "" then
            parts[#parts + 1] = string.format(
                '{"name":"%s","zone":"%s","killedAt":%d,"resetKey":%d}',
                escapeJsonStr(k.name),
                escapeJsonStr(k.zone or ""),
                tonumber(k.killedAt) or 0,
                tonumber(k.resetKey) or 0
            )
        end
    end
    return "[" .. table.concat(parts, ",") .. "]"
end

local function encodeReputations(repMap)
    local keys = {}
    for k in pairs(repMap or {}) do keys[#keys + 1] = k end
    table.sort(keys)
    local parts = {}
    for i = 1, #keys do
        local k = keys[i]
        local r = repMap[k]
        if type(r) == "table" then
            parts[#parts + 1] = string.format(
                '"%s":{"standingId":%d,"standing":"%s","current":%d,"max":%d,"total":%d}',
                escapeJsonStr(k),
                tonumber(r.standingId) or 4,
                escapeJsonStr(r.standing or "Neutral"),
                tonumber(r.current) or 0,
                tonumber(r.max) or 3000,
                tonumber(r.total) or 0
            )
        end
    end
    return "{" .. table.concat(parts, ",") .. "}"
end

local function encodeWatchersItems(wi)
    local shardsArr = {}
    if type(wi) == "table" and type(wi.shards) == "table" then
        for k, v in pairs(wi.shards) do
            if v then shardsArr[#shardsArr + 1] = k end
        end
    end
    table.sort(shardsArr)
    return string.format(
        '{"brooch":%s,"filigree":%s,"shards":%s}',
        (wi and wi.brooch) and "true" or "false",
        (wi and wi.filigree) and "true" or "false",
        encodeStrArray(shardsArr)
    )
end

-- ============================================================================
-- Helpers
-- ============================================================================

local function getCharKey()
    local okN, name = pcall(UnitName, "player")
    local okR, realm = pcall(GetRealmName)
    name = (okN and type(name) == "string" and name ~= "" and name) or "Unknown"
    realm = (okR and type(realm) == "string" and realm) or ""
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

local function isEquippableItem(linkOrId)
    if not linkOrId then return false end
    local ok, _, _, _, equipLoc
    if C_Item and C_Item.GetItemInfoInstant then
        ok, _, _, _, equipLoc = pcall(C_Item.GetItemInfoInstant, linkOrId)
    elseif GetItemInfoInstant then
        ok, _, _, _, equipLoc = pcall(GetItemInfoInstant, linkOrId)
    end
    if not ok or type(equipLoc) ~= "string" or equipLoc == "" then
        return false
    end
    if equipLoc == "INVTYPE_BAG"
        or equipLoc == "INVTYPE_QUIVER"
        or equipLoc == "INVTYPE_AMMO"
        or equipLoc == "INVTYPE_TABARD"
        or equipLoc == "INVTYPE_BODY"
        or equipLoc == "INVTYPE_NON_EQUIP"
        or equipLoc == "INVTYPE_NON_EQUIP_IGNORE" then
        return false
    end
    return true
end

local function getContainerNumSlotsSafe(bag)
    if C_Container and C_Container.GetContainerNumSlots then
        local ok, n = pcall(C_Container.GetContainerNumSlots, bag)
        if ok and type(n) == "number" then return n end
    end
    if GetContainerNumSlots then
        local ok, n = pcall(GetContainerNumSlots, bag)
        if ok and type(n) == "number" then return n end
    end
    return 0
end

local function getContainerItemLinkSafe(bag, slot)
    if C_Container and C_Container.GetContainerItemLink then
        local ok, link = pcall(C_Container.GetContainerItemLink, bag, slot)
        if ok and type(link) == "string" and link ~= "" then return link end
    end
    if GetContainerItemLink then
        local ok, link = pcall(GetContainerItemLink, bag, slot)
        if ok and type(link) == "string" and link ~= "" then return link end
    end
    return nil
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
    if remaining > (maxHrs * 3600) and remaining > (UINT32_SEC - 72 * 3600) then
        remaining = remaining - UINT32_SEC
    end
    if remaining <= 0 or remaining > (maxHrs * 3600 + 3600) then
        return 0
    end
    return math.floor(time() + remaining)
end

-- ============================================================================
-- Live In-Game Tooltip Enchant Reader (Resolves Custom Forever Enchant IDs!)
-- ============================================================================

local function cleanEnchantCandidate(text)
    if type(text) ~= "string" then return nil end
    -- Strip WoW color escapes if any
    local clean = text:gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|r", ""):gsub("^%s+", ""):gsub("%s+$", "")
    if clean == "" or #clean < 3 or #clean > 110 then return nil end

    -- Strip "Enchanted: " prefix used by modern clients
    local explicitEnch = false
    if clean:find("^Enchanted:%s*") then
        clean = clean:gsub("^Enchanted:%s*", "")
        explicitEnch = true
    end

    if explicitEnch then
        return clean
    end

    local low = clean:lower()
    if low:find("^equip:") or low:find("^use:") or low:find("^chance on hit:")
        or low:find("^set:") or low:find("^%(%d+%)%s*set:")
        or low:find("^restores%s+%+?%d+%s+mana%s+per%s+5")
        or low:find("^increases%s+healing") or low:find("^increases%s+damage")
        or low:find("^improves%s+your%s+chance")
        or low:find("^made by ") or low:find("^<made by")
        or low:find("^requires ") or low:find("^item level")
        or low:find("^binds ") or low:find("^unique")
        or low:find("^durability") or low:find("^classes:")
        or low:find("^races:") or low:find("^sell price")
        or low:find("^<right click") or low:find("^<shift right") then
        return nil
    end
    return clean
end

local function isGreenColor(r, g, b)
    if type(r) ~= "number" or type(g) ~= "number" or type(b) ~= "number" then return false end
    return r <= 0.25 and g >= 0.70 and b <= 0.25
end

local function extractEnchantFromTooltipData(data)
    if type(data) ~= "table" or type(data.lines) ~= "table" then return "" end
    local permType = Enum and Enum.TooltipDataLineType and Enum.TooltipDataLineType.ItemEnchantmentPermanent

    -- Pass 1: Look for explicit permanent enchant line type or "Enchanted:" prefix
    for i = 2, #data.lines do
        local line = data.lines[i]
        if type(line) == "table" and type(line.leftText) == "string" then
            if (permType and line.type == permType) or line.leftText:find("^Enchanted:%s*") then
                local cand = cleanEnchantCandidate(line.leftText)
                if cand then return cand end
            end
        end
    end

    -- Pass 2: Look for green enchant line BEFORE Durability/Classes/Equip/Set section
    for i = 2, #data.lines do
        local line = data.lines[i]
        if type(line) == "table" and type(line.leftText) == "string" then
            local low = line.leftText:lower()
            if low:find("^equip:") or low:find("^use:") or low:find("^%(%d+%)%s*set:") then
                break
            end
            if type(line.leftColor) == "table" then
                local c = line.leftColor
                if isGreenColor(c.r, c.g, c.b) then
                    local cand = cleanEnchantCandidate(line.leftText)
                    if cand then return cand end
                end
            end
        end
    end
    return ""
end

local function ensureScanTooltip()
    if scanTooltip then return scanTooltip end
    scanTooltip = CreateFrame("GameTooltip", "WoWForeverHubSyncScanTip", nil, "GameTooltipTemplate")
    scanTooltip:SetOwner(WorldFrame, "ANCHOR_NONE")
    return scanTooltip
end

local function extractEnchantFromGameTooltip(setterFn, ...)
    if InCombatLockdown and InCombatLockdown() then return "" end
    local tip = ensureScanTooltip()
    if not tip then return "" end
    tip:ClearLines()
    local ok = pcall(setterFn, tip, ...)
    if not ok then return "" end
    local numLines = tip:NumLines() or 0
    for i = 2, numLines do
        local fs = _G["WoWForeverHubSyncScanTipTextLeft" .. i]
        if fs and fs.GetText and fs.GetTextColor then
            local txt = fs:GetText()
            local r, g, b = fs:GetTextColor()
            if txt and (txt:find("^Enchanted:%s*") or isGreenColor(r, g, b)) then
                local cand = cleanEnchantCandidate(txt)
                if cand then return cand end
            end
        end
    end
    return ""
end

local function readSlotEnchantName(slotId, enchId)
    if not enchId or enchId == "" or enchId == "0" then return "" end
    if InCombatLockdown and InCombatLockdown() then return "" end

    if C_TooltipInfo and C_TooltipInfo.GetInventoryItem then
        local ok, data = pcall(C_TooltipInfo.GetInventoryItem, "player", slotId)
        if ok and type(data) == "table" then
            local found = extractEnchantFromTooltipData(data)
            if found ~= "" then return found end
        end
    end

    return extractEnchantFromGameTooltip(function(tip, s)
        tip:SetInventoryItem("player", s)
    end, slotId)
end

local function readBagItemEnchantName(bag, slot, enchId)
    if not enchId or enchId == "" or enchId == "0" then return "" end
    if InCombatLockdown and InCombatLockdown() then return "" end

    if C_TooltipInfo and C_TooltipInfo.GetBagItem then
        local ok, data = pcall(C_TooltipInfo.GetBagItem, bag, slot)
        if ok and type(data) == "table" then
            local found = extractEnchantFromTooltipData(data)
            if found ~= "" then return found end
        end
    end

    return extractEnchantFromGameTooltip(function(tip, b, s)
        tip:SetBagItem(b, s)
    end, bag, slot)
end

-- ============================================================================
-- Seed From Previous SavedVariables
-- ============================================================================

local function extractJsonNumber(jsonStr, key)
    if type(jsonStr) ~= "string" then return nil end
    local v = jsonStr:match('"' .. key .. '":(%-?%d+)')
    return tonumber(v)
end

local function extractJsonString(jsonStr, key)
    if type(jsonStr) ~= "string" then return nil end
    local v = jsonStr:match('"' .. key .. '":"([^"]*)"')
    return v
end

local function extractJsonBool(jsonStr, key)
    if type(jsonStr) ~= "string" then return nil end
    local v = jsonStr:match('"' .. key .. '":(%a+)')
    if v == "true" then return true end
    if v == "false" then return false end
    return nil
end

local function loadWeeklyEncounterKills()
    local charKey = getCharKey()
    local currentReset = getCurrentWeeklyResetEpoch()
    cachedEncounterKills = {}
    if type(WoWForeverHubSyncDB) ~= "table" then return end
    if type(WoWForeverHubSyncDB.encounterKillsByChar) ~= "table" then return end
    local saved = WoWForeverHubSyncDB.encounterKillsByChar[charKey]
    if type(saved) ~= "table" then return end

    local fresh = {}
    for _, k in ipairs(saved) do
        if type(k) == "table" and (tonumber(k.resetKey) or 0) >= currentReset and type(k.name) == "string" and k.name ~= "" then
            fresh[#fresh + 1] = k
        end
    end
    cachedEncounterKills = fresh
    WoWForeverHubSyncDB.encounterKillsByChar[charKey] = fresh
end

local function recordEncounterKill(encounterName)
    if type(encounterName) ~= "string" or encounterName == "" then return end
    local charKey = getCharKey()
    local currentReset = getCurrentWeeklyResetEpoch()
    loadWeeklyEncounterKills()

    local lowTarget = encounterName:lower()
    for _, k in ipairs(cachedEncounterKills) do
        if type(k.name) == "string" and k.name:lower() == lowTarget then
            k.killedAt = time()
            return
        end
    end

    local okZ, z = pcall(GetRealZoneText)
    local zoneName = (okZ and type(z) == "string" and z) or cachedZone or ""

    cachedEncounterKills[#cachedEncounterKills + 1] = {
        name = encounterName,
        zone = zoneName,
        killedAt = time(),
        resetKey = currentReset,
    }

    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.encounterKillsByChar = WoWForeverHubSyncDB.encounterKillsByChar or {}
    WoWForeverHubSyncDB.encounterKillsByChar[charKey] = cachedEncounterKills
end

local function seedFromSavedVariables()
    if type(WoWForeverHubSyncDB) ~= "table" then return end
    local charKey = getCharKey()

    cachedRecipes = {}
    if type(WoWForeverHubSyncDB.recipesByChar) == "table" and type(WoWForeverHubSyncDB.recipesByChar[charKey]) == "table" then
        for _, r in ipairs(WoWForeverHubSyncDB.recipesByChar[charKey]) do
            if type(r) == "string" and r ~= "" then
                cachedRecipes[#cachedRecipes + 1] = r
            end
        end
    end

    loadWeeklyEncounterKills()

    local prevJson = type(WoWForeverHubSyncDB.charJsons) == "table" and WoWForeverHubSyncDB.charJsons[charKey]
    if type(prevJson) == "string" and prevJson ~= "" then
        local lvl = extractJsonNumber(prevJson, "level")
        if lvl and lvl > cachedLevel then cachedLevel = lvl end

        local xp = extractJsonNumber(prevJson, "xp")
        local xpMax = extractJsonNumber(prevJson, "xpMax")
        if xpMax and xpMax > 0 then
            cachedXp = xp or 0
            cachedXpMax = xpMax
        end

        local restXp = extractJsonNumber(prevJson, "restedXp")
        if restXp and restXp >= 0 then cachedRestedXp = restXp end

        local isRest = extractJsonBool(prevJson, "isResting")
        if isRest ~= nil then cachedIsResting = isRest end

        local prevGold = extractJsonNumber(prevJson, "gold")
        if prevGold and prevGold > 0 then
            cachedGold = prevGold
            goldVerified = true
        end

        local prevReals = extractJsonNumber(prevJson, "reals")
        if prevReals and prevReals > 0 then
            cachedReals = prevReals
            realsVerified = true
        end

        local gReady = extractJsonNumber(prevJson, "greaterReadyAt")
        if gReady and gReady > time() then
            lastGreaterReadyAt = gReady
            lastGreaterType = extractJsonString(prevJson, "greaterType") or ""
        end
        local lReady = extractJsonNumber(prevJson, "lesserReadyAt")
        if lReady and lReady > time() then lastLesserReadyAt = lReady end
        local sReady = extractJsonNumber(prevJson, "saltShakerReadyAt")
        if sReady and sReady > time() then lastSaltShakerReadyAt = sReady end
        local mReady = extractJsonNumber(prevJson, "moonclothReadyAt")
        if mReady and mReady > time() then lastMoonclothReadyAt = mReady end
    end
end

-- ============================================================================
-- Character Telemetry (Level, XP, Rested, Zone, Class, Race)
-- ============================================================================

local function scanCharacterTelemetry(levelOverride)
    if isTearingDown then
        if type(levelOverride) == "number" and levelOverride > cachedLevel then
            cachedLevel = levelOverride
        end
        return
    end

    local okL, lvl = pcall(UnitLevel, "player")
    if okL and type(lvl) == "number" and lvl > 0 then
        if type(levelOverride) == "number" and levelOverride > lvl then
            cachedLevel = levelOverride
        else
            cachedLevel = lvl
        end
    elseif type(levelOverride) == "number" and levelOverride > 0 then
        cachedLevel = levelOverride
    end

    local okC, cls = pcall(UnitClass, "player")
    if okC and type(cls) == "string" and cls ~= "" then cachedClass = cls end

    local okRc, rc = pcall(UnitRace, "player")
    if okRc and type(rc) == "string" and rc ~= "" then cachedRace = rc end

    local okZ, z = pcall(GetRealZoneText)
    if okZ and type(z) == "string" and z ~= "" then
        cachedZone = z
    else
        local okZ2, z2 = pcall(GetZoneText)
        if okZ2 and type(z2) == "string" and z2 ~= "" then cachedZone = z2 end
    end

    local okX, xp = pcall(UnitXP, "player")
    local okM, xpMax = pcall(UnitXPMax, "player")

    if okM and type(xpMax) == "number" and xpMax > 0 then
        cachedXpMax = xpMax
        if okX and type(xp) == "number" and xp >= 0 then
            cachedXp = xp
        end
        sessionReady = true
    elseif cachedLevel >= 60 then
        cachedXp = 0
        cachedXpMax = 0
        if cachedZone ~= "" and cachedClass ~= "" then
            sessionReady = true
        end
    end

    if sessionReady then
        local okE, exh = pcall(GetXPExhaustion)
        if okE and type(exh) == "number" and exh >= 0 then
            cachedRestedXp = exh
        elseif okE and exh == nil then
            cachedRestedXp = 0
        end

        local okRest, resting = pcall(IsResting)
        if okRest then
            cachedIsResting = resting and true or false
        end
    end
end

-- ============================================================================
-- Phase 1 Reputations (The Watchers + Argent Dawn, Timbermaw, etc.)
-- ============================================================================

local function scanReputations()
    if isTearingDown or not sessionReady then return end
    if InCombatLockdown and InCombatLockdown() then return end

    local found = {}
    local anyFound = false

    local function recordFaction(name, reaction, minVal, maxVal, curVal)
        if type(name) ~= "string" or name == "" then return end
        local canonical = TRACKED_FACTIONS[name:lower()]
        if not canonical then return end
        local stId = tonumber(reaction) or 4
        local stName = STANDING_NAMES[stId] or "Neutral"
        local lo = tonumber(minVal) or 0
        local hi = tonumber(maxVal) or 3000
        local cur = tonumber(curVal) or 0
        local span = hi - lo
        local prog = cur - lo
        if stId >= 8 then
            span = 999
            prog = math.min(999, math.max(0, prog))
        elseif span <= 0 then
            span = 3000
            prog = math.max(0, prog)
        else
            prog = math.max(0, math.min(span, prog))
        end
        found[canonical] = {
            standingId = stId,
            standing = stName,
            current = prog,
            max = span,
            total = cur,
        }
        anyFound = true
    end

    -- Modern 12.x C_Reputation API
    if C_Reputation and C_Reputation.GetNumFactions and C_Reputation.GetFactionDataByIndex then
        local okN, num = pcall(C_Reputation.GetNumFactions)
        if okN and type(num) == "number" and num > 0 then
            for i = 1, num do
                local okD, fd = pcall(C_Reputation.GetFactionDataByIndex, i)
                if okD and type(fd) == "table" and not fd.isHeader and fd.name then
                    recordFaction(
                        fd.name,
                        fd.reaction,
                        fd.currentReactionThreshold,
                        fd.nextReactionThreshold,
                        fd.currentStanding
                    )
                end
            end
        end
    end

    -- Classic GetFactionInfo fallback
    if not anyFound and GetNumFactions and GetFactionInfo then
        local okN, num = pcall(GetNumFactions)
        if okN and type(num) == "number" and num > 0 then
            for i = 1, num do
                local okF, name, _, standingId, barMin, barMax, barVal, _, _, isHeader = pcall(GetFactionInfo, i)
                if okF and not isHeader and name then
                    recordFaction(name, standingId, barMin, barMax, barVal)
                end
            end
        end
    end

    if anyFound then
        cachedReputations = found
        lastRepScanAt = GetTime and GetTime() or 0
    end
end

-- ============================================================================
-- Barrow Deeps Vord'anaar Prison Unlock Items (Brooch, Filigree, 5 Shards)
-- ============================================================================

local function scanWatchersItems()
    if isTearingDown or not sessionReady then return end
    if InCombatLockdown and InCombatLockdown() then return end
    if getContainerNumSlotsSafe(0) <= 0 then return end

    local brooch = false
    local filigree = false
    local shards = {}

    local function checkItemLink(link)
        if type(link) ~= "string" or link == "" then return end
        local low = link:lower()
        if low:find("brooch of the wardens", 1, true) then
            brooch = true
            return
        end
        if low:find("intricate filigree", 1, true) then
            filigree = true
            return
        end
        for _, sh in ipairs(WATCHERS_SHARD_NAMES) do
            if low:find(sh.pattern, 1, true) then
                shards[sh.key] = true
                return
            end
        end
    end

    for bag = 0, 4 do
        local numSlots = getContainerNumSlotsSafe(bag)
        for slot = 1, numSlots do
            checkItemLink(getContainerItemLinkSafe(bag, slot))
        end
    end

    for i = 1, #GEAR_SLOT_IDS do
        local ok, link = pcall(GetInventoryItemLink, "player", GEAR_SLOT_IDS[i])
        if ok and link then checkItemLink(link) end
    end

    cachedWatchersItems = {
        brooch = brooch,
        filigree = filigree,
        shards = shards,
    }
end

-- ============================================================================
-- Talents & Multi-Spec Detection (Class-Agnostic)
-- ============================================================================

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
    return 1
end

local function getDefaultTreeName(className, treeIdx)
    local map = {
        Warrior = { "Arms", "Fury", "Protection" },
        Priest  = { "Discipline", "Holy", "Shadow" },
        Paladin = { "Holy", "Protection", "Retribution" },
        Mage    = { "Arcane", "Fire", "Frost" },
        Warlock = { "Affliction", "Demonology", "Destruction" },
        Rogue   = { "Assassination", "Combat", "Subtlety" },
        Hunter  = { "Beast Mastery", "Marksmanship", "Survival" },
        Druid   = { "Balance", "Feral", "Restoration" },
        Shaman  = { "Elemental", "Enhancement", "Restoration" },
    }
    local arr = map[className]
    if arr and arr[treeIdx] then return arr[treeIdx] end
    return "Tree " .. tostring(treeIdx)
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
        local tabName = getDefaultTreeName(cachedClass, t)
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
                if not okI or rank == nil then
                    okI, _, _, tier, col, rank = pcall(GetTalentInfo, t, i)
                end
                if okI and type(rank) == "number" then
                    nodes[#nodes + 1] = {
                        tier = tonumber(tier) or i,
                        col  = tonumber(col) or 1,
                        idx  = i,
                        rank = rank,
                    }
                    tabPts = tabPts + rank
                end
            end
        end

        table.sort(nodes, function(a, b)
            if a.tier ~= b.tier then return a.tier < b.tier end
            if a.col ~= b.col then return a.col < b.col end
            return a.idx < b.idx
        end)

        local digits = {}
        for i = 1, #nodes do
            digits[i] = tostring(nodes[i].rank)
        end
        trees[t] = table.concat(digits)
        totalPts = totalPts + tabPts
        if tabPts > bestTabPts then
            bestTabPts = tabPts
            bestTabName = tabName
        end
    end

    if #trees == 0 or totalPts == 0 then
        return "", ""
    end

    local label = bestTabName
    if label == "" then
        label = "Spec " .. tostring(groupIndex or 1)
    end
    return table.concat(trees, "-"), label
end

local function normalizeSpecKey(label, groupIndex)
    local k = tostring(label or ""):lower():gsub("[^a-z0-9]+", "")
    if k == "" then k = "spec" .. tostring(groupIndex or 1) end
    return k
end

local function isValidLabelForClass(label, className)
    if type(label) ~= "string" or label == "" then return false end
    if label == "Holy" and className ~= "" and className ~= "Priest" and className ~= "Paladin" then
        return false
    end
    return true
end

local function scanTalents()
    if isTearingDown then return end
    local charKey = getCharKey()
    local activeGroup = detectActiveSpecGroup16001()
    local numGroups = detectNumSpecGroups16001()
    cachedActiveTalentGroup = activeGroup

    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.talentsByChar = WoWForeverHubSyncDB.talentsByChar or {}
    local savedMap = WoWForeverHubSyncDB.talentsByChar[charKey]
    if type(savedMap) ~= "table" then
        savedMap = {}
        WoWForeverHubSyncDB.talentsByChar[charKey] = savedMap
    end

    for k, v in pairs(savedMap) do
        if type(v) == "table" and not isValidLabelForClass(v.label, cachedClass) then
            savedMap[k] = nil
        end
    end

    local byGroup = {}
    for _, v in pairs(savedMap) do
        if type(v) == "table" and type(v.talents) == "string" and v.talents ~= "" then
            local g = tonumber(v.group) or 1
            byGroup[g] = {
                group = g,
                label = v.label or ("Spec " .. tostring(g)),
                talents = v.talents,
            }
        end
    end

    for g = 1, math.max(numGroups, activeGroup) do
        local tStr, tLabel = readClassicTalentGroupString(g)
        if tStr ~= "" then
            byGroup[g] = {
                group = g,
                label = tLabel,
                talents = tStr,
            }
            if g == activeGroup then
                cachedTalents = tStr
            end
        end
    end

    local newSavedMap = {}
    local specsList = {}
    local groupKeys = {}
    for g in pairs(byGroup) do groupKeys[#groupKeys + 1] = g end
    table.sort(groupKeys)

    for _, g in ipairs(groupKeys) do
        local entry = byGroup[g]
        local key = normalizeSpecKey(entry.label, g)
        if newSavedMap[key] then
            key = key .. tostring(g)
        end
        newSavedMap[key] = {
            group = g,
            key = key,
            label = entry.label,
            talents = entry.talents,
        }
        specsList[#specsList + 1] = {
            group = g,
            label = entry.label,
            talents = entry.talents,
        }
    end

    WoWForeverHubSyncDB.talentsByChar[charKey] = newSavedMap
    cachedTalentSpecs = specsList
    if cachedTalents == "" and byGroup[activeGroup] then
        cachedTalents = byGroup[activeGroup].talents
    end
end

-- ============================================================================
-- Money & Tarnished Undermine Reals
-- ============================================================================

local function scanGold()
    if isTearingDown or not sessionReady then return end
    if InCombatLockdown and InCombatLockdown() then return end
    local ok, copper = pcall(GetMoney)
    if ok and type(copper) == "number" and copper >= 0 then
        local g = math.floor(copper / 10000)
        local nowGame = GetTime and GetTime() or 0
        if g > 0 or moneyEventSeen or (loginAt > 0 and (nowGame - loginAt) >= 3.0) or cachedGold == 0 then
            cachedGold = g
            goldVerified = true
        end
    end
end

local function scanReals()
    if isTearingDown or not sessionReady then return end
    if InCombatLockdown and InCombatLockdown() then return end

    local found = false
    local count = 0

    if C_CurrencyInfo and C_CurrencyInfo.GetCurrencyInfo then
        local ok, info = pcall(C_CurrencyInfo.GetCurrencyInfo, REAL_CURRENCY_ID)
        if ok and type(info) == "table" and type(info.quantity) == "number" then
            count = info.quantity
            found = true
        end
    end

    if not found or count == 0 then
        local itemCount = 0
        if C_Item and C_Item.GetItemCount then
            local okI, c = pcall(C_Item.GetItemCount, REAL_ITEM_ID, false)
            if okI and type(c) == "number" then itemCount = c end
        elseif GetItemCount then
            local okI, c = pcall(GetItemCount, REAL_ITEM_ID, false)
            if okI and type(c) == "number" then itemCount = c end
        end
        if itemCount > count then
            count = itemCount
            found = true
        end
    end

    if found or sessionReady then
        cachedReals = count
        realsVerified = true
    end
end

-- ============================================================================
-- Equipped Gear, Bag Gear, and Equipment Manager Sets (with Live Enchant Names)
-- ============================================================================

local function scanEquipped()
    if isTearingDown then return end
    local list = {}
    for i = 1, #GEAR_SLOT_IDS do
        local slotId = GEAR_SLOT_IDS[i]
        local ok, link = pcall(GetInventoryItemLink, "player", slotId)
        if ok and type(link) == "string" and link ~= "" then
            local itemId, enchId = parseItemLinkInfo(link)
            if itemId then
                local enchName = readSlotEnchantName(slotId, enchId)
                list[#list + 1] = { slot = slotId, id = itemId, enchant = enchId, enchantName = enchName }
            end
        end
    end
    if #list > 0 or #cachedEquipped == 0 then
        cachedEquipped = list
    end
end

local function scanBags()
    if isTearingDown or not sessionReady then return end
    if InCombatLockdown and InCombatLockdown() then return end

    local totalSlots = 0
    local items = {}
    local seen = {}

    for bag = 0, 4 do
        local numSlots = getContainerNumSlotsSafe(bag)
        totalSlots = totalSlots + numSlots
        for slot = 1, numSlots do
            local link = getContainerItemLinkSafe(bag, slot)
            if link and isEquippableItem(link) then
                local itemId, enchId = parseItemLinkInfo(link)
                if itemId then
                    local dedupeKey = tostring(itemId) .. ":" .. tostring(enchId)
                    if not seen[dedupeKey] then
                        seen[dedupeKey] = true
                        local enchName = readBagItemEnchantName(bag, slot, enchId)
                        items[#items + 1] = { id = itemId, enchant = enchId, enchantName = enchName }
                    end
                end
            end
        end
    end

    if totalSlots > 0 then
        cachedBags = items
        lastBagScanAt = GetTime and GetTime() or 0
    end
end

local function resolveItemLocationLinkAndEnchant(location)
    if type(location) ~= "number" or location <= 0 then return nil, "" end

    if EquipmentManager_UnpackLocation then
        local ok, player, bank, bags, voidStorage, slot, bag = pcall(EquipmentManager_UnpackLocation, location)
        if ok then
            if bags and bag ~= nil and slot ~= nil then
                local link = getContainerItemLinkSafe(bag, slot)
                if link then
                    local _, enchId = parseItemLinkInfo(link)
                    return link, readBagItemEnchantName(bag, slot, enchId)
                end
            elseif player and slot ~= nil then
                local okL, link = pcall(GetInventoryItemLink, "player", slot)
                if okL and type(link) == "string" and link ~= "" then
                    local _, enchId = parseItemLinkInfo(link)
                    return link, readSlotEnchantName(slot, enchId)
                end
            end
        end
    end

    if EquipmentManager_GetItemInfoByLocation then
        local ok, id = pcall(EquipmentManager_GetItemInfoByLocation, location)
        if ok and type(id) == "number" and id > 0 then
            return "item:" .. tostring(id) .. ":0", ""
        end
    end

    return nil, ""
end

local function scanEquipmentSets()
    if isTearingDown or not sessionReady then return end
    if InCombatLockdown and InCombatLockdown() then return end
    if not C_EquipmentSet or not C_EquipmentSet.GetEquipmentSetIDs then return end

    local okIds, setIds = pcall(C_EquipmentSet.GetEquipmentSetIDs)
    if not okIds or type(setIds) ~= "table" then return end

    if getContainerNumSlotsSafe(0) <= 0 then return end

    local sets = {}
    for _, setId in ipairs(setIds) do
        local okInfo, name, _, _, isEquipped = pcall(C_EquipmentSet.GetEquipmentSetInfo, setId)
        if okInfo and type(name) == "string" and name ~= "" then
            local items = {}
            local okLocs, locs = pcall(C_EquipmentSet.GetItemLocations, setId)
            local okItemIds, idMap = pcall(C_EquipmentSet.GetItemIDs, setId)

            for i = 1, #GEAR_SLOT_IDS do
                local slotId = GEAR_SLOT_IDS[i]
                local itemId, enchId, enchName = nil, "", ""

                if okLocs and type(locs) == "table" and locs[slotId] then
                    local link, resolvedEnchName = resolveItemLocationLinkAndEnchant(locs[slotId])
                    if link then
                        itemId, enchId = parseItemLinkInfo(link)
                        enchName = resolvedEnchName or ""
                    end
                end

                if (not itemId) and okItemIds and type(idMap) == "table" and type(idMap[slotId]) == "number" and idMap[slotId] > 0 then
                    itemId = idMap[slotId]
                end

                if itemId and itemId > 0 then
                    items[#items + 1] = { slot = slotId, id = itemId, enchant = enchId, enchantName = enchName }
                end
            end

            sets[#sets + 1] = {
                setId = setId,
                name = name,
                isEquipped = isEquipped and true or false,
                items = items,
            }
        end
    end

    cachedEquipSets = sets
end

-- ============================================================================
-- Profession Cooldowns & Recipes
-- ============================================================================

local function scanCooldowns()
    if isTearingDown or not sessionReady then return end
    if InCombatLockdown and InCombatLockdown() then return end

    local now = time()

    local bestGreaterReady = 0
    local bestGreaterName = ""
    for _, t in ipairs(GREATER_TRANSMUTES) do
        local st, dur = safeSpellCooldown(t.id)
        local readyAt = computeReadyAtEpoch(st, dur, t.maxHrs)
        if readyAt > bestGreaterReady then
            bestGreaterReady = readyAt
            bestGreaterName = t.name
        end
    end
    if bestGreaterReady > now then
        lastGreaterReadyAt = bestGreaterReady
        lastGreaterType = bestGreaterName
    elseif lastGreaterReadyAt > 0 and lastGreaterReadyAt <= now then
        lastGreaterReadyAt = 0
    end

    local bestLesserReady = 0
    for _, t in ipairs(LESSER_TRANSMUTES) do
        local st, dur = safeSpellCooldown(t.id)
        local readyAt = computeReadyAtEpoch(st, dur, t.maxHrs)
        if readyAt > bestLesserReady then
            bestLesserReady = readyAt
        end
    end
    if bestLesserReady > now then
        lastLesserReadyAt = bestLesserReady
    elseif lastLesserReadyAt > 0 and lastLesserReadyAt <= now then
        lastLesserReadyAt = 0
    end

    local sSt, sDur = safeItemCooldown(SALT_SHAKER_ITEM_ID)
    local sReady = computeReadyAtEpoch(sSt, sDur, 72)
    if sReady > now then
        lastSaltShakerReadyAt = sReady
    elseif lastSaltShakerReadyAt > 0 and lastSaltShakerReadyAt <= now then
        lastSaltShakerReadyAt = 0
    end

    local mSt, mDur = safeSpellCooldown(MOONCLOTH_SPELL_ID)
    local mReady = computeReadyAtEpoch(mSt, mDur, 96)
    if mReady > now then
        lastMoonclothReadyAt = mReady
    elseif lastMoonclothReadyAt > 0 and lastMoonclothReadyAt <= now then
        lastMoonclothReadyAt = 0
    end
end

local function scanTradeSkillRecipes()
    if isTearingDown then return end
    if InCombatLockdown and InCombatLockdown() then return end

    local found = {}
    local seen = {}
    local isAlchemy = false

    if C_TradeSkillUI and C_TradeSkillUI.GetAllRecipeIDs and C_TradeSkillUI.GetRecipeInfo then
        local okLine, profInfo = pcall(C_TradeSkillUI.GetBaseProfessionInfo)
        if okLine and type(profInfo) == "table" and type(profInfo.professionName) == "string" then
            if profInfo.professionName:lower():find("alchemy", 1, true) then
                isAlchemy = true
            end
        end
        if isAlchemy then
            local okIds, ids = pcall(C_TradeSkillUI.GetAllRecipeIDs)
            if okIds and type(ids) == "table" then
                for _, rid in ipairs(ids) do
                    local okR, rinfo = pcall(C_TradeSkillUI.GetRecipeInfo, rid)
                    if okR and type(rinfo) == "table" and rinfo.learned and type(rinfo.name) == "string" and rinfo.name ~= "" then
                        if not seen[rinfo.name] then
                            seen[rinfo.name] = true
                            found[#found + 1] = rinfo.name
                        end
                    end
                end
            end
        end
    end

    if #found == 0 and GetTradeSkillLine and GetNumTradeSkills and GetTradeSkillInfo then
        local okLine, lineName = pcall(GetTradeSkillLine)
        if okLine and type(lineName) == "string" and lineName:lower():find("alchemy", 1, true) then
            local okN, n = pcall(GetNumTradeSkills)
            if okN and type(n) == "number" and n > 0 then
                for i = 1, n do
                    local okI, skillName, skillType = pcall(GetTradeSkillInfo, i)
                    if okI and type(skillName) == "string" and skillName ~= "" and skillType ~= "header" and skillType ~= "subheader" then
                        if not seen[skillName] then
                            seen[skillName] = true
                            found[#found + 1] = skillName
                        end
                    end
                end
            end
        end
    end

    if #found > 0 then
        table.sort(found)
        cachedRecipes = found
        local charKey = getCharKey()
        WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
        WoWForeverHubSyncDB.recipesByChar = WoWForeverHubSyncDB.recipesByChar or {}
        WoWForeverHubSyncDB.recipesByChar[charKey] = found
    end
end

-- ============================================================================
-- Weekly Raid Lockouts
-- ============================================================================

local function scanRaidLockouts()
    if isTearingDown or not sessionReady then return end
    if not GetNumSavedInstances or not GetSavedInstanceInfo then return end

    local okN, num = pcall(GetNumSavedInstances)
    if not okN or type(num) ~= "number" then return end

    local now = time()
    local list = {}
    for i = 1, num do
        local okI, name, _, reset, _, locked, extended, _, isRaid, _, _, numEncounters, encounterProgress = pcall(GetSavedInstanceInfo, i)
        local resetSec = tonumber(reset) or 0
        local total = tonumber(numEncounters) or 0
        local killed = tonumber(encounterProgress) or 0
        if okI and type(name) == "string" and name ~= "" and isRaid and (locked or extended or killed > 0) and resetSec > 0 then
            local bosses = {}
            if GetSavedInstanceEncounterInfo and total > 0 then
                for b = 1, total do
                    local okB, bossName, _, isKilled = pcall(GetSavedInstanceEncounterInfo, i, b)
                    if okB and type(bossName) == "string" and bossName ~= "" and isKilled then
                        bosses[#bosses + 1] = bossName
                    end
                end
            end
            list[#list + 1] = {
                name = name,
                killed = killed,
                total = total,
                resetAt = math.floor(now + resetSec),
                bosses = bosses,
            }
        end
    end

    cachedRaidLockouts = list
end

-- ============================================================================
-- Snapshot Serialization & Persistence
-- ============================================================================

local function buildCharJson(charKey, charName, realm, nowTs)
    local resetKey = getCurrentWeeklyResetEpoch()
    return string.format(
        '{"source":"wowhub-sync","version":"%s","charKey":"%s","charName":"%s","realm":"%s","className":"%s","race":"%s","talents":"%s","activeTalentGroup":%d,"talentSpecs":%s,"level":%d,"xp":%d,"xpMax":%d,"restedXp":%d,"isResting":%s,"zone":"%s","gold":%d,"goldVerified":%s,"reals":%d,"realsVerified":%s,"greaterReadyAt":%d,"greaterType":"%s","lesserReadyAt":%d,"saltShakerReadyAt":%d,"moonclothReadyAt":%d,"equipped":%s,"bags":%s,"equipmentSets":%s,"knownRecipes":%s,"raidLockouts":%s,"encounterKills":%s,"weeklyResetKey":%d,"reputations":%s,"watchersItems":%s,"timestamp":%d}',
        escapeJsonStr(ADDON_VERSION),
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
        encodeStrArray(cachedRecipes),
        encodeRaidLockouts(cachedRaidLockouts),
        encodeEncounterKills(cachedEncounterKills),
        resetKey,
        encodeReputations(cachedReputations),
        encodeWatchersItems(cachedWatchersItems),
        nowTs
    )
end

local function writeSnapshotToDB()
    local charKey, charName, realm = getCharKey()
    if charName == "Unknown" then return nil end

    local nowTs = time()
    local singleJson = buildCharJson(charKey, charName, realm, nowTs)

    WoWForeverHubSyncDB = WoWForeverHubSyncDB or {}
    WoWForeverHubSyncDB.charJsons = WoWForeverHubSyncDB.charJsons or {}
    WoWForeverHubSyncDB.charJsons[charKey] = singleJson
    WoWForeverHubSyncDB.updatedAt = nowTs

    WoWForeverHubSyncDB.last = {
        charName = charName,
        realm = realm,
        gold = cachedGold,
        reals = cachedReals,
        greaterReadyAt = lastGreaterReadyAt,
        greaterType = lastGreaterType,
        lesserReadyAt = lastLesserReadyAt,
        timestamp = nowTs,
    }

    local keys = {}
    for k in pairs(WoWForeverHubSyncDB.charJsons) do
        keys[#keys + 1] = k
    end
    table.sort(keys)

    local charParts = {}
    for i = 1, #keys do
        local k = keys[i]
        local cj = WoWForeverHubSyncDB.charJsons[k]
        if type(cj) == "string" and cj ~= "" then
            charParts[#charParts + 1] = '"' .. escapeJsonStr(k) .. '":' .. cj
        end
    end

    local envelope = string.format(
        '{"source":"wowhub-sync","version":"%s","multiChar":true,"activeKey":"%s","characters":{%s},"timestamp":%d}',
        escapeJsonStr(ADDON_VERSION),
        escapeJsonStr(charKey),
        table.concat(charParts, ","),
        nowTs
    )
    WoWForeverHubSyncDB.json = envelope
    return envelope
end

local function fullScanAndSave(levelOverride)
    if isTearingDown then
        if type(levelOverride) == "number" and levelOverride > cachedLevel then
            cachedLevel = levelOverride
        end
        return writeSnapshotToDB()
    end

    scanCharacterTelemetry(levelOverride)
    scanTalents()
    scanEquipped()
    if not (InCombatLockdown and InCombatLockdown()) then
        scanGold()
        scanReals()
        scanBags()
        scanEquipmentSets()
        scanCooldowns()
        scanReputations()
        scanWatchersItems()
        loadWeeklyEncounterKills()
        scanRaidLockouts()
    end
    lastFullScanAt = GetTime and GetTime() or 0
    return writeSnapshotToDB()
end

local function captureBeforeExit()
    if isTearingDown then return end
    pcall(fullScanAndSave)
end

-- ============================================================================
-- Copy Popup UI (/hub)
-- ============================================================================

local copyFrame
local function showCopyPopup(jsonStr)
    if not copyFrame then
        copyFrame = CreateFrame("Frame", "WoWForeverHubSyncCopyFrame", UIParent, "BasicFrameTemplateWithInset")
        copyFrame:SetSize(560, 260)
        copyFrame:SetPoint("CENTER")
        copyFrame:SetMovable(true)
        copyFrame:EnableMouse(true)
        copyFrame:RegisterForDrag("LeftButton")
        copyFrame:SetScript("OnDragStart", copyFrame.StartMoving)
        copyFrame:SetScript("OnDragStop", copyFrame.StopMovingOrSizing)
        copyFrame:SetFrameStrata("DIALOG")

        if copyFrame.TitleText then
            copyFrame.TitleText:SetText("WoW Forever Hub Sync v" .. ADDON_VERSION .. " — Press Ctrl+C to Copy")
        end

        local scroll = CreateFrame("ScrollFrame", nil, copyFrame, "UIPanelScrollFrameTemplate")
        scroll:SetPoint("TOPLEFT", 14, -32)
        scroll:SetPoint("BOTTOMRIGHT", -34, 14)

        local eb = CreateFrame("EditBox", nil, scroll)
        eb:SetMultiLine(true)
        eb:SetFontObject(ChatFontNormal)
        eb:SetWidth(500)
        eb:SetAutoFocus(true)
        eb:SetScript("OnEscapePressed", function() copyFrame:Hide() end)
        scroll:SetScrollChild(eb)
        copyFrame.editBox = eb
    end

    copyFrame.editBox:SetText(jsonStr or "")
    copyFrame:Show()
    copyFrame.editBox:HighlightText()
    copyFrame.editBox:SetFocus()
end

-- ============================================================================
-- Pre-Exit Secure Hooks
-- ============================================================================

local hooksInstalled = false
local function installPreExitHooks()
    if hooksInstalled then return end
    hooksInstalled = true
    if type(hooksecurefunc) ~= "function" then return end

    if type(_G.Logout) == "function" then
        pcall(hooksecurefunc, "Logout", captureBeforeExit)
    end
    if type(_G.Quit) == "function" then
        pcall(hooksecurefunc, "Quit", captureBeforeExit)
    end
    if type(_G.ForceQuit) == "function" then
        pcall(hooksecurefunc, "ForceQuit", captureBeforeExit)
    end
    if type(_G.ReloadUI) == "function" then
        pcall(hooksecurefunc, "ReloadUI", captureBeforeExit)
    end
    if C_UI and type(C_UI.Reload) == "function" then
        pcall(hooksecurefunc, C_UI, "Reload", captureBeforeExit)
    end
end

-- ============================================================================
-- Event Handling
-- ============================================================================

local frame = CreateFrame("Frame", "WoWForeverHubSyncFrame")

local function safeRegisterEvent(ev)
    pcall(frame.RegisterEvent, frame, ev)
end

local EVENTS = {
    "PLAYER_LOGIN",
    "PLAYER_ENTERING_WORLD",
    "PLAYER_LEAVING_WORLD",
    "PLAYER_CAMPING",
    "PLAYER_QUITING",
    "PLAYER_LOGOUT",
    "PLAYER_LEVEL_UP",
    "PLAYER_XP_UPDATE",
    "UPDATE_EXHAUSTION",
    "PLAYER_UPDATE_RESTING",
    "ZONE_CHANGED_NEW_AREA",
    "PLAYER_MONEY",
    "CURRENCY_DISPLAY_UPDATE",
    "PLAYER_EQUIPMENT_CHANGED",
    "EQUIPMENT_SETS_CHANGED",
    "EQUIPMENT_SWAP_FINISHED",
    "BAG_UPDATE_DELAYED",
    "PLAYER_REGEN_ENABLED",
    "CHARACTER_POINTS_CHANGED",
    "PLAYER_TALENT_UPDATE",
    "ACTIVE_TALENT_GROUP_CHANGED",
    "TRAIT_CONFIG_UPDATED",
    "TRADE_SKILL_SHOW",
    "TRADE_SKILL_LIST_UPDATE",
    "TRADE_SKILL_DATA_SOURCE_CHANGED",
    "SPELL_UPDATE_COOLDOWN",
    "UNIT_SPELLCAST_SUCCEEDED",
    "UPDATE_INSTANCE_INFO",
    "UPDATE_FACTION",
    "ENCOUNTER_END",
}

for _, ev in ipairs(EVENTS) do
    safeRegisterEvent(ev)
end

local heartbeatTickerStarted = false
local function startHeartbeatTicker()
    if heartbeatTickerStarted then return end
    if C_Timer and C_Timer.NewTicker then
        heartbeatTickerStarted = true
        C_Timer.NewTicker(45, function()
            if not isTearingDown and sessionReady and not (InCombatLockdown and InCombatLockdown()) then
                pcall(fullScanAndSave)
            end
        end)
    end
end

frame:SetScript("OnEvent", function(_, event, arg1, arg2, arg3, arg4, arg5)
    if event == "PLAYER_LOGIN" then
        isTearingDown = false
        loginAt = GetTime and GetTime() or 0
        installPreExitHooks()
        seedFromSavedVariables()
        startHeartbeatTicker()
        pcall(fullScanAndSave)
        if C_Timer and C_Timer.After then
            C_Timer.After(2.0, function()
                if not isTearingDown then
                    if RequestRaidInfo then
                        raidInfoRequested = true
                        pcall(RequestRaidInfo)
                    end
                    pcall(fullScanAndSave)
                end
            end)
            C_Timer.After(6.0, function()
                if not isTearingDown then pcall(fullScanAndSave) end
            end)
        end

    elseif event == "PLAYER_ENTERING_WORLD" then
        isTearingDown = false
        installPreExitHooks()
        pcall(fullScanAndSave)
        if C_Timer and C_Timer.After then
            C_Timer.After(1.5, function()
                if not isTearingDown then
                    if RequestRaidInfo then pcall(RequestRaidInfo) end
                    pcall(fullScanAndSave)
                end
            end)
        end

    elseif event == "PLAYER_CAMPING" or event == "PLAYER_QUITING" then
        captureBeforeExit()

    elseif event == "PLAYER_LEAVING_WORLD" or event == "PLAYER_LOGOUT" then
        isTearingDown = true
        pcall(writeSnapshotToDB)

    elseif event == "PLAYER_LEVEL_UP" then
        local newLvl = tonumber(arg1)
        pcall(fullScanAndSave, newLvl)
        if C_Timer and C_Timer.After then
            C_Timer.After(1.0, function()
                if not isTearingDown then pcall(fullScanAndSave, newLvl) end
            end)
        end

    elseif event == "PLAYER_XP_UPDATE" then
        local nowGame = GetTime and GetTime() or 0
        if (nowGame - lastXpScanAt) >= 10 then
            lastXpScanAt = nowGame
            pcall(scanCharacterTelemetry)
            pcall(writeSnapshotToDB)
        end

    elseif event == "UPDATE_EXHAUSTION" or event == "PLAYER_UPDATE_RESTING" or event == "ZONE_CHANGED_NEW_AREA" then
        pcall(scanCharacterTelemetry)
        if event == "ZONE_CHANGED_NEW_AREA" and RequestRaidInfo then
            pcall(RequestRaidInfo)
        end
        pcall(writeSnapshotToDB)

    elseif event == "PLAYER_MONEY" then
        moneyEventSeen = true
        pcall(scanGold)
        pcall(writeSnapshotToDB)

    elseif event == "CURRENCY_DISPLAY_UPDATE" then
        pcall(scanReals)
        pcall(writeSnapshotToDB)

    elseif event == "PLAYER_EQUIPMENT_CHANGED" or event == "EQUIPMENT_SETS_CHANGED" or event == "EQUIPMENT_SWAP_FINISHED" then
        pcall(scanEquipped)
        pcall(scanEquipmentSets)
        pcall(scanWatchersItems)
        pcall(writeSnapshotToDB)

    elseif event == "BAG_UPDATE_DELAYED" then
        local nowGame = GetTime and GetTime() or 0
        if (nowGame - lastBagScanAt) >= 3 then
            pcall(scanBags)
            pcall(scanReals)
            pcall(scanEquipmentSets)
            pcall(scanWatchersItems)
            pcall(writeSnapshotToDB)
        end

    elseif event == "UPDATE_FACTION" then
        local nowGame = GetTime and GetTime() or 0
        if (nowGame - lastRepScanAt) >= 3 then
            pcall(scanReputations)
            pcall(writeSnapshotToDB)
        end

    elseif event == "ENCOUNTER_END" then
        -- arg2 = encounterName, arg5 = success (1 = kill)
        if tonumber(arg5) == 1 and type(arg2) == "string" and arg2 ~= "" then
            pcall(recordEncounterKill, arg2)
            if RequestRaidInfo then pcall(RequestRaidInfo) end
            pcall(writeSnapshotToDB)
        end

    elseif event == "CHARACTER_POINTS_CHANGED" or event == "PLAYER_TALENT_UPDATE" or event == "ACTIVE_TALENT_GROUP_CHANGED" or event == "TRAIT_CONFIG_UPDATED" then
        pcall(scanTalents)
        pcall(writeSnapshotToDB)

    elseif event == "TRADE_SKILL_SHOW" or event == "TRADE_SKILL_LIST_UPDATE" or event == "TRADE_SKILL_DATA_SOURCE_CHANGED" then
        pcall(scanTradeSkillRecipes)
        pcall(scanCooldowns)
        pcall(writeSnapshotToDB)

    elseif event == "SPELL_UPDATE_COOLDOWN" then
        local nowGame = GetTime and GetTime() or 0
        if (nowGame - lastFullScanAt) >= 5 then
            pcall(scanCooldowns)
            pcall(writeSnapshotToDB)
        end

    elseif event == "UNIT_SPELLCAST_SUCCEEDED" then
        if arg1 == "player" then
            if C_Timer and C_Timer.After then
                C_Timer.After(0.6, function()
                    if not isTearingDown then
                        pcall(scanCooldowns)
                        pcall(writeSnapshotToDB)
                    end
                end)
            end
        end

    elseif event == "UPDATE_INSTANCE_INFO" then
        pcall(scanRaidLockouts)
        pcall(writeSnapshotToDB)

    elseif event == "PLAYER_REGEN_ENABLED" then
        pcall(fullScanAndSave)
    end
end)

-- ============================================================================
-- Slash Commands (/hub, /hub sync, /hub status)
-- ============================================================================

SLASH_WOWFOREVERHUBSYNC1 = "/hub"
SlashCmdList["WOWFOREVERHUBSYNC"] = function(msg)
    local cmd = tostring(msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
    if RequestRaidInfo then pcall(RequestRaidInfo) end
    local envelope = fullScanAndSave()
    local _, charName = getCharKey()

    if cmd == "status" or cmd == "sync" then
        local wRep = cachedReputations["The Watchers"]
        local wStr = wRep and (wRep.standing .. " " .. wRep.current .. "/" .. wRep.max) or "Not discovered"
        local enchNamed = 0
        for _, g in ipairs(cachedEquipped) do
            if g.enchantName and g.enchantName ~= "" then enchNamed = enchNamed + 1 end
        end
        print(string.format(
            "|cff38bdf8[WoWHubSync v%s]|r %s (Lv%d %s) | XP: %d/%d (Resting: %s) | Gold: %dg | Reals: %d | Gear: %d eq (%d ench named) | Watchers: %s | Kills: %d",
            ADDON_VERSION,
            charName,
            cachedLevel,
            cachedClass,
            cachedXp,
            cachedXpMax,
            cachedIsResting and "Yes" or "No",
            cachedGold,
            cachedReals,
            #cachedEquipped,
            enchNamed,
            wStr,
            #cachedEncounterKills
        ))
        return
    end

    showCopyPopup(envelope or "")
    print(string.format(
        "|cff38bdf8[WoWHubSync v%s]|r Synced %s (Lv%d, %dg, %d Reals). Snapshot saved for Hub auto-import.",
        ADDON_VERSION, charName, cachedLevel, cachedGold, cachedReals
    ))
end
