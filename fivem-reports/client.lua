local isOpen = false

local function setOpen(value)
  isOpen = value
  SetNuiFocus(value, value)
  SendNUIMessage({ action = value and 'open' or 'close' })
end

RegisterCommand('reportui', function()
  setOpen(not isOpen)
end, false)

RegisterKeyMapping('reportui', 'Öppna reportmenyn', 'keyboard', 'F7')

RegisterNUICallback('close', function(_, callback)
  setOpen(false)
  callback({ ok = true })
end)

RegisterNUICallback('submit', function(data, callback)
  local message = tostring(data and data.message or '')
  if #message < 5 or #message > 1500 then
    callback({ ok = false, error = 'Beskriv problemet med 5–1500 tecken.' })
    return
  end
  TriggerServerEvent('legacy-reports:create', message)
  callback({ ok = true })
end)

RegisterNetEvent('legacy-reports:result', function(success, message, reportId)
  SendNUIMessage({
    action = 'result',
    success = success == true,
    message = message,
    reportId = reportId
  })
end)

CreateThread(function()
  while true do
    if isOpen and IsPauseMenuActive() then setOpen(false) end
    Wait(250)
  end
end)
