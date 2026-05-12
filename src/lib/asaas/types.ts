// src/lib/asaas/types.ts
// ============================================================
// Asaas SDK – TypeScript Types
// ============================================================

export type AsaasBillingType = 'PIX' | 'BOLETO' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'UNDEFINED';
export type AsaasCycle      = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'YEARLY';
export type AsaasPaymentStatus =
  | 'PENDING' | 'RECEIVED' | 'CONFIRMED' | 'OVERDUE'
  | 'REFUNDED' | 'REFUND_REQUESTED' | 'CHARGEBACK_DISPUTE'
  | 'CHARGEBACK_REQUESTED' | 'AWAITING_CHARGEBACK_REVERSAL'
  | 'DUNNING_REQUESTED' | 'DUNNING_RECEIVED'
  | 'AWAITING_RISK_ANALYSIS' | 'DELETED';

// ── Customer ──────────────────────────────────────────────────
export interface AsaasCustomerCreate {
  name: string;
  email: string;
  mobilePhone?: string;
  cpfCnpj: string;
  address?: string;
  addressNumber?: string;
  complement?: string;
  province?: string;
  postalCode?: string;
  externalReference?: string;
  notificationDisabled?: boolean;
  additionalEmails?: string;
  municipalInscription?: string;
  stateInscription?: string;
  observations?: string;
  groupName?: string;
  company?: string;
}

export interface AsaasCustomer extends AsaasCustomerCreate {
  id: string;
  dateCreated: string;
  deleted: boolean;
  object: string;
}

// ── Subscription ──────────────────────────────────────────────
export interface AsaasSubscriptionCreate {
  customer: string;          // asaas customer id
  billingType: AsaasBillingType;
  value: number;
  nextDueDate: string;       // YYYY-MM-DD
  cycle: AsaasCycle;
  description?: string;
  externalReference?: string;
  discount?: {
    value: number;
    dueDateLimitDays?: number;
    type?: 'FIXED' | 'PERCENTAGE';
  };
  interest?: { value: number };
  fine?: { value: number };
  endDate?: string;
  maxPayments?: number;
  updatePendingPaymentsOnChange?: boolean;
}

export interface AsaasSubscription extends AsaasSubscriptionCreate {
  id: string;
  status: 'ACTIVE' | 'INACTIVE' | 'EXPIRED';
  dateCreated: string;
  object: string;
  deleted: boolean;
  paymentLink?: string;
}

// ── Payment ───────────────────────────────────────────────────
export interface AsaasPaymentCreate {
  customer: string;
  billingType: AsaasBillingType;
  value: number;
  dueDate: string;
  description?: string;
  externalReference?: string;
  installmentCount?: number;
  installmentValue?: number;
  discount?: { value: number; dueDateLimitDays?: number; type?: 'FIXED' | 'PERCENTAGE' };
  interest?: { value: number };
  fine?: { value: number };
  postalService?: boolean;
  creditCard?: AsaasCreditCard;
  creditCardHolderInfo?: AsaasCreditCardHolder;
  creditCardToken?: string;
  remoteIp?: string;
}

export interface AsaasPayment {
  id: string;
  dateCreated: string;
  customer: string;
  subscription?: string;
  installment?: string;
  paymentLink?: string;
  dueDate: string;
  value: number;
  netValue: number;
  billingType: AsaasBillingType;
  status: AsaasPaymentStatus;
  description?: string;
  externalReference?: string;
  invoiceUrl?: string;
  bankSlipUrl?: string;
  invoiceNumber?: string;
  pixQrCodeId?: string;
  pixQrCode?: string;
  pixCopiaECola?: string;
  nossoNumero?: string;
  transactionReceiptUrl?: string;
  object: string;
}

export interface AsaasCreditCard {
  holderName: string;
  number: string;
  expiryMonth: string;
  expiryYear: string;
  ccv: string;
}

export interface AsaasCreditCardHolder {
  name: string;
  email: string;
  cpfCnpj: string;
  postalCode: string;
  addressNumber: string;
  addressComplement?: string;
  phone?: string;
  mobilePhone?: string;
}

// ── Webhook ───────────────────────────────────────────────────
export type AsaasWebhookEvent =
  | 'PAYMENT_CREATED'
  | 'PAYMENT_UPDATED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_OVERDUE'
  | 'PAYMENT_DELETED'
  | 'PAYMENT_RESTORED'
  | 'PAYMENT_REFUNDED'
  | 'PAYMENT_CHARGEBACK_DISPUTE'
  | 'PAYMENT_CHARGEBACK_REQUESTED'
  | 'PAYMENT_DUNNING_RECEIVED'
  | 'PAYMENT_DUNNING_REQUESTED'
  | 'SUBSCRIPTION_CREATED'
  | 'SUBSCRIPTION_UPDATED'
  | 'SUBSCRIPTION_EXPIRED'
  | 'SUBSCRIPTION_DELETED';

export interface AsaasWebhookPayload {
  id: string;
  event: AsaasWebhookEvent;
  dateCreated: string;
  payment?: AsaasPayment;
  subscription?: AsaasSubscription;
}

// ── List response wrapper ─────────────────────────────────────
export interface AsaasListResponse<T> {
  object: 'list';
  hasMore: boolean;
  totalCount: number;
  limit: number;
  offset: number;
  data: T[];
}
