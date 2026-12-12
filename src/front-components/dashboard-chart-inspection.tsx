import { t } from 'twenty-sdk/front-component';
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';

type PointKey = string | number;
export type InspectionDetail = {
  label: string;
  values: { value: string; label?: string; color?: string }[];
};

export function inspectionText({label,values}: InspectionDetail) {
  return [label,...values.map(item=>item.label?item.label+': '+item.value:item.value)].join(' · ');
}

// Size tabular digits against the actual number box. Reserve room for signs,
// grouping separators and units while keeping a legible floor for long text.
export function metricFontSize(maximum:number,text:string) {
  const units=Math.min(18,150/Math.max(1,text.length));
  return 'clamp(14px, '+units.toFixed(2)+'cqi, '+maximum+'px)';
}

export function useChartInspection<Key extends PointKey>(showTooltip=true) {
  const [hovered,setHovered]=useState<Key>();
  const [focused,setFocused]=useState<Key>();
  const [pinned,setPinned]=useState<Key>();
  const pointer=useRef<{key:Key;type:string}|undefined>(undefined);
  const hintId=useId();
  const active=hovered??pinned??focused;

  function dismiss(event:KeyboardEvent) {
    if(event.key!=='Escape'||active===undefined)return false;
    event.stopPropagation();
    setHovered(undefined);
    setFocused(undefined);
    setPinned(undefined);
    return true;
  }

  function point(key:Key,activate?:()=>void) {
    return {
      'data-chart-point':key,
      'data-inspecting':active===key,
      onPointerEnter:(event:{pointerType:string})=>{
        if(event.pointerType!=='touch')setHovered(key);
      },
      onPointerLeave:()=>setHovered(value=>value===key?undefined:value),
      onPointerDown:(event:{pointerType:string})=>{pointer.current={key,type:event.pointerType};},
      onPointerCancel:()=>{pointer.current=undefined;},
      onFocus:()=>{if(pointer.current?.key!==key)setFocused(key);},
      onBlur:()=>{
        setFocused(value=>value===key?undefined:value);
        setPinned(value=>value===key?undefined:value);
      },
      onKeyDown:dismiss,
      onClick:()=>{
        const touch=pointer.current?.key===key&&pointer.current.type==='touch';
        pointer.current=undefined;
        if(activate&&(!touch||!showTooltip||pinned===key)){
          setPinned(undefined);
          setHovered(undefined);
          activate();
          return;
        }
        setHovered(undefined);
        setPinned(value=>value===key?undefined:key);
      },
    };
  }

  function keyboard(keys:readonly Key[],initial=0) {
    return {
      'aria-describedby':hintId,
      tabIndex:0,
      onFocus:()=>{if(!pointer.current)setFocused(keys[initial]);},
      onBlur:()=>{
        setFocused(undefined);
        setPinned(undefined);
      },
      onKeyDown:(event:KeyboardEvent)=>{
        if(dismiss(event))return;
        const index=active===undefined?initial:Math.max(0,keys.indexOf(active));
        const last=keys.length-1;
        const next=event.key==='Home'?0:event.key==='End'?last:
          event.key==='ArrowLeft'?Math.max(0,index-1):event.key==='ArrowRight'?Math.min(last,index+1):undefined;
        if(next===undefined)return;
        event.preventDefault();
        setHovered(undefined);
        setPinned(undefined);
        setFocused(keys[next]);
      },
    };
  }

  return {active,focused,pinned,hintId,point,keyboard};
}

export function ChartInspectionKeyboard({hintId,detail}:{hintId:string;detail?:InspectionDetail}){
  return <>
    <span id={hintId} className="omni-chart-sr">{t('Use the left and right arrow keys to browse values. Press Escape to close the details.')}</span>
    <span className="omni-chart-sr" role="status">{detail?inspectionText(detail):''}</span>
  </>;
}

export function ChartInspectionTooltip({detail,x=100,y,compact=false,touchFilter=false,enabled=true}:{
  detail?:InspectionDetail;x?:number;y?:number;compact?:boolean;touchFilter?:boolean;enabled?:boolean;
}){
  if(!enabled)return null;
  const preferred=x<50?'calc('+x+'% + 10px)':'calc('+x+'% - var(--omni-tooltip-width) - 10px)';
  return <span className="omni-chart-tooltip" hidden={!detail} aria-hidden="true" data-compact={compact}
    style={{left:'clamp(4px, '+preferred+', max(4px, calc(100% - var(--omni-tooltip-width) - 4px)))',
      top:compact?0:y===undefined?4:'clamp(4px, '+y+'%, max(4px, calc(100% - '+(detail&&detail.values.length>1?104:72)+'px)))'}}>
    {detail&&<>
      <span className="omni-chart-tooltip__date">{detail.label}</span>
      {detail.values.map((item,index)=><span className="omni-chart-tooltip__value" key={index}>
        {item.color&&<span className="omni-chart-swatch" style={{background:item.color}}/>}
        {item.label&&<span>{item.label}</span>}
        <strong>{item.value}</strong>
      </span>)}
      {touchFilter&&<span className="omni-chart-tooltip__date">{t('Tap again to filter')}</span>}
    </>}
  </span>;
}

export function ChartMetricInspection({label,values,children,style,showTooltip=true}:{
  label:string;values:InspectionDetail['values'];children:ReactNode;style?:CSSProperties;showTooltip?:boolean;
}){
  const inspection=useChartInspection<string>(showTooltip);
  const detail={label,values};
  return <div className="omni-chart-metric__inspect"
    {...inspection.point(label)} role="group" tabIndex={0} aria-label={inspectionText(detail)} style={style}>
    {children}
    <ChartInspectionTooltip detail={inspection.active===label?detail:undefined} compact enabled={showTooltip}/>
  </div>;
}
