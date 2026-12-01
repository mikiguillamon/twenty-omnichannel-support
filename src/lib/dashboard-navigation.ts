import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { DASHBOARD_QUERY_KEY } from './dashboard-links.ts';
import { IDS } from '../constants/ids.ts';
import { DEFAULT_NAVIGATION_ICON, validateNavigationIcon } from './navigation-icons.ts';

export type PublishedDashboardLink = {
  id:string;
  name:string;
  link:string;
  position:number;
  icon:string|null;
};

type NavigationRow = {
  id:string;
  name?:string|null;
  link?:string|null;
  icon?:string|null;
  position:number;
  type:string;
  applicationId?:string|null;
  userWorkspaceId?:string|null;
  folderId?:string|null;
};

const dashboardIdPattern=/^[a-zA-Z0-9-]{4,70}$/;
/** Provenance marker: never manage manually created dashboard links without this flag. */
const OWNERSHIP_KEY='omniShortcut';
const OWNERSHIP_VALUE='managed-v1';

/** Only relative operational Twenty routes are eligible, never Settings links or external URLs. */
export function normalizeDashboardNavigationLink(value:string):string {
  const input=value.trim();
  if(!input.startsWith('/page/')||input.startsWith('//')||input.includes('\\'))throw Error('INVALID_PAGE_LINK');
  let url:URL;
  try{url=new URL(input,'https://internal.invalid');}catch{throw Error('INVALID_PAGE_LINK');}
  if(url.origin!=='https://internal.invalid'||!url.pathname.startsWith('/page/'))throw Error('INVALID_PAGE_LINK');
  if(url.hash||url.username||url.password)throw Error('INVALID_PAGE_LINK');
  const ids=url.searchParams.getAll(DASHBOARD_QUERY_KEY);
  if(ids.length!==1||!dashboardIdPattern.test(ids[0]))throw Error('INVALID_DASHBOARD_ID');
  const keys=[...url.searchParams.keys()];
  if(keys.some(key=>key!==DASHBOARD_QUERY_KEY&&key!==OWNERSHIP_KEY))throw Error('INVALID_QUERY_PARAMETERS');
  const marker=url.searchParams.getAll(OWNERSHIP_KEY);
  if(marker.length>1||(marker.length===1&&marker[0]!==OWNERSHIP_VALUE))throw Error('INVALID_OWNERSHIP_MARKER');
  return url.pathname+'?'+DASHBOARD_QUERY_KEY+'='+encodeURIComponent(ids[0])+(marker.length?'&'+OWNERSHIP_KEY+'='+OWNERSHIP_VALUE:'');
}

export function isPublishedDashboardLink(row: NavigationRow, workspaceCustomApplicationId: string): boolean {
  if(row.type!=='LINK'||row.applicationId!==workspaceCustomApplicationId||row.userWorkspaceId!==null||row.folderId!==null||!row.link)return false;
  try{
    const canonical=normalizeDashboardNavigationLink(row.link);
    return canonical===row.link&&new URLSearchParams(canonical.split('?')[1]).get(OWNERSHIP_KEY)===OWNERSHIP_VALUE;
  }catch{return false;}
}

async function readNavigation(client:MetadataApiClient) {
  const { currentWorkspace, navigationMenuItems, currentUser, getPageLayouts } = await client.query({
    currentWorkspace: { workspaceCustomApplicationId: true, workspaceUrls:{customUrl:true,subdomainUrl:true} },
    currentUser:{currentUserWorkspace:{permissionFlags:true}},
    getPageLayouts:{__args:{pageLayoutType:'STANDALONE_PAGE'},id:true,universalIdentifier:true},
    navigationMenuItems:{id:true,name:true,link:true,icon:true,position:true,type:true,applicationId:true,userWorkspaceId:true,folderId:true},
  });
  const workspaceCustomApplicationId=currentWorkspace?.workspaceCustomApplicationId;
  if(!workspaceCustomApplicationId||!Array.isArray(navigationMenuItems))throw Error('NAVIGATION_UNAVAILABLE');
  const layouts=(getPageLayouts??[]).filter(layout=>layout.universalIdentifier===IDS.LAYOUT_SUPPORT_HOME);
  if(layouts.length!==1||!layouts[0].id)throw Error('DASHBOARD_PAGE_UNAVAILABLE');
  const pagePath='/page/'+encodeURIComponent(layouts[0].id);
  const canManage=currentUser?.currentUserWorkspace?.permissionFlags?.includes('LAYOUTS')===true;
  const origins=new Set<string>();
  for(const value of [currentWorkspace?.workspaceUrls?.customUrl,currentWorkspace?.workspaceUrls?.subdomainUrl]){
    try{if(value){const url=new URL(value);if(/^https?:$/.test(url.protocol))origins.add(url.origin);}}catch{/* Ignore malformed metadata URLs. */}
  }
  return {rows:navigationMenuItems,workspaceCustomApplicationId,pagePath,canManage,origins};
}
type NavigationState=Awaited<ReturnType<typeof readNavigation>>;
function matchesPage(row:NavigationRow,state:NavigationState):boolean{
  return isPublishedDashboardLink(row,state.workspaceCustomApplicationId)&&row.link!.split('?')[0]===state.pagePath;
}
function dashboardDestination(link:string,state:NavigationState):string|null{
  try{
    if(link.startsWith('//')||/[\\\u0000-\u001f\u007f]/.test(link))return null;
    const relative=link.startsWith('/');
    const url=new URL(link,'https://internal.invalid');
    if(url.username||url.password||url.hash||!(relative?url.origin==='https://internal.invalid':state.origins.has(url.origin)))return null;
    if(url.pathname.replace(/\/+$/,'')!==state.pagePath)return null;
    const ids=url.searchParams.getAll(DASHBOARD_QUERY_KEY);
    if(ids.length!==1||!dashboardIdPattern.test(ids[0]))return null;
    return ids[0];
  }catch{return null;}
}
function linksFor(state:NavigationState,id:string){
  return state.rows.filter(row=>row.type==='LINK'&&row.userWorkspaceId===null&&row.link&&dashboardDestination(row.link,state)===id);
}
function displayLink(row:NavigationRow):PublishedDashboardLink{
  return {id:row.id,name:row.name||'Dashboard',link:row.link!,position:row.position,icon:row.icon??null};
}
export async function getDashboardPublication(id:string,client=new MetadataApiClient()){
  if(!dashboardIdPattern.test(id))throw Error('INVALID_DASHBOARD_ID');
  const state=await readNavigation(client);
  const entries=linksFor(state,id);
  const managed=entries.filter(row=>matchesPage(row,state)).map(displayLink);
  return {canManage:state.canManage,link:state.pagePath+'?'+DASHBOARD_QUERY_KEY+'='+encodeURIComponent(id),managed,otherCount:entries.length-managed.length};
}
export async function listPublishedDashboardLinks(client=new MetadataApiClient()):Promise<PublishedDashboardLink[]>{
  const state=await readNavigation(client);
  return state.rows.filter(row=>matchesPage(row,state)).sort((a,b)=>a.position-b.position).map(displayLink);
}
export function validateNavigationName(name:string):string{
  const result=name.trim();
  if(result.length<1||result.length>80||/[\u0000-\u001f\u007f]/.test(result))throw Error('INVALID_NAME');
  return result;
}
/** Workspace-owned root link. Metadata mutations use the current user's role. */
export async function publishDashboardLink(input:{name:string;link:string;icon?:string},client=new MetadataApiClient()):Promise<PublishedDashboardLink>{
  const name=validateNavigationName(input.name);
  const icon=validateNavigationIcon(input.icon||DEFAULT_NAVIGATION_ICON);
  const normalized=normalizeDashboardNavigationLink(input.link);
  const link=normalized.includes('&'+OWNERSHIP_KEY+'=')?normalized:normalized+'&'+OWNERSHIP_KEY+'='+OWNERSHIP_VALUE;
  const state=await readNavigation(client);
  if(!state.canManage)throw Error('LAYOUTS_REQUIRED');
  if(normalized.split('?')[0]!==state.pagePath)throw Error('INVALID_PAGE_LINK');
  const id=dashboardDestination(normalized,state);
  if(!id)throw Error('INVALID_DASHBOARD_ID');
  if(linksFor(state,id).length)throw Error('ALREADY_PUBLISHED');
  const position=state.rows.filter(row=>row.userWorkspaceId===null&&row.folderId===null)
    .reduce((max,row)=>Math.max(max,row.position),-1)+1;
  const {createNavigationMenuItem}=await client.mutation({
    createNavigationMenuItem:{
      __args:{input:{name,link,icon,type:'LINK',position,userWorkspaceId:null}},
      id:true,name:true,link:true,icon:true,position:true,applicationId:true,userWorkspaceId:true,folderId:true,type:true,
    },
  });
  if(!createNavigationMenuItem?.id||createNavigationMenuItem.link!==link||createNavigationMenuItem.name!==name||createNavigationMenuItem.icon!==icon)throw Error('PUBLISH_NOT_CONFIRMED');
  if(!matchesPage(createNavigationMenuItem,state))throw Error('PUBLISH_NOT_SHARED');
  return displayLink(createNavigationMenuItem);
}
export async function updateDashboardLink(id:string,input:{name:string;icon?:string},client=new MetadataApiClient()):Promise<void>{
  const name=validateNavigationName(input.name);
  const icon=input.icon===undefined?undefined:validateNavigationIcon(input.icon);
  const state=await readNavigation(client);
  if(!state.canManage)throw Error('LAYOUTS_REQUIRED');
  const item=state.rows.find(row=>row.id===id);
  if(!item||!matchesPage(item,state))throw Error('LINK_NOT_MANAGED');
  const {updateNavigationMenuItem}=await client.mutation({updateNavigationMenuItem:{__args:{input:{id,update:{name,...(icon?{icon}:{})}}},id:true,name:true,icon:true}});
  if(updateNavigationMenuItem?.id!==id||updateNavigationMenuItem.name!==name||(icon!==undefined&&updateNavigationMenuItem.icon!==icon))throw Error('UPDATE_NOT_CONFIRMED');
}
export async function renameDashboardLink(id:string,name:string,client=new MetadataApiClient()):Promise<void>{
  return updateDashboardLink(id,{name},client);
}
export async function unpublishDashboardLink(id:string,client=new MetadataApiClient()):Promise<void>{
  const state=await readNavigation(client);
  if(!state.canManage)throw Error('LAYOUTS_REQUIRED');
  const item=state.rows.find(row=>row.id===id);
  if(!item||!matchesPage(item,state))throw Error('LINK_NOT_MANAGED');
  const {deleteNavigationMenuItem}=await client.mutation({deleteNavigationMenuItem:{__args:{id},id:true}});
  if(deleteNavigationMenuItem?.id!==id)throw Error('DELETE_NOT_CONFIRMED');
}
