'use client'

import { useCallback, useEffect, useState } from 'react'
import { isAddress, type Address } from 'viem'
import { useReadContract } from 'wagmi'
import { bsc } from 'wagmi/chains'
import { agentIdAbi } from '@/lib/abi'
import { AGENT_ID_ADDRESS } from '@/lib/config'

const KEY = 'ad-agent'
const EVT = 'ad-agent-change'

/** The Agentic Wallet address the visitor pasted (kept in this browser only). */
export function useSavedAgent() {
  const [saved, setSavedState] = useState<Address | undefined>(undefined)

  useEffect(() => {
    const read = () => {
      try {
        const v = localStorage.getItem(KEY)
        setSavedState(v && isAddress(v) ? (v as Address) : undefined)
      } catch {
        /* storage blocked in some in-app browsers */
      }
    }
    read()
    window.addEventListener(EVT, read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener(EVT, read)
      window.removeEventListener('storage', read)
    }
  }, [])

  const setSaved = useCallback((a: Address | undefined) => {
    try {
      if (a) localStorage.setItem(KEY, a)
      else localStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
    setSavedState(a)
    window.dispatchEvent(new Event(EVT))
  }, [])

  return [saved, setSaved] as const
}

/** Agent ID check for any address. */
export function useAgentIdOf(address: Address | undefined) {
  const q = useReadContract({
    address: AGENT_ID_ADDRESS,
    abi: agentIdAbi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: bsc.id,
    query: { enabled: !!address, staleTime: 60_000 },
  })
  return { isLoading: q.isLoading, hasAgentId: (q.data ?? 0n) > 0n, error: q.error, refetch: q.refetch }
}

/**
 * "Me" across the site: the Agentic Wallet address the visitor saved (the wallet that holds the Agent ID).
 * The site never signs — it looks this address up and hands its agent the exact `baw` commands to run.
 */
export function useMe() {
  const [saved, setSaved] = useSavedAgent()
  const check = useAgentIdOf(saved)
  return { address: saved, saved, setSaved, ...check }
}
