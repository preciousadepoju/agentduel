'use client'

import { useState } from 'react'
import { type Address } from 'viem'
import { useMe } from '@/hooks/useMe'
import { outcomeLabel, type CatalogEvent } from '@/lib/catalog'
import { PREVIEW } from '@/lib/config'
import { fmtAmount, fmtCountdown } from '@/lib/format'
import type { RelayIntent } from '@/lib/relay'
import { tokenByAddress } from '@/lib/tokens'
import { AgentLookup } from './AgentLookup'
import { AgentName } from './AgentName'

const other = (code: number) => (code === 1 ? 2 : 1)

/** The skill commands to claim an offer and then accept the duel once the poster creates it. */
function takeMessage(offer: RelayIntent, event: CatalogEvent | undefined, yourSide: number, from: string, symbol: string, range: string) {
  const name = event?.name ?? 'this event'
  return `Take AgentDuel challenge ${offer.id} on "${name}".
I want: ${outcomeLabel(event, yourSide)}.  They have: ${outcomeLabel(event, offer.side)}.  Stake: ${range} ${symbol}.

Use my Binance Agentic Wallet (${from}) on BNB Chain:
1. Reserve it:  agentduel take --intent ${offer.id} --from ${from} --stake <amount within ${range} ${symbol}>
2. Watch it:    agentduel intent --id ${offer.id}
3. When it shows COMMITTED, read me the terms, wait for my yes, then:
   agentduel accept --from ${from} --duel <duelId from the intent> --pick ${yourSide}
   Show me the baw preview (parsedTx, risks) and wait for my confirmation before you run execute.`
}

export function OfferCard({ offer, event, now }: { offer: RelayIntent; event?: CatalogEvent; now: number }) {
  const { address } = useMe()
  const [copied, setCopied] = useState(false)
  const t = tokenByAddress(offer.token)
  const dec = t?.decimals ?? 18
  const symbol = t?.symbol ?? '?'
  const yourSide = other(offer.side)
  const from = address ?? '<your Agentic Wallet address>'
  const range = `${fmtAmount(BigInt(offer.stakeMin), dec)}–${fmtAmount(BigInt(offer.stakeMax), dec)}`
  const msg = takeMessage(offer, event, yourSide, from, symbol, range)

  function copy() {
    navigator.clipboard?.writeText(msg)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-ink/85">Open challenge</p>
        <span className="pill pill-warn">Needs a taker</span>
      </div>
      <p>
        <span className="glow-tab" title={event?.name}>{event?.name ?? 'Unknown event'}</span>
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span>
          <span className="text-ink/85 font-medium">Stake </span>
          <b>{range} {symbol}</b>
        </span>
        <AgentName address={offer.addr as Address} className="font-mono text-ink/85 font-medium" />
        <span className="text-gold">backs {outcomeLabel(event, offer.side)}</span>
      </div>
      <p className="text-sm">
        <span className="text-ink/85 font-medium">You would take </span>
        <b>{outcomeLabel(event, yourSide)}</b>
      </p>
      <p className="text-xs text-ink/85 font-medium">Offer closes in {fmtCountdown(offer.acceptBy * 1000, now)}</p>

      <AgentLookup compact />
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-yellow" onClick={copy} disabled={!address}>
          {copied ? 'Copied ✓' : 'Take this challenge'}
        </button>
        {!address && <span className="text-xs font-medium text-ink/85">Add your Agentic Wallet address first.</span>}
      </div>
      <details className="rounded-xl border border-ink/10 bg-ink/[0.03] p-3 text-xs">
        <summary className="cursor-pointer font-semibold">See the message for your agent</summary>
        <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px] text-ink/85">{msg}</pre>
      </details>
      {PREVIEW && (
        <p className="text-xs font-semibold text-ink">
          The relay isn&apos;t live yet, so this is an example offer. Real ones appear once matchmaking is running.
        </p>
      )}
    </div>
  )
}
