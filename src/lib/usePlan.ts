import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { isPartnerHost } from './partnerHost'
import { useAuth } from '../auth/AuthContext'

export type Plan = 'free' | 'starter' | 'pro' | 'enterprise'

export interface PlanInfo {
  plan: Plan
  orgId: string | null
  /** Starter: documents charged this month. Free: number of document types already used. */
  docsUsedThisMonth: number
  /** Per document type on Free (1), per month on Starter; null = unlimited. */
  docLimit: number | null
  /** Units of docLimit already spent by a document of this type (its docType). */
  docsUsedFor: (kind: string) => number
  canDownloadKind: (kind: string) => boolean
  loading: boolean
  refreshUsage: () => Promise<void>
}

// One document of each type, lifetime. Keep in step with plan_limit_reached() in
// supabase/migration_free_one_per_type.sql.
export const FREE_DOCS_PER_TYPE = 1
// Per calendar month. Keep in step with starter_doc_limit() in supabase/migration_starter_monthly_limit.sql.
export const STARTER_DOC_LIMIT = 15

const LIMITS: Record<Plan, number | null> = {
  free:       FREE_DOCS_PER_TYPE,
  starter:    STARTER_DOC_LIMIT,
  pro:        null,
  enterprise: null,
}

// Cuentas internas de B2B: sin límite de gratuidad, sea cual sea el plan de su organización.
const UNLIMITED_EMAIL_DOMAINS = ['b2bx.cl']

function hasUnlimitedEmail(email: string | undefined): boolean {
  const domain = email?.split('@')[1]?.toLowerCase()
  return !!domain && UNLIMITED_EMAIL_DOMAINS.includes(domain)
}

export function usePlan(): PlanInfo {
  const { user } = useAuth()
  const hosted = isPartnerHost()
  const [plan, setPlan]   = useState<Plan>(hosted ? 'enterprise' : 'free')
  const [orgId, setOrgId] = useState<string | null>(hosted ? 'partner' : null)
  const [used, setUsed]   = useState(0)
  const [usedKinds, setUsedKinds] = useState<string[]>([])
  const [loading, setLoading] = useState(!hosted)

  async function loadUsage(id: string, p: Plan) {
    if (p === 'free') {
      const { data: docs } = await supabase
        .from('awb_documents')
        .select('kind:data->>docType')
        .eq('organization_id', id)
        .not('download_counted_at', 'is', null)
      // AWBs saved before docType existed carry none, as doc_kind() assumes in SQL.
      setUsedKinds([...new Set((docs ?? []).map((d: any) => d.kind ?? 'awb'))])
      return
    }
    let query = supabase
      .from('awb_usage')
      .select('count')
      .eq('organization_id', id)
    if (p === 'starter') query = query.eq('month', new Date().toISOString().slice(0, 7))
    const { data: usage } = await query

    setUsed((usage ?? []).reduce((n, r) => n + (r.count ?? 0), 0))
  }

  useEffect(() => {
    if (hosted) return
    if (!user) { setLoading(false); return }

    async function load() {
      setLoading(true)
      // Get org + plan
      const { data: membership } = await supabase
        .from('organization_members')
        .select('organization_id, organizations(plan)')
        .eq('user_id', user!.id)
        .limit(1)
        .single()

      if (!membership) { setLoading(false); return }

      const id   = membership.organization_id
      const p: Plan = hasUnlimitedEmail(user!.email) ? 'enterprise' : (membership.organizations as any)?.plan ?? 'free'
      setOrgId(id)
      setPlan(p)

      await loadUsage(id, p)
      setLoading(false)
    }

    load()
  }, [user?.id])

  const limit = LIMITS[plan]
  const docsUsedFor = (kind: string) => plan === 'free' ? (usedKinds.includes(kind) ? 1 : 0) : used
  const canDownloadKind = (kind: string) => limit === null || docsUsedFor(kind) < limit
  const refreshUsage = async () => {
    if (orgId) await loadUsage(orgId, plan)
  }

  return {
    plan,
    orgId,
    docsUsedThisMonth: plan === 'free' ? usedKinds.length : limit === null ? used : Math.min(used, limit),
    docLimit: limit,
    docsUsedFor,
    canDownloadKind,
    loading,
    refreshUsage,
  }
}
