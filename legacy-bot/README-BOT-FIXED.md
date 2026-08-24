# Legacy Discord Bot

Discord-tickets är borttagna och hanteras på Legacy-portalen. Starta hela
systemet från projektroten med `npm start`, och kör sedan `/setup` i Discord för
att skapa botens logg-, alert-, status- och välkomstkanaler.

## What was fixed

- Removed leaked real tokens/secrets from the deliverable.
- Removed broken random empty files that were accidentally created in the bot folder.
- Replaced deprecated `SelectMenuBuilder` with `StringSelectMenuBuilder` for discord.js v14.
- Added missing `hasPermission()` and `canClaimTicket()` functions.
- Added required `.env` validation so the bot tells you exactly what is missing.
- Fixed ticket claim button so it edits the existing ticket message instead of deleting/reposting it.
- Fixed ticket transcript folder creation and safer transcript filenames.
- Added better error handling around channels, invites and interactions.
- Made temp voice and Twitch/stream announcements optional.
- Fixed invite tracker crashes when invites cannot be fetched.

## Install

```bash
cd legacy-bot
npm install
cp .env.example .env
```

Fill in `.env` with your new bot token and channel/role IDs.

## Start

```bash
npm start
```

## Discord Developer Portal settings

Enable these bot privileged gateway intents:

- Server Members Intent
- Message Content Intent
- Presence Intent, only if you use stream announcements

## Bot permissions needed

Recommended permissions:

- Manage Channels
- Manage Roles, only for ticket/temp voice permission overwrites
- Manage Messages
- View Channels
- Send Messages
- Read Message History
- Ban Members
- Kick Members
- Moderate Members
- Manage Server, only if you want invite tracking

## Important

Your old upload contained a real bot token in `.env` and `config.json`. Reset the bot token in the Discord Developer Portal before using this.
