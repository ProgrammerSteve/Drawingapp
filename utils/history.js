import { validateBrushSize } from './draw'

export { isValidFillEntry, validateFillEntry } from './fill'
export { isValidEllipseEntry, validateEllipseEntry } from './ellipse'

const VALID_TOOLS = ['brush', 'eraser']

// Returns which entries must be drawn, and whether the base image is the
// starting surface, to display the given history state.
// A 'clear' marker blanks the surface, so only strokes, fills and ellipses after the last marker count.
export function getReplayPlan({ undoStack, baseHasContent }) {
  let lastClear = -1
  for (let i = undoStack.length - 1; i >= 0; i--) {
    if (undoStack[i] && undoStack[i].type === 'clear') {
      lastClear = i
      break
    }
  }
  if (lastClear === -1) {
    return { useBase: Boolean(baseHasContent), entries: undoStack.slice() }
  }
  return {
    useBase: false,
    entries: undoStack.slice(lastClear + 1).filter((e) => e && (e.type === 'stroke' || e.type === 'fill' || e.type === 'ellipse')),
  }
}

// True when nothing visible has been drawn since the last clear.
export function isCanvasBlank({ undoStack, baseHasContent }) {
  const plan = getReplayPlan({ undoStack, baseHasContent })
  return !plan.useBase && plan.entries.length === 0
}

// A stroke is valid when it has at least one point, a valid brush size,
// a known tool and a string color.
export function isValidStroke(stroke) {
  if (!stroke || typeof stroke !== 'object') return false
  const { points, brushSize, tool, brushColor } = stroke
  if (!Array.isArray(points) || points.length < 1) return false
  if (typeof brushSize !== 'number' || validateBrushSize(brushSize) === null) return false
  if (!VALID_TOOLS.includes(tool)) return false
  if (typeof brushColor !== 'string') return false
  return true
}

export const canUndo = (history) => history.undoStack.length > 0

export const canRedo = (history) => history.redoStack.length > 0
