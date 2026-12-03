/**
 * @jest-environment jsdom
 */
import React from 'react'
import fs from 'fs'
import path from 'path'
import { render, fireEvent, cleanup } from '@testing-library/react'
import Home from '../index'
import { BACKGROUND_COLOR, getStrokeColor } from '../../utils/draw'

let mockBrushState
jest.mock('react-redux', () => ({
  useSelector: (selector) => selector({ brush: mockBrushState }),
}))
jest.mock('../../components/toolbar/Toolbar', () => () => null)

// Fake 2D context that records the fillStyle in effect for each fillRect call
// and supports save/restore of fillStyle.
function createFakeCtx() {
  const ctx = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    _stack: [],
    fillRectCalls: [],
    save() {
      ctx._stack.push(ctx.fillStyle)
    },
    restore() {
      if (ctx._stack.length) ctx.fillStyle = ctx._stack.pop()
    },
    fillRect: jest.fn((x, y, w, h) => {
      ctx.fillRectCalls.push({ x, y, w, h, fillStyle: ctx.fillStyle })
    }),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    arc: jest.fn(),
    fill: jest.fn(),
  }
  return ctx
}

let fakeCtx
beforeEach(() => {
  fakeCtx = createFakeCtx()
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx)
})
afterEach(() => {
  cleanup()
  jest.restoreAllMocks()
})

const fullCanvas = { x: 0, y: 0, w: 700, h: 500, fillStyle: BACKGROUND_COLOR }

describe('canvas page background handling', () => {
  test('initial fill covers the whole canvas with BACKGROUND_COLOR', () => {
    mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: 'brush' }
    render(<Home />)
    expect(fakeCtx.fillRectCalls[0]).toEqual(fullCanvas)
  })

  test.each(['brush', 'eraser'])(
    'Reset with %s tool fills the full canvas with BACKGROUND_COLOR, regardless of brush color',
    (tool) => {
      mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: tool }
      const { getByText } = render(<Home />)
      fakeCtx.fillRectCalls.length = 0
      fireEvent.click(getByText('Reset'))
      expect(fakeCtx.fillRectCalls).toEqual([fullCanvas])
    }
  )

  test('Reset restores the active tool fill style afterward', () => {
    mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: 'brush' }
    const { getByText } = render(<Home />)
    fireEvent.click(getByText('Reset'))
    expect(fakeCtx.fillStyle).toBe('#ff0000')
  })

  test('eraser stroke color equals the fill/Reset color', () => {
    expect(getStrokeColor('eraser', '#123456')).toBe(BACKGROUND_COLOR)
    expect(getStrokeColor('brush', '#123456')).toBe('#123456')
  })

  test('BACKGROUND_COLOR is the only background literal in page and getStrokeColor', () => {
    const pageSrc = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8')
    const drawSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'utils', 'draw.js'), 'utf8')

    // Page: fill/Reset reference the constant and contain no hard-coded white.
    const fillStyleAssignments = pageSrc.match(/fillStyle\s*=\s*[^;\n]+/g) || []
    const literalAssignments = fillStyleAssignments.filter((a) => /['"`]/.test(a))
    expect(literalAssignments).toEqual([])
    expect(pageSrc).not.toMatch(/#f{3,6}\b/i)
    expect(pageSrc).not.toMatch(/['"]white['"]\s*[;)]/)

    // draw.js: the background literal is defined exactly once, and getStrokeColor uses the constant.
    expect(drawSrc.match(/#ffffff/gi)).toHaveLength(1)
    const fn = drawSrc.match(/export function getStrokeColor[\s\S]*?\n}/)[0]
    expect(fn).toContain('BACKGROUND_COLOR')
    expect(fn).not.toMatch(/['"`]#[0-9a-f]{3,8}['"`]|['"`](white|black)['"`]|rgb|hsl/i)
  })
})
