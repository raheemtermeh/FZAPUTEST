import { RefObject, useEffect, useState } from 'react'

export function useElementHeight<T extends HTMLElement>(elementRef: RefObject<T | null>): number {
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const element = elementRef.current
    if (!element) return

    const updateHeight = () => {
      setHeight(element.getBoundingClientRect().height)
    }

    updateHeight()

    const observer = new ResizeObserver(updateHeight)
    observer.observe(element)
    window.addEventListener('orientationchange', updateHeight)
    window.addEventListener('resize', updateHeight)

    return () => {
      observer.disconnect()
      window.removeEventListener('orientationchange', updateHeight)
      window.removeEventListener('resize', updateHeight)
    }
  }, [elementRef])

  return height
}
