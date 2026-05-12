// src/pages/api/auth/register.ts
// ============================================================
// Registration API – POST /api/auth/register
// ============================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { registerClinic, RegistrationSchema } from '@/services/registration.service';
import { ZodError } from 'zod';

// Rate limit: 5 registrations/hour per IP
const registrationAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRegistrationRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = registrationAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    registrationAttempts.set(ip, { count: 1, resetAt: now + 3_600_000 });
    return false;
  }
  entry.count++;
  return entry.count > 5;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]
    || req.socket.remoteAddress
    || 'unknown';

  if (checkRegistrationRateLimit(ip)) {
    return res.status(429).json({
      error: 'Muitas tentativas de cadastro. Tente novamente em 1 hora.',
    });
  }

  try {
    const input = RegistrationSchema.parse(req.body);
    const result = await registerClinic(input);

    return res.status(201).json({
      success:  true,
      clinicId: result.clinicId,
      userId:   result.userId,
      trial: {
        endsAt: result.trialEndsAt,
        days:   14,
      },
    });
  } catch (err) {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error:  'Dados inválidos',
        fields: err.flatten().fieldErrors,
      });
    }

    const message = err instanceof Error ? err.message : 'Erro interno';
    console.error('[register] error:', message);

    return res.status(500).json({ error: message });
  }
}
