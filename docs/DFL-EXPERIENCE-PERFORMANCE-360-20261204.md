# DFL Entregas — Experience & Performance 360 (P1)

Base independente: main 02493276dcaaf8f657ab6a1259e2346ed9a59c36. Não alterar ou fundir a R18 de sincronização enquanto o receptor do Site não estiver READY. Sem novos deployments manuais, sem envio real de mensagens. PR de laboratório.

## P1
- Coleta Rota 0: card de operação, ordem manual compartilhável via Capacitor/Web Share/clipboard, dados do fornecedor pelo ID, taxa preservada, concluídas recolhidas, sem falso estado vazio. Compartilhar não significa enviado ou recebido; a baixa permanece no fluxo transacional de compras/acerto.
- Ícones: ampliar catálogo Lucide local e cor laranja; sugestão para Atacadão e Bernardão apenas quando supermercado e sem escolha explícita. Preservar customização existente.
- Despesas: acesso dedicado Nova despesa e atalho Uber avulso; não duplicar frete já vinculado à compra. Não remover proteção do lançamento postado.

## P2 / pendências autorizadas
- Frete Uber vinculado: formulário dedicado implementado em laboratório com transação atômica, trilha antes/depois, estoque intacto, guarda de versão e autorização do proprietário. Regressões herméticas e disputa concorrente no emulador adicionadas. Validação das regras efetivamente publicadas e homologação física ainda obrigatórias antes da liberação.
- Identidade: equipe não possui vínculo UID explícito em TeamMember. Definir vínculo autorizado, não inferir por nome; foto Google padrão, override privado e compartilhado por ID; garantir fallback e revogação. Reutilizar photo_url após auditar consumidores. Não enviar fotos pessoais ao bucket público.
- Refresh: Header já possui foreground, reconexão, cooldown 10 min (2 min recuperação) e trava, sem polling. Não usar initData a cada 30 s. Avaliar gesto no topo e atualização seletiva/cache por entidade; manter manual acessível quando offline/erro e sem perder formulário/posição. Medir leituras e tempo antes/depois.
- UX transversal: medir e revisar Home, Loja, Estoque, Compras, Equipe, Acerto, Despesas, Relatórios, Mais e safe areas em Chromium 360/390/420 px e Android físico; evitar reestruturação indiscriminada, preservar contratos financeiros e estados de navegação.
- Publicação: APK webDir out (Capacitor) permite mudanças locais que não dependam de nova API/regras. Certificar antes de build assinado; não promover main durante bloqueio sem coordenar com R18. Nunca afirmar homologação física sem teste.
