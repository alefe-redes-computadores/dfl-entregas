'use strict';
// Identidade comercial ONE: Keeta é amarelo (como no Site), 99Food é âmbar; nenhuma superfície volta ao roxo.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const badge=read('components/deliveries/DeliveryOriginBadge.tsx');
assert.match(badge,/keeta:\{word:'Keeta',background:'#ffd100',foreground:'#151515'/,'selo Keeta amarelo com texto escuro');
assert.match(badge,/food99:\{word:'99',background:'#ffbf24'/,'99Food preserva a identidade');
const config=fs.existsSync(path.join(root,'tailwind.config.ts'))?read('tailwind.config.ts'):read('tailwind.config.js');
assert.match(config,/keeta: \{ DEFAULT: '#ffd100'/,'token único do Keeta');
const purple=/violet|purple|fuchsia|#7938e8|#8b5cf6|#c4b5fd|#a78bfa/i;
// Valor associado ao Keeta: ternário, mapa por canal ou preferência da plataforma.
const bound=/(?:['"]keeta['"]\s*\?|isKeeta\s*\?|\bkeeta\s*:|\bKeeta\s*:|source:\s*'keeta')\s*(\{[^{}]*\}|'[^']*'|"[^"]*"|`[^`]*`|[^}]*\})/g;
const walk=dir=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):/\.(tsx?|jsx?)$/.test(e.name)?[dir+'/'+e.name]:[]);
const offenders=[];
for(const file of [...walk('app'),...walk('components'),...walk('lib')])
  for(const match of read(file).matchAll(bound))if(purple.test(match[1]))offenders.push(file+': '+match[1].slice(0,80));
assert.deepEqual(offenders,[],'Keeta nunca em roxo');
console.log('ONE channel identity PASS');
