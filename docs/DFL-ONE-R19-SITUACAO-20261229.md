# Situação dos mandatos R19 (E01–E38 e C01–C12) — 29/12/2026

| Item | Situação | Evidência ou o que falta |
|---|---|---|
| E04 conferência Pix no card | implementado, aguardando certificação | `components/operation/PixReceiptCheck.tsx` |
| E06 nova tentativa no card | parcial | decisão no card (`hooks/useRedeliveryDecision.ts`); falta jornada renderizada com pedido do cliente e paradas agrupadas |
| E07 ordem por rota | implementado, aguardando certificação | `components/routes/RouteOrderingChoice.tsx`; falta levar à ficha da rota (V12) |
| E09 central de comunicação | parcial | histórico mais limpo; faltam abas Cliente/Integração e hierarquia do V10 |
| E13 saldo negativo | implementado, aguardando certificação | `scripts/tests/stock-beverage-auto.test.ts`, `verify-v100-4-stock-authority.cjs` |
| E14–E15 sem aviso repetido, pendência única | implementado, aguardando certificação | Início e Central |
| E16–E18 reconciliação | parcial | `/estoque/reconciliar`; faltam origem da divergência completa e revisão manual de bebidas |
| E03, E05, E08 | não revisados contra V06–V09 | card compacto, paradas agrupadas, ficha e relações |
| E20 Home aprovada preservada | atendido | só entrou a pendência de estoque |
| E30–E38 Ligeiro transversal | parcial | estoque e pendências; falta percorrer V18–V23 |
| C01–C12 sem avisos concorrentes | parcial | aviso de saldo substituído; falta auditoria dos demais avisos (Entregas e Site) |
| E27–E29, V14, V15 | não recebidos | — |

Nada foi publicado em HML nem em produção; não há APK novo.
