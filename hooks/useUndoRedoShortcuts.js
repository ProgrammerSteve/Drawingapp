import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { undo, redo } from '../redux/actions/historyActions'
import { getShortcutAction, isEditableTarget } from '../utils/shortcuts'

// Registers a single window keydown listener for undo/redo shortcuts.
// event.repeat is intentionally not checked, so held keys keep dispatching.
export const useUndoRedoShortcuts = () => {
  const dispatch = useDispatch()

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (isEditableTarget(event.target)) return
      const action = getShortcutAction(event)
      if (!action) return
      event.preventDefault()
      dispatch(action === 'undo' ? undo() : redo())
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [dispatch])
}

export default useUndoRedoShortcuts
