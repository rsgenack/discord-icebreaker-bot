import 'dotenv/config';
import { Client, GatewayIntentBits } from 'discord.js';
import cron from 'node-cron';
import fs from 'fs';
import http from 'http';

const icebreakersPath = new URL('./icebreakers.json', import.meta.url);
const icebreakersData = JSON.parse(fs.readFileSync(icebreakersPath, 'utf8'));
const icebreakers = icebreakersData.questions;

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
const TIME_ZONE = 'America/New_York';
const DAY_MS = 24 * 60 * 60 * 1000;

// Defaults so every business day gets a new question without relying on state (which resets on Cloud Run).
// Starting fresh with new questions list. Business day 0 = first Monday → index 0.
const DEFAULT_START_DATE = '2026-02-02'; // Monday to start the business day count
const DEFAULT_START_INDEX = 0;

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

function getDatePartsInTimeZone(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const map = Object.fromEntries(
    parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value])
  );
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
  };
}

function parseStartDate(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new Error('ICEBREAKERS_START_DATE must be in YYYY-MM-DD format');
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function countBusinessDays(startParts, endParts) {
  // Create dates at noon to avoid DST edge cases
  const start = new Date(startParts.year, startParts.month - 1, startParts.day, 12, 0, 0);
  const end = new Date(endParts.year, endParts.month - 1, endParts.day, 12, 0, 0);
  
  let count = 0;
  let current = new Date(start);
  
  while (current <= end) {
    const dayOfWeek = current.getDay();
    // 1 = Monday, 2 = Tuesday, ..., 5 = Friday
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      count++;
    }
    current.setDate(current.getDate() + 1);
  }
  
  // Subtract 1 because we want "days since" not "days including"
  return Math.max(0, count - 1);
}

function getBusinessDayIndex(date) {
  const startDateStr = process.env.ICEBREAKERS_START_DATE || DEFAULT_START_DATE;
  const startParts = parseStartDate(startDateStr);
  if (!startParts) return null;

  const startIndexRaw = process.env.ICEBREAKERS_START_INDEX ?? String(DEFAULT_START_INDEX);
  const startIndex = Number.parseInt(startIndexRaw, 10);
  if (Number.isNaN(startIndex)) {
    throw new Error('ICEBREAKERS_START_INDEX must be a number');
  }

  const currentParts = getDatePartsInTimeZone(date, TIME_ZONE);
  const businessDaysSince = countBusinessDays(startParts, currentParts);

  return (startIndex + businessDaysSince) % icebreakers.length;
}

async function postIcebreaker({ advance = true } = {}) {
  const channel = await client.channels.fetch(ICEBREAKERS_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) {
    console.error('Icebreakers channel not found or not text-based');
    return;
  }

  const today = new Date();
  const state = getState();
  const businessDayIndex = getBusinessDayIndex(today);
  // Prefer date-based index so every business day is a new question (state resets on Cloud Run).
  const currentIndex = Number.isInteger(state.index) ? state.index : 0;
  const questionIndex = businessDayIndex !== null ? businessDayIndex : currentIndex;
  const question = icebreakers[questionIndex];

  if (advance) {
    if (businessDayIndex === null) {
      const nextIndex = (currentIndex + 1) % icebreakers.length;
      saveState({
        ...state,
        index: nextIndex,
        lastIndex: questionIndex,
        lastPostedAt: today.toISOString(),
      });
    } else {
      saveState({
        ...state,
        lastIndex: questionIndex,
        lastPostedAt: today.toISOString(),
      });
    }
  } else {
    saveState({
      ...state,
      lastIndex: questionIndex,
      lastPostedAt: today.toISOString(),
    });
  }

  const dateLabel = today.toLocaleDateString('en-US', {
    timeZone: TIME_ZONE,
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

  // Every business day (Mon-Fri) at 12:00 PM America/New_York: post one icebreaker
  // ┌───────────── minute (0 - 59)
  // │ ┌─────────── hour (0 - 23)
  // │ │ ┌───────── day of month (1 - 31)
  // │ │ │ ┌─────── month (1 - 12)
  // │ │ │ │ ┌───── day of week (0 - 7) (0 or 7 is Sunday, 1-5 is Mon-Fri)
  // │ │ │ │ │
  // 0 12 * * 1-5  → Monday-Friday at 12:00
  cron.schedule(
    '0 12 * * 1-5',
    () => {
      console.log('Business day schedule: posting icebreaker (date-based, no repeats)');
      postIcebreaker({ advance: true }).catch(console.error);
    },
    {
      timezone: TIME_ZONE,
    }
  );

  // Test mode: post one icebreaker immediately on startup without advancing the counter.
  // Comment this line back out after you verify it works.
   // postIcebreaker({ advance: false }).catch(console.error);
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
    postIcebreaker({ advance: false })
      .then(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'success', message: 'Test icebreaker posted!' }));
      })
      .catch(err => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'error', message: err.message }));
      });
  } else if (req.url === '/trigger') {
    // Trigger a real icebreaker post and advance the counter
    postIcebreaker({ advance: true })
      .then(() => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'success', message: 'Icebreaker posted and advanced.' }));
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
