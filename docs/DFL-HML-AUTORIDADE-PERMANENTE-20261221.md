# HML — autoridade permanente de identidades de teste

Sem segredos, UIDs ou tokens neste documento.

## Contrato (código)
- Única decisão: `hmlAccess()` em `lib/tracking/hml/policy.ts`. Usada por (1) `POST /api/internal/hml-tracking` (Centro, via `authorizedOwner`), (2) `POST /api/internal/hml-access` (consulta do `AuthGuard`). Interface nunca decide sozinha.
- Autoriza somente se: `DFL_HML_TRACKING_ENABLED=1` + `DFL_TRACKING_TENANT_ID=DFL_HML_A` + `DFL_TRACKING_HML_OWNER_OPT_IN=1` + projeto do navegador e credencial do servidor = `dfl-finance` + nenhuma variável de envio real/Supabase ativa + UID na allowlist e fora da revogação.
- Papel `hml_tester`: a conta aprovada usa o app real com dados sintéticos (ver "App real na HML"). No servidor **não** é superadministrador e **não** recebe privilégio de produção. Em produção (sem flag) a API de acesso responde 404 e o build nem consulta.

## Variáveis (nomes reais conferidos no código)
| Variável | Função |
|---|---|
| `DFL_TRACKING_HML_OWNER_OPT_IN` | **nome correto do opt-in** (`=1`). `DFL_TRACKING_HML_OPT_IN` **não existe** no contrato (erro de redação anterior) |
| `DFL_TRACKING_HML_OWNER_UID` | legado, 1 UID (continua válido) |
| `DFL_TRACKING_HML_TESTER_UIDS` | nova allowlist: até 8 UIDs separados por vírgula |
| `DFL_TRACKING_HML_REVOKED_UIDS` | revogação individual; vence sobre as duas listas |

## Liberar o Muse (roteiro definitivo)
1. Authentication do `dfl-finance` → copiar o **User UID** das contas de teste.
2. Vercel → `dfl-entregas-tracking-hml` → `DFL_TRACKING_HML_TESTER_UIDS` (Production) com os UIDs, separados por vírgula; variável nova só vale na publicação seguinte (`[hml]`).
3. Publicar no `dfl-finance` o arquivo cumulativo **mantido pelo repositório do Site** (autoridade única das regras HML).
4. Site HML `/hml` → "Liberar no Admin" para a conta de teste (`hml_admins/{email}.active=true`).
5. Muse entra, roda `status` e, com os gates aprovados, usa "Opções → Carregar cenários".

## Gates cobertos (`scripts/test-hml-tracking-gate.cjs`, rodado no CI `hml-tracking-gate`)
Autorizada · não autorizada · revogada (incl. UID legado) · tenant errado · opt-in off/ausente · projeto/credencial produtiva · navegador produtivo · ambiente de produção · mensageria real ativa · UID inválido · limite de lista · paridade API × AuthGuard · resposta sem vazamento · `initData` só do superadmin · superadmin fora da allowlist · dados não fictícios intactos · regras só-leitura sintética.

## App real na HML (23/12/2026)
A conta aprovada pelo servidor usa o aplicativo real (mesmos componentes e motores), não uma cópia. Substitui o limite anterior (só o Centro de Acompanhamento).
- Concessão só no navegador de um build `dfl-finance` (`grantHmlOperator`); no servidor a conta continua sem privilégio de superadministrador.
- Mesmo perfil da APK candidata: Epoch1 e FIN01 ligados na HML web. A conta de teste admitida dispensa o código de autorização financeira (só ela, só em `dfl-finance`); produção mantém claims e documento de controle.
- Isolamento: CSP restringe conexões e imagens ao próprio site e Google/Firebase; WhatsApp, telefone, compartilhamento do sistema e links produtivos são bloqueados (arquivos gerados são baixados para conferência).
- Cenários: "Opções → Carregar cenários" (ou `muse-hml-tracking.cjs seed_operation`); não sobrescreve alterações. "Remover cenários" apaga só os sintéticos semeados.
- Diferenças em relação à APK: integrações Site↔Entregas que dependem do servidor recusam a conta de teste (usar o Centro de Acompanhamento); recursos nativos Android não existem no navegador.

## Regras do Firestore (projeto `dfl-finance`)
- Autoridade única: `firestore.hml.rules` cumulativo do repositório do Site. Este repositório é dono só do bloco `security/firestore.hml-entregas.candidate.rules`, que o Site incorpora; nunca publicar o bloco nem uma mesclagem local.
- Mudou o bloco: avisar o Site e conferir o arquivo dele antes de orientar publicação.
- Alcance da revogação (emulador, 23/12/2026): condição só no bloco do Entregas nega apenas as coleções exclusivas; o revogado segue lendo `integration_outbox`, `Pedidos`, `Entregadores`, `Cupons` e `analytics_daily_v2` pelas permissões do Site. Para revogar de fato, a condição precisa estar também na identidade de teste das regras do Site; aí restam `Cupons` e `settings`, que têm leitura própria (medido com o arquivo cumulativo do Site).

## Liberação e revogação
- Liberar: `DFL_TRACKING_HML_TESTER_UIDS` (Vercel, projeto HML, Production, exige nova publicação) e `hml_admins/{email}.active=true` (Site HML, "Liberar no Admin"; o dono dispensa este passo).
- Revogar por UID, imediato: criar o documento `hml_revoked_uids/{UID}` no Firestore `dfl-finance` (tela, APIs HML e banco negam). Apagar o documento devolve o acesso.
- Outras formas: `hml_admins/{email}.active=false` (banco) e `DFL_TRACKING_HML_REVOKED_UIDS` (próxima publicação).

## Provas locais (emuladores, 23/12/2026)
- Regras: laboratório do Site com 50 verificações antes e depois; 840 decisões comparadas em 28 caminhos, nenhuma diferente; UID revogado negado.
- Servidor: 62 rotas/métodos chamados com a conta de teste; `2xx` apenas em informações públicas, mensageria desligada (`status: off`), admissão HML e o relatório de configuração do Centro de Acompanhamento.
- Equivalência: 14 telas, build HML x build no perfil da APK, mesmos dados e relógio, faixa HML oculta: textos iguais, no máximo 0,025% de pixels diferentes.

## Encaminhamento ao Site HML (25/12/2026)

Pedido do proprietário: permissão estritamente necessária para o ensaio de Retornos pela conta de teste. A tela já abre para a conta admitida; faltava o envio das respostas ao Site, que no servidor exige o proprietário (inexistente no `dfl-finance`) e não tem agendador na HML. Única exceção ao "sem privilégio no servidor": `POST /api/internal/hml-relay` reconcilia pedidos do Site e os encaminha **somente** a `dfl-site-*.vercel.app`. Não envia mensagens, não aceita corpo, responde 404 fora da HML e 403 para conta fora da lista ou revogada (mesmas listas e `hml_revoked_uids`). Produção inalterada.
