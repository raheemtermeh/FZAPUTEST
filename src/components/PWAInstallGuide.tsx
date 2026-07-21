import { useEffect, useState } from 'react'
import Icon from './Icon'
import { useLanguage } from '../contexts/LanguageContext'
import {
  dismissPWAInstallGuide,
  getPWAInstallPlatform,
  isPWAInstallGuideDismissed,
  type PWAInstallPlatform,
} from '../utils/pwaInstall'
import { isNativeApp } from '../utils/platform'

interface PWAInstallGuideProps {
  isInstalled: boolean
  hasPrompt: boolean
  onInstall: () => Promise<void>
  forceOpen?: boolean
  onForceOpenHandled?: () => void
}

interface InstallStep {
  titleKey: string
  descriptionKey: string
  icon: string
}

const PLATFORM_STEPS: Record<PWAInstallPlatform, InstallStep[]> = {
  ios: [
    { titleKey: 'pwaInstall.iosStep1Title', descriptionKey: 'pwaInstall.iosStep1Desc', icon: '⬆️' },
    { titleKey: 'pwaInstall.iosStep2Title', descriptionKey: 'pwaInstall.iosStep2Desc', icon: '➕' },
    { titleKey: 'pwaInstall.iosStep3Title', descriptionKey: 'pwaInstall.iosStep3Desc', icon: '🏠' },
  ],
  android: [
    { titleKey: 'pwaInstall.androidStep1Title', descriptionKey: 'pwaInstall.androidStep1Desc', icon: '⋮' },
    { titleKey: 'pwaInstall.androidStep2Title', descriptionKey: 'pwaInstall.androidStep2Desc', icon: '📲' },
    { titleKey: 'pwaInstall.androidStep3Title', descriptionKey: 'pwaInstall.androidStep3Desc', icon: '✅' },
  ],
  desktop: [
    { titleKey: 'pwaInstall.desktopStep1Title', descriptionKey: 'pwaInstall.desktopStep1Desc', icon: '⬇️' },
    { titleKey: 'pwaInstall.desktopStep2Title', descriptionKey: 'pwaInstall.desktopStep2Desc', icon: '🖥️' },
    { titleKey: 'pwaInstall.desktopStep3Title', descriptionKey: 'pwaInstall.desktopStep3Desc', icon: '✅' },
  ],
  other: [
    { titleKey: 'pwaInstall.otherStep1Title', descriptionKey: 'pwaInstall.otherStep1Desc', icon: '🌐' },
    { titleKey: 'pwaInstall.otherStep2Title', descriptionKey: 'pwaInstall.otherStep2Desc', icon: '📌' },
    { titleKey: 'pwaInstall.otherStep3Title', descriptionKey: 'pwaInstall.otherStep3Desc', icon: '✅' },
  ],
}

export default function PWAInstallGuide({
  isInstalled,
  hasPrompt,
  onInstall,
  forceOpen = false,
  onForceOpenHandled,
}: PWAInstallGuideProps) {
  const { t, isRTL } = useLanguage()
  const direction = isRTL ? 'rtl' : 'ltr'
  const [showBanner, setShowBanner] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [isInstalling, setIsInstalling] = useState(false)
  const platform = getPWAInstallPlatform()
  const steps = PLATFORM_STEPS[platform]

  const shouldHideGuide = isNativeApp() || isInstalled

  useEffect(() => {
    if (shouldHideGuide) {
      setShowBanner(false)
      setShowGuide(false)
      return
    }

    if (forceOpen) {
      setShowGuide(true)
      onForceOpenHandled?.()
      return
    }

    if (isPWAInstallGuideDismissed()) return

    const timer = window.setTimeout(() => {
      setShowBanner(true)
    }, 2500)

    return () => window.clearTimeout(timer)
  }, [forceOpen, onForceOpenHandled, shouldHideGuide])

  useEffect(() => {
    if (!showGuide) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [showGuide])

  const handleDismissBanner = () => {
    dismissPWAInstallGuide()
    setShowBanner(false)
  }

  const handleOpenGuide = () => {
    setShowBanner(false)
    setShowGuide(true)
  }

  const handleCloseGuide = () => {
    setShowGuide(false)
  }

  const handleDismissGuide = () => {
    dismissPWAInstallGuide()
    setShowGuide(false)
  }

  const handleInstall = async () => {
    if (!hasPrompt) {
      handleOpenGuide()
      return
    }

    setIsInstalling(true)
    try {
      await onInstall()
      setShowGuide(false)
      setShowBanner(false)
    } catch {
      handleOpenGuide()
    } finally {
      setIsInstalling(false)
    }
  }

  if (shouldHideGuide) return null

  return (
    <>
      {showBanner && !showGuide && (
        <div
          className="fixed left-0 right-0 z-40 px-3 sm:px-4 md:px-6 pointer-events-none"
          style={{ bottom: 'calc(var(--app-footer-height, 88px) + 0.5rem)' }}
        >
          <div className="pointer-events-auto mx-auto w-full max-w-xl animate-scale-in">
            <div
              dir={direction}
              className={`glass-card p-3 sm:p-4 border border-purple-500/20 shadow-glow ${isRTL ? 'rtl' : 'ltr'}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-glow-pink">
                  <img src="/icons/icon-192.png" alt="FunZone" className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl" />
                </div>

                <div className="flex-1 min-w-0 text-start">
                  <p className="text-sm sm:text-base font-bold text-white leading-snug">
                    {t('pwaInstall.bannerTitle')}
                  </p>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {t('pwaInstall.bannerSubtitle')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDismissBanner}
                  className="flex-shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors"
                  aria-label={t('common.close')}
                >
                  <Icon name="close" className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-col xs:flex-row gap-2">
                {hasPrompt && (
                  <button
                    type="button"
                    onClick={handleInstall}
                    disabled={isInstalling}
                    className="btn-primary flex-1 text-sm py-2.5"
                  >
                    <span>⬇️</span>
                    <span>{isInstalling ? t('pwaInstall.installing') : t('pwaInstall.installNow')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenGuide}
                  className={`${hasPrompt ? 'btn-ghost' : 'btn-primary'} flex-1 text-sm py-2.5`}
                >
                  <span>📖</span>
                  <span>{t('pwaInstall.showGuide')}</span>
                </button>
                {!hasPrompt && (
                  <button
                    type="button"
                    onClick={handleDismissBanner}
                    className="btn-ghost flex-1 text-sm py-2.5"
                  >
                    <span>{t('pwaInstall.later')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={handleCloseGuide}
        >
          <div
            dir={direction}
            className={`glass-card w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[85dvh] overflow-hidden animate-scale-in border border-purple-500/20 text-start ${
              isRTL ? 'rtl' : 'ltr'
            } rounded-t-3xl sm:rounded-3xl`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="p-4 sm:p-6 border-b border-slate-800/80">
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-teal-500 flex items-center justify-center shadow-glow flex-shrink-0">
                  <img src="/icons/icon-192.png" alt="FunZone" className="w-10 h-10 rounded-xl" />
                </div>

                <div className="flex-1 min-w-0">
                  <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
                    {t('pwaInstall.guideTitle')}
                  </h2>
                  <p className="mt-1 text-sm text-slate-400 leading-relaxed">
                    {t('pwaInstall.guideSubtitle')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCloseGuide}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors"
                  aria-label={t('common.close')}
                >
                  <Icon name="close" className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto max-h-[calc(92dvh-220px)] sm:max-h-[calc(85dvh-220px)] space-y-3">
              {steps.map((step, index) => (
                <div
                  key={step.titleKey}
                  className="flex items-start gap-3 p-3 sm:p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80"
                >
                  <div className="flex-shrink-0 w-9 h-9 rounded-full bg-gradient-to-r from-purple-500/30 to-teal-500/30 text-white font-bold flex items-center justify-center">
                    {index + 1}
                  </div>
                  <div className="flex-1 min-w-0 text-start">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-lg leading-none">{step.icon}</span>
                      <h3 className="text-sm sm:text-base font-semibold text-white">
                        {t(step.titleKey)}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                      {t(step.descriptionKey)}
                    </p>
                  </div>
                </div>
              ))}

              {hasPrompt && (
                <div className="rounded-2xl border border-teal-500/30 bg-teal-500/10 p-3 sm:p-4 text-start">
                  <p className="text-xs sm:text-sm text-teal-100 leading-relaxed">
                    {t('pwaInstall.promptHint')}
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 sm:p-6 border-t border-slate-800/80 flex flex-col sm:flex-row gap-2">
              {hasPrompt && (
                <button
                  type="button"
                  onClick={handleInstall}
                  disabled={isInstalling}
                  className="btn-primary flex-1 text-sm py-2.5"
                >
                  <span>⬇️</span>
                  <span>{isInstalling ? t('pwaInstall.installing') : t('pwaInstall.installNow')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDismissGuide}
                className="btn-ghost flex-1 text-sm py-2.5"
              >
                <span>{t('pwaInstall.gotIt')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
