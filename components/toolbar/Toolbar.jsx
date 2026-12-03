import { useDispatch, useSelector } from "react-redux"
import { ToolbarContainer } from "./Toolbar.style"
import { setActiveTool } from "../../redux/actions/brushActions"


const Toolbar=()=>{
  const dispatch = useDispatch()
  const { activeTool } = useSelector(state => state.brush)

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
  </ToolbarContainer>
  )
}

export default Toolbar
