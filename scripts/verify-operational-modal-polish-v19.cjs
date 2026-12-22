const fs = require('fs');
let errors = 0;
const ok = (value, label) => {
  console.log(`${value ? 'OK' : 'ERRO'}: ${label}`);
  if (!value) errors += 1;
};
const store = fs.readFileSync('store/useAppStore.ts', 'utf8');
const checklist = fs.readFileSync('components/routes/RouteDepartureChecklist.tsx', 'utf8');
const route = fs.readFileSync('components/home/RouteAccordion.tsx', 'utf8');
ok(store.includes('void kickSiteRoute(routeId'), 'integração do Site não bloqueia o fechamento do modal');
ok(store.includes('.catch((kickError)'), 'falha assíncrona continua tratada');
ok(store.split('Reprocessar integração do Site nas ferramentas da rota').length === 3 && !store.includes('Sincronizar Site'), 'recuperação aponta para o controle que existe, na saída e na baixa');
ok(checklist.includes('useMemo('), 'cálculos do checklist memoizados');
ok(checklist.includes('aria-busy={busy}'), 'estado ocupado acessível');
ok(checklist.includes('LoaderCircle') && checklist.includes('animate-spin'), 'feedback visual imediato');
ok(checklist.includes('busySeconds >= 4'), 'espera longa recebe explicação');
ok(checklist.includes('useOperationalDialog(panelRef')&&fs.readFileSync('hooks/useOperationalDialog.ts','utf8').includes("document.body.style.overflow='hidden'"), 'fundo, foco e back protegidos pelo ciclo compartilhado');
ok(route.includes('await safeRouteHaptic();\n      await startRoute(route.id,signature);') && route.includes('catch { /* feedback tátil é opcional */ }'), 'confirmação da saída tem feedback tátil imediato');
if (errors) {
  console.error(`\nV19: ${errors} contrato(s) falharam.`);
  process.exit(1);
}
console.log('\nV19 MODAIS OPERACIONAIS: ZERO ERROS');
