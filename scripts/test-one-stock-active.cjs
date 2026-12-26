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

// Autoridade única: marcas legadas não reativam, cache local e histórico passam pela mesma regra.
assert.equal(read({id:'d',active:'false'}).active,false);assert.equal(read({id:'e',active:0}).active,false);assert.equal(read({id:'f',active:null}).active,true);
assert.match(fs.readFileSync('store/useAppStore.ts','utf8'),/state\.stockProducts = state\.stockProducts\.map\(readStockProduct\)/);
assert.match(fs.readFileSync('app/estoque/relatorios/page.tsx','utf8'),/productMap = useMemo\(\(\) => new Map\(allProducts\.map/);
console.log('ONE stock authority PASS');
