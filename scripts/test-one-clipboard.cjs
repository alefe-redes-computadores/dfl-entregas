/** Área de transferência: uma autoridade só, plugin nativo no APK, nada sobrescrito em silêncio. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const load=deps=>{const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync('lib/native/clipboard.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(id=>{if(id in deps)return deps[id];throw Error('dep '+id);},mod,mod.exports);return mod.exports;};
let isNative=false,nativeRead,written;
const lib=load({'@capacitor/core':{Capacitor:{isNativePlatform:()=>isNative,isPluginAvailable:()=>true}},'@capacitor/clipboard':{Clipboard:{read:async()=>nativeRead(),write:async v=>{written=v.string;}}}});
const web=value=>Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:value}});
(async()=>{
 web({readText:async()=>'#1234 pedido\nlinha 2',writeText:async v=>{written='web:'+v;}});
 assert.deepEqual(await lib.readClipboard(),{state:'text',text:'#1234 pedido\nlinha 2'});
 await lib.writeClipboardText('a');assert.equal(written,'web:a');
 web({readText:async()=>'   '});assert.equal((await lib.readClipboard()).state,'empty');
 web({readText:async()=>{throw Error('NotAllowedError');}});assert.equal((await lib.readClipboard()).state,'unavailable');
 web(undefined);assert.equal((await lib.readClipboard()).state,'unavailable');
 // No aparelho a API do navegador nem é consultada.
 isNative=true;web({readText:async()=>{throw Error('não deveria ser chamado');}});
 nativeRead=()=>({value:'pedido nativo',type:'text/plain'});assert.equal((await lib.readClipboard()).text,'pedido nativo');
 nativeRead=()=>{throw Error('There is no data on the clipboard');};assert.equal((await lib.readClipboard()).state,'empty');
 nativeRead=()=>({value:'data:image/png;base64,AA',type:'image/png'});assert.equal((await lib.readClipboard()).state,'empty');
 nativeRead=()=>{throw Error('Unable to read clipboard from the given Context');};assert.equal((await lib.readClipboard()).state,'unavailable');
 await lib.writeClipboardText('b');assert.equal(written,'b');

 assert.deepEqual(lib.appendPasted('','a'),{value:'a',repeated:false});
 assert.deepEqual(lib.appendPasted('a','b'),{value:'a\n\nb',repeated:false});
 assert.equal(lib.appendPasted('a\n\nb','b').repeated,true);
 assert.equal(lib.appendPasted('pedido 12','pedido 1').repeated,false,'trecho parecido não é repetição');

 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):/\.tsx?$/.test(e.name)?[path.join(dir,e.name)]:[]);
 const direct=['app','components','lib','hooks'].flatMap(walk).filter(f=>f!==path.join('lib','native','clipboard.ts')&&/navigator\.clipboard|execCommand\(['"]copy/.test(fs.readFileSync(f,'utf8')));
 assert.deepEqual(direct,[],'acesso direto à área de transferência fora da autoridade');
 assert.ok(require(path.resolve('package.json')).dependencies['@capacitor/clipboard'],'plugin nativo declarado');
 console.log('ONE clipboard PASS');
})().catch(error=>{console.error(error);process.exit(1);});
