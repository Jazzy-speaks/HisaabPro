# HisaabPro — Accounting App

![HisaabPro logo](assets/logo.svg)

A complete double-entry accounting web app. No build step and no server needed — open `index.html` in a browser (or host it on GitHub Pages / Vercel). All data is saved in the browser's `localStorage`.

## Project structure

```
HisaabPro/
├── index.html
├── README.md
└── assets/
    ├── logo.svg
    ├── css/
    │   └── style.css
    └── js/
        └── app.js
```

## Journals (each with its own proper table)

**Special Journals**

1. **Cash Journal** — Cash/Bank Debit & Credit with Discount Allowed / Discount Received columns
2. **Purchase Journal** — Date, Invoice No., Supplier, Amount, with total
3. **Sales Journal** — Date, Invoice No., Customer, Amount, with total
4. **Purchase Return Journal** — Date, Debit Note No., Supplier, Amount
5. **Sales Return Journal** — Date, Credit Note No., Customer, Amount
6. **Petty Cash Journal** — Total with Stationery / Conveyance / Other analysis columns

**General Journal**

1. **Opening Entries**
2. **Closing Entries** — including an Auto Closing button that transfers all Income/Expense balances to Capital as profit/loss
3. **Adjusting Entries** — depreciation, accruals, prepayments, bad debts, provision, closing stock
4. **Rectification Entries** — correction of errors
5. **Transfer Entries** — transfers between accounts
6. **Residual Entries** — all other general entries

## Entry Templates — every type of entry

The **New Entry** tab has 58 ready templates; pick one, enter the amount, and a balanced
double entry is created with a live preview:

- **Capital & Drawings** — capital in cash/bank/asset, drawings in cash or goods
- **Sales & Purchases** — cash, bank/cheque and credit sales/purchases
- **Returns** — sales/purchase returns, cash refund or credit
- **Receipts & Payments** — received from customer with discount allowed, paid to supplier
  with discount received, cheque received/issued/dishonoured
- **Contra & Bank** — cash deposited/withdrawn (contra), bank charges, bank interest
- **Loans & Interest** — loan received/repaid with interest, interest paid/accrued
- **Expenses & Income** — salary, rent, utilities, any expense (cash or credit), commission/service income
- **Adjustments** — depreciation, accrued/outstanding expenses, prepaid expenses (paid and expired),
  accrued income, income received in advance (and earned)
- **Bad Debts & Provision** — written off, recovered, provision created/increased/reduced
- **Assets** — purchased for cash/bank/credit, sold
- **Inventory** — closing/opening stock, stock increase/shortage, free samples, goods lost by fire/theft
- **Transfer, Rectification, Adjusting and Opening** — any account-to-account entry

A **Manual Compound Entry** form is also there for any entry with unlimited lines
(compound, opening, closing, rectification — anything), with live Debit/Credit totals.

## Ledgers (each with account summary + running-balance table)

1. **Sales Ledger** — customer / receivable accounts
2. **Purchase Ledger** — supplier / payable accounts
3. **General Ledger** — every other account

## More features

- **Dashboard** — cash, petty cash, bank, receivables, payables, inventory value, profit/loss and the accounting equation with a balanced check
- **All Entries** — search by party/narration/account/voucher, filter by journal and date range, **edit or delete** any entry (all books update automatically)
- **Date-range Reports** — Income Statement for a selected period, Balance Sheet as of a date
- **CSV export of every book** — entries/journals, ledgers, trial balance, cash book, chart of accounts, receivables & payables, inventory; plus Print / Save PDF
- **Custom accounts** — add, edit and delete accounts (deletion is blocked while entries exist)
- **Quick Entry** — one-tap balanced entries (capital, sales, purchases, returns, receipts, payments, rent, salaries, petty cash, loan, drawings, contra) recorded into the correct journal automatically
- **Cash Book** — triple-column format (Cash / Bank / Discount Allowed on the receipts side, Cash / Bank / Discount Received on the payments side) with Balance c/d, plus the Petty Cash Book
- **Trial Balance** — debit/credit totals, balanced check and CSV download
- **Chart of Accounts** — Assets, Liabilities, Capital, Income and Expenses (50+ ready accounts including depreciation, bad debts, provision, interest, bank charges, accruals and prepayments); add your own customer/supplier accounts with opening balances
- **Receivables & Payables** — balances by account with totals
- **Inventory / Goods** — items with quantity, unit cost, stock in/out (with over-stock protection) and valuation
- **Reports** — Income Statement and Balance Sheet, printable / save as PDF
- **Backup** — JSON export and import

## Error-proof by design

An entry **cannot** be saved unless:

- total Debit exactly equals total Credit (and is greater than zero),
- it has at least two lines, no line carries both Debit and Credit, and no account is repeated in one entry,
- it follows its journal's rule (e.g. a Sales Journal entry must Credit the Sales account; a Cash Journal entry must involve Cash or Bank).

So the Trial Balance and Balance Sheet stay balanced — no account failure.

## How to use

1. Open `index.html` in any browser.
2. Record transactions from the New Entry templates, Manual Compound Entry, Quick Entry or the Journals tab.
3. Ledgers, Cash Book, Trial Balance and Reports update automatically.

Built by Muhammad Talha Tariq.


## Textbook Tables

Cash Book/Journal is a triple-column both-sides ruled table (Date | Particulars | L/F | V/N | Cash | Bank | Discount Allowed / Discount Received) with Balance c/d, exactly like the class textbook format. Petty Cash Book: Receipt | Date | Particulars | V/N | Total | Stationery | Conveyance | Other. All journals, ledgers (two-sided Dr/Cr T-accounts) and trial balance use proper ruled tables. Rows can be added directly inside each table and existing rows edited cell-by-cell; only balanced entries save.
