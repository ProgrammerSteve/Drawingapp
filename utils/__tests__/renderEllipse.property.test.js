/**
 * Feature: ellipse-tool, Property 5: Rendering strokes one clipped outline with the entry's style
 * **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 7.1, 7.8**
 */
import fs from 'fs'
import path from 'path'
import fc from 'fast-check'
import { renderEllipse, getEllipseGeometry } from '../ellipse'

const METHODS = [
  'save',
  'restore',
  'beginPath',
  'rect',
  'clip',
  'ellipse',
  'moveTo',
  'lineTo',
  'closePath',
  'stroke',
  'fill',
  'setLineDash',
]

// Logs every method call and property assignment. Tracks save/restore depth.
function createRecordingContext({ withEllipse = true, throwOnStroke = false } = {}) {
  const log = []
  const state = { depth: 0, maxDepth: 0 }
  const target = {}
  const methods = {}
  METHODS.forEach((name) => {
    if (name === 'ellipse' && !withEllipse) return
    methods[name] = (...args) => {
      log.push({ kind: 'call', name, args })
      if (name === 'save') {
        state.depth += 1
        state.maxDepth = Math.max(state.maxDepth, state.depth)
      }
      if (name === 'restore') state.depth -= 1
      if (name === 'stroke' && throwOnStroke) throw new Error('stroke failed')
    }
  })
  const ctx = new Proxy(target, {
    get(t, prop) {
      if (prop in methods) return methods[prop]
      return t[prop]
    },
    set(t, prop, value) {
      log.push({ kind: 'set', name: prop, value })
      t[prop] = value
      return true
    },
  })
  return { ctx, log, state }
}

const calls = (log, name) => log.filter((e) => e.kind === 'call' && e.name === name)
const sets = (log, name) => log.filter((e) => e.kind === 'set' && e.name === name)

const boundsArb = fc.record({
  width: fc.integer({ min: 1, max: 1000 }),
  height: fc.integer({ min: 1, max: 1000 }),
})

const entryArb = fc
  .record({
    x1: fc.integer({ min: 0, max: 699 }),
    y1: fc.integer({ min: 0, max: 499 }),
    x2: fc.integer({ min: -200, max: 900 }),
    y2: fc.integer({ min: -200, max: 900 }),
    color: fc.constantFrom('#ff0000', 'rgb(1, 2, 3)', 'blue', '#00000080'),
    size: fc.integer({ min: 1, max: 100 }),
  })
  .filter((e) => e.x1 !== e.x2 && e.y1 !== e.y2)
  .map((e) => ({ type: 'ellipse', ...e }))

describe('renderEllipse', () => {
  it('Property 5: strokes one clipped outline with the entry style', () => {
    fc.assert(
      fc.property(boundsArb, entryArb, (bounds, entry) => {
        const { ctx, log, state } = createRecordingContext()
        renderEllipse(ctx, bounds, entry)

        expect(calls(log, 'stroke')).toHaveLength(1)
        expect(calls(log, 'fill')).toHaveLength(0)
        expect(sets(log, 'lineWidth').map((e) => e.value)).toEqual([entry.size])
        expect(sets(log, 'strokeStyle').pop().value).toBe(entry.color)

        const rects = calls(log, 'rect')
        expect(rects).toHaveLength(1)
        expect(rects[0].args).toEqual([0, 0, bounds.width, bounds.height])
        expect(calls(log, 'clip')).toHaveLength(1)
        // The clip must be set before the outline is stroked.
        expect(log.findIndex((e) => e.name === 'clip')).toBeLessThan(
          log.findIndex((e) => e.name === 'stroke')
        )

        const { cx, cy, rx, ry } = getEllipseGeometry(entry.x1, entry.y1, entry.x2, entry.y2)
        const el = calls(log, 'ellipse')
        expect(el).toHaveLength(1)
        expect(el[0].args).toEqual([cx, cy, rx, ry, 0, 0, 2 * Math.PI])

        expect(calls(log, 'save')).toHaveLength(1)
        expect(calls(log, 'restore')).toHaveLength(1)
        expect(state.depth).toBe(0)

        // Deterministic: a second fresh context gets an identical log.
        const second = createRecordingContext()
        renderEllipse(second.ctx, bounds, entry)
        expect(second.log).toEqual(log)
      }),
      { numRuns: 100 }
    )
  })

  const bounds = { width: 700, height: 500 }
  const entry = { type: 'ellipse', x1: 100, y1: 100, x2: 300, y2: 200, color: '#ff0000', size: 5 }

  it('without ctx.ellipse draws 180 points and one stroke', () => {
    const { ctx, log, state } = createRecordingContext({ withEllipse: false })
    renderEllipse(ctx, bounds, entry)
    const pointCalls = calls(log, 'moveTo').length + calls(log, 'lineTo').length
    expect(pointCalls).toBe(180)
    expect(calls(log, 'stroke')).toHaveLength(1)
    expect(calls(log, 'fill')).toHaveLength(0)
    expect(state.depth).toBe(0)
  })

  it('draws nothing for a zero-size box', () => {
    const zeroW = createRecordingContext()
    renderEllipse(zeroW.ctx, bounds, { ...entry, x2: entry.x1 })
    expect(zeroW.log).toEqual([])
    const zeroH = createRecordingContext()
    renderEllipse(zeroH.ctx, bounds, { ...entry, y2: entry.y1 })
    expect(zeroH.log).toEqual([])
  })

  it('restores the context when stroke throws', () => {
    const { ctx, log, state } = createRecordingContext({ throwOnStroke: true })
    expect(() => renderEllipse(ctx, bounds, entry)).toThrow('stroke failed')
    expect(calls(log, 'restore')).toHaveLength(1)
    expect(state.depth).toBe(0)
  })

  it('loading utils/ellipse.js alone does not load draw.js or history.js', () => {
    const loaded = []
    jest.resetModules()
    jest.doMock('../draw', () => {
      loaded.push('draw')
      return {}
    })
    jest.doMock('../history', () => {
      loaded.push('history')
      return {}
    })
    try {
      jest.isolateModules(() => {
        require('../ellipse')
      })
      expect(loaded).toEqual([])
    } finally {
      jest.dontMock('../draw')
      jest.dontMock('../history')
    }
    const source = fs.readFileSync(path.join(__dirname, '..', 'ellipse.js'), 'utf8')
    expect(source).not.toMatch(/^\s*import\s/m)
    expect(source).not.toMatch(/require\(/)
  })
})
