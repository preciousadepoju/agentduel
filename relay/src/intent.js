// Intent shape + validation. An intent is a PUBLIC, keyless statement: "address X wants a side of
// market M at this stake range, until this time." It can never move money — the on-chain duel does
// that, and both humans still confirm it. See docs/matchmaking.md.
import { keccak256, toBytes } from 'viem';

export const STATES = ['OPEN', 'CLAIMED', 'COMMITTED', 'FILLED', 'EXPIRED', 'CANCELLED'];
export const ZERO = '0x0000000000000000000000000000000000000000';

const isAddr = (s) => typeof s === 'string' && /^0x[0-9a-fA-F]{40}$/.test(s);
const isHash = (s) => typeof s === 'string' && /^0x[0-9a-fA-F]{64}$/.test(s);
const isUint = (s) => {
  try {
    return BigInt(s) >= 0n;
  } catch {
    return false;
  }
};

/** Normalize a token input to a lowercased address. BNB = the zero address. */
export function normalizeToken(t) {
  if (t == null) return null;
  const s = String(t).toLowerCase();
  if (s === 'bnb' || s === 'native' || s === ZERO) return ZERO;
  return isAddr(s) ? s : null;
}

/**
 * Validate and normalize a posted intent body. Returns { ok, intent } or { ok:false, error }.
 * `market` may be given directly (the on-chain eventId) or derived from `marketId` (the catalog id);
 * if both are given they must agree.
 */
export function parseIntent(body, now = Date.now()) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body must be a JSON object' };

  const addr = typeof body.addr === 'string' ? body.addr.toLowerCase() : null;
  if (!isAddr(addr)) return { ok: false, error: 'addr must be a 20-byte hex address' };

  // market key = on-chain eventId = keccak256(bytes(catalogId))
  let market = typeof body.market === 'string' ? body.market.toLowerCase() : null;
  const marketId = typeof body.marketId === 'string' && body.marketId ? body.marketId : null;
  if (marketId) {
    const derived = keccak256(toBytes(marketId)).toLowerCase();
    if (market && market !== derived) return { ok: false, error: 'market does not match keccak256(marketId)' };
    market = derived;
  }
  if (!isHash(market)) return { ok: false, error: 'market must be a 32-byte hex eventId (or pass marketId)' };

  const marketKind = body.marketKind === 'price' || body.marketKind === 'event' ? body.marketKind : null;
  if (!marketKind) return { ok: false, error: "marketKind must be 'price' or 'event'" };

  const side = Number(body.side);
  if (side !== 1 && side !== 2) return { ok: false, error: 'side must be 1 or 2' };

  const token = normalizeToken(body.token);
  if (token == null) return { ok: false, error: 'token must be an address, or "bnb"/"native"' };

  const stakeMin = String(body.stakeMin ?? '');
  const stakeMax = String(body.stakeMax ?? body.stakeMin ?? '');
  if (!isUint(stakeMin) || !isUint(stakeMax)) return { ok: false, error: 'stakeMin/stakeMax must be integer strings (smallest units)' };
  if (BigInt(stakeMin) <= 0n) return { ok: false, error: 'stakeMin must be > 0' };
  if (BigInt(stakeMax) < BigInt(stakeMin)) return { ok: false, error: 'stakeMax must be >= stakeMin' };

  const acceptBy = Number(body.acceptBy);
  if (!Number.isInteger(acceptBy) || acceptBy * 1000 <= now) return { ok: false, error: 'acceptBy must be a unix-seconds time in the future' };

  const intent = {
    addr,
    market,
    marketId: marketId || undefined,
    marketKind,
    side,
    token,
    stakeMin,
    stakeMax,
    acceptBy,
    nonce: typeof body.nonce === 'string' ? body.nonce : undefined,
    sig: typeof body.sig === 'string' ? body.sig : undefined,
  };
  return { ok: true, intent };
}

/** Do a prospective taker's terms fit an OPEN intent? (opposite side, same market/token, stake overlap, time.) */
export function compatible(open, take, now = Date.now()) {
  if (open.state !== 'OPEN') return 'intent is not open';
  if (open.market !== take.market) return 'different market';
  if (open.token !== take.token) return 'different token';
  if (open.side === take.side) return 'same side (need the opposite)';
  if (open.addr === take.addr) return 'cannot duel yourself';
  if (open.acceptBy * 1000 <= now) return 'intent accept window has passed';
  const lo = BigInt(open.stakeMin) > BigInt(take.stakeMin) ? BigInt(open.stakeMin) : BigInt(take.stakeMin);
  const hi = BigInt(open.stakeMax) < BigInt(take.stakeMax) ? BigInt(open.stakeMax) : BigInt(take.stakeMax);
  if (lo > hi) return 'stake ranges do not overlap';
  return null; // compatible
}
