import {
  useState,
  useCallback,
  useRef,
  useEffect,
  type FormEvent,
  type CompositionEvent,
  type ChangeEvent,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  type RefObject,
} from 'react'
import { isAndroidApp } from '../utils/platform'
import {
  captureCompositionSnapshot,
  valueFromComposition,
  type CompositionSnapshot,
} from '../utils/androidImeInput'

type TextElement = HTMLInputElement | HTMLTextAreaElement

/**
 * Text input hook optimized for Capacitor/Android WebView.
 * Uses a semi-uncontrolled input so IME composition stays in sync with React state.
 */
export function useImeTextInput(initialValue = '') {
  const [value, setValueState] = useState(initialValue)
  const inputRef = useRef<TextElement>(null)
  const isComposingRef = useRef(false)
  const initialDefaultRef = useRef(initialValue)
  const compositionSnapshotRef = useRef<CompositionSnapshot | null>(null)

  useEffect(() => {
    setValueState(initialValue)
    if (inputRef.current && inputRef.current.value !== initialValue) {
      inputRef.current.value = initialValue
    }
    initialDefaultRef.current = initialValue
  }, [initialValue])

  const syncValue = useCallback((nextValue: string) => {
    setValueState(nextValue)
  }, [])

  const setValue = useCallback((nextValue: string) => {
    setValueState(nextValue)
    if (inputRef.current) {
      inputRef.current.value = nextValue
    }
  }, [])

  const getCurrentValue = useCallback(() => {
    return inputRef.current?.value ?? value
  }, [value])

  const syncFromElement = useCallback(
    (el: TextElement) => {
      syncValue(el.value)
    },
    [syncValue],
  )

  const handleInput = useCallback(
    (e: FormEvent<TextElement>) => {
      if (isComposingRef.current) return
      syncFromElement(e.currentTarget)
    },
    [syncFromElement],
  )

  const handleChange = useCallback(
    (e: ChangeEvent<TextElement>) => {
      if (isComposingRef.current) return
      syncFromElement(e.currentTarget)
    },
    [syncFromElement],
  )

  const handleCompositionStart = useCallback((e: CompositionEvent<TextElement>) => {
    isComposingRef.current = true
    if (isAndroidApp()) {
      compositionSnapshotRef.current = captureCompositionSnapshot(e.currentTarget)
    }
  }, [])

  const handleCompositionUpdate = useCallback(
    (e: CompositionEvent<TextElement>) => {
      if (!isAndroidApp()) return
      const snapshot = compositionSnapshotRef.current
      if (!snapshot) return
      syncValue(valueFromComposition(snapshot, e.data ?? ''))
    },
    [syncValue],
  )

  const handleCompositionEnd = useCallback(
    (e: CompositionEvent<TextElement>) => {
      isComposingRef.current = false
      compositionSnapshotRef.current = null
      if (isAndroidApp()) {
        const el = e.currentTarget
        window.setTimeout(() => syncValue(el.value), 0)
        return
      }
      syncFromElement(e.currentTarget)
    },
    [syncFromElement, syncValue],
  )

  const getInputProps = useCallback(
    (
      extraProps?: Omit<
        InputHTMLAttributes<HTMLInputElement>,
        'value' | 'defaultValue' | 'onChange' | 'onInput' | 'onCompositionStart' | 'onCompositionUpdate' | 'onCompositionEnd' | 'ref'
      >,
    ): InputHTMLAttributes<HTMLInputElement> & { ref: RefObject<HTMLInputElement | null> } => ({
      ref: inputRef as RefObject<HTMLInputElement | null>,
      defaultValue: initialDefaultRef.current,
      onInput: handleInput,
      onChange: handleChange,
      onCompositionStart: handleCompositionStart,
      onCompositionUpdate: handleCompositionUpdate,
      onCompositionEnd: handleCompositionEnd,
      autoComplete: 'off',
      autoCorrect: 'off',
      spellCheck: false,
      ...extraProps,
    }),
    [handleInput, handleChange, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd],
  )

  const getTextareaProps = useCallback(
    (
      extraProps?: Omit<
        TextareaHTMLAttributes<HTMLTextAreaElement>,
        'value' | 'defaultValue' | 'onChange' | 'onInput' | 'onCompositionStart' | 'onCompositionUpdate' | 'onCompositionEnd' | 'ref'
      >,
    ): TextareaHTMLAttributes<HTMLTextAreaElement> & { ref: RefObject<HTMLTextAreaElement | null> } => ({
      ref: inputRef as RefObject<HTMLTextAreaElement | null>,
      defaultValue: initialDefaultRef.current,
      onInput: handleInput,
      onChange: handleChange,
      onCompositionStart: handleCompositionStart,
      onCompositionUpdate: handleCompositionUpdate,
      onCompositionEnd: handleCompositionEnd,
      autoComplete: 'off',
      autoCorrect: 'off',
      spellCheck: false,
      ...extraProps,
    }),
    [handleInput, handleChange, handleCompositionStart, handleCompositionUpdate, handleCompositionEnd],
  )

  return { value, setValue, getCurrentValue, getInputProps, getTextareaProps, inputRef }
}
