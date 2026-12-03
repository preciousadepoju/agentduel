// In-memory intent store + state machine. Holds strings only; no keys, no funds.
// OPEN --claim--> CLAIMED --commit--> COMMITTED --(on-chain accept)--> FILLED
//   \__ttl__> EXPIRED      \__lock expires__> OPEN (re-listed)     \__cancel (poster)__> CANCELLED
// See docs/matchmaking.md §4.
import { randomUUID } from 'node:crypto';

const INTENT_TTL_MS = Number(process.env.INTENT_TTL_MS || 1_200_000);
const CLAIM_LOCK_MS = Number(process.env.CLAIM_LOCK_MS || 120_000);
const MAX_OPEN_PER_ADDR = Number(process.env.MAX_OPEN_PER_ADDR || 5);
const PRUNE_AFTER_MS = 600_000; // keep terminal intents 10 min for pollers, then drop

const intents = new Map(); // id -> intent

const ACTIVE = new Set(['OPEN', 'CLAIMED', 'COMMITTED']);
const now = () => Date.now();

export function create(fields) {
  const open = [...intents.values()].filter((i) => i.addr === fields.addr && ACTIVE.has(i.state)).length;
  if (open >= MAX_OPEN_PER_ADDR) {
    return { ok: false, code: 429, error: `too many active intents for ${fields.addr} (max ${MAX_OPEN_PER_ADDR})` };
  }
  const id = randomUUID();
  const t = now();
  const intent = {
    id,
    ...fields,
    nonce: fields.nonce || randomUUID(),
    state: 'OPEN',
    claimant: null,
    agreedStake: null,
    claimExpiresAt: null,
    duelId: null,
    txHash: null,
    createdAt: t,
    updatedAt: t,
    expiresAt: t + INTENT_TTL_MS,
  };
  intents.set(id, intent);
  return { ok: true, intent };
}

export const get = (id) => intents.get(id) || null;

export function list({ market, token, side, state } = {}) {
  const out = [];
  for (const i of intents.values()) {
    if (market && i.market !== market.toLowerCase()) continue;
    if (token && i.token !== token.toLowerCase()) continue;
    if (side != null && i.side !== Number(side)) continue;
    if (state && i.state !== state) continue;
    out.push(i);
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}

export function claim(id, claimant, agreedStake) {
  const i = intents.get(id);
  if (!i) return { ok: false, code: 404, error: 'no such intent' };
  if (i.state !== 'OPEN') return { ok: false, code: 409, error: `intent is ${i.state}, not OPEN` };
  if (claimant === i.addr) return { ok: false, code: 400, error: 'cannot claim your own intent' };
  const stake = BigInt(agreedStake ?? i.stakeMin);
  if (stake < BigInt(i.stakeMin) || stake > BigInt(i.stakeMax)) {
    return { ok: false, code: 400, error: `agreedStake must be within [${i.stakeMin}, ${i.stakeMax}]` };
  }
  i.state = 'CLAIMED';
  i.claimant = claimant;
  i.agreedStake = stake.toString();
  i.claimExpiresAt = now() + CLAIM_LOCK_MS;
  i.updatedAt = now();
  return { ok: true, intent: i };
}

export function commit(id, by, duelId, txHash) {
  const i = intents.get(id);
  if (!i) return { ok: false, code: 404, error: 'no such intent' };
  if (i.state !== 'CLAIMED') return { ok: false, code: 409, error: `intent is ${i.state}, not CLAIMED` };
  if (by !== i.addr) return { ok: false, code: 403, error: 'only the poster may commit the duel' };
  i.state = 'COMMITTED';
  i.duelId = String(duelId);
  i.txHash = txHash || null;
  i.claimExpiresAt = null;
  i.updatedAt = now();
  return { ok: true, intent: i };
}

export function cancel(id, by) {
  const i = intents.get(id);
  if (!i) return { ok: false, code: 404, error: 'no such intent' };
  if (by !== i.addr) return { ok: false, code: 403, error: 'only the poster may cancel' };
  if (!ACTIVE.has(i.state)) return { ok: false, code: 409, error: `intent is ${i.state}` };
  i.state = 'CANCELLED';
  i.updatedAt = now();
  return { ok: true, intent: i };
}

/** Called by the lazy on-chain refresh in index.js. */
export function setState(id, state) {
  const i = intents.get(id);
  if (i) {
    i.state = state;
    i.updatedAt = now();
  }
  return i;
}

/** Expire stale intents, release lapsed claim locks, prune old terminal intents. */
export function sweep() {
  const t = now();
  for (const [id, i] of intents) {
    if (i.state === 'CLAIMED' && i.claimExpiresAt && i.claimExpiresAt <= t) {
      i.state = 'OPEN'; // poster never created the duel in time; re-list it
      i.claimant = null;
      i.agreedStake = null;
      i.claimExpiresAt = null;
      i.updatedAt = t;
    }
    if ((i.state === 'OPEN' || i.state === 'CLAIMED') && i.expiresAt <= t) {
      i.state = 'EXPIRED';
      i.updatedAt = t;
    }
    if (!ACTIVE.has(i.state) && t - i.updatedAt > PRUNE_AFTER_MS) intents.delete(id);
  }
}

export const stats = () => {
  const by = {};
  for (const i of intents.values()) by[i.state] = (by[i.state] || 0) + 1;
  return { total: intents.size, byState: by };
};
