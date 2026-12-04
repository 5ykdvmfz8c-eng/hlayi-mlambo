import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { AlertTriangle, ArrowRight, Bell, FileText, BarChart3, UserPlus, CalendarClock, Gauge, HandCoins, TrendingUp, Users, Wallet } from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-staff";
import { useNotifications } from "@/hooks/use-notifications";
import skyline from "@/assets/dashboard-skyline.jpg";
import { money, moneyShort, fmtDate, saToday } from "@/lib/format";
import { EmptyState, LoadingRows, Panel, StatCard, Pill } from "@/components/app/kit";
import { riskLabel } from "@/components/app/kit";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — H&M Credit Portal" }] }),
  component: Dashboard,
});

type Stats = {
  total_customers: number; customers_this_month: number; loans_issued_count: number; loans_issued_amount: number;
  outstanding_balance: number; repayments_total: number; overdue_count: number; overdue_arrears: number; overdue_outstanding: number;
  awaiting_assessment: number; pending_assessments: number; pending_loans: number; today_loans_amount: number;
  today_repayments_amount: number; today_repayments_count: number; month_loans_amount: number; month_repayments_amount: number;
  monthly_series: { month: string; issued: number; repaid: number }[];
  status_distribution: Record<string, number>; risk_distribution: Record<string, number>;
};

const QUICK = [
  { to: "/customers", label: "Customers", icon: UserPlus },
  { to: "/loans", label: "Loans", icon: HandCoins },
  { to: "/repayments", label: "Repayments", icon: Wallet },
  { to: "/statements", label: "Statements", icon: FileText },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/credit-assessment", label: "Assessments", icon: Gauge },
] as const;

const STATUS_COLORS: Record<string, string> = {
  active: "var(--color-success)", partially_paid: "var(--color-primary)", fully_paid: "var(--color-navy)",
  overdue: "var(--color-destructive)", pending: "var(--color-warning)", approved: "var(--color-chart-5)", cancelled: "var(--color-muted-foreground)",
};
const RISK_COLORS: Record<string, string> = {
  excellent: "var(--color-success)", good: "var(--color-primary)", fair: "var(--color-warning)", poor: "var(--color-chart-4)", high_risk: "var(--color-destructive)",
};
const tooltipStyle = { borderRadius: 12, border: "1px solid var(--color-border)", fontSize: 12 };

function Dashboard() {
  const { me, can } = useMe();
  const stats = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_stats");
      if (error) throw error;
      return data as unknown as Stats;
    },
  });
  const loans = useQuery({
    queryKey: ["dashboard-loans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loan_summary")
        .select("id, loan_reference, first_name, last_name, next_due_date, next_due_amount, arrears_amount, outstanding_balance, status")
        .in("status", ["active", "partially_paid", "overdue"])
        .order("next_due_date", { ascending: true })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });
  const txns = useQuery({
    queryKey: ["dashboard-txns"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loan_transactions")
        .select("id, txn_date, description, debit, credit, txn_type, loan_id, customers(first_name, last_name)")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data;
    },
  });

  const s = stats.data;
  const { unread } = useNotifications(me?.id);
  const welcomeDate = new Intl.DateTimeFormat("en-ZA", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Johannesburg" }).format(new Date());
  const today = saToday();
  const upcoming = (loans.data ?? []).filter((l) => l.next_due_date && l.next_due_date >= today).slice(0, 6);
  const overdue = (loans.data ?? []).filter((l) => l.status === "overdue");
  const series = (s?.monthly_series ?? []).map((m) => ({ ...m, label: format(parseISO(m.month + "-01"), "MMM") }));
  const statusData = Object.entries(s?.status_distribution ?? {}).map(([k, v]) => ({ name: k, value: v }));
  const statusTotal = statusData.reduce((a, b) => a + b.value, 0);
  const riskData = ["excellent", "good", "fair", "poor", "high_risk"].map((b) => ({ band: b, label: riskLabel(b), count: s?.risk_distribution?.[b] ?? 0 }));
  const paidVsOutstanding = [
    { name: "Repaid", value: s?.repayments_total ?? 0, color: "var(--color-success)" },
    { name: "Outstanding", value: s?.outstanding_balance ?? 0, color: "var(--color-primary)" },
  ];

  const hour = Number(new Intl.DateTimeFormat("en-ZA", { hour: "numeric", hour12: false, timeZone: "Africa/Johannesburg" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (me?.full_name ?? "").split(" ")[0];
  const initials = (me?.full_name ?? "").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const rd = s?.risk_distribution ?? {};
  const riskGroups = [
    { name: "Low risk", value: (rd["excellent"] ?? 0) + (rd["good"] ?? 0), color: "var(--color-primary)" },
    { name: "Medium risk", value: rd["fair"] ?? 0, color: "var(--color-chart-5)" },
    { name: "High risk", value: (rd["poor"] ?? 0) + (rd["high_risk"] ?? 0), color: "var(--color-navy)" },
  ];
  const riskTotal = riskGroups.reduce((x, g) => x + g.value, 0);
  const roleLabel = me?.role ? me.role.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()) : "";

  return (
    <>
      <div className="mb-5">
        <p className="text-sm text-muted-foreground">{welcomeDate}</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-navy sm:text-3xl">{greeting}, {firstName}</h1>
        <p className="text-sm text-muted-foreground">Your lending portfolio at a glance</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-card">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-muted font-display text-xl font-semibold text-navy">{initials || "—"}</div>
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-navy">{me?.full_name}</p>
            <p className="text-sm text-muted-foreground">{roleLabel}</p>
          </div>
        </div>
        <Link to="/reports" className="flex items-center justify-between gap-4 rounded-2xl bg-brand-gradient p-5 text-navy-foreground shadow-elevated">
          <div>
            <p className="text-xs uppercase tracking-wide text-navy-muted">Total outstanding</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular sm:text-3xl">{s ? money(s.outstanding_balance) : "…"}</p>
          </div>
          <span className="flex items-center gap-2 border-l border-navy-muted/40 pl-4 text-sm font-medium">Portfolio overview <ArrowRight className="size-4" /></span>
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Active loans", value: s ? (loans.data ?? []).length : "…" },
          { label: "Total customers", value: s ? s.total_customers : "…" },
          { label: "Collected this month", value: s ? money(s.month_repayments_amount) : "…" },
          { label: "Overdue accounts", value: s ? s.overdue_count : "…" },
        ].map((t) => (
          <div key={t.label} className="rounded-2xl border bg-card p-4 shadow-card">
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <p className="mt-1 truncate font-display text-xl font-semibold text-navy tabular">{t.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Portfolio performance">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series.slice(-6)} margin={{ left: -10, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="gPerf" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickFormatter={moneyShort} tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip formatter={(v: number) => money(v)} contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="repaid" name="Collected" stroke="var(--color-primary)" strokeWidth={2.5} fill="url(#gPerf)" dot={{ r: 3 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Credit assessment overview">
          {!can("credit.view") ? <p className="text-sm text-muted-foreground">Credit risk information is restricted to credit staff.</p> : (
            <div className="flex items-center gap-6">
              <div className="h-36 w-36 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={riskTotal ? riskGroups : [{ name: "None", value: 1, color: "var(--color-muted)" }]} dataKey="value" innerRadius={40} outerRadius={64} stroke="none">
                      {(riskTotal ? riskGroups : [{ name: "None", value: 1, color: "var(--color-muted)" }]).map((g) => <Cell key={g.name} fill={g.color} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="flex-1 space-y-2 text-sm">
                {riskGroups.map((g) => (
                  <li key={g.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: g.color }} />{g.name}</span>
                    <span className="font-semibold tabular">{g.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Recent activity" className="mt-4" bodyClassName="p-0" action={<Link to="/reports" className="text-xs font-semibold text-primary">View all <ArrowRight className="inline size-3" /></Link>}>
        {txns.isLoading ? <LoadingRows /> : !txns.data?.length ? (
          <EmptyState icon={Wallet} title="No activity yet" text="Disbursements and repayments will appear here." />
        ) : (
          <ul>
            {txns.data.map((t) => (
              <li key={t.id} className="border-t first:border-t-0">
                <Link to="/loans/$loanId" params={{ loanId: t.loan_id }} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-accent">
                  <span className="min-w-0 truncate">{t.description}</span>
                  <span className={`shrink-0 font-semibold tabular ${Number(t.credit) > 0 ? "text-success" : "text-navy"}`}>{money(Number(t.credit) > 0 ? t.credit : t.debit)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
