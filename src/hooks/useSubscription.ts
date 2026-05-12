// src/hooks/useSubscription.ts
// ============================================================
// useSubscription – React hook for clinic subscription state
// ============================================================

import { useEffect, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

export interface SubscriptionState {
  clinic: {
    id: string;
    name: string;
    status: string;
    trial_ends_at: string | null;
    asaas_customer_id: string | null;
  } | null;
  subscription: {
    id: string;
    status: string;
    billing_type: string;
    value: number;
    next_due_date: string | null;
    cycle: string;
    asaas_subscription_id: string | null;
  } | null;
  plan: {
    id: string;
    name: string;
    price: number;
    features: Record<string, boolean | string>;
  } | null;
  latestPayment: {
    id: string;
    status: string;
    value: number;
    due_date: string;
    invoice_url: string | null;
    pix_copy_paste: string | null;
    bank_slip_url: string | null;
  } | null;
  loading: boolean;
  error: string | null;
}

export function useSubscription(): SubscriptionState {
  const [state, setState] = useState<SubscriptionState>({
    clinic: null, subscription: null, plan: null, latestPayment: null,
    loading: true, error: null,
  });

  useEffect(() => {
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    const load = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('Não autenticado');

        const { data: user } = await supabase
          .from('users')
          .select('clinic_id')
          .eq('id', session.user.id)
          .maybeSingle();

        if (!user?.clinic_id) throw new Error('Clínica não encontrada');

        const [clinicRes, subRes, paymentRes] = await Promise.all([
          supabase
            .from('clinics')
            .select('id, name, status, trial_ends_at, asaas_customer_id, plan_id, plans(id, name, price, features)')
            .eq('id', user.clinic_id)
            .single(),
          supabase
            .from('subscriptions')
            .select('*')
            .eq('clinic_id', user.clinic_id)
            .neq('status', 'cancelled')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('payments')
            .select('id, status, value, due_date, invoice_url, pix_copy_paste, bank_slip_url')
            .eq('clinic_id', user.clinic_id)
            .order('due_date', { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        setState({
          clinic:         clinicRes.data as any,
          subscription:   subRes.data as any,
          plan:           (clinicRes.data as any)?.plans ?? null,
          latestPayment:  paymentRes.data as any,
          loading:        false,
          error:          null,
        });
      } catch (err) {
        setState(s => ({
          ...s,
          loading: false,
          error: err instanceof Error ? err.message : 'Erro ao carregar assinatura',
        }));
      }
    };

    load();
  }, []);

  return state;
}
