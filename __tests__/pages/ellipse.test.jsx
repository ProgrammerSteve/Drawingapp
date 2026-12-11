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
import { undo, redo } from '../../redux/actions/historyActions'
import { BEGIN_STROKE, CANCEL_STROKE, COMMIT_ELLIPSE } from '../../redux/types'

jest.mock('../../components/toolbar/Toolbar', () => () => null)

// Recording 2D context. `log` holds the overlay's clearRect/ellipse/arc calls in order.
const ctxByCanvas = new WeakMap()
let flags
function createCtx(canvas) {
  const log = []
  const ctx = {
    log,
    ellipses: [],
    strokeStyle: '#000000',
    fillStyle: '#000000',
    lineWidth: 1,
    save() {},
    restore() {},
    clip() {},
    rect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    fillRect() {},
    drawImage() {},
    setLineDash() {},
    clearRect: jest.fn(() => log.push('clear')),
    arc: jest.fn(() => log.push('arc')),
    getImageData: jest.fn(() => ({ backup: true })),
    putImageData: jest.fn(),
    ellipse: jest.fn((cx, cy, rx, ry) => {
      if (canvas.dataset.testid === 'outline-overlay' && flags.failPreview) throw new Error('preview boom')
      log.push('ellipse')
      ctx.ellipses.push({ cx, cy, rx, ry, color: ctx.strokeStyle, size: ctx.lineWidth })
    }),
  }
  return ctx
}

let mainCtx
let overlayCtx
beforeEach(() => {
  flags = { failPreview: false }
  mainCtx = null
  overlayCtx = null
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    if (!ctxByCanvas.has(this)) ctxByCanvas.set(this, createCtx(this))
    const ctx = ctxByCanvas.get(this)
    if (this.id === 'myCanvas') mainCtx = ctx
    if (this.dataset.testid === 'outline-overlay') overlayCtx = ctx
    return ctx
  })
})
afterEach(() => {
  cleanup()
  jest.restoreAllMocks()
})

const renderHome = ({ activeTool = 'ellipse', brushColor = '#ff0000', brushSize = 5, hook } = {}) => {
  const store = createStore(rootReducer, {
    brush: { brushSize, brushColor, activeTool, savedBrushColor: null },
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

const pointer = (canvas, type, x, y, props = {}) => {
  const event = createEvent[type](canvas)
  Object.defineProperty(event, 'offsetX', { value: x })
  Object.defineProperty(event, 'offsetY', { value: y })
  Object.keys(props).forEach((key) => Object.defineProperty(event, key, { value: props[key] }))
  fireEvent(canvas, event)
}
const key = (type, k) => fireEvent[type](window, { key: k })
const ofType = (seen, type) => seen.filter((a) => a.type === type)
const commits = (seen) => ofType(seen, COMMIT_ELLIPSE)
const lastEllipse = () => overlayCtx.ellipses[overlayCtx.ellipses.length - 1]

describe('ellipse commit', () => {
  test('press/move/release dispatches beginStroke then one commitEllipse (3.1, 6.3)', () => {
    const { canvas, seen, store } = renderHome({ brushColor: '#00ff00', brushSize: 7 })
    pointer(canvas, 'pointerDown', 10, 20)
    pointer(canvas, 'pointerMove', 50, 40)
    pointer(canvas, 'pointerMove', 100, 80)
    pointer(canvas, 'pointerUp', 110, 90)
    const types = seen.map((a) => a.type)
    expect(types).toEqual([BEGIN_STROKE, COMMIT_ELLIPSE])
    expect(commits(seen)[0].payload).toEqual({
      type: 'ellipse', x1: 10, y1: 20, x2: 110, y2: 90, color: '#00ff00', size: 7,
    })
    expect(store.getState().history.undoStack).toHaveLength(1)
    expect(mainCtx.ellipses).toHaveLength(1)
  })

  test('release at the press point cancels without a commit (6.4, 6.8)', () => {
    const { canvas, seen, store } = renderHome()
    pointer(canvas, 'pointerDown', 10, 20)
    pointer(canvas, 'pointerUp', 10, 20)
    expect(seen.map((a) => a.type)).toEqual([BEGIN_STROKE, CANCEL_STROKE])
    expect(store.getState().history.undoStack).toHaveLength(0)
    expect(mainCtx.ellipses).toHaveLength(0)
  })

  test.each([
    ['zero width', 10, 50],
    ['zero height', 60, 20],
  ])('%s cancels without a commit (6.4)', (name, x, y) => {
    const { canvas, seen } = renderHome()
    pointer(canvas, 'pointerDown', 10, 20)
    pointer(canvas, 'pointerMove', x, y)
    pointer(canvas, 'pointerUp', x, y)
    expect(commits(seen)).toHaveLength(0)
    expect(ofType(seen, CANCEL_STROKE)).toHaveLength(1)
    expect(overlayCtx.log[overlayCtx.log.length - 1]).toBe('clear')
  })

  test('a failing commit restores the backup and shows the alert (7.x, 6.x)', () => {
    const { canvas, getByRole, store, seen } = renderHome({
      hook: (action) => {
        if (action.type === COMMIT_ELLIPSE) throw new Error('boom')
      },
    })
    pointer(canvas, 'pointerDown', 10, 20)
    pointer(canvas, 'pointerUp', 110, 90)
    expect(getByRole('alert').textContent).toBe('The ellipse failed.')
    expect(mainCtx.getImageData).toHaveBeenCalled()
    expect(mainCtx.putImageData).toHaveBeenCalledWith({ backup: true }, 0, 0)
    expect(store.getState().history.undoStack).toHaveLength(0)
    expect(ofType(seen, CANCEL_STROKE)).toHaveLength(1)
  })

  test('a throwing preview does not stop the commit (7.7)', () => {
    flags.failPreview = true
    const { canvas, seen, store } = renderHome()
    pointer(canvas, 'pointerDown', 10, 20)
    pointer(canvas, 'pointerMove', 60, 50)
    pointer(canvas, 'pointerUp', 110, 90)
    expect(commits(seen)).toHaveLength(1)
    expect(store.getState().history.undoStack).toHaveLength(1)
  })
})

// A stray release may dispatch the pre-existing cancelStroke; no drag or commit may start.
const expectNoDrag = (seen) => {
  expect(ofType(seen, BEGIN_STROKE)).toHaveLength(0)
  expect(commits(seen)).toHaveLength(0)
}

describe('ignored presses', () => {
  test('non-primary button starts no drag (3.7)', () => {
    const { canvas, seen } = renderHome()
    pointer(canvas, 'pointerDown', 10, 20, { button: 2 })
    pointer(canvas, 'pointerUp', 110, 90, { button: 2 })
    expectNoDrag(seen)
  })

  test('press outside the canvas starts no drag (3.9)', () => {
    const { canvas, seen } = renderHome()
    pointer(canvas, 'pointerDown', -1, 20, { button: 0 })
    pointer(canvas, 'pointerDown', 700, 20, { button: 0 })
    pointer(canvas, 'pointerDown', 10, 500, { button: 0 })
    pointer(canvas, 'pointerUp', 110, 90)
    expectNoDrag(seen)
  })

  test('a second press keeps the existing drag and anchor (3.8, 6.7)', () => {
    const { canvas, seen } = renderHome()
    pointer(canvas, 'pointerDown', 10, 20, { button: 0 })
    pointer(canvas, 'pointerDown', 300, 300, { button: 0 })
    expect(ofType(seen, BEGIN_STROKE)).toHaveLength(1)
    pointer(canvas, 'pointerUp', 110, 90)
    expect(commits(seen)[0].payload).toMatchObject({ x1: 10, y1: 20, x2: 110, y2: 90 })
  })

  test('pointer move without a press draws no preview and dispatches nothing', () => {
    const { canvas, seen } = renderHome()
    pointer(canvas, 'pointerMove', 50, 50)
    expect(seen).toEqual([])
    expect(overlayCtx.ellipses).toHaveLength(0)
  })
})

describe('Shift handling', () => {
  test('Shift held on press gives a circle from the first move (4.7)', () => {
    const { canvas } = renderHome()
    pointer(canvas, 'pointerDown', 10, 10, { shiftKey: true })
    pointer(canvas, 'pointerMove', 110, 60, { shiftKey: true })
    expect(lastEllipse()).toMatchObject({ cx: 60, cy: 60, rx: 50, ry: 50 })
  })

  test('Shift keydown and keyup redraw the preview without a pointer move (4.4, 4.5)', () => {
    const { canvas } = renderHome()
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerMove', 110, 60)
    expect(lastEllipse()).toMatchObject({ cx: 60, cy: 35, rx: 50, ry: 25 })
    const count = overlayCtx.ellipses.length
    key('keyDown', 'Shift')
    expect(overlayCtx.ellipses).toHaveLength(count + 1)
    expect(lastEllipse()).toMatchObject({ cx: 60, cy: 60, rx: 50, ry: 50 })
    key('keyUp', 'Shift')
    expect(overlayCtx.ellipses).toHaveLength(count + 2)
    expect(lastEllipse()).toMatchObject({ cx: 60, cy: 35, rx: 50, ry: 25 })
  })

  test('shiftKey at release decides the committed point (4.6)', () => {
    const a = renderHome()
    pointer(a.canvas, 'pointerDown', 10, 10)
    pointer(a.canvas, 'pointerMove', 110, 60)
    pointer(a.canvas, 'pointerUp', 110, 60, { shiftKey: true })
    expect(commits(a.seen)[0].payload).toMatchObject({ x2: 110, y2: 110 })
    cleanup()

    const b = renderHome()
    pointer(b.canvas, 'pointerDown', 10, 10)
    key('keyDown', 'Shift')
    pointer(b.canvas, 'pointerMove', 110, 60, { shiftKey: true })
    pointer(b.canvas, 'pointerUp', 110, 60, { shiftKey: false })
    expect(commits(b.seen)[0].payload).toMatchObject({ x2: 110, y2: 60 })
  })

  test('window blur clears Shift (4.x)', () => {
    const { canvas, seen } = renderHome()
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerMove', 110, 60)
    key('keyDown', 'Shift')
    fireEvent.blur(window)
    // The release carries no shiftKey value, so the stored Shift state decides.
    pointer(canvas, 'pointerUp', 110, 60, { shiftKey: undefined })
    expect(commits(seen)[0].payload).toMatchObject({ x2: 110, y2: 60 })
  })
})

describe('cancelling a drag', () => {
  const start = () => {
    const view = renderHome()
    pointer(view.canvas, 'pointerDown', 10, 10)
    pointer(view.canvas, 'pointerMove', 110, 60)
    expect(overlayCtx.ellipses.length).toBeGreaterThan(0)
    return view
  }
  const expectCancelled = ({ seen, store }) => {
    expect(ofType(seen, CANCEL_STROKE)).toHaveLength(1)
    expect(commits(seen)).toHaveLength(0)
    expect(store.getState().history.undoStack).toHaveLength(0)
    expect(overlayCtx.log[overlayCtx.log.length - 1]).toBe('clear')
    expect(mainCtx.ellipses).toHaveLength(0)
    // A later release must not commit.
    pointer(document.querySelector('#myCanvas'), 'pointerUp', 110, 60)
    expect(commits(seen)).toHaveLength(0)
  }

  test('Escape (6.1, 12.5)', () => {
    const view = start()
    key('keyDown', 'Escape')
    expectCancelled(view)
    expect(commits(view.seen)).toHaveLength(0)
  })

  test('pointercancel (6.1)', () => {
    const view = start()
    pointer(view.canvas, 'pointerCancel', 50, 50)
    expectCancelled(view)
  })

  test('pointer leave (6.2)', () => {
    const view = start()
    pointer(view.canvas, 'pointerOut', 50, 50)
    expectCancelled(view)
  })

  test('tool change (2.9, 6.1)', () => {
    const view = start()
    act(() => {
      view.store.dispatch(setActiveTool('brush'))
    })
    expectCancelled(view)
  })

  test('a new drag can start after a cancel (6.6)', () => {
    const view = start()
    key('keyDown', 'Escape')
    pointer(view.canvas, 'pointerDown', 200, 200)
    pointer(view.canvas, 'pointerUp', 250, 260)
    expect(commits(view.seen)[0].payload).toMatchObject({ x1: 200, y1: 200, x2: 250, y2: 260 })
  })
})

describe('overlay', () => {
  test('the preview is cleared before each redraw (7.2)', () => {
    const { canvas } = renderHome()
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerMove', 50, 50)
    pointer(canvas, 'pointerMove', 80, 70)
    pointer(canvas, 'pointerMove', 90, 90)
    const log = overlayCtx.log
    log.forEach((op, i) => {
      if (op === 'ellipse') expect(log[i - 1]).toBe('clear')
    })
    expect(log.filter((op) => op === 'ellipse')).toHaveLength(3)
  })

  test('no eraser outline for the ellipse tool, even when moving or dragging (7.6)', () => {
    const { canvas } = renderHome()
    pointer(canvas, 'pointerEnter', 30, 30)
    pointer(canvas, 'pointerMove', 40, 40)
    pointer(canvas, 'pointerDown', 40, 40)
    pointer(canvas, 'pointerMove', 90, 90)
    expect(overlayCtx.arc).not.toHaveBeenCalled()
    expect(mainCtx.arc).not.toHaveBeenCalled()
  })

  test('a color change during a drag redraws the preview and the commit uses it (7.9)', () => {
    const { canvas, store, seen } = renderHome({ brushColor: '#ff0000' })
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerMove', 110, 60)
    expect(lastEllipse().color).toBe('#ff0000')
    const count = overlayCtx.ellipses.length
    act(() => {
      store.dispatch(setBrushColor('#0000ff'))
    })
    expect(overlayCtx.ellipses.length).toBeGreaterThan(count)
    expect(lastEllipse().color).toBe('#0000ff')
    pointer(canvas, 'pointerUp', 110, 60)
    expect(commits(seen)[0].payload.color).toBe('#0000ff')
  })

  test('the preview is not drawn for a zero-size box (7.5)', () => {
    const { canvas } = renderHome()
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerMove', 10, 60)
    expect(overlayCtx.ellipses).toHaveLength(0)
  })
})

describe('cursor', () => {
  test('crosshair for ellipse, different for brush and fill (1.8, 1.9)', () => {
    const { canvas, store } = renderHome()
    expect(canvas.style.cursor).toBe('crosshair')
    act(() => {
      store.dispatch(setActiveTool('brush'))
    })
    expect(canvas.style.cursor).not.toBe('crosshair')
    act(() => {
      store.dispatch(setActiveTool('fill'))
    })
    expect(canvas.style.cursor).not.toBe('crosshair')
    act(() => {
      store.dispatch(setActiveTool('ellipse'))
    })
    expect(canvas.style.cursor).toBe('crosshair')
  })
})

describe('history requests during a drag', () => {
  test('undo, redo and Reset are ignored (8.7)', () => {
    const { canvas, store, getByText } = renderHome()
    pointer(canvas, 'pointerDown', 10, 10)
    pointer(canvas, 'pointerUp', 110, 60)
    const before = store.getState().history
    expect(before.undoStack).toHaveLength(1)

    pointer(canvas, 'pointerDown', 20, 20)
    pointer(canvas, 'pointerMove', 90, 90)
    act(() => {
      store.dispatch(undo())
      store.dispatch(redo())
    })
    fireEvent.click(getByText('Reset'))
    const during = store.getState().history
    expect(during.undoStack).toEqual(before.undoStack)
    expect(during.redoStack).toEqual(before.redoStack)

    pointer(canvas, 'pointerUp', 90, 90)
    expect(store.getState().history.undoStack).toHaveLength(2)
  })
})
