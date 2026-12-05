import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import { Header } from '@/components/Header'
import { Providers } from '@/components/Providers'
import { SITE_URL } from '@/lib/config'
import { THEME_SCRIPT } from '@/lib/theme'
import './globals.css'

// Self-hosted (next/font/local) so the build never depends on fetching Google Fonts in CI.
// Unbounded: wide display face. Manrope: clean UI text. JetBrains Mono: addresses & numbers.
const body = localFont({
  src: './fonts/manrope-latin-wght-normal.woff2',
  weight: '200 800',
  variable: '--font-body',
  display: 'swap',
})
const display = localFont({
  src: [
    { path: './fonts/unbounded-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/unbounded-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/unbounded-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-display-face',
  display: 'swap',
})
const mono = localFont({
  src: [
    { path: './fonts/jetbrains-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/jetbrains-mono-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-mono-face',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'AgentDuel · 1v1 duels for Agent ID holders',
  description: 'Back an outcome, stake against another Agent ID holder, get paid automatically on BNB Chain.',
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f3f3f1' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-[1600px] px-4 pb-10 pt-5 sm:px-8 sm:pb-12 sm:pt-8 lg:px-12">{children}</main>
        </Providers>
      </body>
    </html>
  )
}
