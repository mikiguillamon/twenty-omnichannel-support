import { summarizeAdvanced } from '../lib/dashboard-advanced-analytics.ts';
import { defaultAnalysisQuery, normalizeAppearance, type WidgetAppearance } from '../lib/dashboard-advanced-config.ts';
import { type Dataset } from '../lib/dashboard-analytics.ts';
import type { DashboardWidget, Period } from '../lib/dashboard-model.ts';

export function formattedValue(value:number|null,appearance:WidgetAppearance,aggregation:string):string {
  if(value===null||!Number.isFinite(value))return '—';
  const digits=appearance.decimals<0?(aggregation==='count'||aggregation==='distinct'?0:2):appearance.decimals;
  const text=new Intl.NumberFormat('es-ES',{notation:appearance.compact?'compact':'standard',maximumFractionDigits:digits,...(appearance.decimals>=0?{minimumFractionDigits:digits}:{})}).format(value);
  return appearance.prefix+text+(aggregation==='percent'||aggregation==='ratio'?' %':'')+appearance.suffix;
}
export function AdvancedVisualization({widget,data,period,dark}:{widget:DashboardWidget;data:Dataset;period:Period;dark:boolean}){
  const appearance=normalizeAppearance(widget.appearance),query=widget.query??defaultAnalysisQuery();
  const muted=appearance.foreground||(dark?'#AEBAD1':'#66758A'),ink=appearance.accent||'#5363E9',line=dark?'#455164':'#E1E6ED';
  let result:ReturnType<typeof summarizeAdvanced>;
  try{result=summarizeAdvanced(data,widget,period);}catch(error){
    return <p role="alert" style={{fontSize:12,color:muted}}>{error instanceof Error&&error.message==='DASHBOARD_ANALYSIS_LIMIT'?'Demasiadas combinaciones. Reduce campos o aplica filtros.':'No se puede calcular esta consulta. Revisa los campos y las métricas.'}</p>;
  }
  if(!result.rows.length)return <p role="status" style={{fontSize:12,color:muted}}>No hay resultados para los filtros seleccionados.</p>;
  const rows=result.rows.slice(0,query.maxRows);
  const format=(value:number|null,column:number,row:number)=>formattedValue(value,appearance,query.mode==='metrics'?(query.metrics[row]?.aggregation??'count'):(result.columns[column]?.aggregation??'count'));
  const operations=query.mode==='metrics'?query.metrics.map(metric=>metric.aggregation):result.columns.map(column=>column.aggregation);
  const mixed=new Set(operations).size>1;
  const table=query.visual==='table'||mixed||result.columns.length!==1;
  const values=rows.flatMap(row=>row.values).filter((value):value is number=>value!==null);
  const min=Math.min(0,...values),max=Math.max(0,...values),range=max-min||1;
  const zero=(-min/range)*100;
  const footer=<div style={{display:'grid',gap:4,fontSize:11,color:muted}}>
    <span>{result.recordCount.toLocaleString('es-ES')} registros analizados{result.rows.length>rows.length?' · Mostrando '+rows.length+' de '+result.rows.length+' resultados':''}</span>
    {result.overlap&&<span>Un registro puede contribuir a varias categorías; los porcentajes pueden superar el 100 % en conjunto.</span>}
    {query.visual!=='table'&&table&&<span>Se muestra una tabla para comparar varias series o cálculos de distinta naturaleza sin compartir una escala engañosa.</span>}
  </div>;
  if(table)return <div style={{display:'grid',gap:12}}>
    <div style={{overflow:'auto',maxHeight:420}}>
      <table style={{borderCollapse:'collapse',width:'100%',fontSize:12}}>
        <thead><tr><th scope="col" style={{textAlign:'left',padding:7,borderBottom:'1px solid '+line}}>Grupo / campo</th>
          {result.columns.map((column,index)=><th key={index} scope="col" style={{textAlign:'right',padding:7,borderBottom:'1px solid '+line}}>{column.label}</th>)}</tr></thead>
        <tbody>{rows.map((row,index)=><tr key={row.key}><th scope="row" style={{fontWeight:500,textAlign:'left',padding:7,borderBottom:'1px solid '+line,overflowWrap:'anywhere'}}>{row.label}</th>
          {row.values.map((value,column)=><td key={column} style={{textAlign:'right',padding:7,borderBottom:'1px solid '+line,fontVariantNumeric:'tabular-nums'}}>{format(value,column,index)}</td>)}</tr>)}</tbody>
      </table>
    </div>{footer}
  </div>;
  if(query.visual==='vertical')return <div style={{display:'grid',gap:12}}>
    <div style={{overflowX:'auto'}}>
      <div role="group" aria-label="Gráfico de columnas" style={{display:'grid',gridTemplateColumns:'repeat('+rows.length+',minmax(58px,1fr))',gap:8,minWidth:Math.max(100,rows.length*66)}}>
        {rows.map((row,index)=>{
          const value=row.values[0],height=value===null?0:Math.abs(value)/range*100;
          return <div key={row.key} style={{display:'grid',gap:6,minWidth:0}}>
            <div style={{fontSize:11,textAlign:'center',fontVariantNumeric:'tabular-nums'}}>{format(value,0,index)}</div>
            <div style={{height:150,position:'relative',background:dark?'#344152':'#F1F4F8',borderRadius:4}}>
              <div style={{position:'absolute',bottom:zero+'%',height:1,left:0,right:0,background:line}}/>
              {value!==null&&<div style={{position:'absolute',bottom:(value>=0?zero:zero-height)+'%',height:height+'%',left:'20%',right:'20%',background:ink,borderRadius:3}}/>}
            </div>
            <span title={row.label} style={{fontSize:10,textAlign:'center',color:muted,overflowWrap:'anywhere'}}>{row.label}</span>
          </div>;
        })}
      </div>
    </div>{footer}
  </div>;
  return <div style={{display:'grid',gap:11}}>
    {rows.map((row,index)=>{
      const value=row.values[0],width=value===null?0:Math.abs(value)/range*100;
      return <div key={row.key} style={{display:'grid',gap:5}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:12}}>
          <span style={{overflowWrap:'anywhere'}}>{row.label}</span><strong style={{fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{format(value,0,index)}</strong>
        </div>
        <div style={{height:10,position:'relative',background:dark?'#344152':'#EDF1F7',borderRadius:4}}>
          <div style={{position:'absolute',left:zero+'%',top:0,bottom:0,width:1,background:line}}/>
          {value!==null&&<div style={{position:'absolute',left:(value>=0?zero:zero-width)+'%',width:width+'%',height:'100%',background:ink,borderRadius:4}}/>}
        </div>
      </div>;
    })}{footer}
  </div>;
}
