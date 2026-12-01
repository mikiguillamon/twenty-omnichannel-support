import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDashboardNavigationLink, isPublishedDashboardLink,
  listPublishedDashboardLinks, publishDashboardLink, renameDashboardLink, unpublishDashboardLink,
  getDashboardPublication, updateDashboardLink,
} from '../src/lib/dashboard-navigation.ts';

import { IDS } from '../src/constants/ids.ts';
import { NAVIGATION_ICONS, validateNavigationIcon } from '../src/lib/navigation-icons.ts';

const operational='/page/1234abcd?omniDashboard=dashboard-1234';
const good=operational+'&omniShortcut=managed-v1';
const workspaceCustomApplicationId = '825434ae-827b-4d48-80f9-35b1f25db24e';
const item=(overrides={})=>({
  id:'shared-1',name:'General',link:good,icon:'IconLayoutDashboard',
  position:1,type:'LINK',applicationId:workspaceCustomApplicationId,userWorkspaceId:null,folderId:null,...overrides,
});
const mock=(flags=['LAYOUTS'],layoutId='1234abcd')=>{
  const entries=[item()];
  const mutations=[];
  const client={
    async query(selection){
      return {
        currentWorkspace: selection.currentWorkspace?.workspaceCustomApplicationId ? { workspaceCustomApplicationId, workspaceUrls:{customUrl:'https://crm.example',subdomainUrl:'https://workspace.example'} } : {},
        currentUser:{currentUserWorkspace:{permissionFlags:flags}},
        getPageLayouts:layoutId?[{id:layoutId,universalIdentifier:IDS.LAYOUT_SUPPORT_HOME}]:[],
        navigationMenuItems: entries.map(row => ({ ...row })),
      };
    },
    async mutation(q){
      mutations.push(q);
      if(q.createNavigationMenuItem){
        const input=q.createNavigationMenuItem.__args.input;
        const created=item({...input,id:'created-1',userWorkspaceId:null,folderId:null});
        entries.push(created);
        return {createNavigationMenuItem:created};
      }
      if(q.updateNavigationMenuItem){
        const {id,update}=q.updateNavigationMenuItem.__args.input;
        const row=entries.find(x=>x.id===id);
        Object.assign(row,update);
        return {updateNavigationMenuItem:{id,name:row.name,icon:row.icon}};
      }
      if(q.deleteNavigationMenuItem){
        const {id}=q.deleteNavigationMenuItem.__args;
        const idx=entries.findIndex(x=>x.id===id);
        const [deleted]=entries.splice(idx,1);
        return {deleteNavigationMenuItem:deleted};
      }
      throw Error('Unknown metadata mutation');
    },
  };
  return {client,entries,mutations};
};

test('dashboard URL allowlist rejects external, Settings and ambiguous routes',()=>{
  assert.equal(normalizeDashboardNavigationLink(good),good);
  assert.equal(normalizeDashboardNavigationLink(operational),operational);
  for(const invalid of [
    'https://evil.example/page/1234?omniDashboard=dashboard-1234',
    '//evil.example/page/1234?omniDashboard=dashboard-1234',
    '/settings/apps?omniDashboard=dashboard-1234',
    '/page/1234?omniDashboard=dashboard-1234&redirect=https://evil.example',
    '/page/1234?omniDashboard=dashboard-1234&omniDashboard=other-1234',
    '/page/1234?omniDashboard=abc',
    '/page/1234#fragment?omniDashboard=dashboard-1234',
  ])assert.throws(()=>normalizeDashboardNavigationLink(invalid));
});
test('navigation manager excludes personal, unrelated, and nested links',()=>{
  const isManaged = row => isPublishedDashboardLink(row, workspaceCustomApplicationId);
  assert.equal(isManaged(item()),true);
  assert.equal(isManaged(item({link:operational})),false);
  assert.equal(isManaged(item({applicationId:'app'})),false);
  assert.equal(isManaged(item({applicationId:null})),false);
  assert.equal(isManaged(item({userWorkspaceId:'person'})),false);
  assert.equal(isManaged(item({folderId:'folder'})),false);
});
test('published links are created shared, renamed and removed without deleting dashboards',async()=>{
  const {client,mutations}=mock();
  const created=await publishDashboardLink({name:'Incidencias',link:'/page/1234abcd?omniDashboard=issues-1234'},client);
  assert.equal(created.link,'/page/1234abcd?omniDashboard=issues-1234&omniShortcut=managed-v1');
  assert.equal(mutations[0].createNavigationMenuItem.__args.input.userWorkspaceId,null);
  assert.equal((await listPublishedDashboardLinks(client)).length,2);
  await renameDashboardLink(created.id,'Incidencias activas',client);
  assert.equal((await listPublishedDashboardLinks(client)).find(x=>x.id===created.id).name,'Incidencias activas');
  await unpublishDashboardLink(created.id,client);
  assert.equal((await listPublishedDashboardLinks(client)).length,1);
});
test('refuse mutations of unrelated navigation entries',async()=>{
  const {client,entries,mutations}=mock();
  entries.push(item({id:'personal',userWorkspaceId:'user-1'}));
  await assert.rejects(()=>renameDashboardLink('personal','Changed',client),/LINK_NOT_MANAGED/);
  await assert.rejects(()=>unpublishDashboardLink('personal',client),/LINK_NOT_MANAGED/);
  await assert.rejects(()=>publishDashboardLink({name:'Duplicate',link:good},client),/ALREADY_PUBLISHED/);
  entries.push(item({id:'manual',link:'/page/xyz12345?omniDashboard=manual-1234'}));
  entries.push(item({id:'other-app',applicationId:'other-app'}));
  await assert.rejects(()=>unpublishDashboardLink('manual',client),/LINK_NOT_MANAGED/);
  await assert.rejects(()=>unpublishDashboardLink('other-app',client),/LINK_NOT_MANAGED/);
  assert.equal(mutations.length,0);
});

test('publishing stops before writing when Twenty does not identify the workspace custom application', async () => {
  const { client, mutations } = mock();
  client.query = async () => ({ navigationMenuItems: [] });
  await assert.rejects(() => publishDashboardLink({ name: 'Equipo', link: operational }, client), /NAVIGATION_UNAVAILABLE/);
  assert.equal(mutations.length, 0);
});

test('publish panel resolves the installed page and preserves existing icons on name-only edits',async()=>{
  const {client,entries,mutations}=mock();
  const status=await getDashboardPublication('dashboard-1234',client);
  assert.equal(status.canManage,true);
  assert.equal(status.link,operational);
  assert.deepEqual(status.managed.map(entry=>entry.id),['shared-1']);
  assert.equal(status.otherCount,0);
  entries[0].icon='IconExistingCustom';
  await updateDashboardLink('shared-1',{name:'Nuevo nombre'},client);
  assert.equal(entries[0].icon,'IconExistingCustom');
  await updateDashboardLink('shared-1',{name:'Satisfacción',icon:'IconStar'},client);
  assert.equal(entries[0].icon,'IconStar');
  assert.equal(mutations[1].updateNavigationMenuItem.__args.input.update.icon,'IconStar');
  assert.equal(entries[0].link,good);
});
test('publish and edit fail closed for missing layouts permission, missing page or wrong page',async()=>{
  const denied=mock([]);
  assert.equal((await getDashboardPublication('dashboard-1234',denied.client)).canManage,false);
  await assert.rejects(publishDashboardLink({name:'Other',link:'/page/1234abcd?omniDashboard=other-id'},denied.client),/LAYOUTS_REQUIRED/);
  await assert.rejects(updateDashboardLink('shared-1',{name:'Other',icon:'IconStar'},denied.client),/LAYOUTS_REQUIRED/);
  await assert.rejects(unpublishDashboardLink('shared-1',denied.client),/LAYOUTS_REQUIRED/);
  assert.equal(denied.mutations.length,0);
  const wrong=mock();
  await assert.rejects(publishDashboardLink({name:'Other',link:'/page/other-layout?omniDashboard=other-id'},wrong.client),/INVALID_PAGE_LINK/);
  wrong.entries.push(item({id:'outside',link:'/page/other-layout?omniDashboard=other-id&omniShortcut=managed-v1'}));
  await assert.rejects(updateDashboardLink('outside',{name:'Other'},wrong.client),/LINK_NOT_MANAGED/);
  assert.equal(wrong.mutations.length,0);
  const missing=mock(['LAYOUTS'],null);
  await assert.rejects(getDashboardPublication('dashboard-1234',missing.client),/DASHBOARD_PAGE_UNAVAILABLE/);
});
test('equivalent manual and nested destinations are detected without taking ownership',async()=>{
  const {client,entries,mutations}=mock();
  entries.push(item({id:'manual',folderId:'folder',link:'https://crm.example/page/1234abcd/?omniDashboard=manual-id'}));
  entries.push(item({id:'personal',userWorkspaceId:'member',link:'/page/1234abcd?omniDashboard=manual-id'}));
  const result=await getDashboardPublication('manual-id',client);
  assert.equal(result.otherCount,1);
  assert.equal(result.managed.length,0);
  await assert.rejects(publishDashboardLink({name:'Duplicate',link:result.link},client),/ALREADY_PUBLISHED/);
  await assert.rejects(updateDashboardLink('manual',{name:'Other'},client),/LINK_NOT_MANAGED/);
  assert.equal(mutations.length,0);
});
test('icon catalogue permits only known native names and invalid icons never reach a mutation',async()=>{
  assert(NAVIGATION_ICONS.length>=16);
  assert.equal(validateNavigationIcon('IconStar'),'IconStar');
  assert.throws(()=>validateNavigationIcon('javascript:alert(1)'),/INVALID_ICON/);
  const {client,mutations}=mock();
  await assert.rejects(updateDashboardLink('shared-1',{name:'Other',icon:'IconUnknown'},client),/INVALID_ICON/);
  await assert.rejects(publishDashboardLink({name:'Other',link:'/page/1234abcd?omniDashboard=other-id',icon:'IconUnknown'},client),/INVALID_ICON/);
  assert.equal(mutations.length,0);
});
