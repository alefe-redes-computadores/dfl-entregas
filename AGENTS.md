# AGENTS.md — padrão permanente ONE (Álefe) · fonte canônica

Governança V2 (22/12/2026), determinada pelo proprietário (Álefe). Vale para todos os executores e sessões. `CLAUDE.md` é carregado pelo Claude Code e aponta para este arquivo; não duplicar texto entre os dois. Estado corrente e índice de autoridade: `docs/ONE-CONTINUIDADE.md`.

## Hierarquia de autoridade
1. Determinações expressas do proprietário.
2. Segurança, integridade de dados e contratos operacionais legítimos.
3. Design DNA ONE e referências de experiência aprovadas.
4. Arquitetura e implementações evolutivas vigentes.
5. Testes compatíveis com os contratos e padrões atuais.
6. Estruturas e expectativas legadas.

Nenhuma área é imutável por ter sido declarada concluída: só determinação expressa do proprietário cria restrição, e decisão de executor não se atribui a ele. Estrutura, navegação, jornadas, mensagens, imagens, comprovantes, Ligeiro, arquitetura, contratos e modelos de dados podem evoluir de forma segura e compatível, preservando resultados corretos, integridade, histórico, segurança e os gates de homologação, assinatura, merge e publicação (retificação do proprietário, 22/12/2026).

Expectativa visual legada não impede evolução autorizada. Documentos de rodada (`docs/DFL-R*`, `docs/E01*`, "Freeze Design" e similares) são registro histórico: informam, não mandam; em conflito vale este arquivo. Decisões comerciais e operacionais são do proprietário; decisão estética coberta pelo Design DNA não é devolvida a ele.

Aprovação (22/12/2026, "Evolution Authority & Approval Semantics"): elogio, aprovação de direção, aprovação funcional e aprovação integral são coisas distintas; não presumir a maior. Nem a integral expressa congela: é piso, nunca teto. Inconsistência pertinente conhecida é corrigida mesmo em área já aprovada, sem novo pedido, preservando capacidades, contratos, dados, testes, segurança e restrições expressas. Evoluir não autoriza publicar. Registro histórico que sugira congelamento está superado por esta regra.

Anti-congelamento (determinação do proprietário, 23/12/2026): aprovação histórica, testes verdes, funcionamento correto, melhorias anteriores, componentes compartilhados ou certificação passada **não dispensam** uma área de evoluir. Não basta somar requisitos novos à estrutura antiga: perguntar se a estrutura ainda é a melhor e, quando não for, substituir a arquitetura de apresentação, preservando capacidades e proteções. Testes visuais e estruturais incompatíveis são atualizados sem enfraquecer contratos funcionais. *Approval is a quality floor, never an evolution ceiling.*

Maturidade transversal (determinação do proprietário, 23/12/2026): tipografia pesada, negrito indiscriminado, bordas evidentes, superfícies rígidas e gerações visuais misturadas são defeito em qualquer área, pedida ou não; corrigir na origem (tokens e componentes compartilhados) sem sacrificar legibilidade. Autorizado trocar fontes. Detalhe em `docs/ONE-PREMIUM-DESIGN-DNA.md` §14.

## Continuidade
Retomar do último estado persistido, consultando o repositório antes de prosseguir. Não reiniciar, não reconstruir módulos, não repetir investigações válidas, não abrir engenharia ou branch concorrente. Preservar o patrimônio válido dos executores GPT, Claude e Gemini: integrar e resolver sobreposições semanticamente, sem autoridades concorrentes de dados ou inteligência, na sequência de integração e certificação do Guardian.

## Regras
1. **Fazer funcionar não é suficiente.** Excelência funcional e visual, inteligência contextual, integridade dos dados, performance, usabilidade e consistência são critérios de conclusão equivalentes. Teste funcional verde não comprova excelência visual.
2. **Autonomia proativa.** Identificar e resolver inadequações sem o proprietário apontar print a print: refatorar/criar/consolidar/remover componentes e bibliotecas (com benefício concreto), reorganizar fluxos, modernizar telas não desenhadas, criar testes. Ausência de desenho não é aprovação do estado atual. Causa compartilhada se resolve na origem. A autonomia inclui **descobrir**: cada correção ou desenho aprovado vira aprendizado para as manifestações equivalentes, sem esperar print ou pedido; ausência de apontamento não aprova uma área, e o Guardian verifica a evolução em vez de precisar descobri-la. Sem auditoria interminável nem reconstrução indiscriminada.
3. **Referências aprovadas são parâmetro, não coleção de telas.** Extrair linguagem, hierarquia, densidade, composição e comportamento; avaliar toda interface, existente ou futura, contra elas. Desenho aprovado é referência executiva (implementar, não só documentar), com a correspondência registrada no Design DNA e conferida na tela renderizada. A composição do Acerto e da conferência de saída é referência interna de maturidade (indicadores integrados, listas no lugar de caixas aninhadas, seletores compactos, ação proporcional, detalhe sob demanda), sem cópia literal nem teto; ambas seguem abertas a melhorias. Antes de apresentar candidata, fazer a própria comparação visual com as referências (`docs/ONE-PREMIUM-DESIGN-DNA.md` §8).
4. **Gate visual** antes de dar uma superfície por concluída: parece produto moderno? hierarquia clara? ação principal proporcional? informação relevante ao contexto? sem redundância, truncamento, bordas/cartões aninhados em excesso? há informação ou controle repetido, desperdício de espaço, cartão sem necessidade, mensagem mal formatada? há solução estruturalmente superior? Vale sem o proprietário apontar, inclusive em imagens geradas, mensagens, estados de carregamento, erro, vazio e sem conexão, e telas administrativas. Estados, contadores, barras, alertas, rodapés e botões contam a mesma história (nada de total completo com barra parcial, aviso repetido ou ação disponível quando bloqueada). Aprovação automatizada não é excelência visual.
5. **Progressive Disclosure** em vez de expor complexidade; linguagem humana e operacional; sem termos técnicos ao usuário final.
6. **Eficiência.** Elevar a régua não aumenta o consumo: aplicar o padrão já ao escrever, para não refatorar a cada semana. Qualidade na primeira implementação, componentes canônicos (`components/ui/premium`), sem segunda engenharia estética, sem repetir auditorias ou laboratórios válidos, sem ampliar escopo indefinidamente. Concluir quando os critérios objetivos forem satisfeitos.
7. **Registrar** problema, melhoria, justificativa e evidência visual (`docs/ONE-PREMIUM-DESIGN-DNA.md` §6.1); manter reversibilidade. Não atualizar referência de teste só para aceitar regressão; ao evoluir contrato legado, trocar por asserção equivalente.
8. **Persistência:** o padrão vive no código, neste arquivo, nos testes e nos componentes, não só na memória de uma conversa.
9. **Sem identificadores técnicos na interface.** Códigos de engenharia (R72, R35, EN, UX, BM, DV, "Gate N") e fases/cirurgias não aparecem em texto visível, rótulos ou mensagens de erro ao usuário; ficam só em documentação, testes, logs e diagnósticos. Guarda automática: `scripts/test-one-experience-polish-20261221.cjs` (no pré-APK).
10. **Estados vazios e alertas.** Um único bloco compacto por estado vazio (sem card, contador e mensagem redundantes); ausência de pendência nunca usa cor de alerta (verde/neutro); cabeçalho de tela via `PageHeader`.
11. **Inteligência operacional (Ligeiro, nome conceitual).** Evoluir Busca 360, Assistente Operacional, DFL Intelligence e `lib/delivery-intelligence` de forma coesa; não criar assistente concorrente nem motor redundante; consultar o patrimônio GPT antes de reconstruir. Mapa em `docs/DFL-INTELIGENCIA-OPERACIONAL-MAPA-20261221.md`; convergência GPT em `docs/ONE-CONVERGENCIA-GPT-20261222.md` (nenhuma capacidade é descartada em silêncio).
12. **Design DNA é autoridade sistêmica (ABSOLUTE DESIGN DNA GOLD).** Referências aprovadas (PDFs, cadernos visuais, protótipos, capturas comentadas e adendos) valem para todas as interfaces pertinentes, não só para as telas apontadas; uma única autoridade visual compartilhada (`docs/ONE-PREMIUM-DESIGN-DNA.md`); imagens e mensagens compartilhadas têm qualidade de documento comercial; nenhum refinamento visual esconde inconsistência financeira, comercial ou operacional. Certificar com capturas comparadas às referências em cenários representativos (vazio/preenchido, valores pequenos/grandes, textos curtos/longos, singular/plural, vários pedidos/rotas, carregamento/erro/sucesso, larguras diferentes); TypeScript, ausência de overflow e CI verde não certificam visual. O padrão aprovado é piso.
13. **Linguagem e estado.** Contadores com singular e plural reais (nunca "(s)"); prévia não afirma no passado o que ainda não aconteceu nem declara quitação; limitação técnica de aparelho fica sob divulgação progressiva.
14. **Componentes transversais primeiro.** Compartilhamento, imagens, mensagens, checklists e comprovantes, rotas, demonstrativos, botões, cabeçalhos, cartões, indicadores, seletores, diálogos, feedback e formatação evoluem em componentes compartilhados efetivamente consumidos, sem uniformização forçada nem sistema concorrente. Compartilhamento: `components/ui/premium/OneShare.tsx`; seletor de recorte ou seção: `components/ui/premium/Segmented.tsx`.

15. **Qualidade contínua (A03.1–A03.3, determinação do proprietário, 29/12/2026).** A jornada inteira segue o Design DNA, inclusive carregamento, erro, impedimento, confirmação e sucesso; certificar a primeira tela não certifica as seguintes. Antes de um módulo ou jornada: identificar referências aprovadas, capacidades existentes, relações e autoridades de dados, componentes compartilhados e telas consumidoras. Toda entidade mostra seu contexto relacional sob divulgação progressiva; modernizar nunca elimina informação, ação ou vínculo. Mudança substancial de identidade ou composição que contrarie referência aprovada pede aprovação. Gate executável: `scripts/test-one-quality-gates.cjs`; jornada renderizada: `scripts/test-r85-browser-lab.cjs`. Entregar ao Guardian escopo, componentes afetados, impacto, evidências, resultados e o que não foi certificado. Famílias Q01–Q12 (Design DNA §8.1). Tela nova entra em `scripts/lib/quality-coverage.json` já com captura no laboratório; os tetos e pisos do gate só mudam para melhor. Sucessão: requisitos, limitações e pendências ficam em `docs/ONE-CONTINUIDADE.md`. O executor pode evoluir regras, testes, gates, CI e componentes sem pedir aprovação técnica; isso não autoriza mudança comercial, custo novo, enfraquecer segurança, merge, migração ou publicação. Vale para telas, formulários, modais, mensagens, imagens e exportações, para qualquer executor ou sucessor. Causa da regressão de 29/12: a regra estava escrita, mas nenhum teste percorria os estados seguintes da jornada; regra nova ou repetida só conta com verificação que a reprove.
16. **Evolução sistêmica (determinação do proprietário, 29/12/2026).** Desenho aprovado é o mínimo e vale para o sistema, não só para a tela desenhada. A cada melhoria: procurar a peça existente antes de criar; evoluir a peça compartilhada (`components/ui/premium`); procurar a mesma deficiência nas outras telas e propagar onde fizer sentido; preservar informações, vínculos e capacidades; deixar uma trava contra regressão. Não esperar o proprietário apontar tela por tela. Padronizar não é deixar tudo igual. Adoção se comprova na tela renderizada, não pela existência do componente. Piso de letra: 11px em qualquer tela.

## Governança de testes

**Testes protegem qualidade e contratos. Não congelam implementações legadas.**

- Preservar ou fortalecer: proteções funcionais, financeiras, relacionais, operacionais e de segurança; contratos de integração, persistência, sincronização, idempotência e integridade.
- Obsoleto é o teste que, depois de uma evolução autorizada, ainda exige estrutura HTML, classe CSS, dimensão, espaçamento, disposição, texto, rótulo, nomenclatura, cartão, painel, marcador, componente sem utilidade ou seletor de implementação antiga. Atualizá-lo para verificar comportamento, contrato semântico, acessibilidade, responsividade ou experiência. Usar `scripts/lib/design-contracts.cjs`.
- Proibido: regredir a interface para obter verde; manter ou ocultar estrutura inútil para satisfazer seletor; enfraquecer proteção; transformar falha real em exceção; tratar ausência de overflow ou CI verde como homologação.
- Todo contrato novo deve reprovar quando a finalidade se perde. Justificar no commit as alterações relevantes de teste.

- **Identidade comercial:** iFood vermelho, 99Food âmbar, Keeta amarelo (como no Site), DFL verde; a plataforma nunca depende só da cor (nome ou selo sempre visível) e não se confunde com modalidade, estado operacional ou financeiro. Autoridade: `DeliveryOriginBadge` e o token `keeta`; guarda em `test-one-channel-identity`.

## Ligeiro (inteligência contextual transversal)
Ligeiro é a inteligência do DFL Entregas, não uma tela nem um chatbot: um conhecimento, várias manifestações (linha no próprio bloco, comportamento de componente, busca, cartão contextual, conteúdo compartilhado). Descobrir oportunidades em todos os domínios sem esperar pedido; os exemplos são o piso. Cada funcionalidade nova avalia que conhecimento produz, onde ele serve e o que o atualiza.

- Compor sobre os módulos existentes (mapa em `docs/DFL-INTELIGENCIA-OPERACIONAL-MAPA-20261221.md`; regra 11). Sinais novos seguem o contrato `ContextualSignal`; sem motor concorrente nem segunda base de verdade.
- Informar conforme a fase e o estado real, com fundamento verificável e ação pertinente. Sem evidência, silêncio. Sem painel zerado, comparação sem amostra, repetição do que já está visível ou cartão decorativo.
- Sugestão não vira ação automática; nada escreve, envia, cobra, nem muda regra comercial, financeira ou permissão. Sem custo ou serviço externo novo.
- ONE SHARE materializa o mesmo fato em tela, mensagem, imagem e exportação, sem recalcular regra por formato.
- Evoluir o componente que já mostra o fato (`LigeiroNote` dentro dele) antes de criar aviso separado.
- Cor por área, em uma autoridade (`components/assistant/domain-identity.ts`) e nos cabeçalhos: financeiro verde, rotas azul, clientes lilás, estoque âmbar. Sucesso, alerta, erro e pendência seguem o significado, não a área.

**Autoridade única (determinação do proprietário, 25/12/2026, vinculante).** Diagnósticos, interpretações, oportunidades e recomendações de qualquer tela (destaques, compras, preços, integridade, diagnóstico, sincronização, saúde) são do Ligeiro e usam a mesma fundação (`lib/operation/ligeiro-*`, `components/assistant/`); nenhuma tela cria motor próprio. Indicador objetivo, informação operacional e notificação comum continuam sendo o que são, sem a marca. Cada leitura segue diagnóstico, evidência, recomendação e ação contextual, diz o que foi e o que não foi verificado, em linguagem de operação. Ação destrutiva pede confirmação, diz o que não é afetado e não compete com a ação principal.

**Absorção, não camada paralela (determinação do proprietário, 22/12/2026).** A inteligência nasce potencializando o que já existe (importar, busca, cadastro, saída, rotas, acerto, estoque, compras, relatórios, clientes), com os motores, contratos e autoridades atuais. A funcionalidade continua protagonista e a decisão é humana. Integrar não é repetir nome, ícone, aviso ou painel: "Importar com Ligeiro" é o exemplo de direção, não um padrão de rótulo para todos os botões. Endereço nunca perde apartamento, bloco, unidade, portão, interfone ou referência em nenhuma projeção.

## Mensagens e materiais gerados
Comunicação com clientes e motoboys, mensagens individuais e unificadas de rota, checklist, conferência, acertos, resumos e comprovantes têm a mesma exigência das telas: linguagem humana, hierarquia clara, só o necessário, sem termo técnico. Valores, estados financeiros e contratos de mensageria mandam. Nenhuma mensagem real em laboratório ou homologação fictícia.

## Certificação de experiência
Larguras 320, 360, 390, 412 e 430 px na janela real do aparelho: cabeçalhos, valores sem quebra, nomes extensos, alvos de toque, teclado e formulários, barras fixas e safe areas, rolagem até o último elemento, vazios proporcionais, sem margem duplicada, hierarquia e densidade, continuidade de navegação, dados controlados. Distinguir defeito real de artefato de captura. Declarar o que não foi verificado.

## Proteções permanentes (não relaxar)
Local First, persistência e sincronização; idempotência e proteção contra concorrência e duplicidade; integridade financeira, histórico e rastreabilidade; conclusão operacional independente de recebimento financeiro; numeração de pedidos e identidade de registros; contratos Site × Entregas; segurança e autorização; isolamento de homologação; compatibilidade de assinatura e armazenamento Android. Nenhuma melhoria visual as enfraquece. Dados locais e sessão; Epoch1/FIN01; assinatura do APK; certificação independente antes do APK; homologação física antes do merge; aprovação do proprietário antes da publicação; nunca push em `main`; nunca enviar mensagens reais a clientes; Guardian ONE é dono de textos, políticas e envio de mensagens ao cliente (aqui só UX).

ZERO FALSE GREEN · ZERO DATA LOSS · ZERO VISUAL FRAGMENTATION · ZERO UNNECESSARY REWORK · ZERO LEGACY-DRIVEN REGRESSION · LEVEL UP, NEVER DOWN.

## Persistência local (22/12/2026)

Estado operacional em IndexedDB (Dexie). Regras, migração e limites: `docs/ONE-PERSISTENCIA-LOCAL-20261222.md`.

## Desempenho e experiência (permanente, 22/12/2026)
Reduzir complexidade é meio, não objetivo. Todo ganho alegado de desempenho exige medição antes e depois, em cenário representativo e móvel; menos linhas não é evidência. Eliminar renderizações, consultas, processamento e carregamentos desnecessários, preservando capacidades; ampliar código é aceito quando melhora comprovadamente. Estado em `docs/ONE-DESEMPENHO-CONVERSAO-20261222.md`.

## Percepção autônoma e evolução contínua (determinação do proprietário, 22/12/2026)

A autonomia inclui perceber. Ao navegar, implementar, testar ou revisar, observar criticamente a experiência inteira, inclusive o que é vizinho da tarefa: visual abaixo do Design DNA, redundância, jornada complexa, inteligência contextual ausente, lentidão, inconsistência ou oportunidade fundamentada.

- Compatível com o bloco corrente: resolver já.
- Intervenção maior: registrar em `docs/ONE-CONTINUIDADE.md` e tratar na sequência, sem abandonar prioridades críticas e sem virar lista sem implementação.
- Não inventar política comercial, financeira ou operacional; segurança, publicação e autoridade continuam valendo.
- Referências aprovadas são princípios de qualidade, não teto. O proprietário não descobre problemas e o Guardian não desenha cada solução.

## Especificações aprovadas (determinação do proprietário, 23/12/2026)

"Absolute Approved Specification Governance Gold". Vale para todo executor, auditor e sucessor.

1. Sprints, desenhos, protótipos, cadernos, contratos e critérios de aceite aprovados são requisitos vinculantes: patamar mínimo, nunca teto. Pode superar; não pode reduzir, simplificar tirando capacidade ou descaracterizar.
2. Fidelidade é de hierarquia, proporção, identidade, comportamento, interação, navegação, inteligência contextual, clareza e acessibilidade. Adaptação responsiva ou técnica é permitida sem perder a intenção; divergência material exige justificativa, evidência e autorização.
3. Superfície sem desenho herda os princípios das referências; não autoriza qualidade inferior.
4. Cada requisito aplicável recebe um estado: implementado e certificado; implementado, aguardando certificação; parcial; não implementado; bloqueado por dependência comprovada; substituído por decisão posterior expressa. Nenhum desaparece em refatoração, sucessão, integração ou troca de contexto.
5. Muse homologa contra essas especificações (requisito não exercitado = não certificado; ausência de defeito não prova conformidade). O Guardian não certifica com requisito obrigatório ausente ou sem prova.
6. Especificação vigora até substituição expressa; pareceres e mandatos novos complementam. Limite temporário de ferramenta, franquia ou contexto não reduz o escopo.

## Identidade visual ONE R06 (determinação do proprietário, 23/12/2026)

Masters são autoridade visual obrigatória: não redesenhar nem reinterpretar. Regras de uso, variantes e recursos substituídos em `docs/ONE-IDENTIDADE-R06.md`; masters em `brand/r06/`. Nunca moldura branca; nunca alterar `appId`, assinatura, sessão ou dados por causa de identidade.

## Aceleração sem redução de escopo (determinação do proprietário, 24/12/2026)

Autorização para acelerar otimiza a execução e nunca reduz o que já foi autorizado.

1. Requisitos, correções, desenhos, contratos e critérios autorizados continuam obrigatórios. Não postergar por conta própria, não simplificar para menos, não apresentar parte como conclusão, não empurrar pendência para fase futura, não suprimir teste necessário.
2. Durante a aceleração, não ampliar o escopo sem autorização. Correções, dependências e fundações necessárias para concluir o que está vigente não são ampliação.
3. Acelerar com paralelização segura, reaproveitamento, menos trabalho repetido, correções relacionadas em lote, laboratórios otimizados, menos paradas, evidência válida reaproveitada e dependências resolvidas antes.
4. Só se posterga com bloqueio técnico comprovado, dependência externa incontornável, decisão que é só do proprietário ou risco concreto a dados ou produção; o resto é concluído mesmo assim.
5. Nenhum executor reduz escopo; redução só com autorização expressa do proprietário.

Vale para executores, auditores e sucessores. As demais determinações continuam.

## Gate de evolução perceptível (determinação do proprietário, 24/12/2026)

Obrigatório antes de cada homologação (Muse ou proprietário).

1. Identidade: comprovar que HEAD certificado, artefato construído, deploy HML e versão exibida na tela são o mesmo commit. O selo de homologação mostra a revisão.
2. Antes × depois: para cada superfície já reprovada, evidência comparando com o desenho GOLD e os pareceres do Muse.
3. Alteração interna, mais código, troca de componente ou CI verde não comprovam evolução; ela precisa ser funcional, visual, contextual e performática.
4. Sem reduzir escopo por aceleração e sem perder o que já foi reconhecido como bom.
5. Não encaminhar como pronta uma candidata com divergência conhecida e solucionável; o homologador não redescobre problema já registrado.

## Execução cumulativa e fiscalização preventiva (determinação do proprietário, 24/12/2026)

Toda determinação complementar é cumulativa, salvo indicação expressa do proprietário: adendo não muda a rota, não substitui o mandato principal nem autoriza abandonar ou reduzir o que já foi autorizado. Haverá fiscalização independente durante a engenharia; achados são incorporados à trajetória vigente. Consultar desenhos, imagens aprovadas, pareceres e documentos GOLD deve resultar em implementação conforme, não em mera verificação documental.

## Rastreabilidade das decisões do proprietário (determinação do proprietário, 24/12/2026)

Nenhuma aprovação, recusa ou restrição é atribuída ao proprietário sem evidência rastreável da manifestação dele. Cadernos, documentos e memórias distinguem: decisão expressa do proprietário, interpretação do executor, recomendação do Guardian, parecer do Muse e decisão técnica autônoma. Quem usar uma decisão para preservar, excluir ou limitar algo cita a evidência original e o alcance exato. Recusa de um desenho não cancela a evolução autorizada. Sem evidência conclusiva, vale o escopo vigente.

## Autonomia proativa e autoverificação (determinação permanente do dono, 24/12/2026)

1. Antes de implementar uma superfície, recuperar e identificar as referências aprovadas, decisões e contratos aplicáveis, sem esperar que o dono ou o Guardian apontem.
2. Antes de declarar conclusão, confrontar o resultado renderizado com essas referências e corrigir as divergências. CI verde não substitui essa verificação.
3. As referências são piso: evoluir arquitetura, componentes, bibliotecas, tipografia, iconografia e experiência é autorizado, preservados contratos e proteções permanentes.
4. A fiscalização do Guardian é complementar. Um apontamento dispara a busca do mesmo problema nas demais superfícies; não corrigir só o exemplo.
5. Não repetir auditorias válidas, não reconstruir o que está correto, manter rastreabilidade.
6. Pedir intervenção apenas por bloqueio real, decisão reservada ao dono ou risco além da autonomia concedida.

## Execução consolidada e eficiência de laboratório (determinação do proprietário, 24/12/2026)
Texto integral: `docs/ONE-ADENDO-EXECUCAO-CONSOLIDADA-20261224.md`.
- Adendos são cumulativos: entram na execução vigente, sem fase nova, sem reiniciar e sem reduzir escopo.
- Lotes coerentes e grandes, com commits pequenos e reversíveis. Durante o desenvolvimento: verificações rápidas e dirigidas (tipos, contratos, testes afetados). Laboratório e suítes extensas uma vez por lote consolidado.
- Com laboratório rodando, avançar em outra frente, sem alterar o objeto em certificação nem interromper execução válida.
- Várias falhas: investigar, corrigir em conjunto e recertificar uma vez. Risco a segurança, integridade ou dados: tratar na hora.
- Poucos envios e publicações: não cancelar CI válida, não gastar deploy com candidata intermediária, respeitar os limites do plano.
- Acelerar nunca autoriza omitir teste, ignorar referência aprovada, aceitar inconsistência conhecida ou declarar conclusão antes da hora.

## Paridade entre criar e editar (determinação do proprietário, 25/12/2026, permanente)

- Criação e edição da mesma entidade formam um par visual, funcional e arquitetural: mesma composição e ordem de campos, componentes e teclados, tipografia, espaçamentos, cores semânticas, progressive disclosure, validações, inteligência contextual, tratamento de erros, responsividade e acessibilidade.
- Uma implementação compartilhada por entidade, com o contexto (criar ou editar) explícito; não manter dois formulários independentes. Particularidades legítimas da edição (histórico, dados confirmados, pagamentos, vínculos, permissões, proteções) permanecem.
- A referência mais madura e os desenhos aprovados são o piso: nunca rebaixar a melhor tela para igualar a pior.
- Antes de mudar, conferir o código atual e os consumidores dos componentes compartilhados; corrigir só divergências reais.
- Certificar com comparação lado a lado (criar × editar) e evidência funcional de gravação nas duas.
- Vale para Entregas e Site, em todas as entidades aplicáveis.

## Fidelidade de campos e formulários — DS08 (determinação do proprietário, 25/12/2026, permanente)

- Referência mínima de acabamento: a caixa "Importar com Ligeiro" (ocioso e em edição) e os campos de identificação do pedido. É piso, não limite.
- Todo campo tem moldura com canto arredondado e respiro interno; o foco acompanha a forma. Campo "só com linha embaixo", texto encostado na borda, contorno retangular e moldura sobreposta são reprovados.
- A fundação fica em `app/globals.css` (bloco DS08). Campo novo usa moldura própria ou fica dentro de uma caixa arredondada que mostra o foco; não desenhar foco paralelo por tela.
- Seletores relacionais e componentes especializados aprovados permanecem; padronizar não é simplificar. Indicador de foco acessível nunca é removido.

## Experiência de rota — GOLD ROTA 01/02 (determinação do proprietário, 25/12/2026, permanente)

- Preservar o alerta contextual do Ligeiro no cartão principal da rota.
- "Ferramentas da rota": uma superfície só, sem caixas aninhadas: Organizar paradas, bloco do Ligeiro (analisar, histórico recolhido), Enviar rota / Abrir trajeto / Detalhes, Conferência das paradas e a ação principal.
- "Sequência da rota": identidade do Ligeiro, comparação objetiva, lista vertical, mover manualmente, "da loja" separado de "do ponto anterior", cálculo recolhido, recálculo a cada mudança e confirmação antes de aplicar.
- Otimização não é só quilometragem: comparar "Menor percurso" e "Entregas mais cedo" (`lib/operation/route-strategies.ts`), mostrar o que se ganha e o que custa, sem inventar tempo, economia ou precisão. Sugestão aplicada não trava posições.

## Comunicação do pedido — GOLD MSG 01/02

A ficha do pedido é a central de comunicação: consulta somente leitura ao abrir a aba, estados distintos (consultando, indisponível, sem registro, resultado desconhecido) e recuperação oferecida pelo Ligeiro, sempre conferida no servidor e autorizada pelo operador. Nada é reenviado às cegas; o envio automático das etapas futuras não muda; a revisão de contato já existente é reaproveitada para o banco de mensagens recusar duplicatas.

## Área de transferência e importação

Toda leitura e cópia passa por `lib/native/clipboard.ts` (plugin nativo no APK, API do navegador na Web/PWA). Colar nunca apaga o que foi escrito sem aviso: a Caixa de Entrada acrescenta; os campos de um só pedido oferecem Desfazer. Sem leitura automática, orientar a colagem manual. "Importar com Ligeiro" é um componente só (`PlatformImport`). Emulação no navegador não certifica o comportamento nativo do Android.

## Pagamento e logística por pedido (PG01–PG10, dono, 26/12/2026)

- "Pago" informado por plataforma (iFood, 99Food, Keeta) é **"Pago pela plataforma"**: nunca inferir Pix, Dinheiro ou cartão; forma explícita fica como informação (`platform_informed_method`). Substitui a regra anterior de iFood pago = Pix. Registros históricos não são convertidos.
- Situação, recebedor, forma, cobrança na entrega e repasse são autoridades distintas; pagamento do cliente não é repasse à loja.
- A configuração habitual da plataforma é só o padrão inicial: cada pedido pode ser entregue pela plataforma, pela equipe DFL ou retirado, sem alterar a configuração. Trocar quem entrega não troca origem, situação nem recebedor.
- Fora da entrega da plataforma, o pago na plataforma é gravado como registro comum (`receipt_authority:'platform'`, pago, sem forma), porque as regras do banco só aceitam `platform_managed` com entrega da plataforma.
- Pedido concluído admite correção auditada de quem entregou (`classification_correction`), sem mudar valor, pagamento ou baixa; com acerto registrado exige ciência expressa e não ajusta remuneração sozinho.
- Testes permanentes: `scripts/test-one-platform-paid.cjs`, `test-one-ifood-prepaid.cjs`, `test-classification-correction.cjs`.

## Organização e ferramentas da rota (RT01–RT06, GOLD 177–179/183, dono, 26/12/2026)

- Uma autoridade: `hooks/useRouteOrganizer.tsx` (Início e Detalhes), com os modos **Manual** e **Com Ligeiro**. O Manual abre sem GPS, geocodificação ou serviço externo.
- Urgentes e posições fixadas não se movem; nada é gravado antes de "Aplicar"; há "Restaurar prévia" e "Desfazer".
- Com tempo viário disponível, "Entregas mais cedo" compara tempo; distância nunca é apresentada como tempo.
- A sequência numerada (loja, paradas, retorno) usa `components/routes/RouteSequenceLine.tsx`; as ferramentas, `components/routes/RouteToolsPanel.tsx`.
- Teste permanente: `scripts/test-one-route-strategies.cjs`.

## Minha Loja e Mais (GOLD 189–190, dono, 26/12/2026)

- Minha Loja é central de gestão: expediente com os números do período (pedidos, em operação, vendas), Ligeiro "Gestão inteligente" com pontos de atenção verdadeiros, Pedidos do Site, pedidos e rotas, gestão e abastecimento, pessoas. Nenhum indicador repetido e nenhuma capacidade removida.
- Mais é central de recursos por categorias recolhíveis (Operação, Experiência, Inteligência e integrações, Segurança e confiabilidade, Aplicativo e suporte); a escolha de abrir/fechar é lembrada.

## Relatórios, gráficos e território (RI01–RI16 e Territorial Intelligence Gold, dono, 26/12/2026)

- Gráficos usam `components/charts`: barras finas e proporcionais, mapa de dias e horários, desempenho da equipe. Sem gráfico monolítico nem ranking de pessoas.
- O relatório executivo (`lib/reports/executive.ts`) só declara fatos do período; desconhecido aparece como "não informado" e os limites da leitura são escritos.
- Bairro tem uma só autoridade: `lib/operation/neighborhood-intelligence.ts`. Agrupar, comparar, buscar e analisar usam `neighborhoodKey`/`neighborhoodForReport`, nunca o texto cru.
- O texto recebido e o histórico nunca são reescritos. Só abreviações de prefixo e apelidos comprovados unificam; grafia parecida apenas sugere; "Jardim", "Vila" e afins sozinhos são incompletos; etapas numeradas e municípios diferentes não se misturam.
- Nenhuma tela aprovada é intocável: preserva-se o patrimônio e evolui-se.

## Invariantes permanentes após o parecer do Muse sobre a B762 (dono, 26/12/2026)

Cada item tem teste obrigatório no `scripts/pre-apk.cjs`.

- **Importação sem perda** (`test-muse-p0-import`): em lote misto, todo trecho vira pedido válido, pendente de revisão ou rejeição explicada; texto original preservado; número, telefone e endereço nunca viram valor; ambíguo vai para revisão.
- **Uma verdade financeira** (`test-muse-p0-finance`): pago pela plataforma nunca gera cobrança em rota, cartão, mensagem, imagem, checklist, resumo, caixa ou acerto. Total R$ 110,00 com R$ 50,00 da plataforma = receber R$ 60,00. Sem forma informada não se presume dinheiro.
- **Homologação isolada** (`test-muse-p0-isolation`): nada abre nem chama a produção; o destino passa por `lib/environment-isolation.ts`.
- **Compra × estoque × Ligeiro** (`test-stock-relational-integrity`): só o lançamento altera o saldo; compra recebida e não lançada aparece onde o produto é alertado, com a ação de lançar; o alerta não é escondido; vínculo pela identidade do produto; diagnóstico histórico nunca ajusta saldo sozinho.
- **Comunicação operacional compacta:** pagamento e cobrança em uma linha; sem títulos, divisórias ou campos vazios; troco, bebida, código e instrução só quando existem; links completos; link de portal comum uma vez por mensagem.

### Impacto transversal (obrigatório em toda mudança)
Mudança funcional, relacional, financeira ou visual lista as superfícies consumidoras e reconcilia na mesma entrega: autoridade dos dados, regra de negócio, persistência e sincronização, apresentação, mensagens e exportações, acessibilidade, desempenho e testes de comportamento. Teste que só procura trechos do código não certifica apresentação: conferir o resultado gerado (`scripts/helpers/driver-message.cjs`).

## Composição, identidade, preferências e localização (dono, 27/12/2026 UTC — complemento B763, HF01–HF12)
- **Composição do pedido**: uma leitura só (`lib/operation/order-composition.ts`). Componentes vêm da composição estruturada; adicionais só do que foi selecionado; descrição do cardápio fica recolhida e nunca vira componente, adicional, cobrança, preparo ou estoque. Preparo confirma o pedido (marcação só com 2+ produtos); marcações salvas continuam válidas. Gate: `scripts/tests/order-composition-geo.test.ts`.
- **Identidade**: cards e sequências de rota mostram cliente, depois bairro e endereço; o bairro nunca ocupa o lugar do nome.
- **Preferência da loja**: só dá valor inicial a registro novo elegível. Taxa padrão vale para pedido manual da loja; nunca para Site, plataforma, importação, edição ou escolha do operador; desconhecida não vira grátis. Sem aprendizado silencioso em preferência financeira.
- **Localização**: destino confirmado pelo operador vale mais que estimativa; resultado de provedor passa por `lib/operation/geo-validation.ts` (cidade, rua, número; bairro/cidade não é ponto; ambíguo não se escolhe). Salvar pedido não espera o mapa nem grava estimativa como destino. Link de busca não é coordenada; estimativa aparece como aproximada; sem serviço pago novo.

## Composição do pedido e comunicação (determinação permanente do dono, 27/12/2026)
- Uma autoridade de composição (`lib/operation/order-composition.ts`): produto, quantidade, componentes, adicionais, retiradas, bebidas, observação e valores. Toda mudança de composição é conferida em todas as superfícies que a consomem, inclusive mensagens ao cliente.
- Adicionais aparecem consolidados com a quantidade real (4× nunca vira 1) e em destaque antes do preparo; a distribuição por lanche só é afirmada quando o Site a registrou; pedido antigo não é reinterpretado.
- Sem tarefa por ingrediente; texto promocional nunca vira instrução. Informação gravada mas invisível para quem prepara não é aprovação; composição certa apresentada de forma ambígua não é excelência.

## Comunicação inteligente (determinação permanente do dono, 27/12/2026)
- Compositores, imagens e mensagens (manuais e automáticas) partem do mesmo contrato semântico; cada destinatário recebe o necessário e a origem preserva tudo.
- Campo zerado ou desconhecido não aparece; saldo, abatimento, acréscimo, divergência e pendência relevantes aparecem. O valor líquido vem sempre com a sua composição. Remuneração do motoboy e conferência de caixa ficam separadas.
- "Quitação registrada" não é comprovante bancário; nunca afirmar transferência sem evidência.
- WhatsApp: negrito nativo, seções curtas, sem tabela alinhada por espaços, sem linguagem de registro interno. Acerto: `lib/operation/settlement-message.ts`; gate `scripts/test-one-communication.cjs`.

## Endereços e destino (determinação permanente do dono, 27/12/2026)

- Uma autoridade de destino: `lib/operation/destination-authority.ts`. Ordem: mapa do próprio pedido > mapa salvo no mesmo endereço do cliente > busca pelo endereço. Card, ficha, mensagens, rota, conferência e navegação usam essa regra.
- Link de busca não é localização confirmada. Endereço diferente não herda o mapa do cliente. Dois mapas diferentes para o mesmo endereço não são escolhidos sozinhos. Coordenada nunca é inventada.
- O município vem de Minha Loja (`lib/operation-region.ts`); Patos de Minas/MG é o padrão atual. Não escrever cidade fixa em código novo.

## Pagamento na conclusão e recebimento posterior (determinação do proprietário, 27/12/2026 — EF01–EF18)
Desenhos vinculantes (piso visual, claro e escuro): `docs/prototipos/gold-recebimento-posterior/`.
- **Concluir pedido de pagamento direto registra o recebimento**, sem segunda ação, em toda via (ficha, cartão, retirada, finalização pelo Site). Modalidade conhecida é preservada; desconhecida não é inventada; plataforma continua responsável e repasse à loja nunca é inferido. `completionReceiptPatch` é a única regra; `courierCustodyState` mantém no acerto o dinheiro que o entregador recebeu. Reabrir desfaz só a baixa automática. Nunca baixar histórico em massa.
- **Receber depois** é exceção: cliente autorizado (`receivable_authority`, desligado por padrão, pelo ID canônico, só o proprietário, conferido no servidor), escolhido em cada pedido, com o normal como padrão. Nunca inferir por nome, telefone, endereço ou origem; união de cadastros não herda. Revogar não apaga dívida. A dívida vive no próprio pedido (`deferred_payment`, centavos, recebimentos com chave idempotente); não há segundo livro.
- **Limite** só restringe nova concessão; exceção vale para um pedido e não muda o limite. Venda paga na hora nunca é bloqueada.
- **Datas** distintas: do pedido, prevista (opcional, não altera o pedido) e efetiva do recebimento.
- **Lembretes** desligados por padrão; só configuração (`reminderPlan`). Nenhum envio sem autorização expressa.
- **Privacidade:** Site, Bão, BOT, mensagens automáticas e superfícies públicas nunca recebem permissão, limite, previsão ou saldo devedor (gate: `scripts/test-one-receivables.cjs`). Resumo ao cliente só compartilhado à mão.
- **Finanças (futuro):** contrato versionado `financeReceivableContract`, somente contexto **Empresa**, nunca Pessoal; sem integração produtiva, automação de cobrança, menu financeiro global ou relatório novo no Entregas.
- **Pontuação de cliente:** só de fatos registrados, explicável; nunca penalizar valor não vencido, sem data, falha técnica, repasse ou informação não confirmada; nunca bloquear atendimento nem mudar limite sozinha.

## Autoridade relacional, Ligeiro contextual e endereço (determinação permanente do dono, 27/12/2026 — adendos 01–12, LI01–LI02, AD01–AD06)
Texto integral: `docs/DFL-ONE-ADENDOS-RELACIONAL-ENDERECO-20261227.md`. Desenhos vinculantes (régua mínima): `docs/prototipos/gold-relacional-e-endereco/` e `gold-estoque-e-inteligencia/`. Nomes e valores dos desenhos são ilustrativos e nunca viram dado.
- **Cliente:** resolver a identidade antes de criar cadastro (telefone, nome, endereço normalizados). Identidade inequívoca reutiliza o ID e preserva o nome escolhido pelo dono; ambígua pede revisão com "É outra pessoa". Telefone ou endereço iguais sozinhos não fundem pessoas. Editar endereço, corrigir pedido, reimportar ou falhar a sincronia nunca cria cliente; nunca resolver conflito com sufixo "(2)".
- **Duplicidades:** contador, lista, filtros e ações saem da mesma autoridade; cliente e endereço são assuntos separados; unificar preserva vínculos, é auditável e idempotente.
- **Endereço:** interpretar ≠ normalizar ≠ localizar ≠ confirmar. Entrada em uma linha, campos estruturados e correção manual respeitada; texto original preservado; número de nome de rua não é número do imóvel; nada inventado. A correção vale para: só o pedido, pedido e endereço do cliente, ou outro endereço do mesmo cliente.
- **Compras e estoque:** pendência de lançamento aparece independentemente do mês filtrado; nunca lançar estoque duas vezes; imagem de produto com área fixa.
- **Conclusão de pedido do Site:** sem retentativa silenciosa nem sucesso artificial; a primeira tentativa diz a verdade.
- **Home:** útil antes de abrir, em operação, no encerramento e em dia fechado, só com pendências reais.
- **Ligeiro:** uma fundação analítica para todas as áreas; recomendação com evidência, período, cobertura, linguagem natural e ação; sem exemplo fixo, falsa precisão ou IA paga obrigatória.
- **Meteorologia (GOLD FUTURE):** preparação autorizada sem atrasar a candidata: contrato independente de fornecedor, adaptador substituível, local da loja, cache, estados de falha e dado vencido, liga/desliga, cenários sintéticos identificados. Sem serviço pago, sem plano só não comercial para uso comercial, sem chave no app, sem dado de cliente; nunca mudar prazo, escala ou rota sozinho.
- **Preservar:** os Relatórios atuais são referência positiva de maturidade; não regredir.

## Autoridade geográfica soberana (determinação permanente do dono, 27/12/2026 — AD07–AD13)
Desenhos 14–16 em `docs/prototipos/gold-relacional-e-endereco/`.
- Ordem do destino: 1) link manual confirmado para o destino do pedido; 2) localização já confirmada para o mesmo endereço; 3) correspondência automática confiável; 4) possível correspondência, para conferir; 5) não encontrada. Nada substitui o link manual em silêncio (normalizador, geocodificador, importação, integração, cadastro ou mensagem).
- URL de pesquisa não é localização. Estados distintos: confirmada, encontrada automaticamente, sugerida, busca não confirmada, não encontrada, serviço indisponível. Nunca fabricar coordenada, destino ou confirmação.
- Avaliar o destino desde a entrada, sem bloquear o pedido. Sem local confiável: etiqueta e Ligeiro com conferir sugestão, pedir localização (envio só manual), colar link, corrigir endereço, endereços confirmados do cliente.
- Link manual: só este pedido, atualizar o endereço do cliente ou outro endereço do mesmo cliente; mudança real de destino invalida confirmações antigas; nunca cria cliente.
- Uma autoridade para ficha, cadastro, rota, mensagens (uma ou várias paradas), WhatsApp, BOT, mapas, imagens, checklist e conferência de saída. Rota com destino pendente não se apresenta como conferida; o dono pode seguir por exceção consciente, sem virar confirmação.

## Inteligência compartilhada e notificações (determinação permanente do dono, 27/12/2026 — LI03, NT01–NT06)
Desenhos 17–22 em `docs/prototipos/gold-relacional-e-endereco/`.
- Um diagnóstico produzido em qualquer área vale em todas (Ligeiro, Início, Pedidos, Clientes, Rotas, Estoque, Compras, Relatórios, Notificações); nenhuma tela refaz análise equivalente.
- Acontecimento tem identidade estável (contexto + entidade + condição): nova detecção atualiza, não duplica; relacionados se agrupam sem perder os registros.
- Lida não é resolvida. Resolver a causa resolve o aviso em todo lugar; silenciar não esconde inconsistência crítica da conferência.
- Sino conta situações, não detecções; menu flutuante mostra só o relevante com ação direta; Central única com Ativas, Resolvidas, Todas e categorias. Análise positiva não vira alerta.

## Relevância das notificações (determinação permanente do dono, 27/12/2026 — NT07–NT11; desenhos 23–25 revisam 17–22)
- Três classes compartilhadas: **Atenção** (pendência, falha, risco), **Inteligência** (recomendação fundamentada do Ligeiro) e **Atividade** (rotina concluída). A classe depende do resultado: rota com divergência é Atenção; normal é Atividade.
- Atividade nunca desloca Atenção: conclusões agrupam por categoria e período ("12 rotas concluídas"), com acesso aos registros. O sino conta o que exige atenção.

## Fornecedor meteorológico (determinação do dono, 27/12/2026 — LI02-A)
WeatherAPI.com (https://www.weatherapi.com/docs/), plano gratuito (100 mil consultas/mês, previsão de 3 dias, uso comercial, atribuição obrigatória). Adaptador substituível; `WEATHER_API_KEY` só no backend, nunca no app ou APK; cache compartilhado com atualização de 15 a 30 min, controle de consumo e indisponibilidade honesta; local vindo das configurações da loja; histórico operacional respeitando a licença; sem plano pago nem recurso só de avaliação. A falta da chave não bloqueia a candidata. A conta está em avaliação Business até 03/01/2027: usar só o que o plano gratuito oferece. Chave: variável `WEATHER_API_KEY` no projeto da Vercel que serve o app, nunca pelo chat. Histórico só com `WEATHER_HISTORY_ENABLED=1`, depois de conferida a licença. Chave cadastrada pelo proprietário em 27/12/2026 nos projetos HML e oficial; `forecast.json` respondeu 200 com dados de Patos de Minas no API Explorer (informado pelo proprietário; a integração do app ainda não foi exercitada). Na próxima publicação consolidada da HML, validar integração real, cache, consumo da franquia, indisponibilidade, segurança da chave e Ligeiro; sem publicação isolada para isso. Parâmetros e termos ainda não conferidos contra a documentação oficial (site fora da rede do ambiente de engenharia).

## Endereço em uma linha (AD01–AD06)
- `lib/operation/address-interpreter.ts` é a leitura única: só organiza o que foi escrito, não inventa número, bairro, acento nem localização, e nunca troca o texto sozinho. Endereço organizado não é localização confirmada.
- Corrigir o endereço na edição pergunta onde vale (só o pedido, por padrão; pedido e cadastro; outro endereço), pela autoridade `lib/operation/address-correction.ts`. Nunca cria outro cliente nem leva o pino antigo para texto novo.
- Meteorologia: uma consulta por vez entre aparelhos (reserva em transação); validade pelo tempo decorrido (atual, desatualizada, expirada, indisponível). Alternativa de endereço só quando inequívoca; link informado no pedido nunca é substituído em silêncio.
- Aviso de atenção consta como resolvido só quando a causa sumiu nos dados (`lib/operation/notice-resolution.ts`); visualizar não resolve e o histórico não é apagado.
- Ritmo de saída (`lib/stock-consumption-trend.ts`): só com quatro semanas de histórico carregado e três com saída; sugestão não compra nem lança nada.

## Importação contextual (determinação permanente do dono, 28/12/2026 — CI-R15-08)
- Importar **complementa** o pedido; nunca é uma operação isolada. Vale para todo leitor e todo formulário, atual ou futuro: novo pedido, nova entrega, edição, Caixa de Entrada, importação individual, múltipla e sucessiva, todas as plataformas.
- Autoridade única: `lib/operation/contextualImport.ts`. O leitor interpreta; quem aplica chama `consolidateImport` (ou `enrichInboxDrafts`). Proibido gravar o resultado de um parser direto nos campos.
- Preencher só o vazio; preservar o que existe; nunca substituir em silêncio; divergência real é mostrada para o operador decidir; pendências são calculadas sobre o pedido consolidado, conforme a modalidade; campo ausente no texto não significa campo ausente no pedido.
- Apresentação compacta: identificado, preservado, divergências e pendências (`ImportOutcome`), com o preservado recolhido.
- Gate: `scripts/test-r15-contextual-import.cjs` falha se uma tela de `app/` ou `components/` ler pedido sem consolidar. Certificar cada entrada; um parser aprovado não encerra o requisito.

## Regra soberana do Pix (determinação do proprietário, 30/12/2026)
Vale para Entregas e Site e substitui leitura anterior conflitante.
1. Pix antecipado: confirmação antes da saída; confirmado, nunca é reconfirmado na rota nem na baixa.
2. Pix na entrega: sem confirmação antecipada; a baixa autorizada vale como confirmação do recebimento, sem ação extra do operador.
3. O Site recebe o recebimento imediatamente; offline ou falha, o evento é guardado e retentado até a confirmação técnica, sem duplicar.
4. Cancelamento, retorno ou tentativa frustrada não confirmam pagamento.
Proteção: `scripts/test-r22-pix-baixa.cjs`.
