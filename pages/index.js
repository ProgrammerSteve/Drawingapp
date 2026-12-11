import React, { useEffect, useState, useRef } from 'react'
import Toolbar from '../components/toolbar/Toolbar';
import { useSelector, useDispatch } from 'react-redux'
import { BACKGROUND_COLOR, CANVAS_WIDTH, CANVAS_HEIGHT, CANVAS_BOUNDS, MAX_BRUSH_SIZE, getStrokeColor, renderDot, renderSegment, renderEntry } from '../utils/draw'
import { constrainPoint, makeEllipseEntry, renderEllipse, isValidEllipseEntry } from '../utils/ellipse'
import { getReplayPlan } from '../utils/history'
import { applyFill, validateFillEntry, InvalidColorError } from '../utils/fill'
import { INITIAL_POINTER_STATE, reducePointer, getOutlineShape, drawOutline } from '../utils/outline'
import { useUndoRedoShortcuts } from '../hooks/useUndoRedoShortcuts'
import { beginStroke, commitStroke, cancelStroke, clearCanvas, restoreHistory, commitFill, commitEllipse } from '../redux/actions/historyActions'

const BOUNDS = CANVAS_BOUNDS
const CLEAR_ERROR_MESSAGE = 'The canvas could not be cleared.'
const FILL_ERROR_MESSAGE = 'The fill failed.'
const ELLIPSE_ERROR_MESSAGE = 'The ellipse failed.'
const FILL_COLOR_ERROR_MESSAGE = 'The color is invalid.'

const BUCKET_SVG = "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>" +
  "<path d='M4 14l7-9 8 8-7 9z' fill='white' stroke='black' stroke-width='2' stroke-linejoin='round'/>" +
  "<path d='M20 16c1 2 2 3 2 4a2 2 0 0 1-4 0c0-1 1-2 2-4z' fill='black'/></svg>"
const FILL_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(BUCKET_SVG)}") 4 24, crosshair`
const CANVAS_CURSORS = { fill: FILL_CURSOR, ellipse: 'crosshair', brush: 'pointer', eraser: 'pointer' }

const createOffscreenCanvas = () => {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = CANVAS_HEIGHT
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = BACKGROUND_COLOR
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
  return canvas
}

const isFinitePoint = (x, y) => Number.isFinite(x) && Number.isFinite(y)

export default function Home() {
  const dispatch = useDispatch()
  const canvasRef = useRef(null)
  const overlayRef = useRef(null)
  const pointerRef = useRef(INITIAL_POINTER_STATE)
  const baseRef = useRef(null)
  const workRef = useRef(null)
  // The stroke being drawn: style captured at press time plus its points.
  const strokeRef = useRef(null)
  const previousSnapshotRef = useRef({ undoStack: [], redoStack: [], baseHasContent: false })
  const [errorMessage, setErrorMessage] = useState('')
  const {brushSize,brushColor,activeTool} = useSelector(state => state.brush)
  const history = useSelector(state => state.history)
  const dragRef = useRef(null)
  const shiftRef = useRef(false)
  const latestRef = useRef({})
  latestRef.current = { brushColor, brushSize, activeTool }

  useUndoRedoShortcuts()

  useEffect(()=>{
    const canvas = canvasRef.current
    canvas.width=CANVAS_WIDTH;
    canvas.height=CANVAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = BACKGROUND_COLOR;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (overlayRef.current) {
      overlayRef.current.width = CANVAS_WIDTH
      overlayRef.current.height = CANVAS_HEIGHT
    }
    baseRef.current = createOffscreenCanvas()
    workRef.current = createOffscreenCanvas()
  },[])
  useEffect(()=>{
    const ctx=canvasRef.current.getContext('2d');
    ctx.lineWidth =brushSize;
    const color = getStrokeColor(activeTool, brushColor);
    ctx.strokeStyle=color;
    ctx.fillStyle=color;
  },[brushColor,brushSize,activeTool])

  // Redraws the visible canvas from history. Replay happens on the scratch
  // canvas, so the visible canvas is only touched by the final drawImage.
  const replaySnapshot = (snapshot) => {
    const work = workRef.current
    const workCtx = work.getContext('2d')
    const plan = getReplayPlan(snapshot)
    workCtx.save()
    try {
      workCtx.fillStyle = BACKGROUND_COLOR
      workCtx.fillRect(0, 0, work.width, work.height)
      if (plan.useBase) workCtx.drawImage(baseRef.current, 0, 0)
      plan.entries.forEach((entry) => renderEntry(workCtx, BOUNDS, entry))
    } finally {
      workCtx.restore()
    }
    canvasRef.current.getContext('2d').drawImage(work, 0, 0)
  }

  useEffect(()=>{
    const { lastChange, evicted, undoStack, redoStack, baseHasContent } = history
    if (lastChange === 'none') return
    const snapshot = { undoStack, redoStack, baseHasContent }
    try {
      if (evicted) {
        const baseCtx = baseRef.current.getContext('2d')
        renderEntry(baseCtx, BOUNDS, evicted)
      }
      if (lastChange === 'commit') {
        previousSnapshotRef.current = snapshot
        return
      }
      replaySnapshot(snapshot)
      previousSnapshotRef.current = snapshot
    } catch (error) {
      // Do not loop if replaying a restored snapshot fails as well.
      if (lastChange !== 'restore') {
        dispatch(restoreHistory(previousSnapshotRef.current))
      }
    }
  },[history.version])

  const handleReset=()=>{
    try {
      dispatch(clearCanvas())
      setErrorMessage('')
    } catch (error) {
      setErrorMessage(CLEAR_ERROR_MESSAGE)
    }
  }
  // Draws the eraser outline on the overlay canvas. Never affects drawing.
  const paintOutline = () => {
    try {
      const overlay = overlayRef.current
      if (!overlay) return
      const ctx = overlay.getContext('2d')
      if (!ctx) return
      const rect = overlay.getBoundingClientRect()
      const scale = rect && overlay.width ? rect.width / overlay.width : 1
      const shape = getOutlineShape({ activeTool, brushSize, pointer: pointerRef.current, scale })
      drawOutline(ctx, { width: overlay.width, height: overlay.height }, shape)
    } catch (error) {
      // An overlay failure must not break drawing.
    }
  }
  // Chooses between the ellipse preview and the eraser outline.
  const paintOverlay = () => {
    const drag = dragRef.current
    if (!drag) { paintOutline(); return }
    try {
      const overlay = overlayRef.current
      const ctx = overlay && overlay.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, overlay.width, overlay.height)
      const { brushColor: color, brushSize: size } = latestRef.current
      const end = constrainPoint(drag.anchor, drag.point, drag.shift)
      const entry = makeEllipseEntry(drag.anchor, drag.point, drag.shift, color, size)
      if (entry.x1 !== end.x && entry.y1 !== end.y) renderEllipse(ctx, BOUNDS, entry)
    } catch (error) {
      // A preview failure must not end the drag.
    }
  }
  useEffect(()=>{
    paintOverlay()
  },[brushSize, brushColor, activeTool])

  // Fill path: validate, back up pixels, fill, then commit to history.
  const handleFill = (x, y) => {
    if (!isFinitePoint(x, y)) return
    const entry = { type: 'fill', x, y, color: brushColor }
    if (!validateFillEntry(entry, CANVAS_BOUNDS).valid) return
    const ctx = canvasRef.current.getContext('2d')
    let backup = null
    try {
      backup = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
      const changed = applyFill(ctx, CANVAS_BOUNDS, entry)
      if (changed > 0) dispatch(commitFill(entry))
      setErrorMessage('')
    } catch (error) {
      try {
        if (backup) ctx.putImageData(backup, 0, 0)
      } catch (restoreError) {
        // Nothing more can be done if the restore fails too.
      }
      setErrorMessage(error instanceof InvalidColorError ? FILL_COLOR_ERROR_MESSAGE : FILL_ERROR_MESSAGE)
    }
  }

  const handlePointerDown=(event) =>{
    const x = event.nativeEvent ? event.nativeEvent.offsetX : event.offsetX
    const y = event.nativeEvent ? event.nativeEvent.offsetY : event.offsetY
    pointerRef.current = reducePointer(pointerRef.current, { type: 'down', x, y })
    paintOverlay()
    if (activeTool === 'ellipse') {
      if (dragRef.current) return
      if (event.button !== undefined && event.button !== 0) return
      if (!isFinitePoint(x, y) || x < 0 || y < 0 || x >= CANVAS_WIDTH || y >= CANVAS_HEIGHT) return
      dragRef.current = { anchor: { x, y }, point: { x, y }, shift: Boolean(event.shiftKey) || shiftRef.current }
      dispatch(beginStroke())
      paintOverlay()
      return
    }
    if (activeTool === 'fill') {
      if (event.button === undefined || event.button === 0) handleFill(x, y)
      return
    }
    const stroke = { type: 'stroke', points: [], brushSize, brushColor, tool: activeTool }
    strokeRef.current = stroke
    dispatch(beginStroke())
    if (isFinitePoint(x, y)) {
      const point = { x, y }
      stroke.points.push(point)
      const ctx = canvasRef.current.getContext('2d')
      renderDot(ctx, point, stroke.brushSize, getStrokeColor(stroke.tool, stroke.brushColor))
    }
  }
  const handlePointerMove=(event) =>{
    const stroke = strokeRef.current
    const x = event.nativeEvent ? event.nativeEvent.offsetX : event.offsetX
    const y = event.nativeEvent ? event.nativeEvent.offsetY : event.offsetY
    pointerRef.current = reducePointer(pointerRef.current, { type: 'move', x, y })
    const drag = dragRef.current
    if (drag && isFinitePoint(x, y)) {
      drag.point = { x, y }
      drag.shift = Boolean(event.shiftKey)
      paintOverlay()
      return
    }
    paintOverlay()
    if (!stroke) return
    if (!isFinitePoint(x, y)) return
    const point = { x, y }
    const last = stroke.points[stroke.points.length - 1]
    stroke.points.push(point)
    if (last) {
      const ctx = canvasRef.current.getContext('2d')
      renderSegment(ctx, BOUNDS, last, point, stroke.brushSize, getStrokeColor(stroke.tool, stroke.brushColor))
    }
  }
  // Ends the stroke on pointer release or pointer leave.
  const handleStrokeEnd=() =>{
    const stroke = strokeRef.current
    strokeRef.current = null
    if (!stroke || stroke.points.length === 0) {
      dispatch(cancelStroke())
      return
    }
    if (stroke.points.length > 1) {
      const ctx = canvasRef.current.getContext('2d')
      const last = stroke.points[stroke.points.length - 1]
      renderDot(ctx, last, stroke.brushSize, getStrokeColor(stroke.tool, stroke.brushColor))
    }
    dispatch(commitStroke(stroke))
  }
  const handlePointerEnter=(event) =>{
    const x = event.nativeEvent ? event.nativeEvent.offsetX : event.offsetX
    const y = event.nativeEvent ? event.nativeEvent.offsetY : event.offsetY
    pointerRef.current = reducePointer(pointerRef.current, { type: 'enter', x, y })
    paintOverlay()
  }
  const clearOverlayPreview = () => {
    try {
      const overlay = overlayRef.current
      const ctx = overlay && overlay.getContext('2d')
      if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height)
    } catch (error) {
      // A preview failure must not affect the commit.
    }
  }
  // Commits the ellipse on release. Returns true when a drag was handled.
  const finishEllipseDrag = (event) => {
    const drag = dragRef.current
    if (!drag) return false
    dragRef.current = null
    const { brushColor: color, brushSize: size } = latestRef.current
    const x = event && (event.nativeEvent ? event.nativeEvent.offsetX : event.offsetX)
    const y = event && (event.nativeEvent ? event.nativeEvent.offsetY : event.offsetY)
    const point = isFinitePoint(x, y) ? { x, y } : drag.point
    const shift = event && typeof event.shiftKey === 'boolean' ? event.shiftKey : drag.shift
    const entry = makeEllipseEntry(drag.anchor, point, shift, color, size)
    clearOverlayPreview()
    if (!isValidEllipseEntry(entry, BOUNDS, MAX_BRUSH_SIZE)) {
      dispatch(cancelStroke())
      return true
    }
    const ctx = canvasRef.current.getContext('2d')
    let backup = null
    try {
      backup = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
      renderEllipse(ctx, BOUNDS, entry)
      dispatch(commitEllipse(entry))
      setErrorMessage('')
    } catch (error) {
      try {
        if (backup) ctx.putImageData(backup, 0, 0)
      } catch (restoreError) {
        // Nothing more can be done if the restore fails too.
      }
      dispatch(cancelStroke())
      setErrorMessage(ELLIPSE_ERROR_MESSAGE)
    }
    return true
  }
  const cancelEllipseDrag = () => {
    if (!dragRef.current) return
    dragRef.current = null
    clearOverlayPreview()
    dispatch(cancelStroke())
  }
  useEffect(()=>{
    if (activeTool !== 'ellipse') cancelEllipseDrag()
  },[activeTool])
  useEffect(()=>() => cancelEllipseDrag(),[])

  // Listeners register once, so they reach the current functions through a ref.
  const actionsRef = useRef({})
  actionsRef.current = { cancelEllipseDrag, paintOverlay }
  useEffect(()=>{
    const setShift = (value) => {
      shiftRef.current = value
      const drag = dragRef.current
      if (drag) {
        drag.shift = value
        actionsRef.current.paintOverlay()
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') actionsRef.current.cancelEllipseDrag()
      else if (event.key === 'Shift') setShift(true)
    }
    const handleKeyUp = (event) => {
      if (event.key === 'Shift') setShift(false)
    }
    const handleBlur = () => {
      shiftRef.current = false
      if (dragRef.current) dragRef.current.shift = false
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  },[])

  const handlePointerUp=(event) =>{
    if (!finishEllipseDrag(event)) handleStrokeEnd()
    pointerRef.current = reducePointer(pointerRef.current, { type: 'up' })
  }
  const handlePointerLeave=() =>{
    if (dragRef.current) {
      cancelEllipseDrag()
      pointerRef.current = reducePointer(pointerRef.current, { type: 'leave' })
      paintOverlay()
      return
    }
    handleStrokeEnd()
    pointerRef.current = reducePointer(pointerRef.current, { type: 'leave' })
    paintOverlay()
  }
  return (
    <div style={{
        display:"grid", 
        placeItems:"center", 
        height:'100%',
        backgroundColor:"none"
      }}>
              <div style={{
                display:'flex',
                justifyContent:'center'
              }}>
                  <Toolbar/>
                  <div style={{
                    display:'flex',
                    flexDirection:"column"
                  }}>
                    <div style={{
                      position:'relative',
                      width:'704px',
                      height:'504px'
                    }}>
                    <canvas 
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerUp={handlePointerUp}
                    onPointerMove={handlePointerMove}
                    onPointerEnter={handlePointerEnter}
                    onPointerLeave={handlePointerLeave}
                    onPointerCancel={cancelEllipseDrag}
                    
                    style={{
                      border:"2px solid black", 
                      width:'700px',
                      height:'500px',
                      cursor: CANVAS_CURSORS[activeTool] || 'pointer'
                    }} 
                    id="myCanvas"/>
                    <canvas
                    ref={overlayRef}
                    data-testid="outline-overlay"
                    style={{
                      position:'absolute',
                      top:'2px',
                      left:'2px',
                      width:'700px',
                      height:'500px',
                      pointerEvents:'none'
                    }}/>
                    </div>
                    <div onClick={handleReset} style={{
                      width:"100%",
                      height:"20px",
                      color:"white",
                      backgroundColor:"#2d5050",
                      display:"flex",
                      justifyContent:"center",
                      userSelect:"none"
                    }}>Reset</div>
                    {errorMessage ? <div role="alert" style={{color:"red"}}>{errorMessage}</div> : null}
                  </div>
              </div>
    </div>
  )
}
