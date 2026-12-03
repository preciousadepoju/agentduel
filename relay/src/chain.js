// Read-only chain access: the Agent ID eligibility check, and optional on-chain verification of a
// committed duel. The relay never signs or sends anything. See docs/matchmaking.md §6.
import { createPublicClient, http, parseAbi } from 'viem';
import { bsc } from 'viem/chains';

const REQUIRE = (process.env.REQUIRE_AGENT_ID ?? 'true') !== 'false';
const AGENT_ID = (process.env.AGENT_ID || '0x60b9262456de011f7d15a54cdd8c48baaa8b022f').toLowerCase();
const DUEL_ADDRESS = process.env.DUEL_ADDRESS ? process.env.DUEL_ADDRESS.toLowerCase() : null;

const pub = createPublicClient({
  chain: bsc,
  transport: http(process.env.BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org'),
});

const agentAbi = parseAbi(['function balanceOf(address owner) view returns (uint256)']);
const duelAbi = parseAbi([
  'struct Duel { address p1; address p2; address opponent; address token; uint256 stake; bytes32 eventId; uint8 pick1; uint8 pick2; uint64 acceptDeadline; uint64 eventStart; uint8 status; address feed; int256 threshold; address winner; }',
  'function getDuel(uint256 duelId) view returns (Duel)',
]);

export const duelVerificationEnabled = !!DUEL_ADDRESS;

// Agent ID is soulbound: a positive result is permanent, so cache holders forever and non-holders briefly.
const holderCache = new Map(); // addr -> { ok, exp }
const NEG_TTL = 60_000;

export async function hasAgentId(addr) {
  if (!REQUIRE) return true;
  const key = addr.toLowerCase();
  const hit = holderCache.get(key);
  if (hit && (hit.ok || hit.exp > Date.now())) return hit.ok;
  let ok = false;
  try {
    const bal = await pub.readContract({ address: AGENT_ID, abi: agentAbi, functionName: 'balanceOf', args: [addr] });
    ok = bal > 0n;
  } catch {
    ok = false; // RPC hiccup: treat as not-yet-verified, retried next time
  }
  holderCache.set(key, { ok, exp: Date.now() + NEG_TTL });
  return ok;
}

/**
 * Verify the on-chain duel a poster says they created actually matches the agreed terms.
 * Returns null when good, or a string reason when it should be rejected.
 * Only runs when DUEL_ADDRESS is configured; otherwise commits are advisory.
 */
export async function verifyDuel(duelId, expect) {
  if (!DUEL_ADDRESS) return null;
  let d;
  try {
    d = await pub.readContract({ address: DUEL_ADDRESS, abi: duelAbi, functionName: 'getDuel', args: [BigInt(duelId)] });
  } catch (e) {
    return `could not read duel ${duelId}: ${e.shortMessage || e.message}`;
  }
  if (Number(d.status) !== 1) return `duel ${duelId} is not Open (status ${d.status})`;
  if (d.p1.toLowerCase() !== expect.poster) return 'duel creator is not the intent poster';
  if (d.opponent.toLowerCase() !== expect.claimant) return 'duel is not directed to the claimant';
  if (d.eventId.toLowerCase() !== expect.market) return 'duel eventId does not match the intent market';
  if (d.token.toLowerCase() !== expect.token) return 'duel token does not match the intent';
  const stake = d.stake;
  if (stake < BigInt(expect.stakeMin) || stake > BigInt(expect.stakeMax)) return 'duel stake is outside the agreed range';
  if (expect.acceptBy != null && Number(d.acceptDeadline) > expect.acceptBy) return 'duel accept deadline is later than the intent allows';
  return null;
}

/** Lazily refresh a COMMITTED intent from chain: Live => FILLED, Cancelled => CANCELLED. */
export async function duelOutcome(duelId) {
  if (!DUEL_ADDRESS) return null;
  try {
    const d = await pub.readContract({ address: DUEL_ADDRESS, abi: duelAbi, functionName: 'getDuel', args: [BigInt(duelId)] });
    const s = Number(d.status);
    if (s === 2) return 'FILLED'; // Live: the taker accepted
    if (s === 5) return 'CANCELLED'; // Cancelled on-chain
    return null;
  } catch {
    return null;
  }
}
