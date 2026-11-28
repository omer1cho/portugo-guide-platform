'use client';

/**
 * /admin/email-banner — לחיצות על הבאנר בחותמת המייל (info.portugo@gmail.com).
 *
 * כל לחיצה על הבאנר עוברת דרך portugo-signature.vercel.app/wa, שרושם שורה
 * בטבלת signature_clicks (אותו פרויקט Supabase) ומפנה לקבוצת הווטסאפ.
 * הטבלה חסומה לקריאה; הסיכום היומי מגיע מהפונקציה signature_click_stats,
 * שמותרת לתפקיד anon בלבד. לכן הקריאה כאן נשלחת עם מפתח ה-anon במפורש
 * (ולא דרך לקוח ה-supabase, שמשתמש בסשן של המשתמשת המחוברת).
 *
 * source='test' = לחיצות בדיקה, לא נספרות. likely_bots = סורקי מייל.
 * סריקות של הברקוד בבאנר הולכות ישר לווטסאפ ולא נספרות.
 */

import { useEffect, useMemo, useState } from 'react';
import { ADMIN_COLORS } from '@/lib/admin/theme';
import KpiCard from '@/components/admin/KpiCard';

type Row = { day: string; source: string; clicks: number; likely_bots: number };

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const COUNTER_START = '2026-11-28';

function lisbonToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());
}

function lastDays(today: string, n: number): string[] {
  const out: string[] = [];
  const t = new Date(today + 'T12:00:00Z');
  for (let i = 0; i < n; i++) {
    const d = new Date(t);
    d.setUTCDate(t.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

const fmtDay = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;

export default function EmailBannerPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${SB_URL}/rest/v1/rpc/signature_click_stats`, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((j: Row[]) => {
        if (!cancelled) setRows(j);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const view = useMemo(() => {
    if (!rows) return null;
    const today = lisbonToday();
    const real = rows
      .filter((r) => r.source === 'wa-banner')
      .map((r) => ({ day: r.day, real: Number(r.clicks) - Number(r.likely_bots), bots: Number(r.likely_bots) }));
    const byDay = new Map(real.map((r) => [r.day, r]));
    const sumIn = (days: string[]) => days.reduce((s, d) => s + (byDay.get(d)?.real ?? 0), 0);
    const total = real.reduce((s, r) => s + r.real, 0);
    const bots = real.reduce((s, r) => s + r.bots, 0);
    const daily = lastDays(today, 14)
      .reverse()
      .filter((d) => d >= COUNTER_START)
      .map((d) => ({ d, n: byDay.get(d)?.real ?? 0 }));
    return {
      total,
      bots,
      today: sumIn([today]),
      week: sumIn(lastDays(today, 7)),
      daily,
      table: real.filter((r) => r.real > 0 || r.bots > 0),
    };
  }, [rows]);

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: ADMIN_COLORS.green800, margin: 0 }}>✉️ הבאנר במייל</h1>
        <p style={{ fontSize: 14, color: ADMIN_COLORS.gray500, marginTop: 4 }}>
          כמה אנשים לחצו על באנר קבוצת הווטסאפ בחותמת המייל · נספר מ-28.11.26 · אנונימי לחלוטין
        </p>
      </div>

      {loadError && (
        <Card>
          <p style={{ margin: 0, color: ADMIN_COLORS.red }}>לא הצלחתי לטעון את הנתונים כרגע. נסי לרענן בעוד רגע.</p>
        </Card>
      )}

      {!loadError && !view && <p style={{ color: ADMIN_COLORS.gray500 }}>טוען…</p>}

      {view && (
        <>
          <div style={kpiGrid}>
            <KpiCard label="סה״כ לחיצות" value={view.total} sub="מאז שהמונה הופעל" />
            <KpiCard label="7 הימים האחרונים" value={view.week} />
            <KpiCard label="היום" value={view.today} />
            <KpiCard label="סורקי מייל (לא נספרו)" value={view.bots} sub="מערכות אבטחה שפותחות קישורים לבד" variant="gray" />
          </div>

          <Card title="לחיצות לפי יום">
            {view.daily.length === 0 ? (
              <p style={{ margin: 0, color: ADMIN_COLORS.gray500 }}>עוד אין נתונים.</p>
            ) : (
              <DailyBars daily={view.daily} />
            )}
          </Card>

          <Card title="פירוט ימים">
            {view.table.length === 0 ? (
              <p style={{ margin: 0, color: ADMIN_COLORS.gray500 }}>עוד אין לחיצות. ברגע שמישהו ילחץ על הבאנר במייל, זה יופיע כאן.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ background: ADMIN_COLORS.green25 }}>
                    <th style={th}>יום</th>
                    <th style={th}>לחיצות</th>
                    <th style={th}>סורקי מייל</th>
                  </tr>
                </thead>
                <tbody>
                  {view.table.map((r) => (
                    <tr key={r.day}>
                      <td style={td}>{fmtDay(r.day)}</td>
                      <td style={{ ...td, fontWeight: 700, color: ADMIN_COLORS.green700 }}>{r.real}</td>
                      <td style={{ ...td, color: ADMIN_COLORS.gray500 }}>{r.bots}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <p style={{ fontSize: 13, color: ADMIN_COLORS.gray500, lineHeight: 1.7 }}>
            סריקות של הברקוד בבאנר לא נספרות כאן, כי הברקוד מוביל ישר לווטסאפ.
            <br />
            מספר הלחיצות הוא לא מספר המצטרפים: את ההצטרפות בפועל רואים בקבוצה עצמה.
          </p>
        </>
      )}
    </div>
  );
}

const kpiGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 16,
  marginBottom: 24,
};

const th: React.CSSProperties = {
  textAlign: 'right',
  padding: '10px 12px',
  fontWeight: 600,
  color: ADMIN_COLORS.green800,
  borderBottom: `1px solid ${ADMIN_COLORS.gray100}`,
};

const td: React.CSSProperties = {
  textAlign: 'right',
  padding: '10px 12px',
  borderBottom: `1px solid ${ADMIN_COLORS.gray100}`,
};

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 1px 3px rgba(0,0,0,.06)', marginBottom: 24 }}>
      {title && <h3 style={{ fontSize: 15, fontWeight: 600, color: ADMIN_COLORS.green800, margin: '0 0 18px' }}>{title}</h3>}
      {children}
    </div>
  );
}

function DailyBars({ daily }: { daily: { d: string; n: number }[] }) {
  const max = Math.max(1, ...daily.map((r) => r.n));
  const H = 140;
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: H + 20 }}>
        {daily.map((r) => (
          <div key={r.d} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ fontSize: 11, color: ADMIN_COLORS.gray500, fontWeight: 600, minHeight: 14 }}>{r.n || ''}</div>
            <div style={{ width: '100%', maxWidth: 28, height: Math.max(r.n ? 4 : 2, (r.n / max) * H), background: r.n ? ADMIN_COLORS.green700 : ADMIN_COLORS.gray100, borderRadius: '4px 4px 0 0' }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        {daily.map((r) => (
          <div key={r.d} style={{ flex: 1, textAlign: 'center', fontSize: 10, color: ADMIN_COLORS.gray500 }}>{fmtDay(r.d)}</div>
        ))}
      </div>
    </div>
  );
}
