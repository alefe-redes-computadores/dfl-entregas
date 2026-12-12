type Sequence={family:'number'|'letter';value:number;prefix:string};
export function parseRouteSequence(name:string):Sequence|null{
 const raw=name.trim();const n=/^(Rota\\s*|R\\s*)?(\\d{1,6})$/i.exec(raw);
 if(n)return {family:'number',value:Number(n[2]),prefix:n[1]||''};
 const a=/^(Rota\\s+)?([A-Z])$/i.exec(raw);
 return a?{family:'letter',value:a[2].toUpperCase().charCodeAt(0)-64,prefix:a[1]||''}:null;
}
export function suggestNextRouteName(names:readonly string[]):string{
 const recognized=names.map(parseRouteSequence).filter((s):s is Sequence=>s!==null&&s.value>0);
 if(!recognized.length)return 'Rota 1';
 const numbers=recognized.filter(s=>s.family==='number'),letters=recognized.filter(s=>s.family==='letter');
 const group=numbers.length?numbers:letters;
 const max=group.reduce((a,b)=>b.value>a.value?b:a);
 if(max.family==='letter'&&max.value===26)return 'Rota 1';
 return max.prefix+(max.family==='letter'?String.fromCharCode(65+max.value):String(max.value+1));
}
export function sameRouteSequence(a:string,b:string):boolean{
 const x=parseRouteSequence(a),y=parseRouteSequence(b);return x&&y?x.family===y.family&&x.value===y.value:a.trim().toLocaleLowerCase('pt-BR')===b.trim().toLocaleLowerCase('pt-BR');
}
