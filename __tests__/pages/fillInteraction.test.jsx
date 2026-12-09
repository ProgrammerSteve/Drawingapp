/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, fireEvent, createEvent, cleanup, act } from '@testing-library/react'
import { Provider } from 'react-redux'
import { createStore } from 'redux'
import Home from '../../pages/index'
import rootReducer from '../../redux/reducers'
import { setActiveTool, setBrushColor } from '../../redux/actions/brushActions'
import { undo } from '../../redux/actions/historyActions'
import { COMMIT_FILL } from '../../redux/types'
import { BACKGROUND_COLOR } from '../../utils/draw'

jest.mock('../../components/toolbar/Toolbar', () => () => null)

const NAMED = { red: [255, 0, 0], blue: [0, 0, 255], green: [0, 128, 0], white: [255, 255, 255], black: [0, 0, 0] }
const parseColor = (value) => {
  if (typeof value !== 'string') return null
  const v = value.trim().toLowerCase()
  if (NAMED[v]) return NAMED[v]
  let m = /^#([0-9a-f]{6})$/.exec(v)
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16))
  m = /^#([0-9a-f]{3})$/.exec(v)
  if (m) return m[1].split('').map((c) => parseInt(c + c, 16))
  return null
}
const toHex = (rgb) => '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')

// Real pixel-buffer 2D context, so fills, backups and replay behave for real.
const ctxByCanvas = new WeakMap()
function createPixelCtx(canvas) {
  const width = canvas.width
  const height = canvas.height
  let rgb = [0, 0, 0]
  const ctx = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
    get fillStyle() {
      return toHex(rgb)
    },
    set fillStyle(value) {
      const parsed = parseColor(value)
      if (parsed) rgb = parsed
    },
    strokeStyle: '#000000',
    lineWidth: 1,
    _stack: [],
    save() {
      ctx._stack.push(rgb)
    },
    restore() {
      if (ctx._stack.length) rgb = ctx._stack.pop()
    },
    fillRect(x, y, w, h) {
      for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy++) {
        for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx++) {
          ctx.data.set([rgb[0], rgb[1], rgb[2], 255], (yy * width + xx) * 4)
        }
      }
    },
    clearRect(x, y, w, h) {
      for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy++) {
        for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx++) {
          ctx.data.set([0, 0, 0, 0], (yy * width + xx) * 4)
        }
      }
    },
    getImageData: jest.fn((x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(ctx.data) })),
    putImageData: jest.fn((img) => {
      ctx.data.set(img.data)
    }),
    drawImage(source) {
      const src = ctxByCanvas.get(source)
      if (src) ctx.data.set(src.data)
    },
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    arc: jest.fn(),
    fill: jest.fn(),
    pixel(x, y) {
      const i = (y * width + x) * 4
      return Array.from(ctx.data.slice(i, i + 4))
    },
  }
  return ctx
}

const BG = [...parseColor(BACKGROUND_COLOR), 255]

let mainCtx
beforeEach(() => {
  mainCtx = null
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    if (!ctxByCanvas.has(this)) ctxByCanvas.set(this, createPixelCtx(this))
    const ctx = ctxByCanvas.get(this)
    if (this.id === 'myCanvas') mainCtx = ctx
    return ctx
  })
})
afterEach(() => {
  cleanup()
  jest.restoreAllMocks()
})

const renderHome = ({ activeTool = 'fill', brushColor = '#ff0000', hook } = {}) => {
  const store = createStore(rootReducer, {
    brush: { brushSize: 5, brushColor, activeTool, savedBrushColor: null },
  })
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
  return { ...view, store, seen, canvas: view.container.querySelector('#myCanvas') }
}

const pointer = (canvas, type, x, y) => {
  const event = createEvent[type](canvas)
  Object.defineProperty(event, 'offsetX', { value: x })
  Object.defineProperty(event, 'offsetY', { value: y })
  fireEvent(canvas, event)
}
const fills = (seen) => seen.filter((a) => a.type === COMMIT_FILL)

describe('fill interaction on the page', () => {
  test('pointer down dispatches commitFill once and fills the region (2.1)', () => {
    const { canvas, seen, store } = renderHome()
    pointer(canvas, 'pointerDown', 10, 20)
    expect(fills(seen)).toHaveLength(1)
    expect(fills(seen)[0].payload).toEqual({ type: 'fill', x: 10, y: 20, color: '#ff0000' })
    expect(store.getState().history.undoStack).toHaveLength(1)
    expect(mainCtx.pixel(300, 300)).toEqual([255, 0, 0, 255])
  })

  test('pointer down in fill mode starts no stroke', () => {
    const { canvas, seen } = renderHome()
    pointer(canvas, 'pointerDown', 10, 20)
    expect(seen.filter((a) => /STROKE/.test(a.type))).toEqual([])
  })

  test('pointer move in fill mode dispatches nothing and leaves pixels alone (2.7)', () => {
    const { canvas, seen } = renderHome()
    const before = seen.length
    mainCtx.putImageData.mockClear()
    pointer(canvas, 'pointerMove', 30, 30)
    pointer(canvas, 'pointerMove', 40, 50)
    expect(seen.length).toBe(before)
    expect(mainCtx.putImageData).not.toHaveBeenCalled()
    expect(mainCtx.pixel(40, 50)).toEqual(BG)
  })

  test('a fill that changes nothing dispatches nothing (3.3)', () => {
    const { canvas, seen, store } = renderHome({ brushColor: BACKGROUND_COLOR })
    pointer(canvas, 'pointerDown', 10, 20)
    expect(fills(seen)).toHaveLength(0)
    expect(store.getState().history.undoStack).toHaveLength(0)
  })

  test('a thrown error restores the backup and shows an alert (3.6)', () => {
    const { canvas, getByRole, store } = renderHome({
      hook: (action) => {
        if (action.type === COMMIT_FILL) throw new Error('boom')
      },
    })
    pointer(canvas, 'pointerDown', 10, 20)
    expect(getByRole('alert').textContent).toBe('The fill failed.')
    expect(mainCtx.putImageData).toHaveBeenCalledTimes(2)
    expect(mainCtx.pixel(300, 300)).toEqual(BG)
    expect(store.getState().history.undoStack).toHaveLength(0)
  })

  test('an invalid color shows an alert and changes nothing (3.6)', () => {
    const { canvas, getByRole, seen } = renderHome({ brushColor: 'notacolor' })
    pointer(canvas, 'pointerDown', 10, 20)
    expect(getByRole('alert').textContent).toBe('The color is invalid.')
    expect(fills(seen)).toHaveLength(0)
    expect(mainCtx.pixel(300, 300)).toEqual(BG)
  })

  test('a later successful fill clears the alert', () => {
    const { canvas, queryByRole, store } = renderHome({ brushColor: 'notacolor' })
    pointer(canvas, 'pointerDown', 10, 20)
    expect(queryByRole('alert')).not.toBeNull()
    act(() => {
      store.dispatch(setBrushColor('#00ff00'))
    })
    pointer(canvas, 'pointerDown', 10, 20)
    expect(queryByRole('alert')).toBeNull()
  })
})

describe('fill cursor', () => {
  test('differs for fill and reverts on tool change (7.5, 7.6)', () => {
    const { canvas, store } = renderHome()
    const fillCursor = canvas.style.cursor
    expect(fillCursor).toMatch(/crosshair|data:image\/svg\+xml/)
    act(() => {
      store.dispatch(setActiveTool('brush'))
    })
    expect(canvas.style.cursor).toBe('pointer')
    act(() => {
      store.dispatch(setActiveTool('eraser'))
    })
    expect(canvas.style.cursor).toBe('pointer')
    act(() => {
      store.dispatch(setActiveTool('fill'))
    })
    expect(canvas.style.cursor).toBe(fillCursor)
  })

  test('brush tool uses the pointer cursor from the start', () => {
    const { canvas } = renderHome({ activeTool: 'brush' })
    expect(canvas.style.cursor).toBe('pointer')
  })
})

describe('Reset and undo with fills', () => {
  test('Reset after fills pushes one clear entry; undo restores the fills by replay (6.4, 6.5)', () => {
    const { canvas, getByText, store } = renderHome()
    pointer(canvas, 'pointerDown', 10, 10)
    act(() => {
      store.dispatch(setBrushColor('#0000ff'))
    })
    pointer(canvas, 'pointerDown', 10, 10)
    const { undoStack: beforeReset } = store.getState().history
    expect(beforeReset.map((e) => e.type)).toEqual(['fill', 'fill'])
    expect(mainCtx.pixel(300, 300)).toEqual([0, 0, 255, 255])

    fireEvent.click(getByText('Reset'))
    const afterReset = store.getState().history.undoStack
    expect(afterReset).toHaveLength(3)
    expect(afterReset.filter((e) => e.type === 'clear')).toHaveLength(1)
    expect(afterReset[2].type).toBe('clear')
    expect(mainCtx.pixel(300, 300)).toEqual(BG)

    act(() => {
      store.dispatch(undo())
    })
    expect(store.getState().history.undoStack.map((e) => e.type)).toEqual(['fill', 'fill'])
    expect(mainCtx.pixel(300, 300)).toEqual([0, 0, 255, 255])
  })
})
