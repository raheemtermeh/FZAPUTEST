import { useCallback, useEffect, useState } from 'react'
import Icon from './Icon'
import { useLanguage } from '../contexts/LanguageContext'
import { formatNumber } from '../utils/persianNumbers'

interface ImageLightboxProps {
  images: string[]
  initialIndex?: number
  isOpen: boolean
  onClose: () => void
  altPrefix?: string
  onImageError?: (e: React.SyntheticEvent<HTMLImageElement>) => void
}

export default function ImageLightbox({
  images,
  initialIndex = 0,
  isOpen,
  onClose,
  altPrefix = 'Photo',
  onImageError,
}: ImageLightboxProps) {
  const { isRTL, language } = useLanguage()
  const [currentIndex, setCurrentIndex] = useState(initialIndex)
  const [isVisible, setIsVisible] = useState(false)
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(initialIndex)
      requestAnimationFrame(() => setIsVisible(true))
    } else {
      setIsVisible(false)
    }
  }, [isOpen, initialIndex])

  useEffect(() => {
    if (!isOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  const goToPrevious = useCallback(() => {
    setCurrentIndex(prev => (prev === 0 ? images.length - 1 : prev - 1))
  }, [images.length])

  const goToNext = useCallback(() => {
    setCurrentIndex(prev => (prev === images.length - 1 ? 0 : prev + 1))
  }, [images.length])

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      switch (event.key) {
        case 'Escape':
          onClose()
          break
        case 'ArrowLeft':
          if (isRTL) goToNext()
          else goToPrevious()
          break
        case 'ArrowRight':
          if (isRTL) goToPrevious()
          else goToNext()
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, isRTL, goToNext, goToPrevious, onClose])

  const handleTouchStart = (e: React.TouchEvent) => {
    if (images.length <= 1) return
    const touch = e.touches[0]
    setTouchStart({ x: touch.clientX, y: touch.clientY })
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart || images.length <= 1) {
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

  if (!isOpen || images.length === 0) return null

  const currentImage = images[currentIndex]

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col transition-opacity duration-300 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Image gallery"
    >
      <div
        className="absolute inset-0 bg-black/95 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 pb-2 safe-area-top">
        {images.length > 1 ? (
          <span className="text-white/80 text-sm font-medium tabular-nums">
            {formatNumber(currentIndex + 1, language)} / {formatNumber(images.length, language)}
          </span>
        ) : (
          <span />
        )}
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-white grid place-items-center transition-all duration-200"
        >
          <Icon name="close" className="w-6 h-6" />
        </button>
      </div>

      {/* Main image area */}
      <div
        className="relative z-10 flex-1 flex items-center justify-center px-2 sm:px-4 min-h-0"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous"
              onClick={(e) => { e.stopPropagation(); goToPrevious() }}
              className={`absolute ${isRTL ? 'right-2 sm:right-4' : 'left-2 sm:left-4'} top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 hover:bg-black/70 active:scale-95 text-white grid place-items-center transition-all duration-200 backdrop-blur-sm border border-white/10 z-20`}
            >
              <Icon name={isRTL ? 'arrow-right' : 'arrow-left'} className="w-6 h-6" />
            </button>
            <button
              type="button"
              aria-label="Next"
              onClick={(e) => { e.stopPropagation(); goToNext() }}
              className={`absolute ${isRTL ? 'left-2 sm:left-4' : 'right-2 sm:right-4'} top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 hover:bg-black/70 active:scale-95 text-white grid place-items-center transition-all duration-200 backdrop-blur-sm border border-white/10 z-20`}
            >
              <Icon name={isRTL ? 'arrow-left' : 'arrow-right'} className="w-6 h-6" />
            </button>
          </>
        )}

        <img
          key={currentIndex}
          src={currentImage}
          alt={`${altPrefix} ${currentIndex + 1}`}
          onClick={(e) => e.stopPropagation()}
          className="max-w-full max-h-[calc(100vh-10rem)] sm:max-h-[calc(100vh-11rem)] object-contain select-none animate-fade-in"
          draggable={false}
          onError={onImageError}
        />
      </div>

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div className="relative z-10 px-4 pb-4 pt-2 safe-area-bottom">
          <div className="flex gap-2 overflow-x-auto scrollbar-hide justify-center py-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {images.map((url, index) => (
              <button
                key={`${url}-${index}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setCurrentIndex(index)
                }}
                className={`flex-shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden transition-all duration-200 ${
                  currentIndex === index
                    ? 'ring-2 ring-purple-400 ring-offset-2 ring-offset-black scale-105'
                    : 'opacity-60 hover:opacity-90'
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
        </div>
      )}
    </div>
  )
}
