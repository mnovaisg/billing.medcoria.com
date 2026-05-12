// src/services/n8n.service.ts
// ============================================================
// n8n Event Dispatcher
// Called by cron or webhook handler to fire events to n8n
// ============================================================

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

const N8N_WEBHOOK_URL   = process.env.N8N_WEBHOOK_URL!;
const N8N_WEBHOOK_SECRET = process.env.N8N_WEBHOOK_SECRET ?? '';

// ── Event types ───────────────────────────────────────────────
export const N8N_EVENTS = {
  NOVA_ASSINATURA:       'nova_assinatura',
  PAGAMENTO_APROVADO:    'pagamento_aprovado',
  PAGAMENTO_VENCIDO:     'pagamento_vencido',
  AVISO_INADIMPLENCIA:   'aviso_inadimplencia',
  CLINICA_BLOQUEADA:     'clinica_bloqueada',
  CLINICA_DESBLOQUEADA:  'clinica_desbloqueada',
  TRIAL_EXPIRADO:        'trial_expirado',
  ASSINATURA_EXPIRADA:   'assinatura_expirada',
} as const;

// ── Dispatcher ────────────────────────────────────────────────
export async function dispatchPendingN8nEvents(limit = 50): Promise<void> {
  const { data: events, error } = await supabase
    .from('n8n_events')
    .select('*')
    .eq('sent', false)
    .lt('retry_count', 5)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error || !events?.length) return;

  const results = await Promise.allSettled(
    events.map(event => dispatchEvent(event)),
  );

  results.forEach((result, i) => {
    const event = events[i];
    if (result.status === 'fulfilled') {
      supabase
        .from('n8n_events')
        .update({ sent: true, sent_at: new Date().toISOString(), error: null })
        .eq('id', event.id);
    } else {
      supabase
        .from('n8n_events')
        .update({ retry_count: event.retry_count + 1, error: result.reason?.message })
        .eq('id', event.id);
    }
  });
}

async function dispatchEvent(event: Record<string, unknown>): Promise<void> {
  const body = JSON.stringify({
    event_type:  event.event_type,
    clinic_id:   event.clinic_id,
    payload:     event.payload,
    event_id:    event.id,
    timestamp:   new Date().toISOString(),
  });

  const res = await fetch(N8N_WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-MedFlow-Secret': N8N_WEBHOOK_SECRET,
      'X-Event-Type': event.event_type as string,
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    throw new Error(`n8n responded with ${res.status}`);
  }
}

// ── API Route: POST /api/internal/dispatch-n8n ────────────────
// Called by Vercel Cron (vercel.json crons)
import type { NextApiRequest, NextApiResponse } from 'next';

export async function dispatchN8nHandler(req: NextApiRequest, res: NextApiResponse) {
  // Verify cron secret
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    await dispatchPendingN8nEvents();
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[dispatch-n8n]', err);
    return res.status(500).json({ error: 'Dispatch failed' });
  }
}
