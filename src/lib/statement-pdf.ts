import { COMPANY, addressLines, statementAmount } from "./company";
import { fmtDate } from "./format";

export type StatementData = {
  id: string;
  statement_number: string;
  generated_at: string;
  period_start: string;
  period_end: string;
  opening_balance: number;
  closing_balance: number;
  total_debits: number;
  total_credits: number;
  scope: string;
  customer: { name: string; account_number: string; phone: string; email: string | null; address: string | null };
  loans: { loan_reference: string; principal: number; interest_amount: number; fees: number; total_repayable: number; amount_paid: number; outstanding_balance: number; issue_date: string; maturity_date?: string | null; status: string }[];
  rows: { txn_date: string; created_at: string; description: string; debit: number; credit: number; balance: number }[];
  generatedBy: string;
};

const INK: [number, number, number] = [11, 31, 75];
const NAVY: [number, number, number] = [11, 31, 75];
const BLUE: [number, number, number] = [31, 92, 255];
const GREY: [number, number, number] = [95, 95, 95];
const TOTAL_ROW_FILL: [number, number, number] = [237, 237, 237];
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Total row values come from the displayed transactions, not stored statement aggregates. */
export function statementTotals(d: Pick<StatementData, "rows" | "opening_balance">) {
  return {
    moneyIn: round2(d.rows.reduce((sum, row) => sum + Number(row.credit), 0)),
    moneyOut: round2(d.rows.reduce((sum, row) => sum + Number(row.debit), 0)),
    closingBalance: round2(d.rows.at(-1)?.balance ?? d.opening_balance),
  };
}

export async function buildStatementPdf(d: StatementData) {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const L = 18;
  const R = W - 18;
  const width = R - L;
  const inset = L + 15;

  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("Loan Account Statement", inset, 56);

  doc.setFontSize(30);
  const logoW = doc.getTextWidth("H&M");
  let x = R - 10 - logoW;
  doc.setTextColor(...NAVY); doc.text("H", x, 49); x += doc.getTextWidth("H");
  doc.setTextColor(...BLUE); doc.text("&", x, 49); x += doc.getTextWidth("&");
  doc.setTextColor(...NAVY); doc.text("M", x, 49);
  doc.setFontSize(7.5);
  doc.setTextColor(...GREY);
  const tag = "CONSULTING & TECH";
  doc.text(tag, R - 10, 62, { align: "right", charSpace: 1 });
  doc.setTextColor(...INK);

  const bx = 198, by = 83, bw = 166;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  const reference = [COMPANY.name, fmtDate(d.generated_at), `Ref: ${d.statement_number}`, d.scope];
  const referenceLines = reference.flatMap(line => doc.splitTextToSize(line, bw - 12) as string[]);
  const bh = 18 + referenceLines.length * 18;
  doc.setDrawColor(...INK);
  doc.setLineWidth(1.2);
  doc.rect(bx, by, bw, bh);
  referenceLines.forEach((line, i) => doc.text(line, bx + bw / 2, by + 22 + i * 18, { align: "center" }));

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Account Summary", 395, 102);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text("Outstanding balance", 395, 121);
  doc.text(`R ${statementAmount(d.closing_balance)}`, 395, 136);
  const dates: [string, string][] = [["From Date:", fmtDate(d.period_start)], ["To Date:", fmtDate(d.period_end)], ["Print Date:", fmtDate(new Date())]];
  doc.setFont("helvetica", "bold");
  dates.forEach(([key, value], i) => {
    doc.text(key, 484, 165 + i * 16, { align: "right" });
    doc.text(value, R - 17, 165 + i * 16, { align: "right" });
  });

  doc.text("Office", inset, 88);
  doc.setFont("helvetica", "normal");
  const company = [COMPANY.name, ...COMPANY.addressLines, ...(COMPANY.phone ? [`Tel: ${COMPANY.phone}`] : [])];
  let leftY = 101;
  for (const line of company) {
    const lines = doc.splitTextToSize(line, 151) as string[];
    doc.text(lines, inset, leftY);
    leftY += lines.length * 12;
  }
  leftY += 16;
  doc.setFont("helvetica", "bold");
  doc.text("Personal Details:", inset, leftY);
  doc.setFont("helvetica", "normal");
  leftY += 13;
  const personal = [`Ref: ${d.statement_number}`, d.customer.name, ...addressLines(d.customer.address), d.customer.phone].filter(Boolean);
  for (const line of personal) {
    const lines = doc.splitTextToSize(line, 151) as string[];
    doc.text(lines, inset, leftY);
    leftY += lines.length * 12;
  }
  let y = Math.max(230, leftY + 12, by + bh + 20);
  doc.text("Account Number", 395, y);
  doc.text(d.customer.account_number, R - 17, y, { align: "right", maxWidth: 90 });
  y += 16;

  const plain = {
    theme: "plain" as const,
    styles: { fontSize: 10, cellPadding: { top: 2, bottom: 2, left: 4, right: 4 }, textColor: INK, font: "helvetica" },
    headStyles: { fontStyle: "bold" as const, textColor: INK, valign: "bottom" as const },
    margin: { left: L, right: L, top: 30, bottom: 40 },
    tableWidth: width,
  };
  const alignMoney = (from: number) => (data: { section: string; column: { index: number }; cell: { styles: { halign: string } } }) => {
    if (data.column.index >= from) data.cell.styles.halign = "right";
  };
  const tableEnd = () => {
    const tableDoc = doc as typeof doc & { lastAutoTable?: { finalY: number } };
    return tableDoc.lastAutoTable?.finalY ?? y;
  };
  if (d.loans.length) {
    doc.setFillColor(190, 190, 190);
    doc.rect(L, y, width, 21, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("Loan Summary", W / 2, y + 15, { align: "center" });
    autoTable(doc, {
      ...plain, startY: y + 21,
      styles: { ...plain.styles, fillColor: [220, 220, 220] },
      headStyles: { ...plain.headStyles, fontStyle: "normal", fillColor: [220, 220, 220] },
      head: [["Due Date", "Borrowed (R)", "Interest (R)", "Fees (R)", "Total Repayable (R)", "Paid (R)", "Outstanding (R)"]],
      body: d.loans.map(l => [fmtDate(l.maturity_date), statementAmount(l.principal), statementAmount(l.interest_amount), statementAmount(l.fees), statementAmount(l.total_repayable), statementAmount(l.amount_paid), statementAmount(l.outstanding_balance)]),
      columnStyles: { 0: { cellWidth: width * .14, halign: "center" }, 1: { cellWidth: width * .14 }, 2: { cellWidth: width * .13 }, 3: { cellWidth: width * .11 }, 4: { cellWidth: width * .23 }, 5: { cellWidth: width * .10 }, 6: { cellWidth: width * .15 } },
      didParseCell: alignMoney(1),
    });
    y = tableEnd() + 10;
  }
  const totals = statementTotals(d);
  autoTable(doc, {
    ...plain, startY: y,
    head: [["Transaction Date", "Description", "Money In (R)", "Money Out (R)", "Balance (R)"]],
    body: [
      [fmtDate(d.period_start), "Opening Balance", statementAmount(0), statementAmount(0), statementAmount(d.opening_balance)],
      ...d.rows.map(r => [fmtDate(r.txn_date), r.description, statementAmount(r.credit), statementAmount(r.debit), statementAmount(r.balance)]),
      [{ content: "", colSpan: 5, styles: { minCellHeight: 14 } }],
    ],
    foot: [[{ content: "Total", colSpan: 2 }, statementAmount(totals.moneyIn), statementAmount(totals.moneyOut), statementAmount(totals.closingBalance)]],
    footStyles: { fontStyle: "bold", textColor: INK, fillColor: TOTAL_ROW_FILL, lineWidth: 0, cellPadding: { top: 4, bottom: 4, left: 4, right: 4 } },
    showFoot: "lastPage",
    didParseCell: alignMoney(2),
    didDrawCell: data => {
      if (data.section === "head") {
        doc.setDrawColor(...INK); doc.setLineWidth(.4);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    },
    columnStyles: { 0: { cellWidth: width * .24 }, 1: { cellWidth: width * .35 }, 2: { halign: "right", cellWidth: width * .14 }, 3: { halign: "right", cellWidth: width * .14 }, 4: { halign: "right", cellWidth: width * .13 } },
  });
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    doc.text(`Page ${page} of ${pageCount}`, R, doc.internal.pageSize.getHeight() - 23, { align: "right" });
  }
  return doc;
}
