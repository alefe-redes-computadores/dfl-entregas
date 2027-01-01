import 'server-only';
import { hmlBuildEnabled } from '@/lib/tracking/hml/policy';
import { unresolvedReturn } from '@/lib/operation/returned-handover';
import { createHash } from 'node:crypto';
import { siteGuestIdentityEvidence, siteCustomerExistingEvidenceMatch } from '@/lib/integration/site-guest-identity';
import type {
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  QueryDocumentSnapshot,
  Transaction,
} from 'firebase-admin/firestore';
import type { Customer, Delivery } from '@/types';
import { preparationReviewForChange } from '../../preparation-checklist';
import type {
  ExternalIdentityLink,
  IntegrationInboxReceipt,
} from '../contracts';
import { sitePixMoment,
  assertDflSiteOrderCreatedEvent,
  assertDflSiteOrderUpdatedEvent,
  customerDraftFromSite,
  commercialSnapshotFromSite,
  commercialAcceptanceProof,
  deliveryDraftFromSite,
  dflSiteAddressString,
  normalizeSitePaymentMethod,
  normalizeSiteChangeFor,
  siteDeliveryId,
  siteGuestCustomerId,
  siteOrderItemsFromPayload,
  siteOrderDrinksFromPayload,
  type DflSiteOrderCreatedEvent,
  type DflSiteOrderUpdatedEvent,
} from '../site-order';
import {
  buildExternalIdentityLink,
  externalIdentityLinkId,
  INTEGRATION_COLLECTIONS,
} from '../identity';
import { adminDb } from './admin';
import { integrationEventFingerprint, assertIntegrationReceipt } from './receiptIntegrity';

const encodeDocId = (value: string) => {
  const id = encodeURIComponent(value.trim());
  if (!id || id.length > 1400) {
    throw new Error('event_id inválido para inbox.');
  }
  return id;
};

const asCustomer = (id: string, data: DocumentData): Customer =>
  ({ id, ...data }) as Customer;

const asDelivery = (id: string, data: DocumentData): Delivery =>
  ({ id, ...data }) as Delivery;

function sameLink(
  link: ExternalIdentityLink,
  type: 'delivery' | 'customer',
  id: string,
) {
  return link.local_entity_type === type && link.local_entity_id === id;
}

// Firestore Admin rejeita propriedades undefined por padrão.
function firestoreData<T>(value: T): DocumentData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value as DocumentData;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, field]) => field !== undefined)
      .map(([key, field]) => [
        key,
        field && typeof field === 'object' && !Array.isArray(field)
          ? firestoreData(field)
          : Array.isArray(field)
            ? field.map((item) =>
                item && typeof item === 'object'
                  ? firestoreData(item)
                  : item,
              )
            : field,
      ]),
  );
}

function normalizeDigits(value?: string | null): string {
  return (value || '').replace(/\D/g, '');
}

function phoneCandidates(value?: string | null): string[] {
  const digits = normalizeDigits(value);
  if (!digits) return [];

  const candidates = new Set<string>([digits]);

  // Site pode mandar E.164 (+55...) enquanto cadastros antigos do Entregas
  // podem ter sido salvos somente com DDD+número.
  if (digits.startsWith('55') && digits.length >= 12) {
    candidates.add(digits.slice(2));
  } else if (digits.length === 10 || digits.length === 11) {
    candidates.add(`55${digits}`);
  }

  return [...candidates];
}

function storedPhoneForms(value?: string | null): string[] {
  const forms = new Set<string>();

  for (const candidate of phoneCandidates(value)) {
    forms.add(candidate);
    forms.add(`+${candidate}`);

    const local =
      candidate.startsWith('55') && (candidate.length === 12 || candidate.length === 13)
        ? candidate.slice(2)
        : candidate;

    if (local.length === 10 || local.length === 11) {
      const ddd = local.slice(0, 2);
      const number = local.slice(2);
      const prefix = number.length === 9 ? number.slice(0, 5) : number.slice(0, 4);
      const suffix = number.length === 9 ? number.slice(5) : number.slice(4);

      forms.add(local);
      forms.add(`${ddd}${number}`);
      forms.add(`(${ddd}) ${prefix}-${suffix}`);
      forms.add(`(${ddd})${prefix}-${suffix}`);
      forms.add(`${ddd} ${prefix}-${suffix}`);
      forms.add(`${ddd} ${number}`);
      forms.add(`55${local}`);
      forms.add(`+55${local}`);
      forms.add(`+55 (${ddd}) ${prefix}-${suffix}`);
    }
  }

  return [...forms].filter(Boolean);
}

function incomingAddress(event: DflSiteOrderCreatedEvent): string {
  if (event.payload.tipoEntrega !== 'delivery') return '';
  return dflSiteAddressString(event.payload.deliverySnapshot);
}

function uniqueCustomers(
  snapshots: Array<QueryDocumentSnapshot<DocumentData>>,
): Customer[] {
  const byId = new Map<string, Customer>();
  for (const snapshot of snapshots) {
    byId.set(snapshot.id, asCustomer(snapshot.id, snapshot.data()));
  }
  return [...byId.values()];
}

async function findCustomerByPhone(
  tx: Transaction,
  phone?: string | null,
): Promise<Customer | null> {
  const rawForms = storedPhoneForms(phone);
  if (rawForms.length === 0) return null;

  const snapshots: Array<QueryDocumentSnapshot<DocumentData>> = [];

  // Continua sem full scan: consultas pontuais cobrem E.164, somente dígitos
  // e os formatos brasileiros que o app historicamente aceitou nos cadastros.
  for (const raw of rawForms) {
    const query = adminDb
      .collection('customers')
      .where('phone', '==', raw)
      .limit(2);
    const snap = await tx.get(query);
    snapshots.push(...snap.docs);
  }

  const matches = uniqueCustomers(snapshots);
  if (matches.length === 0) return null;
  if (matches.length > 1) {
    // Telefone compartilhado/duplicado nao autoriza vinculo automatico.
    // O chamador criara um Customer deterministico para a identidade do Site.
    return null;
  }

  return matches[0];
}

function assertCustomerIdentity(
  identity: ExternalIdentityLink,
  externalCustomerId: string,
) {
  if (
    identity.source_system !== 'dfl_site' ||
    identity.external_entity_type !== 'customer' ||
    identity.external_entity_id !== externalCustomerId ||
    identity.local_entity_type !== 'customer'
  ) {
    throw new Error('ExternalIdentityLink de Customer inconsistente.');
  }
}

function createdInbox(
  event: DflSiteOrderCreatedEvent,
  deliveryId: string,
  now: string,
): IntegrationInboxReceipt {
  return {
    event_id: event.event_id,
    event_type: event.event_type,
    source_system: event.source_system,
    entity_type: event.entity_type,
    entity_id: event.entity_id,
    schema_version: event.schema_version,
    event_fingerprint_v1: integrationEventFingerprint(event),
    received_at: now,
    processed_at: now,
    status: 'processed',
    local_entity_type: 'delivery',
    local_entity_id: deliveryId,
    updated_at: now,
  };
}

export interface PersistedSiteOrderResult {
  already_processed: boolean;
  event_id: string;
  delivery_id: string;
  customer_id: string;
}

export async function consumeDflSiteOrderCreatedPersisted(
  rawEvent: unknown,
  originalAcceptance?: DflSiteOrderUpdatedEvent,
): Promise<PersistedSiteOrderResult> {
  assertDflSiteOrderCreatedEvent(rawEvent);
  const event: DflSiteOrderCreatedEvent = rawEvent;
  const acceptance= commercialAcceptanceProof(event.payload,event.occurred_at);
  const externalCustomerId =
    event.payload.customerSnapshot?.id?.trim() || undefined;
  const deterministicDeliveryId = siteDeliveryId(event.payload.orderId);

  return adminDb.runTransaction(async (tx: Transaction) => {
    const inboxRef = adminDb
      .collection(INTEGRATION_COLLECTIONS.inbox)
      .doc(encodeDocId(event.event_id));

    const orderIdentityRef = adminDb
      .collection(INTEGRATION_COLLECTIONS.identities)
      .doc(
        externalIdentityLinkId({
          source_system: 'dfl_site',
          external_entity_type: 'order',
          external_entity_id: event.payload.orderId,
        }),
      );

    const deliveryRef = adminDb
      .collection('deliveries')
      .doc(deterministicDeliveryId);

    const customerIdentityRef = externalCustomerId
      ? adminDb
          .collection(INTEGRATION_COLLECTIONS.identities)
          .doc(
            externalIdentityLinkId({
              source_system: 'dfl_site',
              external_entity_type: 'customer',
              external_entity_id: externalCustomerId,
            }),
          )
      : null;

    // Fase 1: somente documentos determinísticos.
    const [
      inboxSnap,
      orderIdentitySnap,
      deliverySnap,
      customerIdentitySnap,
      originalAcceptanceSnap,
    ] = await Promise.all([
      tx.get(inboxRef),
      tx.get(orderIdentityRef),
      tx.get(deliveryRef),
      customerIdentityRef
        ? tx.get(customerIdentityRef)
        : Promise.resolve(null),
      originalAcceptance?tx.get(adminDb.collection(INTEGRATION_COLLECTIONS.inbox).doc(encodeDocId(originalAcceptance.event_id))):Promise.resolve(null),
    ]);
    if(originalAcceptance&&originalAcceptanceSnap?.exists){
      assertIntegrationReceipt(originalAcceptance,originalAcceptanceSnap.data(),'delivery',deterministicDeliveryId,integrationEventFingerprint(originalAcceptance));
    }

    const inbox = inboxSnap.exists
      ? (inboxSnap.data() as IntegrationInboxReceipt)
      : null;
    const orderIdentity = orderIdentitySnap.exists
      ? (orderIdentitySnap.data() as ExternalIdentityLink)
      : null;
    const customerIdentity = customerIdentitySnap?.exists
      ? (customerIdentitySnap.data() as ExternalIdentityLink)
      : null;
    const deterministicDelivery: Delivery | null = deliverySnap.exists
      ? asDelivery(deliverySnap.id, deliverySnap.data()!)
      : null;

    if (
      orderIdentity &&
      !sameLink(orderIdentity, 'delivery', deterministicDeliveryId)
    ) {
      throw new Error(
        'Conflito: pedido externo já aponta para outra entidade local.',
      );
    }

    if (inboxSnap.exists) {
      assertIntegrationReceipt(event,inbox,'delivery',deterministicDeliveryId,integrationEventFingerprint(event));
      if (
        !deterministicDelivery ||
        deterministicDelivery.id !== deterministicDeliveryId || deterministicDelivery.source_system !== 'dfl_site' || deterministicDelivery.external_order_id !== event.payload.orderId
      ) {
        throw new Error(
          'Inbox processada aponta para Delivery inexistente/divergente.',
        );
      }

      return {
        already_processed: true,
        event_id: event.event_id,
        delivery_id: deterministicDelivery.id,
        customer_id: deterministicDelivery.customer_id,
      };
    }

    // Delivery determinística já existente = retry/recuperação.
    if (deterministicDelivery) {
      if (
        deterministicDelivery.source_system !== 'dfl_site' ||
        deterministicDelivery.external_order_id !== event.payload.orderId
      ) {
        throw new Error(
          'Delivery determinística existente diverge do pedido externo.',
        );
      }

      const now = new Date().toISOString();

      if (!orderIdentity) {
        tx.create(
          orderIdentityRef,
          buildExternalIdentityLink({
            source_system: 'dfl_site',
            external_entity_type: 'order',
            external_entity_id: event.payload.orderId,
            local_entity_type: 'delivery',
            local_entity_id: deterministicDelivery.id,
            now,
          }),
        );
      }

      if (!inboxSnap.exists) {
        tx.create(
          inboxRef,
          createdInbox(event, deterministicDelivery.id, now),
        );
      }

      return {
        already_processed: true,
        event_id: event.event_id,
        delivery_id: deterministicDelivery.id,
        customer_id: deterministicDelivery.customer_id,
      };
    }

    let customer: Customer | null = null;
    let createCustomer = false;
    let createCustomerIdentity = false;
    let customerRef: DocumentReference<DocumentData> | null = null;

    // Vínculo externo já criado é a autoridade.
    if (externalCustomerId && customerIdentity) {
      assertCustomerIdentity(customerIdentity, externalCustomerId);

      customerRef = adminDb
        .collection('customers')
        .doc(customerIdentity.local_entity_id);

      const linkedSnap = await tx.get(customerRef);
      if (!linkedSnap.exists) {
        throw new Error(
          'Identidade externa aponta para Customer local inexistente.',
        );
      }

      customer = asCustomer(linkedSnap.id, linkedSnap.data()!);
    }

    // Primeira associação: telefone é o identificador conservador disponível
    // no contrato atual. Nome sozinho nunca é usado.
    if (!customer && event.payload.customerSnapshot) {
      const phone =
        event.payload.customerSnapshot.phoneE164 ||
        event.payload.customerSnapshot.phone ||
        undefined;

      const byPhone = await findCustomerByPhone(tx, phone);

      if (byPhone) {
        const address = incomingAddress(event);

        // Reutilizar SOMENTE com nome completo + telefone válido + endereço idêntico.
        // Telefones familiares compartilhados não provam identidade.
        if (siteCustomerExistingEvidenceMatch(byPhone, {
          name: event.payload.customerSnapshot.name, phone, address,
        })) {
          customer = byPhone;
          customerRef = adminDb.collection('customers').doc(byPhone.id);
          createCustomerIdentity = Boolean(externalCustomerId);
        }
      }
    }

    if (!customer) {
      // A identidade externa da sessão pode ser diferente a cada pedido convidado.
      // Só nomes COMPLETOS, telefone brasileiro válido e endereço estruturado inteiro
      // geram um ID compartilhado. Hash evita expor dados pessoais no caminho.
      const siteEvidence = siteGuestIdentityEvidence({
        name: event.payload.customerSnapshot?.name,
        phone: event.payload.customerSnapshot?.phoneE164 || event.payload.customerSnapshot?.phone,
        street: event.payload.deliverySnapshot?.street,
        number: event.payload.deliverySnapshot?.number,
        district: event.payload.deliverySnapshot?.district,
        complement: event.payload.deliverySnapshot?.complement,
      });
      const newId = siteEvidence
        ? `site-guest-v2__${createHash('sha256').update(siteEvidence).digest('hex')}`
        : externalCustomerId
          ? `site-customer-v1__${encodeURIComponent(externalCustomerId)}`
          : siteGuestCustomerId(event.payload.orderId);

      customerRef = adminDb.collection('customers').doc(newId);

      // Leitura pontual protege contra colisão do ID determinístico.
      const deterministicCustomerSnap: DocumentSnapshot<DocumentData> =
        await tx.get(customerRef);

      if (deterministicCustomerSnap.exists) {
        customer = asCustomer(
          deterministicCustomerSnap.id,
          deterministicCustomerSnap.data()!,
        );

        // Em nova compra a mesma identidade completa pode reaparecer com outro
        // ID de sessão. Não consolidar se o cadastro foi alterado/diverge.
        if (newId.startsWith('site-guest-v2__')) {
          if (!siteCustomerExistingEvidenceMatch(customer, {
            name: event.payload.customerSnapshot?.name,
            phone: event.payload.customerSnapshot?.phoneE164 || event.payload.customerSnapshot?.phone,
            address: incomingAddress(event),
          })) throw new Error('Identidade do convidado divergente: revisão humana necessária.');
        } else if (!externalCustomerId) {
          throw new Error('Customer guest determinístico já existe sem Delivery; revisão manual necessária.');
        }
        createCustomerIdentity = Boolean(externalCustomerId);
      } else {
        const now = new Date().toISOString();
        customer = customerDraftFromSite(event.payload, newId, now);
        createCustomer = true;
        createCustomerIdentity = Boolean(externalCustomerId);
      }
    }

    if (!customer || !customerRef) {
      throw new Error('Falha ao resolver Customer do pedido externo.');
    }

    const now = new Date().toISOString();
    const delivery = {
      ...deliveryDraftFromSite(event.payload, customer.id, now),
      ...(acceptance?{site_order_accepted_at:acceptance}:{}),
      site_order_timeline: [{
        event_id: event.event_id,
        status: acceptance?'Aceito':event.payload.status || 'recebido',
        occurred_at: acceptance || event.payload.statusUpdatedAt || event.occurred_at,
      }],
    };
    const inboxReceipt = createdInbox(event, delivery.id, now);

    // Todas as leituras terminaram acima. A partir daqui, somente escritas.
    if (createCustomer) {
      tx.create(customerRef, firestoreData(customer));
    }

    tx.create(deliveryRef, firestoreData({ ...delivery, ...syntheticMark(event.payload) }));

    if (!orderIdentity) {
      tx.create(
        orderIdentityRef,
        buildExternalIdentityLink({
          source_system: 'dfl_site',
          external_entity_type: 'order',
          external_entity_id: event.payload.orderId,
          local_entity_type: 'delivery',
          local_entity_id: delivery.id,
          now,
        }),
      );
    }

    if (
      createCustomerIdentity &&
      externalCustomerId &&
      customerIdentityRef
    ) {
      if (customerIdentity) {
        if (!sameLink(customerIdentity, 'customer', customer.id)) {
          throw new Error(
            'Conflito de identidade externa do Customer.',
          );
        }
      } else {
        tx.create(
          customerIdentityRef,
          buildExternalIdentityLink({
            source_system: 'dfl_site',
            external_entity_type: 'customer',
            external_entity_id: externalCustomerId,
            local_entity_type: 'customer',
            local_entity_id: customer.id,
            now,
          }),
        );
      }
    }

    if (inboxSnap.exists) {
      tx.set(inboxRef, inboxReceipt, { merge: true });
    } else {
      tx.create(inboxRef, inboxReceipt);
    }

    return {
      already_processed: false,
      event_id: event.event_id,
      delivery_id: delivery.id,
      customer_id: customer.id,
    };
  });
}

export interface PersistedSiteOrderUpdatedResult {
  already_processed: boolean;
  stale_ignored: boolean;
  event_id: string;
  delivery_id: string;
  customer_id: string;
  site_order_status: string;
  outcome: SiteEventOutcome;
  outcome_reason?: SiteOutcomeReason;
}

function eventClock(event: DflSiteOrderUpdatedEvent) {
  const timestamp = event.payload.statusUpdatedAt || event.occurred_at;
  const time = Date.parse(timestamp);
  if (!Number.isFinite(time)) {
    throw new Error('Timestamp comercial inválido em order.updated.');
  }
  return {
    timestamp: new Date(time).toISOString(),
    time,
    eventId: event.event_id,
  };
}

function storedCommercialClock(delivery: Delivery) {
  const raw =
    delivery.site_order_last_event_at ||
    delivery.site_order_status_updated_at ||
    null;

  if (!raw) return null;

  const time = Date.parse(raw);
  if (!Number.isFinite(time)) {
    throw new Error('Delivery possui timestamp comercial inválido.');
  }

  return {
    timestamp: new Date(time).toISOString(),
    time,
    eventId: delivery.site_order_last_event_id || '',
  };
}

function incomingWins(
  incoming: ReturnType<typeof eventClock>,
  current: ReturnType<typeof storedCommercialClock>,
) {
  if (!current) return true;
  if (incoming.time !== current.time) return incoming.time > current.time;
  return incoming.eventId.localeCompare(current.eventId) > 0;
}

/** C05: marca de pedido de teste vinda do Site. Só vale no ambiente de homologação; em produção é ignorada. */
const syntheticMark = (payload: unknown): { hmlSynthetic?: true } =>
  (payload as { hmlSynthetic?: unknown }).hmlSynthetic === true && hmlBuildEnabled(process.env as Record<string, string | undefined>)
    ? { hmlSynthetic: true } : {};

/** Status comercial que afirma algo sobre a rua: saída ou conclusão. */
const siteClaimsLogistics = (status: string) => /saiu|final|conclu|entregue|retirad/.test(
  String(status || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());

export type SiteEventOutcome = 'applied' | 'already_applied' | 'pending' | 'refused';
export type SiteOutcomeReason = 'return_open' | 'stale_revision';
/** Aditivo ao aceite (`ok`/`accepted`): recebido não é o mesmo que aplicado. Recusa não pede reenvio. */
const siteEventOutcome = (outcome: SiteEventOutcome, reason?: SiteOutcomeReason) => ({ outcome, ...(reason ? { outcome_reason: reason } : {}) });

export async function consumeDflSiteOrderUpdatedPersisted(
  rawEvent: unknown,
): Promise<PersistedSiteOrderUpdatedResult> {
  assertDflSiteOrderUpdatedEvent(rawEvent);
  const event: DflSiteOrderUpdatedEvent = rawEvent;
  const acceptance=commercialAcceptanceProof(event.payload,event.occurred_at);
  if(acceptance){
    // The signed acceptance contains the full commercial snapshot. Recover the
    // deterministic identity if checkout transport has not arrived; existing
    // deliveries are never overwritten by the bootstrap/retry.
    await consumeDflSiteOrderCreatedPersisted({...event,event_type:'order.created',
      event_id:event.event_id+'__acceptance_bootstrap'},event);
  }

  return adminDb.runTransaction(async (tx: Transaction) => {
    const inboxRef = adminDb
      .collection(INTEGRATION_COLLECTIONS.inbox)
      .doc(encodeDocId(event.event_id));

    const orderIdentityRef = adminDb
      .collection(INTEGRATION_COLLECTIONS.identities)
      .doc(
        externalIdentityLinkId({
          source_system: 'dfl_site',
          external_entity_type: 'order',
          external_entity_id: event.payload.orderId,
        }),
      );

    const deliveryRef = adminDb
      .collection('deliveries')
      .doc(siteDeliveryId(event.payload.orderId));

    const bootstrapEvent={...event,event_type:'order.created' as const,event_id:event.event_id+'__acceptance_bootstrap'};
    const [inboxSnap, identitySnap, deliverySnap, bootstrapSnap] = await Promise.all([
      tx.get(inboxRef),
      tx.get(orderIdentityRef),
      tx.get(deliveryRef),
      tx.get(adminDb.collection(INTEGRATION_COLLECTIONS.inbox).doc(encodeDocId(bootstrapEvent.event_id))),
    ]);
    if(bootstrapSnap.exists)assertIntegrationReceipt(bootstrapEvent,bootstrapSnap.data(),'delivery',deliveryRef.id,integrationEventFingerprint(bootstrapEvent));

    const delivery: Delivery | null = deliverySnap.exists
      ? asDelivery(deliverySnap.id, deliverySnap.data()!)
      : null;

    if (inboxSnap.exists) {
      const receipt = inboxSnap.data() as IntegrationInboxReceipt;
      assertIntegrationReceipt(event,receipt,'delivery',deliveryRef.id,integrationEventFingerprint(event));

      if (
        receipt.status === 'processed' &&
        receipt.event_id === event.event_id &&
        receipt.local_entity_type === 'delivery' &&
        receipt.local_entity_id === deliveryRef.id &&
        delivery
      ) {
        const held = receipt;
        return {
          already_processed: true,
          stale_ignored: false,
          ...(held.pending_reason === 'RETURN_OPEN' && !delivery.completed ? siteEventOutcome('refused', 'return_open')
            : receipt.processing_outcome === 'ignored_stale' ? siteEventOutcome('refused', 'stale_revision') : siteEventOutcome('already_applied')),
          event_id: event.event_id,
          delivery_id: delivery.id,
          customer_id: delivery.customer_id,
          site_order_status:
            delivery.site_order_status || event.payload.status,
        };
      }

      throw new Error(
        'event_id já existe no inbox em estado incompatível.',
      );
    }

    if (!identitySnap.exists) {
      throw new Error(
        'order.updated recebido antes de order.created/ExternalIdentity.',
      );
    }

    const identity = identitySnap.data() as ExternalIdentityLink;

    if (
      !sameLink(identity, 'delivery', deliveryRef.id) ||
      identity.source_system !== 'dfl_site' ||
      identity.external_entity_type !== 'order' ||
      identity.external_entity_id !== event.payload.orderId
    ) {
      throw new Error('ExternalIdentity do pedido está inconsistente.');
    }

    if (!delivery) {
      throw new Error(
        'ExternalIdentity do pedido aponta para Delivery inexistente.',
      );
    }

    if (
      delivery.source_system !== 'dfl_site' ||
      delivery.external_order_id !== event.payload.orderId
    ) {
      throw new Error('Delivery vinculada diverge do pedido externo.');
    }

    const now = new Date().toISOString();
    const incoming = eventClock(event);
    const current = storedCommercialClock(delivery);
    // Um cancelamento comercial ja persistido e terminal para a operacao.
    // Eventos de confirmacao/preparo atrasados (mesmo com relogio divergente)
    // nao podem reabrir uma entrega cancelada. O recibo ainda e persistido
    // como ignored_stale para preservar idempotencia e auditoria.
    const currentCancelled = String(delivery.site_order_status || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR').includes('cancel');
    const incomingCancelled = event.payload.status
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR').includes('cancel');
    const currentTerminal=currentCancelled||delivery.completed===true||
      /finaliz|conclu|entregue|retirado/.test(String(delivery.site_order_status||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());
    // Acceptance is an independent monotone fact. Never roll a prepared,
    // dispatched or completed order back to Pendente.
    if(acceptance&&delivery.site_commercial_revision_fence)throw Error("REVISION_OPERATIONAL_CONFLICT");
    const applyAcceptance=Boolean(acceptance&&!currentTerminal);
    if(applyAcceptance && acceptance){
      if(delivery.site_order_accepted_at && delivery.site_order_accepted_at!==acceptance)
        throw new Error('Conflito de aceite comercial; preservar prova anterior.');
      const timeline=delivery.site_order_timeline||[];
      const already=timeline.some(item=>item.status==='Aceito'&&item.occurred_at===acceptance);
      tx.update(deliveryRef,firestoreData({site_order_accepted_at:acceptance,
        site_order_timeline:already?timeline:[...timeline,{event_id:event.event_id,status:'Aceito',occurred_at:acceptance}]
          .sort((a,b)=>Date.parse(a.occurred_at)-Date.parse(b.occurred_at)).slice(-20),
        updated_at:now}));
    }
    // R18: canonical commercial mirrors are transport-only. Never let a
    // delayed nonterminal update reopen an already completed delivery.
    const normalizedStatus=(v:unknown)=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    const previousCommercial=normalizedStatus(delivery.site_order_status);
    const incomingCommercial=normalizedStatus(event.payload.status);
    const incomingTerminal=/finaliz|conclu|entregue|retirad/.test(incomingCommercial);
    const previousTerminal=/finaliz|conclu|entregue|retirad/.test(previousCommercial);
    const causal=event.causation_id||'';
    const logisticsMirror=/__reverse-logistics-[a-f0-9]{64}$/.test(event.event_id) &&
      /^evt-v1__delivery\.(?:out_for_delivery|completed)__/.test(causal);
    const revision=event.payload.commercialRevisionRef, previousRevision=delivery.site_commercial_revision_ref;
    const newRevision=Boolean(revision&&(!previousRevision||revision.revision>previousRevision.revision));
    const fence=delivery.site_commercial_revision_fence;
    const fenceReceipt=fence?adminDb.collection('commercial_revision_fences').doc(encodeURIComponent(fence.eventId)):null;
    if(fence){
      if(!newRevision||event.event_id!==fence.eventId||revision?.revision!==fence.revision||
        revision.eventId!==fence.eventId||Math.round(event.payload.total*100)!==fence.nextCents||incomingCancelled)
        throw Error('REVISION_OPERATIONAL_CONFLICT');
      const reserved=await tx.get(fenceReceipt!);
      if(reserved.data()?.state!=='reserved')throw Error('REVISION_CONFLICT');
    }

    const revisionCompatible=!previousRevision||Boolean(revision&&(revision.revision>previousRevision.revision||(revision.revision===previousRevision.revision&&revision.eventId===previousRevision.eventId)));
    const applyIncoming = !acceptance && incomingWins(incoming, current) && (incomingCancelled||revisionCompatible) &&
      (!currentCancelled || incomingCancelled) &&
      (!(delivery.completed===true || previousTerminal) || incomingTerminal || incomingCancelled);
    // A revision must never disappear behind an unrelated last-event clock.
    // Retain the sender's durable obligation for explicit reconciliation.
    if(revision&&previousRevision&&revision.revision===previousRevision.revision&&revision.eventId!==previousRevision.eventId)
      throw Error('INTEGRATION_EVENT_CONFLICT');
    if(newRevision&&!incomingCancelled&&!applyIncoming)
      throw Error('Revisão comercial ainda não conciliada com a autoridade operacional.');
    // A late terminal mirror may be older than a subsequent commercial edit.
    // It advances ONLY status/history; never overwrite newer prices/contact.
    const statusOnlyMirror=!acceptance && !applyIncoming && !currentCancelled && logisticsMirror &&
      ((incomingTerminal && delivery.completed===true && !previousTerminal) ||
       (incomingCommercial==='saiu para entrega' && delivery.completed!==true &&
        ['agendado','pendente','em producao','pronto'].includes(previousCommercial)));
    if(statusOnlyMirror){
      const timeline=[...(delivery.site_order_timeline||[]).filter(item=>item.event_id!==event.event_id),
        {event_id:event.event_id,status:event.payload.status,occurred_at:incoming.timestamp}]
        .sort((a,b)=>Date.parse(a.occurred_at)-Date.parse(b.occurred_at)).slice(-20);
      tx.update(deliveryRef,firestoreData({site_order_status:event.payload.status,site_order_timeline:timeline,
        updated_at:now}));
    }

    let returnResolvedBySite = false;
    if (applyIncoming) {
      // Financial confirmation and logistics use different clocks. Late commercial
      // events cannot restore a cash collection after the local paid conversion.
      if(newRevision&&!incomingCancelled){
        if(currentTerminal)throw Error("Revisão comercial recebida após encerramento operacional.");
        if(delivery.route_id){const route=await tx.get(adminDb.collection("routes").doc(delivery.route_id));if(route.data()?.started_at||route.data()?.departure_time)throw Error("Revisão comercial recebida após saída da rota.");}
        if(delivery.is_paid===true&&!delivery.completion_receipt_at&&Math.round(Number(delivery.value)*100)!==Math.round(event.payload.total*100))throw Error("Revisão comercial exige conciliação do pagamento confirmado.");
      }
      const converted=delivery.site_cash_pix_conversion_v1;
      const commercial= commercialSnapshotFromSite(event.payload);
      // Older event producers omit this field. An explicit null clears it.
      if (event.payload.observacao === undefined && delivery.site_order_commercial?.order_note) {
        commercial.order_note = delivery.site_order_commercial.order_note;
      }
      if(converted){
        if(Math.round(Number(event.payload.total)*100)!==converted.amount_cents||!delivery.site_order_commercial)throw Error('Alteração comercial exige conciliação do Pix convertido.');
        commercial.payment_method_raw=delivery.site_order_commercial.payment_method_raw;
        if(delivery.site_order_commercial.change_for===undefined)delete commercial.change_for;
        else commercial.change_for=delivery.site_order_commercial.change_for;
      }
      const normalizedIncomingStatus = event.payload.status
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .trim();
      const siteCancelled = normalizedIncomingStatus.includes('cancel');
      const siteFinalized =
        normalizedIncomingStatus.includes('final') ||
        normalizedIncomingStatus.includes('conclu');
      // Contrato R19: com a tentativa que voltou identificada, a afirmação da loja no Site conclui; nunca cria rota nem GPS.
    const resolution = event.payload.returnResolution;
    returnResolvedBySite = applyIncoming && siteFinalized && unresolvedReturn(delivery) &&
      resolution?.kind === 'delivered_new_attempt' && resolution.attemptId === delivery.return_to_store!.attempt_id;
      // Pedido que já saiu não passa a exigir Pix antecipado: o Site pode ainda não saber da saída.
      let incomingPixMoment=sitePixMoment(event.payload.pixMoment);
      if(incomingPixMoment==='antecipado'&&delivery.site_pix_moment!=='antecipado'&&delivery.route_id){
        const route=await tx.get(adminDb.collection('routes').doc(delivery.route_id));
        if(route.data()?.started_at||route.data()?.departure_time)incomingPixMoment=undefined;
      }
      // Troca só do momento do Pix não é etapa nova: não entra na linha do tempo.
      const siteOrderTimeline = event.payload.paymentMomentOnly===true ? delivery.site_order_timeline || [] : [
        ...(delivery.site_order_timeline || []).filter(
          (item) => item.event_id !== event.event_id,
        ),
        {
          event_id: event.event_id,
          status: event.payload.status,
          occurred_at: incoming.timestamp,
        },
      ]
        .sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at))
        .slice(-20);

      if(fenceReceipt)tx.update(fenceReceipt,{state:'applied'});
      tx.update(
        deliveryRef,
        firestoreData({
          ...(fence?{site_commercial_revision_fence:null}:{}),
          site_order_status: event.payload.status,
          ...(siteCancelled ? { site_order_cancelled_at: incoming.timestamp } : {}),
          // V49: o DFL Site é o owner do estado comercial do pedido.
          // Se o Site informa Finalizado/Concluído, a delivery correspondente
          // não pode permanecer operacionalmente ativa só por não ter route_id.
          //
          // route_id continua determinando o fluxo logístico (alocação, saída,
          // posição etc.), mas não bloqueia a baixa de um pedido já finalizado
          // pelo sistema de origem.
          // Pedido parado na loja: a finalização do Site não apaga o retorno; fica registrada para conferência.
          ...(siteFinalized && unresolvedReturn(delivery) && !returnResolvedBySite ? {
            site_finalized_while_returned: { attempt_id: delivery.return_to_store!.attempt_id, at: event.payload.statusUpdatedAt || now },
          } : {}),
          ...(siteFinalized && !delivery.completed && !unresolvedReturn(delivery) ? {
            completed: true,
            completed_at: event.payload.statusUpdatedAt || now,
            operational_completion_source: 'dfl_site',
            operational_completion_pending_route: false,
            ...(delivery.site_completion_sync_pending===true ? {site_completion_sync_pending:false,site_completion_synced_at:now} : {}),
            // Finalizado no Site é fato logístico: não confirma recebimento de dinheiro.
          } : {}),
          site_order_status_updated_at: event.payload.statusUpdatedAt,
          scheduled_for: typeof event.payload.scheduledFor === 'string' ? event.payload.scheduledFor : null,
          scheduled_label: typeof event.payload.scheduledLabel === 'string' ? event.payload.scheduledLabel : null,
          schedule_window_minutes: typeof event.payload.scheduleWindowMinutes === 'number' ? event.payload.scheduleWindowMinutes : null,
          site_order_last_event_at: incoming.timestamp,
          site_order_last_event_id: event.event_id,
          site_order_timeline: siteOrderTimeline,
          external_order_schema_version: event.payload.orderSchemaVersion,
          site_order_items: siteOrderItemsFromPayload(event.payload.itens),
          site_order_drinks_snapshot: siteOrderDrinksFromPayload(event.payload.itens),
          ...(delivery.drinks_manual_override === true
            ? {}
            : { drinks: siteOrderDrinksFromPayload(event.payload.itens) }),
          site_order_subtotal: event.payload.subtotal,
          site_order_delivery_fee: event.payload.taxaEntrega,
          site_order_discount: event.payload.desconto,
          site_order_coupon: typeof event.payload.cupom === 'string' && event.payload.cupom.trim() ? event.payload.cupom.trim() : null,
          ...(typeof (event.payload as { campaignOrigin?: unknown }).campaignOrigin === 'string' && String((event.payload as { campaignOrigin?: unknown }).campaignOrigin).trim() ? { site_order_campaign_origin: String((event.payload as { campaignOrigin?: unknown }).campaignOrigin).trim() } : {}),
          site_order_reward_id: typeof event.payload.rewardId === 'string' && event.payload.rewardId.trim() ? event.payload.rewardId.trim() : null,
          site_order_commercial: commercial,
          ...syntheticMark(event.payload),
          ...(returnResolvedBySite ? {
            completed: true, completed_at: resolution!.at || now,
            operational_completion_source: 'dfl_site', operational_completion_pending_route: false,
            ...(delivery.site_completion_sync_pending===true ? {site_completion_sync_pending:false,site_completion_synced_at:now} : {}),
            return_handover: { attempt_id: delivery.return_to_store!.attempt_id, reason: 'Nova tentativa entregue, informada pelo Site', at: resolution!.at || now, by: 'dfl_site_admin' },
          } : {}),
          ...(incomingPixMoment ? { site_pix_moment: incomingPixMoment } : {}),
          ...(newRevision&&!siteCancelled?{site_commercial_revision_ref:revision}:{}),
          ...(!siteCancelled&&!siteFinalized&&!delivery.completed ? preparationReviewForChange(delivery,commercial,newRevision&&revision?revision.eventId:event.event_id,incoming.timestamp,newRevision) ?? {} : {}),
          value: event.payload.total,
          customer_charge: event.payload.total,
          ...(event.payload.paymentConfirmed===true&&normalizeSitePaymentMethod(event.payload.metodoPagamento)==='pix'&&!siteCancelled&&delivery.payment_method==='pix'?{is_paid:true,payment_state:'paid'}:{}),
          // O valor comercial permanece do Site; o meio de cobrança escolhido
          // explicitamente pelo operador para esta entrega é preservado.
          ...((converted||(delivery as unknown as Record<string, unknown>).site_operational_payment_override === true)
            ? {}
            : {payment_method: normalizeSitePaymentMethod(event.payload.metodoPagamento),
               change_for: normalizeSiteChangeFor(event.payload.trocoPara) ?? null}),
          updated_at: now,
        }),
      );
    }

    // Saída ou conclusão vinda do Site com o pedido parado na loja não se aplica sozinha.
    // O evento fica gravado e a resposta diz que está pendente de quem resolve o retorno.
    const returnOpen = applyIncoming && unresolvedReturn(delivery) && !returnResolvedBySite && siteClaimsLogistics(event.payload.status);
    const applied = applyIncoming || applyAcceptance || statusOnlyMirror;

    const receipt = {
      event_id: event.event_id,
      event_type: event.event_type,
      source_system: event.source_system,
      entity_type: event.entity_type,
      entity_id: event.entity_id,
      schema_version: event.schema_version,
      event_fingerprint_v1: integrationEventFingerprint(event),
      received_at: now,
      processed_at: now,
      status: 'processed' as const,
      local_entity_type: 'delivery' as const,
      local_entity_id: delivery.id,
      updated_at: now,
      processing_outcome: applied ? 'applied' : 'ignored_stale',
      ...(returnOpen ? { pending_reason: 'RETURN_OPEN', pending_attempt_id: delivery.return_to_store!.attempt_id } : {}),
      incoming_event_at: incoming.timestamp,
      ...(current ? { previous_event_at: current.timestamp } : {}),
      ...(current?.eventId
        ? { previous_event_id: current.eventId }
        : {}),
    };

    tx.create(inboxRef, firestoreData(receipt));

    return {
      already_processed: false,
      stale_ignored: !applied,
      ...(returnOpen ? siteEventOutcome('refused', 'return_open') : applied ? siteEventOutcome('applied') : siteEventOutcome('refused', 'stale_revision')),
      event_id: event.event_id,
      delivery_id: delivery.id,
      customer_id: delivery.customer_id,
      site_order_status: applyIncoming || statusOnlyMirror
        ? event.payload.status
        : delivery.site_order_status || event.payload.status,
    };
  });
}
