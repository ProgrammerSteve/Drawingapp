export const draw = (ctx, frameCount) => {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.fillStyle = '#000000'
  ctx.beginPath()
  ctx.arc(50, 100, 20*Math.sin(frameCount*0.05)**2, 0, 2*Math.PI)
  ctx.fill()
}

export const BACKGROUND_COLOR = '#ffffff'

const MIN_BRUSH_SIZE = 1
const MAX_BRUSH_SIZE = 100

// Returns the parsed integer if rawValue is an integer in [1, 100], else null.
export function validateBrushSize(rawValue) {
  let n
  if (typeof rawValue === 'number') {
    n = rawValue
  } else if (typeof rawValue === 'string' && /^\s*\d+\s*$/.test(rawValue)) {
    n = parseInt(rawValue, 10)
  } else {
    return null
  }
  if (!Number.isInteger(n) || n < MIN_BRUSH_SIZE || n > MAX_BRUSH_SIZE) {
    return null
  }
  return n
}

// The eraser paints with the background color; the brush uses its own color.
export function getStrokeColor(activeTool, brushColor) {
  return activeTool === 'eraser' ? BACKGROUND_COLOR : brushColor
}

// Clips segment [fromPoint, toPoint] to [0,width] x [0,height] (Liang-Barsky).
// Returns { from, to } or null if the segment lies entirely outside.
export function clipStrokeSegment(bounds, fromPoint, toPoint) {
  const { width, height } = bounds
  const dx = toPoint.x - fromPoint.x
  const dy = toPoint.y - fromPoint.y
  let t0 = 0
  let t1 = 1

  const p = [-dx, dx, -dy, dy]
  const q = [fromPoint.x, width - fromPoint.x, fromPoint.y, height - fromPoint.y]

  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null
    } else {
      const t = q[i] / p[i]
      if (p[i] < 0) {
        if (t > t1) return null
        if (t > t0) t0 = t
      } else {
        if (t < t0) return null
        if (t < t1) t1 = t
      }
    }
  }

  const clampX = (x) => Math.min(Math.max(x, 0), width)
  const clampY = (y) => Math.min(Math.max(y, 0), height)
  return {
    from: {
      x: clampX(fromPoint.x + t0 * dx),
      y: clampY(fromPoint.y + t0 * dy),
    },
    to: {
      x: clampX(fromPoint.x + t1 * dx),
      y: clampY(fromPoint.y + t1 * dy),
    },
  }
}
