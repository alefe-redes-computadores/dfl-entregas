/** Compatibility with older Android WebViews lacking CanvasRenderingContext2D.roundRect. */
export function roundedCanvasPath(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
  const radius=Math.max(0,Math.min(r,w/2,h/2));
  if(typeof ctx.roundRect==='function'){ctx.roundRect(x,y,w,h,radius);return;}
  ctx.moveTo(x+radius,y);ctx.arcTo(x+w,y,x+w,y+h,radius);ctx.arcTo(x+w,y+h,x,y+h,radius);
  ctx.arcTo(x,y+h,x,y,radius);ctx.arcTo(x,y,x+w,y,radius);ctx.closePath();
}
/** Identidade compartilhada das imagens. Usa o logotipo real do app, com fallback vetorial. */
export async function paintDflBrand(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): Promise<void> {
  // O canvas não espera a fonte: sem isto a imagem pode sair na fonte do sistema.
  try { await globalThis.document?.fonts?.load('700 32px Figtree'); } catch { /* segue com a fonte reserva */ }
  ctx.fillStyle = '#F5F3ED';
  ctx.beginPath(); roundedCanvasPath(ctx, x, y, size, size, Math.round(size * .225)); ctx.fill();
  try {
    const logo = new Image();
    const loaded = new Promise<void>((resolve, reject) => {
      const timer=setTimeout(()=>{logo.onload=null;logo.onerror=null;reject(new Error('Tempo limite do logotipo'));},2500);
      logo.onload = () => {clearTimeout(timer);resolve();};
      logo.onerror = () => {clearTimeout(timer);reject(new Error('Logotipo indisponível'));};
    });
    logo.src = '/brand/dfl-entregas.png?v=3';
    await loaded;
    ctx.save();ctx.beginPath();roundedCanvasPath(ctx, x, y, size, size, Math.round(size * .225));ctx.clip();
    ctx.drawImage(logo, x, y, size, size);ctx.restore();
  } catch {
    ctx.fillStyle = '#12151A';ctx.font = `700 ${Math.round(size * .37)}px Figtree, Arial`;
    ctx.textAlign = 'center';ctx.fillText('DFL', x + size / 2, y + size * .64);ctx.textAlign = 'left';
  }
}

export function paintFittedText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && ctx.measureText(`${value}…`).width > maxWidth) value = value.slice(0, -1);
  return `${value}…`;
}
