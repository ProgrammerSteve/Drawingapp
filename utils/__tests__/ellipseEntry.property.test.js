import fc from 'fast-check'
import { isValidEllipseEntry, validateEllipseEntry, MAX_COLOR_LENGTH } from '../ellipse'

const BOUNDS = { width: 700, height: 500 }
const MAX_SIZE = 100

// Adding 0 turns -0 into 0, which keeps JSON round trips exact.
const num = (min, max, opts = {}) =>
  fc.double({ min, max, noNaN: true, noDefaultInfinity: true, ...opts }).map((n) => n + 0)

const colorArb = fc.string({ minLength: 1, maxLength: MAX_COLOR_LENGTH })
const sizeArb = fc.oneof(num(1, MAX_SIZE), fc.integer({ min: 1, max: MAX_SIZE }), fc.constantFrom(1, 100))

// Valid entries: anchor inside the canvas, second corner from -200 to 900 on each axis,
// different from the anchor on both axes.
const validEntryArb = fc
  .record({
    x1: num(0, BOUNDS.width, { maxExcluded: true }),
    y1: num(0, BOUNDS.height, { maxExcluded: true }),
    x2: fc.oneof(num(-200, 900), fc.integer({ min: -200, max: 900 })),
    y2: fc.oneof(num(-200, 900), fc.integer({ min: -200, max: 900 })),
    color: colorArb,
    size: sizeArb,
  })
  .filter((e) => e.x1 !== e.x2 && e.y1 !== e.y2)
  .map((e) => ({ type: 'ellipse', ...e }))

const badNumber = fc.constantFrom(NaN, Infinity, -Infinity, '5', null, undefined, {}, [])

// Each mutation takes a valid entry and breaks exactly one rule.
const mutations = [
  fc.tuple(fc.constantFrom('x1', 'y1', 'x2', 'y2'), badNumber).map(([k, v]) => (e) => ({ ...e, [k]: v })),
  fc.constantFrom(
    (e) => ({ ...e, x1: -1 }),
    (e) => ({ ...e, x1: BOUNDS.width }),
    (e) => ({ ...e, y1: -0.5 }),
    (e) => ({ ...e, y1: BOUNDS.height })
  ),
  fc.constantFrom(
    (e) => ({ ...e, x2: e.x1 }),
    (e) => ({ ...e, y2: e.y1 })
  ),
  fc.oneof(
    fc.constantFrom('', 5, null, undefined, {}),
    fc.string({ minLength: MAX_COLOR_LENGTH + 1, maxLength: MAX_COLOR_LENGTH + 20 })
  ).map((c) => (e) => ({ ...e, color: c })),
  fc.oneof(fc.constantFrom(0, 0.5, 101, -1, NaN, Infinity, '10', null, undefined), num(100.001, 1000))
    .map((s) => (e) => ({ ...e, size: s })),
  fc.constantFrom('stroke', 'fill', 'clear', '', undefined, null).map((t) => (e) => ({ ...e, type: t })),
]
const invalidEntryArb = fc
  .tuple(validEntryArb, fc.oneof(...mutations))
  .map(([entry, mutate]) => mutate(entry))

describe('ellipse entry properties', () => {
  // Feature: ellipse-tool, Property 3: Entry validation
  // **Validates: Requirements 10.1, 10.2, 10.8**
  it('accepts every generated valid entry, including corners outside the canvas', () => {
    fc.assert(
      fc.property(validEntryArb, (entry) => {
        expect(isValidEllipseEntry(entry, BOUNDS, MAX_SIZE)).toBe(true)
        expect(validateEllipseEntry(entry, BOUNDS, MAX_SIZE)).toEqual({ valid: true })
      }),
      { numRuns: 200 }
    )
  })

  it('rejects every mutated invalid entry with a reason', () => {
    fc.assert(
      fc.property(invalidEntryArb, (entry) => {
        expect(isValidEllipseEntry(entry, BOUNDS, MAX_SIZE)).toBe(false)
        const result = validateEllipseEntry(entry, BOUNDS, MAX_SIZE)
        expect(result.valid).toBe(false)
        expect(typeof result.reason).toBe('string')
      }),
      { numRuns: 300 }
    )
  })

  it('rejects non-object values', () => {
    fc.assert(
      fc.property(fc.anything(), (value) => {
        fc.pre(!(value && typeof value === 'object' && value.type === 'ellipse'))
        expect(isValidEllipseEntry(value, BOUNDS, MAX_SIZE)).toBe(false)
      }),
      { numRuns: 100 }
    )
  })

  // Feature: ellipse-tool, Property 4: Entry serialization round trip
  // **Validates: Requirements 10.4**
  it('survives a JSON round trip unchanged and still valid', () => {
    fc.assert(
      fc.property(validEntryArb, (entry) => {
        const copy = JSON.parse(JSON.stringify(entry))
        expect(copy).toEqual(entry)
        expect(isValidEllipseEntry(copy, BOUNDS, MAX_SIZE)).toBe(true)
      }),
      { numRuns: 200 }
    )
  })
})
