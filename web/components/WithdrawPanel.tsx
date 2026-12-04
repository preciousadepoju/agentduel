'use client'

import { type Address } from 'viem'
import { useClaimable } from '@/hooks/useClaimable'
import { withdrawCall } from '@/lib/agentCmd'
import { fmtAmount } from '@/lib/format'
import { AgentCommandBox } from './AgentCommandBox'

/**
 * If a payout couldn't be pushed (e.g. a smart-contract wallet refused it), the contract holds it.
 * Shows those balances and the agent command to withdraw them. Only the holder's agent can sign.
 */
export function WithdrawPanel({ who }: { who: Address | undefined }) {
  const { items } = useClaimable(who)
  if (!items.length) return null

  return (
    <div className="space-y-3 rounded-2xl border border-brand/50 bg-brand/[0.08] p-4">
      <p className="font-bold">You have winnings waiting</p>
      <p className="text-sm font-medium text-ink/85">
        The contract couldn&apos;t send these automatically, so it&apos;s holding them for you. Only you can withdraw them.
      </p>
      <ul className="space-y-2">
        {items.map(({ token, amount }) => (
          <li key={token.symbol} className="flex flex-wrap items-center justify-between gap-2">
            <b>
              {fmtAmount(amount, token.decimals)} {token.symbol}
            </b>
          </li>
        ))}
      </ul>
      <AgentCommandBox
        title="Withdraw with your agent"
        summary="Withdraw my AgentDuel winnings that the contract is holding for me."
        calls={items.map(({ token }) => withdrawCall(token.address, token.symbol))}
      />
    </div>
  )
}
