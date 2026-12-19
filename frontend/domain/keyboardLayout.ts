/** The keyboard height is measured without the system navigation bar. */
export function remainingKeyboardInset(keyboardHeight: number, restingHeight: number, visibleHeight: number): number {
  const nativeResize = Math.max(0, restingHeight - visibleHeight);
  return Math.max(0, Math.min(visibleHeight, keyboardHeight - nativeResize));
}

/** Bring the focused field into view after the form viewport shrinks. */
export function focusedFieldScrollOffset(offset: number, viewportHeight: number, fieldTop: number, fieldHeight: number): number {
  const margin = Math.min(12, Math.max(0, (viewportHeight - fieldHeight) / 2));
  if (fieldHeight >= viewportHeight || fieldTop < offset + margin) return Math.max(0, fieldTop - margin);
  return Math.max(offset, fieldTop + fieldHeight + margin - viewportHeight);
}
