export type PlanId = 'free' | 'starter' | 'pro' | 'enterprise'

/**
 * Plans on sale: Free, Starter and Pro. 'enterprise' is still a valid value of
 * organizations.plan (manual deals) and keeps its entitlements, but is not offered. Names, prices and features live in i18n under plans.<id>.
 */
export interface PlanConfig {
  id: PlanId
  highlight: boolean
  ctaLink?: string // for non-checkout plans
}

export const PLANS: PlanConfig[] = [
  { id: 'free', highlight: false, ctaLink: '/signup' },
  { id: 'starter', highlight: true },
  { id: 'pro', highlight: false },
]

export const SALES_EMAIL = 'support@airwaybill.app'

export const PRICE_IDS: Partial<Record<PlanId, string>> = {
  starter: import.meta.env.VITE_PADDLE_PRICE_STARTER,
  pro: import.meta.env.VITE_PADDLE_PRICE_PRO,
}
