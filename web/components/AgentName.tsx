'use client'

import { type Address } from 'viem'
import { useHandleOf } from '@/hooks/useHandle'
import { shortAddr } from '@/lib/format'

/**
 * Shows an address as its ".ai" Agent ID name when it has one, else the short 0x form.
 * Every duel player holds an Agent ID, so this almost always resolves to a name.
 */
export function AgentName({ address, className }: { address: Address; className?: string }) {
  const { handle } = useHandleOf(address)
  return (
    <span className={className} title={address}>
      {handle ?? shortAddr(address)}
    </span>
  )
}
