import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

test('dashboard confirmation exposes its title, description and two native actions',async()=>{
  const loader=registerHooks({load(url,context,next){
    if(!url.endsWith('dashboard-confirmation.tsx'))return next(url,context);
    const source=ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{
      jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,
    }}).outputText;
    return {format:'module',source,shortCircuit:true};
  }});
  try{
    const {DashboardConfirmation}=await import('../src/ui/dashboard-confirmation.tsx');
    const html=renderToStaticMarkup(createElement(DashboardConfirmation,{
      title:'Retirar el acceso',description:'Se conserva el dashboard.',confirmLabel:'Retirar',
      onConfirm(){assert.fail('confirmed while rendering');},onCancel(){assert.fail('cancelled while rendering');},
      styles:{card:{},btn:{},primary:{},muted:'gray'},
    }));
    assert.match(html,/role="dialog"/);
    const titleId=html.match(/aria-labelledby="([^"]+)"/)[1],descriptionId=html.match(/aria-describedby="([^"]+)"/)[1];
    assert(html.includes('id="'+titleId+'"'));assert(html.includes('id="'+descriptionId+'"'));
    assert.match(html,/Retirar el acceso/);assert.match(html,/Se conserva el dashboard/);
    assert.deepEqual([...html.matchAll(/<button[^>]*type="button"[^>]*>([^<]+)<\/button>/g)].map(match=>match[1]),['Cancelar','Retirar']);
  }finally{loader.deregister();}
});
