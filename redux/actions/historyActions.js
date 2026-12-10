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

export const beginStroke=()=>({
  type: BEGIN_STROKE,
})

export const commitStroke=(stroke)=>({
  type: COMMIT_STROKE,
  payload: stroke,
})

export const cancelStroke=()=>({
  type: CANCEL_STROKE,
})

export const undo=()=>({
  type: UNDO,
})

export const redo=()=>({
  type: REDO,
})

export const clearCanvas=()=>({
  type: CLEAR_CANVAS,
})

export const restoreHistory=(snapshot)=>({
  type: RESTORE_HISTORY,
  payload: snapshot,
})

export const commitFill=(entry)=>({
  type: COMMIT_FILL,
  payload: entry,
})

export const commitEllipse=(entry)=>({
  type: COMMIT_ELLIPSE,
  payload: entry,
})