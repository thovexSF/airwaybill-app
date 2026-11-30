import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { track } from '../lib/analytics'

type Props = {
  source: string
  docType?: string
  className?: string
  compact?: boolean
}

export function WatermarkUpgradePrompt({ source, docType, className = '', compact = false }: Props) {
  const { t } = useTranslation()

  function trackClick() {
    ;(window as any).clarity?.('event', 'watermark_upgrade_clicked')
    track('watermark_upgrade_clicked', {
      source,
      doc_type: docType ?? 'unknown',
    })
  }

  return (
    <div className={`watermark-upgrade-prompt ${compact ? 'compact' : ''} ${className}`.trim()} role="status">
      <div>
        <strong>{t('editor.watermarkUpgradeTitle')}</strong>
        <span>{t('editor.watermarkUpgradeBody')}</span>
      </div>
      <Link to="/pricing" className="watermark-upgrade-link" onClick={trackClick}>
        {t('editor.upgradeNow')}
      </Link>
    </div>
  )
}
