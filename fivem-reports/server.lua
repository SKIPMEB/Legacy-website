local function apiBase()
  return GetConvar('legacy_reports_api', '')
end

local function sharedSecret()
  return GetConvar('legacy_reports_secret', '')
end

local function qboxGroups()
  local groups = {}
  for group in string.gmatch(GetConvar('legacy_report_groups', 'admin,staff,mod'), '([^,]+)') do
    local trimmed = string.gsub(group, '^%s*(.-)%s*$', '%1')
    if trimmed ~= '' then table.insert(groups, trimmed) end
  end
  return groups
end

local function qboxStarted()
  return GetResourceState('qbx_core') == 'started'
end

local function getDiscordId(player)
  for _, identifier in ipairs(GetPlayerIdentifiers(player)) do
    if string.sub(identifier, 1, 8) == 'discord:' then
      return string.sub(identifier, 9)
    end
  end
  return nil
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

local function notify(player, message, color)
  if player ~= 0 and qboxStarted() then
    local notifyType = 'inform'
    if color and color[1] == 239 then notifyType = 'error' end
    if color and color[2] == 197 then notifyType = 'success' end
    if color and color[1] == 245 then notifyType = 'warning' end
    local ok = pcall(function()
      exports.qbx_core:Notify(player, message, notifyType, 7000, 'Reports')
    end)
    if ok then return end
  end
  TriggerClientEvent('chat:addMessage', player, {
    color = color or { 113, 151, 196 },
    multiline = true,
    args = { 'REPORT', message }
  })
end

local function isStaff(player)
  if player == 0 or IsPlayerAceAllowed(player, 'legacy.staff') then return true end
  if qboxStarted() then
    local ok, allowed = pcall(function()
      return exports.qbx_core:HasGroup(player, qboxGroups())
    end)
    if ok and allowed then return true end
  end
  return false
end

local function playerName(player)
  if qboxStarted() then
    local ok, qbxPlayer = pcall(function()
      return exports.qbx_core:GetPlayer(player)
    end)
    if ok and qbxPlayer and qbxPlayer.PlayerData then
      local charinfo = qbxPlayer.PlayerData.charinfo or {}
      local fullName = ((charinfo.firstname or '') .. ' ' .. (charinfo.lastname or ''))
      fullName = string.gsub(fullName, '^%s*(.-)%s*$', '%1')
      if fullName ~= '' then return fullName end
    end
  end
  return GetPlayerName(player) or ('Spelare ' .. player)
end

local function request(method, route, payload, callback)
  local base = apiBase()
  local secret = sharedSecret()
  if base == '' or secret == '' then
    callback(0, nil, 'Reportsystemet är inte konfigurerat.')
    return
  end

  PerformHttpRequest(base .. route, function(statusCode, body)
    local parsed = nil
    if body and body ~= '' then
      local ok, value = pcall(json.decode, body)
      if ok then parsed = value end
    end
    callback(statusCode, parsed, parsed and parsed.error or nil)
  end, method, payload and json.encode(payload) or '', {
    ['Content-Type'] = 'application/json',
    ['X-Report-Secret'] = secret
  })
end

local function requireStaff(player)
  if isStaff(player) then return true end
  notify(player, 'Du saknar staffbehörighet.', { 239, 68, 68 })
  return false
end

RegisterCommand('report', function(source, args)
  if source == 0 then return end
  local message = table.concat(args, ' ')
  if string.len(message) < 5 then
    notify(source, 'Använd: /report [beskriv problemet]')
    return
  end
  local discordId = getDiscordId(source)
  if not discordId then
    notify(source, 'Discord kunde inte hittas. Starta Discord och försök igen.', { 239, 68, 68 })
    return
  end

  request('POST', '/api/internal/reports', {
    reporterDiscordId = discordId,
    reporterName = playerName(source),
    playerSource = source,
    message = message
  }, function(status, response, errorMessage)
    if status == 200 and response and response.id then
      notify(source, ('Din report #%s är skickad. Staff kan svara ingame eller från hemsidan.'):format(response.id), { 34, 197, 94 })
      for _, player in ipairs(GetPlayers()) do
        local staffSource = tonumber(player)
        if staffSource and isStaff(staffSource) then
          notify(staffSource, ('Ny report #%s från %s: %s'):format(response.id, playerName(source), message), { 245, 158, 11 })
        end
      end
    else
      notify(source, errorMessage or 'Reporten kunde inte skickas.', { 239, 68, 68 })
    end
  end)
end, false)

RegisterNetEvent('legacy-reports:create', function(message)
  local playerSource = source
  message = tostring(message or '')
  if string.len(message) < 5 or string.len(message) > 1500 then
    TriggerClientEvent('legacy-reports:result', playerSource, false, 'Beskriv problemet med 5–1500 tecken.')
    return
  end
  local discordId = getDiscordId(playerSource)
  if not discordId then
    TriggerClientEvent('legacy-reports:result', playerSource, false, 'Discord kunde inte hittas. Starta Discord och försök igen.')
    return
  end

  request('POST', '/api/internal/reports', {
    reporterDiscordId = discordId,
    reporterName = playerName(playerSource),
    playerSource = playerSource,
    message = message
  }, function(status, response, errorMessage)
    if status == 200 and response and response.id then
      local confirmation = ('Din report #%s är skickad. Staff kan svara ingame eller från hemsidan.'):format(response.id)
      notify(playerSource, confirmation, { 34, 197, 94 })
      TriggerClientEvent('legacy-reports:result', playerSource, true, confirmation, response.id)
      for _, player in ipairs(GetPlayers()) do
        local staffSource = tonumber(player)
        if staffSource and isStaff(staffSource) then
          notify(staffSource, ('Ny report #%s från %s: %s'):format(response.id, playerName(playerSource), message), { 245, 158, 11 })
        end
      end
    else
      local failure = errorMessage or 'Reporten kunde inte skickas.'
      notify(playerSource, failure, { 239, 68, 68 })
      TriggerClientEvent('legacy-reports:result', playerSource, false, failure)
    end
  end)
end)

RegisterCommand('reports', function(source)
  if not requireStaff(source) then return end
  request('GET', '/api/internal/reports/open', nil, function(status, response)
    if status ~= 200 or not response then
      notify(source, 'Kunde inte hämta reports.', { 239, 68, 68 })
      return
    end
    local reports = response.reports or {}
    notify(source, ('Aktiva reports: %s'):format(#reports))
    for index = 1, math.min(#reports, 15) do
      local report = reports[index]
      notify(source, ('#%s [%s] %s (ID %s): %s'):format(
        report.id,
        report.status,
        report.reporter_name,
        report.player_source or '?',
        report.message
      ))
    end
  end)
end, false)

RegisterCommand('reportreply', function(source, args)
  if not requireStaff(source) then return end
  local reportId = tonumber(args[1])
  local message = table.concat(args, ' ', 2)
  if not reportId or message == '' then
    notify(source, 'Använd: /reportreply [id] [meddelande]')
    return
  end
  request('POST', ('/api/internal/reports/%s/reply'):format(reportId), {
    authorType = 'staff',
    authorDiscordId = getDiscordId(source),
    authorName = source == 0 and 'Console' or playerName(source),
    message = message
  }, function(status, _, errorMessage)
    notify(source, status == 200 and ('Svar skickat på report #%s.'):format(reportId) or (errorMessage or 'Svaret kunde inte skickas.'))
  end)
end, false)

local function reportActionCommand(commandName, action)
  RegisterCommand(commandName, function(source, args)
    if not requireStaff(source) then return end
    local reportId = tonumber(args[1])
    if not reportId then
      notify(source, ('Använd: /%s [id]'):format(commandName))
      return
    end
    request('POST', ('/api/internal/reports/%s/status'):format(reportId), {
      action = action,
      actorDiscordId = getDiscordId(source),
      actorName = source == 0 and 'Console' or playerName(source)
    }, function(status, _, errorMessage)
      notify(source, status == 200 and ('Report #%s uppdaterad.'):format(reportId) or (errorMessage or 'Åtgärden misslyckades.'))
    end)
  end, false)
end

reportActionCommand('reportclaim', 'claim')
reportActionCommand('reportclose', 'close')

local function withReport(source, reportId, callback)
  request('GET', '/api/internal/reports/open', nil, function(status, response)
    if status ~= 200 or not response then
      notify(source, 'Kunde inte hämta reporten.', { 239, 68, 68 })
      return
    end
    for _, report in ipairs(response.reports or {}) do
      if tonumber(report.id) == tonumber(reportId) then
        callback(report)
        return
      end
    end
    notify(source, 'Reporten är stängd eller hittades inte.', { 239, 68, 68 })
  end)
end

RegisterCommand('reportgoto', function(source, args)
  if not requireStaff(source) or source == 0 then return end
  local reportId = tonumber(args[1])
  if not reportId then return notify(source, 'Använd: /reportgoto [id]') end
  withReport(source, reportId, function(report)
    local target = tonumber(report.player_source)
    if not target or not GetPlayerName(target) then return notify(source, 'Spelaren är inte online.', { 239, 68, 68 }) end
    local targetPed = GetPlayerPed(target)
    local staffPed = GetPlayerPed(source)
    if targetPed == 0 or staffPed == 0 then return notify(source, 'Kunde inte hitta spelaren.', { 239, 68, 68 }) end
    local coords = GetEntityCoords(targetPed)
    SetEntityCoords(staffPed, coords.x, coords.y, coords.z, false, false, false, false)
    notify(source, ('Teleporterad till %s.'):format(report.reporter_name), { 34, 197, 94 })
  end)
end, false)

RegisterCommand('reportbring', function(source, args)
  if not requireStaff(source) or source == 0 then return end
  local reportId = tonumber(args[1])
  if not reportId then return notify(source, 'Använd: /reportbring [id]') end
  withReport(source, reportId, function(report)
    local target = tonumber(report.player_source)
    if not target or not GetPlayerName(target) then return notify(source, 'Spelaren är inte online.', { 239, 68, 68 }) end
    local targetPed = GetPlayerPed(target)
    local staffPed = GetPlayerPed(source)
    if targetPed == 0 or staffPed == 0 then return notify(source, 'Kunde inte hitta spelaren.', { 239, 68, 68 }) end
    local coords = GetEntityCoords(staffPed)
    SetEntityCoords(targetPed, coords.x, coords.y, coords.z, false, false, false, false)
    notify(source, ('%s har hämtats till dig.'):format(report.reporter_name), { 34, 197, 94 })
  end)
end, false)

CreateThread(function()
  while true do
    Wait(5000)
    local onlineDiscordIds = {}
    local sourceByDiscord = {}
    for _, player in ipairs(GetPlayers()) do
      local playerSource = tonumber(player)
      local discordId = getDiscordId(playerSource)
      if discordId then
        table.insert(onlineDiscordIds, discordId)
        sourceByDiscord[discordId] = playerSource
      end
    end

    if #onlineDiscordIds > 0 then
      request('POST', '/api/internal/reports/poll', {
        onlineDiscordIds = onlineDiscordIds
      }, function(status, response)
        if status ~= 200 or not response then return end
        for _, message in ipairs(response.messages or {}) do
          local target = sourceByDiscord[tostring(message.reporter_discord_id)]
          if target then
            notify(target, ('#%s %s: %s'):format(message.report_id, message.author_name, message.message), { 59, 130, 246 })
          end
        end
      end)
    end
  end
end)

CreateThread(function()
  while true do
    Wait(3000)
    local players = {}
    for _, player in ipairs(GetPlayers()) do
      local playerSource = tonumber(player)
      local ped = playerSource and GetPlayerPed(playerSource) or 0
      if playerSource and ped ~= 0 then
        local coords = GetEntityCoords(ped)
        local playerData = nil
        if qboxStarted() then
          local ok, qbxPlayer = pcall(function()
            return exports.qbx_core:GetPlayer(playerSource)
          end)
          if ok and qbxPlayer then playerData = qbxPlayer.PlayerData end
        end
        local job = playerData and playerData.job or {}
        local identifiers = getSafeIdentifiers(playerSource)
        table.insert(players, {
          source = playerSource,
          name = playerName(playerSource),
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
        })
      end
    end

    request('POST', '/api/internal/players/snapshot', {
      players = players
    }, function() end)
  end
end)
