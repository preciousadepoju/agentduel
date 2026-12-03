# Agent skill — Person C

Duel by chatting with your agent. [`SKILL.md`](SKILL.md) is the agent playbook (capabilities, the hard
rules, and the exact flows); `bin/agentduel.js` is the read-only CLI the agent runs — it resolves catalog
markets, writes the terms + warning to read aloud, builds `baw contract-call preview` commands for the user's
Agentic Wallet to sign, and brokers matchmaking through the [relay](../relay). **It never holds a key and
never signs.**

```bash
cp .env.example .env     # set DUEL_ADDRESS; CATALOG_URL/RELAY_URL default to the local catalog + localhost
npm install
npm run smoke            # offline test: catalog, market-key derivation, terms text

node bin/agentduel.js markets
node bin/agentduel.js terms --event btc-usd-55000-2026-12-04-2000 --pick 1 --stake 0.01
```

## How it fits the rest of the repo

- **Catalog** ([`../catalog`](../catalog)) — the markets the skill offers. The skill derives each market key
  as `keccak256(bytes(id))`, the same on-chain `eventId` the contract and relay use.
- **Relay** ([`../relay`](../relay)) — matchmaking. `offer`/`search`/`take`/`intent`/`commit` map to the
  relay handshake in [`../docs/matchmaking.md`](../docs/matchmaking.md).
- **Contract** ([`../contracts`](../contracts), interface in [`../docs/interface.md`](../docs/interface.md))
  — the skill builds calldata for `createDuel`/`createPriceDuel`/`acceptDuel`/`cancel`/`withdraw` and reads
  `getDuel`/`minStake`/`claimable`/`hasAgentId`. The encoding mirrors [`../bot/src/cmd.js`](../bot/src/cmd.js).
- **Wallet path** ([`../docs/wallet-path.md`](../docs/wallet-path.md)) — how `baw contract-call preview`/
  `execute` signs from the Agentic Wallet.

## Environment

| Var | Default | Needed for |
|---|---|---|
| `DUEL_ADDRESS` | — | `create`, `accept`, `status`, `check`, `min-stake`, `withdraw`, `cancel` |
| `CATALOG_URL` | `../catalog/events.json` | `markets`, `terms`, `create`, `offer`, `search` |
| `RELAY_URL` | `http://localhost:8080` | `offer`, `search`, `take`, `intent`, `commit`, `cancel-offer` |
| `BSC_RPC_URL` | public BSC endpoint | all on-chain reads |

The commands that only touch the catalog or the relay work without `DUEL_ADDRESS`; the on-chain ones fail
with a clear message until it is set.
