import test from 'node:test';
import assert from 'node:assert/strict';
import * as links from '../src/lib/dashboard-links.ts';
import { canManageDashboardDefinitions } from '../src/lib/dashboard-access.ts';
import { IDS } from '../src/constants/ids.ts';
import { loadDashboards } from '../src/lib/dashboard-store.ts';
import { createDashboard, DASHBOARD_PREFIX } from '../src/lib/dashboard-model.ts';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('a managed shortcut without its dashboard ID cannot open the default dashboard', () => {
  const request = links.readDashboardRequest('?omniShortcut=managed-v1');
  assert.deepEqual(request, { kind: 'invalid' });
  assert.equal(links.resolveDashboardSelection(['default-dashboard'], request, 'default-dashboard'), null);
});

test('malformed or duplicate dashboard references never select a fallback dashboard', () => {
  for (const search of ['?omniDashboard=', '?omniDashboard=abc', '?omniDashboard=valid-id&omniDashboard=other-id', '?omniDashboard=valid-id&omniDashboard=valid-id']) {
    assert.equal(links.readDashboardFromSearch(search), null);
    assert.deepEqual(links.readDashboardRequest(search), {kind:'invalid'});
    assert.equal(links.resolveDashboardSelection(['valid-id'], links.readDashboardRequest(search), 'valid-id'), null);
  }
  assert.equal(links.resolveDashboardSelection(['valid-id'], links.readDashboardRequest('?omniDashboard=missing-id'), 'valid-id'), null);
});
test('direct links override the previous selection; generic page may select a default', () => {
  const ids = ['first-id','second-id'];
  assert.equal(links.resolveDashboardSelection(ids, links.readDashboardRequest('?omniDashboard=second-id'), 'first-id'), 'second-id');
  assert.equal(links.resolveDashboardSelection(ids, links.readDashboardRequest(''), 'second-id'), 'second-id');
  assert.equal(links.resolveDashboardSelection(ids, links.readDashboardRequest(''), 'missing-id'), 'first-id');
  assert.equal(links.resolveDashboardSelection([], links.readDashboardRequest(''), ''), null);
});
test('viewer reads dedicated records without making a legacy settings request', async () => {
  const dashboard = createDashboard('Visible');
  const paths = [];
  const client = { async get(path) {
    paths.push(path);
    if(path === '/rest/supportDashboards') return { data: { supportDashboards: [
      {id:'record',dashboardKey:DASHBOARD_PREFIX+dashboard.id,enabled:true,configJson:JSON.stringify(dashboard)},
    ] } };
    throw Error('legacy settings not permitted');
  }};
  const result = await loadDashboards(client, {includeLegacy:false});
  assert.equal(result[0].dashboard.id,dashboard.id);
  assert.deepEqual(paths,['/rest/supportDashboards']);
});
test('published dashboard entry uses a dedicated read-only viewer', () => {
  const entry = read('src/front-components/support-overview.tsx');
  assert.match(entry,/component:\s*DashboardViewer/);
  const admin = read('src/front-components/admin-center.tsx');
  assert.match(admin,/<Dashboards embedded [^>]*mode="studio"/);
  const ui = read('src/ui/dashboard-page.tsx');
  assert.match(ui, /<Dashboards[^>]*mode="viewer"/);
  assert.match(ui, /\{isStudio&&<button[^\n]*>\{t\('Customer view'\)\}<\/button>/);
});
test('studio previews the draft through the viewer instead of publishing it', () => {
  const ui = read('src/ui/dashboard-page.tsx');
  assert.match(ui, /<DashboardViewer[^>]*previewDashboard=/);
  assert.match(ui, /t\('Customer view'\)/);
  assert.match(ui, /includeLegacy:\s*isStudio/);
});

test('Studio requires the native application flag and effective dashboard read and write permissions', async () => {
  const fields=['dashboardKey','configJson','enabled'].map(name=>({id:name,name,isActive:true}));
  const query=(flags,write,restrictedFields={},read=true,identifier=IDS.DASHBOARD_OBJECT)=>({
    async query(){return {
      currentUser:{currentUserWorkspace:{permissionFlags:flags,objectPermissions:[
        {objectMetadataId:'installed-dashboard-object',canReadObjectRecords:read,canUpdateObjectRecords:write,restrictedFields}
      ]}},
      objects:{edges:[{node:{id:'installed-dashboard-object',universalIdentifier:identifier,isActive:true,fieldsList:fields}}]}
    };}
  });
  assert.equal(await canManageDashboardDefinitions(query(['APPLICATIONS'],true)),true);
  assert.equal(await canManageDashboardDefinitions(query([],true)),false);
  assert.equal(await canManageDashboardDefinitions(query(['APPLICATIONS'],false)),false);
  assert.equal(await canManageDashboardDefinitions(query(['APPLICATIONS'],true,{},false)),false);
  assert.equal(await canManageDashboardDefinitions(query(['APPLICATIONS'],true,{configJson:{canUpdate:false}})),false);
  assert.equal(await canManageDashboardDefinitions(query(['APPLICATIONS'],true,{enabled:{canRead:false}})),false);
  assert.equal(await canManageDashboardDefinitions(query(['APPLICATIONS'],true,{},true,'wrong-object')),false);
  await assert.rejects(canManageDashboardDefinitions({async query(){throw Error('unavailable');}}),/unavailable/);
});
