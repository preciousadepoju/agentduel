# Matchmaking relay

Untrusted discovery that connects two Agent ID holders onto **opposite sides** of the same market, so a
1v1 duel can actually form. It holds **no keys and no funds**: it only brokers the handshake, and every
money action stays on-chain and human-confirmed. Design and rationale: [`docs/matchmaking.md`](../docs/matchmaking.md).

```bash
cp .env.example .env     # none of it is secret; edit if you like
npm install
npm start                # listens on $PORT (default 8080)
npm run smoke            # end-to-end state-machine test, no chain, no keys
```

Deploy like the bot: Railway project from the repo, root directory `relay`, uses `Dockerfile` +
`railway.json` (health check `/health`). Config is all environment variables — see `.env.example`.

## What it guarantees (and what it cannot do)

- **The chain is truth.** When `DUEL_ADDRESS` is set, `/commit` is verified on-chain — the duel must be
  Open, directed to the claimant, on the intent's market/token, at the agreed stake, with an accept
  deadline no later than the intent allows — before an intent becomes `COMMITTED`. Without it, commits are
  advisory and the taker's agent still verifies before signing.
- **Agent-ID gated.** Posting and claiming require `balanceOf(addr) > 0` on the Agent ID contract.
- **It never signs or moves money.** A bad or compromised relay can, at worst, waste a little gas; it can
  never forge a duel or redirect funds. Impersonation is low-harm: a faked intent only leads to a *directed*
  duel that nobody can accept, which the creator cancels and reclaims.

## State machine

```
OPEN --claim--> CLAIMED --commit--> COMMITTED --(taker accepts on-chain)--> FILLED
  \__ttl__> EXPIRED      \__lock expires__> OPEN        \__poster cancels__> CANCELLED
```

- `INTENT_TTL_MS` (default 20 min): an unmatched intent auto-expires.
- `CLAIM_LOCK_MS` (default 2 min): a claim soft-locks the intent so nobody double-matches it; if the poster
  does not create the duel in time, the lock releases and it re-lists as `OPEN`.
- `MAX_OPEN_PER_ADDR` (default 5): cap on simultaneous active intents per address.

## Endpoints

| Method | Path | Body | Purpose |
|---|---|---|---|
| GET | `/health` | — | liveness + intent counts + whether duel verification is on |
| POST | `/intents` | intent | post an intent (poster must hold an Agent ID) → `201` intent |
| GET | `/intents?market=&token=&side=&state=` | — | discover intents (filter to the opposite side) |
| GET | `/intents/:id` | — | read one (a `COMMITTED` intent refreshes from chain when enabled) |
| POST | `/intents/:id/claim` | `{ claimant, agreedStake? }` | taker soft-locks it (must hold an Agent ID) → `200` / `409` |
| POST | `/intents/:id/commit` | `{ by, duelId, txHash? }` | poster reports the on-chain directed duel → `200` / `422` |
| DELETE | `/intents/:id` | `{ by }` | poster cancels the listing |

### Intent body

```jsonc
{
  "addr": "0xA…",                 // poster's Agentic Wallet (holds the Agent ID)
  "marketId": "btc-usd-55000-2026-12-04-2000",   // catalog id; relay derives `market` = keccak256(bytes(id))
  // or pass "market": "0x…(32-byte eventId)" directly
  "marketKind": "price",          // "price" | "event"
  "side": 1,                       // this poster's outcome code (price: 1 above / 2 below)
  "token": "bnb",                  // "bnb" | "native" | an ERC-20 address (USDT/USDC)
  "stakeMin": "2000000000000000",  // smallest units; stakeMax defaults to stakeMin
  "stakeMax": "20000000000000000",
  "acceptBy": 1765000000           // unix seconds; must be in the future
}
```

The relay stores `market` (the on-chain `eventId`). To build a price duel the agent still needs the
feed/threshold/deadline — it resolves those from the catalog by `marketId` (or by reverse-mapping `eventId`).

## The handshake (each human signs exactly once)

1. **A posts** an intent on its side → `OPEN`.
2. **B discovers** it: `GET /intents?market=…&state=OPEN&side=<A's side>`, verifies A on-chain, asks its
   human, then **claims** with an in-range `agreedStake` → `CLAIMED` (soft-locked to B).
3. **A creates** the directed duel on-chain (`createDuel`/`createPriceDuel`, `opponent = B`) — A's one
   signature — then **commits** `{ by: A, duelId }` → `COMMITTED` (verified on-chain if enabled).
4. **B reads** the duel, verifies it, and **accepts** (`acceptDuel`) — B's one signature → the duel is Live,
   and the relay marks the intent `FILLED`.

If A never creates, the lock lapses and the intent re-opens. If B never accepts, A cancels on-chain and
reclaims — no funds are ever at risk.

## Try it locally (no chain)

```bash
REQUIRE_AGENT_ID=false npm start       # in one shell
# in another:
curl -s localhost:8080/intents -H 'content-type: application/json' -d '{
  "addr":"0x1111111111111111111111111111111111111111","marketId":"btc-usd-55000-2026-12-04-2000",
  "marketKind":"price","side":1,"token":"bnb","stakeMin":"10000000000000000","acceptBy":'$(( $(date +%s) + 3600 ))'}'
curl -s "localhost:8080/intents?state=OPEN"
```
