import {SET_BRUSH_COLOR,SET_BRUSH_SIZE,SET_ACTIVE_TOOL} from '../types'
import {validateBrushSize} from '../../utils/draw'

const initialState = {
    brushSize:10,
    brushColor:'black',
    activeTool:'brush',
    savedBrushColor:null,
}

const TOOLS = ['brush', 'eraser', 'fill', 'ellipse']

export default function(state = initialState, action){
    switch(action.type){
        case SET_BRUSH_COLOR:
            if (state.activeTool === 'eraser') return state
            return {
                ...state,
                brushColor:action.payload,
            }
        case SET_BRUSH_SIZE: {
            const size = validateBrushSize(action.payload)
            if (size === null) return state
            return {
              ...state,
              brushSize:size,
            }
        }
        case SET_ACTIVE_TOOL: {
            const tool = action.payload
            if (!TOOLS.includes(tool) || tool === state.activeTool) {
                return state
            }
            if (tool === 'eraser') {
                return {
                    ...state,
                    activeTool:'eraser',
                    savedBrushColor:state.brushColor,
                }
            }
            if (state.activeTool !== 'eraser') {
                // moves between non-eraser tools: colors unchanged
                return {
                    ...state,
                    activeTool:tool,
                }
            }
            return {
                ...state,
                activeTool:tool,
                brushColor:state.savedBrushColor ?? state.brushColor,
                savedBrushColor:null,
            }
        }
        default: return state
    }
}
