// src/pages/api/admin/metrics.ts
// ============================================================
// Admin Financial Metrics API – MRR, ARR, churn, etc.
// ============================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { format, subMonths, startOfMonth, endOfMonth } from 'date-fns';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end();

  // TODO: validate superadmin JWT
  // const user = await validateSuperAdmin(req);

  try {
    const now = new Date();
    const thisMonthStart = startOfMonth(now);
    const thisMonthEnd   = endOfMonth(now);
    const lastMonthStart = startOfMonth(subMonths(now, 1));
    const lastMonthEnd   = endOfMonth(subMonths(now, 1));

    // ── Total clinics by status ───────────────────────────────
    const { data: clinicsData } = await supabase
      .from('clinics')
      .select('status');

    const clinicsByStatus = (clinicsData ?? []).reduce<Record<string, number>>((acc, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {});

    // ── Active subscriptions MRR ──────────────────────────────
    const { data: activeSubs } = await supabase
      .from('subscriptions')
      .select('value, cycle, plan_id, plans(name)')
      .eq('status', 'active');

    const mrr = (activeSubs ?? []).reduce((sum, sub) => {
      let monthly = sub.value;
      if (sub.cycle === 'YEARLY')       monthly = sub.value / 12;
      if (sub.cycle === 'QUARTERLY')    monthly = sub.value / 3;
      if (sub.cycle === 'SEMIANNUALLY') monthly = sub.value / 6;
      return sum + monthly;
    }, 0);

    // ── Monthly revenue (payments received this month) ────────
    const { data: thisMonthPayments } = await supabase
      .from('payments')
      .select('value, net_value')
      .in('status', ['RECEIVED', 'CONFIRMED'])
      .gte('payment_date', format(thisMonthStart, 'yyyy-MM-dd'))
      .lte('payment_date', format(thisMonthEnd, 'yyyy-MM-dd'));

    const monthlyRevenue     = (thisMonthPayments ?? []).reduce((s, p) => s + p.value, 0);
    const monthlyNetRevenue  = (thisMonthPayments ?? []).reduce((s, p) => s + (p.net_value ?? 0), 0);

    // ── Last month revenue ────────────────────────────────────
    const { data: lastMonthPayments } = await supabase
      .from('payments')
      .select('value')
      .in('status', ['RECEIVED', 'CONFIRMED'])
      .gte('payment_date', format(lastMonthStart, 'yyyy-MM-dd'))
      .lte('payment_date', format(lastMonthEnd, 'yyyy-MM-dd'));

    const lastMonthRevenue = (lastMonthPayments ?? []).reduce((s, p) => s + p.value, 0);

    // ── Overdue amount ────────────────────────────────────────
    const { data: overduePayments } = await supabase
      .from('payments')
      .select('value')
      .eq('status', 'OVERDUE');

    const overdueTotal = (overduePayments ?? []).reduce((s, p) => s + p.value, 0);

    // ── Revenue by plan ───────────────────────────────────────
    const { data: planRevenue } = await supabase
      .from('payments')
      .select('value, subscriptions(plans(name))')
      .in('status', ['RECEIVED', 'CONFIRMED'])
      .gte('payment_date', format(thisMonthStart, 'yyyy-MM-dd'));

    const revenueByPlan: Record<string, number> = {};
    (planRevenue ?? []).forEach((p: any) => {
      const planName = p.subscriptions?.plans?.name ?? 'Unknown';
      revenueByPlan[planName] = (revenueByPlan[planName] || 0) + p.value;
    });

    // ── Monthly revenue trend (last 6 months) ─────────────────
    const trend = [];
    for (let i = 5; i >= 0; i--) {
      const month = subMonths(now, i);
      const start = format(startOfMonth(month), 'yyyy-MM-dd');
      const end   = format(endOfMonth(month), 'yyyy-MM-dd');
      const { data } = await supabase
        .from('payments')
        .select('value')
        .in('status', ['RECEIVED', 'CONFIRMED'])
        .gte('payment_date', start)
        .lte('payment_date', end);
      trend.push({
        month:   format(month, 'MMM/yy'),
        revenue: (data ?? []).reduce((s, p) => s + p.value, 0),
      });
    }

    // ── Churn (cancelled this month) ─────────────────────────
    const { count: churnCount } = await supabase
      .from('subscriptions')
      .select('id', { count: 'exact' })
      .eq('status', 'cancelled')
      .gte('cancelled_at', thisMonthStart.toISOString());

    const totalActive = clinicsByStatus['active'] || 0;
    const churnRate   = totalActive > 0 ? ((churnCount ?? 0) / totalActive) * 100 : 0;

    return res.status(200).json({
      // Top-level KPIs
      mrr:              Math.round(mrr * 100) / 100,
      arr:              Math.round(mrr * 12 * 100) / 100,
      monthlyRevenue:   Math.round(monthlyRevenue * 100) / 100,
      monthlyNetRevenue: Math.round(monthlyNetRevenue * 100) / 100,
      lastMonthRevenue: Math.round(lastMonthRevenue * 100) / 100,
      revenueGrowth:    lastMonthRevenue > 0
        ? Math.round(((monthlyRevenue - lastMonthRevenue) / lastMonthRevenue) * 10000) / 100
        : 0,
      overdueTotal:     Math.round(overdueTotal * 100) / 100,

      // Clinics
      clinics: {
        total:     (clinicsData ?? []).length,
        active:    clinicsByStatus['active']    || 0,
        trial:     clinicsByStatus['trial']     || 0,
        overdue:   clinicsByStatus['overdue']   || 0,
        blocked:   clinicsByStatus['blocked']   || 0,
        cancelled: clinicsByStatus['cancelled'] || 0,
      },

      // Churn
      churn: {
        count:      churnCount ?? 0,
        rate:       Math.round(churnRate * 100) / 100,
      },

      // Breakdown
      revenueByPlan,
      trend,

      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[admin/metrics]', err);
    return res.status(500).json({ error: 'Erro ao carregar métricas' });
  }
}
