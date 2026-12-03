// AgentDuel catalog generator — refresh the price markets daily.
//
//   npm install            # once (viem)
//   node generate.js                 # dry run: prints the catalog, writes nothing
//   node generate.js --write         # overwrite events.json
//   node generate.js --days 3 --write
//
// It reads the live Chainlink BTC/ETH/BNB feeds on BNB Chain and places each threshold at a round
// number NEAR SPOT, so the two sides ("at or above" vs "below") start as a coin-flip — balanced lines
// are what let a 1:1 duel find a taker on each side (see README.md and docs/matchmaking.md).
// Hand-authored non-price events (football etc.) in the existing events.json are preserved; only the
// price markets are regenerated.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

// feed address, label, and the rounding step that keeps a line readable but still ~spot (balanced)
const FEEDS = [
  { sym: 'BTC', feed: '0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf', step: 1000 },
  { sym: 'ETH', feed: '0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e', step: 50 },
  { sym: 'BNB', feed: '0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE', step: 5 },
];

const aggregatorAbi = [
  {
    type: 'function',
    name: 'latestRoundData',
    stateMutability: 'view',
    inputs: [],
    outputs: [
      { name: 'roundId', type: 'uint80' },
      { name: 'answer', type: 'int256' },
      { name: 'startedAt', type: 'uint256' },
      { name: 'updatedAt', type: 'uint256' },
      { name: 'answeredInRound', type: 'uint80' },
    ],
  },
];

const args = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? def : args[i + 1];
};
const WRITE = args.includes('--write');
const DAYS = Number(flag('days', 2));
const RPC = flag('rpc', process.env.BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org');
const OUT = fileURLToPath(new URL('./events.json', import.meta.url));

const pad = (n) => String(n).padStart(2, '0');
const nearest = (v, step) => Math.round(v / step) * step;

/** The next `days` daily deadlines at 20:00 UTC, starting with the next one still in the future. */
function deadlines(days) {
  const out = [];
  const base = new Date();
  for (let d = 0; out.length < days; d++) {
    const t = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + d, 20, 0, 0));
    if (t.getTime() > Date.now()) out.push(t);
  }
  return out;
}

function priceEvent(sym, feed, threshold, deadline) {
  const ymd = `${deadline.getUTCFullYear()}-${pad(deadline.getUTCMonth() + 1)}-${pad(deadline.getUTCDate())}`;
  const hm = `${pad(deadline.getUTCHours())}${pad(deadline.getUTCMinutes())}`;
  const usd = threshold.toLocaleString('en-US');
  return {
    id: `${sym.toLowerCase()}-usd-${threshold}-${ymd}-${hm}`,
    type: 'crypto',
    name: `${sym}/USD at or above $${usd} — ${ymd} ${pad(deadline.getUTCHours())}:${pad(deadline.getUTCMinutes())} UTC`,
    startsAt: deadline.toISOString().replace('.000', ''),
    outcomes: [
      { code: 1, label: `At or above $${usd}` },
      { code: 2, label: `Below $${usd}` },
    ],
    source: `Chainlink ${sym}/USD price feed on BNB Chain (trustless, settled on-chain)`,
    price: { feed, threshold },
  };
}

async function main() {
  const pub = createPublicClient({ chain: bsc, transport: http(RPC) });

  const spots = await Promise.all(
    FEEDS.map(async (f) => {
      const [, answer] = await pub.readContract({ address: f.feed, abi: aggregatorAbi, functionName: 'latestRoundData' });
      return { ...f, spot: Number(answer) / 1e8 };
    }),
  );

  const when = deadlines(DAYS);
  const price = [];
  for (const f of spots) {
    const threshold = nearest(f.spot, f.step);
    for (const dl of when) price.push(priceEvent(f.sym, f.feed, threshold, dl));
    console.error(`${f.sym}/USD spot ≈ $${f.spot.toLocaleString('en-US')} → line $${threshold.toLocaleString('en-US')}`);
  }

  // preserve hand-authored non-price events (football etc.) from the current file, if any
  let preserved = [];
  try {
    preserved = JSON.parse(readFileSync(OUT, 'utf8')).events.filter((e) => !e.price);
  } catch {
    /* no existing file */
  }

  const catalog = {
    version: 1,
    updatedAt: new Date().toISOString().replace('.000', ''),
    note: 'Price markets regenerated from live Chainlink feeds (lines near spot = coin-flip). Football events are hand-authored and preserved across regenerations. Validate with `node validate.js`.',
    events: [...price, ...preserved],
  };

  const json = JSON.stringify(catalog, null, 2) + '\n';
  if (WRITE) {
    writeFileSync(OUT, json);
    console.error(`\nWrote ${catalog.events.length} events (${price.length} price, ${preserved.length} preserved) to ${OUT}`);
  } else {
    process.stdout.write(json);
    console.error(`\n[dry run] ${catalog.events.length} events (${price.length} price, ${preserved.length} preserved). Re-run with --write to save.`);
  }
}

main().catch((e) => {
  console.error('generate failed:', e.shortMessage || e.message);
  process.exit(1);
});
