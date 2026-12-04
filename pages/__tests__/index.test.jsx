/**
 * @jest-environment jsdom
 */
import React from 'react'
import fs from 'fs'
import path from 'path'
import { render, fireEvent, createEvent, cleanup, act } from '@testing-library/react'
import Home from '../index'
import { commitStroke, undo } from '../../redux/actions/historyActions'
import { setActiveTool, setBrushColor } from '../../redux/actions/brushActions'
import { CLEAR_CANVAS, RESTORE_HISTORY } from '../../redux/types'
import { Provider } from 'react-redux'
import { createStore } from 'redux'
import rootReducer from '../../redux/reducers'
import { BACKGROUND_COLOR, getStrokeColor } from '../../utils/draw'

let mockBrushState
const renderHome = () => {
  const store = createStore(rootReducer, { brush: { savedBrushColor: null, ...mockBrushState } })
  const view = render(
    <Provider store={store}>
      <Home />
    </Provider>
  )
  return { ...view, store }
}
const drawStroke = (store) =>
  act(() => {
    store.dispatch(
      commitStroke({ type: 'stroke', points: [{ x: 5, y: 5 }], brushSize: 5, brushColor: '#ff0000', tool: 'brush' })
    )
  })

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
    drawImage: jest.fn(),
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

// Renders Home with a store whose dispatch is wrapped so tests can record
// actions or make selected ones throw.
const renderWithDispatchHook = (hook) => {
  const store = createStore(rootReducer, { brush: { savedBrushColor: null, ...mockBrushState } })
  const original = store.dispatch
  const seen = []
  store.dispatch = (action) => {
    seen.push(action)
    if (hook) hook(action)
    return original(action)
  }
  const view = render(
    <Provider store={store}>
      <Home />
    </Provider>
  )
  return { ...view, store, seen }
}

// React derives onPointerLeave from pointerout, so leave is simulated with pointerOut.
// jsdom's generic events carry no offsetX/offsetY, so add them explicitly.
const pointer = (canvas, type, x, y) => {
  const event = createEvent[type](canvas)
  Object.defineProperty(event, 'offsetX', { value: x })
  Object.defineProperty(event, 'offsetY', { value: y })
  fireEvent(canvas, event)
}

const fullCanvas = { x: 0, y: 0, w: 700, h: 500, fillStyle: BACKGROUND_COLOR }

describe('canvas page background handling', () => {
  test('initial fill covers the whole canvas with BACKGROUND_COLOR', () => {
    mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: 'brush' }
    renderHome()
    expect(fakeCtx.fillRectCalls[0]).toEqual(fullCanvas)
  })

  test.each(['brush', 'eraser'])(
    'Reset with %s tool fills the full canvas with BACKGROUND_COLOR, regardless of brush color',
    (tool) => {
      mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: tool }
      const { getByText, store } = renderHome()
      drawStroke(store)
      fakeCtx.fillRectCalls.length = 0
      fireEvent.click(getByText('Reset'))
      expect(fakeCtx.fillRectCalls).toEqual([fullCanvas])
    }
  )

  test('Reset restores the active tool fill style afterward', () => {
    mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: 'brush' }
    const { getByText, store } = renderHome()
    drawStroke(store)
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

describe('undo-redo page behavior', () => {
  test('stroke style is captured at press, not at release (7.4)', () => {
    mockBrushState = { brushSize: 7, brushColor: '#00ff00', activeTool: 'brush' }
    const { container, store } = renderHome()
    const canvas = container.querySelector('canvas')
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerMove', 20, 20)
    act(() => {
      store.dispatch(setActiveTool('eraser'))
      store.dispatch(setBrushColor('#0000ff'))
    })
    pointer(canvas, 'pointerUp', 30, 30)
    const { undoStack } = store.getState().history
    expect(undoStack).toHaveLength(1)
    expect(undoStack[0]).toMatchObject({ type: 'stroke', tool: 'brush', brushColor: '#00ff00', brushSize: 7 })
  })

  test('pointer leave commits the stroke', () => {
    mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: 'brush' }
    const { container, store } = renderHome()
    const canvas = container.querySelector('canvas')
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerMove', 15, 15)
    pointer(canvas, 'pointerOut', 15, 15)
    const { undoStack, strokeActive } = store.getState().history
    expect(undoStack).toHaveLength(1)
    expect(undoStack[0].points).toEqual([{ x: 10, y: 10 }, { x: 15, y: 15 }])
    expect(strokeActive).toBe(false)
  })

  test('replay failure dispatches restoreHistory and leaves the visible canvas untouched (2.5)', () => {
    mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: 'brush' }
    const { store, seen } = renderWithDispatchHook()
    drawStroke(store)
    const before = store.getState().history
    fakeCtx.drawImage.mockClear()
    fakeCtx.fillRect.mockImplementation(() => {
      throw new Error('replay failed')
    })
    act(() => {
      store.dispatch(undo())
    })
    const restore = seen.find((a) => a.type === RESTORE_HISTORY)
    expect(restore).toBeDefined()
    expect(fakeCtx.drawImage).not.toHaveBeenCalled()
    const after = store.getState().history
    expect(after.undoStack).toEqual(before.undoStack)
    expect(after.redoStack).toEqual([])
  })

  test('a throwing CLEAR_CANVAS dispatch shows an error and keeps history unchanged (8.5)', () => {
    mockBrushState = { brushSize: 5, brushColor: '#ff0000', activeTool: 'brush' }
    const { getByText, queryByText, store } = renderWithDispatchHook((action) => {
      if (action.type === CLEAR_CANVAS) throw new Error('boom')
    })
    drawStroke(store)
    const before = store.getState().history
    fakeCtx.fillRectCalls.length = 0
    fireEvent.click(getByText('Reset'))
    expect(queryByText('The canvas could not be cleared.')).not.toBeNull()
    expect(store.getState().history).toBe(before)
    expect(fakeCtx.fillRectCalls).toEqual([])
  })
})

