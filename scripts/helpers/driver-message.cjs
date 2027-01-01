/** Texto real gerado pelo compositor, para os testes conferirem comportamento em vez de trechos do código. */
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'../..'),resolve=Module._resolveFilename;
Module._resolveFilename=function(r,...a){if(r.startsWith('@/')){const base=path.join(root,r.slice(2));for(const e of ['.ts','.tsx','/index.ts'])if(fs.existsSync(base+e))return base+e;}return resolve.call(this,r,...a);};
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const whatsapp=require(path.join(root,'lib/whatsapp.ts'));
const base={id:'t1',customer_id:'c',completed:false,created_at:'2026-12-26T18:00:00Z',fulfillment_mode:'delivery',origin:'loja',order_id:'77',customer_name:'Cliente Teste',address_string:'Rua Modelo, 10 - Centro',value:40,customer_charge:40,payment_state:'collect_on_delivery',is_paid:false};
const order=extra=>({...base,...extra});
const single=(extra,...rest)=>whatsapp.deliveryMessageText(order(extra),undefined,undefined,[order(extra)],1,...rest);
const group=(a,b)=>whatsapp.deliveryMessageText(order(a),undefined,undefined,[order(a),order({id:'t2',order_id:'78',...b})],1);
module.exports={...whatsapp,order,single,group};
