'use client'

import { useMe } from '@/hooks/useMe'

/** Header badge: shows the Agent ID status of the pasted Agentic Wallet address, if any. */
export function AgentIdBadge() {
  const { address, isLoading, hasAgentId, error } = useMe()
  if (!address) return null
  if (isLoading) return <span className="pill pill-muted">Checking Agent ID…</span>
  if (error && !hasAgentId) return <span className="pill pill-muted">Agent ID check failed</span>
  return hasAgentId ? (
    <span className="pill pill-ok">● Agent ID verified</span>
  ) : (
    <span className="pill pill-bad">No Agent ID on this address</span>
  )
}
