import { useState, useEffect, useRef } from 'react'
import { useLanguage } from '../contexts/LanguageContext'
import { formatCountdown } from '../utils/persianNumbers'
import Icon from './Icon'

interface CartItemTimerProps {
  addedAt: string
  onExpired?: () => void
}

const CART_EXPIRY_TIME = 10 * 60 * 1000 // 10 minutes in milliseconds

export default function CartItemTimer({ addedAt, onExpired }: CartItemTimerProps) {
  const { language } = useLanguage()
  const [timeRemaining, setTimeRemaining] = useState<number>(0)
  const onExpiredRef = useRef(onExpired)

  // Update ref when callback changes (without triggering effect)
  useEffect(() => {
    onExpiredRef.current = onExpired
  }, [onExpired])

  useEffect(() => {
    const addedTime = new Date(addedAt).getTime()
    const currentTime = new Date().getTime()
    const elapsed = currentTime - addedTime
    const remaining = Math.max(0, CART_EXPIRY_TIME - elapsed)
    
    setTimeRemaining(remaining)
    
    const interval = setInterval(() => {
      const now = new Date().getTime()
      const newElapsed = now - addedTime
      const newRemaining = Math.max(0, CART_EXPIRY_TIME - newElapsed)
      
      setTimeRemaining(prevRemaining => {
        // Only update if value actually changed to prevent unnecessary re-renders
        return prevRemaining !== newRemaining ? newRemaining : prevRemaining
      })
      
      // If time is up, call onExpired callback using ref
      if (newRemaining === 0 && onExpiredRef.current) {
        onExpiredRef.current()
      }
    }, 1000)
    
    return () => clearInterval(interval)
  }, [addedAt])

  // Format time remaining as MM:SS with Persian numbers
  const formatTimeRemaining = (milliseconds: number) => {
    const totalSeconds = Math.floor(milliseconds / 1000)
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    return formatCountdown(0, minutes, seconds, language)
  }

  if (timeRemaining === 0) {
    return null
  }

  return (
    <div className="flex items-center gap-2 mt-2 p-2 bg-yellow-500/10 rounded-lg border border-yellow-500/20">
      <Icon name="clock" className="w-4 h-4 text-yellow-400" />
      <span className="text-xs text-yellow-400 font-medium">
        {formatTimeRemaining(timeRemaining)}
      </span>
    </div>
  )
}

