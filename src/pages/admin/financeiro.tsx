// src/pages/admin/financeiro.tsx
// ============================================================
// Admin Financial Dashboard – MRR, ARR, Churn, Inadimplência
// ============================================================

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Metrics {
  mrr: number;
  arr: number;
  monthlyRevenue: number;
  monthlyNetRevenue: number;
  lastMonthRevenue: number;
  revenueGrowth: number;
  overdueTotal: number;
  clinics: {
    total: number;
    active: number;
    trial: number;
    overdue: number;
    blocked: number;
    cancelled: number;
  };
  churn: { count: number; rate: number };
  revenueByPlan: Record<string, number>;
  trend: Array<{ month: string; revenue: number }>;
}

const fmt = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

export default function AdminFinanceiroPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/metrics')
      .then(r => r.json())
      .then(data => { setMetrics(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const maxTrend = metrics ? Math.max(...metrics.trend.map(t => t.revenue), 1) : 1;

  return (
    <div style={{
      minHeight: '100vh',
      background: '#040B14',
      padding: '32px',
      fontFamily: "'Sora', sans-serif",
      color: '#E8F0FE',
    }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;600;700;800&display=swap');`}</style>

      {/* Header */}
      <div style={{ marginBottom: 40 }}>
        <div style={{ fontSize: 12, color: 'rgba(232,240,254,0.4)', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 }}>
          Admin · Financeiro
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 800 }}>Dashboard Financeiro</h1>
        <div style={{ color: 'rgba(232,240,254,0.4)', fontSize: 14, marginTop: 4 }}>
          Atualizado em {format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 80, color: 'rgba(232,240,254,0.3)' }}>
          Carregando métricas...
        </div>
      ) : metrics ? (
        <>
          {/* ── Primary KPIs ── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
            <KpiCard
              label="MRR"
              value={fmt(metrics.mrr)}
              sub="Receita mensal recorrente"
              color="#00B4FF"
              icon="📈"
            />
            <KpiCard
              label="ARR"
              value={fmt(metrics.arr)}
              sub="Receita anual recorrente"
              color="#00FF96"
              icon="🎯"
            />
            <KpiCard
              label="Faturamento do Mês"
              value={fmt(metrics.monthlyRevenue)}
              sub={`Líquido: ${fmt(metrics.monthlyNetRevenue)}`}
              color="#A78BFA"
              icon="💰"
              badge={metrics.revenueGrowth >= 0
                ? `+${metrics.revenueGrowth}%`
                : `${metrics.revenueGrowth}%`}
              badgeColor={metrics.revenueGrowth >= 0 ? '#00FF96' : '#FF6060'}
            />
            <KpiCard
              label="Inadimplência"
              value={fmt(metrics.overdueTotal)}
              sub="Total em aberto"
              color="#FF6060"
              icon="⚠️"
            />
            <KpiCard
              label="Churn Rate"
              value={`${metrics.churn.rate}%`}
              sub={`${metrics.churn.count} cancelamentos`}
              color="#FBBF24"
              icon="📉"
            />
          </div>

          {/* ── Clinics status ── */}
          <div style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.07)',
            borderRadius: 20,
            padding: '28px 32px',
            marginBottom: 24,
          }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(232,240,254,0.5)', marginBottom: 24, textTransform: 'uppercase', letterSpacing: 1 }}>
              Clínicas
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 20 }}>
              {[
                { label: 'Total', value: metrics.clinics.total, color: '#E8F0FE' },
                { label: 'Ativas', value: metrics.clinics.active, color: '#00FF96' },
                { label: 'Trial', value: metrics.clinics.trial, color: '#00B4FF' },
                { label: 'Inadimplentes', value: metrics.clinics.overdue, color: '#FBBF24' },
                { label: 'Bloqueadas', value: metrics.clinics.blocked, color: '#FF6060' },
                { label: 'Canceladas', value: metrics.clinics.cancelled, color: '#6B7280' },
              ].map(item => (
                <div key={item.label} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 36, fontWeight: 800, color: item.color, lineHeight: 1 }}>
                    {item.value}
                  </div>
                  <div style={{ fontSize: 12, color: 'rgba(232,240,254,0.4)', marginTop: 6 }}>
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Revenue trend + plan breakdown ── */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 24 }}>
            {/* Trend chart */}
            <div style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.07)',
              borderRadius: 20,
              padding: '28px 32px',
            }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(232,240,254,0.5)', marginBottom: 24, textTransform: 'uppercase', letterSpacing: 1 }}>
                Faturamento · Últimos 6 meses
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 140 }}>
                {metrics.trend.map(item => {
                  const h = Math.max((item.revenue / maxTrend) * 120, 4);
                  return (
                    <div key={item.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 10, color: 'rgba(232,240,254,0.4)' }}>
                        {fmt(item.revenue).replace('R$\u00a0', '')}
                      </div>
                      <div style={{
                        width: '100%',
                        height: h,
                        background: 'linear-gradient(180deg, #00B4FF, rgba(0,180,255,0.3))',
                        borderRadius: '6px 6px 0 0',
                        transition: 'height 0.5s ease',
                      }} />
                      <div style={{ fontSize: 11, color: 'rgba(232,240,254,0.35)' }}>{item.month}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Plan breakdown */}
            <div style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.07)',
              borderRadius: 20,
              padding: '28px 28px',
            }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(232,240,254,0.5)', marginBottom: 24, textTransform: 'uppercase', letterSpacing: 1 }}>
                Receita por Plano
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {Object.entries(metrics.revenueByPlan).map(([plan, value]) => {
                  const max = Math.max(...Object.values(metrics.revenueByPlan), 1);
                  const pct = (value / max) * 100;
                  const colors: Record<string, string> = {
                    Starter: '#00B4FF', Professional: '#00FF96', Enterprise: '#A78BFA',
                  };
                  return (
                    <div key={plan}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ fontSize: 14, fontWeight: 500 }}>{plan}</span>
                        <span style={{ fontSize: 14, color: colors[plan] ?? '#E8F0FE' }}>{fmt(value)}</span>
                      </div>
                      <div style={{ height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: colors[plan] ?? '#00B4FF', borderRadius: 3 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      ) : (
        <div style={{ textAlign: 'center', padding: 80, color: '#FF6060' }}>
          Erro ao carregar métricas
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, sub, color, icon, badge, badgeColor }: {
  label: string;
  value: string;
  sub: string;
  color: string;
  icon: string;
  badge?: string;
  badgeColor?: string;
}) {
  return (
    <div style={{
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.07)',
      borderRadius: 20,
      padding: '24px 24px',
      position: 'relative',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <div style={{ fontSize: 22 }}>{icon}</div>
        {badge && (
          <div style={{
            fontSize: 11,
            fontWeight: 700,
            color: badgeColor ?? '#00FF96',
            background: `${badgeColor ?? '#00FF96'}18`,
            padding: '3px 10px',
            borderRadius: 100,
          }}>
            {badge}
          </div>
        )}
      </div>
      <div style={{ fontSize: 13, color: 'rgba(232,240,254,0.4)', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color, lineHeight: 1, marginBottom: 8 }}>{value}</div>
      <div style={{ fontSize: 12, color: 'rgba(232,240,254,0.35)' }}>{sub}</div>
    </div>
  );
}
