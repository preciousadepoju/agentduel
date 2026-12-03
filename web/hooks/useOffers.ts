'use client'

import { useQuery } from '@tanstack/react-query'
import { PREVIEW, RELAY_URL } from '@/lib/config'
import { MOCK_OFFERS } from '@/lib/mock'
import { fetchOpenOffers, type RelayIntent } from '@/lib/relay'

const POLL_MS = 15_000

/**
 * Open matchmaking offers from the relay — someone looking for an opponent on the opposite side.
 * Preview mode returns mock offers; with no relay configured it returns nothing.
 */
export function useOpenOffers() {
  return useQuery({
    queryKey: ['offers', RELAY_URL],
    enabled: PREVIEW || !!RELAY_URL,
    refetchInterval: POLL_MS,
    retry: false,
    queryFn: async (): Promise<RelayIntent[]> => {
      if (PREVIEW) return MOCK_OFFERS
      return fetchOpenOffers()
    },
  })
}

/** Whether the open-challenges lobby should be shown at all. */
export const offersEnabled = PREVIEW || !!RELAY_URL
