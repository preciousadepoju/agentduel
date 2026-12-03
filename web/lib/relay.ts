import { RELAY_URL } from './config'

/** An intent as the matchmaking relay (relay/) returns it. See docs/matchmaking.md. */
export type IntentState = 'OPEN' | 'CLAIMED' | 'COMMITTED' | 'FILLED' | 'EXPIRED' | 'CANCELLED'

export type RelayIntent = {
  id: string
  addr: string
  market: string // on-chain eventId = keccak256(bytes(catalogId))
  marketId?: string // the catalog id, when the poster supplied it
  marketKind: 'price' | 'event'
  side: number // the poster's outcome code (price: 1 above / 2 below)
  token: string // address; the zero address is BNB
  stakeMin: string // smallest units
  stakeMax: string
  acceptBy: number // unix seconds
  state: IntentState
  claimant?: string | null
  agreedStake?: string | null
  duelId?: string | null
}

/** Open offers waiting for someone to take the other side. Read-only; the relay holds no funds. */
export async function fetchOpenOffers(): Promise<RelayIntent[]> {
  const res = await fetch(`${RELAY_URL}/intents?state=OPEN`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Relay offers failed to load (${res.status})`)
  const data = (await res.json()) as { intents?: RelayIntent[] }
  return data.intents ?? []
}
