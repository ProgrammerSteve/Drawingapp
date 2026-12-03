import {SET_BRUSH_COLOR,SET_BRUSH_SIZE,SET_ACTIVE_TOOL} from '../types'

export const setActiveTool=(tool)=>{
  return({
    type: SET_ACTIVE_TOOL,
    payload: tool,
  })
}

export const setBrushSize=(value)=>{
  return({
    type: SET_BRUSH_SIZE,
    payload: value,
  })
}
export const setBrushColor=(value)=>{
  return({
    type: SET_BRUSH_COLOR,
    payload: value,
  })
}
