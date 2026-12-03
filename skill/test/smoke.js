// Offline smoke test for the skill CLI: catalog resolution, market-key derivation and the terms text.
// No chain, no relay. Run: npm run smoke
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { keccak256, toBytes } from 'viem';

const CLI = fileURLToPath(new URL('../bin/agentduel.js', import.meta.url));
const CATALOG = fileURLToPath(new URL('../../catalog/events.json', import.meta.url));
const env = { ...process.env, CATALOG_URL: CATALOG };

let fails = 0;
const check = (ok, msg) => {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) fails++;
};
const run = (...args) => {
  try {
    return execFileSync('node', [CLI, ...args], { env, encoding: 'utf8' });
  } catch (e) {
    return (e.stdout || '') + (e.stderr || '');
  }
};

console.log('skill CLI smoke test\n');

// markets
const markets = JSON.parse(run('markets'));
check(Array.isArray(markets) && markets.length >= 4, 'markets lists the catalog');
const btc = markets.find((m) => m.id === 'btc-usd-55000-2026-12-04-2000');
check(!!btc, 'markets includes the BTC $55k market');
check(btc && btc.market === keccak256(toBytes(btc.id)), 'market key = keccak256(bytes(id)) (the on-chain eventId)');
check(btc && btc.sides.length === 2 && btc.kind.startsWith('price'), 'price market is binary and flagged trustless')
// binary invariant: every market has exactly outcomes 1 and 2 (what accept/offer/take rely on)
check(
  markets.every((m) => m.sides.map((s) => s.pick).sort((a, b) => a - b).join(',') === '1,2'),
  'every market is binary with outcomes 1 and 2',
);

// filter
const priceOnly = JSON.parse(run('markets', '--kind', 'price'));
check(priceOnly.every((m) => m.kind.startsWith('price')), '--kind price filters to price markets');

// terms (price)
const termsPrice = run('terms', '--event', 'btc-usd-55000-2026-12-04-2000', '--pick', '1', '--stake', '0.01');
check(/At or above \$55,000/.test(termsPrice), 'terms show the chosen pick label');
check(/lose your entire stake/.test(termsPrice), 'terms include the risk warning');
check(/trustlessly/.test(termsPrice), 'price terms say it settles trustlessly');
check(/receive 0.02/.test(termsPrice), 'terms show the 2x payout');

// terms (football) — refund + 48h language
const termsFb = run('terms', '--event', 'epl-2026-12-05-che-liv', '--pick', '1', '--stake', '5', '--token', 'usdt');
check(/both refunded/.test(termsFb) && /48 hours/.test(termsFb), 'football terms cover draw-refund and the 48h backstop');

// usage with no args exits cleanly
check(/usage: agentduel/.test(run()), 'no-arg prints usage');

console.log(fails ? `\n${fails} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exit(fails ? 1 : 0);
