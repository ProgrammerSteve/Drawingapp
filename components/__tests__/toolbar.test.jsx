/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, fireEvent, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { createStore, combineReducers } from 'redux'
import brushReducer from '../../redux/reducers/brushReducer'
import Toolbar from '../toolbar/Toolbar'

const renderToolbar = (activeTool) => {
  const store = createStore(combineReducers({ brush: brushReducer }), {
    brush: { brushSize: 10, brushColor: '#000000', activeTool, savedBrushColor: null },
  })
  const utils = render(<Provider store={store}><Toolbar /></Provider>)
  return { store, ...utils }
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
