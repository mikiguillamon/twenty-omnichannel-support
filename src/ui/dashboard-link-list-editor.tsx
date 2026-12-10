import type { CSSProperties } from 'react';
import {
  DASHBOARD_LINK_TITLE_LENGTH, DASHBOARD_LINK_URL_LENGTH, dashboardLinkUrl, makeDashboardLink, type DashboardLink,
} from '../lib/dashboard-model.ts';
import { NavigationIconPicker, NavigationIconPreview } from './navigation-icon-picker.tsx';

type Props = {
  links:DashboardLink[];
  onChange:(links:DashboardLink[])=>void;
  styles:{field:CSSProperties;btn:CSSProperties;accent:string};
};

export function DashboardLinkListEditor({links,onChange,styles:{field,btn,accent}}:Props){
  return <section aria-label="Enlaces del widget" style={{display:'grid',gap:12}}>
    {links.map((link,index)=>{
      const patch=(changes:Partial<DashboardLink>)=>onChange(links.map(item=>item.id===link.id?{...item,...changes}:item));
      const invalidUrl=Boolean(link.url.trim()&&!dashboardLinkUrl(link.url));
      return <fieldset key={link.id} style={{display:'grid',gap:9,minWidth:0,margin:0,padding:12,border:'1px solid var(--omni-rule)',borderRadius:8}}>
        <legend style={{fontSize:12,fontWeight:600}}>Enlace {index+1}</legend>
        <label style={{fontSize:12}}>Título del enlace
          <input style={field} value={link.title} required maxLength={DASHBOARD_LINK_TITLE_LENGTH} onChange={event=>patch({title:event.target.value})}/>
        </label>
        <label style={{fontSize:12}}>URL HTTPS o ruta interna
          <input style={field} value={link.url} required inputMode="url" aria-invalid={invalidUrl}
            placeholder="https://… o /objects/…" maxLength={DASHBOARD_LINK_URL_LENGTH} onChange={event=>patch({url:event.target.value})}/>
        </label>
        <label style={{fontSize:12,display:'flex',gap:7,alignItems:'center'}}>
          <input type="checkbox" checked={link.showIcon} onChange={event=>patch({showIcon:event.target.checked})}/>Mostrar icono
        </label>
        {link.showIcon&&<>
          <details>
            <summary style={{cursor:'pointer',fontSize:12}}>
              <span style={{display:'inline-flex',gap:6,alignItems:'center',color:link.color||undefined}}>
                <NavigationIconPreview value={link.icon} size={16}/>Cambiar icono
              </span>
            </summary>
            <div style={{marginTop:8}}>
              <NavigationIconPicker value={link.icon} onChange={icon=>patch({icon})} {...{field,btn,accent}}/>
            </div>
          </details>
          <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
            <label style={{display:'inline-flex',alignItems:'center',gap:7,fontSize:12}}>Color del icono
              <input type="color" value={link.color||accent} style={{width:44,minHeight:36}} onChange={event=>patch({color:event.target.value})}/>
            </label>
            {link.color&&<button type="button" style={btn} onClick={()=>patch({color:''})}>Restablecer color</button>}
          </div>
        </>}
        {links.length>1&&<button type="button" style={{...btn,justifySelf:'start'}} aria-label={'Quitar enlace '+(index+1)}
          onClick={()=>onChange(links.filter(item=>item.id!==link.id))}>Quitar enlace</button>}
      </fieldset>;
    })}
    <button type="button" style={{...btn,justifySelf:'start'}} onClick={()=>onChange([...links,makeDashboardLink()])}>Añadir enlace</button>
  </section>;
}
