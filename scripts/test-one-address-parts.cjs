// V31B: separar e juntar rua/número/bairro nunca pode perder texto do endereço.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const m={exports:{}};
new Function('module','exports',ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../lib/operation/address-parts.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText)(m,m.exports);
const {splitAddressParts:split,joinAddressParts:join}=m.exports;
assert.deepStrictEqual(split('Rua Zeca Mota, 123 - Alvorada'),{street:'Rua Zeca Mota',number:'123',neighborhood:'Alvorada'});
assert.deepStrictEqual(split('Rua A, 10, Centro'),{street:'Rua A',number:'10',neighborhood:'Centro'});
assert.deepStrictEqual(split('Rua A, s/n'),{street:'Rua A',number:'s/n',neighborhood:''});
for(const raw of ['','Rua A','Rua Zeca Mota, 123 - próximo à padaria - Alvorada','Rua A, 10 (em frente à escola), Centro','Condomínio X, bloco 2, ap 301','Av. B, 45 - Centro, Patos de Minas'])
  assert.strictEqual(split(raw).street===raw||join(split(raw))===raw,true,'sem perda: '+raw);
assert.strictEqual(split('Rua A, 10 - Centro - casa azul').street,'Rua A, 10 - Centro - casa azul');
assert.strictEqual(join({street:'Rua A',number:'10',neighborhood:'Centro'}),'Rua A, 10 - Centro');
assert.strictEqual(join({street:'',number:'',neighborhood:'Centro'}),'Centro');
console.log('V31B rua/número/bairro: OK');
