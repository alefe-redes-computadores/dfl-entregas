# ONE — continuidade e índice de autoridade (DFL Entregas e Ligeiro)

Ponto de entrada para quem assume o repositório. Regras ficam em `AGENTS.md`; aqui, só onde estamos e onde procurar. Conferir o estado real com `git log` e a PR antes de agir: este arquivo pode estar atrasado.

## Índice
| Assunto | Onde |
|---|---|
| Governança, autoridade, testes, proteções | `AGENTS.md` |
| Design e critérios de aceitação | `docs/ONE-PREMIUM-DESIGN-DNA.md` |
| Contratos de experiência para testes | `scripts/lib/design-contracts.cjs` |
| Inteligência operacional e convergência GPT | `docs/DFL-INTELIGENCIA-OPERACIONAL-MAPA-20261221.md` |
| Convergência GPT (matriz por capacidade) | `docs/ONE-CONVERGENCIA-GPT-20261222.md` |
| Homologação (HML) | `docs/DFL-HML-*.md` |
| Suíte local antes do APK | `node scripts/pre-apk.cjs` (não roda `tsc`; rodar à parte) |
| Laboratório de navegador | `scripts/test-r85-browser-lab.cjs` (variáveis no próprio arquivo; CI `chromium`) |

## Estado em 22/12/2026
- Engenharia: branch `claude/epic-fermat-is4y8s`, PR #33. Sem merge e sem push em `main`.
- Persistência local em IndexedDB (Dexie), aviso de envio pendente e prova de durabilidade: `docs/ONE-PERSISTENCIA-LOCAL-20261222.md`. Falta conferir em aparelho físico na homologação.
- Candidata HML publicada: commit `64387f67`. Preservar até nova autorização; commit com `[hml]` publica, então só com autorização.
- Pendentes de autorização ou de terceiros: APK, assinatura, publicação, merge, homologação física, certificação independente, retentativas.
- Convergência com `engineering/one-absolute-intelligence-gold` (`dcfc7b8f`) feita na branch em 22/12. Itens que dependem do Site estão marcados na matriz; o fence de revisão comercial não existe na `main` do Site.
- Decisão do proprietário em aberto: como registrar o pagamento quando o troco passa do fundo. Contrato vigente: o acerto espera a devolução de tudo que os clientes entregaram e não guarda como o troco excedente foi pago. Pix da loja: confere. Dinheiro de outros clientes: volta menos, sem ser retenção (na conferência manual seria contado como retido). Dinheiro do motoboy: a loja deve a ele. Até haver política, a tela sinaliza e nada é lançado sozinho.
- Keeta passou a amarelo em todas as superfícies (guarda `test-one-channel-identity`). Em pedidos do Site, urgência, código e itens de preparo voltaram a funcionar sem conexão; homologar a reconexão.
- Nenhuma área está congelada, inclusive Acerto (ver `AGENTS.md`).
- Experiência ainda não revisada tela a tela: estados de carregamento, erro e sem conexão; revisão visual (não só geométrica) em 390, 412 e 430 px; texto técnico em telas administrativas de diagnóstico; imagens e mensagens geradas sob a Governança V2.
