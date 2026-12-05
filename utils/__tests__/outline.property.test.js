import fc from 'fast-check'
import {
  INITIAL_POINTER_STATE,
  reducePointer,
  getOutlineShape,
  OUTLINE_COLOR,
} from '../outline'

const finiteCoord = fc.integer({ min: -500, max: 1500 })
const badCoord = fc.constantFrom(NaN, Infinity, -Infinity)
const coord = fc.oneof({ weight: 4, arbitrary: finiteCoord }, { weight: 1, arbitrary: badCoord })
const eventArb = fc.record({
  type: fc.constantFrom('move', 'enter', 'leave', 'down', 'up'),
  x: coord,
  y: coord,
})
const toolArb = fc.constantFrom('brush', 'eraser')
const sizeArb = fc.integer({ min: 1, max: 100 })

// Feature: eraser-outline, Property 1: Outline visibility and position follow tool and pointer
describe('Property 1: Outline visibility and position follow tool and pointer', () => {
  it('matches a reference model over mixed event sequences', () => {
    // **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 4.5**
    fc.assert(
      fc.property(
        fc.array(eventArb, { maxLength: 40 }),
        toolArb,
        sizeArb,
        (events, tool, size) => {
          let pointer = INITIAL_POINTER_STATE
          let last = null
          let inside = false
          for (const e of events) {
            pointer = reducePointer(pointer, e)
            if (e.type === 'up') continue
            if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) continue
            if (e.type === 'leave') {
              inside = false
            } else {
              last = { x: e.x, y: e.y }
              inside = true
            }
          }
          const shape = getOutlineShape({ activeTool: tool, brushSize: size, pointer })
          if (tool === 'eraser' && inside && last) {
            expect(shape).toEqual({
              cx: last.x,
              cy: last.y,
              radius: size / 2,
              lineWidth: 1,
              color: OUTLINE_COLOR,
            })
          } else {
            expect(shape).toBeNull()
          }
        }
      ),
      { numRuns: 200 }
    )
  })
})

// Properties 2 and 3 are appended below.

// Feature: eraser-outline, Property 2: Non-finite coordinates are ignored
describe('Property 2: Non-finite coordinates are ignored', () => {
  const pointerStateArb = fc.oneof(
    fc.constant(INITIAL_POINTER_STATE),
    fc.record({ x: finiteCoord, y: finiteCoord, inside: fc.boolean() })
  )
  const typeArb = fc.constantFrom('move', 'enter', 'leave', 'down', 'up')
  const nonFiniteEventArb = fc
    .record({ type: typeArb, x: coord, y: coord, badX: badCoord, badY: badCoord, which: fc.constantFrom('x', 'y', 'both') })
    .map(({ type, x, y, badX, badY, which }) => ({
      type,
      x: which === 'y' ? x : badX,
      y: which === 'x' ? y : badY,
    }))

  it('returns the same state object and does not throw', () => {
    // **Validates: Requirements 4.2, 4.3**
    fc.assert(
      fc.property(pointerStateArb, nonFiniteEventArb, (state, event) => {
        let result
        expect(() => {
          result = reducePointer(state, event)
        }).not.toThrow()
        expect(result).toBe(state)
      }),
      { numRuns: 200 }
    )
  })

  it('keeps the outline hidden from the initial state', () => {
    // **Validates: Requirements 4.2, 4.3**
    fc.assert(
      fc.property(nonFiniteEventArb, toolArb, sizeArb, (event, tool, size) => {
        const pointer = reducePointer(INITIAL_POINTER_STATE, event)
        expect(pointer).toBe(INITIAL_POINTER_STATE)
        expect(getOutlineShape({ activeTool: tool, brushSize: size, pointer })).toBeNull()
      }),
      { numRuns: 200 }
    )
  })
})

// Feature: eraser-outline, Property 3: Outline shape matches the brush size and is a 1 screen pixel black stroke
describe('Property 3: Outline shape matches the brush size and is a 1 screen pixel black stroke', () => {
  const anySizeArb = fc.oneof(fc.integer({ min: -5, max: 200 }), fc.constant(1))
  const scaleArb = fc.double({ min: 0.1, max: 10, noNaN: true })

  it('has diameter equal to brush size, black color and 1 screen pixel line width', () => {
    // **Validates: Requirements 2.1, 2.2, 2.4, 2.6, 4.4**
    fc.assert(
      fc.property(finiteCoord, finiteCoord, anySizeArb, scaleArb, (x, y, size, scale) => {
        const shape = getOutlineShape({
          activeTool: 'eraser',
          brushSize: size,
          pointer: { x, y, inside: true },
          scale,
        })
        expect(shape).not.toBeNull()
        expect(shape.radius * 2).toBe(size)
        expect(shape.color).toBe('#000000')
        expect(Math.abs(shape.lineWidth * scale - 1)).toBeLessThan(1e-9)
      }),
      { numRuns: 200 }
    )
  })
})
