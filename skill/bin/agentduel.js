#!/usr/bin/env node
// AgentDuel skill CLI — the one tool the agent runs. It is READ-ONLY: it resolves catalog markets,
// writes the exact terms + warning to read aloud, builds `baw contract-call preview` commands for the
// user's Agentic Wallet to sign, and brokers matchmaking through the relay. It never signs or sends.
//
//   agentduel markets [--kind price|football]
//   agentduel terms   --event <id> --pick <1|2> --stake <x> [--token bnb|usdt|usdc]
//   agentduel create  --from 0x.. --event <id> --pick <1|2> --stake <x> [--token] [--accept-by ISO] [--opponent 0x..]
//   agentduel accept  --from 0x.. --duel <n> --pick <1|2>
//   agentduel status  --duel <n>            agentduel check --from 0x..            agentduel min-stake
//   agentduel cancel  --from 0x.. --duel <n>   agentduel withdraw --from 0x.. [--token]
//   matchmaking (relay):
//   agentduel offer   --from 0x.. --event <id> --side <1|2> --stake-min <x> [--stake-max <y>] [--accept-by ISO] [--token]
//   agentduel search  --event <id> [--want <1|2>]
//   agentduel take    --intent <id> --from 0x.. [--stake <x>]
//   agentduel intent  --id <id>
//   agentduel commit  --intent <id> --from 0x.. --duel <n> [--tx 0x..]
//   agentduel cancel-offer --intent <id> --from 0x..
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  createPublicClient, encodeFunctionData, erc20Abi, formatEther, http, keccak256, parseAbi,
  parseEther, parseUnits, toBytes, zeroAddress,
} from 'viem';
import { bsc } from 'viem/chains';

const DUEL = process.env.DUEL_ADDRESS;
const RPC = process.env.BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org';
const RELAY = (process.env.RELAY_URL || 'http://localhost:8080').replace(/\/$/, '');
const CATALOG = process.env.CATALOG_URL || fileURLToPath(new URL('../../catalog/events.json', import.meta.url));
const pub = createPublicClient({ chain: bsc, transport: http(RPC) });

const TOKENS = {
  bnb: zeroAddress,
  usdt: '0x55d398326f99059fF775485246999027B3197955',
  usdc: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
};
const tokenName = (a) => Object.keys(TOKENS).find((k) => TOKENS[k].toLowerCase() === String(a).toLowerCase())?.toUpperCase() || 'token';
const STATUS = ['None', 'Open (waiting for opponent)', 'Live', 'Paid', 'Refunded', 'Cancelled'];

const writeAbi = parseAbi([
  'function createDuel(bytes32 eventId, uint8 myOutcome, address token, uint256 stake, uint64 acceptDeadline, uint64 eventStart, address opponent) payable returns (uint256)',
  'function createPriceDuel(bytes32 eventId, address feed, int256 threshold, uint64 deadline, uint8 myOutcome, address token, uint256 stake, uint64 acceptDeadline, address opponent) payable returns (uint256)',
  'function acceptDuel(uint256 duelId, uint8 myOutcome) payable',
  'function cancel(uint256 duelId)',
  'function withdraw(address token)',
  'function minStake(address token) view returns (uint256)',
  'function claimable(address user, address token) view returns (uint256)',
  'function hasAgentId(address player) view returns (bool)',
]);
const readAbi = parseAbi([
  'struct Duel { address p1; address p2; address opponent; address token; uint256 stake; bytes32 eventId; uint8 pick1; uint8 pick2; uint64 acceptDeadline; uint64 eventStart; uint8 status; address feed; int256 threshold; address winner; }',
  'function getDuel(uint256 duelId) view returns (Duel)',
]);

// ---------------------------------------------------------------- args / helpers
const [action, ...rest] = process.argv.slice(2);
const opt = {};
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) opt[rest[i].slice(2)] = rest[i + 1]?.startsWith('--') || rest[i + 1] === undefined ? true : rest[++i];
}
const die = (m) => { console.error(`error: ${m}`); process.exit(1); };
const need = (k) => opt[k] ?? die(`--${k} is required`);
const eventIdOf = (id) => keccak256(toBytes(id));
const ts = (v) => {
  if (/^\d+$/.test(String(v))) return BigInt(v);
  const t = Date.parse(v);
  if (Number.isNaN(t)) die(`bad time: ${v} (use ISO like 2026-12-06T17:30:00Z or unix seconds)`);
  return BigInt(Math.floor(t / 1000));
};
const iso = (s) => new Date(Number(s) * 1000).toISOString().replace('.000', '');

async function loadCatalog() {
  const text = String(CATALOG).startsWith('http') ? await (await fetch(CATALOG, { cache: 'no-store' })).text() : await readFile(CATALOG, 'utf8');
  return JSON.parse(text);
}
async function catalogEvent(id) {
  const ev = (await loadCatalog()).events.find((e) => e.id === id);
  return ev || die(`event "${id}" not found in the catalog`);
}
const isPrice = (ev) => !!ev.price;
const sideLabel = (ev, code) => ev.outcomes.find((o) => o.code === Number(code))?.label ?? `outcome ${code}`;
const otherCode = (code) => (Number(code) === 1 ? 2 : 1);

async function relay(method, path, body) {
  let res;
  try {
    res = await fetch(RELAY + path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    die(`relay unreachable at ${RELAY} (${e.message}). Set RELAY_URL.`);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) die(`relay ${path}: ${json.error || res.status}`);
  return json;
}

function stakeToUnits(tokenKey, human) {
  return tokenKey === 'bnb' ? parseEther(String(human)) : parseUnits(String(human), 18);
}
async function checkMin(token, stake, tokenKey) {
  if (!DUEL) die('set DUEL_ADDRESS to price the $1 minimum');
  const min = await pub.readContract({ address: DUEL, abi: writeAbi, functionName: 'minStake', args: [token] });
  if (stake < min) die(`stake below the $1 minimum: min is ${formatEther(min)} ${tokenKey.toUpperCase()}`);
}

function baw(from, data, value = 0n, to = DUEL) {
  return `baw contract-call preview --binanceChainId 56 --from ${from} --to ${to} --value ${value} --inputData ${data} --json`;
}
function approveLine(from, token, stake) {
  return baw(from, encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [DUEL, stake] }), 0n, token);
}
const EXECUTE_HINT =
  '\n# After reading the terms aloud and getting a YES, check the preview (parsedTx, risks), then run:\n# baw contract-call execute --requestId <requestId from the preview> --json';

function termsBlock({ ev, pick, stakeHuman, tokenKey, duelId }) {
  const two = (Number(stakeHuman) * 2).toString();
  const T = tokenKey.toUpperCase();
  const lines = [
    `Duel${duelId ? ` #${duelId}` : ''}: ${ev.name}`,
    `Your pick: ${sideLabel(ev, pick)}.   Opponent's pick: ${sideLabel(ev, otherCode(pick))}.`,
    `You lock: ${stakeHuman} ${T}. If your pick wins you receive ${two} ${T}, paid automatically — no action needed.`,
  ];
  if (isPrice(ev)) {
    lines.push(`Settled trustlessly from the Chainlink feed at the deadline (${iso(ts(ev.startsAt))}). Nobody on the team can influence it.`);
  } else {
    lines.push(`Draw, postponed, cancelled or abandoned: both refunded ${stakeHuman} ${T} automatically.`);
    lines.push(`If no result is posted within 48 hours of the event, anyone can trigger a full refund.`);
  }
  lines.push(`Result source: ${ev.source}.`);
  lines.push('Warning: you can lose your entire stake. Not financial advice. Only stake what you can afford to lose. 18+ only. Not available where prohibited.');
  return lines.join('\n');
}

// ---------------------------------------------------------------- actions
const actions = {
  async markets() {
    const cat = await loadCatalog();
    let events = cat.events;
    if (opt.kind === 'price') events = events.filter(isPrice);
    if (opt.kind === 'football') events = events.filter((e) => e.type === 'football');
    const out = events.map((e) => ({
      id: e.id,
      market: eventIdOf(e.id),
      name: e.name,
      kind: isPrice(e) ? 'price (trustless)' : e.type,
      deadlineOrKickoff: e.startsAt,
      sides: e.outcomes.map((o) => ({ pick: o.code, label: o.label })),
      source: e.source,
    }));
    console.log(JSON.stringify(out, null, 2));
  },

  async terms() {
    const ev = await catalogEvent(need('event'));
    console.log(termsBlock({ ev, pick: Number(need('pick')), stakeHuman: need('stake'), tokenKey: (opt.token || 'bnb'), duelId: opt.duel }));
  },

  async check() {
    if (!DUEL) die('set DUEL_ADDRESS');
    const from = need('from');
    const [has, bal] = await Promise.all([
      pub.readContract({ address: DUEL, abi: writeAbi, functionName: 'hasAgentId', args: [from] }),
      pub.getBalance({ address: from }),
    ]);
    console.log(JSON.stringify({ agentId: has, canPlay: has, bnbBalance: formatEther(bal) }, null, 2));
  },

  async 'min-stake'() {
    if (!DUEL) die('set DUEL_ADDRESS');
    const out = {};
    for (const k of ['bnb', 'usdt', 'usdc']) {
      const m = await pub.readContract({ address: DUEL, abi: writeAbi, functionName: 'minStake', args: [TOKENS[k]] });
      out[k] = formatEther(m);
    }
    console.log(JSON.stringify(out, null, 2));
  },

  async create() {
    if (!DUEL) die('set DUEL_ADDRESS');
    const from = need('from');
    const ev = await catalogEvent(need('event'));
    const pick = Number(need('pick'));
    if (!ev.outcomes.some((o) => o.code === pick)) die(`--pick must be one of: ${ev.outcomes.map((o) => o.code).join(', ')}`);
    const tokenKey = opt.token || 'bnb';
    const token = TOKENS[tokenKey] ?? die('--token must be bnb, usdt or usdc');
    const stakeHuman = need('stake');
    const stake = stakeToUnits(tokenKey, stakeHuman);
    await checkMin(token, stake, tokenKey);
    const acceptBy = opt['accept-by'] ? ts(opt['accept-by']) : ts(ev.startsAt);
    const opponent = opt.opponent || zeroAddress;

    let data;
    if (isPrice(ev)) {
      const threshold = parseUnits(String(ev.price.threshold), 8);
      const deadline = ts(ev.startsAt);
      if (acceptBy > deadline) die('--accept-by must be at or before the price deadline');
      data = encodeFunctionData({ abi: writeAbi, functionName: 'createPriceDuel', args: [eventIdOf(ev.id), ev.price.feed, threshold, deadline, pick, token, stake, acceptBy, opponent] });
    } else {
      const start = ts(ev.startsAt);
      if (acceptBy > start) die('--accept-by must be at or before the event start');
      data = encodeFunctionData({ abi: writeAbi, functionName: 'createDuel', args: [eventIdOf(ev.id), pick, token, stake, acceptBy, start, opponent] });
    }
    console.log('# TERMS — read this aloud and get an explicit YES before building the transaction:');
    console.log(termsBlock({ ev, pick, stakeHuman, tokenKey }));
    console.log('\n# Then build the signing request in the Agentic Wallet:');
    if (token === zeroAddress) console.log(baw(from, data, stake));
    else { console.log(approveLine(from, token, stake)); console.log(baw(from, data)); }
    console.log(EXECUTE_HINT);
  },

  async accept() {
    if (!DUEL) die('set DUEL_ADDRESS');
    const from = need('from');
    const duelId = BigInt(need('duel'));
    const d = await pub.readContract({ address: DUEL, abi: readAbi, functionName: 'getDuel', args: [duelId] });
    if (d.status !== 1) die(`duel ${duelId} is ${STATUS[d.status]}, not open`);
    const pick = Number(need('pick'));
    if (pick !== 1 && pick !== 2) die('--pick must be 1 or 2 (AgentDuel markets are binary)');
    if (pick === d.pick1) die(`player 1 backs outcome ${d.pick1}; take ${otherCode(d.pick1)} — the opposite side — to duel them`);
    if (d.opponent !== zeroAddress && d.opponent.toLowerCase() !== String(from).toLowerCase()) die('this duel is directed to a different address');
    const ev = (await loadCatalog()).events.find((e) => eventIdOf(e.id).toLowerCase() === d.eventId.toLowerCase());
    if (ev && !ev.outcomes.some((o) => o.code === pick)) {
      die(`--pick ${pick} is not an outcome of "${ev.name}" (valid outcomes: ${ev.outcomes.map((o) => o.code).join(', ')}). A pick the event can't produce can never win.`);
    }
    const tokenKey = tokenName(d.token).toLowerCase();
    const stakeHuman = formatEther(d.stake);
    const data = encodeFunctionData({ abi: writeAbi, functionName: 'acceptDuel', args: [duelId, pick] });
    console.log('# Verified on-chain: duel is Open and your pick differs from player 1.');
    console.log('# TERMS — read this aloud and get an explicit YES before building the transaction:');
    console.log(ev ? termsBlock({ ev, pick, stakeHuman, tokenKey, duelId: String(duelId) }) : `Duel #${duelId}: lock ${stakeHuman} ${tokenKey.toUpperCase()}, your pick ${pick}. You can lose your entire stake. 18+.`);
    console.log('\n# Then build the signing request in the Agentic Wallet:');
    if (d.token === zeroAddress) console.log(baw(from, data, d.stake));
    else { console.log(approveLine(from, d.token, d.stake)); console.log(baw(from, data)); }
    console.log(EXECUTE_HINT);
  },

  async cancel() {
    if (!DUEL) die('set DUEL_ADDRESS');
    const data = encodeFunctionData({ abi: writeAbi, functionName: 'cancel', args: [BigInt(need('duel'))] });
    console.log(`# Cancel duel ${opt.duel} and reclaim your stake:`);
    console.log(baw(need('from'), data));
    console.log(EXECUTE_HINT);
  },

  async withdraw() {
    if (!DUEL) die('set DUEL_ADDRESS');
    const from = need('from');
    const tokenKey = opt.token || 'bnb';
    const amt = await pub.readContract({ address: DUEL, abi: writeAbi, functionName: 'claimable', args: [from, TOKENS[tokenKey]] });
    if (amt === 0n) die(`nothing to withdraw in ${tokenKey.toUpperCase()}`);
    const data = encodeFunctionData({ abi: writeAbi, functionName: 'withdraw', args: [TOKENS[tokenKey]] });
    console.log(`# Withdraw ${formatEther(amt)} ${tokenKey.toUpperCase()} of deferred payouts:`);
    console.log(baw(from, data));
    console.log(EXECUTE_HINT);
  },

  async status() {
    if (!DUEL) die('set DUEL_ADDRESS');
    const duelId = BigInt(need('duel'));
    const d = await pub.readContract({ address: DUEL, abi: readAbi, functionName: 'getDuel', args: [duelId] });
    if (d.status === 0) die(`duel ${duelId} does not exist`);
    console.log(JSON.stringify({
      duel: String(duelId), status: STATUS[d.status], stake: `${formatEther(d.stake)} ${tokenName(d.token)}`,
      player1: d.p1, pick1: d.pick1, player2: d.p2 === zeroAddress ? null : d.p2, pick2: d.pick2 || null,
      acceptBy: iso(d.acceptDeadline), eventStart: iso(d.eventStart),
      priceDuel: d.feed !== zeroAddress ? { feed: d.feed, threshold: Number(d.threshold) / 1e8 } : null,
      winner: d.status === 3 ? d.winner : null,
    }, null, 2));
  },

  // -------------------------------------------------------------- matchmaking (relay)
  async offer() {
    const from = need('from');
    const ev = await catalogEvent(need('event'));
    const side = Number(need('side'));
    if (!ev.outcomes.some((o) => o.code === side)) die(`--side must be one of: ${ev.outcomes.map((o) => o.code).join(', ')}`);
    const tokenKey = opt.token || 'bnb';
    const token = TOKENS[tokenKey] ?? die('--token must be bnb, usdt or usdc');
    const stakeMin = stakeToUnits(tokenKey, need('stake-min')).toString();
    const stakeMax = stakeToUnits(tokenKey, opt['stake-max'] ?? opt['stake-min']).toString();
    const acceptBy = Number(opt['accept-by'] ? ts(opt['accept-by']) : ts(ev.startsAt));
    const intent = await relay('POST', '/intents', {
      addr: from, marketId: ev.id, marketKind: isPrice(ev) ? 'price' : 'event',
      side, token, stakeMin, stakeMax, acceptBy,
    });
    console.log(`# Listed your side (${sideLabel(ev, side)}) on "${ev.name}". Looking for someone to take the other side.`);
    console.log(JSON.stringify({ intentId: intent.id, state: intent.state }, null, 2));
    console.log(`\n# Watch it:  agentduel intent --id ${intent.id}`);
    console.log(`# When state is CLAIMED, create the directed duel to the claimant, then:`);
    console.log(`#   agentduel create --from ${from} --event ${ev.id} --pick ${side} --stake <agreedStake> --token ${tokenKey} --opponent <claimant>`);
    console.log(`#   agentduel commit --intent ${intent.id} --from ${from} --duel <new duelId>`);
  },

  async search() {
    const ev = await catalogEvent(need('event'));
    const market = eventIdOf(ev.id);
    const want = opt.want ? Number(opt.want) : null; // the side YOU want to take
    const posterSide = want ? otherCode(want) : null; // you take a poster who is on the other side
    const q = new URLSearchParams({ market, state: 'OPEN' });
    if (posterSide) q.set('side', String(posterSide));
    const { intents } = await relay('GET', `/intents?${q}`);
    if (!intents.length) {
      console.log(`# No open intents to take on "${ev.name}"${want ? ` for your side ${sideLabel(ev, want)}` : ''}.`);
      console.log(`# You can post your own:  agentduel offer --from 0x.. --event ${ev.id} --side <1|2> --stake-min <x>`);
      return;
    }
    console.log(`# Open challenges on "${ev.name}" you can take:`);
    for (const i of intents) {
      console.log(JSON.stringify({
        intentId: i.id, theirSide: `${i.side} (${sideLabel(ev, i.side)})`, youWouldTake: `${otherCode(i.side)} (${sideLabel(ev, otherCode(i.side))})`,
        stakeRange: [formatEther(BigInt(i.stakeMin)), formatEther(BigInt(i.stakeMax))], token: tokenName(i.token), acceptBy: iso(i.acceptBy),
        take: `agentduel take --intent ${i.id} --from 0x.. --stake <within range>`,
      }, null, 2));
    }
  },

  async take() {
    const from = need('from');
    const id = need('intent');
    const before = await relay('GET', `/intents/${id}`);
    const stake = opt.stake ? stakeToUnits(tokenName(before.token).toLowerCase(), opt.stake).toString() : before.stakeMin;
    const i = await relay('POST', `/intents/${id}/claim`, { claimant: from, agreedStake: stake });
    console.log(`# Claimed. You will take side ${otherCode(i.side)}. The poster (${i.addr}) now creates the duel directed to you.`);
    console.log(JSON.stringify({ intentId: i.id, state: i.state, agreedStake: formatEther(BigInt(i.agreedStake)), posterSide: i.side, yourSide: otherCode(i.side) }, null, 2));
    console.log(`\n# Watch it:  agentduel intent --id ${i.id}`);
    console.log(`# When state is COMMITTED, verify and accept:  agentduel accept --from ${from} --duel <duelId from the intent> --pick ${otherCode(i.side)}`);
  },

  async intent() {
    const i = await relay('GET', `/intents/${need('id')}`);
    console.log(JSON.stringify({
      intentId: i.id, state: i.state, poster: i.addr, posterSide: i.side,
      claimant: i.claimant, agreedStake: i.agreedStake ? formatEther(BigInt(i.agreedStake)) : null,
      duelId: i.duelId, market: i.market, token: tokenName(i.token), acceptBy: iso(i.acceptBy),
    }, null, 2));
  },

  async commit() {
    const i = await relay('POST', `/intents/${need('intent')}/commit`, { by: need('from'), duelId: need('duel'), txHash: opt.tx });
    console.log(`# Committed duel #${i.duelId} to the relay (state ${i.state}). The taker can now accept it.`);
  },

  async 'cancel-offer'() {
    const i = await relay('DELETE', `/intents/${need('intent')}`, { by: need('from') });
    console.log(`# Cancelled listing ${i.id} (state ${i.state}). If you already created an on-chain duel, cancel it too with: agentduel cancel`);
  },
};

if (!action || !actions[action]) {
  console.log('usage: agentduel <markets|terms|create|accept|status|check|min-stake|cancel|withdraw|offer|search|take|intent|commit|cancel-offer> [--options]');
  process.exit(action ? 1 : 0);
}
actions[action]().catch((e) => die(e.shortMessage || e.message));
