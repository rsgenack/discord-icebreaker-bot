import 'dotenv/config';

const base = process.env.LIVE_SERVICE_URL;
if (!base) {
  console.error('LIVE_SERVICE_URL is not set in .env');
  process.exit(1);
}

const url = `${base.replace(/\/$/, '')}/trigger`;
const res = await fetch(url);
const body = await res.text();
let data;
try {
  data = JSON.parse(body);
} catch {
  data = { message: body };
}
if (!res.ok) {
  console.error('Trigger failed:', res.status, data);
  process.exit(1);
}
console.log('Trigger ok:', data);
