export type PlanId = 'free' | 'starter' | 'pro' | 'enterprise'

/**
 * Plans on sale: Free and Pro. 'starter' and 'enterprise' are still valid values of
 * organizations.plan (older subscriptions, manual deals) and keep their entitlements,
 * but are no longer offered. Names, prices and features live in i18n under plans.<id>.
 */
export interface PlanConfig {
  id: PlanId
  highlight: boolean
  ctaLink?: string // for non-checkout plans
}

export const PLANS: PlanConfig[] = [
  { id: 'free', highlight: false, ctaLink: '/signup' },
  { id: 'pro', highlight: true },
]

export const SALES_EMAIL = 'support@airwaybill.app'

export const PRICE_IDS: Partial<Record<PlanId, string>> = {
  pro: import.meta.env.VITE_PADDLE_PRICE_PRO,
}
