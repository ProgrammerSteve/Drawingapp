// Pure ellipse logic. This module must not import anything from the app,
// so that draw.js and history.js can depend on it without a cycle.

export const MAX_COLOR_LENGTH = 64

const FALLBACK_POINTS = 180

const isFiniteNumber = (n) => typeof n === 'number' && Number.isFinite(n)
const sign = (n) => (n < 0 ? -1 : 1) // sign(0) is +1

// Circle rule. Returns the drag point itself when shift is false.
export function constrainPoint(anchor, drag, shift) {
  if (!shift) return { x: drag.x, y: drag.y }
  const dx = drag.x - anchor.x
  const dy = drag.y - anchor.y
  const side = Math.max(Math.abs(dx), Math.abs(dy))
  return { x: anchor.x + sign(dx) * side, y: anchor.y + sign(dy) * side }
}

// Center and semi-axes of the ellipse inscribed in the box of two opposite corners.
export function getEllipseGeometry(x1, y1, x2, y2) {
  return {
    cx: (x1 + x2) / 2,
    cy: (y1 + y2) / 2,
    rx: Math.abs(x2 - x1) / 2,
    ry: Math.abs(y2 - y1) / 2,
  }
}

export function makeEllipseEntry(anchor, drag, shift, color, size) {
  const end = constrainPoint(anchor, drag, shift)
  return {
    type: 'ellipse',
    x1: anchor.x,
    y1: anchor.y,
    x2: end.x,
    y2: end.y,
    color,
    size,
  }
}

// bounds is { width, height }. Returns { valid: true } or { valid: false, reason }.
export function validateEllipseEntry(entry, bounds, maxSize) {
  if (!entry || typeof entry !== 'object') {
    return { valid: false, reason: 'Entry must be an object.' }
  }
  if (entry.type !== 'ellipse') {
    return { valid: false, reason: 'Entry type must be "ellipse".' }
  }
  if (
    !isFiniteNumber(entry.x1) ||
    !isFiniteNumber(entry.y1) ||
    !isFiniteNumber(entry.x2) ||
    !isFiniteNumber(entry.y2)
  ) {
    return { valid: false, reason: 'Corner coordinates must be finite numbers.' }
  }
  if (!bounds || !isFiniteNumber(bounds.width) || !isFiniteNumber(bounds.height)) {
    return { valid: false, reason: 'Bounds are missing.' }
  }
  if (entry.x1 < 0 || entry.y1 < 0 || entry.x1 >= bounds.width || entry.y1 >= bounds.height) {
    return { valid: false, reason: 'Anchor point is outside the canvas.' }
  }
  if (entry.x1 === entry.x2 || entry.y1 === entry.y2) {
    return { valid: false, reason: 'Ellipse must have a nonzero width and height.' }
  }
  if (
    typeof entry.color !== 'string' ||
    entry.color.length < 1 ||
    entry.color.length > MAX_COLOR_LENGTH
  ) {
    return { valid: false, reason: 'Color must be a string of 1 to 64 characters.' }
  }
  if (!isFiniteNumber(entry.size) || !isFiniteNumber(maxSize) || entry.size < 1 || entry.size > maxSize) {
    return { valid: false, reason: 'Size is out of range.' }
  }
  return { valid: true }
}

export const isValidEllipseEntry = (entry, bounds, maxSize) =>
  validateEllipseEntry(entry, bounds, maxSize).valid

// Strokes the outline only. Never fills.
export function renderEllipse(ctx, bounds, entry) {
  const { cx, cy, rx, ry } = getEllipseGeometry(entry.x1, entry.y1, entry.x2, entry.y2)
  if (rx === 0 || ry === 0) return

  ctx.save()
  try {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([])
    ctx.lineJoin = 'miter'
    ctx.lineWidth = entry.size
    // An unparseable color keeps the previous value, so reset to black first.
    ctx.strokeStyle = '#000000'
    ctx.strokeStyle = entry.color

    ctx.beginPath()
    ctx.rect(0, 0, bounds.width, bounds.height)
    ctx.clip()

    ctx.beginPath()
    if (typeof ctx.ellipse === 'function') {
      ctx.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI)
    } else {
      for (let i = 0; i < FALLBACK_POINTS; i++) {
        const t = (2 * Math.PI * i) / FALLBACK_POINTS
        const px = cx + rx * Math.cos(t)
        const py = cy + ry * Math.sin(t)
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
    }
    ctx.stroke()
  } finally {
    ctx.restore()
  }
}
