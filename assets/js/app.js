"use strict";
/* HisaabPro — double-entry accounting. Data: localStorage key "hisaabpro". */
const $=s=>document.querySelector(s);
const fmt=n=>"Rs. "+Number(n||0).toLocaleString("en-PK",{maximumFractionDigits:2});
const today=()=>new Date().toISOString().slice(0,10);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const DEBIT_NORMAL=["Asset","Expense"];

/* Journal taxonomy: 6 special + 3 general */
const SPECIAL_JOURNALS=["Cash Journal","Purchase Journal","Sales Journal","Purchase Return Journal","Sales Return Journal","Petty Cash Journal"];
const GENERAL_JOURNALS=["Opening Entries","Closing Entries","Adjusting Entries","Rectification Entries","Transfer Entries","Residual Entries"];
const ALL_JOURNALS=[...SPECIAL_JOURNALS,...GENERAL_JOURNALS];
/* migrate old type names */
const TYPE_MAP={"General Journal":"Residual Entries","Sales Journal":"Sales Journal","Purchases Journal":"Purchase Journal",
 "Sales Returns Journal":"Sales Return Journal","Purchase Returns Journal":"Purchase Return Journal",
 "Cash Receipts Journal":"Cash Journal","Cash Payments Journal":"Cash Journal","Bank Journal":"Cash Journal",
 "Petty Cash Journal":"Petty Cash Journal","Opening Journal":"Opening Entries","Closing Journal":"Closing Entries",
 "Adjustment Journal":"Adjusting Entries","Adjusting Journal":"Adjusting Entries",
 "Rectification Journal":"Rectification Entries","Transfer Journal":"Transfer Entries"};

const DEFAULT_ACCOUNTS=[
 ["Cash","Asset","general"],["Petty Cash","Asset","general"],["Bank","Asset","general"],
 ["Accounts Receivable","Asset","sales"],["Inventory / Stock","Asset","general"],
 ["Furniture & Equipment","Asset","general"],["Prepaid Expenses","Asset","general"],
 ["Accounts Payable","Liability","purchase"],["Loan Payable","Liability","general"],["Accrued Expenses","Liability","general"],
 ["Capital","Capital","general"],["Drawings","Capital","general"],
 ["Sales","Income","general"],["Sales Returns","Income","general"],["Discount Received","Income","general"],["Other Income","Income","general"],
 ["Purchases","Expense","general"],["Purchase Returns","Expense","general"],["Discount Allowed","Expense","general"],
 ["Rent Expense","Expense","general"],["Salaries Expense","Expense","general"],["Utilities Expense","Expense","general"],
 ["Stationery Expense","Expense","general"],["Conveyance Expense","Expense","general"],["Miscellaneous Expense","Expense","general"],
 ["Accumulated Depreciation","Asset","general"],["Depreciation Expense","Expense","general"],
 ["Bad Debts Expense","Expense","general"],["Provision for Doubtful Debts","Liability","general"],
 ["Interest Expense","Expense","general"],["Interest Income","Income","general"],
 ["Bank Charges Expense","Expense","general"],["Accrued Income","Asset","general"],
 ["Income Received in Advance","Liability","general"],["Advertisement Expense","Expense","general"],
 ["Loss by Fire / Theft","Expense","general"],["Inventory Adjustment","Expense","general"],
 ["Cheques in Hand","Asset","general"],["Machinery","Asset","general"],["Motor Vehicle","Asset","general"],
 ["Building","Asset","general"],["Furniture & Fixtures","Asset","general"],["Computer Equipment","Asset","general"],
 ["Insurance Expense","Expense","general"],["Telephone Expense","Expense","general"],["Transport Expense","Expense","general"],
 ["Commission Income","Income","general"],["Commission Expense","Expense","general"],["Service Income","Income","general"],
 ["Cost of Sales","Expense","general"],["Suspense Account","Liability","general"],["Sales Tax / VAT Payable","Liability","general"],
 ["Wages Expense","Expense","general"],["Carriage Inwards","Expense","general"],["Carriage Outwards","Expense","general"],
 ["Opening Stock","Expense","general"],["Closing Stock","Asset","general"]
].map((a,i)=>({id:"a"+(i+1),name:a[0],type:a[1],ledger:a[2],opening:0}));

function freshState(){return{accounts:JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS)),entries:[],inventory:[],seq:1};}
function normalize(d){
  if(!d||!Array.isArray(d.accounts)||!Array.isArray(d.entries))return freshState();
  d.inventory=Array.isArray(d.inventory)?d.inventory:[];d.seq=d.seq||(d.entries.length+1);
  d.accounts.forEach(a=>{if(!a.ledger)a.ledger=/receivable/i.test(a.name)?"sales":/payable/i.test(a.name)&&!/loan/i.test(a.name)?"purchase":"general";a.opening=+a.opening||0;});
  DEFAULT_ACCOUNTS.forEach(da=>{if(!d.accounts.some(a=>a.name===da.name))d.accounts.push({...da,id:"a"+da.name.replace(/[^A-Za-z0-9]/g,"")});});
  d.entries.forEach(e=>{e.type=TYPE_MAP[e.type]||(ALL_JOURNALS.includes(e.type)?e.type:"Residual Entries");
    e.lines=(e.lines||[]).map(l=>({account:l.account,debit:+l.debit||0,credit:+l.credit||0}));});
  return d;
}
let S=freshState();
if(typeof localStorage!=="undefined"){
  try{S=normalize(JSON.parse(localStorage.getItem("hisaabpro")));}catch(e){S=freshState();}
}
function save(){if(typeof localStorage!=="undefined")localStorage.setItem("hisaabpro",JSON.stringify(S));}
const acc=id=>S.accounts.find(a=>a.id===id);
const accByName=n=>S.accounts.find(a=>a.name===n);

/* ---------- core accounting (pure, testable) ---------- */
function computeBalances(state){
  const b={};state.accounts.forEach(a=>b[a.id]={dr:0,cr:0});
  state.accounts.forEach(a=>{if(a.opening){(DEBIT_NORMAL.includes(a.type)||a.name==="Drawings")?b[a.id].dr+=+a.opening:b[a.id].cr+=+a.opening;}});
  state.entries.forEach(e=>e.lines.forEach(l=>{if(b[l.account]){b[l.account].dr+=+l.debit||0;b[l.account].cr+=+l.credit||0;}}));
  return b;
}
function netOf(a,b){const x=b[a.id]||{dr:0,cr:0};return(DEBIT_NORMAL.includes(a.type)||a.name==="Drawings")?x.dr-x.cr:x.cr-x.dr;}
function validateEntry(state,type,date,lines){
  const errs=[];
  if(!ALL_JOURNALS.includes(type))errs.push("Journal type select karen.");
  if(!date||isNaN(Date.parse(date)))errs.push("Sahi date dalen.");
  const clean=(lines||[]).filter(l=>+l.debit>0||+l.credit>0);
  if(clean.length<2)errs.push("Kam az kam 2 lines (ek Debit, ek Credit) lazmi hain.");
  const seen=new Set();let d=0,c=0;
  clean.forEach(l=>{
    const a=state.accounts.find(x=>x.id===l.account);
    if(!a)errs.push("Ek line ka account maujood nahi.");
    if(seen.has(l.account))errs.push("Ek hi account do lines mein hai — amounts ek line mein jama karen.");
    seen.add(l.account);
    if(+l.debit>0&&+l.credit>0)errs.push("Ek line mein Debit aur Credit dono nahi ho sakte.");
    if(+l.debit<0||+l.credit<0)errs.push("Amount negative nahi ho sakta.");
    d+=+l.debit||0;c+=+l.credit||0;
  });
  if(d<=0||Math.abs(d-c)>0.005)errs.push("Entry balanced nahi: total Debit ("+fmt(d)+") = total Credit ("+fmt(c)+") hona chahiye.");
  const has=(name,side)=>clean.some(l=>{const a=state.accounts.find(x=>x.id===l.account);return a&&a.name===name&&+l[side]>0;});
  const hasAny=(names,side)=>names.some(n=>has(n,side));
  if(type==="Cash Journal"&&!hasAny(["Cash","Bank"],"debit")&&!hasAny(["Cash","Bank"],"credit"))
    errs.push("Cash Journal mein Cash ya Bank ki line lazmi hai.");
  if(type==="Purchase Journal"&&!has("Purchases","debit"))errs.push("Purchase Journal mein Purchases account Debit hona chahiye.");
  if(type==="Sales Journal"&&!has("Sales","credit"))errs.push("Sales Journal mein Sales account Credit hona chahiye.");
  if(type==="Purchase Return Journal"&&!has("Purchase Returns","credit"))errs.push("Purchase Return mein Purchase Returns Credit hona chahiye.");
  if(type==="Sales Return Journal"&&!has("Sales Returns","debit"))errs.push("Sales Return mein Sales Returns Debit hona chahiye.");
  if(type==="Petty Cash Journal"&&!hasAny(["Petty Cash","Cash"],"credit"))errs.push("Petty Cash Journal mein Petty Cash (ya Cash) Credit hona chahiye.");
  return errs;
}
function trialTotals(state){
  const b=computeBalances(state);let dr=0,cr=0;
  state.accounts.forEach(a=>{const diff=b[a.id].dr-b[a.id].cr;if(diff>0)dr+=diff;else cr+=-diff;});
  return{dr,cr,balanced:Math.abs(dr-cr)<0.005};
}
if(typeof module!=="undefined"&&module.exports){module.exports={validateEntry,computeBalances,trialTotals,normalize,freshState,ALL_JOURNALS,SPECIAL_JOURNALS,GENERAL_JOURNALS,
  get TEMPLATES(){return TEMPLATES;},get tplLines(){return tplLines;}};}

const balances=()=>computeBalances(S);
const netBal=a=>netOf(a,balances());
const totalByType=t=>S.accounts.filter(a=>a.type===t).reduce((s,a)=>s+netBal(a),0);
const nameBal=n=>{const a=accByName(n);return a?netBal(a):0;};
function addEntry(date,type,narration,lines,party){
  const errs=validateEntry(S,type,date,lines);
  if(errs.length){alert(errs.join("\n"));return false;}
  S.entries.push({id:"e"+S.seq,voucher:"V-"+String(S.seq).padStart(3,"0"),date,type,narration:narration||"",party:party||"",lines});
  S.seq++;save();return true;
}
function delEntry(id){if(confirm("Ye entry delete kar dein? Ledger aur Trial Balance khud update ho jayenge.")){S.entries=S.entries.filter(e=>e.id!==id);save();render();}}
let editingId=null;
function editEntry(id){
  const e=S.entries.find(x=>x.id===id);if(!e)return;
  editingId=id;tab="New Entry";
  manual={date:e.date,type:e.type,party:e.party||"",narration:e.narration||"",
    lines:e.lines.map(l=>({account:l.account,debit:l.debit||"",credit:l.credit||""}))};
  render();window.scrollTo(0,0);
}


/* ---------- Advanced: Frank Wood topics + practice question ---------- */
function Advanced(){
 const sales=nameBal("Sales")-nameBal("Sales Returns"), purch=nameBal("Purchases")-nameBal("Purchase Returns");
 const gross=sales-purch-nameBal("Cost of Sales");
 const ca=S.accounts.filter(a=>a.type==="Asset").reduce((x,a)=>x+netBal(a),0);
 const cl=S.accounts.filter(a=>a.type==="Liability").reduce((x,a)=>x+netBal(a),0);
 const rec=S.accounts.filter(a=>a.ledger==="sales").reduce((x,a)=>x+netBal(a),0);
 const pay=S.accounts.filter(a=>a.ledger==="purchase").reduce((x,a)=>x+netBal(a),0);
 const ratio=(a,b)=>b? (a/b).toFixed(2)+" : 1":"—";
 $("#app").innerHTML=`
 <div class="panel"><h2>Practice Question — January 2026</h2>
 <p class="muted">Book-keeping practice question ki transactions ek click mein load karen, phir Journals, Ledgers, Cash Book aur Trial Balance khud check karen. Pehle apna data Export Backup se save kar len, ye maujooda entries replace kar dega.</p>
 <button class="btn" onclick="loadPractice()">Practice Question Load Karen</button></div>
 <div class="panel book"><h2 class="book-title">Trading Account (Summary)</h2>
 ${table(["Particulars","~Rs."],[["Net Sales",sales],["Less: Net Purchases",-purch],["Less: Cost of Sales",-nameBal("Cost of Sales")],["<b>Gross Profit / (Loss)</b>","<b>"+fmt(gross)+"</b>"]].map(r=>`<tr><td>${r[0]}</td><td class="num">${typeof r[1]==="number"?fmt(r[1]):r[1]}</td></tr>`).join(""))}</div>
 <div class="panel"><h2>Control Accounts</h2>
 ${table(["Control Account","~Balance"],`<tr><td>Accounts Receivable Control (Sales Ledger total)</td><td class="num">${fmt(rec)}</td></tr><tr><td>Accounts Payable Control (Purchases Ledger total)</td><td class="num">${fmt(pay)}</td></tr><tr><td>Suspense Account</td><td class="num">${fmt(nameBal("Suspense Account"))}</td></tr>`)}</div>
 <div class="panel"><h2>Accounting Ratios</h2>
 ${table(["Ratio","~Result"],`<tr><td>Current Ratio (Assets / Liabilities)</td><td class="num">${ratio(ca,cl)}</td></tr><tr><td>Gross Profit % (Gross Profit / Net Sales)</td><td class="num">${sales?(gross/sales*100).toFixed(1)+"%":"—"}</td></tr><tr><td>Receivables / Sales</td><td class="num">${sales?(rec/sales*100).toFixed(1)+"%":"—"}</td></tr>`)}</div>
 <div class="panel"><h2>Bank Reconciliation</h2><div class="grid">
 <label>Bank Statement Balance<input type="number" id="brStmt" step="any"></label>
 <label>Unpresented Cheques<input type="number" id="brUnp" step="any" value="0"></label>
 <label>Uncredited Deposits<input type="number" id="brUnc" step="any" value="0"></label></div>
 <button class="btn" onclick="bankRec()">Reconcile</button><p id="brOut" class="muted">Cash Book Bank balance: <b>${fmt(nameBal("Bank"))}</b></p></div>
 <div class="panel"><h2>Depreciation Calculator</h2><div class="grid">
 <label>Cost<input type="number" id="depCost" step="any"></label><label>Rate %<input type="number" id="depRate" step="any"></label>
 <label>Years<input type="number" id="depYears" value="3"></label>
 <label>Method<select id="depMethod"><option value="sl">Straight Line</option><option value="rb">Reducing Balance</option></select></label></div>
 <button class="btn" onclick="depCalc()">Calculate</button><div id="depOut"></div></div>
 <div class="panel"><h2>Stock Valuation (FIFO / Weighted Average)</h2><div class="grid">
 <label>Units Bought<input type="number" id="stQty" step="any"></label><label>Cost per Unit<input type="number" id="stCost" step="any"></label>
 <label>Units Sold<input type="number" id="stSold" step="any"></label></div>
 <button class="btn" onclick="stockCalc()">Calculate</button><p id="stOut" class="muted"></p></div>
 <div class="panel"><h2>Sales Tax / VAT &amp; Payroll</h2><div class="grid">
 <label>Amount (excl. tax)<input type="number" id="vatAmt" step="any"></label><label>Tax Rate %<input type="number" id="vatRate" value="18" step="any"></label>
 <label>Gross Salary<input type="number" id="payGross" step="any"></label><label>Deductions<input type="number" id="payDed" step="any" value="0"></label></div>
 <button class="btn" onclick="vatPayCalc()">Calculate</button><p id="vatOut" class="muted"></p></div>`;
}
function bankRec(){const adj=(+$("#brStmt").value||0)-(+$("#brUnp").value||0)+(+$("#brUnc").value||0);
 $("#brOut").innerHTML=`Adjusted Bank Balance: <b>${fmt(adj)}</b> | Cash Book Bank: <b>${fmt(nameBal("Bank"))}</b> | Difference: <b>${fmt(adj-nameBal("Bank"))}</b>`;}
function depCalc(){let bal=+$("#depCost").value||0;const rate=(+$("#depRate").value||0)/100,yrs=+$("#depYears").value||0,m=$("#depMethod").value;let rows="";
 for(let y=1;y<=yrs;y++){const dep=m==="sl"?(+$("#depCost").value||0)*rate:bal*rate;bal-=dep;rows+=`<tr><td>Year ${y}</td><td class="num">${fmt(dep)}</td><td class="num">${fmt(bal)}</td></tr>`;}
 $("#depOut").innerHTML=table(["Year","~Depreciation","~Book Value"],rows);}
function stockCalc(){const q=+$("#stQty").value||0,c=+$("#stCost").value||0,sold=+$("#stSold").value||0;
 $("#stOut").innerHTML=`Closing Stock: <b>${Math.max(q-sold,0)} units</b> = <b>${fmt(Math.max(q-sold,0)*c)}</b> (single purchase rate par FIFO aur Weighted Average barabar hote hain).`;}
function vatPayCalc(){const a=+$("#vatAmt").value||0,r=(+$("#vatRate").value||0)/100;
 $("#vatOut").innerHTML=`Tax: <b>${fmt(a*r)}</b> | Total incl. tax: <b>${fmt(a*(1+r))}</b> | Net Salary: <b>${fmt((+$("#payGross").value||0)-(+$("#payDed").value||0))}</b>`;}
function loadPractice(){
 if(!confirm("Practice question load karne se maujooda entries replace ho jayengi. Pehle backup export kar liya?"))return;
 const keep=S.accounts;S=freshState();S.accounts=keep;S.entries=[];S.seq=1;
 const E=(date,type,narr,party,pairs)=>{const lines=pairs.map(x=>({account:accByName(x[0]).id,debit:x[1]||0,credit:x[2]||0}));
  S.entries.push({id:"e"+S.seq,voucher:"V-"+String(S.seq).padStart(3,"0"),date,type,narration:narr,party:party||"",lines});S.seq++;};
 E("2026-01-01","Cash Journal","Started business with cash","",[["Cash",500000],["Capital",0,500000]]);
 E("2026-01-02","Cash Journal","Opened bank account, cash deposited","",[["Bank",300000],["Cash",0,300000]]);
 E("2026-01-03","Purchase Journal","Goods bought on credit","Ahmed Traders",[["Purchases",120000],["Accounts Payable",0,120000]]);
 E("2026-01-04","Purchase Journal","Goods bought on credit","Bilal & Co.",[["Purchases",80000],["Accounts Payable",0,80000]]);
 E("2026-01-05","Sales Journal","Goods sold on credit","Hassan Store",[["Accounts Receivable",150000],["Sales",0,150000]]);
 E("2026-01-05","Residual Entries","Cost of goods sold","Hassan Store",[["Cost of Sales",120000],["Inventory / Stock",0,120000]]);
 E("2026-01-06","Sales Journal","Goods sold on credit","Usman Enterprises",[["Accounts Receivable",90000],["Sales",0,90000]]);
 E("2026-01-06","Residual Entries","Cost of goods sold","Usman Enterprises",[["Cost of Sales",80000],["Inventory / Stock",0,80000]]);
 E("2026-01-07","Purchase Return Journal","Goods returned to supplier","Ahmed Traders",[["Accounts Payable",10000],["Purchase Returns",0,10000]]);
 E("2026-01-08","Sales Return Journal","Goods returned by customer","Hassan Store",[["Sales Returns",15000],["Accounts Receivable",0,15000]]);
 E("2026-01-08","Residual Entries","Returned goods back to stock","Hassan Store",[["Inventory / Stock",13000],["Cost of Sales",0,13000]]);
 E("2026-01-10","Cash Journal","Cash sales","",[["Cash",70000],["Sales",0,70000]]);
 E("2026-01-11","Cash Journal","Paid supplier by cheque","Ahmed Traders",[["Accounts Payable",110000],["Bank",0,110000]]);
 E("2026-01-12","Cash Journal","Cheque received from customer","Hassan Store",[["Bank",120000],["Accounts Receivable",0,120000]]);
 E("2026-01-13","Cash Journal","Transportation charges paid","",[["Transport Expense",5000],["Cash",0,5000]]);
 E("2026-01-14","Cash Journal","Office rent paid by cheque","",[["Rent Expense",20000],["Bank",0,20000]]);
 E("2026-01-15","Cash Journal","Salaries paid","",[["Salaries Expense",25000],["Cash",0,25000]]);
 E("2026-01-25","Cash Journal","Cash received from customer","Usman Enterprises",[["Cash",90000],["Accounts Receivable",0,90000]]);
 save();tab="Trial Balance";render();
}

/* ---------- navigation ---------- */
let tab="Dashboard",journalTab="Cash Journal",ledgerTab="general",ledgerAccount="";
const TABS=["Dashboard","New Entry","All Entries","Journals","Cash Book","Ledgers","Trial Balance","Chart of Accounts","Receivables & Payables","Inventory","Reports","Advanced"];
function render(){
  $("#nav").innerHTML=TABS.map(t=>`<button class="${t===tab?"active":""}" onclick="tab='${t}';render()">${t}</button>`).join("");
  ({"Dashboard":Dashboard,"New Entry":NewEntry,"All Entries":AllEntries,"Journals":Journals,"Cash Book":CashBook,
    "Ledgers":Ledgers,"Trial Balance":TrialBalance,"Chart of Accounts":Chart,
    "Receivables & Payables":RecPay,"Inventory":Inventory,"Reports":Reports,"Advanced":Advanced})[tab]();
}
const table=(heads,rows)=>`<div class="table-wrap"><table><tr>${heads.map(h=>`<th${h.startsWith("~")?' class="num"':""}>${h.replace("~","")}</th>`).join("")}</tr>${rows}</table></div>`;

/* ---------- Dashboard + Quick Entry ---------- */
const QUICK={
 "Capital Introduced (Cash)":["Cash","Capital","Opening Entries","Capital introduced"],
 "Capital Introduced (Bank)":["Bank","Capital","Opening Entries","Capital introduced in bank"],
 "Cash Sales":["Cash","Sales","Sales Journal","Cash sales"],
 "Credit Sales":["Accounts Receivable","Sales","Sales Journal","Credit sales"],
 "Cash Purchases":["Purchases","Cash","Purchase Journal","Cash purchases of goods"],
 "Credit Purchases":["Purchases","Accounts Payable","Purchase Journal","Credit purchases of goods"],
 "Sales Return (Credit)":["Sales Returns","Accounts Receivable","Sales Return Journal","Goods returned by customer"],
 "Purchase Return (Credit)":["Accounts Payable","Purchase Returns","Purchase Return Journal","Goods returned to supplier"],
 "Received from Customer":["Cash","Accounts Receivable","Cash Journal","Received from customer"],
 "Paid to Supplier":["Accounts Payable","Cash","Cash Journal","Paid to supplier"],
 "Rent Paid":["Rent Expense","Cash","Cash Journal","Rent paid"],
 "Salaries Paid":["Salaries Expense","Cash","Cash Journal","Salaries paid"],
 "Petty Cash Given":["Petty Cash","Cash","Cash Journal","Petty cash float given"],
 "Stationery (Petty)":["Stationery Expense","Petty Cash","Petty Cash Journal","Stationery bought from petty cash"],
 "Conveyance (Petty)":["Conveyance Expense","Petty Cash","Petty Cash Journal","Conveyance paid from petty cash"],
 "Loan Received":["Bank","Loan Payable","Residual Entries","Loan received"],
 "Drawings (Cash)":["Drawings","Cash","Residual Entries","Owner drawings"],
 "Cash Deposited in Bank":["Bank","Cash","Cash Journal","Contra: cash deposited in bank"],
 "Cash Withdrawn from Bank":["Cash","Bank","Cash Journal","Contra: cash withdrawn from bank"]};
function quick(k){
  const amt=parseFloat(prompt(k+" — amount (Rs.):"));
  if(!amt||amt<=0)return;
  const[d,c,type,n]=QUICK[k];
  if(addEntry(today(),type,n,[{account:accByName(d).id,debit:amt,credit:0},{account:accByName(c).id,debit:0,credit:amt}]))render();
}
function Dashboard(){
  const inc=totalByType("Income"),exp=totalByType("Expense"),profit=inc-exp;
  const assets=totalByType("Asset"),liab=totalByType("Liability"),cap=totalByType("Capital");
  const eq=Math.abs(assets-(liab+cap+profit))<0.01;
  const rec=S.accounts.filter(a=>a.ledger==="sales").reduce((s,a)=>s+netBal(a),0);
  const pay=S.accounts.filter(a=>a.ledger==="purchase").reduce((s,a)=>s+netBal(a),0);
  $("#app").innerHTML=`
  <div class="cards">${[["Cash in Hand",nameBal("Cash")],["Petty Cash",nameBal("Petty Cash")],["Bank Balance",nameBal("Bank")],
   ["Receivables",rec],["Payables",pay],["Inventory Value",S.inventory.reduce((s,i)=>s+i.qty*i.cost,0)],
   [profit>=0?"Net Profit":"Net Loss",Math.abs(profit)]].map(c=>`<div class="card"><h3>${c[0]}</h3><div class="v">${fmt(c[1])}</div></div>`).join("")}</div>
  <div class="panel"><h2>Accounting Equation</h2>
   <p>Assets <b>${fmt(assets)}</b> = Liabilities <b>${fmt(liab)}</b> + Capital <b>${fmt(cap)}</b> + Profit <b>${fmt(profit)}</b>
   &nbsp;<span class="${eq?"balanced":"unbalanced"}">${eq?"✓ Balanced":"✗ Not balanced — opening balances check karen"}</span></p></div>
  <div class="panel"><h2>Quick Entry</h2><p class="muted">One tap = balanced double entry, sahi journal mein khud chali jayegi. Amount poocha jayega.</p>
   <div class="quick">${Object.keys(QUICK).map(k=>`<button onclick="quick('${k}')">${k}</button>`).join("")}</div></div>
  <div class="panel"><h2>HisaabPro — Complete Accounting System</h2>
   <div class="feature-grid">
    <div><h3>7 Journals</h3><p class="muted">Special: Cash, Purchase, Sales, Purchase Return, Sales Return, Petty Cash. General: Opening, Closing, Residual, Adjusting, Rectification, Transfer.</p></div>
    <div><h3>3 Ledgers</h3><p class="muted">Sales Ledger, Purchase Ledger aur General Ledger — textbook Dr/Cr tables, running balance ke saath.</p></div>
    <div><h3>Har Entry</h3><p class="muted">58 ready entry templates + manual compound entry. Unbalanced entry save hi nahi hoti.</p></div>
    <div><h3>Books &amp; Reports</h3><p class="muted">Triple-column Cash Book, Petty Cash Book, Trial Balance, Receivables, Payables, Inventory, Income Statement, Balance Sheet.</p></div>
   </div></div>
  <div class="panel"><h2>Recent Entries</h2>${generalTable([...S.entries].slice(-8).reverse())}</div>`;
}

/* ---------- Journals: 6 special + 3 general, each with its own table ---------- */
let jLines=2;
const entriesOf=type=>S.entries.filter(e=>e.type===type);
const lineAmt=(e,name,side)=>e.lines.filter(l=>acc(l.account)?.name===name).reduce((s,l)=>s+(+l[side]||0),0);
const otherNames=(e,exclude)=>e.lines.filter(l=>!exclude.includes(acc(l.account)?.name)).map(l=>acc(l.account)?.name).join(", ");
function Journals(){
  const btn=t=>`<button class="${t===journalTab?"active":""}" onclick="journalTab='${t}';jLines=2;Journals()">${t}</button>`;
  $("#app").innerHTML=`
  <div class="panel"><h2>Journals</h2>
   <p class="group-label">Special Journals</p><div class="subnav">${SPECIAL_JOURNALS.map(btn).join("")}</div>
   <p class="group-label">General Journal</p><div class="subnav">${GENERAL_JOURNALS.map(btn).join("")}</div>
   ${journalTab==="Closing Entries"?`<button class="btn" onclick="autoClosing()">Auto Closing Entry banayen (Income/Expense → Capital)</button>
   <p class="muted">Saaray Income aur Expense accounts band karke profit/loss Capital mein transfer kar deta hai. Balanced entry khud banti hai.</p>`:""}
  </div>
  <div class="panel"><h2>New Entry — ${journalTab}</h2>
   <div class="grid">
    <label>Date<input type="date" id="jdate" value="${today()}"></label>
    <label>Party / Customer / Supplier<input id="jparty" placeholder="e.g. Ahmed Traders"></label>
    <label>Narration<input id="jnarr" placeholder="e.g. Goods sold on credit"></label>
   </div>
   ${table(["Account","~Debit (Rs.)","~Credit (Rs.)"],
     Array.from({length:jLines},(_,i)=>`<tr><td><select id="ja${i}">${S.accounts.map(a=>`<option value="${a.id}">${esc(a.name)} (${a.type})</option>`).join("")}</select></td>
      <td><input type="number" id="jd${i}" min="0" step="any" oninput="jTotals()"></td>
      <td><input type="number" id="jc${i}" min="0" step="any" oninput="jTotals()"></td></tr>`).join("")+
     `<tr class="total"><td>Total</td><td class="num" id="jtd">Rs. 0</td><td class="num" id="jtc">Rs. 0</td></tr>`)}
   <p id="jmsg" class="muted"></p>
   <button class="btn alt" onclick="jLines++;Journals()">+ Add Line</button>
   <button class="btn" onclick="saveJournal()">Save Entry</button>
   <p class="muted">Galti se bachao: unbalanced entry, ek line mein Debit+Credit, ya journal ke rule ke khilaf entry save nahi hogi — wajah screen par likhi aayegi.</p>
  </div>
  <div class="panel"><h2>${journalTab} — Table</h2>${journalTable(journalTab)}</div>`;
  jTotals();
}
function jTotals(){
  let d=0,c=0;
  for(let i=0;i<jLines;i++){d+=+($("#jd"+i)?.value||0);c+=+($("#jc"+i)?.value||0);}
  if($("#jtd")){$("#jtd").textContent=fmt(d);$("#jtc").textContent=fmt(c);
   $("#jmsg").innerHTML=(d>0&&Math.abs(d-c)<0.005)?'<span class="balanced">✓ Balanced — save kar sakte hain</span>':'<span class="unbalanced">Total Debit aur total Credit barabar hona chahiye</span>';}
}
function saveJournal(){
  const lines=[];
  for(let i=0;i<jLines;i++){const dr=+($("#jd"+i).value||0),cr=+($("#jc"+i).value||0);
    if(dr||cr)lines.push({account:$("#ja"+i).value,debit:dr,credit:cr});}
  const errs=validateEntry(S,journalTab,$("#jdate").value,lines);
  if(errs.length){alert(errs.join("\n"));return;}
  if(addEntry($("#jdate").value,journalTab,$("#jnarr").value,lines,$("#jparty").value)){jLines=2;Journals();}
}
function autoClosing(){
  const b=balances(),lines=[];let profit=0;
  S.accounts.filter(a=>a.type==="Income"||a.type==="Expense").forEach(a=>{
    const diff=b[a.id].dr-b[a.id].cr; /* debit balance >0 */
    if(Math.abs(diff)<0.005)return;
    if(a.type==="Income")profit+=-diff;else profit-=diff;
    lines.push(diff>0?{account:a.id,debit:0,credit:diff}:{account:a.id,debit:-diff,credit:0});
  });
  if(!lines.length){alert("Band karne ke liye koi Income/Expense balance nahi hai.");return;}
  const cap=accByName("Capital");
  if(Math.abs(profit)>=0.005)lines.push(profit>0?{account:cap.id,debit:0,credit:profit}:{account:cap.id,debit:-profit,credit:0});
  if(addEntry(today(),"Closing Entries","Closing entries: profit/loss transferred to Capital",lines))Journals();
}
function delBtn(e){return `<button class="btn alt" onclick="editEntry('${e.id}')">Edit</button><button class="btn danger" onclick="delEntry('${e.id}')">Delete</button>`;}
function journalTable(type){
  const list=entriesOf(type);
  if(!list.length)return `<p class="muted">Is journal mein abhi koi entry nahi. Upar se pehli entry dalen ya Dashboard ki Quick Entry use karen.</p>`;
  if(type==="Cash Journal"){
    let tcD=0,tbD=0,tDa=0,tcC=0,tbC=0,tDr=0;
    const rows=list.map(e=>{
      const cD=lineAmt(e,"Cash","debit"),bD=lineAmt(e,"Bank","debit"),da=lineAmt(e,"Discount Allowed","debit");
      const cC=lineAmt(e,"Cash","credit"),bC=lineAmt(e,"Bank","credit"),dr=lineAmt(e,"Discount Received","credit");
      tcD+=cD;tbD+=bD;tDa+=da;tcC+=cC;tbC+=bC;tDr+=dr;
      return `<tr><td>${e.date}</td><td>${e.voucher}</td><td>${esc(otherNames(e,["Cash","Bank","Discount Allowed","Discount Received"])||"Contra")}${e.party?" — "+esc(e.party):""}<br><span class="muted">${esc(e.narration)}</span></td>
       <td class="num">${cD?fmt(cD):""}</td><td class="num">${bD?fmt(bD):""}</td><td class="num">${da?fmt(da):""}</td>
       <td class="num">${cC?fmt(cC):""}</td><td class="num">${bC?fmt(bC):""}</td><td class="num">${dr?fmt(dr):""}</td><td>${delBtn(e)}</td></tr>`;}).join("");
    return table(["Date","V/N","Particulars","~Cash Dr","~Bank Dr","~Discount Allowed","~Cash Cr","~Bank Cr","~Discount Received",""],
      rows+`<tr class="total"><td colspan="3">Total</td><td class="num">${fmt(tcD)}</td><td class="num">${fmt(tbD)}</td><td class="num">${fmt(tDa)}</td><td class="num">${fmt(tcC)}</td><td class="num">${fmt(tbC)}</td><td class="num">${fmt(tDr)}</td><td></td></tr>`);
  }
  if(type==="Purchase Journal"||type==="Sales Journal"||type==="Purchase Return Journal"||type==="Sales Return Journal"){
    const conf={"Purchase Journal":["Purchases","debit","Supplier","Invoice No."],
      "Sales Journal":["Sales","credit","Customer","Invoice No."],
      "Purchase Return Journal":["Purchase Returns","credit","Supplier","Debit Note No."],
      "Sales Return Journal":["Sales Returns","debit","Customer","Credit Note No."]}[type];
    let total=0;
    const rows=list.map(e=>{const amt=lineAmt(e,conf[0],conf[1]);total+=amt;
      return `<tr><td>${e.date}</td><td>${e.voucher}</td><td>${esc(e.party||otherNames(e,[conf[0]]))}</td>
       <td>${esc(e.narration)}</td><td class="num">${fmt(amt)}</td><td>${delBtn(e)}</td></tr>`;}).join("");
    return table(["Date",conf[3],conf[2],"Particulars","~Amount (Rs.)",""],
      rows+`<tr class="total"><td colspan="4">Total</td><td class="num">${fmt(total)}</td><td></td></tr>`);
  }
  if(type==="Petty Cash Journal"){
    let tt=0,ts=0,tc=0,to=0;
    const rows=list.map(e=>{
      const total=lineAmt(e,"Petty Cash","credit")+lineAmt(e,"Cash","credit");
      const st=lineAmt(e,"Stationery Expense","debit"),cv=lineAmt(e,"Conveyance Expense","debit");
      const other=Math.max(0,total-st-cv);tt+=total;ts+=st;tc+=cv;to+=other;
      return `<tr><td>${e.date}</td><td>${e.voucher}</td><td>${esc(otherNames(e,["Petty Cash","Cash"]))}<br><span class="muted">${esc(e.narration)}</span></td>
       <td class="num">${fmt(total)}</td><td class="num">${st?fmt(st):""}</td><td class="num">${cv?fmt(cv):""}</td><td class="num">${other?fmt(other):""}</td><td>${delBtn(e)}</td></tr>`;}).join("");
    return table(["Date","V/N","Particulars","~Total","~Stationery","~Conveyance","~Other",""],
      rows+`<tr class="total"><td colspan="3">Total</td><td class="num">${fmt(tt)}</td><td class="num">${fmt(ts)}</td><td class="num">${fmt(tc)}</td><td class="num">${fmt(to)}</td><td></td></tr>`);
  }
  return generalTable([...list].reverse());
}
function generalTable(list){
  if(!list.length)return `<p class="muted">Abhi koi entry nahi.</p>`;
  const rows=list.map(e=>e.lines.map((l,i)=>`<tr>
    ${i===0?`<td rowspan="${e.lines.length}">${e.date}</td><td rowspan="${e.lines.length}">${e.voucher}</td><td rowspan="${e.lines.length}"><span class="badge">${esc(e.type)}</span></td>`:""}
    <td>${l.credit?"&nbsp;&nbsp;&nbsp;To ":""}${esc(acc(l.account)?.name||"?")}${i===e.lines.length-1&&e.narration?`<br><span class="muted">(${esc(e.narration)}${e.party?" — "+esc(e.party):""})</span>`:""}</td>
    <td class="num">${l.debit?fmt(l.debit):""}</td><td class="num">${l.credit?fmt(l.credit):""}</td>
    ${i===0?`<td rowspan="${e.lines.length}">${delBtn(e)}</td>`:""}</tr>`).join("")).join("");
  return table(["Date","Voucher","Journal","Particulars","~Debit","~Credit",""],rows);
}

/* ---------- Cash Book (triple column, class format) ---------- */
function CashBook(){
  const L=[],R=[];let lc=0,lb=0,ld=0,rc=0,rb=0,rd=0;
  S.entries.forEach(e=>{
    const cD=lineAmt(e,"Cash","debit"),bD=lineAmt(e,"Bank","debit"),da=lineAmt(e,"Discount Allowed","debit");
    const cC=lineAmt(e,"Cash","credit"),bC=lineAmt(e,"Bank","credit"),dr=lineAmt(e,"Discount Received","credit");
    if(cD||bD||da){L.push([e.date,otherNames(e,["Cash","Bank","Discount Allowed"])||"Contra",e.voucher,cD,bD,da]);lc+=cD;lb+=bD;ld+=da;}
    if(cC||bC||dr){R.push([e.date,otherNames(e,["Cash","Bank","Discount Received"])||"Contra",e.voucher,cC,bC,dr]);rc+=cC;rb+=bC;rd+=dr;}
  });
  const n=Math.max(L.length,R.length);let rows="";
  for(let i=0;i<n;i++){const a=L[i],b=R[i];
    rows+=`<tr><td>${a?a[0]:""}</td><td>${a?esc(a[1]):""}</td><td>${a?a[2]:""}</td>
     <td class="num">${a&&a[3]?fmt(a[3]):""}</td><td class="num">${a&&a[4]?fmt(a[4]):""}</td><td class="num">${a&&a[5]?fmt(a[5]):""}</td>
     <td>${b?b[0]:""}</td><td>${b?esc(b[1]):""}</td><td>${b?b[2]:""}</td>
     <td class="num">${b&&b[3]?fmt(b[3]):""}</td><td class="num">${b&&b[4]?fmt(b[4]):""}</td><td class="num">${b&&b[5]?fmt(b[5]):""}</td></tr>`;}
  $("#app").innerHTML=`<div class="panel"><h2>Cash Book / Journal (Triple Column)</h2>
   <p class="muted">Left = receipts (Dr), Right = payments (Cr). Balance c/d: Cash <b>${fmt(lc-rc)}</b>, Bank <b>${fmt(lb-rb)}</b>.</p>
   ${table(["Date","Particulars","V/N","~Cash (Rs.)","~Bank (Rs.)","~Discount Allowed","Date","Particulars","V/N","~Cash (Rs.)","~Bank (Rs.)","~Discount Received"],
     rows+`<tr class="total"><td colspan="3">Total</td><td class="num">${fmt(lc)}</td><td class="num">${fmt(lb)}</td><td class="num">${fmt(ld)}</td>
      <td colspan="3">Total</td><td class="num">${fmt(rc)}</td><td class="num">${fmt(rb)}</td><td class="num">${fmt(rd)}</td></tr>`)}
  </div>
  <div class="panel"><h2>Petty Cash Book</h2><p class="muted">Petty Cash balance: <b>${fmt(nameBal("Petty Cash"))}</b></p>${journalTable("Petty Cash Journal")}</div>`;
}

/* ---------- Ledgers: Sales / Purchase / General ---------- */
const LEDGERS={sales:"Sales Ledger (Customers / Receivables)",purchase:"Purchase Ledger (Suppliers / Payables)",general:"General Ledger"};
function Ledgers(){
  const accounts=S.accounts.filter(a=>(a.ledger||"general")===ledgerTab);
  if(!accounts.some(a=>a.id===ledgerAccount))ledgerAccount=accounts[0]?.id||"";
  const b=balances();
  const summary=accounts.map(a=>`<tr><td>${esc(a.name)}</td><td>${a.type}</td>
    <td class="num">${fmt(b[a.id].dr)}</td><td class="num">${fmt(b[a.id].cr)}</td>
    <td class="num">${fmt(Math.abs(b[a.id].dr-b[a.id].cr))} ${b[a.id].dr>=b[a.id].cr?"Dr":"Cr"}</td>
    <td><button class="btn alt" onclick="ledgerAccount='${a.id}';Ledgers()">Open</button></td></tr>`).join("");
  let detail="";
  const a=acc(ledgerAccount);
  if(a){
    let run=(DEBIT_NORMAL.includes(a.type)||a.name==="Drawings")?a.opening:-a.opening;
    const rows=[];
    if(a.opening)rows.push(`<tr><td>—</td><td>Balance b/d (opening)</td><td>—</td><td class="num"></td><td class="num"></td><td class="num">${fmt(Math.abs(run))} ${run>=0?"Dr":"Cr"}</td></tr>`);
    S.entries.forEach(e=>e.lines.filter(l=>l.account===a.id).forEach(l=>{
      run+=(+l.debit||0)-(+l.credit||0);
      const opp=e.lines.filter(x=>x.account!==a.id).map(x=>acc(x.account)?.name).join(", ");
      rows.push(`<tr><td>${e.date}</td><td>${l.debit?"To":"By"} ${esc(opp)}<br><span class="muted">${esc(e.narration)}</span></td>
       <td>${esc(e.type)}<br><span class="muted">${e.voucher}</span></td>
       <td class="num">${l.debit?fmt(l.debit):""}</td><td class="num">${l.credit?fmt(l.credit):""}</td>
       <td class="num">${fmt(Math.abs(run))} ${run>=0?"Dr":"Cr"}</td></tr>`);}));
    detail=`<div class="panel"><h2>${esc(a.name)} — Ledger Account</h2>
     ${rows.length?table(["Date","Particulars","Journal / Voucher","~Debit","~Credit","~Balance"],rows.join("")):'<p class="muted">Is account mein abhi koi entry nahi.</p>'}</div>`;
  }
  $("#app").innerHTML=`<div class="panel"><h2>Ledgers</h2>
   <div class="subnav">${Object.keys(LEDGERS).map(k=>`<button class="${k===ledgerTab?"active":""}" onclick="ledgerTab='${k}';ledgerAccount='';Ledgers()">${LEDGERS[k]}</button>`).join("")}</div>
   <p class="muted">Customer accounts Sales Ledger mein, supplier accounts Purchase Ledger mein, baaki sab General Ledger mein. Naya customer/supplier Chart of Accounts se add karen aur uski ledger select karen.</p>
   ${accounts.length?table(["Account","Type","~Total Debit","~Total Credit","~Balance",""],summary):'<p class="muted">Is ledger mein koi account nahi.</p>'}
  </div>${detail}`;
}

/* ---------- Trial Balance ---------- */
function TrialBalance(){
  const b=balances(),t=trialTotals(S);
  const rows=S.accounts.map(a=>{const diff=b[a.id].dr-b[a.id].cr;
    if(Math.abs(diff)<0.005)return "";
    return `<tr><td>${esc(a.name)}</td><td>${a.type}</td><td>${LEDGERS[a.ledger||"general"].split(" (")[0]}</td>
     <td class="num">${diff>0?fmt(diff):""}</td><td class="num">${diff<0?fmt(-diff):""}</td></tr>`;}).join("");
  $("#app").innerHTML=`<div class="panel"><h2>Trial Balance</h2>
   ${table(["Account","Type","Ledger","~Debit (Rs.)","~Credit (Rs.)"],
     rows+`<tr class="total"><td colspan="3">Total</td><td class="num">${fmt(t.dr)}</td><td class="num">${fmt(t.cr)}</td></tr>`)}
   <p class="${t.balanced?"balanced":"unbalanced"}">${t.balanced?"✓ Trial Balance balanced hai — Debit = Credit":"✗ Balanced nahi — opening balances check karen (har entry to balanced hi save hoti hai)"}</p>
   <button class="btn" onclick="downloadCSV()">CSV Download</button></div>`;
}
function downloadCSV(){
  const b=balances();let csv="Account,Type,Ledger,Debit,Credit\n";
  S.accounts.forEach(a=>{const diff=b[a.id].dr-b[a.id].cr;
    csv+=`"${a.name}",${a.type},${a.ledger||"general"},${diff>0?diff.toFixed(2):""},${diff<0?(-diff).toFixed(2):""}\n`;});
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
  a.download="hisaabpro-trial-balance.csv";a.click();URL.revokeObjectURL(a.href);
}

/* ---------- Chart of Accounts ---------- */
function Chart(){
  const b=balances();
  const rows=S.accounts.map(a=>`<tr><td>${esc(a.name)}</td><td>${a.type}</td><td>${LEDGERS[a.ledger||"general"].split(" (")[0]}</td>
    <td class="num">${a.opening?fmt(a.opening):"—"}</td><td class="num">${fmt(Math.abs(b[a.id].dr-b[a.id].cr))} ${b[a.id].dr>=b[a.id].cr?"Dr":"Cr"}</td>
    <td><button class="btn alt" onclick="editAccount('${a.id}')">Edit</button><button class="btn danger" onclick="delAccount('${a.id}')">Delete</button></td></tr>`).join("");
  $("#app").innerHTML=`<div class="panel"><h2>Chart of Accounts</h2>
   <p class="muted">Assets, Liabilities, Capital, Income, Expenses. Customer ke liye ledger = Sales, supplier ke liye = Purchase select karen. Opening balances ka total Debit = Credit hona chahiye, warna Trial Balance balanced nahi hoga.</p>
   ${table(["Account","Type","Ledger","~Opening","~Balance",""],rows)}</div>
  <div class="panel"><h2>Naya Account Add Karen</h2>
   <div class="grid">
    <label>Account Name<input id="aname" placeholder="e.g. Ahmed Traders"></label>
    <label>Type<select id="atype">${["Asset","Liability","Capital","Income","Expense"].map(t=>`<option>${t}</option>`).join("")}</select></label>
    <label>Ledger<select id="aledger"><option value="general">General Ledger</option><option value="sales">Sales Ledger (Customer)</option><option value="purchase">Purchase Ledger (Supplier)</option></select></label>
    <label>Opening Balance (Rs.)<input type="number" id="aopen" min="0" step="any" value="0"></label>
   </div>
   <button class="btn" onclick="addAccount()">Add Account</button></div>`;
}
function editAccount(id){
  const a=acc(id);if(!a)return;
  const name=prompt("Account ka naam:",a.name);if(!name||!name.trim())return;
  if(S.accounts.some(x=>x.id!==id&&x.name.toLowerCase()===name.trim().toLowerCase())){alert("Ye naam pehle se maujood hai.");return;}
  const opening=parseFloat(prompt("Opening balance (Rs.):",a.opening));
  if(isNaN(opening)||opening<0){alert("Opening balance sahi dalen.");return;}
  a.name=name.trim();a.opening=opening;save();Chart();
}
function delAccount(id){
  if(S.entries.some(e=>e.lines.some(l=>l.account===id))){alert("Is account mein entries hain — pehle wo entries delete/edit karen, phir account delete hoga.");return;}
  if(confirm("Ye account delete kar dein?")){S.accounts=S.accounts.filter(a=>a.id!==id);save();Chart();}
}
function addAccount(){
  const name=$("#aname").value.trim(),opening=+($("#aopen").value||0);
  if(!name){alert("Account ka naam likhen.");return;}
  if(S.accounts.some(a=>a.name.toLowerCase()===name.toLowerCase())){alert("Ye account pehle se maujood hai.");return;}
  if(opening<0){alert("Opening balance negative nahi ho sakta.");return;}
  S.accounts.push({id:"a"+Date.now(),name,type:$("#atype").value,ledger:$("#aledger").value,opening});
  save();Chart();
}

/* ---------- Receivables & Payables ---------- */
function RecPay(){
  const sec=(title,ledger)=>{const list=S.accounts.filter(a=>a.ledger===ledger);
    const total=list.reduce((s,a)=>s+netBal(a),0);
    return `<div class="panel"><h2>${title}</h2>
     ${list.length?table(["Account","~Balance"],list.map(a=>`<tr><td>${esc(a.name)}</td><td class="num">${fmt(netBal(a))}</td></tr>`).join("")+
       `<tr class="total"><td>Total</td><td class="num">${fmt(total)}</td></tr>`):'<p class="muted">Koi account nahi.</p>'}</div>`;};
  $("#app").innerHTML=sec("Accounts Receivable (Sales Ledger)","sales")+sec("Accounts Payable (Purchase Ledger)","purchase");
}

/* ---------- Inventory / Goods ---------- */
function Inventory(){
  const rows=S.inventory.map((i,x)=>`<tr><td>${esc(i.name)}</td><td class="num">${i.qty}</td>
    <td class="num">${fmt(i.cost)}</td><td class="num">${fmt(i.qty*i.cost)}</td>
    <td><button class="btn alt" onclick="stock(${x},1)">Stock In</button>
        <button class="btn alt" onclick="stock(${x},-1)">Stock Out</button>
        <button class="btn danger" onclick="delItem(${x})">Delete</button></td></tr>`).join("");
  const total=S.inventory.reduce((s,i)=>s+i.qty*i.cost,0);
  $("#app").innerHTML=`<div class="panel"><h2>Inventory / Goods</h2>
   ${S.inventory.length?table(["Item","~Qty","~Unit Cost","~Value",""],rows+
     `<tr class="total"><td colspan="3">Total Inventory Value</td><td class="num">${fmt(total)}</td><td></td></tr>`)
     :'<p class="muted">Abhi koi item nahi. Neeche se add karen.</p>'}</div>
  <div class="panel"><h2>Naya Item</h2><div class="grid">
    <label>Item Name<input id="iname" placeholder="e.g. Rice 25kg bag"></label>
    <label>Quantity<input type="number" id="iqty" min="0" step="any"></label>
    <label>Unit Cost (Rs.)<input type="number" id="icost" min="0" step="any"></label></div>
   <button class="btn" onclick="addItem()">Add Item</button>
   <p class="muted">Stock ki accounting adjustment (closing stock, shortage, increase) ke liye <b>New Entry</b> tab mein Inventory templates hain.</p></div>`;
}
function addItem(){
  const name=$("#iname").value.trim(),qty=+($("#iqty").value||0),cost=+($("#icost").value||0);
  if(!name||qty<0||cost<0){alert("Item ka naam, quantity aur cost sahi dalen.");return;}
  S.inventory.push({name,qty,cost});save();Inventory();
}
function stock(x,dir){
  const qty=parseFloat(prompt(dir>0?"Stock In — quantity:":"Stock Out — quantity:"));
  if(!qty||qty<=0)return;
  if(dir<0&&qty>S.inventory[x].qty){alert("Stock itna hai hi nahi — maujooda qty: "+S.inventory[x].qty);return;}
  S.inventory[x].qty+=dir*qty;save();Inventory();
}
function delItem(x){if(confirm("Ye item delete kar dein?")){S.inventory.splice(x,1);save();Inventory();}}

/* ---------- Reports ---------- */
let rFrom="",rTo="";
function rangeNet(a,from,to){
  let dr=0,cr=0;
  if(!from&&a.opening){(DEBIT_NORMAL.includes(a.type)||a.name==="Drawings")?dr+=+a.opening:cr+=+a.opening;}
  S.entries.filter(e=>(!from||e.date>=from)&&(!to||e.date<=to))
    .forEach(e=>e.lines.filter(l=>l.account===a.id).forEach(l=>{dr+=+l.debit||0;cr+=+l.credit||0;}));
  return (DEBIT_NORMAL.includes(a.type)||a.name==="Drawings")?dr-cr:cr-dr;
}
function Reports(){
  const inc=S.accounts.filter(a=>a.type==="Income"),exp=S.accounts.filter(a=>a.type==="Expense");
  const ti=inc.reduce((s,a)=>s+rangeNet(a,rFrom,rTo),0),te=exp.reduce((s,a)=>s+rangeNet(a,rFrom,rTo),0),profit=ti-te;
  const asOf=t=>S.accounts.filter(a=>a.type===t).reduce((s,a)=>s+rangeNet(a,"",rTo),0);
  const assets=asOf("Asset"),liab=asOf("Liability"),cap=asOf("Capital");
  const bsProfit=inc.concat(exp).reduce((s,a)=>s+(a.type==="Income"?rangeNet(a,"",rTo):-rangeNet(a,"",rTo)),0);
  const line=(a)=>`<tr><td>${esc(a.name)}</td><td class="num">${fmt(rangeNet(a,rFrom,rTo))}</td></tr>`;
  $("#app").innerHTML=`
  <div class="panel"><h2>Date Range Reports</h2>
   <div class="grid">
    <label>Date From<input type="date" id="rfrom" value="${rFrom}"></label>
    <label>Date To<input type="date" id="rto" value="${rTo}"></label>
   </div>
   <button class="btn" onclick="rFrom=$('#rfrom').value;rTo=$('#rto').value;Reports()">Apply</button>
   <button class="btn alt" onclick="rFrom=rTo='';Reports()">Clear (All Time)</button>
   <button class="btn alt" onclick="window.print()">Print / Save PDF</button>
   <p class="muted">Income Statement selected period ka hai; Balance Sheet "Date To" tak ki hai.</p>
   <h3>CSV Export — Sab Books</h3>
   <div class="quick">
    <button onclick="csvExport('entries')">All Entries / Journals</button>
    <button onclick="csvExport('ledger')">Ledgers</button>
    <button onclick="csvExport('trial')">Trial Balance</button>
    <button onclick="csvExport('cashbook')">Cash Book</button>
    <button onclick="csvExport('accounts')">Chart of Accounts</button>
    <button onclick="csvExport('recpay')">Receivables & Payables</button>
    <button onclick="csvExport('inventory')">Inventory</button>
   </div></div>
  <div class="panel"><h2>Income Statement</h2>
   <h3>Income</h3>${table(["Account","~Amount"],inc.map(line).join("")+`<tr class="total"><td>Total Income</td><td class="num">${fmt(ti)}</td></tr>`)}
   <h3>Expenses</h3>${table(["Account","~Amount"],exp.map(line).join("")+`<tr class="total"><td>Total Expenses</td><td class="num">${fmt(te)}</td></tr>`)}
   <p class="${profit>=0?"balanced":"unbalanced"}">${profit>=0?"Net Profit":"Net Loss"}: ${fmt(Math.abs(profit))}</p></div>
  <div class="panel"><h2>Balance Sheet</h2>
   ${table(["","~Amount"],`
    <tr><td><b>Assets</b></td><td class="num">${fmt(assets)}</td></tr>
    <tr><td><b>Liabilities</b></td><td class="num">${fmt(liab)}</td></tr>
    <tr><td><b>Capital</b></td><td class="num">${fmt(cap)}</td></tr>
    <tr><td><b>Add: Profit / (Loss)</b></td><td class="num">${fmt(bsProfit)}</td></tr>
    <tr class="total"><td>Liabilities + Capital + Profit</td><td class="num">${fmt(liab+cap+bsProfit)}</td></tr>`)}
   <p class="${Math.abs(assets-(liab+cap+bsProfit))<0.01?"balanced":"unbalanced"}">${Math.abs(assets-(liab+cap+bsProfit))<0.01?"✓ Balance Sheet balanced hai":"✗ Balanced nahi — opening balances check karen"}</p>
   <button class="btn alt" onclick="window.print()">Print / Save PDF</button></div>`;
}


/* ---------- Entry templates: har tareekay ki entry ---------- */
/* line spec: [account, debit, credit]; account tokens: PAY (Cash/Bank/Petty select),
   PARTY (Account A select), PARTYB (Account B select), warna account ka naam.
   A = main amount, B = second amount (discount/interest waghera). */
const T=(id,cat,name,journal,narration,lines,opt)=>({id,cat,name,journal,narration,lines,...(opt||{})});
const TEMPLATES=[
 T("cap-cash","Capital & Drawings","Capital Introduced — Cash","Opening Entries","Capital introduced in cash",A=>[["Cash",A,0],["Capital",0,A]]),
 T("cap-bank","Capital & Drawings","Capital Introduced — Bank","Opening Entries","Capital introduced in bank",A=>[["Bank",A,0],["Capital",0,A]]),
 T("cap-asset","Capital & Drawings","Capital Introduced — Asset/Goods","Opening Entries","Asset/goods brought in as capital",A=>[["PARTY",A,0],["Capital",0,A]],{party:"Asset account (e.g. Furniture, Inventory)"}),
 T("draw-cash","Capital & Drawings","Drawings — Cash/Bank","Residual Entries","Owner drawings",A=>[["Drawings",A,0],["PAY",0,A]],{pay:1}),
 T("draw-goods","Capital & Drawings","Drawings — Goods","Residual Entries","Goods withdrawn by owner for personal use",A=>[["Drawings",A,0],["Purchases",0,A]]),
 T("cash-sales","Sales & Purchases","Cash Sales","Sales Journal","Goods sold for cash",A=>[["Cash",A,0],["Sales",0,A]]),
 T("bank-sales","Sales & Purchases","Sales via Bank/Cheque","Sales Journal","Goods sold, payment received in bank",A=>[["Bank",A,0],["Sales",0,A]]),
 T("credit-sales","Sales & Purchases","Credit Sales","Sales Journal","Goods sold on credit",A=>[["PARTY",A,0],["Sales",0,A]],{party:"Customer account",partyDefault:"Accounts Receivable"}),
 T("cash-purch","Sales & Purchases","Cash Purchases","Purchase Journal","Goods purchased for cash",A=>[["Purchases",A,0],["Cash",0,A]]),
 T("bank-purch","Sales & Purchases","Purchases via Bank/Cheque","Purchase Journal","Goods purchased, paid by bank",A=>[["Purchases",A,0],["Bank",0,A]]),
 T("credit-purch","Sales & Purchases","Credit Purchases","Purchase Journal","Goods purchased on credit",A=>[["Purchases",A,0],["PARTY",0,A]],{party:"Supplier account",partyDefault:"Accounts Payable"}),
 T("sales-ret-cash","Returns","Sales Return — Cash Refund","Sales Return Journal","Goods returned by customer, cash refunded",A=>[["Sales Returns",A,0],["Cash",0,A]]),
 T("sales-ret-credit","Returns","Sales Return — Credit","Sales Return Journal","Goods returned by customer on credit",A=>[["Sales Returns",A,0],["PARTY",0,A]],{party:"Customer account",partyDefault:"Accounts Receivable"}),
 T("purch-ret-cash","Returns","Purchase Return — Cash Back","Purchase Return Journal","Goods returned to supplier, cash received",A=>[["Cash",A,0],["Purchase Returns",0,A]]),
 T("purch-ret-credit","Returns","Purchase Return — Credit","Purchase Return Journal","Goods returned to supplier on credit",A=>[["PARTY",A,0],["Purchase Returns",0,A]],{party:"Supplier account",partyDefault:"Accounts Payable"}),
 T("recv-cust","Receipts & Payments","Received from Customer (with Discount Allowed)","Cash Journal","Received from customer, discount allowed",(A,B)=>[["PAY",A-B,0],["Discount Allowed",B,0],["PARTY",0,A]],{pay:1,second:"Discount Allowed (Rs.)",party:"Customer account",partyDefault:"Accounts Receivable"}),
 T("pay-supp","Receipts & Payments","Paid to Supplier (with Discount Received)","Cash Journal","Paid to supplier, discount received",(A,B)=>[["PARTY",A,0],["PAY",0,A-B],["Discount Received",0,B]],{pay:1,second:"Discount Received (Rs.)",party:"Supplier account",partyDefault:"Accounts Payable"}),
 T("cheque-recv","Receipts & Payments","Cheque Received from Customer","Cash Journal","Cheque received and deposited in bank",A=>[["Bank",A,0],["PARTY",0,A]],{party:"Customer account",partyDefault:"Accounts Receivable"}),
 T("cheque-issued","Receipts & Payments","Cheque Issued to Supplier/Expense","Cash Journal","Cheque issued",A=>[["PARTY",A,0],["Bank",0,A]],{party:"Supplier / expense account",partyDefault:"Accounts Payable"}),
 T("cheque-dishonour","Receipts & Payments","Cheque Dishonoured","Residual Entries","Customer cheque dishonoured by bank",A=>[["PARTY",A,0],["Bank",0,A]],{party:"Customer account",partyDefault:"Accounts Receivable"}),
 T("contra-deposit","Contra & Bank","Contra — Cash Deposited in Bank","Cash Journal","Cash deposited in bank",A=>[["Bank",A,0],["Cash",0,A]]),
 T("contra-withdraw","Contra & Bank","Contra — Cash Withdrawn from Bank","Cash Journal","Cash withdrawn from bank for office use",A=>[["Cash",A,0],["Bank",0,A]]),
 T("bank-charges","Contra & Bank","Bank Charges","Cash Journal","Bank charges debited by bank",A=>[["Bank Charges Expense",A,0],["Bank",0,A]]),
 T("bank-interest","Contra & Bank","Bank Interest Received","Cash Journal","Interest credited by bank",A=>[["Bank",A,0],["Interest Income",0,A]]),
 T("loan-recv","Loans & Interest","Loan Received","Residual Entries","Loan received",A=>[["PAY",A,0],["Loan Payable",0,A]],{pay:1}),
 T("loan-repay","Loans & Interest","Loan Repaid (with Interest)","Cash Journal","Loan repaid with interest",(A,B)=>[["Loan Payable",A,0],["Interest Expense",B,0],["PAY",0,A+B]],{pay:1,second:"Interest paid (Rs.)"}),
 T("loan-interest-paid","Loans & Interest","Loan Interest Paid","Cash Journal","Interest on loan paid",A=>[["Interest Expense",A,0],["PAY",0,A]],{pay:1}),
 T("loan-interest-accrued","Loans & Interest","Loan Interest Accrued (Outstanding)","Adjusting Entries","Interest on loan accrued but not paid",A=>[["Interest Expense",A,0],["Accrued Expenses",0,A]]),
 T("salary-paid","Expenses","Salary Paid","Cash Journal","Salaries paid",A=>[["Salaries Expense",A,0],["PAY",0,A]],{pay:1}),
 T("rent-paid","Expenses","Rent Paid","Cash Journal","Rent paid",A=>[["Rent Expense",A,0],["PAY",0,A]],{pay:1}),
 T("utilities-paid","Expenses","Utilities Paid (Bijli/Gas/Pani)","Cash Journal","Utilities paid",A=>[["Utilities Expense",A,0],["PAY",0,A]],{pay:1}),
 T("expense-paid","Expenses","Any Expense Paid","Cash Journal","Expense paid",A=>[["PARTY",A,0],["PAY",0,A]],{pay:1,party:"Expense account",partyDefault:"Miscellaneous Expense"}),
 T("expense-credit","Expenses","Expense on Credit (Payable)","Residual Entries","Expense incurred on credit",A=>[["PARTY",A,0],["Accounts Payable",0,A]],{party:"Expense account",partyDefault:"Miscellaneous Expense"}),
 T("income-recv","Income","Income Received (Commission/Service)","Cash Journal","Income received",A=>[["PAY",A,0],["PARTY",0,A]],{pay:1,party:"Income account",partyDefault:"Other Income"}),
 T("depreciation","Adjustments","Depreciation Charged","Adjusting Entries","Depreciation charged on asset",A=>[["Depreciation Expense",A,0],["Accumulated Depreciation",0,A]]),
 T("accrued-expense","Adjustments","Accrued / Outstanding Expense","Adjusting Entries","Expense accrued but not yet paid",A=>[["PARTY",A,0],["Accrued Expenses",0,A]],{party:"Expense account",partyDefault:"Salaries Expense"}),
 T("prepaid","Adjustments","Prepaid Expense (Advance Paid)","Adjusting Entries","Expense paid in advance",A=>[["Prepaid Expenses",A,0],["PARTY",0,A]],{party:"Expense account",partyDefault:"Rent Expense"}),
 T("prepaid-used","Adjustments","Prepaid Expense Expired/Used","Adjusting Entries","Prepaid expense now consumed",A=>[["PARTY",A,0],["Prepaid Expenses",0,A]],{party:"Expense account",partyDefault:"Rent Expense"}),
 T("accrued-income","Adjustments","Accrued Income (Earned, Not Received)","Adjusting Entries","Income earned but not received",A=>[["Accrued Income",A,0],["PARTY",0,A]],{party:"Income account",partyDefault:"Commission Income"}),
 T("income-advance","Adjustments","Income Received in Advance","Adjusting Entries","Income received in advance",A=>[["PAY",A,0],["Income Received in Advance",0,A]],{pay:1}),
 T("income-advance-earned","Adjustments","Advance Income Now Earned","Adjusting Entries","Advance income now earned",A=>[["Income Received in Advance",A,0],["PARTY",0,A]],{party:"Income account",partyDefault:"Service Income"}),
 T("bad-debts","Bad Debts & Provision","Bad Debts Written Off","Adjusting Entries","Bad debts written off",A=>[["Bad Debts Expense",A,0],["PARTY",0,A]],{party:"Customer account",partyDefault:"Accounts Receivable"}),
 T("bad-debts-recovered","Bad Debts & Provision","Bad Debts Recovered","Cash Journal","Bad debts recovered",A=>[["PAY",A,0],["Bad Debts Expense",0,A]],{pay:1}),
 T("provision-create","Bad Debts & Provision","Provision for Doubtful Debts Created/Increased","Adjusting Entries","Provision for doubtful debts created",A=>[["Bad Debts Expense",A,0],["Provision for Doubtful Debts",0,A]]),
 T("provision-reduce","Bad Debts & Provision","Provision Reduced (Excess Written Back)","Adjusting Entries","Excess provision written back",A=>[["Provision for Doubtful Debts",A,0],["Bad Debts Expense",0,A]]),
 T("asset-buy-cash","Assets","Asset Purchased — Cash/Bank","Residual Entries","Asset purchased",A=>[["PARTY",A,0],["PAY",0,A]],{pay:1,party:"Asset account",partyDefault:"Furniture & Equipment"}),
 T("asset-buy-credit","Assets","Asset Purchased — Credit","Residual Entries","Asset purchased on credit",A=>[["PARTY",A,0],["Accounts Payable",0,A]],{party:"Asset account",partyDefault:"Machinery"}),
 T("asset-sell","Assets","Asset Sold","Residual Entries","Asset sold",A=>[["PAY",A,0],["PARTY",0,A]],{pay:1,party:"Asset account",partyDefault:"Furniture & Equipment"}),
 T("closing-stock","Inventory","Closing Stock Adjustment","Adjusting Entries","Closing stock brought into books",A=>[["Inventory / Stock",A,0],["Purchases",0,A]]),
 T("opening-stock","Inventory","Opening Stock Adjustment","Opening Entries","Opening stock",A=>[["Purchases",A,0],["Inventory / Stock",0,A]]),
 T("stock-increase","Inventory","Inventory Increase (Adjustment)","Adjusting Entries","Inventory adjustment — stock increased",A=>[["Inventory / Stock",A,0],["Inventory Adjustment",0,A]]),
 T("stock-decrease","Inventory","Inventory Decrease / Shortage","Adjusting Entries","Inventory shortage written off",A=>[["Inventory Adjustment",A,0],["Inventory / Stock",0,A]]),
 T("goods-free","Inventory","Goods Given as Free Samples/Advertisement","Residual Entries","Goods distributed as free samples",A=>[["Advertisement Expense",A,0],["Purchases",0,A]]),
 T("goods-lost","Inventory","Goods Lost by Fire/Theft","Residual Entries","Goods lost by fire/theft",A=>[["Loss by Fire / Theft",A,0],["Purchases",0,A]]),
 T("transfer","Transfer & Rectification","Transfer Entry (Account A → Account B)","Transfer Entries","Amount transferred between accounts",A=>[["PARTY",A,0],["PARTYB",0,A]],{party:"Debit account (A)",partyB:"Credit account (B)"}),
 T("rectification","Transfer & Rectification","Rectification Entry (Ghalti ki Islah)","Rectification Entries","Rectification of error",A=>[["PARTY",A,0],["PARTYB",0,A]],{party:"Debit account (sahi)",partyB:"Credit account (ghalat)"}),
 T("adjusting-generic","Transfer & Rectification","Adjusting Entry (Any)","Adjusting Entries","Adjusting entry",A=>[["PARTY",A,0],["PARTYB",0,A]],{party:"Debit account",partyB:"Credit account"}),
 T("opening-generic","Opening & Closing","Opening Entry (Any Balance)","Opening Entries","Opening balance",A=>[["PARTY",A,0],["PARTYB",0,A]],{party:"Debit account",partyB:"Credit account (e.g. Capital)"})
];
let tplId="credit-sales";
function tplLines(tpl,A,B,payName,partyId,partyBId){
  return tpl.lines(A,B).filter(l=>l[1]>0||l[2]>0).map(l=>{
    let id;
    if(l[0]==="PAY")id=accByName(payName)?.id;
    else if(l[0]==="PARTY")id=partyId;
    else if(l[0]==="PARTYB")id=partyBId;
    else id=accByName(l[0])?.id;
    return {account:id,debit:+l[1]||0,credit:+l[2]||0};
  });
}
const accOptions=(sel)=>S.accounts.map(a=>`<option value="${a.id}"${a.id===sel?" selected":""}>${esc(a.name)} (${a.type})</option>`).join("");

/* ---------- New Entry: templates + compound manual ---------- */
let manual={date:today(),type:"Residual Entries",party:"",narration:"",lines:[{account:"",debit:"",credit:""},{account:"",debit:"",credit:""}]};
function NewEntry(){
  const cats=[...new Set(TEMPLATES.map(t=>t.cat))];
  const tpl=TEMPLATES.find(t=>t.id===tplId)||TEMPLATES[0];
  const partySel=accByName(tpl.partyDefault||"")?.id||S.accounts[0].id;
  $("#app").innerHTML=`
  <div class="panel"><h2>Entry Template — Har Tareekay Ki Entry</h2>
   <p class="muted">Template select karen, amount dalen — balanced double entry khud ban jayegi. Compound entry (2 se zyada lines) ke liye neeche Manual Compound Entry hai.</p>
   <div class="grid">
    <label>Template<select id="tplSel" onchange="tplId=this.value;NewEntry()">
     ${cats.map(c=>`<optgroup label="${c}">${TEMPLATES.filter(t=>t.cat===c).map(t=>`<option value="${t.id}"${t.id===tplId?" selected":""}>${t.name}</option>`).join("")}</optgroup>`).join("")}
    </select></label>
    <label>Date<input type="date" id="tplDate" value="${today()}"></label>
    <label>Amount (Rs.)<input type="number" id="tplAmt" min="0" step="any" oninput="tplPreview()"></label>
    ${tpl.second?`<label>${tpl.second}<input type="number" id="tplAmt2" min="0" step="any" value="0" oninput="tplPreview()"></label>`:""}
    ${tpl.pay?`<label>Payment / Receipt Via<select id="tplPay" onchange="tplPreview()"><option>Cash</option><option>Bank</option><option>Petty Cash</option></select></label>`:""}
    ${tpl.party?`<label>${tpl.party}<select id="tplParty" onchange="tplPreview()">${accOptions(partySel)}</select></label>`:""}
    ${tpl.partyB?`<label>${tpl.partyB}<select id="tplPartyB" onchange="tplPreview()">${accOptions(accByName("Capital")?.id)}</select></label>`:""}
    <label>Party Name (optional)<input id="tplPartyName" placeholder="e.g. Ahmed Traders"></label>
    <label>Narration<input id="tplNarr" value="${esc(tpl.narration)}"></label>
   </div>
   <p class="muted">Journal: <span class="badge">${tpl.journal}</span></p>
   <div id="tplPrev"></div>
   <button class="btn" onclick="saveTemplate()">Save Entry</button>
  </div>
  <div class="panel"><h2>${editingId?"Entry Edit Karen":"Manual Compound Entry"}</h2>
   <p class="muted">Koi bhi entry: jitni lines chahiye add karen (compound, opening, closing, rectification, transfer — sab). Total Debit = Total Credit lazmi hai, warna save nahi hogi.</p>
   <div class="grid">
    <label>Date<input type="date" id="mDate" value="${manual.date}"></label>
    <label>Journal<select id="mType">${ALL_JOURNALS.map(j=>`<option${j===manual.type?" selected":""}>${j}</option>`).join("")}</select></label>
    <label>Party<input id="mParty" value="${esc(manual.party)}" placeholder="Customer / Supplier"></label>
    <label>Narration<input id="mNarr" value="${esc(manual.narration)}"></label>
   </div>
   ${table(["Account","~Debit (Rs.)","~Credit (Rs.)",""],
     manual.lines.map((l,i)=>`<tr><td><select id="ma${i}">${accOptions(l.account||S.accounts[0].id)}</select></td>
      <td><input type="number" id="md${i}" min="0" step="any" value="${l.debit}" oninput="mTotals()"></td>
      <td><input type="number" id="mc${i}" min="0" step="any" value="${l.credit}" oninput="mTotals()"></td>
      <td><button class="btn danger" onclick="mRemove(${i})">✕</button></td></tr>`).join("")+
     `<tr class="total"><td>Total</td><td class="num" id="mtd">Rs. 0</td><td class="num" id="mtc">Rs. 0</td><td></td></tr>`)}
   <p id="mmsg" class="muted"></p>
   <button class="btn alt" onclick="mAdd()">+ Add Line</button>
   <button class="btn" onclick="saveManual()">${editingId?"Update Entry":"Save Entry"}</button>
   ${editingId?`<button class="btn alt" onclick="editingId=null;manual={date:today(),type:'Residual Entries',party:'',narration:'',lines:[{account:'',debit:'',credit:''},{account:'',debit:'',credit:''}]};NewEntry()">Cancel Edit</button>`:""}
  </div>`;
  tplPreview();mTotals();
}
function tplCurrent(){
  const tpl=TEMPLATES.find(t=>t.id===tplId);
  const A=+($("#tplAmt")?.value||0),B=+($("#tplAmt2")?.value||0);
  const lines=tplLines(tpl,A,B,$("#tplPay")?.value||"Cash",$("#tplParty")?.value,$("#tplPartyB")?.value);
  return {tpl,A,B,lines};
}
function tplPreview(){
  const {tpl,lines}=tplCurrent();
  if(!$("#tplPrev"))return;
  if(!lines.length){$("#tplPrev").innerHTML='<p class="muted">Amount dalen, entry ka preview yahan ayega.</p>';return;}
  $("#tplPrev").innerHTML=table(["Account","~Debit","~Credit"],
    lines.map(l=>`<tr><td>${l.credit?"&nbsp;&nbsp;&nbsp;To ":""}${esc(acc(l.account)?.name||"?")}</td>
     <td class="num">${l.debit?fmt(l.debit):""}</td><td class="num">${l.credit?fmt(l.credit):""}</td></tr>`).join(""));
}
function saveTemplate(){
  const {tpl,A,lines}=tplCurrent();
  if(!A||A<=0){alert("Amount dalen.");return;}
  const errs=validateEntry(S,tpl.journal,$("#tplDate").value,lines);
  if(errs.length){alert(errs.join("\n"));return;}
  if(addEntry($("#tplDate").value,tpl.journal,$("#tplNarr").value,lines,$("#tplPartyName").value)){
    alert("Entry save ho gayi ✓ ("+tpl.name+")");NewEntry();
  }
}
function mCollect(){
  manual.date=$("#mDate").value;manual.type=$("#mType").value;
  manual.party=$("#mParty").value;manual.narration=$("#mNarr").value;
  manual.lines=manual.lines.map((_,i)=>({account:$("#ma"+i).value,debit:$("#md"+i).value,credit:$("#mc"+i).value}));
}
function mAdd(){mCollect();manual.lines.push({account:"",debit:"",credit:""});NewEntry();}
function mRemove(i){mCollect();if(manual.lines.length>2)manual.lines.splice(i,1);NewEntry();}
function mTotals(){
  let d=0,c=0;
  manual.lines.forEach((_,i)=>{d+=+($("#md"+i)?.value||0);c+=+($("#mc"+i)?.value||0);});
  if($("#mtd")){$("#mtd").textContent=fmt(d);$("#mtc").textContent=fmt(c);
   $("#mmsg").innerHTML=(d>0&&Math.abs(d-c)<0.005)?'<span class="balanced">✓ Balanced — save kar sakte hain</span>':'<span class="unbalanced">Total Debit aur total Credit barabar hona chahiye</span>';}
}
function saveManual(){
  mCollect();
  const lines=manual.lines.filter(l=>+l.debit>0||+l.credit>0)
    .map(l=>({account:l.account,debit:+l.debit||0,credit:+l.credit||0}));
  const errs=validateEntry(S,manual.type,manual.date,lines);
  if(errs.length){alert(errs.join("\n"));return;}
  if(editingId){
    const e=S.entries.find(x=>x.id===editingId);
    Object.assign(e,{date:manual.date,type:manual.type,party:manual.party,narration:manual.narration,lines});
    editingId=null;save();alert("Entry update ho gayi ✓");
  }else{
    if(!addEntry(manual.date,manual.type,manual.narration,lines,manual.party))return;
    alert("Entry save ho gayi ✓");
  }
  manual={date:today(),type:"Residual Entries",party:"",narration:"",lines:[{account:"",debit:"",credit:""},{account:"",debit:"",credit:""}]};
  NewEntry();
}

/* ---------- All Entries: search / filter / date range ---------- */
let fQ="",fJournal="",fFrom="",fTo="";
function filteredEntries(){
  return S.entries.filter(e=>
    (!fJournal||e.type===fJournal)&&(!fFrom||e.date>=fFrom)&&(!fTo||e.date<=fTo)&&
    (!fQ||(e.narration+" "+e.party+" "+e.voucher+" "+e.lines.map(l=>acc(l.account)?.name).join(" ")).toLowerCase().includes(fQ.toLowerCase())));
}
function AllEntries(){
  const list=[...filteredEntries()].reverse();
  $("#app").innerHTML=`<div class="panel"><h2>All Entries — Search & Filter</h2>
   <div class="grid">
    <label>Search (party, narration, account, voucher)<input id="fq" value="${esc(fQ)}" placeholder="e.g. Ahmed, rent, V-001"></label>
    <label>Journal<select id="fj"><option value="">Sab Journals</option>${ALL_JOURNALS.map(j=>`<option${j===fJournal?" selected":""}>${j}</option>`).join("")}</select></label>
    <label>Date From<input type="date" id="ffrom" value="${fFrom}"></label>
    <label>Date To<input type="date" id="fto" value="${fTo}"></label>
   </div>
   <button class="btn" onclick="fQ=$('#fq').value;fJournal=$('#fj').value;fFrom=$('#ffrom').value;fTo=$('#fto').value;AllEntries()">Search / Filter</button>
   <button class="btn alt" onclick="fQ=fJournal=fFrom=fTo='';AllEntries()">Clear</button>
   <button class="btn alt" onclick="csvExport('entries')">CSV Export (Filtered)</button>
   <button class="btn alt" onclick="window.print()">Print / PDF</button>
   <p class="muted">${list.length} entries mili. Edit karne se ledger, cash book aur trial balance khud update ho jate hain.</p>
   ${generalTable(list)}</div>`;
}

/* ---------- CSV export: sab books ---------- */
function csvDownload(name,rows){
  const csv=rows.map(r=>r.map(v=>`"${String(v??"").replace(/"/g,'""')}"`).join(",")).join("\n");
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
  a.download=name;a.click();URL.revokeObjectURL(a.href);
}
function csvExport(kind){
  const b=balances();
  if(kind==="entries"){
    const rows=[["Date","Voucher","Journal","Party","Narration","Account","Debit","Credit"]];
    (tab==="All Entries"?filteredEntries():S.entries).forEach(e=>e.lines.forEach(l=>
      rows.push([e.date,e.voucher,e.type,e.party,e.narration,acc(l.account)?.name,l.debit||"",l.credit||""])));
    csvDownload("hisaabpro-entries.csv",rows);
  }else if(kind==="ledger"){
    const rows=[["Account","Date","Voucher","Journal","Particulars","Debit","Credit"]];
    S.accounts.forEach(a=>S.entries.forEach(e=>e.lines.filter(l=>l.account===a.id).forEach(l=>
      rows.push([a.name,e.date,e.voucher,e.type,e.narration,l.debit||"",l.credit||""]))));
    csvDownload("hisaabpro-ledgers.csv",rows);
  }else if(kind==="trial"){
    const rows=[["Account","Type","Ledger","Debit","Credit"]];
    S.accounts.forEach(a=>{const d=b[a.id].dr-b[a.id].cr;
      rows.push([a.name,a.type,a.ledger||"general",d>0?d.toFixed(2):"",d<0?(-d).toFixed(2):""]);});
    csvDownload("hisaabpro-trial-balance.csv",rows);
  }else if(kind==="cashbook"){
    const rows=[["Date","Voucher","Particulars","Cash Dr","Bank Dr","Discount Allowed","Cash Cr","Bank Cr","Discount Received"]];
    S.entries.forEach(e=>{
      const v=[lineAmt(e,"Cash","debit"),lineAmt(e,"Bank","debit"),lineAmt(e,"Discount Allowed","debit"),
               lineAmt(e,"Cash","credit"),lineAmt(e,"Bank","credit"),lineAmt(e,"Discount Received","credit")];
      if(v.some(x=>x))rows.push([e.date,e.voucher,e.narration,...v.map(x=>x||"")]);});
    csvDownload("hisaabpro-cash-book.csv",rows);
  }else if(kind==="accounts"){
    csvDownload("hisaabpro-chart-of-accounts.csv",[["Account","Type","Ledger","Opening","Balance"],
      ...S.accounts.map(a=>[a.name,a.type,a.ledger||"general",a.opening,(b[a.id].dr-b[a.id].cr).toFixed(2)])]);
  }else if(kind==="inventory"){
    csvDownload("hisaabpro-inventory.csv",[["Item","Qty","Unit Cost","Value"],
      ...S.inventory.map(i=>[i.name,i.qty,i.cost,(i.qty*i.cost).toFixed(2)])]);
  }else if(kind==="recpay"){
    csvDownload("hisaabpro-receivables-payables.csv",[["Account","Ledger","Balance"],
      ...S.accounts.filter(a=>a.ledger==="sales"||a.ledger==="purchase").map(a=>[a.name,a.ledger,netBal(a).toFixed(2)])]);
  }
}


/* ---------- backup / restore / reset ---------- */
function exportData(){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(S,null,2)],{type:"application/json"}));
  a.download="hisaabpro-backup.json";a.click();URL.revokeObjectURL(a.href);
}
function importData(ev){
  const f=ev.target.files[0];if(!f)return;
  f.text().then(t=>{try{const d=normalize(JSON.parse(t));
    if(!d.accounts.length)throw new Error("bad");
    if(confirm("Import karne se maujooda data replace ho jayega. Continue?")){S=d;save();render();}
  }catch(e){alert("Ye sahi HisaabPro backup file nahi hai.");}});
  ev.target.value="";
}

/* ===== Textbook ruled books (class-photo format) + in-table editing ===== */
const fmtN=n=>n?Number(n).toLocaleString("en-PK",{maximumFractionDigits:2}):"";
const lfOf=id=>{const i=S.accounts.findIndex(a=>a.id===id);return i<0?"":i+1;};
const bookTable=(heads,rows)=>`<div class="table-wrap"><table class="book-table"><tr>${heads.map(h=>`<th${h.startsWith("~")?' class="num"':""}>${h.replace("~","")}</th>`).join("")}</tr>${rows}</table></div>`;
let inlineEditId=null,inlineDraft=null;
function editEntry(id){
  const e=S.entries.find(x=>x.id===id);if(!e)return;
  inlineEditId=id;
  inlineDraft={date:e.date,type:e.type,party:e.party||"",narration:e.narration||"",
    lines:e.lines.map(l=>({account:l.account,debit:l.debit||"",credit:l.credit||""}))};
  render();window.scrollTo(0,0);
}
function inlineCollect(){
  if(!inlineDraft)return;
  inlineDraft.date=$("#ieDate").value;inlineDraft.type=$("#ieType").value;
  inlineDraft.party=$("#ieParty").value;inlineDraft.narration=$("#ieNarr").value;
  inlineDraft.lines=inlineDraft.lines.map((_,i)=>({account:$("#ieA"+i).value,debit:$("#ieD"+i).value,credit:$("#ieC"+i).value}));
}
function inlineAddLine(){inlineCollect();inlineDraft.lines.push({account:S.accounts[0].id,debit:"",credit:""});render();}
function inlineTotals(){
  let d=0,c=0;inlineDraft.lines.forEach((_,i)=>{d+=+($("#ieD"+i)?.value||0);c+=+($("#ieC"+i)?.value||0);});
  if($("#ieTd")){$("#ieTd").textContent=fmtN(d);$("#ieTc").textContent=fmtN(c);
    $("#ieMsg").innerHTML=(d>0&&Math.abs(d-c)<0.005)?'<span class="balanced">✓ Balanced — save kar sakte hain</span>':'<span class="unbalanced">Total Debit = Total Credit hona chahiye, warna save nahi hogi</span>';}
}
function inlineSave(){
  inlineCollect();
  const lines=inlineDraft.lines.filter(l=>+l.debit>0||+l.credit>0)
    .map(l=>({account:l.account,debit:+l.debit||0,credit:+l.credit||0}));
  const errs=validateEntry(S,inlineDraft.type,inlineDraft.date,lines);
  if(errs.length){alert(errs.join("\n"));return;}
  const e=S.entries.find(x=>x.id===inlineEditId);
  Object.assign(e,{date:inlineDraft.date,type:inlineDraft.type,party:inlineDraft.party,narration:inlineDraft.narration,lines});
  inlineEditId=null;inlineDraft=null;save();render();
}
function inlineCancel(){inlineEditId=null;inlineDraft=null;render();}
function inlineEditorHTML(){
  if(!inlineEditId||!inlineDraft)return "";
  const e=S.entries.find(x=>x.id===inlineEditId);if(!e)return "";
  return `<div class="panel book inline-editor"><h2>Table Row Edit Karen — ${e.voucher}</h2>
   <div class="grid">
    <label>Date<input type="date" id="ieDate" value="${inlineDraft.date}"></label>
    <label>Journal<select id="ieType">${ALL_JOURNALS.map(j=>`<option${j===inlineDraft.type?" selected":""}>${j}</option>`).join("")}</select></label>
    <label>Party<input id="ieParty" value="${esc(inlineDraft.party)}"></label>
    <label>Narration<input id="ieNarr" value="${esc(inlineDraft.narration)}"></label>
   </div>
   ${bookTable(["Particulars (Account)","L/F","~Debit (Rs.)","~Credit (Rs.)"],
     inlineDraft.lines.map((l,i)=>`<tr><td><select id="ieA${i}">${accOptions(l.account)}</select></td>
      <td class="ctr">${lfOf(l.account)}</td>
      <td><input type="number" id="ieD${i}" min="0" step="any" value="${l.debit}" oninput="inlineTotals()"></td>
      <td><input type="number" id="ieC${i}" min="0" step="any" value="${l.credit}" oninput="inlineTotals()"></td></tr>`).join("")+
     `<tr class="total"><td colspan="2">Total</td><td class="num" id="ieTd"></td><td class="num" id="ieTc"></td></tr>`)}
   <p id="ieMsg" class="muted"></p>
   <button class="btn alt" onclick="inlineAddLine()">+ Add Row</button>
   <button class="btn" onclick="inlineSave()">Save Balanced Entry</button>
   <button class="btn alt" onclick="inlineCancel()">Cancel</button></div>`;
}
const _renderBase=render;
render=function(){_renderBase();if(inlineEditId){$("#app").insertAdjacentHTML("afterbegin",inlineEditorHTML());inlineTotals();}};

/* --- Cash Book: exact triple-column both-sides format --- */
function cashRows(){
  const L=[],R=[];
  S.entries.forEach(e=>{
    const cD=lineAmt(e,"Cash","debit"),bD=lineAmt(e,"Bank","debit"),da=lineAmt(e,"Discount Allowed","debit");
    const cC=lineAmt(e,"Cash","credit"),bC=lineAmt(e,"Bank","credit"),dr=lineAmt(e,"Discount Received","credit");
    const part=otherNames(e,["Cash","Bank","Discount Allowed","Discount Received"])||"Contra";
    const partId=e.lines.find(l=>!["Cash","Bank","Discount Allowed","Discount Received"].includes(acc(l.account)?.name))?.account;
    if(cD||bD||da)L.push({e,date:e.date,part,lf:lfOf(partId),vn:e.voucher,cash:cD,bank:bD,disc:da});
    if(cC||bC||dr)R.push({e,date:e.date,part,lf:lfOf(partId),vn:e.voucher,cash:cC,bank:bC,disc:dr});
  });
  return{L,R};
}
function cashBookTable(withAdd){
  const{L,R}=cashRows();
  const sum=(arr,k)=>arr.reduce((s,r)=>s+r[k],0);
  let lc=sum(L,"cash"),lb=sum(L,"bank"),ld=sum(L,"disc"),rc=sum(R,"cash"),rb=sum(R,"bank"),rd=sum(R,"disc");
  const balCash=lc-rc,balBank=lb-rb;
  const Lx=[...L],Rx=[...R];
  if(balCash<0)Lx.push({date:"",part:"Balance c/d",lf:"",vn:"",cash:-balCash,bank:0,disc:0});
  if(balBank<0)Lx.push({date:"",part:"Balance c/d (Bank)",lf:"",vn:"",cash:0,bank:-balBank,disc:0});
  if(balCash>0)Rx.push({date:"",part:"Balance c/d",lf:"",vn:"",cash:balCash,bank:0,disc:0});
  if(balBank>0)Rx.push({date:"",part:"Balance c/d (Bank)",lf:"",vn:"",cash:0,bank:balBank,disc:0});
  const n=Math.max(Lx.length,Rx.length,1);let rows="";
  const side=r=>r?`<td>${r.date}</td><td>${esc(r.part)}${r.e?` <button class="mini" onclick="editEntry('${r.e.id}')">Edit</button>`:""}</td><td class="ctr">${r.lf}</td><td class="ctr">${r.vn}</td><td class="num">${fmtN(r.cash)}</td><td class="num">${fmtN(r.bank)}</td><td class="num">${fmtN(r.disc)}</td>`
    :`<td></td><td></td><td></td><td></td><td></td><td></td><td></td>`;
  for(let i=0;i<n;i++)rows+=`<tr>${side(Lx[i])}${side(Rx[i])}</tr>`;
  const tcL=lc+Math.max(0,-balCash),tbL=lb+Math.max(0,-balBank),tcR=rc+Math.max(0,balCash),tbR=rb+Math.max(0,balBank);
  rows+=`<tr class="total"><td colspan="4"></td><td class="num">${fmtN(tcL)}</td><td class="num">${fmtN(tbL)}</td><td class="num">${fmtN(ld)}</td><td colspan="4"></td><td class="num">${fmtN(tcR)}</td><td class="num">${fmtN(tbR)}</td><td class="num">${fmtN(rd)}</td></tr>`;
  if(withAdd)rows+=`<tr class="addrow"><td><input type="date" id="cbDate" value="${today()}"></td>
    <td><select id="cbSide"><option value="receipt">Receipt (Dr side)</option><option value="payment">Payment (Cr side)</option></select>
    <select id="cbPart">${S.accounts.filter(a=>!["Cash","Bank","Discount Allowed","Discount Received"].includes(a.name)).map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select>
    <input id="cbNarr" placeholder="Narration"></td>
    <td class="ctr">auto</td><td class="ctr">auto</td>
    <td><input type="number" id="cbCash" min="0" step="any" placeholder="Cash"></td>
    <td><input type="number" id="cbBank" min="0" step="any" placeholder="Bank"></td>
    <td><input type="number" id="cbDisc" min="0" step="any" placeholder="Discount"></td>
    <td colspan="7"><button class="btn" onclick="cbAdd()">+ Add Row in Table (Balanced Save)</button>
    <span class="muted">Receipt: Cash/Bank/Discount Allowed Dr, Particulars Cr. Payment: Particulars Dr, Cash/Bank/Discount Received Cr.</span></td></tr>`;
  return `<h2 class="book-title">Cash Book/Journal</h2>`+bookTable(
    ["Date","Particulars","L/F","V/N","~Cash (Rs.)","~Bank (Rs.)","~Discount Allowed","Date","Particulars","L/F","V/N","~Cash (Rs.)","~Bank (Rs.)","~Discount Received"],rows);
}
function cbAdd(){
  const side=$("#cbSide").value,part=$("#cbPart").value;
  const cash=+($("#cbCash").value||0),bank=+($("#cbBank").value||0),disc=+($("#cbDisc").value||0);
  if(cash+bank+disc<=0){alert("Cash, Bank ya Discount mein amount dalen.");return;}
  const id=n=>accByName(n).id;let lines;
  if(side==="receipt")lines=[{account:id("Cash"),debit:cash,credit:0},{account:id("Bank"),debit:bank,credit:0},
    {account:id("Discount Allowed"),debit:disc,credit:0},{account:part,debit:0,credit:cash+bank+disc}];
  else lines=[{account:part,debit:cash+bank+disc,credit:0},{account:id("Cash"),debit:0,credit:cash},
    {account:id("Bank"),debit:0,credit:bank},{account:id("Discount Received"),debit:0,credit:disc}];
  lines=lines.filter(l=>l.debit>0||l.credit>0);
  if(addEntry($("#cbDate").value,"Cash Journal",$("#cbNarr").value||(side==="receipt"?"Cash received":"Cash paid"),lines))render();
}

/* --- Petty Cash Book --- */
function pettyTable(withAdd){
  let tt=0,ts=0,tc=0,to=0,tr=0;const rows=[];
  S.entries.forEach(e=>{
    const recv=lineAmt(e,"Petty Cash","debit");
    const total=lineAmt(e,"Petty Cash","credit");
    if(!recv&&!total)return;
    if(recv&&e.type!=="Petty Cash Journal"){tr+=recv;
      rows.push(`<tr><td class="num">${fmtN(recv)}</td><td>${e.date}</td><td>Cash received (float) <button class="mini" onclick="editEntry('${e.id}')">Edit</button></td><td class="ctr">${e.voucher}</td><td></td><td></td><td></td><td></td></tr>`);return;}
    if(!total)return;
    const st=lineAmt(e,"Stationery Expense","debit"),cv=lineAmt(e,"Conveyance Expense","debit");
    const other=Math.max(0,total-st-cv);tt+=total;ts+=st;tc+=cv;to+=other;
    rows.push(`<tr><td></td><td>${e.date}</td><td>${esc(otherNames(e,["Petty Cash","Cash"]))}${e.narration?` — ${esc(e.narration)}`:""} <button class="mini" onclick="editEntry('${e.id}')">Edit</button></td><td class="ctr">${e.voucher}</td><td class="num">${fmtN(total)}</td><td class="num">${fmtN(st)}</td><td class="num">${fmtN(cv)}</td><td class="num">${fmtN(other)}</td></tr>`);
  });
  return `<h2 class="book-title">Petty Cash Book</h2>`+bookTable(["~Receipt","Date","Particulars","V/N","~Total","~Stationery","~Conveyance","~Other"],
    (rows.join("")||`<tr><td colspan="8" class="ctr muted">Abhi koi petty cash entry nahi — neeche table mein row add karen.</td></tr>`)+
    `<tr class="total"><td class="num">${fmtN(tr)}</td><td colspan="3"></td><td class="num">${fmtN(tt)}</td><td class="num">${fmtN(ts)}</td><td class="num">${fmtN(tc)}</td><td class="num">${fmtN(to)}</td></tr>`+
    (withAdd?`<tr class="addrow"><td><input type="number" id="pcReceipt" min="0" step="any" placeholder="Receipt"></td>
      <td><input type="date" id="pcDate" value="${today()}"></td>
      <td><input id="pcPart" placeholder="Particulars"></td><td class="ctr">auto</td><td class="muted">auto</td>
      <td><input type="number" id="pcStat" min="0" step="any" placeholder="Stationery"></td>
      <td><input type="number" id="pcConv" min="0" step="any" placeholder="Conveyance"></td>
      <td><input type="number" id="pcOther" min="0" step="any" placeholder="Other"></td></tr>
      <tr class="addrow"><td colspan="8"><button class="btn" onclick="pcAdd()">+ Add Row in Table (Balanced Save)</button>
      <span class="muted">Receipt dalen to Petty Cash Dr / Cash Cr; kharcha dalen to Stationery/Conveyance/Other Dr / Petty Cash Cr.</span></td></tr>`:""));
}
function pcAdd(){
  const receipt=+($("#pcReceipt").value||0),st=+($("#pcStat").value||0),cv=+($("#pcConv").value||0),ot=+($("#pcOther").value||0);
  const id=n=>accByName(n).id,date=$("#pcDate").value,part=$("#pcPart").value;
  if(receipt>0&&st+cv+ot===0){
    if(addEntry(date,"Cash Journal",part||"Petty cash float received",[{account:id("Petty Cash"),debit:receipt,credit:0},{account:id("Cash"),debit:0,credit:receipt}]))render();
    return;
  }
  if(st+cv+ot<=0){alert("Stationery, Conveyance, Other ya Receipt mein amount dalen.");return;}
  const lines=[{account:id("Stationery Expense"),debit:st,credit:0},{account:id("Conveyance Expense"),debit:cv,credit:0},
    {account:id("Miscellaneous Expense"),debit:ot,credit:0},{account:id("Petty Cash"),debit:0,credit:st+cv+ot}].filter(l=>l.debit>0||l.credit>0);
  if(addEntry(date,"Petty Cash Journal",part||"Petty cash expenses",lines))render();
}
function CashBook(){
  $("#app").innerHTML=`<div class="panel book">${cashBookTable(true)}
   <p class="muted">Left side = Receipts, Right side = Payments. Balance c/d se Cash aur Bank columns dono taraf barabar ho jate hain, bilkul textbook ki tarah.</p></div>
   <div class="panel book">${pettyTable(true)}<p class="muted">Petty Cash balance: <b>${fmt(nameBal("Petty Cash"))}</b></p></div>`;
}

/* --- Journals textbook tables + in-table add row --- */
function journalAddRow(type){
  if(["Purchase Journal","Sales Journal","Purchase Return Journal","Sales Return Journal"].includes(type))
    return `<tr class="addrow"><td><input type="date" id="jaDate" value="${today()}"></td><td class="ctr">auto</td>
     <td><input id="jaParty" placeholder="Party name"></td><td class="ctr">auto</td>
     <td><input type="number" id="jaAmt" min="0" step="any" placeholder="Amount"></td>
     <td><button class="btn" onclick="jaAdd('${type}')">+ Add Row</button></td></tr>`;
  return `<tr class="addrow"><td><input type="date" id="jaDate" value="${today()}"></td>
   <td><select id="jaDr">${accOptions(S.accounts[0].id)}</select> Dr<br><select id="jaCr">${accOptions(accByName("Capital")?.id)}</select> Cr
   <input id="jaNarr" placeholder="Narration"></td><td class="ctr">auto</td>
   <td><input type="number" id="jaAmt" min="0" step="any" placeholder="Amount"></td><td></td>
   <td><button class="btn" onclick="jaAdd('${type}')">+ Add Row</button></td></tr>`;
}
function jaAdd(type){
  const date=$("#jaDate").value,amt=+($("#jaAmt").value||0),id=n=>accByName(n).id;
  if(amt<=0){alert("Amount dalen.");return;}
  const conf={"Purchase Journal":[{account:id("Purchases"),debit:amt,credit:0},{account:id("Accounts Payable"),debit:0,credit:amt}],
    "Sales Journal":[{account:id("Accounts Receivable"),debit:amt,credit:0},{account:id("Sales"),debit:0,credit:amt}],
    "Purchase Return Journal":[{account:id("Accounts Payable"),debit:amt,credit:0},{account:id("Purchase Returns"),debit:0,credit:amt}],
    "Sales Return Journal":[{account:id("Sales Returns"),debit:amt,credit:0},{account:id("Accounts Receivable"),debit:0,credit:amt}]};
  if(conf[type]){if(addEntry(date,type,type.replace(" Journal",""),conf[type],$("#jaParty").value))render();return;}
  const dr=$("#jaDr").value,cr=$("#jaCr").value;
  if(dr===cr){alert("Debit aur Credit account alag alag select karen.");return;}
  if(addEntry(date,type,$("#jaNarr").value,[{account:dr,debit:amt,credit:0},{account:cr,debit:0,credit:amt}]))render();
}
function journalTable(type){
  if(type==="Cash Journal")return cashBookTable(true);
  if(type==="Petty Cash Journal")return pettyTable(true);
  const list=entriesOf(type);
  if(["Purchase Journal","Sales Journal","Purchase Return Journal","Sales Return Journal"].includes(type)){
    const conf={"Purchase Journal":["Purchases","debit","Supplier","Invoice No."],
      "Sales Journal":["Sales","credit","Customer","Invoice No."],
      "Purchase Return Journal":["Purchase Returns","credit","Supplier","Debit Note No."],
      "Sales Return Journal":["Sales Returns","debit","Customer","Credit Note No."]}[type];
    let total=0;
    const rows=list.map(e=>{const amt=lineAmt(e,conf[0],conf[1]);total+=amt;
      const lfId=e.lines.find(l=>acc(l.account)?.name!==conf[0])?.account;
      return `<tr><td>${e.date}</td><td class="ctr">${e.voucher}</td><td>${esc(e.party||otherNames(e,[conf[0]]))} <button class="mini" onclick="editEntry('${e.id}')">Edit</button></td>
       <td class="ctr">${lfOf(lfId)}</td><td class="num">${fmtN(amt)}</td><td><button class="mini danger" onclick="delEntry('${e.id}')">Delete</button></td></tr>`;}).join("");
    return `<h2 class="book-title">${type}</h2>`+bookTable(["Date",conf[3],conf[2],"L/F","~Amount (Rs.)",""],
      rows+`<tr class="total"><td colspan="4"></td><td class="num">${fmtN(total)}</td><td></td></tr>`+journalAddRow(type));
  }
  return `<h2 class="book-title">${type}</h2>`+generalTable(list,type);
}
function generalTable(list,addType){
  let td=0,tc=0;
  const rows=list.map(e=>e.lines.map((l,i)=>{td+=+l.debit||0;tc+=+l.credit||0;
    return `<tr>${i===0?`<td rowspan="${e.lines.length}">${e.date}</td>`:""}
    <td>${l.credit?"&nbsp;&nbsp;&nbsp;&nbsp;To ":""}${esc(acc(l.account)?.name||"?")}${i===e.lines.length-1&&e.narration?`<br><span class="muted">(${esc(e.narration)}${e.party?" — "+esc(e.party):""})</span>`:""}</td>
    <td class="ctr">${lfOf(l.account)}</td><td class="num">${fmtN(l.debit)}</td><td class="num">${fmtN(l.credit)}</td>
    ${i===0?`<td rowspan="${e.lines.length}"><span class="muted">${e.voucher}</span><br><button class="mini" onclick="editEntry('${e.id}')">Edit</button><button class="mini danger" onclick="delEntry('${e.id}')">Delete</button></td>`:""}</tr>`;}).join("")).join("");
  return bookTable(["Date","Particulars","L/F","~Debit (Rs.)","~Credit (Rs.)","V/N"],
    (rows||`<tr><td colspan="6" class="ctr muted">Abhi koi entry nahi — neeche table mein row add karen.</td></tr>`)+
    `<tr class="total"><td colspan="3"></td><td class="num">${fmtN(td)}</td><td class="num">${fmtN(tc)}</td><td></td></tr>`+
    (addType?journalAddRow(addType):""));
}

/* --- Ledgers two-sided T-account --- */
function Ledgers(){
  const accounts=S.accounts.filter(a=>(a.ledger||"general")===ledgerTab);
  if(!accounts.some(a=>a.id===ledgerAccount))ledgerAccount=accounts[0]?.id||"";
  const b=balances();
  const summary=accounts.map(a=>`<tr><td>${esc(a.name)}</td><td class="ctr">${lfOf(a.id)}</td><td>${a.type}</td>
    <td class="num">${fmtN(b[a.id].dr)}</td><td class="num">${fmtN(b[a.id].cr)}</td>
    <td class="num">${fmtN(Math.abs(b[a.id].dr-b[a.id].cr))} ${b[a.id].dr>=b[a.id].cr?"Dr":"Cr"}</td>
    <td><button class="mini" onclick="ledgerAccount='${a.id}';Ledgers()">Open</button></td></tr>`).join("");
  let detail="";const a=acc(ledgerAccount);
  if(a){
    const L=[],R=[];let tl=0,tr=0;
    if(a.opening){const drSide=DEBIT_NORMAL.includes(a.type)||a.name==="Drawings";
      (drSide?L:R).push({date:"",part:"Balance b/d",jf:"",amt:a.opening});if(drSide)tl+=a.opening;else tr+=a.opening;}
    S.entries.forEach(e=>e.lines.filter(l=>l.account===a.id).forEach(l=>{
      const opp=e.lines.filter(x=>x.account!==a.id).map(x=>acc(x.account)?.name).join(", ");
      if(l.debit){L.push({e,date:e.date,part:"To "+opp,jf:e.voucher,amt:l.debit});tl+=l.debit;}
      if(l.credit){R.push({e,date:e.date,part:"By "+opp,jf:e.voucher,amt:l.credit});tr+=l.credit;}
    }));
    const bal=tl-tr,Lx=[...L],Rx=[...R];
    if(bal>0)Rx.push({date:"",part:"Balance c/d",jf:"",amt:bal});
    if(bal<0)Lx.push({date:"",part:"Balance c/d",jf:"",amt:-bal});
    const n=Math.max(Lx.length,Rx.length,1);let rows="";
    const side=r=>r?`<td>${r.date}</td><td>${esc(r.part)}${r.e?` <button class="mini" onclick="editEntry('${r.e.id}')">Edit</button>`:""}</td><td class="ctr">${r.jf}</td><td class="num">${fmtN(r.amt)}</td>`
      :`<td></td><td></td><td></td><td></td>`;
    for(let i=0;i<n;i++)rows+=`<tr>${side(Lx[i])}${side(Rx[i])}</tr>`;
    const tot=Math.max(tl,tr);
    rows+=`<tr class="total"><td colspan="3"></td><td class="num">${fmtN(tot)}</td><td colspan="3"></td><td class="num">${fmtN(tot)}</td></tr>`;
    rows+=`<tr class="addrow"><td><input type="date" id="lgDate" value="${today()}"></td>
      <td colspan="2"><select id="lgOpp">${S.accounts.filter(x=>x.id!==a.id).map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select>
      <input id="lgNarr" placeholder="Narration"></td>
      <td><input type="number" id="lgDr" min="0" step="any" placeholder="Debit"></td>
      <td colspan="3" class="muted">ya Credit →</td>
      <td><input type="number" id="lgCr" min="0" step="any" placeholder="Credit"></td></tr>
      <tr class="addrow"><td colspan="8"><button class="btn" onclick="lgAdd('${a.id}')">+ Add Row in Ledger (Balanced Save)</button>
      <span class="muted">Debit dalen to ye account Dr, opposite Cr; Credit dalen to ulta.</span></td></tr>`;
    detail=`<div class="panel book"><h2 class="book-title">${esc(a.name)} Account</h2>
     <div class="drcr"><span>Dr.</span><span>Cr.</span></div>
     ${bookTable(["Date","Particulars","J/F","~Amount (Rs.)","Date","Particulars","J/F","~Amount (Rs.)"],rows)}</div>`;
  }
  $("#app").innerHTML=`<div class="panel book"><h2>Ledgers</h2>
   <div class="subnav">${Object.keys(LEDGERS).map(k=>`<button class="${k===ledgerTab?"active":""}" onclick="ledgerTab='${k}';ledgerAccount='';Ledgers()">${LEDGERS[k]}</button>`).join("")}</div>
   ${accounts.length?bookTable(["Account","L/F","Type","~Total Debit","~Total Credit","~Balance",""],summary):'<p class="muted">Is ledger mein koi account nahi.</p>'}
  </div>${detail}`;
}
function lgAdd(accId){
  const dr=+($("#lgDr").value||0),cr=+($("#lgCr").value||0),opp=$("#lgOpp").value;
  if((dr>0)===(cr>0)){alert("Debit ya Credit, sirf ek mein amount dalen.");return;}
  const amt=dr||cr;
  const lines=dr>0?[{account:accId,debit:amt,credit:0},{account:opp,debit:0,credit:amt}]
                   :[{account:opp,debit:amt,credit:0},{account:accId,debit:0,credit:amt}];
  const names=lines.map(l=>acc(l.account)?.name);
  let type="Residual Entries";
  if(names.includes("Cash")||names.includes("Bank"))type="Cash Journal";
  else if(names.includes("Sales")&&lines.find(l=>acc(l.account)?.name==="Sales")?.credit)type="Sales Journal";
  else if(names.includes("Purchases")&&lines.find(l=>acc(l.account)?.name==="Purchases")?.debit)type="Purchase Journal";
  else if(names.includes("Petty Cash")&&lines.find(l=>acc(l.account)?.name==="Petty Cash")?.credit)type="Petty Cash Journal";
  if(addEntry($("#lgDate").value,type,$("#lgNarr").value||"Ledger entry",lines))render();
}

/* --- Trial Balance textbook, opening cells editable --- */
function TrialBalance(){
  const b=balances(),t=trialTotals(S);
  const rows=S.accounts.map(a=>{const diff=b[a.id].dr-b[a.id].cr;
    if(Math.abs(diff)<0.005&&!a.opening)return "";
    return `<tr><td>${esc(a.name)}</td><td class="ctr">${lfOf(a.id)}</td>
     <td class="num">${diff>0?fmtN(diff):""}</td><td class="num">${diff<0?fmtN(-diff):""}</td>
     <td><input type="number" id="tbOpen-${a.id}" min="0" step="any" value="${a.opening||0}" style="width:110px">
     <button class="mini" onclick="tbSaveOpening('${a.id}')">Save</button></td></tr>`;}).join("");
  $("#app").innerHTML=`<div class="panel book"><h2 class="book-title">Trial Balance</h2>
   ${bookTable(["Particulars","L/F","~Debit (Rs.)","~Credit (Rs.)","Opening Balance (editable)"],
     rows+`<tr class="total"><td colspan="2"></td><td class="num">${fmtN(t.dr)}</td><td class="num">${fmtN(t.cr)}</td><td></td></tr>`)}
   <p class="${t.balanced?"balanced":"unbalanced"}">${t.balanced?"✓ Trial Balance balanced hai — Debit = Credit":"✗ Balanced nahi — opening balances ka total Debit = Credit karen"}</p>
   <button class="btn" onclick="downloadCSV()">CSV Download</button>
   <button class="btn alt" onclick="window.print()">Print / PDF</button></div>`;
}
function tbSaveOpening(id){
  const v=+($("#tbOpen-"+id).value||0);
  if(v<0){alert("Opening balance negative nahi ho sakta.");return;}
  acc(id).opening=v;save();TrialBalance();
}

if(typeof document!=="undefined"&&document.querySelector("#app"))render();
