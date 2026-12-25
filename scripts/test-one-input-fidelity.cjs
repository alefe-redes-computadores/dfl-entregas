/** DS08: nenhum campo volta ao padrão reprovado (só linha embaixo, sem canto) e a fundação de foco continua. Estático. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):e.name.endsWith('.tsx')?[path.join(dir,e.name)]:[]);
const bad=[];
for(const file of [...walk('app'),...walk('components')]){
  fs.readFileSync(file,'utf8').split('\n').forEach((line,i)=>{
    if(/<(input|textarea)\b|const (FIELD|field|input) =/.test(line)&&/\bborder-b\b/.test(line)&&/\bpx-0\b/.test(line))bad.push(`${file}:${i+1}`);
  });
}
assert.deepEqual(bad,[],'campo apenas com linha inferior e sem respiro');
const css=fs.readFileSync('app/globals.css','utf8');
assert.ok(css.includes('DS08 — fundação única dos campos')&&css.includes('border-radius: 16px')&&css.includes('[class*="rounded"]:has(> :is(input, textarea)'));
assert.ok(fs.readFileSync('components/deliveries/AddressParts.tsx','utf8').includes("const FIELD = 'h-12 w-full min-w-0 rounded-2xl border"));
assert.ok(fs.readFileSync('AGENTS.md','utf8').includes('Fidelidade de campos e formulários — DS08'));
console.log('ONE input fidelity PASS');
