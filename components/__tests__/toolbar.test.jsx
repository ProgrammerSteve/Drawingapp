/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, fireEvent, cleanup, act } from '@testing-library/react'
import { commitStroke } from '../../redux/actions/historyActions'
import { UNDO, REDO } from '../../redux/types'
import { Provider } from 'react-redux'
import { createStore, combineReducers } from 'redux'
import brushReducer from '../../redux/reducers/brushReducer'
import historyReducer from '../../redux/reducers/historyReducer'
import Toolbar from '../toolbar/Toolbar'

const renderToolbar = (activeTool) => {
  const store = createStore(combineReducers({ brush: brushReducer, history: historyReducer }), {
    brush: { brushSize: 10, brushColor: '#000000', activeTool, savedBrushColor: null },
  })
  const spy = jest.spyOn(store, 'dispatch')
  const utils = render(<Provider store={store}><Toolbar /></Provider>)
  return { store, spy, ...utils }
}

afterEach(cleanup)

describe('Toolbar', () => {
  test.each(['brush', 'eraser'])('renders one brush and one eraser control, only %s active', (activeTool) => {
    const { container } = renderToolbar(activeTool)
    expect(container.querySelectorAll('[data-tool="brush"]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-tool="eraser"]')).toHaveLength(1)
    const active = container.querySelectorAll('.active')
    expect(active).toHaveLength(1)
    expect(active[0].getAttribute('data-tool')).toBe(activeTool)
  })

  test('clicking a control makes it the active tool', () => {
    const { container, store } = renderToolbar('brush')
    fireEvent.click(container.querySelector('[data-tool="eraser"]'))
    expect(store.getState().brush.activeTool).toBe('eraser')
    expect(container.querySelector('.active').getAttribute('data-tool')).toBe('eraser')
    fireEvent.click(container.querySelector('[data-tool="brush"]'))
    expect(store.getState().brush.activeTool).toBe('brush')
  })
})

describe('Toolbar fill control', () => {
  test('renders exactly one fill control with accessible name "fill tool"', () => {
    const { container, getByRole } = renderToolbar('brush')
    expect(container.querySelectorAll('[data-tool="fill"]')).toHaveLength(1)
    expect(getByRole('button', { name: 'fill tool' }).getAttribute('data-tool')).toBe('fill')
  })

  test.each(['brush', 'eraser', 'fill'])('aria-pressed is true only for the %s control when active', (activeTool) => {
    const { container } = renderToolbar(activeTool)
    ;['brush', 'eraser', 'fill'].forEach((tool) => {
      const el = container.querySelector(`[data-tool="${tool}"]`)
      expect(el.getAttribute('aria-pressed')).toBe(String(tool === activeTool))
    })
    expect(container.querySelector('.active').getAttribute('data-tool')).toBe(activeTool)
  })

  test('clicking the fill control activates it', () => {
    const { container, store } = renderToolbar('brush')
    fireEvent.click(container.querySelector('[data-tool="fill"]'))
    expect(store.getState().brush.activeTool).toBe('fill')
    expect(container.querySelector('[data-tool="fill"]').getAttribute('aria-pressed')).toBe('true')
    expect(container.querySelector('[data-tool="brush"]').getAttribute('aria-pressed')).toBe('false')
  })

  test.each(['Enter', ' '])('key %j on the fill control activates it', (key) => {
    const { container, store } = renderToolbar('eraser')
    const fill = container.querySelector('[data-tool="fill"]')
    expect(fill.getAttribute('tabindex')).toBe('0')
    fireEvent.keyDown(fill, { key })
    expect(store.getState().brush.activeTool).toBe('fill')
  })

  test('re-clicking the active fill control keeps it active', () => {
    const { container, store } = renderToolbar('fill')
    fireEvent.click(container.querySelector('[data-tool="fill"]'))
    expect(store.getState().brush.activeTool).toBe('fill')
    expect(container.querySelector('[data-tool="fill"]').getAttribute('aria-pressed')).toBe('true')
  })
})

describe('Toolbar undo/redo buttons', () => {
  const stroke = { type: 'stroke', points: [{ x: 1, y: 1 }], brushSize: 5, brushColor: '#000000', tool: 'brush' }

  test('exposes buttons with accessible names Undo and Redo', () => {
    const { getByRole } = renderToolbar('brush')
    expect(getByRole('button', { name: 'Undo' })).toBeTruthy()
    expect(getByRole('button', { name: 'Redo' })).toBeTruthy()
  })

  test('both are disabled when the stacks are empty and clicks dispatch nothing', () => {
    const { getByRole, spy } = renderToolbar('brush')
    const undoBtn = getByRole('button', { name: 'Undo' })
    const redoBtn = getByRole('button', { name: 'Redo' })
    expect(undoBtn.disabled).toBe(true)
    expect(redoBtn.disabled).toBe(true)
    fireEvent.click(undoBtn)
    fireEvent.click(redoBtn)
    expect(spy).not.toHaveBeenCalled()
  })

  test('Undo enables after a commit; each click dispatches exactly one action', () => {
    const { getByRole, store, spy } = renderToolbar('brush')
    act(() => { store.dispatch(commitStroke(stroke)) })
    const undoBtn = getByRole('button', { name: 'Undo' })
    const redoBtn = getByRole('button', { name: 'Redo' })
    expect(undoBtn.disabled).toBe(false)
    expect(redoBtn.disabled).toBe(true)

    spy.mockClear()
    fireEvent.click(undoBtn)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenLastCalledWith({ type: UNDO })
    expect(undoBtn.disabled).toBe(true)
    expect(redoBtn.disabled).toBe(false)

    fireEvent.click(redoBtn)
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith({ type: REDO })
    expect(undoBtn.disabled).toBe(false)
    expect(redoBtn.disabled).toBe(true)
  })
})

