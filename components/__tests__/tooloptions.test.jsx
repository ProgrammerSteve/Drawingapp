/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { createStore, combineReducers } from 'redux'
import brushReducer from '../../redux/reducers/brushReducer'
import ToolOptions from '../tooloptions/ToolOptions'

const renderOptions = (activeTool) => {
  const store = createStore(combineReducers({ brush: brushReducer }), {
    brush: { brushSize: 10, brushColor: '#000000', activeTool, savedBrushColor: null },
  })
  return render(<Provider store={store}><ToolOptions /></Provider>)
}

afterEach(cleanup)

describe('ToolOptions', () => {
  test('color picker is disabled when eraser is active', () => {
    const { container } = renderOptions('eraser')
    expect(container.querySelector('input[type="color"]').disabled).toBe(true)
  })

  test('color picker is enabled when brush is active', () => {
    const { container } = renderOptions('brush')
    expect(container.querySelector('input[type="color"]').disabled).toBe(false)
  })

  test.each(['brush', 'eraser'])('size controls are shown and enabled for %s', (tool) => {
    const { container } = renderOptions(tool)
    const range = container.querySelector('#brush-size-range')
    const num = container.querySelector('#brush-size-txt')
    expect(range).not.toBeNull()
    expect(num).not.toBeNull()
    expect(range.disabled).toBe(false)
    expect(num.disabled).toBe(false)
  })
})
