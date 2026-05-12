// src/pages/register.tsx
// ============================================================
// Public Clinic Registration Page
// ============================================================

import { useState } from 'react';
import { useRouter } from 'next/router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { RegistrationSchema, type RegistrationInput } from '@/services/registration.service';
import { formatCNPJ, formatPhone } from '@/utils/formatters';

const PLANS = [
  {
    id: '', // filled from DB
    name: 'Starter',
    price: 197,
    description: 'Para clínicas pequenas',
    features: ['Agendamento', 'Prontuário básico', 'Até 2 médicos', 'Suporte por email'],
    highlight: false,
  },
  {
    name: 'Professional',
    price: 397,
    description: 'Para clínicas em crescimento',
    features: ['Tudo do Starter', 'Financeiro', 'Relatórios', 'WhatsApp', 'Até 10 médicos', 'Suporte prioritário'],
    highlight: true,
  },
  {
    name: 'Enterprise',
    price: 897,
    description: 'Para grupos e redes',
    features: ['Tudo do Professional', 'Usuários ilimitados', 'Médicos ilimitados', 'API Access', 'Domínio personalizado', 'Suporte dedicado'],
    highlight: false,
  },
];

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<'plan' | 'form' | 'success'>('plan');
  const [selectedPlan, setSelectedPlan] = useState<typeof PLANS[0] | null>(null);
  const [planDbId, setPlanDbId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    watch,
  } = useForm<RegistrationInput>({
    resolver: zodResolver(RegistrationSchema),
    defaultValues: { billingType: 'PIX' },
  });

  // Fetch plan IDs from DB on mount
  // (simplified: in production, SSR via getServerSideProps)

  const onSelectPlan = async (plan: typeof PLANS[0]) => {
    // Fetch plan ID from API
    const res = await fetch(`/api/plans?name=${plan.name}`);
    const data = await res.json();
    setSelectedPlan(plan);
    setPlanDbId(data.id);
    setValue('planId', data.id);
    setStep('form');
  };

  const onSubmit = async (data: RegistrationInput) => {
    setIsSubmitting(true);
    setServerError('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Erro ao cadastrar');
      setStep('success');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Erro ao cadastrar');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="register-page">
      {/* Inline CSS for self-contained page */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');

        * { box-sizing: border-box; margin: 0; padding: 0; }

        .register-page {
          min-height: 100vh;
          background: #040B14;
          background-image:
            radial-gradient(ellipse at 20% 20%, rgba(0,180,255,0.06) 0%, transparent 60%),
            radial-gradient(ellipse at 80% 80%, rgba(0,255,150,0.04) 0%, transparent 60%);
          font-family: 'Sora', sans-serif;
          color: #E8F0FE;
          padding: 40px 20px;
        }

        .header {
          text-align: center;
          margin-bottom: 60px;
        }

        .logo {
          font-size: 28px;
          font-weight: 800;
          letter-spacing: -1px;
          color: #00B4FF;
          margin-bottom: 12px;
        }

        .logo span { color: #00FF96; }

        .header-subtitle {
          color: rgba(232,240,254,0.5);
          font-size: 15px;
        }

        /* ── Plan selection ──────────────────── */
        .plans-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 24px;
          max-width: 960px;
          margin: 0 auto;
        }

        .plan-card {
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 20px;
          padding: 36px 28px;
          cursor: pointer;
          transition: all 0.25s ease;
          position: relative;
          overflow: hidden;
        }

        .plan-card:hover {
          border-color: rgba(0,180,255,0.4);
          background: rgba(0,180,255,0.05);
          transform: translateY(-4px);
        }

        .plan-card.highlight {
          border-color: rgba(0,180,255,0.5);
          background: rgba(0,180,255,0.07);
        }

        .plan-badge {
          position: absolute;
          top: 16px;
          right: 16px;
          background: linear-gradient(135deg, #00B4FF, #00FF96);
          color: #040B14;
          font-size: 11px;
          font-weight: 700;
          padding: 4px 12px;
          border-radius: 100px;
          letter-spacing: 0.5px;
        }

        .plan-name {
          font-size: 22px;
          font-weight: 700;
          margin-bottom: 4px;
        }

        .plan-desc { color: rgba(232,240,254,0.5); font-size: 14px; margin-bottom: 24px; }

        .plan-price {
          display: flex;
          align-items: baseline;
          gap: 4px;
          margin-bottom: 28px;
        }

        .plan-price .currency { font-size: 16px; color: rgba(232,240,254,0.6); margin-top: 4px; }
        .plan-price .amount { font-size: 42px; font-weight: 800; color: #00B4FF; line-height: 1; }
        .plan-price .period { font-size: 14px; color: rgba(232,240,254,0.4); }

        .plan-features { list-style: none; display: flex; flex-direction: column; gap: 10px; }

        .plan-features li {
          font-size: 14px;
          color: rgba(232,240,254,0.7);
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .plan-features li::before {
          content: '✓';
          color: #00FF96;
          font-weight: 700;
          flex-shrink: 0;
        }

        .plan-cta {
          margin-top: 28px;
          width: 100%;
          padding: 14px;
          background: linear-gradient(135deg, #00B4FF, #0088CC);
          border: none;
          border-radius: 12px;
          color: white;
          font-family: 'Sora', sans-serif;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: opacity 0.2s;
        }

        .plan-cta:hover { opacity: 0.85; }

        /* ── Form ────────────────────────────── */
        .form-container {
          max-width: 580px;
          margin: 0 auto;
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 24px;
          padding: 48px 40px;
        }

        .form-title {
          font-size: 26px;
          font-weight: 700;
          margin-bottom: 8px;
        }

        .form-subtitle {
          color: rgba(232,240,254,0.5);
          font-size: 14px;
          margin-bottom: 36px;
        }

        .selected-plan-pill {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(0,180,255,0.1);
          border: 1px solid rgba(0,180,255,0.3);
          border-radius: 100px;
          padding: 6px 16px;
          font-size: 13px;
          color: #00B4FF;
          margin-bottom: 32px;
          cursor: pointer;
        }

        .form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
        }

        .form-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .form-field.full { grid-column: 1 / -1; }

        .form-field label {
          font-size: 13px;
          font-weight: 500;
          color: rgba(232,240,254,0.6);
          letter-spacing: 0.3px;
        }

        .form-field input, .form-field select {
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 10px;
          padding: 12px 14px;
          color: #E8F0FE;
          font-family: 'Sora', sans-serif;
          font-size: 14px;
          transition: border-color 0.2s;
          outline: none;
          -webkit-appearance: none;
        }

        .form-field input:focus, .form-field select:focus {
          border-color: rgba(0,180,255,0.5);
          background: rgba(0,180,255,0.05);
        }

        .form-field input.error { border-color: rgba(255,80,80,0.6); }

        .field-error {
          font-size: 12px;
          color: #FF6060;
          margin-top: 2px;
        }

        .billing-options {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
          grid-column: 1 / -1;
        }

        .billing-option {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          padding: 14px 10px;
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 12px;
          cursor: pointer;
          transition: all 0.2s;
          font-size: 13px;
          color: rgba(232,240,254,0.6);
        }

        .billing-option.active {
          border-color: #00B4FF;
          background: rgba(0,180,255,0.1);
          color: #00B4FF;
        }

        .billing-option .icon { font-size: 22px; }

        .submit-btn {
          margin-top: 32px;
          width: 100%;
          padding: 16px;
          background: linear-gradient(135deg, #00B4FF, #00FF96);
          border: none;
          border-radius: 14px;
          color: #040B14;
          font-family: 'Sora', sans-serif;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
          transition: opacity 0.2s, transform 0.2s;
        }

        .submit-btn:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); }
        .submit-btn:disabled { opacity: 0.5; cursor: not-allowed; }

        .server-error {
          margin-top: 16px;
          padding: 12px 16px;
          background: rgba(255,80,80,0.1);
          border: 1px solid rgba(255,80,80,0.3);
          border-radius: 10px;
          font-size: 14px;
          color: #FF8080;
          text-align: center;
        }

        .trial-banner {
          margin-top: 20px;
          text-align: center;
          font-size: 13px;
          color: rgba(232,240,254,0.4);
        }

        .trial-banner strong { color: #00FF96; }

        /* ── Success ────────────────────────────── */
        .success-container {
          max-width: 480px;
          margin: 80px auto;
          text-align: center;
        }

        .success-icon {
          width: 80px;
          height: 80px;
          background: linear-gradient(135deg, #00B4FF, #00FF96);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 36px;
          margin: 0 auto 28px;
        }

        .success-title {
          font-size: 30px;
          font-weight: 800;
          margin-bottom: 12px;
        }

        .success-subtitle {
          color: rgba(232,240,254,0.5);
          font-size: 16px;
          line-height: 1.6;
          margin-bottom: 36px;
        }

        .success-btn {
          padding: 16px 48px;
          background: linear-gradient(135deg, #00B4FF, #00FF96);
          border: none;
          border-radius: 14px;
          color: #040B14;
          font-family: 'Sora', sans-serif;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
        }

        .step-indicator {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-bottom: 40px;
        }

        .step { width: 32px; height: 4px; border-radius: 2px; background: rgba(255,255,255,0.1); }
        .step.active { background: #00B4FF; }
        .step.done { background: #00FF96; }

        @media (max-width: 600px) {
          .form-container { padding: 32px 24px; }
          .form-grid { grid-template-columns: 1fr; }
          .billing-options { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="header">
        <div className="logo">Med<span>Flow</span></div>
        <div className="header-subtitle">Gestão clínica inteligente · 14 dias grátis</div>
      </div>

      {/* Step indicator */}
      <div className="step-indicator">
        <div className={`step ${step === 'plan' ? 'active' : step !== 'plan' ? 'done' : ''}`} />
        <div className={`step ${step === 'form' ? 'active' : step === 'success' ? 'done' : ''}`} />
        <div className={`step ${step === 'success' ? 'active' : ''}`} />
      </div>

      {/* ── Plan selection ── */}
      {step === 'plan' && (
        <div className="plans-grid">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`plan-card ${plan.highlight ? 'highlight' : ''}`}
              onClick={() => onSelectPlan(plan)}
            >
              {plan.highlight && <div className="plan-badge">MAIS POPULAR</div>}
              <div className="plan-name">{plan.name}</div>
              <div className="plan-desc">{plan.description}</div>
              <div className="plan-price">
                <span className="currency">R$</span>
                <span className="amount">{plan.price}</span>
                <span className="period">/mês</span>
              </div>
              <ul className="plan-features">
                {plan.features.map(f => <li key={f}>{f}</li>)}
              </ul>
              <button className="plan-cta">Começar agora →</button>
            </div>
          ))}
        </div>
      )}

      {/* ── Registration form ── */}
      {step === 'form' && (
        <div className="form-container">
          <div
            className="selected-plan-pill"
            onClick={() => setStep('plan')}
          >
            ← {selectedPlan?.name} · R$ {selectedPlan?.price}/mês
          </div>

          <div className="form-title">Criar sua conta</div>
          <div className="form-subtitle">Preencha os dados da clínica para começar</div>

          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="form-grid">
              <div className="form-field full">
                <label>Nome da clínica *</label>
                <input
                  {...register('clinicName')}
                  placeholder="Clínica Santa Maria"
                  className={errors.clinicName ? 'error' : ''}
                />
                {errors.clinicName && <span className="field-error">{errors.clinicName.message}</span>}
              </div>

              <div className="form-field full">
                <label>Nome do responsável *</label>
                <input
                  {...register('responsible')}
                  placeholder="Dr. João Silva"
                  className={errors.responsible ? 'error' : ''}
                />
                {errors.responsible && <span className="field-error">{errors.responsible.message}</span>}
              </div>

              <div className="form-field">
                <label>Email *</label>
                <input
                  {...register('email')}
                  type="email"
                  placeholder="contato@clinica.com"
                  className={errors.email ? 'error' : ''}
                />
                {errors.email && <span className="field-error">{errors.email.message}</span>}
              </div>

              <div className="form-field">
                <label>Telefone/WhatsApp *</label>
                <input
                  {...register('phone')}
                  placeholder="(21) 99999-9999"
                  className={errors.phone ? 'error' : ''}
                />
                {errors.phone && <span className="field-error">{errors.phone.message}</span>}
              </div>

              <div className="form-field full">
                <label>CNPJ *</label>
                <input
                  {...register('cnpj')}
                  placeholder="00000000000000"
                  maxLength={14}
                  className={errors.cnpj ? 'error' : ''}
                />
                {errors.cnpj && <span className="field-error">{errors.cnpj.message}</span>}
              </div>

              <div className="form-field full">
                <label>Senha *</label>
                <input
                  {...register('password')}
                  type="password"
                  placeholder="Mínimo 8 caracteres"
                  className={errors.password ? 'error' : ''}
                />
                {errors.password && <span className="field-error">{errors.password.message}</span>}
              </div>

              {/* Billing type */}
              <div className="form-field full">
                <label>Forma de pagamento</label>
                <div className="billing-options">
                  {(['PIX', 'BOLETO', 'CREDIT_CARD'] as const).map((type) => {
                    const icons: Record<string, string> = { PIX: '⚡', BOLETO: '📄', CREDIT_CARD: '💳' };
                    const labels: Record<string, string> = { PIX: 'PIX', BOLETO: 'Boleto', CREDIT_CARD: 'Cartão' };
                    const current = watch('billingType');
                    return (
                      <div
                        key={type}
                        className={`billing-option ${current === type ? 'active' : ''}`}
                        onClick={() => setValue('billingType', type)}
                      >
                        <span className="icon">{icons[type]}</span>
                        {labels[type]}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <button type="submit" className="submit-btn" disabled={isSubmitting}>
              {isSubmitting ? 'Criando sua conta...' : 'Criar conta gratuita →'}
            </button>

            {serverError && <div className="server-error">{serverError}</div>}

            <div className="trial-banner">
              <strong>14 dias grátis</strong> · Sem cartão de crédito agora · Cancele quando quiser
            </div>
          </form>
        </div>
      )}

      {/* ── Success ── */}
      {step === 'success' && (
        <div className="success-container">
          <div className="success-icon">✓</div>
          <div className="success-title">Conta criada!</div>
          <div className="success-subtitle">
            Sua clínica foi configurada com sucesso.<br />
            Você tem <strong style={{ color: '#00FF96' }}>14 dias grátis</strong> para explorar todas as funcionalidades.
          </div>
          <button className="success-btn" onClick={() => router.push('/login')}>
            Acessar o sistema →
          </button>
        </div>
      )}
    </div>
  );
}
