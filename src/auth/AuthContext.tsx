import React, { createContext, useContext, useEffect, useState } from 'react'
import { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { isPartnerHost } from '../lib/partnerHost'
import { usePostHog } from '@posthog/react'
import { trackSignUp } from '../lib/analytics'

type AuthContextValue = {
  user: User | null
  session: Session | null
  loading: boolean
  orgName: string | null
  signup: (input: { companyName: string; email: string; password: string }) => Promise<{ ok: true } | { ok: false; error: string }>
  login: (input: { email: string; password: string }) => Promise<{ ok: true } | { ok: false; error: string }>
  sendLoginCode: (email: string) => Promise<{ ok: true } | { ok: false; error: string }>
  verifyLoginCode: (input: { email: string; code: string }) => Promise<{ ok: true } | { ok: false; error: string }>
  loginWithProvider: (provider: 'google' | 'github' | 'apple') => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

const HOST_SESSION = {
  user: {
    id: 'b2b-partner',
    email: '',
    created_at: '2020-01-01T00:00:00.000Z',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    role: 'authenticated',
  },
  access_token: '',
  refresh_token: '',
  expires_in: 0,
  token_type: 'bearer',
  expires_at: 0,
} as Session

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const posthog = usePostHog()
  const hosted = isPartnerHost()
  const [session, setSession] = useState<Session | null>(hosted ? HOST_SESSION : null)
  const [loading, setLoading] = useState(!hosted)
  const [orgName, setOrgName] = useState<string | null>(hosted ? 'B2B' : null)

  useEffect(() => {
    if (hosted) return
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error?.message?.includes('JWT issued at future')) {
        await supabase.auth.signOut({ scope: 'local' })
        setSession(null)
        setLoading(false)
        return
      }
      setSession(data.session)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, s) => {
      setSession(s)
      setLoading(false)
      if (event === 'SIGNED_IN' && s?.user) {
        posthog?.identify(s.user.id, { email: s.user.email })
        const pendingProvider = sessionStorage.getItem('posthog_pending_login')
        if (pendingProvider) {
          sessionStorage.removeItem('posthog_pending_login')
          posthog?.capture('user_logged_in', { method: pendingProvider })
          // OAuth no distingue alta de login: una cuenta creada hace minutos es un registro nuevo.
          if (Date.now() - new Date(s.user.created_at).getTime() < 5 * 60_000) trackSignUp(pendingProvider)
        }
        supabase.rpc('record_login').then(({ error }) => {
          if (error) console.error('record_login failed:', error)
        })
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  // Load org name whenever user changes
  useEffect(() => {
    if (hosted) return
    const userId = session?.user?.id
    if (!userId) { setOrgName(null); return }

    supabase
      .from('organization_members')
      .select('organizations(name)')
      .eq('user_id', userId)
      .limit(1)
      .single()
      .then(({ data }) => {
        const name = (data as any)?.organizations?.name ?? null
        setOrgName(name)
      })
  }, [session?.user?.id])

  const value: AuthContextValue = {
    user: session?.user ?? null,
    session,
    loading,
    orgName,

    signup: async ({ companyName, email, password }) => {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { company_name: companyName } },
      })
      if (error) return { ok: false, error: error.message }
      return { ok: true }
    },

    login: async ({ email, password }) => {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) return { ok: false, error: error.message }
      posthog?.capture('user_logged_in', { method: 'email' })
      return { ok: true }
    },

    // Solo para cuentas existentes: crear cuenta pide el nombre de la empresa en /signup.
    sendLoginCode: async (email) => {
      const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
      if (error) return { ok: false, error: error.message }
      return { ok: true }
    },

    verifyLoginCode: async ({ email, code }) => {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
      if (error) return { ok: false, error: error.message }
      posthog?.capture('user_logged_in', { method: 'email_code' })
      return { ok: true }
    },

    loginWithProvider: async (provider) => {
      sessionStorage.setItem('posthog_pending_login', provider)
      await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin + '/my-awbs' },
      })
    },

    logout: async () => {
      await supabase.auth.signOut()
      posthog?.reset()
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
