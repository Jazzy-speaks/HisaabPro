# HisaabPro — Accounting App

A complete double-entry accounting web app in a single `index.html` file. No build step, no server needed — just open it in a browser. All data is saved in the browser's localStorage.

## Features

- **Dashboard** — cash, bank, receivables, payables, inventory value, net profit/loss, and the accounting equation (Assets = Liabilities + Capital + Profit) with a balanced check
- **Quick Entry** — one-tap balanced entries: capital introduced, cash/credit sales, cash/credit purchases, received from customer, paid to supplier, rent, salaries, loan, drawings, contra (cash ↔ bank)
- **Journal (all types)** — General, Sales, Purchases, Sales Returns, Purchase Returns, Cash Receipts, Cash Payments, Bank, Petty Cash, Opening, Adjustment and Closing journals, with date, voucher number, narration and debit/credit lines that must balance before saving
- **Cash Book** — triple-column format (Cash / Bank / Discount Allowed on receipts side, Cash / Bank / Discount Received on payments side) with Balance c/d
- **Petty Cash Book** — analysis columns for Stationery, Conveyance and Other
- **Ledger** — every account with running Dr/Cr balance
- **Trial Balance** — debit/credit totals with balanced check and CSV download
- **Chart of Accounts** — Assets, Liabilities, Capital, Income and Expenses with 24 ready accounts; add your own (including per-customer receivable and per-supplier payable accounts) with opening balances
- **Receivables & Payables** — balances by account with totals
- **Inventory / Goods** — items with quantity, unit cost, stock in/out and total valuation
- **Reports** — Income Statement and Balance Sheet, printable / save as PDF
- **Export / Reset** — JSON backup export and full reset

## How to use

1. Open `index.html` in any browser (or host it on GitHub Pages / Vercel).
2. Record transactions from Quick Entry or the Journal tab.
3. Ledger, Cash Book, Trial Balance and Reports update automatically from your entries.

## Tech

Plain HTML, CSS and JavaScript — no dependencies. Data persists in `localStorage` under the `hisaabpro` key.

Built by Muhammad Talha Tariq.
