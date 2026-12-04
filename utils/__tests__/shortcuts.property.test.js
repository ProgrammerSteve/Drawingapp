import fc from 'fast-check'
import { getShortcutAction, isEditableTarget } from '../shortcuts'

// Feature: undo-redo, Property 14: Shortcut keys map to the right action
// **Validates: Requirements 5.1, 5.2, 5.6**
describe('getShortcutAction (Property 14)', () => {
  const keyArb = fc.oneof(
    fc.constantFrom('z', 'Z', 'y', 'Y', 'x', 'Enter', 'Escape', ' '),
    fc.string({ maxLength: 3 })
  )

  const expected = ({ key, ctrlKey, metaKey, shiftKey, altKey }) => {
    const isZ = key === 'z' || key === 'Z'
    const isY = key === 'y' || key === 'Y'
    const mod = ctrlKey || metaKey
    if (!altKey && mod && !shiftKey && isZ) return 'undo'
    if (!altKey && ((mod && shiftKey && isZ) || (ctrlKey && !shiftKey && isY))) {
      return 'redo'
    }
    return null
  }

  it('maps key and modifier combinations to undo, redo, or null', () => {
    fc.assert(
      fc.property(
        keyArb,
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        fc.boolean(),
        (key, ctrlKey, metaKey, shiftKey, altKey, repeat) => {
          const event = { key, ctrlKey, metaKey, shiftKey, altKey, repeat }
          const result = getShortcutAction(event)
          expect(result).toBe(expected(event))
          // The repeat flag never changes the result.
          expect(getShortcutAction({ ...event, repeat: !repeat })).toBe(result)
        }
      ),
      { numRuns: 100 }
    )
  })
})

// Feature: undo-redo, Property 15: Editable targets are never intercepted
// **Validates: Requirements 5.3**
describe('isEditableTarget (Property 15)', () => {
  const tagArb = fc.constantFrom('INPUT', 'TEXTAREA', 'input', 'DIV', 'SPAN', 'BUTTON', 'CANVAS', 'P')
  const attrArb = fc.constantFrom(undefined, 'true', '', 'plaintext-only', 'false', 'inherit')
  const nodeArb = fc.record({ tagName: tagArb, attr: attrArb })

  // Builds a chain of element descriptions; index 0 is the target.
  const build = (nodes) => {
    let parent = null
    for (let i = nodes.length - 1; i >= 0; i--) {
      const { tagName, attr } = nodes[i]
      parent = {
        tagName,
        parentElement: parent,
        getAttribute: (name) => (name === 'contenteditable' && attr !== undefined ? attr : null),
      }
    }
    return parent
  }

  // Independent model: nearest decisive ancestor wins.
  const expected = (nodes) => {
    for (const { tagName, attr } of nodes) {
      const tag = tagName.toLowerCase()
      if (tag === 'input' || tag === 'textarea') return true
      if (attr === 'false') return false
      if (attr === 'true' || attr === '' || attr === 'plaintext-only') return true
    }
    return false
  }

  it('is true exactly for inputs, textareas, and (inherited) content-editable elements', () => {
    fc.assert(
      fc.property(fc.array(nodeArb, { minLength: 1, maxLength: 4 }), (nodes) => {
        expect(isEditableTarget(build(nodes))).toBe(expected(nodes))
      }),
      { numRuns: 100 }
    )
  })

  it('is false when there is no target', () => {
    expect(isEditableTarget(null)).toBe(false)
    expect(isEditableTarget(undefined)).toBe(false)
  })
})
