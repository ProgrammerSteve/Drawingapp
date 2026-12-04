// Maps a keydown event description to 'undo' | 'redo' | null.
// The repeat flag is deliberately ignored so held keys keep dispatching.
export const getShortcutAction = (event) => {
  if (!event || typeof event.key !== 'string') return null
  if (event.altKey) return null

  const key = event.key.toLowerCase()
  const mod = Boolean(event.ctrlKey || event.metaKey)
  const shift = Boolean(event.shiftKey)

  if (key === 'z' && mod) return shift ? 'redo' : 'undo'
  if (key === 'y' && event.ctrlKey && !shift) return 'redo'
  return null
}

const isEditableValue = (value) =>
  value === '' || value === 'true' || value === 'plaintext-only'

// True for input, textarea, or content-editable elements (including
// editability inherited from an ancestor).
export const isEditableTarget = (element) => {
  for (let el = element; el; el = el.parentElement) {
    const tag = typeof el.tagName === 'string' ? el.tagName.toLowerCase() : ''
    if (tag === 'input' || tag === 'textarea') return true
    if (el.isContentEditable === true) return true

    const attr =
      typeof el.getAttribute === 'function'
        ? el.getAttribute('contenteditable')
        : el.contentEditable
    if (attr === 'false') return false
    if (typeof attr === 'string' && isEditableValue(attr)) return true
  }
  return false
}
