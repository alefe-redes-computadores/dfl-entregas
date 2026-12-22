# AGENTS.md — padrão permanente ONE (Álefe) · fonte canônica

Vale para todos os executores e sessões. `CLAUDE.md` é carregado pelo Claude Code e aponta para este arquivo; não duplicar texto entre os dois.

## Regras
1. **Fazer funcionar não é suficiente.** Excelência funcional e visual, inteligência contextual, integridade dos dados, performance, usabilidade e consistência são critérios de conclusão equivalentes. Teste funcional verde não comprova excelência visual.
2. **Autonomia proativa.** Identificar e resolver inadequações sem o proprietário apontar print a print: refatorar/criar/consolidar/remover componentes e bibliotecas (com benefício concreto), reorganizar fluxos, modernizar telas não desenhadas, criar testes. Ausência de desenho não é aprovação do estado atual. Causa compartilhada se resolve na origem.
3. **Referências aprovadas são parâmetro, não coleção de telas.** Extrair linguagem, hierarquia, densidade, composição e comportamento; avaliar toda interface, existente ou futura, contra elas. Antes de apresentar candidata, fazer a própria comparação visual com as referências (`docs/ONE-PREMIUM-DESIGN-DNA.md` §8).
4. **Gate visual** antes de dar uma superfície por concluída: parece produto moderno? hierarquia clara? ação principal proporcional? informação relevante ao contexto? sem redundância, truncamento, bordas/cartões aninhados em excesso? há solução estruturalmente superior?
5. **Progressive Disclosure** em vez de expor complexidade; linguagem humana e operacional; sem termos técnicos ao usuário final.
6. **Eficiência.** Elevar a régua não aumenta o consumo: aplicar o padrão já ao escrever, para não refatorar a cada semana. Qualidade na primeira implementação, componentes canônicos (`components/ui/premium`), sem segunda engenharia estética, sem repetir auditorias ou laboratórios válidos, sem ampliar escopo indefinidamente. Concluir quando os critérios objetivos forem satisfeitos.
7. **Registrar** problema, melhoria, justificativa e evidência visual (`docs/ONE-PREMIUM-DESIGN-DNA.md` §6.1); manter reversibilidade. Não atualizar referência de teste só para aceitar regressão; ao evoluir contrato legado, trocar por asserção equivalente.
8. **Persistência:** o padrão vive no código, neste arquivo, nos testes e nos componentes, não só na memória de uma conversa.
9. **Sem identificadores técnicos na interface.** Códigos de engenharia (R72, R35, EN, UX, BM, DV, "Gate N") e fases/cirurgias não aparecem em texto visível, rótulos ou mensagens de erro ao usuário; ficam só em documentação, testes, logs e diagnósticos. Guarda automática: `scripts/test-one-experience-polish-20261221.cjs` (no pré-APK).
10. **Estados vazios e alertas.** Um único bloco compacto por estado vazio (sem card, contador e mensagem redundantes); ausência de pendência nunca usa cor de alerta (verde/neutro); cabeçalho de tela via `PageHeader`.
11. **Inteligência operacional (Ligeiro, nome conceitual).** Evoluir Busca 360, Assistente Operacional, DFL Intelligence e `lib/delivery-intelligence` de forma coesa; não criar assistente concorrente nem motor redundante; consultar o patrimônio GPT antes de reconstruir. Mapa em `docs/DFL-INTELIGENCIA-OPERACIONAL-MAPA-20261221.md`.
12. **Design DNA é autoridade sistêmica (ABSOLUTE DESIGN DNA GOLD).** Referências aprovadas (PDFs, cadernos visuais, protótipos, capturas comentadas e adendos) valem para todas as interfaces pertinentes, não só para as telas apontadas; uma única autoridade visual compartilhada (`docs/ONE-PREMIUM-DESIGN-DNA.md`); imagens e mensagens compartilhadas têm qualidade de documento comercial; nenhum refinamento visual esconde inconsistência financeira, comercial ou operacional. Certificar com capturas comparadas às referências em cenários representativos (vazio/preenchido, valores pequenos/grandes, textos curtos/longos, singular/plural, vários pedidos/rotas, carregamento/erro/sucesso, larguras diferentes); TypeScript, ausência de overflow e CI verde não certificam visual. O padrão aprovado é piso.
13. **Linguagem e estado.** Contadores com singular e plural reais (nunca "(s)"); prévia não afirma no passado o que ainda não aconteceu nem declara quitação; limitação técnica de aparelho fica sob divulgação progressiva.

## Governança de testes (22/12/2026)

**Testes protegem contratos e qualidade. Não congelam implementações obsoletas nem impedem evoluções autorizadas.**

- Preservar: proteções funcionais, financeiras, relacionais, operacionais e de segurança; contratos de integração, persistência, sincronização, idempotência e integridade.
- Teste que exige classe, texto, estrutura ou dimensão antiga depois de uma evolução autorizada é obsoleto: atualizar para a finalidade (toque, leitura, alcance, ausência de corte), mantendo ou fortalecendo a cobertura. Usar `scripts/lib/design-contracts.cjs`.
- Proibido: regredir a interface ou manter/esconder estrutura inútil para satisfazer seletor; enfraquecer teste para obter verde; tratar ausência de overflow ou CI verde como homologação.
- Todo contrato novo deve reprovar quando a finalidade se perde.

## Proteções permanentes (não relaxar)
Dados locais e sessão; Epoch1/FIN01; assinatura do APK; proteção contra duplicidade; certificação independente antes do APK; homologação física antes do merge; aprovação do proprietário antes da publicação; nunca push em `main`; nunca enviar mensagens reais a clientes; Guardian ONE é dono de textos, políticas e envio de mensagens ao cliente (aqui só UX).

ZERO FALSE GREEN · ZERO DATA LOSS · ZERO VISUAL FRAGMENTATION · ZERO UNNECESSARY REWORK · LEVEL UP, NEVER DOWN.
