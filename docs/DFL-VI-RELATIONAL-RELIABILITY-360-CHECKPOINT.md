# Engineering VI — checkpoint 01 (candidato, não certificado)
Baseline B745: f6e139e6213a313b30cdb22af2e0f749ed4ef0fc. PR #8 preservada.

P0: inspeção confirmou caminho de conflitos em que recuperação atualiza o pedido/rota mas devolve erro. Causa do incidente físico ainda não reproduzida. Candidato permite avanço exclusivo de updated_at com igualdade integral dos demais campos no snapshot transacional, não repete escrita incerta. Baixa limitada a conclusão simples do Site sem edição/contato/Pix; rota preserva assinatura, revogação estrita e revisão de membros. Proteção de sessão no commit crítico. Não cobre ainda mudança de metadados, resposta perdida, recibos ou todos os produtores externos.

Diagnóstico: escopo sync já existe no recibo Site v1, mas era descartado. Agora independente da fila reversa; sessão WhatsApp distinta de entrega/leitura. Fonte e validade quando disponíveis. Autorização UID compartilhada. Sem nova consulta ou serviço.

Pendências: reprodução Firestore de primeira tentativa, respostas perdidas e concorrência, validar produtores de associação entre query e transação, RT01 integral, todas as superfícies e cadernos REV B/D, DG01/SH01/LJ01/LJ02/MS01/IN01/FB01, arquitetura relacional, testes de contexto e fidelidade. Executar Chromium 360/390/412, TypeScript, PRE-APK, Firestore Emulator, build isolado e auditoria independente. Nenhum merge ou publicação autorizado por este checkpoint.
