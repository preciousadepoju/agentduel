// End-to-end smoke test for the relay — no chain, no keys. Exercises the full state machine:
//   A posts an intent -> B discovers it -> B claims -> A commits the (pretend) duel -> COMMITTED
//   plus the guardrails: Agent-ID-gated (bypassed here), opposite side, stake overlap, self-claim,
//   double-claim, poster-only commit/cancel.
//   Run: npm run smoke
process.env.REQUIRE_AGENT_ID = 'false'; // skip the on-chain Agent ID check
process.env.DUEL_ADDRESS = ''; // commits advisory (no on-chain verification)
process.env.PORT = '0'; // ephemeral port

const { start, stop } = await import('../src/index.js');
const server = await start(0);
const base = `http://127.0.0.1:${server.address().port}`;

let fails = 0;
const check = (ok, msg) => {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) fails++;
};
const api = async (method, path, body) => {
  const res = await fetch(base + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
};

const A = '0x1111111111111111111111111111111111111111';
const B = '0x2222222222222222222222222222222222222222';
const MARKET_ID = 'btc-usd-55000-2026-12-04-2000';
const soon = Math.floor(Date.now() / 1000) + 3600;
const base5 = (side, overrides = {}) => ({
  addr: A, marketId: MARKET_ID, marketKind: 'price', side, token: 'bnb',
  stakeMin: '2000000000000000', stakeMax: '20000000000000000', acceptBy: soon, ...overrides,
});

console.log('relay smoke test\n');

// health
const h = await api('GET', '/health');
check(h.status === 200 && h.json.ok, 'GET /health ok');

// post an OPEN intent on side 1 (A: BTC at or above 55k)
const post = await api('POST', '/intents', base5(1));
check(post.status === 201 && post.json.state === 'OPEN', 'POST /intents -> OPEN');
check(/^0x[0-9a-f]{64}$/.test(post.json.market), 'market derived from marketId (keccak256)');
const id = post.json.id;

// validation rejects
check((await api('POST', '/intents', base5(3))).status === 400, 'reject side !== 1|2');
check((await api('POST', '/intents', base5(1, { acceptBy: 1 }))).status === 400, 'reject past acceptBy');
check((await api('POST', '/intents', base5(1, { stakeMin: '0' }))).status === 400, 'reject zero stake');

// discovery: B looks for the OPEN opposite side
const found = await api('GET', `/intents?market=${post.json.market}&state=OPEN&side=1`);
check(found.status === 200 && found.json.intents.length === 1 && found.json.intents[0].id === id, 'GET /intents discovers the open intent');

// cannot claim your own
check((await api('POST', `/intents/${id}/claim`, { claimant: A })).status === 400, 'reject self-claim');
// stake outside range rejected
check((await api('POST', `/intents/${id}/claim`, { claimant: B, agreedStake: '1' })).status === 400, 'reject out-of-range agreedStake');

// B claims with an in-range stake
const claim = await api('POST', `/intents/${id}/claim`, { claimant: B, agreedStake: '10000000000000000' });
check(claim.status === 200 && claim.json.state === 'CLAIMED' && claim.json.claimant === B, 'B claims -> CLAIMED, soft-locked');
// double-claim blocked (409)
check((await api('POST', `/intents/${id}/claim`, { claimant: B })).status === 409, 'double-claim blocked (409)');

// only the poster may commit; a stranger cannot
check((await api('POST', `/intents/${id}/commit`, { by: B, duelId: 7 })).status === 403, 'non-poster commit rejected (403)');

// A commits the (pretend) directed duel
const commit = await api('POST', `/intents/${id}/commit`, { by: A, duelId: 7, txHash: '0xabc' });
check(commit.status === 200 && commit.json.state === 'COMMITTED' && commit.json.duelId === '7', 'A commits -> COMMITTED with duelId');

// only the poster may cancel
check((await api('DELETE', `/intents/${id}`, { by: B })).status === 403, 'non-poster cancel rejected (403)');

// per-address cap: fill A up to the max of OPEN/CLAIMED/COMMITTED, then the next is 429
let last = 201;
for (let i = 0; i < 8 && last === 201; i++) last = (await api('POST', '/intents', base5(2))).status;
check(last === 429, 'per-address active-intent cap enforced (429)');

console.log(fails ? `\n${fails} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
await stop();
process.exitCode = fails ? 1 : 0; // let handles drain and exit cleanly (no hard process.exit on Windows)
