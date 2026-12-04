import styled, { css } from "styled-components";


export const ToolbarContainer=styled.div`
  height: 520px;
  width:100px;
  background-color: #3e5c67;
  border-radius: 3px 0 0 3px;
  padding:5px 5px;
  cursor:pointer;

  display: flex;
  flex-direction: column;

& div{
  width:100%;
  height:75px;
  background-color: #223f47;
  display: grid;
  place-content: center;
  border-radius: inherit;
  
}

& div + div{
  margin-top: 5px;
}

& div:hover{
  transform: scale(110%);
  background-color: #25444d;
}

& div.active,
& div.active:hover{
  background-color: #5c8a99;
  outline: 3px solid #ffffff;
  outline-offset: -3px;
}
`


export const HistoryButtons=styled.div`
  && {
    height: auto;
    background-color: transparent;
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin-top: 5px;
  }
  &&:hover{
    transform: none;
    background-color: transparent;
  }

  & button{
    height: 40px;
    border: none;
    border-radius: 3px;
    background-color: #5c8a99;
    color: #ffffff;
    font-size: 16px;
    cursor: pointer;
  }

  & button:hover:not(:disabled){
    background-color: #6f9dac;
  }

  & button:disabled{
    opacity: 0.4;
    cursor: not-allowed;
  }
`
