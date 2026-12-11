import { useDispatch, useSelector } from "react-redux"
import { ToolbarContainer, HistoryButtons } from "./Toolbar.style"
import { setActiveTool } from "../../redux/actions/brushActions"
import { undo, redo } from "../../redux/actions/historyActions"
import { canUndo, canRedo } from "../../utils/history"


const Toolbar=()=>{
  const dispatch = useDispatch()
  const { activeTool } = useSelector(state => state.brush)
  const undoEnabled = useSelector(state => canUndo(state.history))
  const redoEnabled = useSelector(state => canRedo(state.history))

  return(
  <ToolbarContainer>
    <div
      role="button"
      aria-pressed={activeTool === 'brush'}
      data-tool="brush"
      className={activeTool === 'brush' ? 'active' : ''}
      onClick={() => dispatch(setActiveTool('brush'))}
    >
      <img src="/paintbrush.svg" height={75} fill={'white'} alt="paintbrush tool"/>
    </div>
    <div
      role="button"
      aria-pressed={activeTool === 'eraser'}
      data-tool="eraser"
      className={activeTool === 'eraser' ? 'active' : ''}
      onClick={() => dispatch(setActiveTool('eraser'))}
    >
      <svg width={50} height={50} viewBox="0 0 24 24" role="img" aria-label="eraser tool">
        <title>eraser tool</title>
        <path d="M16.24 3.56l4.95 4.94a2 2 0 010 2.83L12 20.53H6.5l-3.2-3.2a2 2 0 010-2.83l11.3-11.3a2 2 0 011.64-.64z" fill="#f4a6a6" stroke="white" strokeWidth="1"/>
      </svg>
    </div>
    <div
      role="button"
      tabIndex={0}
      aria-pressed={activeTool === 'fill'}
      data-tool="fill"
      className={activeTool === 'fill' ? 'active' : ''}
      onClick={() => dispatch(setActiveTool('fill'))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault()
          dispatch(setActiveTool('fill'))
        }
      }}
    >
      <svg width={50} height={50} viewBox="0 0 24 24" role="img" aria-label="fill tool">
        <title>fill tool</title>
        <path d="M5.5 11.5l6-6 7 7-6 6a2 2 0 01-2.83 0l-4.17-4.17a2 2 0 010-2.83z" fill="#8ec5f4" stroke="white" strokeWidth="1"/>
        <path d="M11.5 5.5L9 3" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
        <path d="M20 14.5c0 0 2 2.2 2 3.5a2 2 0 11-4 0c0-1.3 2-3.5 2-3.5z" fill="#8ec5f4" stroke="white" strokeWidth="1"/>
      </svg>
    </div>
    <div
      role="button"
      tabIndex={0}
      aria-pressed={activeTool === 'ellipse'}
      data-tool="ellipse"
      className={activeTool === 'ellipse' ? 'active' : ''}
      onClick={() => dispatch(setActiveTool('ellipse'))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault()
          dispatch(setActiveTool('ellipse'))
        }
      }}
    >
      <svg width={50} height={50} viewBox="0 0 24 24" role="img" aria-label="ellipse tool">
        <title>ellipse tool</title>
        <ellipse cx="12" cy="12" rx="9" ry="6" fill="none" stroke="white" strokeWidth="2"/>
      </svg>
    </div>
    <HistoryButtons>
      <button type="button" aria-label="Undo" disabled={!undoEnabled} onClick={() => dispatch(undo())}>Undo</button>
      <button type="button" aria-label="Redo" disabled={!redoEnabled} onClick={() => dispatch(redo())}>Redo</button>
    </HistoryButtons>
  </ToolbarContainer>
  )
}

export default Toolbar
