import React, { useEffect, useState, useLayoutEffect, useRef } from 'react'
import Toolbar from '../components/toolbar/Toolbar';
import { useSelector} from 'react-redux'
import { BACKGROUND_COLOR, getStrokeColor, clipStrokeSegment } from '../utils/draw'

export default function Home() {
  const [isClicked, setIsClicked] = useState(false);
  const [xPos, setXPos]=useState(null);
  const [yPos, setYPos]=useState(null);
  const [lazyPoints, setLazyPoints]=useState([]);
  const canvasRef = useRef(null)
  const {brushSize,brushColor,activeTool} = useSelector(state => state.brush)
  const [canvasCtx,setCanvasCtx]=useState({});

  useEffect(()=>{
    const canvas = canvasRef.current
    canvas.width=700;
    canvas.height=500;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = BACKGROUND_COLOR;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  },[])
  useEffect(()=>{
    const ctx=canvasRef.current.getContext('2d');
    ctx.lineWidth =brushSize;
    const color = getStrokeColor(activeTool, brushColor);
    ctx.strokeStyle=color;
    ctx.fillStyle=color;
    setCanvasCtx(ctx)
  },[brushColor,brushSize,activeTool])
  useEffect(() => {
    const handleMove=(event) =>{setXPos(event.offsetX);setYPos(event.offsetY);}
    window.addEventListener('mousemove', handleMove);
    return(()=>window.removeEventListener('mousemove', handleMove));
  }, [])
  useEffect(()=>{
    const maxIndex=lazyPoints.length-1;
    if(lazyPoints.length>1){
      const canvas = canvasRef.current;
      const clipped = clipStrokeSegment(
        {width:canvas.width,height:canvas.height},
        lazyPoints[maxIndex-1],
        lazyPoints[maxIndex]
      );
      if(clipped===null) return;
      applyStrokeStyle();
      canvasCtx.beginPath();
      canvasCtx.moveTo(clipped.from.x,clipped.from.y);
      canvasCtx.lineTo(clipped.to.x,clipped.to.y);
      canvasCtx.stroke();
    }
  },[lazyPoints])

  const applyStrokeStyle=()=>{
    const color = getStrokeColor(activeTool, brushColor);
    canvasCtx.fillStyle = color;
    canvasCtx.strokeStyle = color;
  }
  const handleReset=()=>{
    canvasCtx.save();
    canvasCtx.fillStyle = BACKGROUND_COLOR;
    canvasCtx.fillRect(0, 0, 700, 500);
    canvasCtx.restore();
  }
  const handleMouseDown=() =>{
    setIsClicked(true);
    setLazyPoints(lazyPoints=>[...lazyPoints, {x:xPos,y:yPos}])
    applyStrokeStyle();
    canvasCtx.beginPath();
    canvasCtx.arc(xPos, yPos, brushSize*0.5 , 0, 2 * Math.PI);
    canvasCtx.fill();
  }
  const handleMouseMove=()=>{
    if(isClicked){
      setLazyPoints(lazyPoints=>[...lazyPoints, {x:xPos,y:yPos}])
    }
  }
  const handleMouseUp=(brushSize) =>{
    setIsClicked(false);
    applyStrokeStyle();
    canvasCtx.beginPath();
    canvasCtx.arc(xPos, yPos, brushSize*0.5 , 0, 2 * Math.PI);
    canvasCtx.fill();
    setTimeout(()=>{
      if(isClicked){
        setLazyPoints(lazyPoints=>[])
      }
    },100)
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
                    <canvas 
                    ref={canvasRef}
                    onPointerDown={handleMouseDown} 
                    onPointerUp={handleMouseUp.bind(this,brushSize)} 
                    onPointerMove={handleMouseMove} 
                    
                    style={{
                      border:"2px solid black", 
                      width:'700px',
                      height:'500px',
                      cursor:'pointer'
                    }} 
                    id="myCanvas"/>
                    <div onClick={handleReset} style={{
                      width:"100%",
                      height:"20px",
                      color:"white",
                      backgroundColor:"#2d5050",
                      display:"flex",
                      justifyContent:"center",
                      userSelect:"none"
                    }}>Reset</div>
                  </div>
              </div>
    </div>
  )
}
