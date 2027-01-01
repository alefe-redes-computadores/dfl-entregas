const fs=require('fs'),assert=require('assert');const read=p=>fs.readFileSync(p,'utf8');
const card=read('components/home/DeliveryCard.tsx'),queue=read('components/store/OperationalAttentionQueue.tsx'),settlement=read('app/motoboys/acerto/page.tsx');
assert(card.includes('deriveDeliveryPaymentState(item)'));assert(card.includes("paymentState === 'paid'"));assert(card.includes('{paymentStateLabel}{delivery.site_pix_informed_at ? \' · cliente avisou\' : delivery.site_pix_key_copied_at ? \' · chave copiada\''));
assert(!card.includes('Pago no App'));assert(!card.includes('Pago App'));assert(!card.includes('QR Code Maquininha'));
assert(queue.includes('kindPriority'));assert(queue.includes('const counts=useMemo'));assert(queue.includes('new Set(tasks.map(task=>task.deliveryId)).size'));

// Comunicação GOLD (27/12): prévia x registro é garantido pelo compositor compartilhado e por test-one-communication.
const settlementText=require('node:fs').readFileSync('lib/operation/settlement-message.ts','utf8');assert(settlementText.includes('Ainda é uma prévia')&&settlementText.includes('Nada foi registrado nem quitado'));

console.log('V89.7 — cards, financeiro canônico, prioridades e acerto: OK');
