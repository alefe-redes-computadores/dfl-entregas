/** Only listing/details retain scroll. New/edit/movement forms have a fresh entry. */
export function isFreshOperationalForm(path:string){
  return /\/(?:nova|novo|editar|movimentar|contagem)\/?$/.test(path);
}
export function keyboardOcclusion(layoutHeight:number,visualHeight:number,offsetTop:number,baselineHeight:number,editing:boolean){
  if(!editing||![layoutHeight,visualHeight,offsetTop,baselineHeight].every(Number.isFinite))return {open:false,occlusion:0};
  const loss=Math.max(0,baselineHeight-visualHeight,layoutHeight-visualHeight-offsetTop);
  const open=loss>=120;
  return {open,occlusion:open?Math.max(0,Math.round(layoutHeight-visualHeight-offsetTop)):0};
}
export function fieldScrollDelta(rect:{top:number;bottom:number},visible:{top:number;bottom:number},margin=16){
  const top=visible.top+margin,bottom=visible.bottom-margin;
  if(bottom<=top)return 0;
  if(rect.top<top)return Math.round(rect.top-top);
  if(rect.bottom>bottom)return Math.round(Math.min(rect.bottom-bottom,rect.top-top));
  return 0;
}
