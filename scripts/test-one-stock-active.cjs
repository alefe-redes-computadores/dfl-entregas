// GR09: produto sem a marca de ativo aparece nos seletores; arquivado continua arquivado.
const assert=require('assert'),fs=require('fs'),ts=require('typescript'),vm=require('vm');
const src=fs.readFileSync('lib/stock.ts','utf8');
const line=src.split('\n').find(l=>l.startsWith('export const readStockProduct'));
assert(line,'leitura de produto presente');
const box={exports:{}};vm.runInNewContext(ts.transpileModule(line,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,box);
const read=box.exports.readStockProduct;
assert.equal(read({id:'a'}).active,true);
assert.equal(read({id:'b',active:false}).active,false);
const kept={id:'c',active:true};assert.equal(read(kept),kept);
assert.match(fs.readFileSync('store/useAppStore.ts','utf8'),/stockProductsSnap\.docs\.map\(d => readStockProduct\(/);
console.log('ONE stock active PASS');
