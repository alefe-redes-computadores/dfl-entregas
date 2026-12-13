# PR #23 — Terminal release checklist (escopo congelado)
Autoridade: proprietário; certificação independente Guardian MASTER. 12/12/2026. Base B726; mesma branch e mesma PR. Sem nova macrocirurgia, sem implantação parcial anunciada como definitiva.

## 1. Evidências já obtidas
HEAD 69a872ebd9d813e81a2ed0c9782761f6cc0a3d4c, run 48972937726:
- 4/4 jobs SUCCESS (PRE-APK, Emulator, Chromium, build isolado).
- Logs Emulator: GOLD OP10B EDIT, GOLD ROUTE SEQUENCE, GUARDIAN_IV_CREATION_EMULATOR, FINANCIAL EPOCH1 RULES EMULATOR (53), FINANCIAL EPOCH1 AUTH SDK (endpoint de enrollment, consumo concorrente/replay, refresh, sessões nomeadas, negação legado, ativação).
- Chromium: 320/360/390/430; busca e destino, fluxo contextual, exportação completa 35 pedidos. Não demonstra Share Android.
- Vercel previews Entregas e Tracking SUCCESS.
HEAD 71d40d6: build e Emulator SUCCESS. PRE-APK R40: ReferenceError process not defined no VM. Correção do harness fornece flag OFF explicitamente, mantém regressões anteriores e acrescenta asserção de chave legada. Não declarar novo SHA verde antes de consultar jobs.

## 2. Fronteiras privilegiadas — inventário de rotas no HEAD 71d40d6
Leitura das entradas HTTP (46 arquivos route.ts), classificação estática, não auditoria dinâmica das credenciais ou deployments:
- Owner/adminAuth: access canonical, claim (também fluxo staff), integrity, operations (também staff), readiness, refresh, revoke, staging; integration bot-recovery, customer-identity, diagnostic/message-trace, diagnostics, kitchen-stage, maintenance (alias adminAuth), manual-messaging, manual-pickup, manual-tracking, messaging-commission, messaging-diagnostics, route-kick, site-contact-sync, site-kitchen-sync, site-pickup-sync, site-pix-sync, terminal-sync; tracking admin audit/certify/handoff/inspect via authorizedOwner. Quando DFL_FINANCIAL_EPOCH_REQUIRED for true, a proxy do adminAuth verifica revogação e epoch de owner. Não tratar sessões staff como owner.
- Máquina/contrato separado: bot-recipient-check, diagnostic/delivery-trace, diagnostic/repair-site-finalization, events, outbox/drain, worker. Segredos/HMAC/autoridade Site existentes não passam pela proxy de owner; não alterar unilateralmente. Tracking bridge/auto accept/issue/receipt têm autoridades delegadas distintas; tracking authorize/status usam contratos de acesso de cliente e issue/revoke/sync/confirm delegam a gate1/http. Verificar helpers e receptores operacionais efetivos, não apenas imports.
- Exceção intencional: system/financial-enrollment verifica Google recente com raw Auth, código de uso único, flag OFF. system/release é metadado público.
- Site Pix: persistência e confirmação ainda exigem método Pix já reconhecido no contrato; conversão de dinheiro para Pix comercial permanece dependência bilateral. Não emitir evento incompatível nem marcar ACK falso.
A classificação das entradas não certifica o comportamento de Admin SDK fora do repositório, credenciais, env, jobs agendados, regras ativas, funções de produção ou clientes externos.

## 3. Checklist de encerramento — ordem de dependência
| Gate | Prova necessária | Estado |
|---|---|---|
| G1 candidato | Todos os jobs no mesmo SHA, diff-check, TS, PRE-APK, build isolado, sem relaxamento | Pendente novo SHA |
| G2 contratos | Matriz REV E/F e A01–13 + adendos: requisito, fluxo, evidência e divergência; corrigir somente omissão comprovada | Parcial; 61 referências indexadas não são 61 homologações |
| G3 produtores/consumidores | Inventário efetivo de writers Admin, workers e Site; contrato bilateral dinheiro→Pix validado com replay/idempotência | Pendente externo |
| G4 transição | Readback rules owner-only, inventário de registros novos existentes (zero ou reconciliação explícita), backup, rascunhos/filas reconciliados em cada ambiente utilizado, exclusão de escritores legados; preflight Web Storage isolado não comprova IndexedDB ou Android | Pendente proprietário/infra |
| G5 sessão real | Flags explicitamente controladas, emissão/renovação/negação legado e revogação com Firebase efetivo, teste físico com sessão separada, sem criar platform_managed até prova da barreira | Auth Emulator aprovado; produção não certificada |
| G6 homologação física | APK candidato de laboratório (não release), imagem resumida/detalhada no destinatário de teste, compras, sequência, busca, início de rota e retorno; não emitir mensagem comercial real sem autorização | Pendente |
| G7 publicação | Auditoria MASTER, merge protegido, build oficial assinado, VersionCode superior a 726, verificação SHA-256, integridade do APK e fluxo nativo; readback de Web e Android, sem retriar rate limit | HOLD |

## 4. Regra de encerramento
Não abrir trabalho adicional após os gates. Não republicar por estética não contratada. Se a pendência depender exclusivamente de dispositivo, administração Firebase/Vercel ou outro aplicativo, registrar exatamente a intervenção necessária e pausar novas alterações no mesmo ponto até evidência; não gerar commits ou laboratórios repetidos para aparentar avanço. Não aplicar rules candidatas nem emitir token de produção nesta etapa. A etapa de exclusão de legado precede introdução de novos registros. Rollback não pode permitir que legado leia ou altere nova representação já persistida. B726 continua autoridade de release até G7. ZERO FALSE GREEN.

## 5. Fechamento residual após homologação preliminar B727
- HEAD 44624bbb2fa6032e331525aa06a6955c2508374b: laboratório 48989787337, 4/4 SUCCESS confirmado no GitHub; preservar este checkpoint. Não equivale a homologação física das alterações posteriores.
- Transcrição da B727: correções agrupadas de Coletas, pagamento ao fornecedor, navegação, saúde, filtros, notificações, atualização Android, densidade de telas, experiência de clientes e compras. Modo mercado mantém uma única compra por tentativa e uma conferência física separada; preço real somente pelo fluxo de compra existente.
- Candidata posterior exige novo PRE-APK/Chromium/Emulator/build no mesmo SHA; não repetir o laboratório de 44624bbb.
- G3–G5 continuam dependentes de evidência produtiva; G6 exige novo APK assinado e homologação dos fluxos alterados; G7 permanece HOLD até certificação independente. Nenhuma Rule/flag produtiva ativada por esta intervenção.
