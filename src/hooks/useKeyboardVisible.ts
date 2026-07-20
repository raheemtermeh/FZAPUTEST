import { useEffect, useState } from 'react'

const KEYBOARD_HEIGHT_THRESHOLD = 120

/**
 * Detects on-screen keyboard visibility (Android WebView / mobile browsers).
 * Uses visualViewport shrink + focused editable elements.
 */
export function useKeyboardVisible() {
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    let rafId = 0

    const isEditableFocused = () => {
      const active = document.activeElement
      if (!active || !(active instanceof HTMLElement)) return false
      return active.matches('input, textarea, select, [contenteditable="true"]')
    }

    const update = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const viewportGap = window.innerHeight - viewport.height - viewport.offsetTop
        const keyboardLikelyOpen =
          viewportGap > KEYBOARD_HEIGHT_THRESHOLD && isEditableFocused()
        setIsKeyboardVisible(keyboardLikelyOpen)
      })
    }

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]')) {
        window.setTimeout(update, 50)
        window.setTimeout(update, 300)
      }
    }

    const onFocusOut = () => {
      window.setTimeout(update, 50)
      window.setTimeout(update, 300)
    }

    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    update()

    return () => {
      cancelAnimationFrame(rafId)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])

  return isKeyboardVisible
}
