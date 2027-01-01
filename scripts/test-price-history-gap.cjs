const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache={};
function load(file){if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',out)(id=>{const base=id.startsWith('@/')?path.join(root,id.slice(2)):id.startsWith('.')?path.join(path.dirname(file),id):null;
    if(!base)return require(id);return load(fs.existsSync(base+'.ts')?base+'.ts':path.join(base,'index.ts'));},m,m.exports);return m.exports;}
const {priceHistoryGap}=load(path.join(root,'lib/stock-pricing.ts'));
const p=[{id:'p',unit:'un'}],item={stock_product_id:'p',unit:'un',quantity:2,total_price:10};
assert.match(priceHistoryGap(p,[{status:'em_compra',items:[item]}]),/1 compra ainda não foi recebida/);
assert.match(priceHistoryGap(p,[{status:'recebido',items:[{...item,total_price:0}]}]),/1 item recebido está sem preço/);
assert.match(priceHistoryGap(p,[]),/primeira compra recebida/);
console.log('histórico de preços vazio explicado: OK');
