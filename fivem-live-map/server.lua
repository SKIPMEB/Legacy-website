local function trim(value)
  return string.gsub(tostring(value or ''), '^%s*(.-)%s*$', '%1')
end

local function boolConvar(name, fallback)
  local value = string.lower(trim(GetConvar(name, fallback and 'true' or 'false')))
  return value == '1' or value == 'true' or value == 'yes' or value == 'on'
end

local function apiBase()
  local value = trim(GetConvar('legacy_live_map_api', ''))
  if value == '' then value = trim(GetConvar('legacy_reports_api', '')) end
  return string.gsub(value, '/+$', '')
end

local function sharedSecret()
  local value = trim(GetConvar('legacy_live_map_secret', ''))
  if value == '' then value = trim(GetConvar('legacy_reports_secret', '')) end
  return value
end

local function interval()
  local value = tonumber(GetConvar('legacy_live_map_interval', '2500')) or 2500
  if value < 1000 then value = 1000 end
  if value > 15000 then value = 15000 end
  return value
end

local function debugEnabled()
  return boolConvar('legacy_live_map_debug', false)
end

local function qboxStarted()
  return GetResourceState('qbx_core') == 'started'
end

local function log(message)
  if debugEnabled() then
    print(('[legacy-live-map] %s'):format(message))
  end
end

local function getDiscordId(player)
  for _, identifier in ipairs(GetPlayerIdentifiers(player)) do
    if string.sub(identifier, 1, 8) == 'discord:' then
      return string.sub(identifier, 9)
    end
  end
  return ''
end

local function getSafeIdentifiers(player)
  local result = {
    licenseId = '',
    license2Id = '',
    fivemId = '',
    steamId = ''
  }
  for _, identifier in ipairs(GetPlayerIdentifiers(player)) do
    if string.sub(identifier, 1, 8) == 'license:' then
      result.licenseId = identifier
    elseif string.sub(identifier, 1, 9) == 'license2:' then
      result.license2Id = identifier
    elseif string.sub(identifier, 1, 6) == 'fivem:' then
      result.fivemId = identifier
    elseif string.sub(identifier, 1, 6) == 'steam:' then
      result.steamId = identifier
    end
  end
  return result
end

local function getQboxPlayerData(player)
  if not qboxStarted() then return nil end
  local ok, qbxPlayer = pcall(function()
    return exports.qbx_core:GetPlayer(player)
  end)
  if ok and qbxPlayer and qbxPlayer.PlayerData then
    return qbxPlayer.PlayerData
  end
  return nil
end

local function playerName(player, playerData)
  local charinfo = playerData and playerData.charinfo or {}
  local fullName = trim((charinfo.firstname or '') .. ' ' .. (charinfo.lastname or ''))
  if fullName ~= '' then return fullName end
  return GetPlayerName(player) or ('Spelare ' .. tostring(player))
end

local function buildSnapshot()
  local players = {}
  for _, player in ipairs(GetPlayers()) do
    local playerSource = tonumber(player)
    local ped = playerSource and GetPlayerPed(playerSource) or 0
    if playerSource and ped ~= 0 and DoesEntityExist(ped) then
      local coords = GetEntityCoords(ped)
      local playerData = getQboxPlayerData(playerSource)
      local job = playerData and playerData.job or {}
      local identifiers = getSafeIdentifiers(playerSource)
      players[#players + 1] = {
        source = playerSource,
        name = playerName(playerSource, playerData),
        discordId = getDiscordId(playerSource),
        citizenId = playerData and playerData.citizenid or '',
        licenseId = identifiers.licenseId,
        license2Id = identifiers.license2Id,
        fivemId = identifiers.fivemId,
        steamId = identifiers.steamId,
        x = coords.x,
        y = coords.y,
        z = coords.z,
        heading = GetEntityHeading(ped),
        health = GetEntityHealth(ped),
        ping = GetPlayerPing(playerSource),
        job = job.name or '',
        jobLabel = job.label or job.name or '',
        onDuty = job.onduty == true
      }
    end
  end
  return players
end

local function sendSnapshot(players)
  local base = apiBase()
  local secret = sharedSecret()
  if base == '' or secret == '' then
    log('Saknar legacy_live_map_api/legacy_live_map_secret.')
    return
  end

  PerformHttpRequest(base .. '/api/internal/players/snapshot', function(statusCode, body)
    if statusCode ~= 200 then
      print(('[legacy-live-map] Snapshot misslyckades (%s): %s'):format(tostring(statusCode), tostring(body or '')))
      return
    end
    log(('Snapshot skickad: %s spelare'):format(#players))
  end, 'POST', json.encode({ players = players }), {
    ['Content-Type'] = 'application/json',
    ['X-Report-Secret'] = secret
  })
end

RegisterCommand('legacymaptest', function(source)
  local players = buildSnapshot()
  sendSnapshot(players)
  local message = ('Legacy live map snapshot skickad: %s spelare.'):format(#players)
  if source == 0 then
    print('[legacy-live-map] ' .. message)
  else
    TriggerClientEvent('chat:addMessage', source, {
      color = { 34, 211, 238 },
      args = { 'Legacy', message }
    })
  end
end, true)

CreateThread(function()
  Wait(5000)
  print('[legacy-live-map] Startad. Skickar livepositioner till Legacy Portal.')
  while true do
    sendSnapshot(buildSnapshot())
    Wait(interval())
  end
end)
