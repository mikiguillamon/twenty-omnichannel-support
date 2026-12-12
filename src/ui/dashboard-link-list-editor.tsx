import { t } from 'twenty-sdk/front-component';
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
  return <section aria-label={t('Widget links')} style={{display:'grid',gap:12}}>
    {links.map((link,index)=>{
      const patch=(changes:Partial<DashboardLink>)=>onChange(links.map(item=>item.id===link.id?{...item,...changes}:item));
      const invalidUrl=Boolean(link.url.trim()&&!dashboardLinkUrl(link.url));
      return <fieldset key={link.id} style={{display:'grid',gap:12,minWidth:0,margin:0,padding:'12px 0 0',border:0,borderTop:'1px solid var(--omni-rule)'}}>
        <legend style={{fontSize:13,fontWeight:600,padding:'0 8px 0 0'}}>{t('Link') + ' '}{index+1}</legend>
        <label style={{fontSize:12}}>{t('Link title')}<input style={field} value={link.title} required maxLength={DASHBOARD_LINK_TITLE_LENGTH} onChange={event=>patch({title:event.target.value})}/>
        </label>
        <label style={{fontSize:12}}>{t('HTTPS URL or internal path')}<input style={field} value={link.url} required inputMode="url" aria-invalid={invalidUrl}
            placeholder={t('https://… or /objects/…')} maxLength={DASHBOARD_LINK_URL_LENGTH} onChange={event=>patch({url:event.target.value})}/>
        </label>
        <label style={{fontSize:12,display:'flex',gap:8,alignItems:'center'}}>
          <input type="checkbox" checked={link.showIcon} onChange={event=>patch({showIcon:event.target.checked})}/>{t('Show icon')}</label>
        {link.showIcon&&<>
          <details>
            <summary style={{cursor:'pointer',fontSize:12}}>
              <span style={{display:'inline-flex',gap:6,alignItems:'center',color:link.color||undefined}}>
                <NavigationIconPreview value={link.icon} size={16}/>{t('Change icon')}</span>
            </summary>
            <div style={{marginTop:8}}>
              <NavigationIconPicker value={link.icon} onChange={icon=>patch({icon})} {...{field,btn,accent}}/>
            </div>
          </details>
          <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
            <label style={{display:'inline-flex',alignItems:'center',gap:8,fontSize:12}}>{t('Icon color')}<input type="color" value={link.color||accent} style={{width:44,minHeight:36}} onChange={event=>patch({color:event.target.value})}/>
            </label>
            {link.color&&<button type="button" style={btn} onClick={()=>patch({color:''})}>{t('Reset color')}</button>}
          </div>
        </>}
        {links.length>1&&<button type="button" style={{...btn,justifySelf:'start'}} aria-label={(t('Remove link') + ' ')+(index+1)}
          onClick={()=>onChange(links.filter(item=>item.id!==link.id))}>{t('Remove link')}</button>}
      </fieldset>;
    })}
    <button type="button" style={{...btn,justifySelf:'start'}} onClick={()=>onChange([...links,makeDashboardLink()])}>{t('Add link')}</button>
  </section>;
}
