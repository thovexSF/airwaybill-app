import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export function FreeLimitBanner() {
  const { t } = useTranslation()

  return (
    <div className="free-limit-banner">
      <span>{t('editor.limitBanner')}</span>
      <Link to="/pricing?reason=watermark" className="free-limit-banner-cta">
        {t('editor.upgradeNow')}
      </Link>
    </div>
  )
}
