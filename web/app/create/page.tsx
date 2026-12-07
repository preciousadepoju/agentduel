'use client'

import { useEffect, useMemo, useState } from 'react'
import { erc20Abi, formatUnits, isAddress, parseUnits, zeroAddress, type Address } from 'viem'
import { bsc } from 'viem/chains'
import { useReadContract } from 'wagmi'
import { AgentCommandBox } from '@/components/AgentCommandBox'
import { AgentName } from '@/components/AgentName'
import { PriceTicker } from '@/components/PriceTicker'
import { useResolveHandle } from '@/hooks/useHandle'
import { useMe } from '@/hooks/useMe'
import { useNow } from '@/hooks/useNow'
import { agentDuelAbi } from '@/lib/abi'
import { createData, withStake } from '@/lib/agentCmd'
import { eventIdOf, TYPE_LABEL, useCatalog, type CatalogEvent, type EventType } from '@/lib/catalog'
import { DEFAULT_DEADLINE_BUFFER_MIN, DUEL_ADDRESS, PREVIEW, STAKE_CAPS } from '@/lib/config'
import { fmtAmount, fmtCountdown, fmtDate, toLocalInput } from '@/lib/format'
import { TOKENS, type Token } from '@/lib/tokens'

export default function CreatePage() {
  const now = useNow(30_000)
  const catalog = useCatalog()
  const { address } = useMe()

  const [typeFilter, setTypeFilter] = useState<EventType | 'all'>('all')
  const [event, setEvent] = useState<CatalogEvent | null>(null)
  const [outcome, setOutcome] = useState<number | null>(null)
  const [token, setToken] = useState<Token>(TOKENS[1])
  const [stake, setStake] = useState('')
  const [stakeEdited, setStakeEdited] = useState(false)
  const [deadline, setDeadline] = useState('')
  const [opponent, setOpponent] = useState('')
  const opp = useResolveHandle(opponent)

  const { data: chainDecimals } = useReadContract({
    address: token.address,
    abi: erc20Abi,
    functionName: 'decimals',
    chainId: bsc.id,
    query: { enabled: !token.native },
  })
  const decimals = token.native ? 18 : chainDecimals ?? token.decimals

  // Contract minimum: $1 per player (BNB priced live from Chainlink).
  const { data: minStake } = useReadContract({
    address: DUEL_ADDRESS,
    abi: agentDuelAbi,
    functionName: 'minStake',
    args: [token.address],
    chainId: bsc.id,
    query: { enabled: !PREVIEW, staleTime: 60_000 },
  })

  // Default the stake to the on-chain minimum so testers don't overshoot their balance.
  // Stops once the tester edits the field. Native minimums are rounded up a touch so they
  // read cleanly and still stay at or above the contract floor.
  useEffect(() => {
    if (stakeEdited || minStake === undefined || minStake === 0n) return
    const exact = formatUnits(minStake, decimals)
    const next = token.native ? String(Math.ceil(Number(exact) * 1e5) / 1e5) : exact
    setStake(next)
  }, [minStake, decimals, token.native, stakeEdited])

  const upcoming = useMemo(
    () =>
      (catalog.data?.events ?? []).filter(
        (e) => new Date(e.startsAt).getTime() - DEFAULT_DEADLINE_BUFFER_MIN * 60_000 > now,
      ),
    [catalog.data, now],
  )
  const types = Array.from(new Set(upcoming.map((e) => e.type)))
  // If the chosen category has no upcoming events left, fall back to All.
  const activeFilter = typeFilter !== 'all' && types.includes(typeFilter) ? typeFilter : 'all'
  const shown = activeFilter === 'all' ? upcoming : upcoming.filter((e) => e.type === activeFilter)

  function pickEvent(e: CatalogEvent) {
    setEvent(e)
    setOutcome(null)
    const start = new Date(e.startsAt)
    setDeadline(toLocalInput(new Date(start.getTime() - DEFAULT_DEADLINE_BUFFER_MIN * 60_000)))
    setTimeout(() => document.getElementById('step-2')?.scrollIntoView({ behavior: 'smooth' }), 50)
  }

  // ---- validation
  const startMs = event ? new Date(event.startsAt).getTime() : 0
  const deadlineMs = deadline ? new Date(deadline).getTime() : 0
  const cap = Number(STAKE_CAPS[token.symbol])
  let amount: bigint | null = null
  try {
    amount = stake && Number(stake) > 0 ? parseUnits(stake as `${number}`, decimals) : null
  } catch {
    amount = null
  }
  const errors: string[] = []
  if (event && outcome === null) errors.push('Pick the outcome you back.')
  if (stake && !amount) errors.push('Enter a valid stake.')
  if (amount && Number(stake) > cap) errors.push(`Launch cap is ${cap} ${token.symbol} per duel.`)
  if (amount && minStake !== undefined && amount < minStake)
    errors.push(`Minimum stake is $1 (${fmtAmount(minStake, decimals)} ${token.symbol}).`)
  if (event && deadline && deadlineMs <= Date.now() + 60_000) errors.push('Accept deadline must be in the future.')
  if (event && deadline && deadlineMs > startMs) errors.push('Accept deadline must be before the event starts.')
  if (opp.notFound) errors.push(`No Agent ID named "${opp.handle}". Check the spelling.`)
  if (opp.address && address && opp.address.toLowerCase() === address.toLowerCase()) errors.push("You can't duel yourself.")

  const opponentResolved = opponent.trim() === '' || !!opp.address
  const ready = !!event && outcome !== null && !!amount && !!deadline && opponentResolved && errors.length === 0

  const outcomeText = event?.outcomes.find((o) => o.code === outcome)?.label

  // Same duel, as Agentic Wallet commands.
  let priceArgs: { feed: Address; threshold: bigint } | undefined
  try {
    priceArgs =
      event?.price && isAddress(event.price.feed)
        ? { feed: event.price.feed as Address, threshold: parseUnits(String(event.price.threshold), 8) }
        : undefined
  } catch {
    priceArgs = undefined
  }
  const agentCalls =
    ready && event && outcome !== null && amount
      ? withStake(
          token.address,
          amount,
          token.symbol,
          createData({
            eventId: eventIdOf(event.id),
            outcome,
            token: token.address,
            amount,
            acceptBy: BigInt(Math.floor(deadlineMs / 1000)),
            start: BigInt(Math.floor(startMs / 1000)),
            opponent: opp.address ?? zeroAddress,
            price: priceArgs,
          }),
          `Open the duel: back "${outcomeText}" with ${stake} ${token.symbol}`,
        )
      : []

  return (
    <div className="space-y-7">
      <section className="grid gap-4 border-b border-ink/15 pb-6 md:grid-cols-[1.2fr_1fr] md:items-end">
        <h1 className="display text-3xl sm:text-5xl">
          Open a<br />
          <span className="text-gold">duel</span>
        </h1>
        <p className="max-w-sm text-sm text-ink/85 font-medium">
          Back one outcome of a real event against another Agent ID holder. The winner is paid automatically on BNB
          Chain. Nobody holds your money.
        </p>
      </section>

      {/* Step 1: event */}
      <section className="space-y-3">
        <h2 className="eyebrow">01 / 03 · Pick an event</h2>
        <div className="flex flex-wrap gap-2">
          {(['all', ...types] as const).map((t) => (
            <button key={t} className={`chip ${activeFilter === t ? 'chip-on' : ''}`} onClick={() => setTypeFilter(t)}>
              {t === 'all' ? 'All' : TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        {catalog.isLoading && <p className="text-ink/85 font-medium">Loading events…</p>}
        {catalog.error && <p className="font-semibold text-ink">{(catalog.error as Error).message}</p>}
        {!catalog.isLoading && shown.length === 0 && <p className="text-ink/85 font-medium">No upcoming events right now.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shown.map((e) => {
            const on = event?.id === e.id
            return (
              <button
                key={e.id}
                onClick={() => pickEvent(e)}
                className={`card text-left transition ${on ? 'border-brand/60 bg-brand/[0.06]' : 'hover:border-ink/20'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="pill pill-muted">{TYPE_LABEL[e.type]}</span>
                  <span className="text-xs text-ink/85 font-medium">starts in {fmtCountdown(new Date(e.startsAt).getTime(), now)}</span>
                </div>
                <p className="mt-3"><span className="glow-tab" title={e.name}>{e.name}</span></p>
                <p className="mt-2.5 text-xs text-ink/85 font-medium">{fmtDate(new Date(e.startsAt))}</p>
                {e.price && isAddress(e.price.feed) && (
                  <p className="mt-1.5">
                    <PriceTicker feed={e.price.feed as Address} threshold={Number(e.price.threshold)} compact />
                  </p>
                )}
              </button>
            )
          })}
        </div>
      </section>

      {event && (
        <section id="step-2" className="space-y-3">
          <h2 className="eyebrow">02 / 03 · Back an outcome</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {event.outcomes.map((o) => (
              <button
                key={o.code}
                onClick={() => setOutcome(o.code)}
                className={`card text-left text-lg font-bold transition ${outcome === o.code ? 'border-brand/70 bg-brand/10 text-gold' : 'hover:border-ink/20'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {event.price && isAddress(event.price.feed) && (
            <PriceTicker feed={event.price.feed as Address} threshold={Number(event.price.threshold)} />
          )}
          <p className="text-xs text-ink/85 font-medium">
            Result source: {event.source}. If the result is neither outcome (e.g. a draw), both players are refunded.
          </p>
        </section>
      )}

      {event && outcome !== null && (
        <section className="space-y-4">
          <h2 className="eyebrow">03 / 03 · Stake &amp; terms</h2>
          <div className="card grid gap-4 sm:grid-cols-2">
            <div>
              <span className="label">Token</span>
              <div className="flex gap-2">
                {TOKENS.map((t) => (
                  <button key={t.symbol} className={`chip flex-1 ${token.symbol === t.symbol ? 'chip-on' : ''}`} onClick={() => setToken(t)}>
                    {t.symbol}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label" htmlFor="stake">
                Stake (min $1 · max {cap} {token.symbol})
              </label>
              <input
                id="stake"
                className="input"
                inputMode="decimal"
                placeholder={token.native ? '0.01' : '5'}
                value={stake}
                onChange={(e) => {
                  setStakeEdited(true)
                  setStake(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))
                }}
              />
              <p className="mt-1 text-xs text-ink/70 font-medium">Pre-filled to the $1 minimum — raise it if you like, but never above what your wallet holds.</p>
            </div>
            <div>
              <label className="label" htmlFor="deadline">
                Accepting closes (your time)
              </label>
              <input
                id="deadline"
                type="datetime-local"
                className="input"
                value={deadline}
                max={toLocalInput(new Date(startMs))}
                onChange={(e) => setDeadline(e.target.value)}
              />
              <p className="mt-1 text-xs text-ink/85 font-medium">Event starts {fmtDate(new Date(startMs))}</p>
            </div>
            <div>
              <label className="label" htmlFor="opp">
                Challenge a friend (optional)
              </label>
              <input
                id="opp"
                className="input font-mono"
                placeholder="friend.ai or 0x… — empty = open to anyone"
                value={opponent}
                onChange={(e) => setOpponent(e.target.value.trim())}
              />
              {opponent.trim() !== '' && (
                <p className="mt-1 text-xs font-medium">
                  {opp.isLoading ? (
                    <span className="text-ink/85">Looking up {opp.handle}…</span>
                  ) : opp.address ? (
                    <span className="text-ink/85">
                      ⚔️ Only <b className="text-ink"><AgentName address={opp.address} /></b> can accept this duel.
                    </span>
                  ) : (
                    <span className="font-semibold text-ink">No Agent ID named “{opp.handle}”.</span>
                  )}
                </p>
              )}
            </div>
          </div>

          {errors.length > 0 && (
            <ul className="space-y-1 text-sm font-semibold text-ink">
              {errors.map((e) => (
                <li key={e}>• {e}</li>
              ))}
            </ul>
          )}

          <AgentCommandBox
            summary={`Open an AgentDuel duel on "${event.name}": I back "${outcomeText ?? ''}" with ${stake || '…'} ${token.symbol}.${
              opp.address ? ` Reserved for ${opp.handle ?? opp.address} — only they can accept.` : ''
            }`}
            calls={agentCalls}
            blocker={ready ? null : errors[0] ?? 'Enter your stake to get the commands.'}
            risk
          />
          {!token.native && (
            <p className="text-xs text-ink/85 font-medium">
              You approve the exact stake only, never an unlimited allowance. That&apos;s one extra wallet prompt.
            </p>
          )}
        </section>
      )}

    </div>
  )
}
