import {
  BEGIN_STROKE,
  COMMIT_STROKE,
  CANCEL_STROKE,
  UNDO,
  REDO,
  CLEAR_CANVAS,
  RESTORE_HISTORY,
  COMMIT_FILL,
  COMMIT_ELLIPSE,
} from '../types'
import { isValidStroke, isCanvasBlank, isValidEllipseEntry } from '../../utils/history'
import { CANVAS_BOUNDS, MAX_BRUSH_SIZE } from '../../utils/draw'
import { isValidFillEntry } from '../../utils/fill'

const FILL_BOUNDS = { width: 700, height: 500 }

export const HISTORY_LIMIT = 50

export const initialHistoryState = {
  undoStack: [],
  redoStack: [],
  baseHasContent: false,
  strokeActive: false,
  evicted: null,
  lastChange: 'none',
  version: 0,
}

// Pushes an entry onto the undo stack, empties the redo stack and evicts the
// oldest entry when the stack grows past HISTORY_LIMIT.
function pushEntry(state, entry, lastChange) {
  const undoStack = [...state.undoStack, entry]
  let evicted = null
  let baseHasContent = state.baseHasContent
  if (undoStack.length > HISTORY_LIMIT) {
    evicted = undoStack.shift()
    baseHasContent = evicted.type === 'clear' ? false : true
  }
  return {
    ...state,
    undoStack,
    redoStack: [],
    baseHasContent,
    strokeActive: false,
    evicted,
    lastChange,
    version: state.version + 1,
  }
}

export default function historyReducer(state = initialHistoryState, action) {
  switch (action.type) {
    case BEGIN_STROKE:
      if (state.strokeActive) return state
      return { ...state, strokeActive: true }

    case COMMIT_STROKE: {
      if (!isValidStroke(action.payload)) {
        // Invalid stroke: stacks stay as they are, but the stroke has ended.
        return state.strokeActive ? { ...state, strokeActive: false } : state
      }
      return pushEntry(state, action.payload, 'commit')
    }

    case COMMIT_FILL: {
      if (state.strokeActive || !isValidFillEntry(action.payload, FILL_BOUNDS)) return state
      return pushEntry(state, action.payload, 'commit')
    }

    case COMMIT_ELLIPSE: {
      if (!isValidEllipseEntry(action.payload, CANVAS_BOUNDS, MAX_BRUSH_SIZE)) {
        return state.strokeActive ? { ...state, strokeActive: false } : state
      }
      return pushEntry(state, action.payload, 'commit')
    }

    case CANCEL_STROKE:
      return state.strokeActive ? { ...state, strokeActive: false } : state

    case UNDO: {
      if (state.strokeActive || state.undoStack.length === 0) return state
      const undoStack = state.undoStack.slice(0, -1)
      const entry = state.undoStack[state.undoStack.length - 1]
      return {
        ...state,
        undoStack,
        redoStack: [...state.redoStack, entry],
        evicted: null,
        lastChange: 'undo',
        version: state.version + 1,
      }
    }

    case REDO: {
      if (state.strokeActive || state.redoStack.length === 0) return state
      const redoStack = state.redoStack.slice(0, -1)
      const entry = state.redoStack[state.redoStack.length - 1]
      return {
        ...state,
        undoStack: [...state.undoStack, entry],
        redoStack,
        evicted: null,
        lastChange: 'redo',
        version: state.version + 1,
      }
    }

    case CLEAR_CANVAS:
      if (state.strokeActive || isCanvasBlank(state)) return state
      return pushEntry(state, { type: 'clear' }, 'clear')

    case RESTORE_HISTORY: {
      const snapshot = action.payload
      if (!snapshot) return state
      return {
        ...state,
        undoStack: snapshot.undoStack,
        redoStack: snapshot.redoStack,
        baseHasContent: snapshot.baseHasContent,
        evicted: null,
        lastChange: 'restore',
        version: state.version + 1,
      }
    }

    default:
      return state
  }
}
