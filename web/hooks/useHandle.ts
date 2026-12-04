'use client'

import { isAddress, zeroAddress, type Address } from 'viem'
import { useReadContract } from 'wagmi'
import { bsc } from 'wagmi/chains'
import { agentIdAbi } from '@/lib/abi'
import { AGENT_ID_ADDRESS } from '@/lib/config'

/**
 * SPACE ID Agent ID ".ai" name resolution, straight off the registry contract (0x60b9…022f) —
 * the same contract the site already reads for balanceOf. No SDK, no HTTP API.
 */

/** Plain label the contract expects: lowercase, trimmed, no "@" or ".ai" suffix. */
export function normalizeHandle(input: string): string {
  return input.trim().toLowerCase().replace(/^@/, '').replace(/\.ai$/, '')
}

/** Reverse: an address → its ".ai" name (soulbound, so authoritative). undefined if none. */
export function useHandleOf(address: Address | undefined) {
  const q = useReadContract({
    address: AGENT_ID_ADDRESS,
    abi: agentIdAbi,
    functionName: 'handleOf',
    args: address ? [address] : undefined,
    chainId: bsc.id,
    query: { enabled: !!address, staleTime: 300_000 },
  })
  const label = (q.data as string | undefined)?.trim()
  return { handle: label ? `${label}.ai` : undefined, isLoading: q.isLoading }
}

/**
 * Forward: a typed name (e.g. "friend.ai" or "friend") → the address that holds it.
 * Pass raw user input; an input that is already a 0x address is returned as-is without a lookup.
 */
export function useResolveHandle(input: string | undefined) {
  const raw = (input ?? '').trim()
  const isAddr = isAddress(raw)
  const handle = isAddr ? '' : normalizeHandle(raw)
  const enabled = handle.length > 0
  const q = useReadContract({
    address: AGENT_ID_ADDRESS,
    abi: agentIdAbi,
    functionName: 'ownerOfHandle',
    args: enabled ? [handle] : undefined,
    chainId: bsc.id,
    query: { enabled, staleTime: 60_000 },
  })
  const resolved = enabled && q.data && q.data !== zeroAddress ? (q.data as Address) : undefined
  return {
    /** The resolved address: the typed address itself, or the name's owner. */
    address: isAddr ? (raw as Address) : resolved,
    handle: enabled ? `${handle}.ai` : undefined,
    isAddress: isAddr,
    isLoading: enabled && q.isLoading,
    notFound: enabled && !q.isLoading && !resolved,
  }
}
