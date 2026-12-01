import { describe, expect, it } from "vitest";
import { statementTotals } from "@/lib/statement-pdf";

const rows = [
  { txn_date: "2026-10-05", created_at: "2026-10-05T08:00:00Z", description: "Loan Disbursement", debit: 0, credit: 6000, balance: 6000 },
  { txn_date: "2026-10-05", created_at: "2026-10-05T08:01:00Z", description: "Initiation Fee", debit: 120, credit: 0, balance: 5880 },
  { txn_date: "2026-11-05", created_at: "2026-11-05T08:00:00Z", description: "Payment Received", debit: 0, credit: 500.5, balance: 5379.5 },
  { txn_date: "2026-11-30", created_at: "2026-11-30T08:00:00Z", description: "Monthly Interest Accrual", debit: 1500, credit: 0, balance: 3879.5 },
];

describe("statement Total row", () => {
  it("Money In is the total money received", () => {
    expect(statementTotals({ rows, opening_balance: 0 }).moneyIn).toBe(6500.5);
  });

  it("Money Out is the total money paid out", () => {
    expect(statementTotals({ rows, opening_balance: 0 }).moneyOut).toBe(1620);
  });

  it("Balance is the closing balance, not the sum of running balances", () => {
    expect(statementTotals({ rows, opening_balance: 0 }).closingBalance).toBe(3879.5);
  });

  it("uses the opening balance when there are no transactions", () => {
    expect(statementTotals({ rows: [], opening_balance: 250 }).closingBalance).toBe(250);
  });
});
