import { useEffect, useState } from 'react'
import Icon from './Icon'
import { useLanguage } from '../contexts/LanguageContext'
import { formatNumber } from '../utils/persianNumbers'
import { normalizeImageUrl } from '../utils/capacitorImageUtils'

interface MenuImageViewerProps {
  images: string[]
  onExpand?: (index: number) => void
  onImageError?: (e: React.SyntheticEvent<HTMLImageElement>) => void
}

export default function MenuImageViewer({
  images,
  onExpand,
  onImageError,
}: MenuImageViewerProps) {
  const { isRTL, language, t } = useLanguage()
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null)

  const normalizedImages = images.map((url) => normalizeImageUrl(url))

  useEffect(() => {
    setSelectedIndex(0)
  }, [images])

  const goToPrevious = () => {
    setSelectedIndex((prev) => (prev === 0 ? normalizedImages.length - 1 : prev - 1))
  }

  const goToNext = () => {
    setSelectedIndex((prev) => (prev === normalizedImages.length - 1 ? 0 : prev + 1))
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (normalizedImages.length <= 1) return
    const touch = e.touches[0]
    setTouchStart({ x: touch.clientX, y: touch.clientY })
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart || normalizedImages.length <= 1) {
      setTouchStart(null)
      return
    }

    const touch = e.changedTouches[0]
    const deltaX = touch.clientX - touchStart.x
    const deltaY = touch.clientY - touchStart.y
    const minSwipeDistance = 50

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > minSwipeDistance) {
      if (deltaX > 0) {
        if (isRTL) goToNext()
        else goToPrevious()
      } else {
        if (isRTL) goToPrevious()
        else goToNext()
      }
    }

    setTouchStart(null)
  }

  if (normalizedImages.length === 0) return null

  const currentImage = normalizedImages[selectedIndex]

  return (
    <div className="space-y-4">
      {/* Inline preview panel */}
      <div
        className="relative rounded-xl overflow-hidden bg-slate-900/60 border border-slate-700/60"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative w-full min-h-[280px] sm:min-h-[360px] md:min-h-[420px] flex items-center justify-center p-3 sm:p-4">
          <img
            key={currentImage}
            src={currentImage}
            alt={`${t('pages.venueDetail.menuTitle')} ${selectedIndex + 1}`}
            className="max-w-full max-h-[50vh] sm:max-h-[55vh] object-contain select-none animate-fade-in"
            draggable={false}
            onError={onImageError}
          />

          {normalizedImages.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous menu page"
                onClick={goToPrevious}
                className={`absolute ${isRTL ? 'right-2 sm:right-3' : 'left-2 sm:left-3'} top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 text-white grid place-items-center transition-all duration-200 backdrop-blur-sm border border-white/10`}
              >
                <Icon name={isRTL ? 'arrow-right' : 'arrow-left'} className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next menu page"
                onClick={goToNext}
                className={`absolute ${isRTL ? 'left-2 sm:left-3' : 'right-2 sm:right-3'} top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/70 text-white grid place-items-center transition-all duration-200 backdrop-blur-sm border border-white/10`}
              >
                <Icon name={isRTL ? 'arrow-left' : 'arrow-right'} className="w-5 h-5" />
              </button>
            </>
          )}

          {onExpand && (
            <button
              type="button"
              aria-label={t('pages.venueDetail.expandMenuImage')}
              onClick={() => onExpand(selectedIndex)}
              className={`absolute top-3 ${isRTL ? 'left-3' : 'right-3'} w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 text-white grid place-items-center transition-all duration-200 backdrop-blur-sm border border-white/10`}
            >
              <Icon name="search" className="w-4 h-4" />
            </button>
          )}
        </div>

        {normalizedImages.length > 1 && (
          <div className="px-4 py-2 border-t border-slate-700/60 bg-slate-800/40 text-center">
            <span className="text-sm text-slate-300 tabular-nums">
              {t('pages.venueDetail.menuPageOf')
                .replace('{current}', formatNumber(selectedIndex + 1, language))
                .replace('{total}', formatNumber(normalizedImages.length, language))}
            </span>
          </div>
        )}
      </div>

      {/* Thumbnail strip */}
      {normalizedImages.length > 1 && (
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {normalizedImages.map((url, index) => (
            <button
              key={`${url}-${index}`}
              type="button"
              onClick={() => setSelectedIndex(index)}
              className={`flex-shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden border-2 transition-all duration-200 ${
                selectedIndex === index
                  ? 'border-purple-400 scale-105 shadow-glow'
                  : 'border-slate-700/60 opacity-70 hover:opacity-100 hover:border-slate-500'
              }`}
            >
              <img
                src={url}
                alt=""
                className="w-full h-full object-cover"
                draggable={false}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
