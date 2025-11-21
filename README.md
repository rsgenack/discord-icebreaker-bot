# JIT Icebreaker Bot

This Discord bot posts an icebreaker question and starts a thread in a specific channel on **Monday, Wednesday, and Friday at 9:00 AM America/New_York**.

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
   - `ICEBREAKER_CHANNEL_ID`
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
