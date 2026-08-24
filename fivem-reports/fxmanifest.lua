fx_version 'cerulean'
game 'gta5'

author 'Legacy Portal'
description 'Shared ingame/web report system for Legacy Portal'
version '1.0.0'

dependency 'qbx_core'

ui_page 'web/index.html'

client_script 'client.lua'
server_script 'server.lua'

files {
  'web/index.html',
  'web/style.css',
  'web/app.js'
}
