/** Explicit read/navigation surfaces only. Do not enable the global shortcut in editors. */
const GLOBAL_SEARCH_SURFACES=new Set(['/','/mais','/loja','/entregas','/rotas','/clientes','/motoboys','/estoque','/abastecimentos','/despesas','/relatorios']);
export const GLOBAL_SEARCH_REQUEST='dfl:open-global-assistant';
export function isGlobalSearchSurface(path:string):boolean {
 return GLOBAL_SEARCH_SURFACES.has(path.replace(/\/+$/,'')||'/');
}
