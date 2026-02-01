# JIT Icebreaker Bot

This Discord bot posts an icebreaker question and starts a thread in a specific channel on **every business day (Monday-Friday) at 12:00 PM America/New_York**.

## Files

- `index.js` – main bot file (cron + posting logic)
- `icebreakers.json` – list of icebreaker questions (edit this with your full list)
- `.env` – environment variables (fill in your own values)
- `package.json` – Node project config and dependencies

## Setup

1. In the Discord Developer Portal, create a bot (or reuse your existing JIT bot) and copy its **bot token**.
2. In Discord, right-click your `#icebreakers` text channel → **Copy Channel ID** (make sure Developer Mode is on).
3. Open `.env` and fill in:
   - `DISCORD_TOKEN`
   - `ICEBREAKERS_CHANNEL_ID`
   - `ICEBREAKERS_START_DATE` (optional, `YYYY-MM-DD` for the first question)
   - `ICEBREAKERS_START_INDEX` (optional, defaults to `0`)
4. Install dependencies:

   ```bash
   npm install
   ```

5. Run the bot:

   ```bash
   npm start
   ```

The bot must stay running for the scheduled posts to fire.

To test immediately, you can temporarily uncomment the `postIcebreaker()` call inside `client.once('ready', ...)` in `index.js`.
