/** Texto sugerido para o operador conferir antes de falar com o cliente. O app nunca envia. */
import type { Delivery } from '@/types';
import { currentRedeliveryRequest } from '@/lib/operation/redelivery-request';
import { deliveryCommercialNumber } from '@/lib/delivery-presentation';

/** Pedido do Site: os mesmos textos aprovados pelo proprietário (26/12/2026) para o robô, assim o aviso
 * manual de contingência e o automático dizem a mesma coisa. */
function approvedSiteText(delivery: Delivery, number: string): string | null {
  const request = currentRedeliveryRequest(delivery);
  // Versão 0 foi anotada pela loja (telefone ou WhatsApp): o cliente não a vê em Meus pedidos.
  if (delivery.source_system !== 'dfl_site' || !number || !request || request.version < 1) return null;
  if (request.status === 'requested') return `Olá! Recebemos sua solicitação de nova entrega do pedido #${number}. Vamos conferir e avisaremos por aqui assim que tivermos uma resposta.`;
  if (request.status === 'declined') return `No momento, não conseguimos aprovar uma nova entrega do pedido #${number}. Caso precise de ajuda, fale com nossa equipe de atendimento.`;
  if (request.fee_state === 'none' || !request.fee_cents) return `Tudo certo! A nova entrega do seu pedido #${number} foi aprovada sem custo adicional. Avisaremos quando sair para entrega. ❤️`;
  const value = money(request.fee_cents);
  if (request.fee_state === 'proposed') return `Podemos realizar uma nova entrega do seu pedido #${number} com uma taxa de ${value}. Acesse Meus pedidos para conferir e aceitar a proposta.`;
  // Pagamento só com o recibo registrado: aceite não é pagamento.
  const paid = (delivery.redelivery_fee_receipts || []).some(item => item.attempt_id === request.attempt_id && item.amount_cents === request.fee_cents);
  return paid ? `Pagamento da taxa de ${value} confirmado para a nova entrega do pedido #${number}. Obrigado!`
    : `Recebemos seu aceite da taxa de ${value} para a nova entrega do pedido #${number}.`;
}

const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');

export function redeliveryMessage(delivery: Delivery, customerName = ''): string {
  const first = (delivery.customer_name || customerName).trim().split(/\s+/)[0];
  const number = deliveryCommercialNumber(delivery);
  const approved = approvedSiteText(delivery, String(number || ''));
  if (approved) return approved;
  const request = currentRedeliveryRequest(delivery);
  const fee = request && request.fee_state !== 'none' && request.fee_cents
    ? (request.fee_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '';
  const greeting = `Olá${first ? `, ${first}` : ''}! Aqui é da Da Família Lanches.`;
  // Recusada pela loja: a mensagem não volta a oferecer outra ida.
  if (request?.status === 'declined') return [
    greeting,
    `Sobre o pedido${number ? ` #${number}` : ''}, que voltou para a loja: não vamos conseguir fazer uma nova tentativa de entrega.`,
    'Podemos combinar como resolver?',
  ].join('\n');
  // Confirmada: o texto acompanha o que o cliente realmente mandou (ponto, referência ou só o contato).
  if (request?.status === 'confirmed' && request.fee_state !== 'proposed') {
    const moved = (delivery.destination_history || []).some(item => item.previous_maps_link !== String(delivery.maps_link || ''));
    return [
      `Olá${first ? `, ${first}` : ''}! Seu pedido${number ? ` #${number}` : ''} será encaminhado para uma nova tentativa de entrega.`,
      request.location || moved ? 'Já recebemos sua localização atualizada e vamos utilizá-la na próxima entrega.'
        : request.reference ? 'Recebemos sua nova referência e vamos repassá-la ao entregador.'
        : 'Utilizaremos o endereço informado anteriormente.',
      'Fique atento ao WhatsApp e às ligações. Nosso entregador poderá entrar em contato se precisar de ajuda para localizar o endereço.',
      fee ? `A taxa combinada de ${fee} será cobrada na entrega.` : 'Não haverá cobrança de uma nova taxa de entrega.',
      '❤️ Da Família Lanches',
    ].join('\n');
  }
  return [
    greeting,
    `Não conseguimos concluir a entrega do seu pedido${number ? ` #${number}` : ''} e ele voltou para a loja.`,
    fee ? `A nova tentativa tem taxa de ${fee}. Você confirma?` : 'Podemos combinar uma nova tentativa?',
    'Pode conferir o endereço e um ponto de referência?',
  ].join('\n');
}
