# Deployments

## AgentDuel (v2) — live

| | |
|---|---|
| **Network** | BNB Chain mainnet (chain 56) |
| **Contract** | `0xF9c50c9FCE90804B6afe37eb7f1a79829a768044` |
| **BscScan** | [verified ✓](https://bscscan.com/address/0xf9c50c9fce90804b6afe37eb7f1a79829a768044#code) |
| **Deploy block** | 137386302 |
| **Deploy tx** | [`0xe76099e8…818173`](https://bscscan.com/tx/0xe76099e895bcdf0a059dd1f6e66d2e97c8cd287eeeaf95b7b2b8e60e4e818173) |
| **Deployed** | 2026-12-04 |

The contract is **ownerless** — no fee, no pause, no upgrade. Minimum stake **$1 / player**, enforced on-chain from the BNB/USD feed.

### Constructor configuration

| Param | Address |
|---|---|
| Agent ID NFT | `0x60b9262456de011f7d15a54cdd8c48baaa8b022f` (SPACE ID Agent ID, symbol `AI`) |
| Results Poster | `0x9EccE0A87ee7287cebEEaBF85a6284B1aB158dA8` — **temporary**; replace with the production bot wallet |
| USDT | `0x55d398326f99059fF775485246999027B3197955` |
| USDC | `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` |
| BNB/USD feed (min-stake) | `0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE` |
| Allowed Chainlink feeds | BTC/USD `0x264990fbd0A4796A3E3d8E37C4d5F87a3aCa5Ebf`, ETH/USD `0x9ef1B8c0E4F7dc8bF5719Ea496883DC6401d5b2e`, BNB/USD `0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE` |

### Wiring

Set the contract address in each package before use (see [docs/architecture.md](docs/architecture.md)):

- `bot/.env`, `relay/.env`, `skill/.env` → `DUEL_ADDRESS=0xF9c50c9FCE90804B6afe37eb7f1a79829a768044`
- `web/.env.local` → `NEXT_PUBLIC_DUEL_ADDRESS=0xF9c50c9FCE90804B6afe37eb7f1a79829a768044`, `NEXT_PUBLIC_DEPLOY_BLOCK=137386302`
