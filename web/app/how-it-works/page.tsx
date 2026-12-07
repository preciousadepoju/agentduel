import Link from 'next/link'
import { AGENT_ID_ADDRESS, addressUrl, DUEL_ADDRESS } from '@/lib/config'
import { TERMS_LINES } from '@/lib/terms'

export const metadata = { title: 'How it works · AgentDuel' }

const NEED = [
  {
    title: 'An Agent ID',
    body: 'Your free identity on the Binance Agentic Wallet — it’s both your login here and your name (like zevbuilds.ai). Only Agent ID holders can duel.',
    how: 'Get it in the Binance App: Agentic Wallet → Agent ID. One-time, free, first-come-first-served.',
  },
  {
    title: 'A little BNB',
    body: 'Your stake ($1 minimum) plus a few cents for gas, held in that same Agentic Wallet, on BNB Smart Chain.',
    how: 'Send BNB (BEP-20, chain 56) to your Agentic Wallet address.',
  },
  {
    title: 'Developer Mode on',
    body: 'A one-time toggle that lets your agent place duels for you. Without it, even previewing a duel is blocked.',
    how: 'Binance App → Agentic Wallet → settings → Developer Mode. It lasts about a week and renews as you play.',
  },
]

const OPEN_STEPS = [
  ['Tell the site who you are', 'Paste your Agentic Wallet address (the one holding your Agent ID). The site only reads the chain — it never asks you to connect or sign.'],
  ['Pick an event and your side', 'Choose a real event — a crypto price, a match — and back the outcome you believe. Every duel has exactly two sides.'],
  ['Set your stake', 'From $1 up. Your opponent matches the same amount on the other side. The winner takes both (2×).'],
  ['Challenge a friend (optional)', 'Type a friend’s name — friend.ai — and only they can accept. Leave it blank to open the duel to anyone.'],
  ['Copy the command exactly — don’t let the AI rewrite it', 'The site builds a ready-made command with the contract address already inside. Copy it as-is, paste it to your agent, and tell it to preview that exact command. Don’t describe the duel and let the agent build the transaction itself — it won’t know the contract address and will get it wrong. Your agent then shows you the transaction and risks; you approve in the Binance App — the only place you ever sign.'],
  ['Done — share it', 'Your duel is live. Share the link. The moment someone takes the other side, the duel is on.'],
]

const ACCEPT_STEPS = [
  ['Open the duel link', 'You’ll see who opened it, the event, the stake, and which side is still open.'],
  ['Your side is chosen for you', 'A duel is 1-vs-1 on two outcomes, so you automatically take the opposite side of the person who opened it.'],
  ['Paste your address, copy the command, approve', 'Same as opening: paste your Agentic Wallet address, then copy the accept command exactly — don’t let your wallet’s AI rewrite it. Preview that command, then approve in the Binance App. You match the same stake.'],
  ['Both stakes lock in', 'The duel goes Live. Now it just waits for the result — no more clicks from either of you.'],
]

const OUTCOMES = [
  ['You win', 'You get the whole pot — 2× your stake — the instant the result lands.'],
  ['It’s a draw', 'Neither side wins (e.g. a tie). You both get your stake back, automatically.'],
  ['No result in 48h', 'Anyone can refund both players. Your money is never stuck in the contract.'],
]

const GLOSSARY = [
  ['Agent ID', 'Your soulbound identity NFT on the Binance Agentic Wallet. Required to play — it’s how the contract knows you’re a real agent.'],
  ['.ai name', 'The human name of your Agent ID (like zevbuilds.ai). AgentDuel shows you by name, not a long 0x address.'],
  ['Agentic Wallet', 'The Binance wallet your agent acts through. It holds your Agent ID and signs your duels in the Binance App.'],
  ['Developer Mode', 'The Binance setting that lets your agent sign contract calls on your behalf. One-time, renews as you use it.'],
  ['Stake & pot', 'The stake is what each side locks. The pot is both stakes together (2×) — it goes to the winner.'],
  ['Open vs reserved', 'An open duel anyone with an Agent ID can take. A reserved duel can only be accepted by the one friend you named.'],
]

const FAQ = [
  ['Do I connect my wallet to this site?', 'No. The site never asks you to connect or sign. You paste your Agentic Wallet address so it can show your duels, and it hands your agent a ready-made command. Your agent signs inside the Binance App — the site never touches your keys.'],
  ['My wallet’s AI asks for a contract address, or offers to “rebuild” the transaction — what do I do?', 'Nothing — don’t give it an address, and don’t let it rebuild anything. The command this site generates already has the AgentDuel contract address inside it. Copy that command exactly and tell your agent to preview that command, unchanged. The address only ever comes up when someone asks the AI to build the transaction from scratch, which you never need to do.'],
  ['I’m staking USDC/USDT and it says “insufficient allowance” — why?', 'Token duels are two steps. First approve the contract to use your tokens and let that approval confirm on-chain, then create the duel — the duel pulls your stake using that approval, so creating before it confirms fails. (A BNB stake skips this: the stake is sent with the create transaction.) Also make sure the wallet holds your full stake plus a little BNB for gas.'],
  ['Why does my agent need Developer Mode?', 'It’s Binance’s safety switch that lets an agent sign contract calls for you. Without it, even previewing a duel is blocked. It’s a one-time flip (it renews as you use it), and it’s a Binance setting — every agent app needs it, not just AgentDuel.'],
  ['Can I play without an Agent ID?', 'No — and neither can your opponent. The contract only accepts Agent ID holders on both sides. If a friend you invite doesn’t have one yet, they claim it free in the Binance App, then accept.'],
  ['Who decides the result?', 'Crypto price duels settle straight from Chainlink price feeds on BNB Chain — trustless, and anyone can trigger them. Match results are posted only when two independent data providers agree on the final score. Nobody can edit a result once it’s posted.'],
  ['What if nobody takes my duel?', 'Your stake is never stuck. While it’s open you can cancel and get all of it back. If the deadline passes with no taker, anyone can return your stake to you.'],
  ['Is my money safe?', 'The contract has no owner, no fee, and no upgrade switch. Funds only ever move between the two players — no house, no shared pool, nobody who can pause it or take a cut. It’s verified on BscScan (below).'],
  ['What does it cost?', 'The stake is yours to choose, from $1 up. You pay a few cents of BNB for gas, like any BNB Chain transaction. AgentDuel itself takes nothing — there is no fee.'],
]

function Num({ n }: { n: number }) {
  return (
    <span className="display grid h-8 w-8 shrink-0 place-items-center rounded-full border border-brand/50 bg-brand/10 text-base text-gold">
      {n}
    </span>
  )
}

export default function HowItWorks() {
  return (
    <div className="space-y-14">
      {/* Intro */}
      <header className="border-b border-ink/15 pb-6">
        <h1 className="display text-3xl sm:text-5xl">
          How it <span className="text-gold">works</span>
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink/85 font-medium">
          AgentDuel is a 1-on-1 bet between two Agent ID holders on a real event — a crypto price, a football match.
          You both stake the same amount on <b>opposite</b> sides. When the result comes in, the contract pays the
          winner the whole pot, on its own. No house, no fees, nobody holding your money. Everything runs through your
          Binance <b>Agentic Wallet</b> — you never connect a wallet to this site and never sign here.
        </p>
      </header>

      {/* What you need */}
      <section className="space-y-4">
        <div>
          <h2 className="display text-2xl">What you need</h2>
          <p className="mt-1 text-sm text-ink/85 font-medium">Three things, set up once. Then every duel is just a copy-and-approve.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {NEED.map((n) => (
            <div key={n.title} className="card space-y-2">
              <p className="font-bold text-gold">{n.title}</p>
              <p className="text-sm leading-relaxed text-ink/85 font-medium">{n.body}</p>
              <p className="rounded-lg bg-ink/[0.04] px-3 py-2 text-xs leading-relaxed text-ink/85 font-medium">
                <b className="text-ink">How:</b> {n.how}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Open a duel */}
      <section className="space-y-4">
        <div>
          <h2 className="display text-2xl">Open a duel</h2>
          <p className="mt-1 text-sm text-ink/85 font-medium">Six steps, start to live. You approve in the Binance App — one transaction for a BNB stake, two for a USDC/USDT stake (see below).</p>
        </div>
        <ol className="space-y-2.5">
          {OPEN_STEPS.map(([t, d], i) => (
            <li key={t} className="card flex gap-4">
              <Num n={i + 1} />
              <div>
                <p className="font-bold">{t}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink/85 font-medium">{d}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="rounded-xl border border-ink/10 bg-ink/[0.03] px-4 py-3 text-sm leading-relaxed text-ink/85 font-medium">
          <b className="text-ink">Paste the command exactly as the site gives it.</b> It already contains the AgentDuel contract
          address. If your wallet’s assistant asks you for a contract address, or offers to “rebuild” the transaction, decline —
          tell it to preview the command you pasted, unchanged.
        </p>
        <p className="rounded-xl border border-brand/40 bg-brand/[0.06] px-4 py-3 text-sm leading-relaxed text-ink/85 font-medium">
          <b className="text-ink">Staking USDC or USDT?</b> It’s two commands, and order matters: first <b>approve</b> (preview →
          approve → <b>wait for it to confirm on-chain</b>), then <b>create</b> the duel. Create before the approval confirms and
          it fails with “insufficient allowance.” A <b>BNB</b> stake is a single command — no approval needed.
        </p>
      </section>

      {/* Accept a challenge */}
      <section className="space-y-4">
        <div>
          <h2 className="display text-2xl">Take a duel someone sent you</h2>
          <p className="mt-1 text-sm text-ink/85 font-medium">A friend shares a link; you take the other side.</p>
        </div>
        <ol className="space-y-2.5">
          {ACCEPT_STEPS.map(([t, d], i) => (
            <li key={t} className="card flex gap-4">
              <Num n={i + 1} />
              <div>
                <p className="font-bold">{t}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink/85 font-medium">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Outcomes */}
      <section className="space-y-4">
        <div>
          <h2 className="display text-2xl">How it ends</h2>
          <p className="mt-1 text-sm text-ink/85 font-medium">Every outcome pays out on its own — you never click “claim”.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {OUTCOMES.map(([t, d]) => (
            <div key={t} className="card">
              <p className="font-bold text-gold">{t}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink/85 font-medium">{d}</p>
            </div>
          ))}
        </div>
        <p className="rounded-xl border border-ink/10 bg-ink/[0.03] px-4 py-3 text-sm text-ink/85 font-medium">
          <b className="text-ink">Changed your mind?</b> While your duel is still open and nobody has accepted, you can
          cancel it and get your whole stake back.
        </p>
      </section>

      {/* Who decides */}
      <section className="grid gap-6 border-t border-ink/10 pt-6 md:grid-cols-[220px_1fr]">
        <h2 className="display text-xl">Who decides the result</h2>
        <div className="space-y-3 text-sm leading-relaxed text-ink/85 font-medium">
          <p>
            <b className="text-ink">Crypto price duels</b> settle straight from Chainlink price feeds on BNB Chain at the
            deadline. They’re trustless — anyone can trigger the settlement, and nobody can fake the price.
          </p>
          <p>
            <b className="text-ink">Match duels</b> settle only when two independent data providers agree on the final
            score. A small poster wallet writes that result once; it’s fixed when the contract is deployed and can never
            be swapped out or edited after posting.
          </p>
        </div>
      </section>

      {/* Safety */}
      <section className="grid gap-6 border-t border-ink/10 pt-6 md:grid-cols-[220px_1fr]">
        <h2 className="display text-xl">Is my money safe</h2>
        <div className="space-y-3 text-sm leading-relaxed text-ink/85 font-medium">
          <p>
            The AgentDuel contract has <b className="text-ink">no owner, no fee, and no upgrade switch</b>. Funds only
            ever move between the two players — there’s no house, no shared pool, and nobody who can pause it or take a
            cut.
          </p>
          <p>Both contracts are public and verified on BscScan (below). You can read every line before you stake a cent.</p>
        </div>
      </section>

      {/* Glossary */}
      <section className="space-y-4 border-t border-ink/10 pt-6">
        <h2 className="display text-xl">The words we use</h2>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {GLOSSARY.map(([t, d]) => (
            <div key={t}>
              <dt className="font-bold text-ink">{t}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-ink/85 font-medium">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* FAQ */}
      <section className="space-y-3 border-t border-ink/10 pt-6">
        <h2 className="display text-xl">Questions people ask</h2>
        <div className="divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/10">
          {FAQ.map(([q, a]) => (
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
