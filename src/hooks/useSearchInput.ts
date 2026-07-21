import {
  useState,
  useCallback,
  useRef,
  useEffect,
  type FormEvent,
  type CompositionEvent,
  type ChangeEvent,
  type KeyboardEvent,
  type InputHTMLAttributes,
  type RefObject,
} from 'react'
import { isAndroidApp } from '../utils/platform'
import {
  captureCompositionSnapshot,
  valueFromComposition,
  type CompositionSnapshot,
} from '../utils/androidImeInput'

/**
 * Search input hook optimized for Capacitor/Android WebView.
 * Uses a semi-uncontrolled input so IME composition (Persian/Arabic/CJK keyboards)
 * stays in sync with filter state.
 */
export function useSearchInput(externalValue = '') {
  const [searchQuery, setSearchQueryState] = useState(externalValue)
  const inputRef = useRef<HTMLInputElement>(null)
  const isComposingRef = useRef(false)
  const compositionSnapshotRef = useRef<CompositionSnapshot | null>(null)

  useEffect(() => {
    setSearchQueryState(externalValue)
    if (inputRef.current && inputRef.current.value !== externalValue) {
      inputRef.current.value = externalValue
    }
  }, [externalValue])

  const syncValue = useCallback((value: string) => {
    setSearchQueryState(value)
  }, [])

  const setSearchQuery = useCallback((value: string) => {
    setSearchQueryState(value)
    if (inputRef.current) {
      inputRef.current.value = value
    }
  }, [])

  const syncFromElement = useCallback(
    (el: HTMLInputElement) => {
      syncValue(el.value)
    },
    [syncValue],
  )

  const handleInput = useCallback(
    (e: FormEvent<HTMLInputElement>) => {
      if (isComposingRef.current) return
      syncFromElement(e.currentTarget)
    },
    [syncFromElement],
  )

  const handleChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      if (isComposingRef.current) return
      syncFromElement(e.currentTarget)
    },
    [syncFromElement],
  )

  const handleCompositionStart = useCallback((e: CompositionEvent<HTMLInputElement>) => {
    isComposingRef.current = true
    if (isAndroidApp()) {
      compositionSnapshotRef.current = captureCompositionSnapshot(e.currentTarget)
    }
  }, [])

  const handleCompositionUpdate = useCallback(
    (e: CompositionEvent<HTMLInputElement>) => {
      if (!isAndroidApp()) return
      const snapshot = compositionSnapshotRef.current
      if (!snapshot) return
      syncValue(valueFromComposition(snapshot, e.data ?? ''))
    },
    [syncValue],
  )

  const handleCompositionEnd = useCallback(
    (e: CompositionEvent<HTMLInputElement>) => {
      isComposingRef.current = false
      compositionSnapshotRef.current = null
      if (isAndroidApp()) {
        // DOM may lag behind compositionend; read on next tick.
        const el = e.currentTarget
        window.setTimeout(() => syncValue(el.value), 0)
        return
      }
      syncFromElement(e.currentTarget)
    },
    [syncFromElement, syncValue],
  )

  const dismissKeyboard = useCallback(() => {
    inputRef.current?.blur()
  }, [])

  const getInputProps = useCallback(
    (
      extraProps?: Omit<
        InputHTMLAttributes<HTMLInputElement>,
        'value' | 'defaultValue' | 'onChange' | 'onInput' | 'onCompositionUpdate' | 'onKeyDown' | 'ref'
      >,
    ): InputHTMLAttributes<HTMLInputElement> & { ref: RefObject<HTMLInputElement | null> } => {
      const { onKeyDown: userOnKeyDown, onKeyPress: userOnKeyPress, ...restExtra } = extraProps ?? {}

      const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          userOnKeyDown?.(e)
          userOnKeyPress?.(e)
          dismissKeyboard()
          return
        }
        userOnKeyDown?.(e)
      }

      return {
        ref: inputRef,
        defaultValue: externalValue,
        onInput: handleInput,
        onChange: handleChange,
        onCompositionStart: handleCompositionStart,
        onCompositionUpdate: handleCompositionUpdate,
        onCompositionEnd: handleCompositionEnd,
        autoComplete: 'off',
        autoCorrect: 'off',
        spellCheck: false,
        role: 'searchbox',
        ...restExtra,
        type: isAndroidApp() ? 'text' : 'search',
        enterKeyHint: 'search',
        inputMode: 'search',
        onKeyDown: handleKeyDown,
      }
    },
    [
      externalValue,
      handleInput,
      handleChange,
      handleCompositionStart,
      handleCompositionUpdate,
      handleCompositionEnd,
      dismissKeyboard,
    ],
  )

  return { searchQuery, setSearchQuery, getInputProps, inputRef, dismissKeyboard }
}
