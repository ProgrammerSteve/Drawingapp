export const OUTLINE_COLOR = '#000000'

// Pointer tracking state: x/y are the last valid canvas coordinates.
export const INITIAL_POINTER_STATE = { x: null, y: null, inside: false }

// 'move', 'enter' and 'down' with finite x and y set position and inside=true.
// 'leave' sets inside=false and keeps the position. 'up' changes nothing.
// A non-finite x or y returns the previous state object.
export function reducePointer(state, event) {
  if (!event) return state
  const { type, x, y } = event
  if (type === 'up') return state
  if (!Number.isFinite(x) || !Number.isFinite(y)) return state

  switch (type) {
    case 'move':
    case 'enter':
    case 'down':
      return { x, y, inside: true }
    case 'leave':
      return { ...state, inside: false }
    default:
      return state
  }
}

// Returns null when no outline should be shown, else { cx, cy, radius, lineWidth, color }.
export function getOutlineShape({ activeTool, brushSize, pointer, scale = 1 }) {
  if (activeTool !== 'eraser') return null
  if (!pointer || !pointer.inside) return null
  if (pointer.x === null || pointer.x === undefined) return null
  if (pointer.y === null || pointer.y === undefined) return null

  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1
  return {
    cx: pointer.x,
    cy: pointer.y,
    radius: brushSize / 2,
    lineWidth: 1 / safeScale,
    color: OUTLINE_COLOR,
  }
}

// Clears the overlay, then strokes the shape (never fills).
export function drawOutline(ctx, bounds, shape) {
  ctx.clearRect(0, 0, bounds.width, bounds.height)
  if (!shape) return
  ctx.beginPath()
  ctx.arc(shape.cx, shape.cy, shape.radius, 0, Math.PI * 2)
  ctx.strokeStyle = shape.color
  ctx.lineWidth = shape.lineWidth
  ctx.stroke()
}
