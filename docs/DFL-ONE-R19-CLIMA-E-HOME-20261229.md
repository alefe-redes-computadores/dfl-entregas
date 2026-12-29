# R19: clima e Home contextual (Desenho 01)

## Diagnóstico do clima
A chave do fornecedor existe nos projetos de produção e de homologação. O app Android consulta a produção, onde a rota /api/weather ainda não existe (PR #33 não integrada; a consulta responde 404). Na homologação a rota existe e exige sessão. Não há falha de chave, cache ou permissão. O fornecedor não foi consultado ao vivo nesta rodada.
Corrigir no app instalado de uso real exige publicar na produção, o que depende do proprietário.

## Arquitetura
Coletor: o agendador que já roda na VPS chama /api/integration/worker, que agora atualiza a previsão (teto mensal, reserva de consulta, espera após falha). Autoridade: cache no Firestore do próprio ambiente. Consumidores: app (/api/weather, com sessão) e Site/Bão (/api/public/weather?city=&uf=, só o cache, sem chave nem consulta ao fornecedor). Nenhum prazo comercial muda sozinho.

## Home
Sem pedido hoje e fora do expediente, o dono vê o Desenho 01; rota ou expediente esquecidos aparecem como tarefa dentro dela, sem segundo aviso.

## Laboratório
Home em 360/390/412 px, com e sem sobra, sem rolagem lateral; clima com chuva, seco, queda após leitura (mantém a última válida), sem leitura (a Home de preparação fica em silêncio), serviço não ativado e volta. Previsão simulada na resposta da rota; sem captura em aparelho Android.

## Fechamento da candidata (29/12)
- HML do Entregas: 185799899497, checks verdes (inclusive Chromium). Depois da publicação, a leitura pública da HML devolveu previsão do fornecedor (corrige o "não foi consultado ao vivo" acima).
- APK 768 (mesma revisão, dados de produção, mesma assinatura).
- Par em laboratório com o Site 4db01e421a4d (publicado na HML do Site): pedido, saída, entrega não realizada, reinserção, entrega final e Pix antecipado confirmado nos dois sentidos. Não refeito com este par: o caminho D01–D05 pedido pelo cliente pelo link privado.
- Falta: homologação hospedada com as contas de teste, aparelho físico, decisão sobre produção.
- Retorno: publicar novamente 722a457645958f1d2d4447c4c372872429f716ec na HML; APK anterior 767.
