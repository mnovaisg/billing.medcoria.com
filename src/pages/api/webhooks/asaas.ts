// src/pages/api/webhooks/asaas.ts  (Next.js Pages Router)
// ============================================================
// Asaas Webhook Handler
// ============================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { validateAsaasWebhookSignature } from '@/lib/asaas';
import type { AsaasWebhookPayload, AsaasPaymentStatus } from '@/lib/asaas/types';
import crypto from 'crypto';

// Disable body parser size limit for webhooks
export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

// ── Rate limit store (in-memory; use Redis in prod) ───────────
const ipCounts: Map<string, { count: number; resetAt: number }> = new Map();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = ipCounts.get(ip);
  if (!entry || entry.resetAt < now) {
    ipCounts.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count++;
  return entry.count > 100; // 100 req/min per IP
}

// ── Main handler ──────────────────────────────────────────────
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Rate limiting
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.socket.remoteAddress || 'unknown';
  if (isRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many requests' });
  }

  // Signature validation
  const token = req.headers['asaas-access-token'] as string | undefined;
  if (!validateAsaasWebhookSignature(token ?? null)) {
    console.warn('[webhook] Invalid signature from IP:', ip);
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const payload = req.body as AsaasWebhookPayload;

  if (!payload?.event) {
    return res.status(400).json({ error: 'Missing event' });
  }

  // Idempotency key: hash of event id + type
  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`${payload.id}-${payload.event}`)
    .digest('hex');

  // Check idempotency
  const { data: existing } = await supabase
    .from('webhook_events')
    .select('id, processed')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();

  if (existing?.processed) {
    return res.status(200).json({ ok: true, duplicate: true });
  }

  // Log the event first
  if (!existing) {
    await supabase.from('webhook_events').insert({
      event_type:      payload.event,
      asaas_id:        payload.id,
      idempotency_key: idempotencyKey,
      payload:         payload,
    });
  }

  try {
    await processEvent(payload);

    await supabase
      .from('webhook_events')
      .update({ processed: true, processed_at: new Date().toISOString() })
      .eq('idempotency_key', idempotencyKey);

    return res.status(200).json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[webhook] processing error:', message);

    await supabase
      .from('webhook_events')
      .update({
        error: message,
        retry_count: (existing?.processed ? 0 : 1),
      })
      .eq('idempotency_key', idempotencyKey);

    // Return 200 so Asaas doesn't retry immediately (we handle retries ourselves)
    return res.status(200).json({ ok: false, error: message });
  }
}

// ── Event processor ───────────────────────────────────────────
async function processEvent(payload: AsaasWebhookPayload): Promise<void> {
  console.log(`[webhook] Processing: ${payload.event}`);

  switch (payload.event) {
    case 'PAYMENT_RECEIVED':
    case 'PAYMENT_CONFIRMED':
      await handlePaymentConfirmed(payload);
      break;

    case 'PAYMENT_OVERDUE':
      await handlePaymentOverdue(payload);
      break;

    case 'PAYMENT_DELETED':
      await handlePaymentDeleted(payload);
      break;

    case 'SUBSCRIPTION_EXPIRED':
      await handleSubscriptionExpired(payload);
      break;

    case 'PAYMENT_CREATED':
    case 'PAYMENT_UPDATED':
      await upsertPayment(payload);
      break;

    case 'PAYMENT_REFUNDED':
      await handlePaymentRefunded(payload);
      break;

    default:
      console.log(`[webhook] Unhandled event: ${payload.event}`);
  }
}

// ── Handlers ──────────────────────────────────────────────────
async function handlePaymentConfirmed(payload: AsaasWebhookPayload) {
  const payment = payload.payment!;

  await upsertPayment(payload);

  // Find clinic by asaas_customer_id
  const { data: clinic } = await supabase
    .from('clinics')
    .select('id, status')
    .eq('asaas_customer_id', payment.customer)
    .maybeSingle();

  if (!clinic) {
    console.warn('[webhook] Clinic not found for customer:', payment.customer);
    return;
  }

  // Auto-unblock
  if (clinic.status === 'blocked' || clinic.status === 'overdue') {
    await supabase
      .from('clinics')
      .update({ status: 'active', blocked_at: null, block_reason: null })
      .eq('id', clinic.id);

    await supabase
      .from('subscriptions')
      .update({ status: 'active' })
      .eq('clinic_id', clinic.id)
      .neq('status', 'cancelled');
  }

  // Queue n8n event
  await supabase.from('n8n_events').insert({
    event_type: 'pagamento_aprovado',
    clinic_id:  clinic.id,
    payload: {
      clinic_id:    clinic.id,
      payment_id:   payment.id,
      value:        payment.value,
      net_value:    payment.netValue,
      billing_type: payment.billingType,
      payment_date: payment.dueDate,
    },
  });

  // Audit
  await supabase.from('audit_logs').insert({
    clinic_id:  clinic.id,
    action:     'PAYMENT_CONFIRMED',
    entity:     'payments',
    entity_id:  payment.id,
    new_data:   { value: payment.value, status: payment.status },
  });
}

async function handlePaymentOverdue(payload: AsaasWebhookPayload) {
  const payment = payload.payment!;

  await upsertPayment(payload);

  const { data: clinic } = await supabase
    .from('clinics')
    .select('id, status')
    .eq('asaas_customer_id', payment.customer)
    .maybeSingle();

  if (!clinic) return;

  // Mark subscription as overdue
  await supabase
    .from('subscriptions')
    .update({ status: 'overdue' })
    .eq('clinic_id', clinic.id)
    .eq('status', 'active');

  // Queue n8n event – actual blocking handled by cron based on days overdue
  await supabase.from('n8n_events').insert({
    event_type: 'pagamento_vencido',
    clinic_id:  clinic.id,
    payload: {
      clinic_id:   clinic.id,
      payment_id:  payment.id,
      value:       payment.value,
      due_date:    payment.dueDate,
    },
  });
}

async function handlePaymentDeleted(payload: AsaasWebhookPayload) {
  const payment = payload.payment!;

  await supabase
    .from('payments')
    .update({ status: 'DELETED' as AsaasPaymentStatus })
    .eq('asaas_payment_id', payment.id);
}

async function handleSubscriptionExpired(payload: AsaasWebhookPayload) {
  const sub = payload.subscription ?? payload.payment;
  if (!sub) return;

  const asaasSubId = 'subscription' in payload && payload.subscription
    ? payload.subscription.id
    : null;

  if (!asaasSubId) return;

  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('id, clinic_id')
    .eq('asaas_subscription_id', asaasSubId)
    .maybeSingle();

  if (!subscription) return;

  await supabase
    .from('subscriptions')
    .update({ status: 'expired' })
    .eq('id', subscription.id);

  await supabase
    .from('clinics')
    .update({ status: 'cancelled', block_reason: 'Assinatura expirada' })
    .eq('id', subscription.clinic_id);

  await supabase.from('n8n_events').insert({
    event_type: 'assinatura_expirada',
    clinic_id:  subscription.clinic_id,
    payload:    { clinic_id: subscription.clinic_id, subscription_id: subscription.id },
  });
}

async function handlePaymentRefunded(payload: AsaasWebhookPayload) {
  const payment = payload.payment!;
  await supabase
    .from('payments')
    .update({ status: 'REFUNDED' as AsaasPaymentStatus })
    .eq('asaas_payment_id', payment.id);
}

// ── Upsert payment ────────────────────────────────────────────
async function upsertPayment(payload: AsaasWebhookPayload) {
  const payment = payload.payment;
  if (!payment) return;

  // Find clinic
  const { data: clinic } = await supabase
    .from('clinics')
    .select('id')
    .eq('asaas_customer_id', payment.customer)
    .maybeSingle();

  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('id')
    .eq('asaas_subscription_id', payment.subscription ?? '')
    .maybeSingle();

  await supabase.from('payments').upsert(
    {
      clinic_id:        clinic?.id,
      subscription_id:  subscription?.id,
      asaas_payment_id: payment.id,
      status:           payment.status,
      billing_type:     payment.billingType,
      value:            payment.value,
      net_value:        payment.netValue,
      due_date:         payment.dueDate,
      payment_date:     payment.status === 'RECEIVED' || payment.status === 'CONFIRMED'
                          ? payment.dueDate : null,
      invoice_url:      payment.invoiceUrl,
      bank_slip_url:    payment.bankSlipUrl,
      pix_qr_code:      payment.pixQrCode,
      pix_copy_paste:   payment.pixCopiaECola,
      raw_payload:      payment,
    },
    { onConflict: 'asaas_payment_id' },
  );
}
