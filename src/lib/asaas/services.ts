// src/lib/asaas/services.ts
// ============================================================
// Asaas SDK – Domain Services
// ============================================================

import { asaas } from './client';
import type {
  AsaasCustomer,
  AsaasCustomerCreate,
  AsaasSubscription,
  AsaasSubscriptionCreate,
  AsaasPayment,
  AsaasPaymentCreate,
  AsaasListResponse,
} from './types';

// ── Customers ─────────────────────────────────────────────────
export const AsaasCustomers = {
  create: (data: AsaasCustomerCreate) =>
    asaas.post<AsaasCustomer>('/customers', data),

  get: (id: string) =>
    asaas.get<AsaasCustomer>(`/customers/${id}`),

  update: (id: string, data: Partial<AsaasCustomerCreate>) =>
    asaas.put<AsaasCustomer>(`/customers/${id}`, data),

  list: (params?: { cpfCnpj?: string; email?: string; name?: string }) => {
    const qs = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : '';
    return asaas.get<AsaasListResponse<AsaasCustomer>>(`/customers${qs}`);
  },

  findByCpfCnpj: async (cpfCnpj: string) => {
    const res = await AsaasCustomers.list({ cpfCnpj });
    return res.data[0] ?? null;
  },
};

// ── Subscriptions ─────────────────────────────────────────────
export const AsaasSubscriptions = {
  create: (data: AsaasSubscriptionCreate, idempotencyKey?: string) =>
    asaas.post<AsaasSubscription>('/subscriptions', data, idempotencyKey),

  get: (id: string) =>
    asaas.get<AsaasSubscription>(`/subscriptions/${id}`),

  update: (id: string, data: Partial<AsaasSubscriptionCreate>) =>
    asaas.put<AsaasSubscription>(`/subscriptions/${id}`, data),

  cancel: (id: string) =>
    asaas.delete<{ deleted: boolean }>(`/subscriptions/${id}`),

  listPayments: (id: string) =>
    asaas.get<AsaasListResponse<AsaasPayment>>(`/subscriptions/${id}/payments`),
};

// ── Payments ──────────────────────────────────────────────────
export const AsaasPayments = {
  create: (data: AsaasPaymentCreate, idempotencyKey?: string) =>
    asaas.post<AsaasPayment>('/payments', data, idempotencyKey),

  get: (id: string) =>
    asaas.get<AsaasPayment>(`/payments/${id}`),

  getPixQrCode: (id: string) =>
    asaas.get<{ encodedImage: string; payload: string; expirationDate: string }>(
      `/payments/${id}/pixQrCode`,
    ),

  getInvoiceUrl: (id: string) =>
    asaas.get<{ invoiceUrl: string }>(`/payments/${id}/invoiceUrl`),

  refund: (id: string, value?: number) =>
    asaas.post<AsaasPayment>(`/payments/${id}/refund`, { value }),

  delete: (id: string) =>
    asaas.delete<{ deleted: boolean }>(`/payments/${id}`),

  list: (params?: {
    customer?: string;
    subscription?: string;
    status?: string;
    billingType?: string;
    limit?: number;
    offset?: number;
  }) => {
    const qs = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : '';
    return asaas.get<AsaasListResponse<AsaasPayment>>(`/payments${qs}`);
  },
};
