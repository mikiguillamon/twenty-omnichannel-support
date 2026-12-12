/** Stable, workspace-specific dashboard deep links; no additional routes or permissions. */
export const DASHBOARD_QUERY_KEY = 'omniDashboard';
export const DASHBOARD_SHORTCUT_KEY = 'omniShortcut';
export const MANAGED_DASHBOARD_SHORTCUT = 'managed-v1';
export const isDashboardId = (value:string) => /^[a-zA-Z0-9-]{4,70}$/.test(value);

export type DashboardRequest = {kind:'list'} | {kind:'dashboard';id:string} | {kind:'invalid'};

export function readDashboardRequest(search:string):DashboardRequest {
  const params=new URLSearchParams(search);
  const ids=params.getAll(DASHBOARD_QUERY_KEY);
  if(!ids.length)return params.has(DASHBOARD_SHORTCUT_KEY)?{kind:'invalid'}:{kind:'list'};
  return ids.length===1&&isDashboardId(ids[0])?{kind:'dashboard',id:ids[0]}:{kind:'invalid'};
}

export function readDashboardFromSearch(search:string):string|null {
  const request=readDashboardRequest(search);
  return request.kind==='dashboard'?request.id:null;
}

/** An explicit link never falls back to another dashboard. */
export function resolveDashboardSelection(ids:readonly string[],request:DashboardRequest,active:string):string|null {
  if(request.kind==='invalid')return null;
  if(request.kind==='dashboard')return ids.includes(request.id)?request.id:null;
  return ids.includes(active)?active:ids[0]??null;
}

export function getDashboardLink(location:{origin:string;pathname:string;search:string}|null,id:string):string|null {
  if(!location||!isDashboardId(id))return null;
  try{
    const url=new URL(location.pathname+location.search,location.origin);
    if(!/^https?:$/.test(url.protocol)||url.origin!==location.origin)return null;
    url.searchParams.set(DASHBOARD_QUERY_KEY,id);
    url.hash='';
    // Native LINK items in Twenty recognize safe /paths as in-app routes.
    return url.pathname+url.search;
  }catch{return null;}
}
