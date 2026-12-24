// Endereço textual e localização são dados distintos: completar bairro não derruba o ponto.
const fs=require('fs'),path=require('path'),assert=require('assert'),ts=require('typescript');
const root=path.resolve(__dirname,'..');
const cache={};
function load(rel){
  if(cache[rel])return cache[rel];
  const m={exports:{}};cache[rel]=m.exports;
  const js=ts.transpileModule(fs.readFileSync(path.join(root,rel+'.ts'),'utf8'),{compilerOptions:{module:1,target:9}}).outputText;
  new Function('module','exports','require',js)(m,m.exports,name=>name.startsWith('@/')?load(name.slice(2)):require(name));
  return cache[rel]=m.exports;
}
const {keepsResolvedLocation:keeps,linkForAddress:link,locationOrigin:origin}=load('lib/operation/resolved-location');
const {splitAddressParts:split,joinAddressParts:join}=load('lib/operation/address-parts');
const {deliverySearchMapLink}=load('lib/operation/delivery-create-fastlane');
const {resolveStopLocation}=load('lib/maps');
const POINT='https://www.google.com/maps/search/?api=1&query=-18.5789,-46.5186';
// 1 e 2: API com endereço completo ou sem bairro preenche os campos disponíveis.
assert.deepStrictEqual(split('Rua Zeca Mota, 123 - Alvorada'),{street:'Rua Zeca Mota',number:'123',neighborhood:'Alvorada'});
assert.deepStrictEqual(split('Rua Zeca Mota, 123'),{street:'Rua Zeca Mota',number:'123',neighborhood:''});
assert.deepStrictEqual(split('Rua Zeca Mota - Alvorada'),{street:'Rua Zeca Mota',number:'',neighborhood:'Alvorada'});
assert.deepStrictEqual(split('Rua A - casa azul'),{street:'Rua A - casa azul',number:'',neighborhood:''});
// 3: bairro completado depois da seleção, letra a letra, com e sem número.
for(const base of ['Rua Zeca Mota, 123','Rua Zeca Mota','Rua Zeca Mota 123','Avenida Paracatu, s/n','Residencial Ipê, 40']){
  const pin={address:base,link:POINT};
  for(const typed of ['A','Al','Alvorada']){
    assert.strictEqual(link(pin,base+' - '+typed),POINT,base+' - '+typed);
    assert.strictEqual(link(pin,base+', '+typed),POINT,base+', '+typed);
  }
}
const parts=split('Rua Zeca Mota');parts.neighborhood='Alvorada';
assert(keeps('Rua Zeca Mota',join(parts)),'bairro pelo campo próprio conserva o ponto');
// 6: rua ou número diferentes pedem nova resolução; voltar ao original recupera.
const pin={address:'Rua Zeca Mota, 123 - Alvorada',link:POINT};
for(const other of ['Rua Zeca Mota, 12 - Alvorada','Rua Zeca Mota, 1234','Rua Zeca Motta, 123','Rua Zeca Mota - Alvorada','Av. Brasil, 123',''])assert.strictEqual(link(pin,other),'',other);
assert.strictEqual(link(pin,'Rua Zeca Mota, 123 - Centro'),POINT);
assert.strictEqual(link({address:'Rua Zeca Mota',link:POINT},'Rua Zeca Mota, 500'),'','número acrescentado é mudança material');
// 4 e 5: sem API, o utilitário gera o link pelo texto, e texto novo gera link novo.
const typed=deliverySearchMapLink('Rua Zeca Mota, 123');
assert.strictEqual(origin(typed),'text');assert.strictEqual(origin(POINT),'point');assert.strictEqual(origin(''),'none');
assert.strictEqual(origin('https://maps.app.goo.gl/abc123'),'point');
assert.strictEqual(link({address:'Rua Zeca Mota, 123',link:typed},'Rua Zeca Mota, 123 - Alvorada'),'');
assert(decodeURIComponent(deliverySearchMapLink('Rua Zeca Mota, 123 - Alvorada')).includes('Alvorada'));
assert.strictEqual(deliverySearchMapLink('Rua Zeca Mota, 123 - Alvorada',POINT),POINT,'ponto obtido prevalece no salvamento');
// 8: rotas usam o ponto quando existe e o texto quando não existe.
assert.strictEqual(resolveStopLocation({address_string:'Rua Zeca Mota - Alvorada'},POINT),'-18.5789,-46.5186');
assert(resolveStopLocation({address_string:'Rua Zeca Mota, 123 - Alvorada'},'').includes('Zeca Mota'));
// 7: cadastro e edição usam a mesma regra, inclusive rascunho e endereço reaproveitado.
for(const page of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx']){
  const s=fs.readFileSync(path.join(root,page),'utf8');
  assert(s.includes('useResolvedPin(')&&s.includes('locationPin.linkFor(next)')&&s.includes('locationPin.forget()'),page);
}
// Rascunho recuperado: o número trocado e desfeito depois de reabrir ainda devolve o ponto original.
const {mergeResolvedPins:merge}=load('lib/operation/resolved-location');
const salvo=JSON.parse(JSON.stringify({primary:{address:'Rua Zeca Mota, 123',link:POINT}}));
assert.strictEqual(link(merge({},salvo).primary,'Rua Zeca Mota, 123 - Alvorada'),POINT);
const atual={primary:{address:'x',link:POINT}};
for(const lixo of [undefined,null,[],'a',{primary:{address:'x'}},{primary:{address:1,link:POINT}},{primary:{address:'x',link:''}}])assert.strictEqual(merge(atual,lixo),atual);
for(const page of ['app/entregas/nova/page.tsx','app/entregas/editar/page.tsx']){
  const s=fs.readFileSync(path.join(root,page),'utf8');
  assert(s.includes('locationPins:locationPin.pins')&&s.includes('locationPin.restore('),page+' rascunho');
}
console.log('Endereço × localização: OK');
