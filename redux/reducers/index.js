import { combineReducers } from 'redux'
import brushReducer from './brushReducer'
import historyReducer from './historyReducer'

export default combineReducers({
  brush:brushReducer,
  history:historyReducer,
})
