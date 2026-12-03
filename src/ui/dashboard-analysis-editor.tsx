import type { CSSProperties } from 'react';
import { ANALYSIS_AGGREGATIONS, MAX_ANALYSIS_DIMENSIONS, MAX_ANALYSIS_METRICS, analysisVisual, defaultAnalysisQuery, type AnalysisQuery, type AnalysisMetric, type WidgetAppearance, normalizeChartPresentation, type ChartPresentation } from '../lib/dashboard-advanced-config.ts';
import { chartColor } from '../front-components/dashboard-chart-primitives.tsx';
import type { WidgetKind } from '../lib/dashboard-model.ts';
import type { DashboardField } from '../lib/dashboard-metadata.ts';

const calculations:Record<AnalysisMetric['aggregation'],string>={count:'Contar registros',distinct:'Contar valores únicos',sum:'Suma',avg:'Media',min:'Mínimo',max:'Máximo'};
type Styles={field:CSSProperties;btn:CSSProperties;muted:string};
export function AnalysisEditor({query,fields,onChange,styles,appearance,dark}:{
  query:AnalysisQuery;fields:DashboardField[];onChange:(query:AnalysisQuery)=>void;styles:Styles;appearance:WidgetAppearance;dark:boolean;
}){
  const {field,btn,muted}=styles;
  const visual=analysisVisual(query);
  const chart=normalizeChartPresentation(appearance.chart);
  const patch=(value:Partial<AnalysisQuery>)=>onChange({...query,...value});
  const metricPatch=(index:number,value:Partial<AnalysisMetric>)=>patch({metrics:query.metrics.map((metric,i)=>i===index?{...metric,...value}:metric)});
  return <section aria-label="Consulta avanzada" style={{display:'grid',gap:12}}>
    <label style={{fontSize:12}}>Modo de análisis<select style={field} value={query.mode} onChange={event=>{
      const mode=event.target.value as AnalysisQuery['mode'];
      patch({mode,visual:analysisVisual({mode,visual})});
    }}>
      <option value="metrics">Comparar métricas o preguntas</option>
      <option value="grouped">Agrupar por varios campos</option>
      <option value="distribution">Distribución por campo</option>
      <option value="union">Respuestas únicas combinadas</option>
    </select></label>
    <label style={{fontSize:12}}>Visualización<select aria-label="Visualización" style={field} value={visual} onChange={event=>patch({visual:event.target.value as AnalysisQuery['visual']})}>
      <option value="horizontal">Barras horizontales</option><option value="vertical">Columnas</option>
      {query.mode==='grouped'&&<><option value="grouped">Barras agrupadas · multiserie</option><option value="groupedVertical">Columnas agrupadas · multiserie</option><option value="stacked">Barras apiladas</option><option value="stackedPercent">Barras apiladas · 100 %</option></>}
      {query.mode==='metrics'&&<option value="kpis">Indicadores KPI múltiples</option>}
    </select></label>
    {(visual==='stacked'||visual==='stackedPercent')&&<p className="omni-dashboard__analysis-hint">Usa sumas de campos distintos con valores no negativos y la misma unidad. El 100 % representa la suma de las series de cada categoría.</p>}
    {(visual==='grouped'||visual==='groupedVertical')&&<p className="omni-dashboard__analysis-hint">Usa la misma operación para compartir escala. Las sumas, medias y extremos deben medir el mismo campo.</p>}
    {query.mode==='metrics'&&visual!=='kpis'&&query.metrics.length>1&&<p className="omni-dashboard__analysis-hint">Las métricas con la misma operación comparten escala. Para compararlas, elige campos con la misma unidad.</p>}
    {query.mode!=='metrics'&&<>
      <strong style={{fontSize:12}}>{query.mode==='grouped'?'Dimensiones':'Campos de respuesta'}</strong>
      {query.dimensions.map((key,index)=><div key={index} style={{display:'flex',gap:6}}>
        <select aria-label={'Campo '+(index+1)} style={field} value={key} onChange={event=>patch({dimensions:query.dimensions.map((item,i)=>i===index?event.target.value:item).filter(Boolean)})}>
          {!fields.some(item=>item.key===key)&&<option value={key}>{key} · No disponible</option>}
          {fields.filter(item=>item.key===key||!query.dimensions.includes(item.key)).map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
        <button type="button" style={btn} aria-label={'Eliminar campo '+(index+1)} onClick={()=>patch({dimensions:query.dimensions.filter((_,i)=>i!==index)})}>×</button>
      </div>)}
      {query.dimensions.length<MAX_ANALYSIS_DIMENSIONS&&<select aria-label="Añadir campo" style={field} value="" onChange={event=>event.target.value&&patch({dimensions:[...query.dimensions,event.target.value]})}>
        <option value="">+ Añadir campo</option>
        {fields.filter(item=>!query.dimensions.includes(item.key)).map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
      </select>}
      <label style={{fontSize:12,display:'flex',gap:7}}><input type="checkbox" checked={query.includeEmpty} onChange={event=>patch({includeEmpty:event.target.checked})}/>Incluir respuestas vacías</label>
    </>}
    {(query.mode==='metrics'||query.mode==='grouped')&&<>
      <strong style={{fontSize:12}}>Métricas</strong>
      <label style={{fontSize:12,display:'flex',alignItems:'flex-start',gap:7}}>
        <input type="checkbox" checked={query.showMetricOperation!==false}
          onChange={event=>patch({showMetricOperation:event.target.checked})}/>
        Mostrar operación en las etiquetas automáticas
      </label>
      {query.metrics.map((metric,index)=>{
        const options=metric.aggregation==='distinct'?fields:fields.filter(item=>item.kind==='number'||item.kind==='rating');
        const automatic=(index===0||visual==='kpis'?appearance.accent:'')||(visual==='kpis'?appearance.foreground:'')||chartColor(index,dark,chart.palette);
        return <div key={index} className="omni-dashboard__analysis-metric">
          <div style={{display:'flex',gap:5}}>
            <select style={field} aria-label={'Operación '+(index+1)} value={metric.aggregation} onChange={event=>metricPatch(index,{aggregation:event.target.value as AnalysisMetric['aggregation'],field:''})}>
              {ANALYSIS_AGGREGATIONS.map(operation=><option key={operation} value={operation}>{calculations[operation]}</option>)}
            </select>
            <button type="button" style={btn} aria-label={'Eliminar métrica '+(index+1)} onClick={()=>patch({metrics:query.metrics.filter((_,i)=>i!==index)})}>×</button>
          </div>
          {metric.aggregation!=='count'&&<select style={field} aria-label={'Campo de métrica '+(index+1)} value={metric.field} onChange={event=>metricPatch(index,{field:event.target.value})}>
            <option value="">Selecciona un campo</option>
            {metric.field&&!options.some(item=>item.key===metric.field)&&<option value={metric.field}>{metric.field} · No disponible</option>}
            {options.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
          </select>}
          <input style={field} aria-label={'Nombre de métrica '+(index+1)} placeholder="Nombre personalizado" value={metric.label} maxLength={90} onChange={event=>metricPatch(index,{label:event.target.value})}/>
          <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}><label style={{display:'flex',alignItems:'center',gap:6,fontSize:12}}>Color de métrica<input type="color" aria-label={'Color de métrica '+(index+1)} value={metric.color||automatic} onChange={event=>metricPatch(index,{color:event.target.value})}/></label><button type="button" aria-label={'Color automático de métrica '+(index+1)} style={btn} disabled={!metric.color} onClick={()=>metricPatch(index,{color:undefined})}>Automático</button></div>
        </div>;
      })}
      <button style={btn} type="button" disabled={query.metrics.length>=MAX_ANALYSIS_METRICS} onClick={()=>patch({metrics:[...query.metrics,{field:'',aggregation:'avg',label:''}]})}>+ Añadir métrica</button>
    </>}
    {(query.mode==='distribution'||query.mode==='union')&&<>
      <label style={{fontSize:12}}>Mostrar<select style={field} value={query.distributionValue} onChange={event=>patch({distributionValue:event.target.value as AnalysisQuery['distributionValue']})}>
        <option value="count">Número de registros</option><option value="percent">% de registros</option>
      </select></label>
      <p style={{fontSize:11,color:muted,margin:0}}>{query.mode==='union'?'Los mismos valores de varios campos se cuentan una vez por registro. Se comparan los valores originales de la API.':'Cada pregunta tiene su propia distribución. Los porcentajes usan todos los registros filtrados como denominador.'}</p>
    </>}
    {query.mode!=='metrics'&&<label style={{fontSize:12}}>Máximo de categorías<input type="number" style={field} min={1} max={100} value={query.maxRows} onChange={event=>patch({maxRows:Math.max(1,Math.min(100,Number(event.target.value)||1))})}/></label>}
  </section>;
}
export function AppearanceEditor({kind,query,appearance,onChange,styles}:{kind:WidgetKind;query?:AnalysisQuery;appearance:WidgetAppearance;onChange:(appearance:WidgetAppearance)=>void;styles:Styles}){
  const {field,btn}=styles;
  const patch=<K extends keyof WidgetAppearance>(key:K,value:WidgetAppearance[K])=>onChange({...appearance,[key]:value});
  const chart=normalizeChartPresentation(appearance.chart);
  const patchChart=<K extends keyof ChartPresentation>(key:K,value:ChartPresentation[K])=>patch('chart',normalizeChartPresentation({...chart,[key]:value}));
  const metric = kind !== 'text' && kind !== 'shortcut' && kind !== 'answers';
  const visual=kind==='analysis'?analysisVisual(query??defaultAnalysisQuery()):undefined;
  const heatmap=kind==='hour'&&chart.hourStyle==='heatmap';
  const analysisBars=visual==='horizontal'||visual==='vertical'||visual==='grouped'||visual==='groupedVertical';
  const bars=kind==='bar'||kind==='table'||visual==='horizontal'||visual==='grouped';
  const axis=bars||analysisBars||kind==='line'||kind==='area'||kind==='hour';
  const legend=kind==='donut'||(kind==='analysis'&&query?.mode==='grouped'&&visual!=='horizontal'&&visual!=='vertical');
  const valueSize=kind==='kpi'||kind==='bar'||kind==='table'||kind==='line'||kind==='area'||kind==='hour'||visual==='kpis';
  return <section aria-label="Apariencia del widget" style={{display:'grid',gap:11}}>
    {metric&&visual!=='kpis'&&<details open style={{display:'grid',gap:8}}>
      <summary style={{fontSize:13,fontWeight:600,cursor:'pointer',paddingBlock:5}}>Visualización y escala</summary>
      <div style={{display:'grid',gap:9,marginTop:8}}>
        <label style={{fontSize:12}}>Paleta<select style={field} value={chart.palette} onChange={event=>patchChart('palette',event.target.value as ChartPresentation['palette'])}><option value="auto">Automática</option><option value="ocean">Océano</option><option value="forest">Bosque</option><option value="warm">Cálida</option><option value="mono">Monocromática</option></select></label>
        {(axis||kind==='kpi')&&<div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
          {([['minimum','Mínimo (≤ 0)'],['maximum','Máximo (> 0)'],['target','Objetivo (> 0)']] as const).filter(([key])=>key==='target'?!heatmap:axis).map(([key,label])=><label key={key} style={{fontSize:12}}>{label}<input type="number" step="any" style={field} placeholder="Auto" value={chart[key]??''} onChange={event=>patchChart(key,event.target.value===''?null:Number(event.target.value))}/></label>)}
        </div>}
        {bars&&<label style={{fontSize:12}}>Estilo de barras<select style={field} value={chart.barStyle} onChange={event=>patchChart('barStyle',event.target.value as ChartPresentation['barStyle'])}><option value="bar">Barras</option><option value="lollipop">Ranking · puntos</option></select></label>}
        {kind==='hour'&&<label style={{fontSize:12}}>Actividad por hora<select style={field} value={chart.hourStyle} onChange={event=>patchChart('hourStyle',event.target.value as ChartPresentation['hourStyle'])}><option value="columns">Columnas</option><option value="heatmap">Mapa de calor</option></select></label>}
        {axis&&!heatmap&&<label style={{fontSize:12,display:'flex',gap:7}}><input type="checkbox" checked={chart.grid} onChange={event=>patchChart('grid',event.target.checked)}/>Mostrar líneas de cuadrícula</label>}
        {(bars||analysisBars)&&<label style={{fontSize:12,display:'flex',gap:7}}><input type="checkbox" checked={chart.values} onChange={event=>patchChart('values',event.target.checked)}/>Mostrar valores en el gráfico</label>}
      </div>
    </details>}
    <label style={{fontSize:12}}>Subtítulo<input style={field} value={appearance.subtitle} maxLength={240} onChange={event=>patch('subtitle',event.target.value)}/></label>
    <details><summary>Colores y tarjeta</summary><div style={{display:'grid',gap:9}}>
    {([['background','Fondo'],['foreground','Texto'],['accent','Color principal'],['borderColor','Borde']] as const).map(([key,label])=><label key={key} style={{fontSize:12}}>{label}
      <div style={{display:'flex',gap:5,alignItems:'center'}}>
        <input type="color" aria-label={label} value={appearance[key]||'#4359C9'} style={{width:44,minHeight:36,boxSizing:'border-box',padding:2}} onChange={event=>patch(key,event.target.value)}/>
        <span style={{fontSize:12,flex:1}}>{appearance[key]||'Automático'}</span>
        <button type="button" aria-label={'Restablecer '+label} style={btn} disabled={!appearance[key]} onClick={()=>patch(key,'')}>Restablecer</button>
      </div>
    </label>)}
    </div></details>
    <details><summary>Tipografía y formato</summary><div style={{display:'grid',gap:9}}>
    {([['titleSize','Tamaño de título',10,28],['valueSize','Tamaño de valor',16,64],['padding','Espaciado',4,36],['radius','Radio del borde',0,24],['decimals','Decimales (-1 = auto)',-1,6]] as const).filter(([key])=>(key!=='valueSize'||valueSize)&&(key!=='decimals'||metric)).map(([key,label,min,max])=><label key={key} style={{fontSize:12}}>{label}
      <input type="number" style={field} min={min} max={max} value={appearance[key]} onChange={event=>patch(key,Math.max(min,Math.min(max,Number(event.target.value)||0)))}/>
    </label>)}
    <label style={{fontSize:12}}>Alineación<select style={field} value={appearance.alignment} onChange={event=>patch('alignment',event.target.value as WidgetAppearance['alignment'])}><option value="left">Izquierda</option><option value="center">Centro</option><option value="right">Derecha</option></select></label>
    {([['prefix','Prefijo',20],['suffix','Sufijo / unidad',20],['linkLabel','Texto del enlace',90]] as const).filter(([key])=>key==='linkLabel'?kind==='shortcut':metric).map(([key,label,max])=><label key={key} style={{fontSize:12}}>{label}<input style={field} value={appearance[key]} maxLength={max} onChange={event=>patch(key,event.target.value)}/></label>)}
    {([['showTitle','Mostrar título'],['showLegend','Mostrar leyenda'],['compact','Abreviar números']] as const).filter(([key])=>key==='showLegend'?legend:key==='compact'?metric:true).map(([key,label])=><label key={key} style={{fontSize:12,display:'flex',gap:7}}><input type="checkbox" checked={appearance[key]} onChange={event=>patch(key,event.target.checked)}/>{label}</label>)}
    </div></details>
  </section>;
}
