# Matriz de cobertura — candidata de 25/12/2026

Gerada a partir das telas do código e das capturas em navegador (build local, emuladores, dados fictícios). Colunas separadas de propósito:
implementação não é teste, teste não é revisão visual, e revisão do executor não é homologação independente.

- **Captura 320 px**: a rota abriu e não houve rolagem lateral. "Sem registro" = aberta sem identificador, só o estado vazio foi visto nesta rodada.
- **Revisão visual**: feita pelo executor em 390 px e 320 px nesta rodada; não substitui o Muse.
- **Contratos**: quantos scripts de teste leem o arquivo da tela (cobertura de contrato, não de comportamento completo).
- **Homologação independente**: pendente em todas as linhas.

| Rota | Captura 320 px | Revisão visual | Contratos | Independente |
|---|---|---|---|---|
| `/` | ok | sim | 34 | pendente |
| `/abastecimentos` | ok | sim | 2 | pendente |
| `/abastecimentos/coleta` | sem registro | parcial | 0 | pendente |
| `/abastecimentos/coletas` | ok | sim | 0 | pendente |
| `/abastecimentos/detalhes` | ok | sim | 3 | pendente |
| `/abastecimentos/editar` | ok | sim | 1 | pendente |
| `/abastecimentos/novo` | ok | sim | 2 | pendente |
| `/clientes` | ok | sim | 16 | pendente |
| `/clientes/details` | ok | sim | 12 | pendente |
| `/clientes/duplicados` | ok | sim | 6 | pendente |
| `/clientes/editar` | ok | sim | 1 | pendente |
| `/clientes/inteligencia` | ok | sim | 5 | pendente |
| `/clientes/local` | ok | sim | 0 | pendente |
| `/clientes/novo` | ok | sim | 0 | pendente |
| `/confirmacoes` | ok | sim | 20 | pendente |
| `/confirmar` | ok | sim | 6 | pendente |
| `/despesas` | ok | sim | 4 | pendente |
| `/despesas/editar` | ok | sim | 2 | pendente |
| `/despesas/novo` | ok | sim | 3 | pendente |
| `/entregas` | ok | sim | 17 | pendente |
| `/entregas/abrir` | ok | sim | 1 | pendente |
| `/entregas/details` | ok | sim | 32 | pendente |
| `/entregas/editar` | ok | sim | 45 | pendente |
| `/entregas/nova` | ok | sim | 70 | pendente |
| `/entregas/retornos` | ok | sim | 6 | pendente |
| `/equipe` | ok | sim | 7 | pendente |
| `/estoque` | ok | sim | 42 | pendente |
| `/estoque/arquivados` | ok | sim | 1 | pendente |
| `/estoque/catalogo` | ok | sim | 1 | pendente |
| `/estoque/compras` | ok | sim | 44 | pendente |
| `/estoque/contagem` | ok | sim | 7 | pendente |
| `/estoque/detalhes` | ok | sim | 12 | pendente |
| `/estoque/editar` | ok | sim | 9 | pendente |
| `/estoque/fornecedores` | ok | sim | 3 | pendente |
| `/estoque/movimentar` | ok | sim | 14 | pendente |
| `/estoque/novo` | ok | sim | 7 | pendente |
| `/estoque/precos` | ok | sim | 4 | pendente |
| `/estoque/relatorios` | ok | sim | 4 | pendente |
| `/hml` | não capturada (centro exclusivo da HML) | não | 1 | pendente |
| `/loja` | ok | sim | 35 | pendente |
| `/loja/caixa-de-entrada` | ok | sim | 21 | pendente |
| `/mais` | ok | sim | 21 | pendente |
| `/mais/acessos` | ok | sim | 15 | pendente |
| `/mais/acessos/evidencias` | ok | sim | 3 | pendente |
| `/mais/acessos/homologacao` | ok | sim | 4 | pendente |
| `/mais/acessos/integridade` | ok | sim | 1 | pendente |
| `/mais/acessos/leituras` | ok | sim | 2 | pendente |
| `/mais/acessos/liberacao` | ok | sim | 5 | pendente |
| `/mais/acessos/prontidao` | ok | sim | 7 | pendente |
| `/mais/acessos/publicacao` | ok | sim | 2 | pendente |
| `/mais/acessos/revogacao` | ok | sim | 2 | pendente |
| `/mais/acessos/seguranca` | ok | sim | 7 | pendente |
| `/mais/acessos/sincronizacao` | ok | sim | 2 | pendente |
| `/mais/acessos/solicitacoes` | ok | sim | 3 | pendente |
| `/mais/acompanhamento` | ok | sim | 9 | pendente |
| `/mais/acompanhamento/auditoria` | ok | sim | 1 | pendente |
| `/mais/acompanhamento/laboratorio` | ok | sim | 1 | pendente |
| `/mais/acompanhamento/ponte` | ok | sim | 2 | pendente |
| `/mais/atualizacoes` | ok | sim | 2 | pendente |
| `/mais/comunicacao` | ok | sim | 12 | pendente |
| `/mais/comunicacao/pedido` | ok | sim | 0 | pendente |
| `/mais/diagnostico` | ok | sim | 17 | pendente |
| `/mais/inteligencia` | ok | sim | 12 | pendente |
| `/mais/mensageria` | ok | sim | 11 | pendente |
| `/mais/mensageria/homologacao` | ok | sim | 1 | pendente |
| `/mais/notificacoes` | ok | sim | 10 | pendente |
| `/mais/preferencias` | ok | sim | 10 | pendente |
| `/mais/saude` | ok | sim | 0 | pendente |
| `/mais/sincronizacao` | ok | sim | 0 | pendente |
| `/motoboys` | ok | sim | 4 | pendente |
| `/motoboys/acerto` | ok | sim | 34 | pendente |
| `/motoboys/details` | ok | sim | 2 | pendente |
| `/motoboys/editar` | ok | sim | 0 | pendente |
| `/motoboys/novo` | ok | sim | 0 | pendente |
| `/relatorios` | ok | sim | 14 | pendente |
| `/rotas` | ok | sim | 25 | pendente |
| `/rotas/details` | ok | sim | 9 | pendente |
| `/rotas/editar` | ok | sim | 6 | pendente |
| `/rotas/nova` | ok | sim | 8 | pendente |
| `/site-admin` | ok | sim | 3 | pendente |

## Modais, folhas e subfluxos

Vistos: Central de alertas; seleção de produto e de fornecedor na compra; filtros de Estoque; novo fornecedor; teclado numérico da Nova entrega; detalhes, edição, acerto e rascunho recuperável (cerca de 45 estados).
Não capturados nesta rodada: sugestão de cliente na Nova entrega, seletor de rota na Nova entrega, folha de compartilhamento dos Relatórios e compartilhamento de rota (OneShare).

## Não verificado

- Aparelho físico (teclado Android, safe area real, instalação por cima, sincronização após atualizar).
- APK de homologação (`com.dfl.entregas.hml`): faltam as configurações `DFL_HML_*` no repositório.
- Medição de desempenho em aparelho.
