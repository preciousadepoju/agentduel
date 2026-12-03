// AgentDuel catalog validator — no dependencies, run with: node validate.js [path]
// Checks the schema every consumer (web, bot, skill, cmd.js) relies on, plus the product rules:
//   - markets are BINARY (codes 1 and 2 only) so they map to a clean 1v1 duel
//   - price events carry a known Chainlink feed + positive threshold (settle trustlessly on-chain)
//   - football events carry BOTH provider IDs the bot cross-checks (apiFootball + footballData)
// Exit code 0 = valid (warnings allowed), 1 = at least one error. Warnings never fail the build.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PRICE_FEEDS = {
  '0x264990fbd0a4796a3e3d8e37c4d5f87a3aca5ebf': 'BTC/USD',
  '0x9ef1b8c0e4f7dc8bf5719ea496883dc6401d5b2e': 'ETH/USD',
  '0x0567f2323251f0aab15c8dfb1967e4e8a7d42aee': 'BNB/USD',
};
const TYPES = new Set(['crypto', 'stock', 'football', 'esports', 'macro']);
// The bot (bot/src/providers.js) only has a resolver for football; Chainlink covers priced crypto.
// Anything else is listed for display but cannot be settled yet — a warning, not an error.
const SETTLEABLE_NONPRICE = new Set(['football']);

const path = process.argv[2]
  ? process.argv[2]
  : fileURLToPath(new URL('./events.json', import.meta.url));

const errors = [];
const warns = [];
const err = (where, msg) => errors.push(`ERROR  ${where}: ${msg}`);
const warn = (where, msg) => warns.push(`WARN   ${where}: ${msg}`);

const isIso = (s) => typeof s === 'string' && !Number.isNaN(Date.parse(s)) && /\dT\d/.test(s);

let cat;
try {
  cat = JSON.parse(readFileSync(path, 'utf8'));
} catch (e) {
  console.error(`Could not read/parse ${path}: ${e.message}`);
  process.exit(1);
}

// ---- top level
if (typeof cat.version !== 'number') err('catalog', '`version` must be a number');
if (!isIso(cat.updatedAt)) err('catalog', '`updatedAt` must be an ISO timestamp');
if (!Array.isArray(cat.events) || cat.events.length === 0) {
  err('catalog', '`events` must be a non-empty array');
  report();
}

const now = Date.now();
const ids = new Set();

cat.events.forEach((e, i) => {
  const at = `events[${i}]${e && e.id ? ` (${e.id})` : ''}`;

  // id
  if (typeof e.id !== 'string' || !/^[a-z0-9-]+$/.test(e.id)) {
    err(at, '`id` must be lowercase kebab-case [a-z0-9-]');
  } else {
    if (ids.has(e.id)) err(at, `duplicate id "${e.id}"`);
    ids.add(e.id);
  }

  // type
  if (!TYPES.has(e.type)) err(at, `unknown type "${e.type}" (one of ${[...TYPES].join(', ')})`);

  // name / source
  if (typeof e.name !== 'string' || !e.name.trim()) err(at, '`name` must be a non-empty string');
  if (typeof e.source !== 'string' || !e.source.trim()) err(at, '`source` must be a non-empty string');

  // startsAt (= kickoff for events, price deadline for price markets)
  if (!isIso(e.startsAt)) err(at, '`startsAt` must be an ISO timestamp');
  else if (Date.parse(e.startsAt) < now) warn(at, `startsAt is in the past (${e.startsAt}) — stale market`);

  // outcomes: binary, exactly codes 1 and 2, distinct non-empty labels
  if (!Array.isArray(e.outcomes) || e.outcomes.length !== 2) {
    err(at, '`outcomes` must have exactly 2 entries (binary market for a 1v1 duel)');
  } else {
    const codes = e.outcomes.map((o) => o.code).sort((a, b) => a - b);
    if (codes[0] !== 1 || codes[1] !== 2) err(at, `outcome codes must be exactly 1 and 2 (got ${codes.join(', ')})`);
    const labels = e.outcomes.map((o) => (typeof o.label === 'string' ? o.label.trim() : ''));
    if (labels.some((l) => !l)) err(at, 'each outcome needs a non-empty label');
    if (labels[0] && labels[0] === labels[1]) err(at, 'the two outcome labels must differ');
  }

  // price block
  const hasPrice = e.price != null;
  if (hasPrice) {
    const feed = typeof e.price.feed === 'string' ? e.price.feed.toLowerCase() : '';
    if (!PRICE_FEEDS[feed]) err(at, `price.feed is not a known Chainlink feed (${e.price.feed})`);
    const th = Number(e.price.threshold);
    if (!(th > 0)) err(at, '`price.threshold` must be a positive USD number');
    if (e.type === 'football') err(at, 'football events must not carry a price block');
  }

  // settleability: how will the winner be decided?
  if (!hasPrice) {
    if (e.type === 'crypto') {
      warn(at, 'crypto event without a price block — cannot settle trustlessly; add price.{feed,threshold}');
    } else if (e.type === 'football') {
      const p = e.providerIds || {};
      const missing = ['apiFootball', 'footballData'].filter((k) => !p[k] || !String(p[k]).trim());
      if (missing.length) err(at, `football event missing provider id(s): ${missing.join(', ')} (the bot needs both)`);
      for (const k of ['apiFootball', 'footballData']) {
        if (p[k] && /placeholder/i.test(String(p[k]))) warn(at, `providerIds.${k} is a placeholder — replace with the real id before launch`);
      }
    } else if (!SETTLEABLE_NONPRICE.has(e.type)) {
      warn(at, `type "${e.type}" has no resolver in the current bot — listed for display only, not settleable yet`);
    }
  }
});

report();

function report() {
  const priced = cat.events?.filter((e) => e.price).length ?? 0;
  const football = cat.events?.filter((e) => e.type === 'football').length ?? 0;
  for (const w of warns) console.log(w);
  for (const e of errors) console.log(e);
  console.log(
    `\n${errors.length ? 'FAIL' : 'OK'}  ${cat.events?.length ?? 0} events ` +
      `(${priced} price, ${football} football) — ${errors.length} error(s), ${warns.length} warning(s)`,
  );
  process.exit(errors.length ? 1 : 0);
}
