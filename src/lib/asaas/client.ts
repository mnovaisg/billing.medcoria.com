// src/lib/asaas/client.ts
// ============================================================
// Asaas SDK – HTTP Client
// ============================================================

const ASAAS_BASE_URL =
  process.env.ASAAS_ENVIRONMENT === 'production'
    ? 'https://api.asaas.com/v3'
    : 'https://sandbox.asaas.com/api/v3';

const ASAAS_API_KEY = process.env.ASAAS_API_KEY!;

export class AsaasError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errors?: unknown[],
    public rawResponse?: unknown,
  ) {
    super(message);
    this.name = 'AsaasError';
  }
}

async function asaasRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  idempotencyKey?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'access_token': ASAAS_API_KEY,
    'Content-Type': 'application/json',
    'User-Agent': 'MedFlow-SaaS/1.0',
  };

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const res = await fetch(`${ASAAS_BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new AsaasError(
      `Asaas API error ${res.status}: ${JSON.stringify(data)}`,
      res.status,
      (data as { errors?: unknown[] }).errors,
      data,
    );
  }

  return data as T;
}

export const asaas = {
  get:    <T>(path: string) => asaasRequest<T>('GET', path),
  post:   <T>(path: string, body: unknown, idempotencyKey?: string) =>
    asaasRequest<T>('POST', path, body, idempotencyKey),
  put:    <T>(path: string, body: unknown) => asaasRequest<T>('PUT', path, body),
  delete: <T>(path: string) => asaasRequest<T>('DELETE', path),
};
