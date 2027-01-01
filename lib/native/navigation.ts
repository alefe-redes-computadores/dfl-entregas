// lib/native/navigation.ts

function normalizePath(pathname: string) {
  const clean = pathname.replace(/\/+$/, '');
  return clean || '/';
}

function safeInternalPath(value: string | null) {
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(value)) return null;
  try {
    const url = new URL(value, 'https://dfl.invalid');
    if (url.origin !== 'https://dfl.invalid' || url.hash) return null;
    if (!/^\/(?:$|(?:loja|entregas|rotas|clientes|motoboys|abastecimentos|estoque|despesas|equipe|mais|relatorios|confirmacoes|confirmar|site-admin)(?:\/|$))/.test(url.pathname)) return null;
    return url.pathname + url.search;
  } catch { return null; }
}

/** Origem explícita e interna; o pai canônico permanece como fallback. */
export function operationalBackTarget(pathname: string, search = ''): string | null {
  const params = new URLSearchParams(search);
  const target = safeInternalPath(params.get('returnTo'));
  if (!target) return null;
  const url = new URL(target, 'https://dfl.invalid');
  if (normalizePath(url.pathname) === normalizePath(pathname) &&
      url.searchParams.get('id') === params.get('id')) return null;
  return target;
}

/** Preserva apenas contexto operacional, sem texto livre ou credenciais. */
export function withOperationalReturnTo(href: string, origin: string): string {
  const target = safeInternalPath(href);
  const source = safeInternalPath(origin);
  if (!target || !source) return href;
  const url = new URL(target, 'https://dfl.invalid');
  const from = new URL(source, 'https://dfl.invalid');
  const keep = new Set(['id', 'date', 'customer', 'allDates', 'customerMetrics', 'status', 'payment', 'aba', 'tab', 'cliente', 'collection', 'addressId', 'create', 'motoboy', 'origin', 'fulfillment', 'filter', 'competencia', 'historico', 'stockReturn', 'returnTo']);
  const clean = new URLSearchParams();
  from.searchParams.forEach((value, key) => {
    if (keep.has(key) && (key !== 'returnTo' || safeInternalPath(value))) clean.set(key, value);
  });
  const query = clean.toString();
  const context = from.pathname + (query ? '?' + query : '');
  if (context.length > 1600 || (url.pathname === from.pathname && url.searchParams.get('id') === from.searchParams.get('id'))) return href;
  url.searchParams.set('returnTo', context);
  return url.pathname + url.search;
}

export function rememberOperationalDeparture(href:string,query?:string,owner?:string):void {
 if(typeof window==='undefined')return;
 const origin=window.location.pathname+window.location.search;
 const destination=withOperationalReturnTo(href,origin);
 const context=new URL(destination,'https://dfl.invalid').searchParams.get('returnTo');
 if(!context)return;
 try{
  window.sessionStorage.setItem('dfl:r85:departure-scroll:'+context,String(Math.round(window.scrollY)));
  if(query!==undefined&&owner)window.sessionStorage.setItem('dfl:context:search:'+encodeURIComponent(owner)+':'+context,query.slice(0,110));
 }catch{/* optional storage */}
}
/** Search stays in the current device session, never in nested returnTo URLs. */
export function consumeOperationalSearch(origin:string,owner?:string):string|null{
 if(typeof window==='undefined')return null;
 const safe=safeInternalPath(origin);if(!safe||!owner)return null;
 try{const key='dfl:context:search:'+encodeURIComponent(owner)+':'+safe;const value=window.sessionStorage.getItem(key);window.sessionStorage.removeItem(key);return value;}catch{return null;}
}
export function withCurrentOperationalReturnTo(href: string, captureScroll=false): string {
  if(typeof window==='undefined')return href;
  const origin=window.location.pathname+window.location.search;
  const target=withOperationalReturnTo(href,origin);
  // Só o evento de navegação pode capturar a saída. Uma leitura/renderização
  // de href não sobrescreve a posição de retorno.
  if(captureScroll&&target!==href){
    rememberOperationalDeparture(href);
  }
  return target;
}

function withParams(
  pathname: string,
  params: URLSearchParams,
  keys: string[],
) {
  const next = new URLSearchParams();
  keys.forEach((key) => {
    const value = params.get(key);
    if (value) next.set(key, value);
  });
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function nativeBackTarget(pathname: string, search = ''): string | null {
  const path = normalizePath(pathname);
  const params = new URLSearchParams(search);

  // Raízes operacionais: botão Android minimiza o app.
  if (path === '/' || path === '/loja') return null;

  const explicit = operationalBackTarget(path, search);
  if (explicit) return explicit;

  // Ponte do Admin comercial: retorno canônico para Minha Loja.
  if (path === '/site-admin') return '/loja';

  // Fluxo externo de confirmação: respeita o retorno explícito do próprio fluxo.
  if (path === '/confirmar') {
    return safeInternalPath(params.get('returnTo')) || '/confirmacoes';
  }

  // Edição deve voltar ao detalhe da mesma entidade, sem depender do histórico.
  if (path === '/entregas/editar') {
    const id = params.get('id');
    return id
      ? withParams('/entregas/details', params, ['id', 'date'])
      : withParams('/entregas', params, ['date']);
  }

  if (path === '/rotas/editar') {
    const id = params.get('id');
    return id
      ? withParams('/rotas/details', params, ['id', 'date'])
      : withParams('/rotas', params, ['date']);
  }

  if (path === '/clientes/editar') {
    const id = params.get('id');
    return id ? `/clientes/details?id=${encodeURIComponent(id)}` : '/clientes';
  }

  if (path === '/motoboys/editar' || path === '/motoboys/acerto') {
    const id = params.get('id');
    return id ? `/motoboys/details?id=${encodeURIComponent(id)}` : '/motoboys';
  }

  if (path === '/abastecimentos/editar') {
    const id = params.get('id');
    return id
      ? `/abastecimentos/detalhes?id=${encodeURIComponent(id)}`
      : '/abastecimentos';
  }

  if (path === '/estoque/editar' || path === '/estoque/movimentar') {
    const id = params.get('id');
    return id
      ? `/estoque/detalhes?id=${encodeURIComponent(id)}`
      : '/estoque';
  }

  // Detalhes e cadastros voltam ao pai canônico.
  if (path === '/entregas/details' || path === '/entregas/nova') {
    return withParams('/entregas', params, ['date']);
  }

  if (path === '/rotas/details' || path === '/rotas/nova') {
    return withParams('/rotas', params, ['date']);
  }

  if (path === '/clientes/details' || path === '/clientes/novo' || path === '/clientes/duplicados' || path === '/clientes/local') {
    return '/clientes';
  }

  if (path === '/motoboys/details' || path === '/motoboys/novo') {
    return '/motoboys';
  }

  if (path === '/abastecimentos/detalhes' || path === '/abastecimentos/novo') {
    return params.get('collection')==='1'?'/abastecimentos/coletas':'/abastecimentos';
  }
  if (path === '/abastecimentos/coletas') return '/loja';
  if (path === '/abastecimentos/coleta') {const id=params.get('id');return id?'/abastecimentos/detalhes?id='+encodeURIComponent(id)+'&collection=1':'/abastecimentos/coletas';}

  if (
    path === '/estoque/detalhes' ||
    path === '/estoque/novo' ||
    path === '/estoque/contagem' ||
    path === '/estoque/compras' ||
    path === '/estoque/relatorios' ||
    path === '/estoque/arquivados' ||
    path === '/estoque/fornecedores' ||
    path === '/estoque/precos' ||
    path === '/estoque/catalogo'
  ) {
    return '/estoque';
  }

  if (path === '/despesas/novo' || path === '/despesas/editar') return '/despesas';

  // Hubs/listas de segundo nível.
  if (
    path === '/entregas' ||
    path === '/rotas' ||
    path === '/clientes' ||
    path === '/motoboys' ||
    path === '/abastecimentos' ||
    path === '/estoque' ||
    path === '/equipe' ||
    path === '/despesas'
  ) {
    return '/loja';
  }

  // Central hoje possui retorno canônico para Mais.
  if (path === '/confirmacoes') return '/mais';

  if (['/mais/notificacoes','/mais/saude','/mais/preferencias','/mais/atualizacoes','/mais/diagnostico','/mais/inteligencia','/mais/acessos','/mais/comunicacao'].includes(path)) return '/mais';
  if (path === '/mais/acompanhamento/auditoria') return '/mais/acompanhamento';
  if (path === '/mais/comunicacao/pedido') return '/mais/comunicacao';
  if (path === '/mais/mensageria') return '/mais/comunicacao?tab=mensagens';
  if (path === '/mais/acompanhamento') return '/mais/comunicacao?tab=acompanhamento';

  // Relatórios e Mais retornam ao comando principal.
  if (path === '/relatorios' || path === '/mais') return '/';

  // Página desconhecida: nunca reintroduzir loop de histórico.
  return '/';
}

/** A mesma saída explícita atende cabeçalho, abas e busca global. */
export const OPERATIONAL_LEAVE_REQUEST='dfl:operational-leave-request';
export function requestOperationalLeave(proceed:()=>void):void {
  if(typeof window==='undefined'){proceed();return;}
  const event=new CustomEvent(OPERATIONAL_LEAVE_REQUEST,{cancelable:true,detail:{proceed}});
  if(window.dispatchEvent(event))proceed();
}
