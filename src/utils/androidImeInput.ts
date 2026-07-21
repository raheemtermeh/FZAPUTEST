/**
 * Android WebView IME helpers.
 *
 * During IME composition (Persian, Arabic, CJK, etc.) Android often fires
 * compositionupdate with the composing text in event.data while input.value
 * is not updated until the word is committed (space, delete, etc.).
 * Web browsers update input.value during composition; this module is Android-only.
 */

export interface CompositionSnapshot {
  base: string
  selectionStart: number
  selectionEnd: number
}

export function captureCompositionSnapshot(
  el: HTMLInputElement | HTMLTextAreaElement,
): CompositionSnapshot {
  const selectionStart = el.selectionStart ?? el.value.length
  const selectionEnd = el.selectionEnd ?? selectionStart
  return {
    base: el.value,
    selectionStart,
    selectionEnd,
  }
}

/** Reconstruct the visible value from pre-composition text + composing data. */
export function valueFromComposition(snapshot: CompositionSnapshot, data: string): string {
  const { base, selectionStart, selectionEnd } = snapshot
  return base.slice(0, selectionStart) + data + base.slice(selectionEnd)
}
