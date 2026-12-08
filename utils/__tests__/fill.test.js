/**
 * @jest-environment jsdom
 */
import {
  resolveColor,
  applyFill,
  floodFill,
  InvalidColorError,
} from '../fill'

const NAMES = { red: [255, 0, 0], blue: [0, 0, 255], white: [255, 255, 255] }

// Parses the colors the tests use, the way a canvas would. Returns null if rejected.
function parseColor(str) {
  const s = String(str).toLowerCase()
  if (NAMES[s]) return [...NAMES[s], 255]
  const m = /^#([0-9a-f]+)$/.exec(s)
  if (!m) return null
  let h = m[1]
  if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('')
  if (h.length !== 6 && h.length !== 8) return null
  const n = (i) => parseInt(h.slice(i, i + 2), 16)
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255]
}

// Minimal 2D context: invalid fillStyle assignments are ignored, as in browsers.
function makeMockCtx() {
  let style = '#000000'
  let pixel = [0, 0, 0, 0]
  return {
    get fillStyle() {
      return style
    },
    set fillStyle(v) {
      if (typeof v === 'string' && parseColor(v)) style = v.toLowerCase()
    },
    clearRect: jest.fn(() => {
      pixel = [0, 0, 0, 0]
    }),
    fillRect: jest.fn(() => {
      pixel = parseColor(style)
    }),
    getImageData: jest.fn(() => ({ data: Uint8ClampedArray.from(pixel) })),
  }
}

// Mock for the full-canvas context used by applyFill.
function makeCanvasCtx(width, height) {
  const imageData = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  }
  return {
    imageData,
    getImageData: jest.fn(() => imageData),
    putImageData: jest.fn(),
  }
}

describe('resolveColor with an injected context', () => {
  it.each([
    ['#f00', [255, 0, 0, 255]],
    ['#f008', [255, 0, 0, 0x88]],
    ['#00ff00', [0, 255, 0, 255]],
    ['#0000ff80', [0, 0, 255, 0x80]],
    ['blue', [0, 0, 255, 255]],
  ])('resolves %s', (color, expected) => {
    expect(resolveColor(color, makeMockCtx())).toEqual(expected)
  })

  it('returns null for invalid strings', () => {
    const ctx = makeMockCtx()
    expect(resolveColor('notacolor1', ctx)).toBeNull()
    expect(resolveColor('#12', ctx)).toBeNull()
    expect(resolveColor('#ggg', ctx)).toBeNull()
    expect(resolveColor('qwerty', ctx)).toBeNull() // name-shaped but rejected by the canvas
    expect(resolveColor('', ctx)).toBeNull()
    expect(resolveColor(42, ctx)).toBeNull()
  })
})

describe('applyFill with the lazy scratch canvas', () => {
  let createSpy
  beforeAll(() => {
    const scratch = makeMockCtx()
    const realCreate = document.createElement.bind(document)
    createSpy = jest.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'canvas') return { width: 0, height: 0, getContext: () => scratch }
      return realCreate(tag)
    })
  })
  afterAll(() => createSpy.mockRestore())

  const bounds = { width: 4, height: 3 }

  it('fills the region and writes the image back', () => {
    const ctx = makeCanvasCtx(4, 3)
    const changed = applyFill(ctx, bounds, { type: 'fill', x: 1, y: 1, color: '#f00' })
    expect(changed).toBe(12)
    expect(ctx.putImageData).toHaveBeenCalledTimes(1)
    expect(Array.from(ctx.imageData.data.slice(0, 4))).toEqual([255, 0, 0, 255])
  })

  it('throws InvalidColorError for an invalid color and does not write', () => {
    const ctx = makeCanvasCtx(4, 3)
    const entry = { type: 'fill', x: 1, y: 1, color: 'notacolor' }
    expect(() => applyFill(ctx, bounds, entry)).toThrow(InvalidColorError)
    expect(ctx.putImageData).not.toHaveBeenCalled()
  })

  it('returns 0 for an invalid entry without touching the canvas', () => {
    const ctx = makeCanvasCtx(4, 3)
    expect(applyFill(ctx, bounds, { type: 'fill', x: 9, y: 1, color: '#f00' })).toBe(0)
    expect(ctx.getImageData).not.toHaveBeenCalled()
  })
})

describe('floodFill performance', () => {
  it('fills a blank 1920x1080 canvas in under 500 ms', () => {
    const width = 1920
    const height = 1080
    const imageData = { width, height, data: new Uint8ClampedArray(width * height * 4) }
    const start = performance.now()
    const changed = floodFill(imageData, 10, 10, [255, 0, 0, 255])
    const elapsed = performance.now() - start
    expect(changed).toBe(width * height)
    expect(elapsed).toBeLessThan(500)
  })
})
