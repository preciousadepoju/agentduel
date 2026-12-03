# Event catalog — Person C

The list of markets AgentDuel supports, as one JSON file read by the website, the skill, the bot and
`bot/src/cmd.js`. Every result must be checkable automatically, so the catalog only ever holds markets that
settle from a Chainlink price feed (trustless) or from cross-checked sports providers (posted by the Results
Poster). No free-text questions.

```bash
node validate.js            # check the file against the schema + product rules (no install needed)
npm install                 # once, for the generator (viem)
node generate.js            # dry run: refresh price lines from live feeds, print, write nothing
node generate.js --write    # overwrite events.json (price markets only; football is preserved)
```

`events.json` is the published artifact. Point everything at it with `CATALOG_URL`:
the bot and `cmd.js` read `CATALOG_URL` (a URL or a local path like `../catalog/events.json`); the website
reads `NEXT_PUBLIC_CATALOG_URL` (today it defaults to its bundled `mock-events.json` — swap that for the
published catalog URL).

## The one rule that makes a 1v1 work: balanced lines

A duel is 1:1 at equal stakes, so there is no odds mechanism to balance demand. If a line is obvious
("BTC above $1" — everyone takes *above*), nobody takes the other side and no duel ever forms. So **every
market is curated as a coin-flip**: the threshold sits near spot, the sports line near a 50/50 call. That is
what lets the other side get filled. See [`docs/matchmaking.md`](../docs/matchmaking.md).

`generate.js` enforces this for price markets automatically: it reads the live Chainlink feed and places the
threshold at a round number nearest spot (BTC → nearest $1,000, ETH → $50, BNB → $5). Run it daily.

## Schema

```jsonc
{
  "version": 1,
  "updatedAt": "2026-12-03T12:00:00Z",   // ISO
  "events": [
    {
      "id": "btc-usd-55000-2026-12-04-2000", // lowercase [a-z0-9-], unique, STABLE (hashed on-chain)
      "type": "crypto",                       // crypto | stock | football | esports | macro
      "name": "BTC/USD at or above $55,000 — Dec 4, 20:00 UTC",
      "startsAt": "2026-12-04T20:00:00Z",     // football: kickoff. price: the settlement DEADLINE.
      "outcomes": [                           // exactly two (binary): codes 1 and 2
        { "code": 1, "label": "At or above $55,000" },
        { "code": 2, "label": "Below $55,000" }
      ],
      "source": "Chainlink BTC/USD price feed on BNB Chain (trustless, settled on-chain)",
      "price": { "feed": "0x2649…5Ebf", "threshold": 55000 } // price markets only; threshold in plain USD
      // football instead carries: "providerIds": { "apiFootball": "...", "footballData": "..." }
    }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | Lowercase kebab-case, unique, **never reused** — `keccak256(bytes(id))` is the on-chain `eventId`. For price markets, encode `{sym}-usd-{threshold}-{YYYY-MM-DD}-{HHMM}` so the id itself pins feed+threshold+deadline. |
| `type` | yes | `crypto`, `stock`, `football`, `esports`, `macro`. |
| `name` | yes | Human label shown on the site and read aloud by the skill. |
| `startsAt` | yes | ISO. Football = kickoff; **price = the deadline** the Chainlink round is measured at. |
| `outcomes` | yes | Exactly two, codes `1` and `2`, distinct non-empty labels. (`255` is reserved on-chain for "neither → refund".) |
| `source` | yes | Where the result comes from; shown in the duel terms. |
| `price` | price markets | `{ feed, threshold }`. `feed` = BTC/ETH/BNB Chainlink address; `threshold` in plain USD (the contract/`cmd.js` scale it ×1e8). |
| `providerIds` | football | `apiFootball` (fixture id) **and** `footballData` (match id) — the bot needs **both**. |

## How each type settles

- **crypto (price):** trustless. `settlePrice` reads the first Chainlink round at/after `startsAt`;
  code `1` = price ≥ `threshold`, code `2` = below. No provider IDs, no Results Poster. **Prefer these** —
  they are the strongest, most self-contained markets for launch.
- **football:** the bot polls **both** `apiFootball` and `footballData`; it posts a result only when both are
  FINAL and agree (90-minute score). Convention: code `1` = home win, code `2` = away win, **draw → `255`
  → both refunded**. Provider IDs are required and must be real (the validator warns on `PLACEHOLDER-…`).
- **stock / esports / macro:** reserved. No resolver exists in the bot yet, so the validator warns they are
  display-only and not settleable. Add a resolver in `bot/src/providers.js` before shipping any.

## Matchmaking market key

Two agents can only pair onto opposite sides of the *same* market, so both must derive the same key. Use the
on-chain `eventId = keccak256(bytes(id))` for **both** price and event markets — because a price `id` already
encodes feed+threshold+deadline, the `eventId` uniquely identifies the market on its own. This is the
`market` field in [`docs/matchmaking.md`](../docs/matchmaking.md).

## Daily workflow

1. `node generate.js --write` — refresh price lines near spot.
2. Hand-edit football/other events (fill real `providerIds`); they survive regeneration.
3. `node validate.js` — must print `OK` with 0 errors.
4. Publish `events.json` (commit, or upload to the `CATALOG_URL` host). The bot reloads it every tick.
