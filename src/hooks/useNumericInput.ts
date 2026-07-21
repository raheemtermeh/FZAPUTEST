import {
  useCallback,
  useState,
  type InputHTMLAttributes,
  type FocusEvent,
} from 'react'
import { toEnglishNumbers } from '../utils/persianNumbers'
import { isNativeApp } from '../utils/platform'

type NumericInputVariant = 'phone' | 'otp'

interface UseNumericInputOptions {
  value: string
  onChange: (value: string) => void
  maxLength: number
  variant: NumericInputVariant
  autoComplete?: string
  className?: string
  placeholder?: string
}

function sanitizeNumericValue(raw: string, maxLength: number): string {
  return toEnglishNumbers(raw).replace(/[^\d]/g, '').slice(0, maxLength)
}

export function useNumericInput({
  value,
  onChange,
  maxLength,
  variant,
  autoComplete,
  className,
  placeholder,
}: UseNumericInputOptions) {
  const [isFocused, setIsFocused] = useState(false)
  const useCustomKeypad = isNativeApp()

  const setSanitizedValue = useCallback(
    (raw: string) => {
      onChange(sanitizeNumericValue(raw, maxLength))
    },
    [maxLength, onChange],
  )

  const appendDigit = useCallback(
    (digit: string) => {
      if (value.length >= maxLength) return
      setSanitizedValue(value + digit)
    },
    [maxLength, setSanitizedValue, value],
  )

  const backspace = useCallback(() => {
    setSanitizedValue(value.slice(0, -1))
  }, [setSanitizedValue, value])

  const handleFocus = useCallback((event: FocusEvent<HTMLInputElement>) => {
    setIsFocused(true)
    if (useCustomKeypad) {
      event.currentTarget.setAttribute('inputmode', 'none')
    }
  }, [useCustomKeypad])

  const handleBlur = useCallback(() => {
    window.setTimeout(() => setIsFocused(false), 120)
  }, [])

  const inputProps: InputHTMLAttributes<HTMLInputElement> = {
    type: variant === 'phone' ? 'tel' : 'text',
    inputMode: useCustomKeypad ? 'none' : 'numeric',
    pattern: '[0-9]*',
    lang: 'en-US',
    autoComplete,
    autoCorrect: 'off',
    autoCapitalize: 'off',
    spellCheck: false,
    enterKeyHint: 'done',
    placeholder,
    value,
    readOnly: useCustomKeypad,
    className,
    dir: 'ltr',
    onChange: (event) => setSanitizedValue(event.target.value),
    onInput: (event) => setSanitizedValue(event.currentTarget.value),
    onFocus: handleFocus,
    onBlur: handleBlur,
  }

  return {
    inputProps,
    showKeypad: useCustomKeypad && isFocused,
    appendDigit,
    backspace,
  }
}
