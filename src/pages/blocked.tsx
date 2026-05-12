// src/pages/blocked.tsx
// ============================================================
// Blocked Page – Shown when clinic has payment issues
// ============================================================

import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

export default function BlockedPage() {
  const router = useRouter();
  const { reason } = router.query;
  const [paymentUrl, setPaymentUrl] = useState<string>('');
  const [clinicName, setClinicName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      );
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.push('/login'); return; }

      const { data: user } = await supabase
        .from('users')
        .select('clinic_id, clinics(name)')
        .eq('id', session.user.id)
        .maybeSingle();

      if (user?.clinic_id) {
        setClinicName((user.clinics as any)?.name ?? '');

        // Get latest overdue payment with invoice
        const { data: payment } = await supabase
          .from('payments')
          .select('invoice_url, pix_copy_paste, value, due_date')
          .eq('clinic_id', user.clinic_id)
          .eq('status', 'OVERDUE')
          .order('due_date', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (payment?.invoice_url) setPaymentUrl(payment.invoice_url);
      }
      setLoading(false);
    };
    load();
  }, []);

  const isOverdue    = reason === 'inadimplencia';
  const isTrialEnd   = reason === 'trial';
  const isCancelled  = reason === 'cancelled';

  return (
    <div style={{
      minHeight: '100vh',
      background: '#040B14',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 20px',
      fontFamily: "'Sora', sans-serif",
      color: '#E8F0FE',
    }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;600;700;800&display=swap');`}</style>

      <div style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}>
        {/* Icon */}
        <div style={{
          width: 90,
          height: 90,
          margin: '0 auto 32px',
          borderRadius: '50%',
          background: isOverdue
            ? 'rgba(255,60,60,0.15)'
            : isTrialEnd
              ? 'rgba(255,180,0,0.15)'
              : 'rgba(120,120,120,0.15)',
          border: `2px solid ${isOverdue ? 'rgba(255,60,60,0.4)' : isTrialEnd ? 'rgba(255,180,0,0.4)' : 'rgba(120,120,120,0.3)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 40,
        }}>
          {isOverdue ? '🔒' : isTrialEnd ? '⏰' : '❌'}
        </div>

        {/* Title */}
        <h1 style={{ fontSize: 28, fontWeight: 800, marginBottom: 12, lineHeight: 1.2 }}>
          {isOverdue    && 'Acesso suspenso por inadimplência'}
          {isTrialEnd   && 'Seu período de trial expirou'}
          {isCancelled  && 'Assinatura cancelada'}
          {!isOverdue && !isTrialEnd && !isCancelled && 'Acesso temporariamente suspenso'}
        </h1>

        {/* Subtitle */}
        <p style={{ color: 'rgba(232,240,254,0.5)', fontSize: 15, lineHeight: 1.7, marginBottom: 40 }}>
          {isOverdue && (
            <>
              {clinicName && <><strong style={{ color: '#E8F0FE' }}>{clinicName}</strong> · </>}
              Regularize sua assinatura para restaurar o acesso completo ao sistema.
              O desbloqueio é automático após a confirmação do pagamento.
            </>
          )}
          {isTrialEnd && 'Escolha um plano para continuar usando o MedFlow sem interrupção.'}
          {isCancelled && 'Sua assinatura foi cancelada. Reative quando quiser.'}
        </p>

        {/* Action buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 32 }}>
          {paymentUrl && (
            <a
              href={paymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: '16px 32px',
                background: 'linear-gradient(135deg, #00B4FF, #00FF96)',
                borderRadius: 14,
                color: '#040B14',
                fontWeight: 700,
                fontSize: 16,
                textDecoration: 'none',
                display: 'block',
              }}
            >
              💳 Pagar fatura em aberto
            </a>
          )}

          <a
            href="/subscription"
            style={{
              padding: '14px 32px',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 14,
              color: '#E8F0FE',
              fontWeight: 600,
              fontSize: 15,
              textDecoration: 'none',
              display: 'block',
            }}
          >
            📋 Ver minha assinatura
          </a>

          <a
            href="https://wa.me/5521999999999?text=Preciso+de+ajuda+com+minha+assinatura+MedFlow"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              padding: '14px 32px',
              background: 'rgba(0,200,100,0.1)',
              border: '1px solid rgba(0,200,100,0.3)',
              borderRadius: 14,
              color: '#00C864',
              fontWeight: 600,
              fontSize: 15,
              textDecoration: 'none',
              display: 'block',
            }}
          >
            💬 Falar com o suporte
          </a>
        </div>

        {/* Auto-unblock notice */}
        {isOverdue && (
          <div style={{
            padding: '16px 20px',
            background: 'rgba(0,180,255,0.06)',
            border: '1px solid rgba(0,180,255,0.2)',
            borderRadius: 12,
            fontSize: 13,
            color: 'rgba(232,240,254,0.5)',
            lineHeight: 1.6,
          }}>
            ⚡ O desbloqueio é <strong style={{ color: '#00B4FF' }}>automático e imediato</strong> após a confirmação do pagamento, sem necessidade de contato com o suporte.
          </div>
        )}
      </div>
    </div>
  );
}
