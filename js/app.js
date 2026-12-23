'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const rs=n=>'Rs. '+Math.round(n).toLocaleString('en-PK');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
const toast=m=>{const t=document.createElement('div');t.className='toast';t.textContent=m;document.body.append(t);setTimeout(()=>t.remove(),2200)};

/* ---------- Catalogue data (sample prices: verify with company) ---------- */
const SERIES={'1121':{code:'1121',kg:420,types:['Steam','Sella','White','Brown']},'1509':{code:'1509',kg:380,types:['Steam','Sella','White']},'PK-386':{code:'PK386',kg:300,types:['White','Steam']},'Super Fine':{code:'SF',kg:340,types:['Steam','Sella']},'C-9':{code:'C9',kg:270,types:['Steam','White']}};
const ADJ={Sella:20,Brown:30,Steam:0,White:-10},PACKS=[5,10,25],LOW=50,STAGES=['Paddy Intake','Milling','Grading','Packaging','Shop Dispatch'];
const PRODUCTS=[];for(const s in SERIES)SERIES[s].types.forEach(t=>PRODUCTS.push({id:'RICE-'+String(PRODUCTS.length+1).padStart(3,'0'),name:`${s} ${t} Rice`,series:s,type:t,kg:SERIES[s].kg+ADJ[t],brand:'Hi-Tech',desc:`${t} rice from the ${s} series.`}));
const SHOPS=[['Head Office – Hi-Tech Grain Mills','Sahiwal','17-KM Arifwala Road, Sahiwal'],['FPS Okara','Okara','Near Sutluj Girls High School, GT Road, Okara'],['FPS Bahawalnagar','Bahawalnagar','Near Al Jannat Ice Cream, Qasim Road, Bahawalnagar'],['FPS Multan','Multan','Near Ahmadabad Metro Station, Mumtazabad Road, Near 14# Chungi, Multan'],['FPS Pakpattan','Pakpattan','Near New Gallah Mandi, Dipalpur Road, Jamal Chowk, Pakpattan'],['Fair Price Shop Burewala','Burewala','Shop No. 89G, Machli Bazar, Burewala'],['FPS Ghaziabad','Ghaziabad','Opposite JoJo Sports, Chichawatni Road, Ghaziabad'],['FPS Chichawatni','Chichawatni','Shop No. 2–3, Purana Taxi Stand, Near Civil Hospital, Chichawatni'],['FPS Vehari','Vehari','Club Road, Vehari'],['FPS Lodhran','Lodhran','Near Fowara Chowk, Lodhran']].map((s,i)=>({id:'S'+i,name:s[0],city:s[1],addr:s[2],phone:'Number to be added',hours:'9:00 AM – 8:00 PM'}));
const prod=id=>PRODUCTS.find(p=>p.id===id),shop=id=>SHOPS.find(s=>s.id===id);
const price=(p,pk)=>{const u=cur();return Math.round(p.kg*pk*(u&&u.role==='dealer'&&u.verified?0.88:1))};

/* ---------- Storage ---------- */
let DB;
const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('hitech',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const idbGet=async()=>{const d=await idb();return new Promise(r=>{const q=d.transaction('kv').objectStore('kv').get('db');q.onsuccess=()=>r(q.result);q.onerror=()=>r()})};
const save=()=>idb().then(d=>d.transaction('kv','readwrite').objectStore('kv').put(JSON.parse(JSON.stringify(DB)),'db'));
const cur=()=>DB.users.find(u=>u.id==sessionStorage.uid);
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function pw(p,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},k,256))}
async function mkUser(id,name,email,role,pass,verified=1,phone='03000000000'){const salt=hex(crypto.getRandomValues(new Uint8Array(8)));return{id,name,email:email.toLowerCase(),phone,role,verified,points:0,salt,hash:await pw(pass,salt)}}
const csv=(name,rows)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n')],{type:'text/csv'}));a.download=name;a.click()};
const audit=m=>{DB.audit.unshift({t:new Date().toISOString(),u:(cur()||{}).name||'Guest',m});save()};
function seedStock(){const s={};SHOPS.forEach((h,i)=>{s[h.id]={};PRODUCTS.forEach((p,j)=>s[h.id][p.id]=(i*131+j*71)%11===0?20+(j%3)*10:100+(i*37+j*53)%500)});return s}

/* ---------- GrainTrust: append-only, hash-chained ledger ---------- */
async function sha(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const link=(e)=>[e.prev,e.batch,e.stage,e.time,e.note].join('|');
async function addEvent(batch,stage,note,time){const L=DB.ledger,e={batch,stage,time:time||new Date().toISOString(),note,prev:L.length?L[L.length-1].hash:'GENESIS'};e.hash=await sha(link(e));L.push(e);save()}
async function verifyChain(){let prev='GENESIS';for(const e of DB.ledger){if(e.prev!==prev||e.hash!==await sha(link(e)))return{ok:false,at:e};prev=e.hash}return{ok:true}}
const NOTES=['Paddy lot received and weighed at the mill, 17-KM Arifwala Road.','Milled and polished in a single run.','Grain length and broken-grain check passed.','Packed in retail bags and QR labelled.'];
async function seedBatch(id,series,type,upto,dest){DB.batches.push({id,series,type,supplier:'Demo supplier',qty:5000,moisture:13});
 for(let k=0;k<upto;k++)await addEvent(id,STAGES[k],k<4?NOTES[k]:'Dispatched to '+dest,new Date(Date.UTC(2026,8,12+k*2,9)).toISOString())}
const ready=(async()=>{DB=await idbGet();
 if(!DB||!DB.users){DB={stock:seedStock(),orders:[],batches:[],ledger:[],audit:[],cart:[],users:[],inq:[],subs:[],news:[{id:1,title:'Welcome to the new Hi-Tech website',body:'Browse our rice, find your nearest Fair Price Shop and verify any bag with its Batch ID.',t:new Date().toISOString()}]};
  DB.users.push(await mkUser(1,'Administrator','admin@hitech.pk','admin','Admin@123'),await mkUser(2,'Store Staff','staff@hitech.pk','staff','Staff@123'),await mkUser(3,'Demo Customer','demo@hitech.pk','customer','Demo@123'),await mkUser(4,'Demo Dealer','dealer@hitech.pk','dealer','Dealer@123'));
  await seedBatch('HT-1121-2026-001','1121','Sella',5,'FPS Multan');await seedBatch('HT-1509-2026-002','1509','Steam',3);save()}})();

/* ---------- Shared helpers ---------- */
const stockOf=(s,p)=>DB.stock[s][p];
const total=pid=>SHOPS.reduce((a,s)=>a+stockOf(s.id,pid),0);
const badge=n=>n<=0?'<span class="tag out">Out of stock</span>':n<LOW?'<span class="tag low">Low stock</span>':'<span class="tag ok">In stock</span>';
const qr=url=>{const q=qrcode(0,'M');q.addData(url);q.make();return`<div class="qr" role="img" aria-label="QR code for batch page">${q.createSvgTag(4)}</div>`};
const batchUrl=id=>new URL('verify.html?b='+encodeURIComponent(id),location.href).href;
const TR={en:{home:'Home',products:'Products',shops:'Fair Price Shops',verify:'Verify a batch',cart:'Cart',account:'My account',login:'Sign in',staff:'Staff',out:'Sign out',hero:'Rice you can trace, from paddy to your shelf.',browse:'Browse rice'},
ur:{home:'ہوم',products:'مصنوعات',shops:'فیئر پرائس شاپس',verify:'بیچ کی تصدیق',cart:'کارٹ',account:'میرا اکاؤنٹ',login:'سائن اِن',staff:'اسٹاف',out:'سائن آؤٹ',hero:'دھان سے آپ کی شیلف تک، چاول جس کا سراغ ملتا ہے۔',browse:'چاول دیکھیں'},
rm:{home:'Home',products:'Products',shops:'Fair Price Shops',verify:'Batch ki tasdeeq',cart:'Cart',account:'Mera account',login:'Sign in',staff:'Staff',out:'Sign out',hero:'Dhan se aap ki shelf tak, chawal jis ka suragh milta hai.',browse:'Chawal dekhein'}};
const lang=localStorage.lang||'en',t=k=>(TR[lang]||TR.en)[k]||TR.en[k];
function shell(){const pg=document.body.dataset.page,u=cur(),L=[['index',t('home')],['products',t('products')],['shops',t('shops')],['verify',t('verify')],['cart',t('cart')+(DB.cart.length?` (${DB.cart.length})`:'')]];
 u?L.push(['account',t('account')]):L.push(['login',t('login')]);if(u&&(u.role==='staff'||u.role==='admin'))L.push(['admin',t('staff')]);
 document.documentElement.lang=lang==='ur'?'ur':'en';document.documentElement.dir=lang==='ur'?'rtl':'ltr';
 $('#nav').innerHTML=`<a class="brand" href="index.html"><b>Hi-Tech</b> Grain &amp; Rice Mills</a><nav>${L.map(([f,x])=>`<a href="${f}.html"${f===pg?' aria-current="page"':''}>${x}</a>`).join('')}<select id="lg" aria-label="Language"><option value="en">English</option><option value="ur">اردو</option><option value="rm">Roman Urdu</option></select>${u?`<a href="#" id="so">${t('out')}</a>`:''}</nav>`;
 $('#lg').value=lang;$('#lg').onchange=e=>{localStorage.lang=e.target.value;location.reload()};const so=$('#so');if(so)so.onclick=e=>{e.preventDefault();audit('Signed out');delete sessionStorage.uid;location.href='index.html'};
 $('#foot').textContent='© Hi-Tech Grain & Rice Mills (Private) Limited, 17-KM Arifwala Road, Sahiwal. Prices, pack sizes and shop details are sample data; verify with the company before publishing.'}
const opts=(a,sel)=>a.map(x=>`<option${x===sel?' selected':''}>${esc(x)}</option>`).join('');

/* ---------- Pages ---------- */
const P={
index(){$('#app').innerHTML=`<section class="hero"><div><h1>${t('hero')}</h1><p>Hi-Tech Grain &amp; Rice Mills mills and packs 1121, 1509, PK-386, Super Fine and C-9 rice, sold through ten locations across southern Punjab.</p><a class="btn" href="products.html">${t('browse')}</a> <a class="btn alt" href="shops.html">Find a shop</a></div>
 <form class="lookup" id="lk"><h3>Check the bag in your hands</h3><p class="mute">Type the Batch ID printed on the bag, or scan its QR code.</p><div class="row"><input id="b" placeholder="HT-1121-2026-001" aria-label="Batch ID" required><button>Verify batch</button></div></form></section>
 <h2>How GrainTrust follows each batch</h2><ol class="steps">${STAGES.map(s=>`<li>${s}</li>`).join('')}</ol><p class="mute">Each step is written to a hash-chained record. If anyone edits history later, the check on the verify page fails.</p>
 <h2>News</h2>${DB.news.slice().reverse().slice(0,3).map(n=>`<div class="card"><b>${esc(n.title)}</b><br>${esc(n.body)}</div>`).join('')}<h2>Our rice series</h2><div class="grid">${Object.keys(SERIES).map(s=>`<a class="card" href="products.html?series=${encodeURIComponent(s)}" style="text-decoration:none;color:inherit"><h3>${s} series</h3><span class="mute">${SERIES[s].types.join(', ')}</span></a>`).join('')}</div>`;
 $('#lk').onsubmit=e=>{e.preventDefault();location.href='verify.html?b='+encodeURIComponent($('#b').value.trim())}},

products(){const q=new URLSearchParams(location.search);
 $('#app').innerHTML=`<h1>Rice products</h1><div class="bar"><input id="q" placeholder="Search rice" aria-label="Search"><select id="se" aria-label="Series"><option value="">All series</option>${opts(Object.keys(SERIES),q.get('series'))}</select><select id="ty" aria-label="Rice type"><option value="">All types</option>${opts(['Steam','Sella','White','Brown'])}</select><select id="pk" aria-label="Pack size">${PACKS.map(p=>`<option value="${p}">${p} KG</option>`).join('')}</select><select id="sh" aria-label="Shop"><option value="">Any shop</option>${SHOPS.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div><div class="grid" id="gr"></div>`;
 const draw=()=>{const pk=+$('#pk').value,sh=$('#sh').value,t=$('#q').value.toLowerCase();
  const L=PRODUCTS.filter(p=>(!$('#se').value||p.series===$('#se').value)&&(!$('#ty').value||p.type===$('#ty').value)&&p.name.toLowerCase().includes(t));
  $('#gr').innerHTML=L.map(p=>{const n=sh?stockOf(sh,p.id):total(p.id);return`<article class="card"><h3>${p.name}</h3><div class="mute">${p.id} · ${p.brand} · ${p.desc}</div><p class="price">${rs(price(p,pk))} <span class="mute">for ${pk} KG</span></p>${badge(n)} <span class="mute">${sh?'at this shop':'across all shops'}</span><p><button class="sm" data-add="${p.id}"${n<pk?' disabled':''}>Add to cart</button></p></article>`}).join('')||'<p>No rice matches these filters. Clear a filter to see more.</p>'};
 $$('.bar>*').forEach(e=>e.oninput=draw);draw();
 $('#gr').onclick=e=>{const id=e.target.dataset.add;if(!id)return;const pack=+$('#pk').value,c=DB.cart.find(x=>x.pid===id&&x.pack===pack);c?c.qty++:DB.cart.push({pid:id,pack,qty:1});save();shell();toast('Added to cart')}},

shops(){$('#app').innerHTML=`<h1>Fair Price Shops</h1><div class="bar"><input id="q" placeholder="Search by city or district" aria-label="City"><button id="geo" class="alt">Use my location</button></div><p class="mute" id="gm"></p><div class="grid" id="gr"></div>`;
 const draw=()=>{const t=$('#q').value.toLowerCase();$('#gr').innerHTML=SHOPS.filter(s=>(s.city+s.name+s.addr).toLowerCase().includes(t)).map(s=>{const m='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(s.name+' '+s.addr);const k=PRODUCTS.filter(p=>stockOf(s.id,p.id)>0).length;return`<article class="card"><h3>${esc(s.name)}</h3><p>${esc(s.addr)}</p><p class="mute">${s.hours} · ${s.phone}<br>${k} of ${PRODUCTS.length} products in stock</p><a class="btn sm" href="${m}" target="_blank" rel="noopener">Get directions</a></article>`}).join('')||'<p>No shop found in that city. Try a nearby city.</p>'};
 $('#q').oninput=draw;draw();
 $('#geo').onclick=()=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>{$('#gm').innerHTML=`Your location: ${p.coords.latitude.toFixed(3)}, ${p.coords.longitude.toFixed(3)}. <a href="https://www.google.com/maps/search/Hi-Tech+Fair+Price+Shop/@${p.coords.latitude},${p.coords.longitude},10z" target="_blank" rel="noopener">See shops near you on the map</a>`},()=>toast('Location permission was denied')):toast('Geolocation is not supported')},

verify(){const id=(new URLSearchParams(location.search).get('b')||'').trim();
 $('#app').innerHTML=`<h1>Verify a batch</h1><form class="bar" id="f"><input id="b" value="${esc(id)}" placeholder="HT-1121-2026-001" aria-label="Batch ID" required><button>Verify</button></form><div id="res"></div>`;
 $('#f').onsubmit=e=>{e.preventDefault();location.search='?b='+encodeURIComponent($('#b').value.trim())};
 if(!id)return;(async()=>{const b=DB.batches.find(x=>x.id.toLowerCase()===id.toLowerCase()),r=$('#res');
  if(!b)return r.innerHTML='<p>No batch found with that ID. Check the code printed on the bag and try again.</p>';
  const ev=DB.ledger.filter(e=>e.batch===b.id),ch=await verifyChain(),mill=ev.find(e=>e.stage==='Milling'),dis=ev.find(e=>e.stage==='Shop Dispatch');
  const fresh=mill?(d=>{d.setFullYear(d.getFullYear()+1);return fmt(d)})(new Date(mill.time)):'';
  r.innerHTML=`<p>${ch.ok?'<span class="seal">Record intact</span>':'<span class="seal bad">Record altered. Do not trust this history.</span>'}</p><h2>${b.id}: ${b.series} ${b.type} Rice</h2>
  <div class="grid"><div class="card"><b>Milling date</b><br>${mill?fmt(mill.time):'Not milled yet'}</div><div class="card"><b>Dispatch point</b><br>${dis?esc(dis.note.replace('Dispatched to ','')):'Not dispatched yet'}</div><div class="card"><b>Best before</b><br>${fresh||'After milling'} <span class="mute">(12 months from milling)</span></div></div>
  <h2>Journey</h2><ol class="chain">${ev.map(e=>`<li><b>${e.stage}</b> <span class="mute">${fmt(e.time)}</span><br>${esc(e.note)}<div class="hash">Hash ${e.hash.slice(0,24)}… links to ${e.prev.slice(0,12)}…</div></li>`).join('')}</ol>
  <div class="card" style="display:inline-block">${qr(batchUrl(b.id))}<p class="mute">QR code for this batch<br><button class="sm alt noprint" onclick="print()">Print label</button></p></div>`})()}
};

function invoice(id){const o=DB.orders.find(x=>x.id===id),w=open('','_blank');w.document.write(`<title>${o.id}</title><body style="font:16px sans-serif;max-width:600px;margin:2rem auto"><h2>Hi-Tech Grain &amp; Rice Mills (Private) Limited</h2><p>17-KM Arifwala Road, Sahiwal<br>Invoice ${o.id} · ${fmt(o.time)}<br>Customer: ${esc(o.name)} (${esc(o.phone)})<br>Shop: ${esc(shop(o.shop).name)}</p><table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th>Item</th><th>Pack</th><th>Qty</th><th>Amount</th></tr>${o.items.map(i=>`<tr><td>${i.name}</td><td>${i.pack} KG</td><td>${i.qty}</td><td>${rs(i.amt)}</td></tr>`).join('')}</table><h3>Total ${rs(o.total)}</h3><script>print()<\/script></body>`);w.document.close()}

