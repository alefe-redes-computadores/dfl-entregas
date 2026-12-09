const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const path='hooks/useFilterDraft.ts',src=fs.readFileSync(path,'utf8');
const moduleSource=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const m={exports:{}};let state=null;
const react={useState:()=>[state,update=>{state=typeof update==='function'?update(state):update;}]};
new Function('module','exports','require',moduleSource)(m,m.exports,()=>react);
let applied={status:'pendentes',origin:'site'},renders=0;
const render=()=>m.exports.useFilterDraft(applied);
let draft=render();draft.begin();draft=render();assert.equal(draft.dirty,false);draft.patch({status:'todas'});draft=render();assert.equal(draft.dirty,true);assert.equal(applied.status,'pendentes');
draft.cancel();draft=render();assert.equal(draft.open,false);assert.equal(draft.dirty,false);assert.deepEqual(draft.value,applied);
draft.begin();draft=render();draft.patch({origin:'ifood'});draft=render();draft.apply(next=>{applied=next;renders++;});draft=render();
assert.deepEqual(applied,{status:'pendentes',origin:'ifood'});assert.equal(renders,1);assert.equal(draft.open,false);
for(const name of ['entregas','rotas','clientes','motoboys','estoque','abastecimentos','despesas']){
 const source=fs.readFileSync('app/'+name+'/page.tsx','utf8');
 assert(source.includes('useFilterDraft(')&&source.includes('onClose={filterDraft.cancel}')&&source.includes('filterDraft.apply(')&&source.includes('draftPreview')&&source.includes('preview={draftPreview===null?null:'),name);
 const ast=ts.createSourceFile(name+'.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);assert.equal(ast.parseDiagnostics.length,0,name);
}
console.log('ONE FILTER: draft/cancel/apply isolated in seven operational modules PASS');
