import { http, createConfig } from 'wagmi'
import { bsc } from 'wagmi/chains'
import { RPC_URL } from './config'

// Read-only config: no connectors. Players never sign from the site — the Agent ID lives on the
// Binance Agentic Wallet, which signs only through its agent (see AgentCommandBox / lib/agentCmd).
// The site just reads BNB Chain (duels, prices, records) over this public transport.
export const config = createConfig({
  chains: [bsc],
  // batch: true coalesces the many small reads (duels, prices, Agent ID name lookups per player)
  // into single JSON-RPC batch requests, so lists stay to a handful of round-trips.
  transports: { [bsc.id]: http(RPC_URL, { batch: true }) },
  ssr: true,
})

declare module 'wagmi' {
  interface Register {
    config: typeof config
  }
}
