# AgentDuel — Codebase Index & Audit

> Snapshot audited: `git 2e60666` (merge of `web-app`, PR #1). BNB Chain mainnet (chain 56).
> Scope: smart contract, settlement bot, Next.js web app, docs. ~5,600 LOC of first-party code.

AgentDuel is a non-custodial, 1:1 peer betting dApp. Two holders of a **Binance Agent ID** stake equal
amounts on a real-world outcome (a football result or a Chainlink price level); the winner takes 2×, draws
refund, and nothing is skimmed. The contract has **no owner, no admin, no pause, no upgrade and no fee**.

---

## 1. Repository map

| Path | Owner | Language / stack | Role |
|---|---|---|---|
| `contracts/` | A | Solidity 0.8.24, Foundry | `AgentDuel.sol` v2 + unit, fork & fuzz tests |
| `bot/` | A | Node ≥20 (ESM), viem 2.x | Results Poster + settlement loop, `cmd.js` command builder, end-to-end sim |
| `web/` | B | Next.js 15 (App Router), React 19, wagmi 2 / viem 2, Tailwind 4, TS strict | Read-only viewer + create/accept UX |
| `catalog/` | C | — | **Empty (`.gitkeep` only).** Intended `events.json` + generator — not yet in repo |
| `skill/` | C | — | **Empty (`.gitkeep` only).** Intended agent `SKILL.md` + CLI — not yet in repo |
| `docs/` | all | Markdown | interface, wallet-path, deploy runbook, results-poster disclosure |

### Contract files (`contracts/`)
- `src/AgentDuel.sol` — the whole contract (474 lines). `ReentrancyGuard`, `SafeERC20`.
- `test/AgentDuel.t.sol` — 30+ unit tests + `testFuzz_conservation` (512 runs).
- `test/Fork.t.sol` — 4 tests against real BSC state (Agent ID, USDT/USDC, Chainlink), auto-skipped off-fork.
- `test/Mocks.sol` — MockAgentId, MockToken, MockFeed, Rejecter (BNB-rejecting player).
- `script/Deploy.s.sol` — all addresses from `.env`; prints deployed address + poster.
- `foundry.toml` — solc 0.8.24, cancun, optimizer 200, fuzz 512, BSC rpc/etherscan wiring.
- Submodules: `forge-std` v1.17, `openzeppelin-contracts` v4.8.0.

### Bot files (`bot/`)
- `src/index.js` — poll loop: reads all duels, settles price duels from the first Chainlink round ≥ deadline,
  posts/settles event duels when **both** providers agree, cancels expired open duels, `refundStale` after 48h,
  Telegram alerts, daily distinct-address count. Simulates every tx before sending; batches via Multicall3.
- `src/providers.js` — API-Football + football-data.org adapters; posts only when both are FINAL **and** agree,
  else `wait` or `disagree` (alert, no post). 90-minute result only (AET/PEN excluded).
- `src/cmd.js` — read-only builder that prints `baw contract-call preview` commands + calldata. Never signs.
- `src/abi.js` — shared viem ABIs, Multicall3 address, Status/NEITHER/STALE_AFTER constants.
- `sim/simulate.js` — anvil fork + fake football API + 6 duels covering every path; runs the **real** bot twice.
- `Dockerfile`, `railway.json` — deploy to Railway (root dir `bot/`).

### Web files (`web/`) — App Router; all data read client-side from chain or mock JSON, no backend API routes
- Routes: `/` (home), `/create`, `/lobby`, `/leaderboard`, `/me`, `/how-it-works`, `/duel/[id]`
  (+ `layout.tsx` `generateMetadata` and `opengraph-image.tsx` for shareable link previews).
- `lib/config.ts` — env-driven config. **`PREVIEW = !DUEL_ADDRESS`**: with no contract address set the whole app
  runs on mock data with all writes disabled. `lib/wagmi.ts` — injected connector only, chain pinned to `bsc`.
- `lib/{abi,duel,events,catalog,agentCmd,tokens,format,share,terms,theme,mock,serverDuel}.ts`,
  `hooks/{useAgentId,useMe,useDuels,useClaimable,usePrice,useStakeTx,useNow}.ts`, 15 components.

---

## 2. On-chain model (how money moves)

- **Gate:** every create/accept requires `agentId.balanceOf(msg.sender) > 0` (Agent ID is soulbound; only the
  Binance Agentic Wallet holds it, so players act through `baw contract-call`, not the website).
- **Create → Open → Live → Paid / Refunded / Cancelled.** Stake per player ≤ `uint96`; min = **$1**
  (USDT/USDC = 1 token at 18 dec on BSC; BNB priced live from Chainlink BNB/USD, refused if stale > 24h).
- **Settlement:**
  - *Event duels* — `postResult(eventId, outcome)` by the immutable Results Poster (once, ever), then anyone
    `settle()`.
  - *Price duels* — anyone `settlePrice(duelId, roundId)`, proving `roundId` is the **first** round with
    `updatedAt ≥ deadline` by showing `roundId-1` is before it. Fully trustless.
  - *Draw / "neither" (255) / no result in 48h* — both players refunded.
- **Payouts are push-with-fallback:** `_send` tries to transfer (BNB with a 100k-gas cap); on failure it credits
  `claimable[to][token]` so a hostile recipient can never block a settlement. `withdraw()` pulls with full gas.

---

## 3. Audit findings

**Overall: high quality for a hackathon build. No critical or high-severity vulnerabilities found.** The
contract is small, immutable, ownerless, follows checks-effects-interactions, guards every state-changing entry
with `nonReentrant`, and is backed by unit + fuzz + mainnet-fork tests and a full bot simulation.

### Strengths
- **No owner / fee / pause / upgrade.** No admin key to lose or abuse. Results Poster is fixed at deploy and can
  *only* post one immutable result per event — it cannot move funds, change players, or touch price duels.
- **Reentrancy-safe:** all mutators `nonReentrant`; `withdraw` zeroes `claimable` before sending.
- **Griefing-resistant payouts:** failed pushes become `claimable` (tested with a BNB-rejecting contract);
  capped push gas stops a malicious winner from bricking batch settlement.
- **Trustless price settlement** with correct Chainlink phase-boundary handling (`uint64(roundId) <= 1` guard so
  `roundId-1` is always in-phase); `answer <= 0` and staleness rejected.
- **Non-standard ERC-20 tolerant** `_send` (handles no-return-value tokens); exact-stake collection only.
- **Fuzz invariant** `testFuzz_conservation`: contract balance ends at 0 and no value is created or destroyed.
- **Bot discipline:** simulate-before-send, per-call gas estimation in Multicall3 batches, dual-provider
  agreement required before posting, chain time (not wall clock) used for deadline checks.

### Observations & low-severity notes (none block deployment)

1. **`refundStale` does not exclude a still-settleable price duel (LOW, by design).**
   For event duels, `refundStale` reverts if a result exists (`resultOf != 0`), forcing a real settlement.
   Price duels have no equivalent guard, so 48h after the deadline **anyone can force a refund even when a valid
   Chainlink round exists and would have produced a winner.** A losing player is thus incentivized to withhold
   `settlePrice` and refund after 48h. *Mitigation:* `settlePrice` is permissionless and the bot runs every
   ~60s, so the winner (or bot) settles within minutes; the window only opens on a 48h+ outage. This is an
   intentional liveness fallback (price duels also rely on it at phase boundaries), just worth being aware of.

2. **Bot `firstRoundAfter` 500-round walk-back may undercount on high-frequency feeds (LOW).**
   The comment says "500 steps is plenty for a few days," but a 60s-heartbeat crypto feed produces ~500 rounds
   in ~8 hours. After a long bot outage the automatic settlement can fail to locate the round and fall through to
   `refundStale`. *Mitigation:* on-chain `settlePrice` has no such limit — the winner can settle manually with the
   correct `roundId`. Consider raising the cap or binary-searching by `updatedAt`.

3. **Picks are not validated against an event's outcome set (INFO).** On-chain `acceptDuel`/`postResult` accept
   any outcome code `1..254`; a player who picks a code the event can never produce simply forfeits. This is
   unavoidable (eventId is an opaque hash) and enforced instead by the UI/skill — just not a contract guarantee.
   The skill now enforces it on **both** `create` and `accept` (the pick must be a listed binary outcome, 1 or 2),
   so the agent path cannot build a duel on a code the event can never produce (a never-winning stake). Markets
   are binary end to end: the catalog validator requires exactly codes 1 and 2, and the relay only accepts side 1/2.

4. **Centralization that is disclosed, not hidden (INFO).** Event (sports) duels trust the single Results Poster
   and the two off-chain data providers; price duels trust Chainlink. `docs/results-poster.md` states exactly
   what the poster can and cannot do. Acceptable for the product, but it *is* the main trust assumption.

5. **Minor bot hygiene (INFO):** the `alerted` dedup `Set` grows unbounded over very long uptime (negligible);
   `POSTER_KEY` is the only secret and correctly lives only in server env (`.env` is git-ignored).

### Web app security
- **No private keys or secrets in the frontend** (grep-confirmed). All config is `NEXT_PUBLIC_*` public-by-design
  (addresses, RPC URLs, block numbers) — no API keys. Writes go through the user's injected wallet or are handed
  to the user as read-only `baw` command strings; the site never signs.
- Single `dangerouslySetInnerHTML` is a constant no-flash theme script (no interpolation) — not an XSS vector.
- User inputs (addresses, `[id]`) validated with viem `isAddress` / `^\d+$`. Remote catalog JSON is the only
  untrusted-data channel and is rendered as auto-escaped React text.
- Injected connector only, chain hard-pinned to BNB; ERC-20 approvals are exact-amount (never unlimited).
- *Pre-launch:* `lib/terms.ts` warning copy is placeholder and must be replaced with official legal wording.

---

## 4. Repository-completeness gaps

- **`catalog/` and `skill/` are empty.** The README and `docs/wallet-path.md` describe `events.json` + a
  generator and an agent `SKILL.md` (called "the core product"), but neither is in this snapshot. The web app
  falls back to `web/public/mock-events.json` and the bot's `CATALOG_URL` can point anywhere, so this isn't
  blocking — but the agent skill itself is absent here.
- **No unit tests for the bot's `cmd.js` / `providers.js`** (the end-to-end `sim` covers the loop well, though).
- **No CI config and no lint/format config for `web/`** (`typecheck` script exists; no tests).
- A plain `git clone` does **not** fetch the Foundry submodules — use `--recurse-submodules` (done here via
  `git submodule update --init --recursive`; forge-std v1.17, OpenZeppelin v4.8.0 now checked out).

---

## 5. Build & run

```bash
# Contracts (submodules now initialized)
cd contracts && forge test -vvv
forge test --match-contract ForkTest --fork-url $BSC_RPC_URL     # real Agent ID + Chainlink

# Bot — full end-to-end, no keys / no real money (run `forge build` first)
cd bot && npm install && npm run sim
npm run dry                                                      # one read-only pass
npm run cmd -- min-stake                                         # agent command builder

# Web
cd web && npm install && npm run dev                             # PREVIEW mode until NEXT_PUBLIC_DUEL_ADDRESS is set
```

Deploy follows `docs/deploy.md` (three separate wallets: deployer, Results Poster, Agentic Wallet).

---

*Audit method: full manual read of the contract, bot, deploy script, tests, sim and docs; the web app was
surveyed file-by-file. This is a design/correctness review, not a substitute for a professional paid audit
before holding significant value.*
