import fc from 'fast-check'
import { isValidFillEntry, validateFillEntry } from '../fill'

const BOUNDS = { width: 700, height: 500 }

// Independent oracle for the validity rule.
const expectedValid = (e, b) =>
  e !== null &&
  typeof e === 'object' &&
  e.type === 'fill' &&
  typeof e.x === 'number' && Number.isFinite(e.x) &&
  typeof e.y === 'number' && Number.isFinite(e.y) &&
  e.x >= 0 && e.x < b.width &&
  e.y >= 0 && e.y < b.height &&
  typeof e.color === 'string' && e.color.length >= 1 && e.color.length <= 64

const coordArb = (max) =>
  fc.oneof(
    fc.double({ min: 0, max, maxExcluded: true, noNaN: true }).map((n) => n || 0),
    fc.integer({ min: -5, max: max + 5 }),
    fc.constantFrom(NaN, Infinity, -Infinity, -1, -0.5, max, max - 1, max - 0.001, 0, '5', null, undefined)
  )

const colorArb = fc.oneof(
  fc.string({ minLength: 0, maxLength: 70 }),
  fc.string({ minLength: 64, maxLength: 64 }),
  fc.string({ minLength: 65, maxLength: 65 }),
  fc.constantFrom('#fff', 'red', '', 5, null, undefined)
)

const entryArb = fc.record(
  {
    type: fc.constantFrom('fill', 'stroke', 'clear', '', undefined),
    x: coordArb(BOUNDS.width),
    y: coordArb(BOUNDS.height),
    color: colorArb,
  },
  { requiredKeys: [] }
)

const anyValueArb = fc.oneof(entryArb, fc.anything())

const validEntryArb = fc.record({
  type: fc.constant('fill'),
  x: fc.double({ min: 0, max: BOUNDS.width, maxExcluded: true, noNaN: true }).map((n) => n || 0),
  y: fc.double({ min: 0, max: BOUNDS.height, maxExcluded: true, noNaN: true }).map((n) => n || 0),
  color: fc.string({ minLength: 1, maxLength: 64 }),
})

// Feature: fill-tool, Property 4: Fill entry validation
// **Validates: Requirements 8.1, 8.5**
describe('isValidFillEntry (Property 4)', () => {
  it('is true iff type is fill, x/y finite and in bounds, and color is a 1..64 char string', () => {
    fc.assert(
      fc.property(anyValueArb, (value) => {
        expect(isValidFillEntry(value, BOUNDS)).toBe(expectedValid(value, BOUNDS))
      }),
      { numRuns: 500 }
    )
  })

  it('accepts every generated valid entry and rejects when any one field is broken', () => {
    fc.assert(
      fc.property(validEntryArb, (entry) => {
        expect(isValidFillEntry(entry, BOUNDS)).toBe(true)
        expect(validateFillEntry(entry, BOUNDS)).toEqual({ valid: true })
        expect(isValidFillEntry({ ...entry, type: 'stroke' }, BOUNDS)).toBe(false)
        expect(isValidFillEntry({ ...entry, x: NaN }, BOUNDS)).toBe(false)
        expect(isValidFillEntry({ ...entry, y: Infinity }, BOUNDS)).toBe(false)
        expect(isValidFillEntry({ ...entry, x: BOUNDS.width }, BOUNDS)).toBe(false)
        expect(isValidFillEntry({ ...entry, y: -1 }, BOUNDS)).toBe(false)
        expect(isValidFillEntry({ ...entry, color: '' }, BOUNDS)).toBe(false)
        expect(isValidFillEntry({ ...entry, color: 'a'.repeat(65) }, BOUNDS)).toBe(false)
      }),
      { numRuns: 100 }
    )
  })

  it('validateFillEntry reports a reason exactly when the entry is invalid', () => {
    fc.assert(
      fc.property(anyValueArb, (value) => {
        const result = validateFillEntry(value, BOUNDS)
        expect(result.valid).toBe(expectedValid(value, BOUNDS))
        if (!result.valid) expect(typeof result.reason).toBe('string')
      }),
      { numRuns: 200 }
    )
  })
})

// Feature: fill-tool, Property 5: Fill entry serialization round trip
// **Validates: Requirements 8.3**
describe('fill entry serialization (Property 5)', () => {
  it('JSON round trip yields a deeply equal, still valid entry', () => {
    fc.assert(
      fc.property(validEntryArb, (entry) => {
        const copy = JSON.parse(JSON.stringify(entry))
        expect(copy).toEqual(entry)
        expect(isValidFillEntry(copy, BOUNDS)).toBe(true)
      }),
      { numRuns: 100 }
    )
  })
})
