// src/lib/asaas/index.ts
export * from './client';
export * from './types';
export * from './services';

// ── Webhook signature validator ────────────────────────────────
import crypto from 'crypto';

/**
 * Validates Asaas webhook authenticity via token header.
 * Asaas sends the raw access_token in the `asaas-access-token` header.
 * Compare with our stored webhook token (set in Asaas dashboard).
 */
export function validateAsaasWebhookSignature(
  receivedToken: string | null,
): boolean {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!expected || !receivedToken) return false;
  // Constant-time comparison to prevent timing attacks
  return crypto.timingSafeEqual(
    Buffer.from(receivedToken),
    Buffer.from(expected),
  );
}
