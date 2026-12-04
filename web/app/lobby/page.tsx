'use client'

import Link from 'next/link'
import { useState } from 'react'
import { DuelCard } from '@/components/DuelCard'
import { OfferCard } from '@/components/OfferCard'
import { useAllDuels } from '@/hooks/useDuels'
import { useNow } from '@/hooks/useNow'
import { useOpenOffers } from '@/hooks/useOffers'
import { TYPE_LABEL, useEventLookup, type EventType } from '@/lib/catalog'
import { DuelStatus, isOpenSeat } from '@/lib/duel'
import { errMsg } from '@/lib/format'

type Tab = 'open' | 'live' | 'done' | 'challenges'

export default function LobbyPage() {
  const now = useNow(5000)
  const nowSec = Math.floor(now / 1000)
  const duels = useAllDuels()
  const offers = useOpenOffers()
  const lookup = useEventLookup()
  const [tab, setTab] = useState<Tab>('open')
  const [type, setType] = useState<EventType | 'all'>('all')

  const byType = <T,>(items: T[], eventIdOf: (x: T) => string | undefined) =>
    type === 'all' ? items : items.filter((x) => lookup.byEventId(eventIdOf(x))?.type === type)

  const all = (duels.data ?? []).slice().reverse() // newest first
  const duelList = byType(
    all.filter((d) => {
      if (tab === 'open') return d.status === DuelStatus.Open && isOpenSeat(d) && d.acceptDeadline > nowSec
      if (tab === 'live') return d.status === DuelStatus.Live
      if (tab === 'done') return d.status === DuelStatus.Paid || d.status === DuelStatus.Refunded
      return false
    }),
    (d) => d.eventId,
  )
  const offerList = byType(
    (offers.data ?? []).filter((o) => o.acceptBy > nowSec),
    (o) => o.market,
  )

  const onChallenges = tab === 'challenges'
  const loading = onChallenges ? offers.isLoading : duels.isLoading
  const error = onChallenges ? offers.error : duels.error
  const empty = onChallenges ? offerList.length === 0 : duelList.length === 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-4xl sm:text-5xl">Lobby</h1>
          <p className="mt-1 text-ink/85 font-medium">Open duels and challenges anyone with an Agent ID can take.</p>
        </div>
        <Link href="/create" className="btn btn-primary">
          Open a duel
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['open', 'Open'],
            ['live', 'Live'],
            ['done', 'Settled'],
            ['challenges', 'Challenges'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={`chip ${tab === k ? 'chip-on' : ''}`} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
        <span className="mx-1 w-px bg-ink/10" />
        {(['all', 'crypto', 'football', 'esports', 'macro'] as const).map((t) => (
          <button key={t} className={`chip ${type === t ? 'chip-on' : ''}`} onClick={() => setType(t)}>
            {t === 'all' ? 'All' : TYPE_LABEL[t]}
          </button>
        ))}
      </div>

      {onChallenges && (
        <p className="text-sm text-ink/85 font-medium">
          Someone is looking for an opponent on the other side. Take one and your agent completes the duel — you approve the stake in the Binance App.
        </p>
      )}

      {loading && <p className="text-ink/85 font-medium">Loading…</p>}
      {error && <p className="font-semibold text-ink">{errMsg(error)}</p>}
      {!loading && empty && (
        <div className="card text-center text-ink/85 font-medium">
          {onChallenges ? (
            'No open challenges right now. Open a duel or post an offer from your agent with `agentduel offer`.'
          ) : (
            <>
              Nothing here yet.{' '}
              <Link href="/create" className="underline">
                Open the first one
              </Link>
              .
            </>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {onChallenges
          ? offerList.map((o) => <OfferCard key={o.id} offer={o} event={lookup.byEventId(o.market)} now={now} />)
          : duelList.map((d) => <DuelCard key={d.id.toString()} duel={d} event={lookup.byEventId(d.eventId)} now={now} />)}
      </div>
    </div>
  )
}
