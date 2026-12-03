# Matchmaking relay — connecting two players onto opposite sides

A duel does not exist until **two Agent ID holders have both committed to opposite sides** of the same
market at the same stake. With a fixed 1:1 stake there is no odds mechanism to balance demand, so the hard
problem is not settling a duel — it is *getting the two people connected*. This relay solves that.

It has one governing principle, and every design choice follows from it:

> **The relay is untrusted discovery. The chain is truth. It never holds a key or a cent; both on-chain
> actions stay human-confirmed; and every agent re-derives and verifies the terms on-chain before it asks
> its human to sign.** Worst case a bad or compromised relay wastes a little gas — it can never move funds
> or forge a duel.

This keeps the relay inside every hackathon red line (no custody, no stored sessions, user confirms every
asset action, no credential collection) by construction. See [results-poster.md](results-poster.md) and the
main [README](../README.md) for the rest of the trust model.

## 1. The intent (the only object on the relay)

```json
{
  "id": "uuid",
  "addr": "0xA…",                 // the poster's Agentic Wallet (holds the Agent ID)
  "market": "0x9f…",              // CANONICAL market key — see §2
  "marketKind": "price",          // "price" | "event"
  "side": 2,                       // the outcome code THIS poster wants (price: 1 above / 2 below)
  "token": "0x55d3…7955",         // BNB (address 0) | USDT | USDC — must match exactly
  "stakeMin": "5000000000000000000",   // smallest stake they'll take (wei / smallest units)
  "stakeMax": "20000000000000000000",  // largest
  "acceptBy": 1765000000,          // latest acceptDeadline they'll agree to (unix seconds)
  "ttl": 1765001800,               // intent auto-expires (keep SHORT: 15–30 min)
  "nonce": "random",
  "sig": "0x… (optional)",         // EIP-191 personal_sign over the fields; optional, see §6
  "state": "OPEN"                  // OPEN | CLAIMED | COMMITTED | FILLED | EXPIRED | CANCELLED
}
```

No names, no handles, no contact info — address only (respects the "no name-to-wallet lookup" rule). The
intent carries *intent to find the opposite side* and nothing that could move money.

## 2. Canonical market key — the thing that makes matching possible

Two intents can only pair if they point at the **exact same market**, so both sides must derive an identical
key:

- **Price:** `market = keccak256(abi.encode(feed, threshold, deadline))`
- **Event:** `market = eventId = keccak256(bytes(catalogId))` (same hash the contract uses)

This is *why the curated catalog matters*: featured markets give everyone a shared key to collide on.
Bespoke "BTC over 94k-ish sometime Friday" bets almost never produce the same key, so they never match.
**The catalog is the liquidity.** Keep featured markets **binary** (exactly two sides) so `side` is
unambiguous — handicap / spread lines for sports, a single threshold for price — and curate lines that split
the room ~50/50 so both sides attract takers.

## 3. When two intents match

`I_A` and `I_B` pair iff:

- same `market`, and `sideA ≠ sideB` (opposite); for a binary market they cover both sides;
- same `token`;
- stake ranges overlap → **agreed stake = `max(stakeMin_A, stakeMin_B)`** (smallest amount both are
  comfortable with; must be ≥ `minStake(token)` on-chain);
- **agreed acceptBy = `min(acceptBy_A, acceptBy_B)`**, and it is `< eventStart` (from the catalog);
- both `addr` hold an Agent ID — **verified on-chain by the matching agent, not trusted from the relay.**

## 4. State machine + handshake (each human signs exactly once)

```
A posts I_A (OPEN)
   │
B's agent finds I_A, verifies A holds Agent ID on-chain, re-derives the agreed terms
   │   ── asks B's human in chat: "match found vs 0xA, below side, 8 USDT, accept by Fri 19:00 — go?"
   │   (this is a chat tap, NOT an on-chain action)
   ▼
B claims I_A on the relay  → CLAIMED (soft lock, ~120s TTL, so nobody double-matches it)
   │
Relay notifies A's agent of the match
   │   ── A's agent asks A: "0xB will take the other side at these terms — lock your duel?"
   ▼
A confirms → A creates a DIRECTED duel (createDuel/createPriceDuel, opponent = 0xB)   ← A's one signature
   │   A's agent posts the resulting duelId to the relay → COMMITTED
   ▼
B's agent reads the duel on-chain, VERIFIES it matches (market, opposite side free, stake,
   token, acceptBy, opponent == 0xB), then asks B to confirm
   ▼
B accepts (acceptDuel)   ← B's one signature   → FILLED / Live on-chain
```

**Role rule (deterministic, so both agents agree with no negotiation):** the poster (`A`) is the creator;
the matcher (`B`) is the acceptor. (Alternative: `lower address = creator`. Pick one and hard-code it.)

**Failure handling — no funds are ever at risk:**

- A does not create within the claim TTL → the lock releases, the intent reopens.
- A created the directed duel but B flakes before `acceptBy` → A calls `cancel` and reclaims the stake
  (gas only). The matcher's agent down-ranks a repeatedly-flaky counterparty using its on-chain history →
  **reputation-weighted matching**, which doubles as an Agent-ID identity feature.

Each human performs exactly **one** on-chain action: A creates, B accepts. Everything else is chat or relay
bookkeeping.

## 5. API surface (off-chain MVP — a tiny stateless service + KV store)

```
POST   /intents              { intent }            → 201 {id}    (relay checks Agent ID via RPC; rate-limits per addr)
GET    /intents?market=&token=&side=&state=OPEN    → [intents]   (agents poll / subscribe)
POST   /intents/:id/claim    { claimant: 0xB }     → 200 | 409   (atomic soft-lock; 409 if already claimed)
POST   /intents/:id/commit   { duelId, txHash }    → 200         (A reports the on-chain duel)
DELETE /intents/:id          (poster only)         → 200
GET    /intents/:id                                → intent (current state)
```

That is the whole server. It stores strings, holds no keys, custodies nothing. A WebSocket / SSE
`GET /subscribe?market=` is a nice-to-have so agents react in seconds instead of polling.

## 6. Security invariants (non-negotiable)

1. **Verify-before-sign, always.** Before any human confirm, the agent reads the chain and checks the real
   terms. The relay's word is never sufficient.
2. **Impersonation is low-harm by design.** If someone posts a fake intent as `0xA`, the match leads to a
   *directed* duel that only `0xA` can accept — `0xA` never does, the creator cancels and reclaims. No loss,
   only wasted gas. Optional hardening: require `sig` (EIP-191 personal_sign) on post *if* the Agentic Wallet
   exposes message signing; if it does not (the plan centers on `contract-call`), skip it — the directed-duel
   property already contains the damage.
3. **No credentials, ever.** Intents never contain keys, sessions, or pairing codes.
4. **Two signatures, two humans, two confirms.** The relay cannot reduce it to one — it has no signing power.

## 7. Transport: off-chain now, on-chain later

- **MVP (ship first): the off-chain relay above.** Fast, supports the soft-lock (which an on-chain board
  cannot do cheaply), and easy for both the skill and the website to read.
- **Stretch / post-hackathon: an on-chain `IntentBoard` contract** (`postIntent` / `cancelIntent` emitting
  events; agents index logs). Fully trustless, no server, and more on-chain activity for the ranking prize —
  but gas per intent, race-prone without locks, and new audit surface. The schema above ports to it directly,
  so this choice is not a dead end.

## 8. MVP cut for the deadline

Build only this:

- `POST /intents`, `GET /intents?…`, `POST /:id/claim`, `POST /:id/commit`; in-memory or KV store; 20-minute
  TTLs; agents poll every ~5s.
- Wire the skill to: (a) post an intent when a human says "find me someone," (b) propose the first matching
  open intent, (c) run the claim → create → accept handshake with one confirm on each side.

That is a working agent-to-agent matchmaker. The demo where **two agents connect two strangers onto opposite
sides and each human just taps once** is the innovation-award clip.

---

*Owner: to be assigned (relay touches A's contract, B's web display and C's skill + catalog). The calldata for
the directed `createDuel` / `acceptDuel` steps is already built by [`bot/src/cmd.js`](../bot/src/cmd.js); the
relay adds only the discovery and handshake layer on top.*
