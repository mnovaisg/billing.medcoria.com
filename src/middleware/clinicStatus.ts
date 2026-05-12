// src/middleware/clinicStatus.ts
// ============================================================
// Clinic Status Middleware – Global access control
// Blocks clinic access based on subscription status
// ============================================================

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';

// Routes always accessible regardless of status
const ALWAYS_ALLOWED = [
  '/subscription',
  '/payment',
  '/blocked',
  '/support',
  '/login',
  '/register',
  '/onboarding',
  '/api/webhooks',
  '/api/auth',
  '/_next',
  '/favicon',
  '/public',
];

// Routes accessible with partial access (overdue 5+ days)
const PARTIAL_ALLOWED = [
  '/dashboard',          // read-only view
  '/subscription',
  '/payment',
  '/financial',
  '/support',
];

export async function clinicStatusMiddleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Skip for always-allowed routes and static files
  if (ALWAYS_ALLOWED.some(p => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const res = NextResponse.next();
  const supabase = createMiddlewareClient({ req, res });

  // Get session
  const { data: { session } } = await supabase.auth.getSession();

  if (!session) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  // Get user's clinic status
  const { data: user } = await supabase
    .from('users')
    .select('clinic_id, role')
    .eq('id', session.user.id)
    .maybeSingle();

  // Superadmin bypasses all blocks
  if (user?.role === 'superadmin') {
    return res;
  }

  if (!user?.clinic_id) {
    return NextResponse.redirect(new URL('/onboarding', req.url));
  }

  const { data: clinic } = await supabase
    .from('clinics')
    .select('status, block_reason, trial_ends_at')
    .eq('id', user.clinic_id)
    .maybeSingle();

  if (!clinic) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  // Status-based routing
  switch (clinic.status) {
    case 'active':
    case 'trial':
      return res; // full access

    case 'overdue':
      // Partial access only
      if (!PARTIAL_ALLOWED.some(p => pathname.startsWith(p))) {
        const url = new URL('/subscription', req.url);
        url.searchParams.set('status', 'overdue');
        return NextResponse.redirect(url);
      }
      return res;

    case 'blocked':
      // Redirect to blocked page with context
      const blockedUrl = new URL('/blocked', req.url);
      blockedUrl.searchParams.set('reason', clinic.block_reason ?? 'inadimplencia');
      return NextResponse.redirect(blockedUrl);

    case 'cancelled':
      return NextResponse.redirect(new URL('/subscription?status=cancelled', req.url));

    default:
      return res;
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|public).*)',
  ],
};
