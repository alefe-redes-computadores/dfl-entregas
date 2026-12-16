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
