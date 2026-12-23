"use strict";
/* HisaabPro — double-entry accounting. Data: localStorage key "hisaabpro". */
const $=s=>document.querySelector(s);
const fmt=n=>"Rs. "+Number(n||0).toLocaleString("en-PK",{maximumFractionDigits:2});
const today=()=>new Date().toISOString().slice(0,10);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const DEBIT_NORMAL=["Asset","Expense"];

/* Journal taxonomy: 6 special + 3 general */
const SPECIAL_JOURNALS=["Cash Journal","Purchase Journal","Sales Journal","Purchase Return Journal","Sales Return Journal","Petty Cash Journal"];
const GENERAL_JOURNALS=["Opening Entries","Closing Entries","Residual Entries"];
const ALL_JOURNALS=[...SPECIAL_JOURNALS,...GENERAL_JOURNALS];
/* migrate old type names */
const TYPE_MAP={"General Journal":"Residual Entries","Sales Journal":"Sales Journal","Purchases Journal":"Purchase Journal",
 "Sales Returns Journal":"Sales Return Journal","Purchase Returns Journal":"Purchase Return Journal",
 "Cash Receipts Journal":"Cash Journal","Cash Payments Journal":"Cash Journal","Bank Journal":"Cash Journal",
 "Petty Cash Journal":"Petty Cash Journal","Opening Journal":"Opening Entries","Closing Journal":"Closing Entries",
 "Adjustment Journal":"Residual Entries"};

const DEFAULT_ACCOUNTS=[
 ["Cash","Asset","general"],["Petty Cash","Asset","general"],["Bank","Asset","general"],
 ["Accounts Receivable","Asset","sales"],["Inventory / Stock","Asset","general"],
 ["Furniture & Equipment","Asset","general"],["Prepaid Expenses","Asset","general"],
 ["Accounts Payable","Liability","purchase"],["Loan Payable","Liability","general"],["Accrued Expenses","Liability","general"],
 ["Capital","Capital","general"],["Drawings","Capital","general"],
 ["Sales","Income","general"],["Sales Returns","Income","general"],["Discount Received","Income","general"],["Other Income","Income","general"],
 ["Purchases","Expense","general"],["Purchase Returns","Expense","general"],["Discount Allowed","Expense","general"],
 ["Rent Expense","Expense","general"],["Salaries Expense","Expense","general"],["Utilities Expense","Expense","general"],
 ["Stationery Expense","Expense","general"],["Conveyance Expense","Expense","general"],["Miscellaneous Expense","Expense","general"]
].map((a,i)=>({id:"a"+(i+1),name:a[0],type:a[1],ledger:a[2],opening:0}));

function freshState(){return{accounts:JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS)),entries:[],inventory:[],seq:1};}
function normalize(d){
  if(!d||!Array.isArray(d.accounts)||!Array.isArray(d.entries))return freshState();
  d.inventory=Array.isArray(d.inventory)?d.inventory:[];d.seq=d.seq||(d.entries.length+1);
  d.accounts.forEach(a=>{if(!a.ledger)a.ledger=/receivable/i.test(a.name)?"sales":/payable/i.test(a.name)&&!/loan/i.test(a.name)?"purchase":"general";a.opening=+a.opening||0;});
  if(!d.accounts.some(a=>a.name==="Petty Cash"))d.accounts.splice(1,0,{id:"a"+Date.now(),name:"Petty Cash",type:"Asset",ledger:"general",opening:0});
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
if(typeof module!=="undefined"&&module.exports){module.exports={validateEntry,computeBalances,trialTotals,normalize,freshState,ALL_JOURNALS,SPECIAL_JOURNALS,GENERAL_JOURNALS};}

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

/* ---------- navigation ---------- */
let tab="Dashboard",journalTab="Cash Journal",ledgerTab="general",ledgerAccount="";
const TABS=["Dashboard","Journals","Cash Book","Ledgers","Trial Balance","Chart of Accounts","Receivables & Payables","Inventory","Reports"];
function render(){
  $("#nav").innerHTML=TABS.map(t=>`<button class="${t===tab?"active":""}" onclick="tab='${t}';render()">${t}</button>`).join("");
  ({Dashboard,Journals,CashBook,Ledgers,TrialBalance,Chart,RecPay,Inventory,Reports})[tab.replace(/[^A-Za-z]/g,"")]();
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
function delBtn(e){return `<button class="btn danger" onclick="delEntry('${e.id}')">Delete</button>`;}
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
    <td class="num">${a.opening?fmt(a.opening):"—"}</td><td class="num">${fmt(Math.abs(b[a.id].dr-b[a.id].cr))} ${b[a.id].dr>=b[a.id].cr?"Dr":"Cr"}</td></tr>`).join("");
  $("#app").innerHTML=`<div class="panel"><h2>Chart of Accounts</h2>
   <p class="muted">Assets, Liabilities, Capital, Income, Expenses. Customer ke liye ledger = Sales, supplier ke liye = Purchase select karen. Opening balances ka total Debit = Credit hona chahiye, warna Trial Balance balanced nahi hoga.</p>
   ${table(["Account","Type","Ledger","~Opening","~Balance"],rows)}</div>
  <div class="panel"><h2>Naya Account Add Karen</h2>
   <div class="grid">
    <label>Account Name<input id="aname" placeholder="e.g. Ahmed Traders"></label>
    <label>Type<select id="atype">${["Asset","Liability","Capital","Income","Expense"].map(t=>`<option>${t}</option>`).join("")}</select></label>
    <label>Ledger<select id="aledger"><option value="general">General Ledger</option><option value="sales">Sales Ledger (Customer)</option><option value="purchase">Purchase Ledger (Supplier)</option></select></label>
    <label>Opening Balance (Rs.)<input type="number" id="aopen" min="0" step="any" value="0"></label>
   </div>
   <button class="btn" onclick="addAccount()">Add Account</button></div>`;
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
   <button class="btn" onclick="addItem()">Add Item</button></div>`;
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
function Reports(){
  const inc=S.accounts.filter(a=>a.type==="Income"),exp=S.accounts.filter(a=>a.type==="Expense");
  const ti=inc.reduce((s,a)=>s+netBal(a),0),te=exp.reduce((s,a)=>s+netBal(a),0),profit=ti-te;
  const assets=totalByType("Asset"),liab=totalByType("Liability"),cap=totalByType("Capital");
  const line=(a)=>`<tr><td>${esc(a.name)}</td><td class="num">${fmt(netBal(a))}</td></tr>`;
  $("#app").innerHTML=`
  <div class="panel"><h2>Income Statement</h2>
   <h3>Income</h3>${table(["Account","~Amount"],inc.map(line).join("")+`<tr class="total"><td>Total Income</td><td class="num">${fmt(ti)}</td></tr>`)}
   <h3>Expenses</h3>${table(["Account","~Amount"],exp.map(line).join("")+`<tr class="total"><td>Total Expenses</td><td class="num">${fmt(te)}</td></tr>`)}
   <p class="${profit>=0?"balanced":"unbalanced"}">${profit>=0?"Net Profit":"Net Loss"}: ${fmt(Math.abs(profit))}</p></div>
  <div class="panel"><h2>Balance Sheet</h2>
   ${table(["","~Amount"],`
    <tr><td><b>Assets</b></td><td class="num">${fmt(assets)}</td></tr>
    <tr><td><b>Liabilities</b></td><td class="num">${fmt(liab)}</td></tr>
    <tr><td><b>Capital</b></td><td class="num">${fmt(cap)}</td></tr>
    <tr><td><b>Add: Profit / (Loss)</b></td><td class="num">${fmt(profit)}</td></tr>
    <tr class="total"><td>Liabilities + Capital + Profit</td><td class="num">${fmt(liab+cap+profit)}</td></tr>`)}
   <p class="${Math.abs(assets-(liab+cap+profit))<0.01?"balanced":"unbalanced"}">${Math.abs(assets-(liab+cap+profit))<0.01?"✓ Balance Sheet balanced hai":"✗ Balanced nahi — opening balances check karen"}</p>
   <button class="btn alt" onclick="window.print()">Print / Save PDF</button></div>`;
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
if(typeof document!=="undefined"&&document.querySelector("#app"))render();
