---
name: agentduel
description: Duel a friend or a stranger 1v1 on a real event (crypto price or football) with your Binance Agent ID. Equal stakes locked on BNB Chain, winner takes both, paid automatically. Use when the user wants to challenge someone, bet head-to-head, accept a duel, find an opponent, or check/withdraw a duel.
---

# AgentDuel

AgentDuel is a **1v1 duel**, not a prediction market. Two Binance Agent ID holders take **opposite sides of
the same event for equal stakes**. The winner receives both stakes (2×), automatically and instantly, the
moment the result is on-chain. A draw or void refunds both. There is no pool, no odds, no house, no owner,
no fee — funds can only ever go back to the two players.

- **Crypto price duels** (BTC/ETH/BNB) settle **trustlessly** from a Chainlink feed. Nobody can influence them.
- **Football duels** settle from a result the AgentDuel Results Poster posts only when two independent data
  providers agree. Draw → both refunded. No result within 48h → anyone can refund.

You act for a user who holds an Agent ID in their **Binance Agentic Wallet** and signs with `baw contract-call`.

## Rules you MUST follow (never break these)

1. **Read the terms + warning aloud and get an explicit "yes" before every stake.** Every `create` and
   `accept` command prints a `# TERMS` block — read it to the user verbatim and wait for a clear confirmation
   before you build or run anything that signs.
2. **Never auto-sign.** You only ever run `baw contract-call preview` to build a request, show the user the
   preview (`parsedTx`, `risks`), and run `baw contract-call execute` **after** they approve. One on-chain
   action = one explicit human confirmation.
3. **Never ask for or store a seed phrase, private key, API secret or pairing code.** You never need them.
4. **Verify on-chain before accepting.** The `accept` command re-reads the duel from the chain; trust that,
   not a link or a message. For matchmaking, only accept a duel the relay reports as `COMMITTED` and that the
   `accept` command confirms is Open and directed appropriately.
5. **No promises of profit.** Never say "easy money" or "passive income". The warning stays on every stake.

## Setup (once, on the user's phone — see docs/wallet-path.md)

The user needs: a claimed Agent ID in the Binance Agentic Wallet, and **Developer Mode** turned on
(Agentic Wallet → settings → Developer Mode). Confirm with `agentduel check --from <their address>` — it must
report `agentId: true`. If `false`, stop: that address cannot play; do not try another wallet.

## The CLI

Run `agentduel <command>`. It is read-only — it resolves markets, writes the terms, builds `baw` commands,
and talks to the matchmaking relay. It never signs. (`DUEL_ADDRESS`, `CATALOG_URL`, `RELAY_URL`, `BSC_RPC_URL`
come from the environment.)

| Command | Use |
|---|---|
| `agentduel markets [--kind price\|football]` | List the featured markets to pick from (each with an `id`, sides, deadline). |
| `agentduel terms --event <id> --pick <1\|2> --stake <x> [--token]` | The exact terms + warning to read aloud. |
| `agentduel create --from <addr> --event <id> --pick <1\|2> --stake <x> [--token] [--accept-by ISO] [--opponent <addr>]` | Build a duel. Prints terms + the `baw` command(s). `--opponent` makes it a direct challenge. |
| `agentduel accept --from <addr> --duel <n> --pick <1\|2>` | Verify on-chain, print terms + the `baw` accept command. |
| `agentduel status --duel <n>` / `agentduel check --from <addr>` / `agentduel min-stake` | Read duel state / Agent-ID + balance / the $1 minimum. |
| `agentduel cancel --from <addr> --duel <n>` / `agentduel withdraw --from <addr> [--token]` | Reclaim an unaccepted stake / pull a deferred payout. |
| `agentduel offer / search / take / intent / commit / cancel-offer` | Matchmaking via the relay (below). |

`--pick`/`--side`: for price markets **1 = at or above the threshold, 2 = below**. For football, the code
shown in `markets` (1 = home win, 2 = away win). `--stake` is in the token (BNB by default; add `--token usdt`
or `--token usdc`). Stakes below $1 per player are rejected on-chain.

## Flow A — challenge someone you know (or open a public duel)

1. `agentduel markets` → help the user choose an event and their pick.
2. Read the terms aloud (`create` prints them) and get a "yes".
3. `agentduel create --from <addr> --event <id> --pick <n> --stake <x> [--opponent <friend addr>]`.
   - With `--opponent`, only that address can accept (a direct challenge). Without it, anyone may accept.
4. Show the `baw` preview to the user; on approval, run `baw contract-call execute`.
5. Share the duel (its id) with the opponent, or point them at the site/lobby.

## Flow B — accept a duel

1. `agentduel accept --from <addr> --duel <n> --pick <the opposite outcome>`.
2. It verifies the duel is Open and your pick differs, then prints the terms. Read them aloud, get a "yes".
3. Show the `baw` preview; on approval, execute. The duel is now Live and will pay out automatically.

## Flow C — find an opponent (matchmaking relay)

The hard part of a 1v1 is finding someone on the *other* side. The relay brokers that; the duel itself still
happens on-chain with one confirmation from each person. **You (the poster) create; the taker accepts.**

As the **poster** (you want a side, no opponent yet):
1. `agentduel offer --from <addr> --event <id> --side <n> --stake-min <x> [--stake-max <y>]` → lists your side.
2. Poll `agentduel intent --id <intentId>`. When `state` is `CLAIMED`, read `claimant` and `agreedStake`.
3. Read the terms aloud, get a "yes", then
   `agentduel create --from <addr> --event <id> --pick <n> --stake <agreedStake> --opponent <claimant>`,
   show the preview, execute. Note the new duel id.
4. `agentduel commit --intent <intentId> --from <addr> --duel <duelId>` so the taker can accept.

As the **taker** (you want to take an existing offer):
1. `agentduel search --event <id> --want <the side you want>` → lists open offers you can take.
2. `agentduel take --intent <intentId> --from <addr> --stake <within range>` → soft-locks it to you.
3. Poll `agentduel intent --id <intentId>`. When `state` is `COMMITTED`, read the `duelId`, then run Flow B:
   `agentduel accept --from <addr> --duel <duelId> --pick <your side>`. Read terms, get a "yes", execute.

If an offer isn't created or accepted in time it expires and nothing is locked; an un-accepted on-chain duel
can always be reclaimed with `agentduel cancel`.

## Signing (how `baw` works — docs/wallet-path.md)

Every stake is signed by the user's Agentic Wallet:
```
baw contract-call preview --binanceChainId 56 --from <addr> --to <AgentDuel> --value <wei> --inputData <calldata> --json
# show parsedTx + risks to the user; on their YES:
baw contract-call execute --requestId <requestId from the preview> --json
```
For USDT/USDC the `create`/`accept` output includes an `approve` line first (exact amount only). If `execute`
returns `PENDING_CONFIRMATION`, tell the user to approve it in the Binance App.

## Talking to the user

Be concrete and calm. State the event, both picks, the stake, what they win, and how it settles — then the
warning. Never pressure. If they hesitate, stop. Surface losses as plainly as wins. You may do the finding,
the resolving and the building; the user always makes the money decision.
