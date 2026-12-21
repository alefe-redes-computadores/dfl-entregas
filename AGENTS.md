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

## Proteções permanentes (não relaxar)
Dados locais e sessão; Epoch1/FIN01; assinatura do APK; proteção contra duplicidade; certificação independente antes do APK; homologação física antes do merge; aprovação do proprietário antes da publicação; nunca push em `main`; nunca enviar mensagens reais a clientes; Guardian ONE é dono de textos, políticas e envio de mensagens ao cliente (aqui só UX).

ZERO FALSE GREEN · ZERO DATA LOSS · ZERO VISUAL FRAGMENTATION · ZERO UNNECESSARY REWORK · LEVEL UP, NEVER DOWN.
