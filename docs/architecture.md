# Architecture — how the pieces connect

Six parts, one spine. Everything keys off a single value, so the parts interoperate without a shared database:

> **`eventId = keccak256(bytes(catalogId))`** — the catalog's string id, hashed. The contract stores it on
> every duel (`d.eventId`), the relay uses it as the `market` key, the skill and web derive it the same way.
> Agree on the catalog id and all six parts are talking about the same event.

## Data flow of one duel

```
            ┌─────────────┐   events.json (id, sides, price feed/threshold, providerIds)
            │   catalog/  │─────────────┬──────────────┬───────────────┐
            │  (Person C) │              │              │               │
            └─────────────┘              ▼              ▼               ▼
                                   ┌───────────┐  ┌───────────┐   ┌───────────┐
                                   │   skill/  │  │   web/    │   │   bot/    │
                                   │ SKILL.md  │  │ (Person B)│   │ (Person A)│
                                   │   + CLI   │  │  viewer   │   │  settler  │
                                   └─────┬─────┘  └─────┬─────┘   └─────┬─────┘
          market = eventId               │ offer/take   │ reads duels   │ reads duels,
                 ┌──────────────┐        │ (relay)      │ + (lobby)     │ posts results,
                 │    relay/    │◀───────┘              │               │ settles / refunds
                 │ intents +    │  claim → commit       │               │
                 │ handshake    │──── verify getDuel ───┼───────┐       │
                 └──────────────┘                       │       │       │
                                                        ▼       ▼       ▼
                                              ┌───────────────────────────────┐
                                              │          contracts/           │
                                              │   AgentDuel.sol on BNB Chain  │
                                              │  (holds stakes, pays winners) │
                                              └───────────────────────────────┘
                                                  ▲ players sign via baw contract-call
                                                    (Binance Agentic Wallet)
```

1. **Catalog** publishes the markets (`events.json`). A price market's id encodes feed+threshold+deadline, so
   its `eventId` uniquely identifies it.
2. **Skill** resolves a market, reads the terms aloud, and either builds a duel directly or posts/【takes an
   intent on the **relay** to find an opponent on the opposite side.
3. **Relay** pairs two Agent ID holders and (when `DUEL_ADDRESS` is set) verifies the directed duel on-chain
   before marking it `COMMITTED`.
4. **Contract** escrows both stakes and, once the result is known, pays the winner or refunds both.
5. **Bot** settles: price duels from the first Chainlink round after the deadline; football once two providers
   agree (it posts the result, which pays out). Cancels expired offers; refunds after 48h.
6. **Web** reads the chain to show duels, status and payout links, and reads the relay to show a
   **Challenges** lobby of open offers (take one → it hands your agent the skill commands to claim + accept).

## The wiring (environment variables)

Everything points at the same deployed address, catalog URL and relay URL.

| Package | Var | Points at | Needed for |
|---|---|---|---|
| contracts | `AGENT_ID` (+ deploy keys, token/feed addrs in `.env`) | the Agent ID NFT | baked in at deploy (`onlyAgent`) |
| bot | `DUEL_ADDRESS` | the deployed contract | settlement |
| bot | `CATALOG_URL` | published `events.json` (or `../catalog/events.json`) | football resolution |
| bot | `POSTER_KEY` | Results Poster wallet (server only) | posting results |
| relay | `DUEL_ADDRESS` | the deployed contract (optional) | on-chain `/commit` verification |
| relay | `AGENT_ID` | the Agent ID NFT | gating posts/claims |
| skill | `DUEL_ADDRESS` | the deployed contract | build/read duels |
| skill | `CATALOG_URL` | published `events.json` | markets/terms |
| skill | `RELAY_URL` | the deployed relay | matchmaking |
| web | `NEXT_PUBLIC_DUEL_ADDRESS` | the deployed contract | live mode (empty = Preview/mock) |
| web | `NEXT_PUBLIC_CATALOG_URL` | published `events.json` | event list |
| web | `NEXT_PUBLIC_RELAY_URL` | the deployed relay | the Challenges lobby (empty = hidden, mock in Preview) |
| web | `NEXT_PUBLIC_AGENT_ID` | the Agent ID NFT | Agent-ID status badge/gate |

The spine means you set the **same contract address** in bot + relay + skill + web, the **same catalog URL**
in bot + skill + web, the **same relay URL** in skill + web, and the **same Agent ID NFT address** in the
contract (at deploy), relay and web. All default to the SPACE ID Agent ID
`0x60b9262456de011f7d15a54cdd8c48baaa8b022f`; a mismatch would gate play on the wrong NFT. The contract,
relay and web each check `balanceOf > 0` on it, so only Agent ID holders can create, accept, post or claim.

## Verify the whole stack

From the repo root:

```bash
npm run install:all     # install bot, relay, skill, catalog deps
npm run verify          # catalog validate + relay handshake smoke + skill smoke
npm run verify:contracts   # forge test (needs Foundry + submodules)
npm run verify:bot         # full local-fork bot sim (needs Foundry; run `forge build` first)
```

## Open connections (need a human)

- **Deploy, then set `DUEL_ADDRESS`** in bot, relay and skill, and `NEXT_PUBLIC_DUEL_ADDRESS` in web. This is
  what turns the relay's on-chain commit verification on and takes the web out of Preview mode.
- **Point the catalog URL at the published `events.json`** (web still defaults to its bundled `mock-events.json`
  fallback; set `NEXT_PUBLIC_CATALOG_URL`).
- **Real football provider IDs** in the catalog (the validator flags the `PLACEHOLDER-…` values) so the bot can
  settle sports; price duels already settle trustlessly with no extra wiring.
- **Agent ID — the Day-1 blocker (human test, not code).** The address is wired everywhere already; what still
  needs confirming on a real phone is that a Binance Agentic Wallet can call the contract via
  `baw contract-call`, and that the Agent ID address is the live one at deploy. See
  [`wallet-path.md`](wallet-path.md).
- *(wired)* **Web → relay lobby:** the lobby's **Challenges** tab reads the relay's open offers
  (`GET /intents?state=OPEN`) and hands the agent the skill commands to take one. Set `NEXT_PUBLIC_RELAY_URL`
  to turn it on; it shows mock offers in Preview.
