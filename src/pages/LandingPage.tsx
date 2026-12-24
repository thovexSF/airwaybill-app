import React from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { PLANS, SALES_EMAIL } from '../data/plans'
import { STARTER_DOC_LIMIT } from '../lib/usePlan'
import { DOC_CATEGORIES, DOC_TYPES } from '../lib/docTypes'
import './LandingPage.css'
import { LangSwitcher } from '../components/LangSwitcher'

type Feature = { icon: string; title: string; desc: string }
type Step = { num: string; title: string; desc: string }

export function LandingPage() {
  const { t } = useTranslation()
  const { user, orgName, logout } = useAuth()
  const tryPath = user ? '/my-awbs' : '/demo'
  const features = t('landing.featureList', { returnObjects: true }) as Feature[]
  const steps = t('landing.stepList', { returnObjects: true }) as Step[]

  return (
    <div className="lp">

      {/* ── NAV ── */}
      <nav className="lp-nav">
        <div className="lp-nav-inner">
          <div className="lp-logo">✈ AIRWAYBILL <span>APP</span></div>
          <div className="lp-nav-links">
            <a href="#features">{t('landing.nav.features')}</a>
            <a href="#pricing">{t('landing.nav.pricing')}</a>
            <a href="#how">{t('landing.nav.howItWorks')}</a>
          </div>
          <div className="lp-nav-actions">
            {user ? (
              <>
                <Link to="/my-awbs" className="lp-btn-primary">{t('landing.nav.goToApp')}</Link>
                <span style={{ fontSize: 13, color: '#555' }}>{orgName ?? user.email}</span>
                <button onClick={logout} style={{ background: 'none', border: 'none', fontSize: 13, color: '#333', fontWeight: 700, cursor: 'pointer', padding: '6px 0' }}>{t('common.signOut')}</button>
              </>
            ) : (
              <>
                <Link to="/demo" className="lp-btn-ghost">{t('landing.hero.demo')}</Link>
                <Link to="/login" className="lp-btn-login">{t('landing.nav.signIn')}</Link>
                <Link to="/signup" className="lp-btn-primary">{t('landing.nav.getStarted')}</Link>
              </>
            )}
            <LangSwitcher variant="light" />
          </div>
        </div>
      </nav>

      {/* ── HERO ── */}
      <section className="lp-hero">
        <div className="lp-hero-inner">
          <h1 className="lp-headline">
            {t('landing.hero.title')}
          </h1>
          <p className="lp-subheadline">
            {t('landing.hero.subtitle')}
          </p>
          <div className="lp-hero-ctas">
            <Link to={tryPath} className="lp-cta-primary">
              {t('landing.hero.cta')}
            </Link>
            <a href="#how" className="lp-cta-ghost">{t('landing.steps.cta')}</a>
          </div>
        </div>

        {/* Mockup — the public demo editor, with the example shipment on the real sheet */}
        <Link to={tryPath} className="lp-hero-mockup" aria-label={t('landing.hero.cta')}>
          <div className="lp-mockup-bar">
            <span /><span /><span />
            <div className="lp-mockup-url">airwaybill.app/demo</div>
          </div>
          <LandingEditorMock />
        </Link>
      </section>

      {/* ── eAWB (informativo, sin botón) ── */}
      <section className="lp-eawb-banner">
        <p><b>{t('eawbPromo.title')}</b> {t('eawbPromo.sub')}</p>
      </section>

      {/* ── FEATURES ── */}
      <section className="lp-features" id="features">
        <div className="lp-section-inner">
          <div className="lp-section-label">{t('landing.features.label')}</div>
          <h2 className="lp-section-title">{t('landing.features.title')}</h2>
          <p className="lp-section-sub">{t('landing.features.sub')}</p>
          <div className="lp-features-grid">
            {features.map(f => (
              <Link key={f.title} to={tryPath} className="lp-feature-card">
                <div className="lp-feature-icon">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="lp-how" id="how">
        <div className="lp-section-inner">
          <div className="lp-section-label">{t('landing.steps.label')}</div>
          <h2 className="lp-section-title">{t('landing.steps.title')}</h2>
          <div className="lp-steps">
            {steps.map(step => (
              <div key={step.num} className="lp-step">
                <div className="lp-step-num">{step.num}</div>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </div>
            ))}
          </div>
          <div className="lp-how-cta">
            <Link to={tryPath} className="lp-cta-primary">{t('landing.steps.cta')}</Link>
          </div>
        </div>
      </section>

      {/* ── PRICING ── */}
      <section className="lp-pricing" id="pricing">
        <div className="lp-section-inner">
          <div className="lp-section-label">{t('landing.pricing.label')}</div>
          <h2 className="lp-section-title">{t('landing.pricing.title')}</h2>
          <p className="lp-section-sub">{t('landing.pricing.sub')}</p>
          <div className="lp-plans">
            {PLANS.map(plan => {
              const features = t(`plans.${plan.id}.features`, { returnObjects: true, n: STARTER_DOC_LIMIT }) as string[]
              return (
                <div key={plan.id} className={`lp-plan ${plan.highlight ? 'lp-plan-highlight' : ''}`}>
                  {plan.highlight && <div className="lp-plan-badge">{t('pricing.popular')}</div>}
                  <div className="lp-plan-name">{t(`plans.${plan.id}.name`)}</div>
                  <div className="lp-plan-price">
                    {t(`plans.${plan.id}.price`)}
                    <span>/{t(`plans.${plan.id}.period`)}</span>
                  </div>
                  <div className="lp-plan-desc">{t(`plans.${plan.id}.description`)}</div>
                  <ul className="lp-plan-features">
                    {features.map(f => (
                      <li key={f}><span>✓</span> {f}</li>
                    ))}
                  </ul>
                  <Link
                    to={plan.ctaLink ?? '/pricing'}
                    className={`lp-plan-cta ${plan.highlight ? 'lp-plan-cta-primary' : 'lp-plan-cta-ghost'}`}
                  >
                    {t(`plans.${plan.id}.cta`)}
                  </Link>
                </div>
              )
            })}
          </div>
          <p className="lp-section-sub" style={{ marginTop: 24, textAlign: 'center' }}>
            {t('pricing.enterprise')} <a href={`mailto:${SALES_EMAIL}`}>{t('pricing.contactUs')}</a>
          </p>
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className="lp-final-cta">
        <div className="lp-section-inner" style={{ textAlign: 'center' }}>
          <h2>{t('landing.finalCta.title')}</h2>
          <p>{t('landing.finalCta.sub')}</p>
          <Link to={tryPath} className="lp-cta-primary lp-cta-lg">
            {t('landing.finalCta.cta')}
          </Link>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-brand">
            <div className="lp-logo">✈ AIRWAYBILL <span>APP</span></div>
            <p>{t('landing.footer.tagline')}</p>
          </div>
          <div className="lp-footer-links">
            <div>
              <strong>{t('landing.footer.product')}</strong>
              <a href="#features">{t('landing.nav.features')}</a>
              <a href="#pricing">{t('landing.nav.pricing')}</a>
              <Link to={tryPath}>Editor</Link>
            </div>
            <div>
              <strong>{t('landing.footer.company')}</strong>
              <a href={`mailto:${SALES_EMAIL}`}>{t('landing.footer.contact')}</a>
            </div>
            <div>
              <strong>{t('landing.footer.legal')}</strong>
              <Link to="/privacy">{t('landing.footer.privacy')}</Link>
              <Link to="/terms">{t('landing.footer.terms')}</Link>
              <Link to="/refunds">{t('landing.footer.refunds')}</Link>
            </div>
          </div>
        </div>
        <div className="lp-footer-bottom">
          <span>{t('landing.footer.copyright', { year: new Date().getFullYear() })}</span>
          <span>{t('landing.footer.builtFor')}</span>
        </div>
      </footer>
    </div>
  )
}

const MOCK_NAME: Record<string, string> = {
  dgd: 'Dangerous Goods',
  imo_dgd: 'IMO / IMDG Form',
}

/** NEPPEX is Chile-only, so it stays out of this overview. */
const MOCK_GROUPS = DOC_CATEGORIES.map((c) => ({ ...c, types: c.types.filter((type) => type !== 'neppex') }))

function LandingEditorMock() {
  const { t } = useTranslation()
  const byType = new Map(DOC_TYPES.map((dt) => [dt.type, dt]))

  return (
    <div className="lp-mock-app">
      <div className="lp-mock-topbar">
        <span className="lp-mock-logo">✈ AIRWAYBILL APP</span>
        <span className="lp-mock-grow" />
        <span className="lp-mock-download">PDF</span>
      </div>
      <div className="lp-mock-body">
        <div className="lp-mock-types">
          {MOCK_GROUPS.map((group) => (
            <div key={group.labelKey} className="lp-mock-group">
              <div className="lp-mock-cat">{t(group.labelKey)}</div>
              {group.types.map((type) => {
                const dt = byType.get(type)
                if (!dt) return null
                return (
                  <div key={dt.type} className={`lp-mock-type${dt.type === 'awb' ? ' active' : ''}`}>
                    <span className="lp-mock-pill" style={{ background: dt.color }}>{dt.badge}</span>
                    <span className="lp-mock-type-name">{MOCK_NAME[dt.type] ?? dt.name}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <div className="lp-mock-stage">
          <div className="lp-mock-doc">
            <div className="lp-mock-doc-head">
              <span className="lp-mock-doc-num">020 <b>45678905</b></span>
              <span className="lp-mock-doc-title">Air Waybill</span>
            </div>
            {[96, 82, 90, 74, 68, 54].map((w, i) => (
              <div key={i} className="lp-mock-line" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
