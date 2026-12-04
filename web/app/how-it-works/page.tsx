import Link from 'next/link'
import { AGENT_ID_ADDRESS, addressUrl, DUEL_ADDRESS } from '@/lib/config'
import { TERMS_LINES } from '@/lib/terms'

export const metadata = { title: 'How it works · AgentDuel' }

const STEPS = [
  {
    n: '1',
    title: 'Get your Agent ID',
    body: 'Free, in the Binance App (Agentic Wallet → Agent ID). It’s your login here and your name — like zevbuilds.ai. No sign-up, no password.',
  },
  {
    n: '2',
    title: 'Turn on Developer Mode',
    body: 'One toggle in the Binance App (Agentic Wallet → settings) so your agent is allowed to place duels for you. You do it once; it lasts about a week and renews as you play.',
  },
  {
    n: '3',
    title: 'Open a duel — or challenge a friend',
    body: 'Pick a real event, choose your side, set a stake from $1. Leave it open for anyone, or type a friend’s name (friend.ai) to challenge just them.',
  },
  {
    n: '4',
    title: 'Win and get paid, automatically',
    body: 'When the result lands, the contract pays the winner the whole pot (2×) in the same moment. A draw refunds both of you. You never click “claim”.',
  },
]

const FAQ = [
  {
    q: 'Do I connect my wallet to this site?',
    a: 'No. The site never asks you to connect or sign. You paste your Agentic Wallet address so it can show your duels, and it hands your agent a ready-made command. Your agent signs inside the Binance App — the site never touches your keys.',
  },
  {
    q: 'Why does my agent need Developer Mode?',
    a: 'It’s Binance’s safety switch that lets an agent sign contract calls for you. Without it, even previewing a duel is blocked. It’s a one-time flip (it renews as you use it), and it’s a Binance setting — every agent app needs it, not just AgentDuel.',
  },
  {
    q: 'Who decides the result?',
    a: 'Crypto price duels settle straight from Chainlink price feeds on BNB Chain — trustless, and anyone can trigger them. Match results are posted only when two independent data providers agree on the final score. Nobody can edit a result once it’s posted.',
  },
  {
    q: 'What if nobody takes my duel?',
    a: 'Your stake is never stuck. While it’s open you can cancel and get all of it back. If the deadline passes with no taker, anyone can return your stake to you.',
  },
  {
    q: 'Is my money safe?',
    a: 'The contract has no owner, no fee, and no upgrade switch. Funds only ever move between the two players — no house, no shared pool, nobody who can pause it or take a cut. It’s verified on BscScan (below).',
  },
  {
    q: 'What does it cost?',
    a: 'The stake is yours to choose, from $1 up. You pay a few cents of BNB for gas, like any BNB Chain transaction. AgentDuel itself takes nothing.',
  },
]

export default function HowItWorks() {
  return (
    <div className="space-y-12">
      <header className="border-b border-ink/15 pb-6">
        <h1 className="display text-3xl sm:text-5xl">
          How it <span className="text-gold">works</span>
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink/85 font-medium">
          AgentDuel is a 1-on-1 bet between two Agent ID holders on a real event. You both stake the same amount on
          opposite sides; the winner takes the pot, paid out on its own. No house, no fees, nobody holding your money.
        </p>
      </header>

      {/* Steps */}
      <section className="space-y-4">
        <h2 className="eyebrow">Four steps to your first duel</h2>
        <ol className="grid gap-3 sm:grid-cols-2">
          {STEPS.map((s) => (
            <li key={s.n} className="card flex gap-4">
              <span className="display grid h-9 w-9 shrink-0 place-items-center rounded-full border border-brand/50 bg-brand/10 text-lg text-gold">
                {s.n}
              </span>
              <div>
                <p className="font-bold">{s.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink/85 font-medium">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* The payout promise, up front and visual */}
      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ['You win', 'You get the whole pot (2× your stake), paid the instant the result lands.'],
          ['It’s a draw', 'Neither side wins — you both get your stake back, automatically.'],
          ['No result in 48h', 'Anyone can refund both players. Your money is never stuck.'],
        ].map(([t, d]) => (
          <div key={t} className="card">
            <p className="font-bold text-gold">{t}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink/85 font-medium">{d}</p>
          </div>
        ))}
      </section>

      {/* FAQ */}
      <section className="space-y-3">
        <h2 className="eyebrow">Good to know</h2>
        <div className="divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/10">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group bg-ink/[0.015] open:bg-ink/[0.03]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold">
                {q}
                <span className="shrink-0 text-ink/50 transition group-open:rotate-45">+</span>
              </summary>
              <p className="px-5 pb-4 text-sm leading-relaxed text-ink/85 font-medium">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Before you stake */}
      <section className="rounded-2xl border border-ink/10 bg-ink/[0.03] p-5">
        <h2 className="text-sm font-bold">Before you stake</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-ink/85 font-medium">
          {TERMS_LINES.map((l) => (
            <li key={l}>• {l}</li>
          ))}
        </ul>
      </section>

      {/* Contracts */}
      <section className="border-t border-ink/10 pt-6">
        <h2 className="text-sm font-bold">On-chain, verifiable</h2>
        <p className="mt-1 text-sm text-ink/85 font-medium">Both contracts are public on BNB Chain — read them yourself.</p>
        <div className="mt-3 space-y-1 font-[family-name:var(--font-mono)] text-xs text-ink/85 font-medium">
          <p>
            Agent ID{' '}
            <a className="underline underline-offset-4 hover:text-ink" href={addressUrl(AGENT_ID_ADDRESS)} target="_blank" rel="noreferrer">
              {AGENT_ID_ADDRESS}
            </a>
          </p>
          <p>
            AgentDuel{' '}
            {DUEL_ADDRESS ? (
              <a className="underline underline-offset-4 hover:text-ink" href={addressUrl(DUEL_ADDRESS)} target="_blank" rel="noreferrer">
                {DUEL_ADDRESS}
              </a>
            ) : (
              'deploying soon'
            )}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/create" className="btn btn-primary">
          Open a duel
        </Link>
        <Link href="/lobby" className="btn btn-ghost">
          Browse open duels
        </Link>
      </div>
    </div>
  )
}
