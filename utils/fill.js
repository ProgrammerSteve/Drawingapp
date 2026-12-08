// Pure fill logic. This module must not import anything from the app,
// so that history.js and draw.js can both depend on it without a cycle.

const MAX_COLOR_LENGTH = 64
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const NAME_RE = /^[a-z]+$/i

export class InvalidColorError extends Error {
  constructor(color) {
    super(`Invalid color: ${String(color)}`)
    this.name = 'InvalidColorError'
    this.color = color
  }
}

const isFiniteNumber = (n) => typeof n === 'number' && Number.isFinite(n)

// Returns { valid: true } or { valid: false, reason }.
// bounds is { width, height }.
export function validateFillEntry(entry, bounds) {
  if (!entry || typeof entry !== 'object') {
    return { valid: false, reason: 'Entry must be an object.' }
  }
  if (entry.type !== 'fill') {
    return { valid: false, reason: 'Entry type must be "fill".' }
  }
  if (!isFiniteNumber(entry.x) || !isFiniteNumber(entry.y)) {
    return { valid: false, reason: 'Click point must be finite numbers.' }
  }
  if (!bounds || !isFiniteNumber(bounds.width) || !isFiniteNumber(bounds.height)) {
    return { valid: false, reason: 'Bounds are missing.' }
  }
  if (entry.x < 0 || entry.y < 0 || entry.x >= bounds.width || entry.y >= bounds.height) {
    return { valid: false, reason: 'Click point is outside the canvas.' }
  }
  if (
    typeof entry.color !== 'string' ||
    entry.color.length < 1 ||
    entry.color.length > MAX_COLOR_LENGTH
  ) {
    return { valid: false, reason: 'Color must be a string of 1 to 64 characters.' }
  }
  return { valid: true }
}

export const isValidFillEntry = (entry, bounds) => validateFillEntry(entry, bounds).valid

// True when the string is hex (3/4/6/8 digits) or looks like a CSS color name.
export function isCandidateColor(color) {
  if (typeof color !== 'string') return false
  return HEX_RE.test(color) || NAME_RE.test(color)
}

let scratchCtx = null
function getScratchCtx() {
  if (!scratchCtx) {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    scratchCtx = canvas.getContext('2d')
  }
  return scratchCtx
}

// Returns [r, g, b, a] as the canvas renders the color, or null when invalid.
export function resolveColor(color, ctx) {
  if (!isCandidateColor(color)) return null
  const c = ctx || getScratchCtx()
  if (!c) return null

  // An invalid string leaves fillStyle at its previous value. Try two
  // different starting values to tell "rejected" from "equals the sentinel".
  c.fillStyle = '#000000'
  c.fillStyle = color
  const first = c.fillStyle
  c.fillStyle = '#ffffff'
  c.fillStyle = color
  const second = c.fillStyle
  if (first === '#000000' && second === '#ffffff') return null

  c.clearRect(0, 0, 1, 1)
  c.fillStyle = color
  c.fillRect(0, 0, 1, 1)
  const d = c.getImageData(0, 0, 1, 1).data
  return [d[0], d[1], d[2], d[3]]
}

// Iterative 4-connected scanline fill. Mutates imageData.data in place.
// Returns the number of pixels changed.
export function floodFill(imageData, x, y, rgba) {
  const { width, height, data } = imageData
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return 0
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= width || py >= height) return 0

  const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height)
  const bytes = new Uint8ClampedArray(4)
  bytes[0] = rgba[0]
  bytes[1] = rgba[1]
  bytes[2] = rgba[2]
  bytes[3] = rgba[3]
  const replacement = new Uint32Array(bytes.buffer)[0]
  const target = pixels[py * width + px]
  if (target === replacement) return 0

  let changed = 0
  const stack = [px, py]
  while (stack.length > 0) {
    const sy = stack.pop()
    const sx = stack.pop()
    const row = sy * width
    if (pixels[row + sx] !== target) continue

    let left = sx
    while (left > 0 && pixels[row + left - 1] === target) left--
    let right = sx
    while (right < width - 1 && pixels[row + right + 1] === target) right++

    for (let i = left; i <= right; i++) pixels[row + i] = replacement
    changed += right - left + 1

    for (const ny of [sy - 1, sy + 1]) {
      if (ny < 0 || ny >= height) continue
      const nrow = ny * width
      let inRun = false
      for (let i = left; i <= right; i++) {
        if (pixels[nrow + i] === target) {
          if (!inRun) {
            stack.push(i, ny)
            inRun = true
          }
        } else {
          inRun = false
        }
      }
    }
  }
  return changed
}

// Applies one fill entry to a 2D context. Returns the changed pixel count.
// Returns 0 for invalid entries; throws InvalidColorError for an invalid color.
export function applyFill(ctx, bounds, entry) {
  if (!isValidFillEntry(entry, bounds)) return 0
  const rgba = resolveColor(entry.color)
  if (rgba === null) throw new InvalidColorError(entry.color)
  const imageData = ctx.getImageData(0, 0, bounds.width, bounds.height)
  const changed = floodFill(imageData, entry.x, entry.y, rgba)
  if (changed > 0) ctx.putImageData(imageData, 0, 0)
  return changed
}
