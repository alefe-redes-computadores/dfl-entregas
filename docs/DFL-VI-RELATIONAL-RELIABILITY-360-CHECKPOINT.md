# Engineering VI — checkpoint 01 (candidato, não certificado)
Baseline B745: f6e139e6213a313b30cdb22af2e0f749ed4ef0fc. PR #8 preservada.

P0: inspeção confirmou caminho de conflitos em que recuperação atualiza o pedido/rota mas devolve erro. Causa do incidente físico ainda não reproduzida. Candidato permite avanço exclusivo de updated_at com igualdade integral dos demais campos no snapshot transacional, não repete escrita incerta. Baixa limitada a conclusão simples do Site sem edição/contato/Pix; rota preserva assinatura, revogação estrita e revisão de membros. Proteção de sessão no commit crítico. Não cobre ainda mudança de metadados, resposta perdida, recibos ou todos os produtores externos.

Diagnóstico: escopo sync já existe no recibo Site v1, mas era descartado. Agora independente da fila reversa; sessão WhatsApp distinta de entrega/leitura. Fonte e validade quando disponíveis. Autorização UID compartilhada. Sem nova consulta ou serviço.

Pendências: reprodução Firestore de primeira tentativa, respostas perdidas e concorrência, validar produtores de associação entre query e transação, RT01 integral, todas as superfícies e cadernos REV B/D, DG01/SH01/LJ01/LJ02/MS01/IN01/FB01, arquitetura relacional, testes de contexto e fidelidade. Executar Chromium 360/390/412, TypeScript, PRE-APK, Firestore Emulator, build isolado e auditoria independente. Nenhum merge ou publicação autorizado por este checkpoint.

## Checkpoint 02 — laboratório e RT01
- Run 49855143951: build estático SUCCESS; Chromium, PRE-APK e emulator FAILURE. Causas: expectativa de oito dimensões e rótulo anterior, R202 esperava autoridade por e-mail, harness da transação não incluía updatedData/now. Corrigidos contratos de teste preservando a mesma transação real, acrescentando primeira tentativa revision-only, conflito financeiro/material, sessão e corrida de dois clientes. Fixture compartilhada agora verifica sync Site, fonte e limitação.
- RT01: detalhe da rota utiliza um único acesso à conferência/saída; conferência antecipada continua opcional no checklist e revogável; estado material divergente preservado. Resumo omite bebidas/trocos inaplicáveis, feedback distingue preparação de saída física. Não é certificação visual.
- Resposta perdida após persistência continua pendente, assim como auditoria global e demais contratos. Sem publicação.

## Checkpoint 03 — confirmação incerta
- Identidade exclusiva da tentativa no documento existente da rota e baixa simples Site, gravada atomicamente com a transição. Campos aditivos de autoridade Entregas; sem novo documento, endpoint, evento público ou regra de acesso. O produtor Site consultado usa update parcial e preserva campos alheios. Auditoria de todos os produtores ainda obrigatória.
- Somente em erro de transporte ambíguo, releitura do servidor com a mesma sessão. Exige identidade da tentativa e evidência material; não repete escrita. Sem prova, diário preserva não verificada. Nenhuma leitura adicional no caminho de sucesso. Baixa recuperada não inventa projeção de cliente; tenta leitura pontual e preserva estado anterior se indisponível.
- Teste real de resposta perdida após persistência da baixa, com marcador e duas autoridades de leitura; teste sintético de sessão, falha determinística, ausência de prova, tentativa diferente e rota. Ainda não executados. A recuperação de conferência antecipada, revisão de metadados do Site, todos os produtores e certificação visual permanecem abertas.

## Checkpoint 04 — consistência da assinatura
- A expansão de card é exclusivamente local (sanitizador existente a exclui). A comparação de baixa e membros agora normaliza apenas esse campo; qualquer outro campo material/financeiro continua estrito.
- Conferência e saída podem reconciliar avanço exclusivo de revisão de membro com identidade e manifesto iguais dentro da transação; persistem assinatura remota. A conferência atualiza somente membros locais ainda idênticos ao snapshot observado após ACK. A conferência antiga na UI continua invalidada quando revisões mudam.
- R95, R222, R224 e R266 verificam a fila existente com o wrapper de readback e latência parcial para ausência de confirmação. Novos casos negativos preservam conflitos de associação, endereço, pagamento e motoboy. Sem conclusão de gates nesta etapa.

## Checkpoint 05 — gate residual e DG/IN/LJ/MS
Run 49862835919 no HEAD 15f24063bd5bc68a0d10bd186fc4a3c17e9b48f8: Firestore, Chromium (320/360/390/430) e build estático SUCCESS. Firestore: VI FIRST ATTEMPT e VI ACK readback PASS. PRE-APK FAILURE em R93/R62 (marcadores estruturais anteriores ao wrapper); preservadas exigências de fila, transação, assinatura material, readback e projeção após confirmação. Nenhuma redução das verificações de comportamento.
- DG01: panorama de confirmações e serviços com escopos separados, medição explícita de armazenamento via Storage API, sem alteração de permissão ou novas consultas de rede, ação para versão Android. Não confundir estimativa de origem com backup.
- IN01/DG01: projeção compartilhada sob demanda de relações explícitas (pedido/cliente/rota/bebida, rota/equipe/motoboy, compras/fornecedores/frete, despesas e movimentos/acertos). Ausência local e alias/ID duplicado são pendências de conferência, nunca reparo automático ou prova de exclusão. Navegação pelo ID da entidade de origem quando há ficha; destinos de módulo quando não há ficha individual. Teste sintético permanente adicionado.
- IN01: autoridade PageHeader, área/limite/radar por UID, sem persistir texto livre. LJ01/LJ02: contexto de retorno e período nos acessos existentes, hierarquia da configuração sem alterar expediente. MS01: distinguir ausência de evidência de sucesso. Não é fidelidade visual REV B/D/E certificada; auditoria global, segurança de todos os produtores e homologação seguem abertas.

## Checkpoint 06 — proteção contextual
- Projeção relacional: expansão e limite retornam por UID e superfície. Chromium inclui fixture de vínculo ausente, leitura de armazenamento, navegação para ficha e retorno, persistência de aba e largura móvel. Contratos históricos de navegação ajustados para exigir origem/rolagem em vez de acesso direto, sem retirar acesso a módulos. Novos gates ainda não certificados.
- Identificada autoridade paralela de e-mail nos endpoints administrativos de diagnóstico. A harmonização do servidor e a certificação de acesso revogado permanecem pendentes; não alterar manutenção ou workers arbitrariamente.

## Checkpoint 07 — autoridade de diagnóstico e evidência do relay
- Os endpoints administrativos de recuperação e rastreio de mensagens agora exigem UID proprietário canônico e verificação de revogação do token. Retirada exclusivamente a lista paralela de e-mails dos dois endpoints diagnósticos; não modifica manutenção administrativa, segredo dos workers, regras Firestore ou permissões de equipe. Teste executa as funções reais com dependências sintéticas: rejeita ausência, UID alheio e revogado antes de leituras/escritas.
- Recuperação do relay: evidência pontual com horário de recebimento, status em português, vínculo por ID local comprovado, sem inferir entidade, sem expor identificadores técnicos no cartão; falha de nova consulta mantém histórico rotulado e bloqueia reprocessamento até consulta válida. Preserva ação existente e seu contrato. Gates ainda não concluídos.

## Checkpoint 08 — relações utilizáveis e segurança
Run 49874325152 no HEAD dd92501bc4a96254a1dc37ae826351f4b312cfa8: Firestore e build estático SUCCESS, PRE-APK FAILURE em três suítes (token revogado retornava 500, contrato R79 de navegação direta, R56 de limpeza de conta). Corrigida a resposta de autenticação para 401, sem alterar teste negativo; R79/R56 passam a exigir contexto e isolamento ampliado. Reprocessamento exige evento na amostra, mesma sessão antes do envio e após resposta, e nova consulta depois de falha.
- Compras: acesso ao comprador, produto e motoboy por ID comprovado; ID não localizado não vira sucesso de vínculo. Produto e fornecedor exibem histórico reverso de compras por ID, sob demanda, com estornos preservados e retorno contextual. Movimento com compra de origem oferece ficha vinculada. Pedido exibe vínculos canônicos de bebidas sem alegar baixa física. Nenhuma escrita ou consulta extra.
- Diagnóstico amplia 13→19 categorias (comprador, produto de compra, equipe/pedido de movimento, despesa e ajuste de coleta). Arrays legados inválidos não derrubam projeção. Novo teste de histórico por ID, duplicidade, cronologia e ações. Gates e inspeção visual ainda pendentes.

## Checkpoint 09 — autoridade da integração
Run 49877104822 no HEAD 212feccd99cafb86387a7ee3f4898d631a5ba495: Firestore, PRE-APK e build estático SUCCESS; Chromium ainda em execução na última consulta. Não reutilizar aprovação de SHA anterior.
- Fast lane de rotas: autoridade owner-only existente aplicada também à reconciliação Site, não só à ponte de mensagens. Token revogado rejeitado, UID alheio bloqueado antes da primeira leitura/admin side effect. Preservado contrato do endpoint, escopo dirigido e ACK de negócio. Requer Firebase Auth revocation check no caminho autorizado, sem novas consultas Firestore. Cliente fixa sessão original em todos os retries, valida rota e motivo do ACK, evita payload bruto/HTML em mensagens. Feedback de reprocessamento não declara entrega de mensagem ou sincronização global. Novo teste executável sintético no PRE-APK.
- REV B e REV D/E recuperados: OP20/B e RT01–RT05/F consultados como referências textuais; revisão das 78 páginas e comparação visual real continuam pendentes. Prova de readback da saída no emulator ainda necessária.

## Checkpoint 10 — prova física simulada e relações bidirecionais
- Firestore Emulator passa a executar a própria closure de transação/readback de saída, extraída do store, com dois clientes reais: revisão exclusiva de rota e membro, perda sintética de resposta após commit real, assinatura remota, alterações materiais, sessão e concorrência. Não é teste em aparelho físico. Execução ainda pendente.
- Chromium estende fixture da investigação de vínculos à navegação compra→produto→compra→fornecedor e histórico reverso, com capturas e largura. As telas usam a mesma projeção, sem criar lançamentos ou consultas extras. Execução ainda pendente.

## Checkpoint 11 — fechamento de lacunas
HEAD c405c659: run 49879929400 SUCCESS 4/4, logs VI DEPARTURE, FIRST ATTEMPT, ACK, ROUTE KICK e relações Chromium 320/360/390/430 confirmados. Adicionada largura 412 ao laboratório completo, relação reversa de compras no integrante selecionado e validação estrita da evidência de recuperação (sem payload bruto; ACK exato do evento sent). Nova revisão ainda não certificada. Fidelidade integral dos cadernos e homologação física pendentes.
