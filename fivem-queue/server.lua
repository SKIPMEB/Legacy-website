local function getDiscordId(player)
  for _, identifier in ipairs(GetPlayerIdentifiers(player)) do
    if string.sub(identifier, 1, 8) == 'discord:' then
      return string.sub(identifier, 9)
    end
  end
  return nil
end

local function queueApiBase()
  return string.gsub(GetConvar('legacy_queue_api', ''), '/+$', '')
end

local function queueSecret()
  return GetConvar('legacy_queue_secret', '')
end

local function verifyQueue(discordId, callback)
  local apiBase = queueApiBase()
  local sharedSecret = queueSecret()
  if apiBase == '' or sharedSecret == '' then
    callback(false, 'Serverkön är inte konfigurerad.')
    return
  end

  PerformHttpRequest(apiBase .. '/api/internal/queue/verify', function(statusCode, body)
    if statusCode ~= 200 then
      callback(false, ('Kösystemet kunde inte nås (%s).'):format(tostring(statusCode)))
      return
    end

    local ok, response = pcall(json.decode, body or '')
    if not ok or type(response) ~= 'table' then
      callback(false, 'Kösystemet gav ett ogiltigt svar.')
      return
    end

    callback(true, response)
  end, 'POST', json.encode({ discordId = discordId }), {
    ['Content-Type'] = 'application/json',
    ['X-Queue-Secret'] = sharedSecret
  })
end

RegisterCommand('legacyqueuetest', function(source)
  if source ~= 0 then return end
  verifyQueue('000000000000000000', function(ok, response)
    if ok then
      print(('[legacy-queue] Portal svarade. allowed=%s error=%s'):format(tostring(response.allowed), tostring(response.error or '')))
    else
      print(('[legacy-queue] Test misslyckades: %s'):format(tostring(response)))
    end
  end)
end, true)

AddEventHandler('playerConnecting', function(_, _, deferrals)
  local player = source

  deferrals.defer()
  Wait(0)
  deferrals.update('Verifierar din plats i Legacy Portal-kön...')

  if queueApiBase() == '' or queueSecret() == '' then
    deferrals.done('Serverkön är inte konfigurerad. Kontakta serverledningen.')
    return
  end

  local discordId = getDiscordId(player)
  if not discordId then
    deferrals.done('Discord kunde inte hittas. Starta Discord, koppla kontot och försök igen.')
    return
  end

  verifyQueue(discordId, function(ok, response)
    if not ok then
      deferrals.done(response or 'Kösystemet kunde inte nås. Försök igen om en liten stund.')
      return
    end
    if response.allowed then
      deferrals.done()
    else
      deferrals.done(response.error or 'Du måste gå med i kön via Legacy Portal först.')
    end
  })
end)
