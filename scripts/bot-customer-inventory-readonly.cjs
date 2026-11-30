'use strict';
/**
 * Offline DFL-only duplicate inventory. No SDK, network, DB mutations or auto-merge.
 * Input: owner-approved private export {scope:"DFL_ENTREGAS_CUSTOMERS",customers:[...]}.
 * Output: private proposal file, mode 0600, refuses overwrite.
 */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
function national(v){
 const raw=String(v??'').trim();
 if(!/^[+\d()\s.-]+$/.test(raw))return '';
 let digits=raw.replace(/\D/g,'');
 if(raw.startsWith('+')&&!(digits.startsWith('55')&&[12,13].includes(digits.length)))return '';
 if(digits.startsWith('55')&&[12,13].includes(digits.length))digits=digits.slice(2);
 return /^[1-9]\d[2-9]\d{7,8}$/.test(digits)?digits:'';
}
function inventory(input){
 if(input?.scope!=='DFL_ENTREGAS_CUSTOMERS'||!Array.isArray(input.customers))throw Error('Exportação DFL inválida.');
 const seen=new Set(),groups=new Map(),weak=new Map();
 for(const c of input.customers){
  const id=String(c?.id||'');
  if(!id||id.length>256||seen.has(id))throw Error('Identidade de cliente ausente/duplicada no export.');
  seen.add(id);
  const name=normalize(c.name),phone=national(c.phone),address=normalize(c.address);
  if(!name||!phone||!address)continue;
  const key=JSON.stringify([name,phone,address]),row=groups.get(key)||[];
  row.push(c);groups.set(key,row);
  const pp=weak.get(phone)||new Set();pp.add(key);weak.set(phone,pp);
 }
 const candidates=[...groups.values()].filter(r=>r.length>1).map(rows=>{
  const external=[...new Set(rows.flatMap(c=>Array.isArray(c.externalIdentityIds)?c.externalIdentityIds.filter(x=>typeof x==='string'&&x):[]))];
  return {proposal_id:crypto.createHash('sha256').update(rows.map(c=>c.id).sort().join('\0')).digest('hex').slice(0,16),
   evidence:'exact_name_phone_address',status:external.length>1?'conflicting_external_identity':'manual_review_required',
   customer_ids:rows.map(c=>c.id).sort(),automatic_merge:false,
   required_before_merge:['verify individual identity','snapshot all linked orders and contact records','record old-to-new ID map','human approval','transactional reversible alias plan; no delete']};
 });
 return {scope:input.scope,total:seen.size,exact_candidates:candidates.length,shared_phone_distinct_groups:[...weak.values()].filter(x=>x.size>1).length,candidates};
}
if(require.main===module){
 if(process.argv.includes('--self-test')){
  const x=inventory({scope:'DFL_ENTREGAS_CUSTOMERS',customers:[
   {id:'a',name:'Pessoa Teste',phone:'(55) 98765-4321',address:'Rua Sintética 1',externalIdentityIds:['x']},
   {id:'b',name:'Pessoa Teste',phone:'+55 55 98765-4321',address:'Rua Sintetica 1',externalIdentityIds:['y']},
   {id:'c',name:'Outra Pessoa',phone:'55987654321',address:'Rua Sintética 1'},
   {id:'d',name:'Pessoa Teste',phone:'invalid',address:'Rua Sintética 1'}]});
  assert.equal(x.exact_candidates,1);assert.equal(x.shared_phone_distinct_groups,1);
  assert.deepEqual(x.candidates[0].customer_ids,['a','b']);assert.equal(x.candidates[0].status,'conflicting_external_identity');
  assert.equal(x.candidates[0].automatic_merge,false);assert.throws(()=>inventory({scope:'FINANCAS',customers:[]}));
  console.log('BOT CUSTOMER INVENTORY PASS: strict DFL scope, strong match, no merge, conflict review.');
 }else{
  if(process.argv.length!==4)throw Error('Usage: node scripts/bot-customer-inventory-readonly.cjs PRIVATE_INPUT.json PRIVATE_OUTPUT.json');
  const input=path.resolve(process.argv[2]),output=path.resolve(process.argv[3]),repo=path.resolve(__dirname,'..');
  if([input,output].some(p=>p===repo||p.startsWith(repo+path.sep)))throw Error('Dados reais não podem estar no repositório.');
  const result=inventory(JSON.parse(fs.readFileSync(input,'utf8')));
  fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({total:result.total,exact_candidates:result.exact_candidates,shared_phone_distinct_groups:result.shared_phone_distinct_groups}));
 }
}
module.exports={inventory,national};
