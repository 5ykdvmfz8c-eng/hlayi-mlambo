import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { format, startOfMonth, subMonths } from "date-fns";
import { Download, FileText, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CustomerPicker } from "@/components/app/CustomerPicker";
import { EmptyState, LoadingRows, PageHeader, Panel } from "@/components/app/kit";
import { Logo } from "@/components/app/Logo";
import { COMPANY, addressLines, statementAmount } from "@/lib/company";
import { withRunningBalance } from "@/lib/finance";
import { buildStatementPdf, statementTotals, type StatementData } from "@/lib/statement-pdf";
import { fmtDate, fmtDateTime, friendlyError, money, saToday } from "@/lib/format";

type Search = { customer?: string; loan?: string; statement?: string };

export const Route = createFileRoute("/_authenticated/statements")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    if (typeof s["customer"] === "string") out.customer = s["customer"];
    if (typeof s["loan"] === "string") out.loan = s["loan"];
    if (typeof s["statement"] === "string") out.statement = s["statement"];
    return out;
  },
  head: () => ({ meta: [
    { title: "Loan account statements — H&M Credit Portal" },
    { name: "description", content: "View, download and print H&M Consulting & Tech customer loan account statements." },
    { property: "og:title", content: "Loan account statements — H&M Credit Portal" },
    { property: "og:description", content: "View, download and print H&M Consulting & Tech customer loan account statements." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: StatementsPage,
});

function StatementsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [from, setFrom] = useState(format(startOfMonth(subMonths(new Date(), 2)), "yyyy-MM-dd"));
  const [to, setTo] = useState(saToday());
  const [busy, setBusy] = useState(false);
  const customerId = search.customer ?? null;
  const loanSel = search.loan ?? "all";

  const loans = useQuery({
    queryKey: ["stmt-loans", customerId],
    enabled: !!customerId,
    queryFn: async () => {
      if (!customerId) return [];
      return (await supabase.from("loans").select("id, loan_reference, status, issue_date").eq("customer_id", customerId).order("created_at")).data ?? [];
    },
  });
  const previous = useQuery({
    queryKey: ["statements-list", customerId],
    queryFn: async () => {
      let q = supabase.from("statements").select("*, customers(first_name, last_name, account_number), loans(loan_reference)").order("generated_at", { ascending: false }).limit(50);
      if (customerId) q = q.eq("customer_id", customerId);
      return (await q).data ?? [];
    },
  });

  async function generate() {
    if (!customerId) return void toast.error("Select a customer");
    if (to < from) return void toast.error("The end date must be after the start date");
    setBusy(true);
    const { data, error } = await supabase.rpc("generate_statement", { _customer_id: customerId, _loan_id: (loanSel === "all" ? null : loanSel) as string, _start: from, _end: to });
    setBusy(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success("Statement generated");
    qc.invalidateQueries({ queryKey: ["statements-list"] });
    navigate({ to: "/statements", search: { ...search, statement: data as string } });
  }

  return (
    <>
      <div className="no-print"><PageHeader title="Customer statements" subtitle="Generate, download and print customer statements" /></div>
      <Panel className="no-print mb-6">
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_0.8fr_0.8fr_auto] md:items-end">
          <div className="space-y-1.5"><Label>Customer *</Label><CustomerPicker value={customerId} onChange={(c) => navigate({ to: "/statements", search: c ? { customer: c.id } : {} })} /></div>
          <div className="space-y-1.5">
            <Label>Loan</Label>
            <Select value={loanSel} onValueChange={(v) => navigate({ to: "/statements", search: { ...(customerId ? { customer: customerId } : {}), ...(v === "all" ? {} : { loan: v }) } })} disabled={!customerId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All loans</SelectItem>{(loans.data ?? []).map((l) => <SelectItem key={l.id} value={l.id}>{l.loan_reference}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>From</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>To</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <Button onClick={generate} disabled={busy || !customerId}>{busy ? <Loader2 className="animate-spin" /> : <FileText />} Generate statement</Button>
        </div>
      </Panel>

      {search.statement && <StatementView id={search.statement} />}

      <Panel title={customerId ? "Previous statements for this customer" : "Recently generated statements"} className="no-print mt-6" bodyClassName="p-0">
        {previous.isLoading ? <LoadingRows rows={3} /> : !previous.data?.length ? <EmptyState icon={FileText} title="No statements yet" text="Select a customer and date range, then generate a statement." /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="px-5 py-3">Statement</th><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Loan</th><th className="px-5 py-3">Period</th><th className="px-5 py-3 text-right">Closing</th><th className="px-5 py-3">Generated</th><th></th></tr></thead>
            <tbody>{previous.data.map((s) => {
              const c = s.customers as { first_name: string; last_name: string; account_number: string } | null;
              return (
                <tr key={s.id} className={`border-t ${s.id === search.statement ? "bg-primary-soft/50" : ""}`}>
                  <td className="px-5 py-3 tabular">{s.statement_number}</td>
                  <td className="px-5 py-3">{c?.first_name} {c?.last_name}</td>
                  <td className="px-5 py-3">{(s.loans as { loan_reference: string } | null)?.loan_reference ?? "All loans"}</td>
                  <td className="px-5 py-3">{fmtDate(s.period_start)} – {fmtDate(s.period_end)}</td>
                  <td className="px-5 py-3 text-right font-semibold tabular">{money(s.closing_balance)}</td>
                  <td className="px-5 py-3">{fmtDateTime(s.generated_at)}</td>
                  <td className="px-5 py-3"><Link to="/statements" search={{ customer: s.customer_id, statement: s.id }} className="text-xs font-semibold text-primary">View</Link></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </Panel>
    </>
  );
}

function StatementView({ id }: { id: string }) {
  const [downloading, setDownloading] = useState(false);
  const q = useQuery({
    queryKey: ["statement", id],
    queryFn: async (): Promise<StatementData | null> => {
      const { data: s } = await supabase.from("statements").select("*").eq("id", id).maybeSingle();
      if (!s) return null;
      const [{ data: c }, loansRes, txRes, { data: by }] = await Promise.all([
        supabase.from("customers").select("*").eq("id", s.customer_id).single(),
        s.loan_id ? supabase.from("loans").select("*").eq("id", s.loan_id) : supabase.from("loans").select("*").eq("customer_id", s.customer_id).not("status", "in", "(pending,approved,cancelled)").order("issue_date"),
        (() => {
          let t = supabase.from("loan_transactions").select("*").eq("customer_id", s.customer_id).gte("txn_date", s.period_start).lte("txn_date", s.period_end);
          if (s.loan_id) t = t.eq("loan_id", s.loan_id);
          return t;
        })(),
        supabase.from("profiles").select("full_name").eq("id", s.generated_by).maybeSingle(),
      ]);
      if (!c) throw new Error("Customer details could not be loaded.");
      const rows = withRunningBalance((txRes.data ?? []).map((t) => ({ ...t, debit: Number(t.debit), credit: Number(t.credit) })), Number(s.opening_balance));
      return {
        id: s.id,
        scope: s.loan_id ? `Loan ${(loansRes.data ?? [])[0]?.loan_reference ?? ""}` : "All loans",
        statement_number: s.statement_number,
        generated_at: s.generated_at,
        period_start: s.period_start,
        period_end: s.period_end,
        opening_balance: Number(s.opening_balance),
        closing_balance: Number(s.closing_balance),
        total_debits: Number(s.total_debits),
        total_credits: Number(s.total_credits),
        customer: { name: `${c.first_name} ${c.last_name}`, account_number: c.account_number, phone: c.phone, email: c.email, address: c.address },
        loans: (loansRes.data ?? []).map((l) => ({ loan_reference: l.loan_reference, principal: Number(l.principal), interest_amount: Number(l.interest_amount), fees: Number(l.fees), total_repayable: Number(l.total_repayable), amount_paid: Number(l.amount_paid), outstanding_balance: Number(l.outstanding_balance), issue_date: l.issue_date, maturity_date: l.maturity_date, status: l.status })),
        rows,
        generatedBy: by?.full_name ?? "staff member",
      };
    },
  });

  if (q.isLoading) return <LoadingRows rows={6} />;
  const d = q.data;
  if (!d) return null;
  const totals = statementTotals(d);
  const reconciled = Math.abs(totals.closingBalance - d.closing_balance) < 0.01;

  async function download() {
    if (!d) return;
    setDownloading(true);
    try {
      const doc = await buildStatementPdf(d);
      doc.save(`${d.customer.account_number}-${d.statement_number}.pdf`);
      await supabase.rpc("log_event", { _action: "download", _entity_type: "statement", _entity_id: id, _summary: `Downloaded statement ${d.statement_number}` });
    } finally {
      setDownloading(false);
    }
  }

  const amt = statementAmount;
  const companyLines = [COMPANY.name, ...COMPANY.addressLines, ...(COMPANY.phone ? [`Tel: ${COMPANY.phone}`] : [])];
  const personal = [d.customer.name, ...addressLines(d.customer.address), d.customer.phone].filter(Boolean);

  return (
    <section>
      <div className="no-print mb-3 flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-5 py-3 shadow-card">
        <span className="text-sm font-semibold text-navy">Statement preview</span>
        <span className={`text-xs ${reconciled ? "text-success" : "text-destructive"}`}>{reconciled ? "✓ Reconciled with recorded transactions" : "Balance mismatch — contact an administrator"}</span>
        <div className="ml-auto flex gap-2">
          <Button onClick={download} disabled={downloading}>{downloading ? <Loader2 className="animate-spin" /> : <Download />} Download PDF</Button>
          <Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button>
        </div>
      </div>

      <div className="statement-scroll">
        <article className="print-sheet statement-sheet">
          <div className="statement-heading">
            <h2>Loan Account Statement</h2>
            <Logo tone="dark" size="lg" />
          </div>
          <div className="statement-top">
            <div>
              <div className="statement-office">
                <p className="font-bold">Office</p>
                {companyLines.map((line) => <p key={line}>{line}</p>)}
              </div>
              <div className="statement-personal">
                <p className="font-bold">Personal Details:</p>
                <p>Ref: {d.statement_number}</p>
                {personal.map((line, i) => <p key={i}>{line}</p>)}
              </div>
            </div>
            <div className="statement-reference">
              <p>{COMPANY.name}</p>
              <p>{fmtDate(d.generated_at)}</p>
              <p>Ref: {d.statement_number}</p>
              <p>{d.scope}</p>
            </div>
            <div className="statement-summary">
              <h3>Account Summary</h3>
              <p>Outstanding balance</p>
              <p className="tabular">R {amt(d.closing_balance)}</p>
              <dl className="statement-dates">
                <dt>From Date:</dt><dd className="tabular">{fmtDate(d.period_start)}</dd>
                <dt>To Date:</dt><dd className="tabular">{fmtDate(d.period_end)}</dd>
                <dt>Print Date:</dt><dd className="tabular">{fmtDate(new Date())}</dd>
              </dl>
            </div>
          </div>
          <p className="statement-account"><span>Account Number</span><span className="tabular">{d.customer.account_number}</span></p>
          {d.loans.length > 0 && (
            <div>
              <h3 className="statement-loan-title">Loan Summary</h3>
              <table className="statement-loans tabular">
                <colgroup><col className="w-[14%]" /><col className="w-[14%]" /><col className="w-[13%]" /><col className="w-[11%]" /><col className="w-[23%]" /><col className="w-[10%]" /><col className="w-[15%]" /></colgroup>
                <thead><tr><th>Due Date</th><th>Borrowed (R)</th><th>Interest (R)</th><th>Fees (R)</th><th>Total Repayable (R)</th><th>Paid (R)</th><th>Outstanding (R)</th></tr></thead>
                <tbody>{d.loans.map((l) => (
                  <tr key={l.loan_reference}><td>{fmtDate(l.maturity_date)}</td><td>{amt(l.principal)}</td><td>{amt(l.interest_amount)}</td><td>{amt(l.fees)}</td><td>{amt(l.total_repayable)}</td><td>{amt(l.amount_paid)}</td><td>{amt(l.outstanding_balance)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <table className="statement-transactions tabular">
            <colgroup><col className="w-[24%]" /><col className="w-[35%]" /><col className="w-[14%]" /><col className="w-[14%]" /><col className="w-[13%]" /></colgroup>
            <thead><tr><th>Transaction Date</th><th>Description</th><th>Money In (R)</th><th>Money Out (R)</th><th>Balance (R)</th></tr></thead>
            <tbody>
              <tr><td>{fmtDate(d.period_start)}</td><td>Opening Balance</td><td>{amt(0)}</td><td>{amt(0)}</td><td>{amt(d.opening_balance)}</td></tr>
              {d.rows.map((r, i) => (
                <tr key={i}><td>{fmtDate(r.txn_date)}</td><td>{r.description}</td><td>{amt(r.credit)}</td><td>{amt(r.debit)}</td><td>{amt(r.balance)}</td></tr>
              ))}
              {!d.rows.length && <tr><td colSpan={5}>No transactions in this period.</td></tr>}
              <tr className="statement-total-spacer" aria-hidden="true"><td colSpan={5} /></tr>
            </tbody>
            <tfoot><tr><td colSpan={2}>Total</td><td>{amt(totals.moneyIn)}</td><td>{amt(totals.moneyOut)}</td><td>{amt(totals.closingBalance)}</td></tr></tfoot>
          </table>
          <p className="statement-page">Page 1 of 1</p>
        </article>
      </div>
    </section>
  );
}
