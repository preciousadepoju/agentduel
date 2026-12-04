# AgentDuel

1:1 duels between Binance Agent ID holders on real events (crypto prices, football). Stakes are locked on BNB Chain
and paid out automatically. Minimum stake $1 per player. No owner, no fee, no upgrade.

Players act through their **Binance Agentic Wallet** (the wallet that holds the Agent ID): their agent sends the
transaction with `baw contract-call`. See [docs/wallet-path.md](docs/wallet-path.md), [docs/interface.md](docs/interface.md)
and [docs/deploy.md](docs/deploy.md).

**Live on BNB Chain mainnet:** [`0xF9c50c9FCE90804B6afe37eb7f1a79829a768044`](https://bscscan.com/address/0xf9c50c9fce90804b6afe37eb7f1a79829a768044#code) (verified) — see [`DEPLOYMENTS.md`](DEPLOYMENTS.md).

| Folder | Owner | What |
|---|---|---|
| [`contracts/`](contracts) | A | Foundry project: `AgentDuel.sol` (v2), unit + mainnet-fork tests |
| [`bot/`](bot) | A | Results Poster + settlement bot, and `cmd.js` agent command builder (Node + viem) |
| [`web/`](web) | B | Next.js site |
| [`catalog/`](catalog) | C | [`events.json`](catalog/events.json) + balanced-line generator + validator ([README](catalog/README.md)) |
| [`relay/`](relay) | — | Matchmaking relay: pairs two Agent ID holders onto opposite sides ([README](relay/README.md)) |
| [`skill/`](skill) | C | Agent skill: [`SKILL.md`](skill/SKILL.md) + CLI (catalog + relay + `baw` command builder) |
| [`docs/`](docs) | all | [`interface.md`](docs/interface.md), [`wallet-path.md`](docs/wallet-path.md), [`matchmaking.md`](docs/matchmaking.md), disclosures, submission |

How the parts connect (the shared `eventId` spine, data flow and env wiring): [`docs/architecture.md`](docs/architecture.md).
Verify the whole stack from the repo root:

```bash
npm run install:all   # bot, relay, skill, catalog deps
npm run verify        # catalog validate + relay handshake smoke + skill smoke
```

See [`AUDIT.md`](AUDIT.md) for a full codebase index and audit.

## Contracts

```bash
git clone --recurse-submodules https://github.com/preciousadepoju/agentduel.git
cd agentduel/contracts
cp .env.example .env    # fill in
forge test -vvv
forge test --match-contract ForkTest --fork-url $BSC_RPC_URL   # against real Agent ID + Chainlink
# v2
forge script script/Deploy.s.sol --rpc-url $BSC_RPC_URL --broadcast --verify --etherscan-api-key $ETHERSCAN_API_KEY --chain 56
```

## Bot

```bash
cd bot && npm install && cp .env.example .env   # fill in
npm run sim     # full end-to-end test on a local BNB Chain copy: no keys, no real money (run `forge build` in contracts/ first)
npm run dry     # one read-only pass, prints what it would do
npm start       # loop every POLL_SECONDS
npm run cmd -- create --from 0xAgentWallet ...   # print the baw contract-call command for an action
```

Host on an always-on box (Railway / Render / VPS). The Results Poster key lives only in the server's env.

## Catalog

```bash
cd catalog
node validate.js                 # check events.json (no install needed)
npm install && node generate.js --write   # refresh price lines from live Chainlink feeds (near spot = coin-flip)
```

The published `events.json` is what the bot, skill and site read. Point `CATALOG_URL` (bot / `cmd.js`) and
`NEXT_PUBLIC_CATALOG_URL` (web) at it. See [`catalog/README.md`](catalog/README.md).

## Matchmaking relay

Untrusted discovery that pairs two Agent ID holders onto opposite sides so a 1v1 can form. No keys, no funds.

```bash
cd relay && npm install && cp .env.example .env
npm run smoke    # end-to-end handshake test, no chain, no keys
npm start        # listens on $PORT; deploy like the bot (Dockerfile + railway.json)
```

Set `DUEL_ADDRESS` to turn on on-chain `/commit` verification. Design: [`docs/matchmaking.md`](docs/matchmaking.md), [`relay/README.md`](relay/README.md).

## Skill

Duel by chatting with your agent. [`skill/SKILL.md`](skill/SKILL.md) is the agent playbook; `agentduel` is the
read-only CLI (catalog + relay + `baw` command builder) — it never signs.

```bash
cd skill && npm install && cp .env.example .env   # set DUEL_ADDRESS
npm run smoke                                      # offline: catalog, market keys, terms text
node bin/agentduel.js markets
node bin/agentduel.js create --from 0xAgentWallet --event btc-usd-55000-2026-12-04-2000 --pick 1 --stake 0.002
```

> 18+ only. Not available where prohibited. You can lose your entire stake.
