import fc from 'fast-check'
import brushReducer from '../brushReducer'
import { setBrushSize } from '../../actions/brushActions'

// Feature: eraser-tool, Property 4: Brush size validation accepts only integers in range
// **Validates: Requirements 3.2, 3.3**

const stateArb = fc.record({
  brushSize: fc.integer({ min: 1, max: 100 }),
  brushColor: fc.string(),
  activeTool: fc.constantFrom('brush', 'eraser'),
  savedBrushColor: fc.option(fc.string(), { nil: null }),
})

const validIntArb = fc.integer({ min: 1, max: 100 })

describe('Feature: eraser-tool, Property 4: brush size validation', () => {
  it('accepts integers in [1, 100], as numbers or numeric strings', () => {
    fc.assert(
      fc.property(
        stateArb,
        validIntArb,
        fc.constantFrom('number', 'string'),
        (state, n, form) => {
          const value = form === 'number' ? n : String(n)
          const next = brushReducer(state, setBrushSize(value))
          expect(next.brushSize).toBe(n)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('leaves brushSize unchanged for out-of-range integers', () => {
    fc.assert(
      fc.property(
        stateArb,
        fc.oneof(
          fc.integer({ min: -100000, max: 0 }),
          fc.integer({ min: 101, max: 100000 })
        ),
        (state, n) => {
          expect(brushReducer(state, setBrushSize(n)).brushSize).toBe(state.brushSize)
          expect(brushReducer(state, setBrushSize(String(n))).brushSize).toBe(state.brushSize)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('leaves brushSize unchanged for non-integer values', () => {
    const invalidArb = fc.oneof(
      fc.double({ noNaN: false }).filter((d) => !Number.isInteger(d)),
      fc.double({ min: 1, max: 100, noNaN: true }).filter((d) => !Number.isInteger(d)),
      fc.constantFrom('', 'abc', '1.5', '-3', '1e2', null, undefined, {}, [], true, NaN, Infinity),
      fc.string().filter((s) => !/^\s*\d+\s*$/.test(s))
    )
    fc.assert(
      fc.property(stateArb, invalidArb, (state, v) => {
        expect(brushReducer(state, setBrushSize(v)).brushSize).toBe(state.brushSize)
      }),
      { numRuns: 100 }
    )
  })
})
