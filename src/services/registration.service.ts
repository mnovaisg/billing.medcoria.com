// src/services/registration.service.ts
// ============================================================
// Registration Service – Orchestrates clinic signup (steps 1-6)
// ============================================================

import { createClient } from '@supabase/supabase-js';
import { AsaasCustomers, AsaasSubscriptions } from '@/lib/asaas';
import { z } from 'zod';
import { format, addDays } from 'date-fns';

// ── Zod schema ────────────────────────────────────────────────
export const RegistrationSchema = z.object({
  clinicName:   z.string().min(3, 'Nome deve ter no mínimo 3 caracteres'),
  responsible:  z.string().min(3, 'Nome do responsável obrigatório'),
  email:        z.email('Email inválido'),
  phone:        z.string().min(10, 'Telefone inválido').max(15),
  cnpj:         z.string().regex(/^\d{14}$/, 'CNPJ deve ter 14 dígitos (somente números)'),
  password:     z.string().min(8, 'Senha mínima: 8 caracteres'),
  planId:       z.string().uuid('Plano inválido'),
  billingType:  z.enum(['PIX', 'BOLETO', 'CREDIT_CARD']).default('PIX'),
});

export type RegistrationInput = z.infer<typeof RegistrationSchema>;

// ── Service ───────────────────────────────────────────────────
export async function registerClinic(input: RegistrationInput) {
  // Uses service role to bypass RLS during registration
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  const idempotencyKey = `reg-${input.cnpj}-${input.planId}`;

  // ── 1. Fetch plan ──────────────────────────────────────────
  const { data: plan, error: planErr } = await supabase
    .from('plans')
    .select('*')
    .eq('id', input.planId)
    .eq('active', true)
    .single();

  if (planErr || !plan) throw new Error('Plano não encontrado ou inativo');

  // ── 2. Create auth user ────────────────────────────────────
  const { data: authData, error: authErr } = await supabase.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true, // auto-confirm for SaaS flow
    user_metadata: { name: input.responsible, role: 'admin' },
  });

  if (authErr) {
    if (authErr.message.includes('already registered')) {
      throw new Error('Este email já possui uma conta. Faça login ou recupere sua senha.');
    }
    throw new Error(`Erro ao criar conta: ${authErr.message}`);
  }

  const authUser = authData.user!;

  try {
    // ── 3. Create clinic ───────────────────────────────────────
    const trialEndsAt = addDays(new Date(), 14);

    const { data: clinic, error: clinicErr } = await supabase
      .from('clinics')
      .insert({
        name:           input.clinicName,
        cnpj:           input.cnpj,
        email:          input.email,
        phone:          input.phone,
        plan_id:        input.planId,
        status:         'trial',
        trial_ends_at:  trialEndsAt.toISOString(),
      })
      .select()
      .single();

    if (clinicErr) throw new Error(`Erro ao criar clínica: ${clinicErr.message}`);

    // ── 4. Create admin user ───────────────────────────────────
    const { error: userErr } = await supabase.from('users').insert({
      id:         authUser.id,
      clinic_id:  clinic.id,
      name:       input.responsible,
      email:      input.email,
      role:       'admin',
    });

    if (userErr) throw new Error(`Erro ao criar usuário: ${userErr.message}`);

    // ── 5. Create Asaas customer ───────────────────────────────
    let asaasCustomer = await AsaasCustomers.findByCpfCnpj(input.cnpj);

    if (!asaasCustomer) {
      asaasCustomer = await AsaasCustomers.create({
        name:              input.clinicName,
        email:             input.email,
        cpfCnpj:           input.cnpj,
        mobilePhone:       input.phone,
        externalReference: clinic.id,
        company:           input.clinicName,
      });
    }

    // Save asaas_customer_id
    await supabase
      .from('clinics')
      .update({ asaas_customer_id: asaasCustomer.id })
      .eq('id', clinic.id);

    // ── 6. Create subscription (pending) ──────────────────────
    const { data: subscription } = await supabase
      .from('subscriptions')
      .insert({
        clinic_id:    clinic.id,
        plan_id:      input.planId,
        status:       'pending',
        billing_type: input.billingType,
        value:        plan.price,
        cycle:        'MONTHLY',
      })
      .select()
      .single();

    // ── 7. Create Asaas subscription ──────────────────────────
    // Starts after trial (14 days)
    const nextDueDate = format(trialEndsAt, 'yyyy-MM-dd');

    const asaasSubscription = await AsaasSubscriptions.create(
      {
        customer:          asaasCustomer.id,
        billingType:       input.billingType as 'PIX' | 'BOLETO' | 'CREDIT_CARD',
        value:             plan.price,
        nextDueDate,
        cycle:             'MONTHLY',
        description:       `MedFlow ${plan.name} – ${input.clinicName}`,
        externalReference: subscription!.id,
      },
      idempotencyKey,
    );

    // Update subscription with Asaas IDs
    await supabase
      .from('subscriptions')
      .update({
        asaas_subscription_id: asaasSubscription.id,
        status:                'active',
        next_due_date:         nextDueDate,
      })
      .eq('id', subscription!.id);

    // ── 8. Audit log ──────────────────────────────────────────
    await supabase.from('audit_logs').insert({
      clinic_id:  clinic.id,
      user_id:    authUser.id,
      action:     'CLINIC_REGISTERED',
      entity:     'clinics',
      entity_id:  clinic.id,
      new_data:   { clinic_name: input.clinicName, plan: plan.name },
    });

    // ── 9. Queue n8n event ─────────────────────────────────────
    await supabase.from('n8n_events').insert({
      event_type: 'nova_assinatura',
      clinic_id:  clinic.id,
      payload: {
        clinic_id:    clinic.id,
        clinic_name:  input.clinicName,
        plan_name:    plan.name,
        plan_price:   plan.price,
        billing_type: input.billingType,
        email:        input.email,
        trial_ends:   trialEndsAt.toISOString(),
      },
    });

    return {
      success:      true,
      clinicId:     clinic.id,
      userId:       authUser.id,
      trialEndsAt,
      asaasCustomerId:      asaasCustomer.id,
      asaasSubscriptionId:  asaasSubscription.id,
    };
  } catch (error) {
    // Rollback: delete auth user on any downstream failure
    await supabase.auth.admin.deleteUser(authUser.id).catch(() => {});
    throw error;
  }
}
