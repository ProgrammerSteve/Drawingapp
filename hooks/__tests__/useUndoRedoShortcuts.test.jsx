/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, cleanup, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { createStore } from 'redux'
import { useUndoRedoShortcuts } from '../useUndoRedoShortcuts'
import { UNDO } from '../../redux/types'

const Harness = () => {
  useUndoRedoShortcuts()
  return <input data-testid="field" />
}

const setup = () => {
  const actions = []
  const store = createStore((state = {}, action) => {
    actions.push(action)
    return state
  })
  const utils = render(<Provider store={store}><Harness /></Provider>)
  actions.length = 0 // drop the store init action
  return { actions, ...utils }
}

afterEach(cleanup)

describe('useUndoRedoShortcuts', () => {
  test('Ctrl+Z dispatches undo once and calls preventDefault', () => {
    const { actions } = setup()
    const notCancelled = fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    expect(actions).toEqual([{ type: UNDO }])
    expect(notCancelled).toBe(false) // false means preventDefault was called
  })

  test('a repeated keydown dispatches again', () => {
    const { actions } = setup()
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true, repeat: true })
    expect(actions).toHaveLength(2)
  })

  test('a keydown on an input neither dispatches nor prevents default', () => {
    const { actions, getByTestId } = setup()
    const notCancelled = fireEvent.keyDown(getByTestId('field'), { key: 'z', ctrlKey: true })
    expect(actions).toHaveLength(0)
    expect(notCancelled).toBe(true)
  })
})
