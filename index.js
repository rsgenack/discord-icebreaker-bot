import 'dotenv/config';
import { Client, GatewayIntentBits } from 'discord.js';
import cron from 'node-cron';
import fs from 'fs';
import http from 'http';

const icebreakersPath = new URL('./icebreakers.json', import.meta.url);
const icebreakers = JSON.parse(fs.readFileSync(icebreakersPath, 'utf8'));

const { DISCORD_TOKEN, ICEBREAKERS_CHANNEL_ID } = process.env;

if (!DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN is not set in .env');
  process.exit(1);
}

if (!ICEBREAKERS_CHANNEL_ID) {
  console.error('ICEBREAKERS_CHANNEL_ID is not set in .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const STATE_FILE = './icebreaker-state.json';

function getState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { index: 0 };
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function postIcebreaker(advance = true) {
  const channel = await client.channels.fetch(ICEBREAKERS_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) {
    console.error('Icebreakers channel not found or not text-based');
    return;
  }

  const state = getState();
  const question = icebreakers[state.index];

  if (advance) {
    const nextIndex = (state.index + 1) % icebreakers.length;
    saveState({ index: nextIndex });
  }

  const today = new Date();
  const dateLabel = today.toLocaleDateString('en-US', {
    timeZone: 'America/New_York',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const message = await channel.send(`❓ **${question}**\n${dateLabel}`);

  await message.startThread({
    name: `Icebreaker – ${dateLabel}`,
    autoArchiveDuration: 1440, // 24 hours
  });

  console.log(`Posted icebreaker for ${dateLabel}: ${question}`);
}

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);

  // Cron: 12:00 PM America/New_York every Friday
  // ┌───────────── minute (0 - 59)
  // │ ┌─────────── hour (0 - 23)
  // │ │ ┌───────── day of month (1 - 31)
  // │ │ │ ┌─────── month (1 - 12)
  // │ │ │ │ ┌───── day of week (0 - 7) (0 or 7 is Sunday, 5 is Friday)
  // │ │ │ │ │
  // 0 12 * * 5  → Friday at 12:00
  cron.schedule(
    '0 12 * * 5',
    () => {
      postIcebreaker().catch(console.error);
    },
    {
      timezone: 'America/New_York',
    }
  );

  // Test mode: post one icebreaker immediately on startup without advancing the counter.
  // Comment this line back out after you verify it works.
   // postIcebreaker(false).catch(console.error);
});

// HTTP server for Cloud Run health checks and manual triggers
const PORT = process.env.PORT || 8080;
const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      status: 'ok', 
      bot: client.user?.tag || 'not ready',
      uptime: process.uptime() 
    }));
  } else if (req.url === '/test') {
    // Trigger a test icebreaker post without advancing the counter
    postIcebreaker(false)
      .then(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'success', message: 'Test icebreaker posted!' }));
      })
      .catch(err => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'error', message: err.message }));
      });
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

server.listen(PORT, () => {
  console.log(`HTTP server listening on port ${PORT} for health checks`);
});

client.login(process.env.DISCORD_TOKEN);
