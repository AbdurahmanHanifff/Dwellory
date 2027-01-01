(function(){
"use strict";
/* Connect the live database here (see README). Leave both empty to run the demo. */
var CONFIG={
  supabaseUrl:"",
  supabaseKey:"",
  bucket:"listing-photos",
  gydPerUsd:209,
  siteUrl:""   /* your real address once deployed, e.g. https://lotandkey.gy (used for canonical links and the sitemap) */
};
var LIVE=!!(CONFIG.supabaseUrl&&CONFIG.supabaseKey);
var MAXPH=8, AC=43560, DAY=864e5, LIFE=90, PAGE=24;

var REGIONS={1:"Barima-Waini",2:"Pomeroon-Supenaam",3:"Essequibo Islands-West Demerara",4:"Demerara-Mahaica",5:"Mahaica-Berbice",6:"East Berbice-Corentyne",7:"Cuyuni-Mazaruni",8:"Potaro-Siparuni",9:"Upper Takutu-Upper Essequibo",10:"Upper Demerara-Berbice"};
var TYPES={house:"Houses",lot:"House lots",farm:"Farmland",commercial:"Commercial",apartment:"Apartments"};
var TYPE1={house:"House",lot:"House lot",farm:"Farmland",commercial:"Commercial",apartment:"Apartment"};
var TITLES=["Transport","Certificate of Title","State lease","Agreement of sale only"];
var AMEN=[["electricity","Electricity"],["water","Pipe-borne water"],["road","Paved road"],["drainage","Drainage"],["fenced","Fenced"],["filled","Filled land"]];
var AMEN_LABEL={};AMEN.forEach(function(a){AMEN_LABEL[a[0]]=a[1]});
var FLOOD={never:"Never flooded",rain:"Floods only in exceptional rain",recent:"Flooded in the last 2 years",unknown:"Flood history not given"};
var SELLERS={owner:"Owner",agent:"Agent",developer:"Developer"};
var REASONS=["Looks like a scam","Wrong price or details","Already sold or rented","Duplicate listing","Seller is not the owner","Other"];
var COINS=[["BTC","Bitcoin","bitcoin",6],["ETH","Ethereum","ethereum",4],["USDT","Tether (USDT)","tether",0],["USDC","USD Coin (USDC)","usd-coin",0]];
var TOWNS={"georgetown":4,"diamond":4,"eccles":4,"providence":4,"lamaha":4,"ogle":4,"houston":4,"kitty":4,"campbellville":4,"sophia":4,"herstelling":4,"vreed-en-hoop":3,"vreed en hoop":3,"parika":3,"new amsterdam":6,"rose hall":6,"corriverton":6,"skeldon":6,"anna regina":2,"charity":2,"fort wellington":5,"belladrum":5,"linden":10,"bartica":7,"lethem":9,"mabaruma":1,"mahdia":8};
var FAQ=[
 ["What is a transport in Guyana?","A transport is the record, held at the Deeds Registry, of the last registered transfer of land. It shows who owns the land, not the house on it. The registry keeps only the last transaction, so ask an attorney to trace the earlier owners."],
 ["What is a Certificate of Title?","A Certificate of Title is issued under the Land Registry system in areas declared Land Registration Areas. Each transaction is recorded and an assurance fund backs it. Your attorney should still confirm the entry directly at the registry."],
 ["What is a state lease?","Land leased from the state through the Guyana Lands and Surveys Commission (GL&SC). Ask your attorney for the lease terms, the years left, and written confirmation that it can be transferred to you."],
 ["What should I check before paying a deposit?","See the title documents, hire your own attorney (not the seller's), have the registry searched for the owner, mortgages and claims, walk the boundaries with the survey diagram, and sign an agreement of sale drafted by your attorney before you pay."],
 ["How can I spot a property scam?","Warning signs are a price far below similar properties, a seller who will not meet you, a deposit requested before the title is checked, a name on the title that is not the seller's, and pressure to pay today. Verify identity on both sides of a sale."],
 ["How do I find out if land floods?","Ask neighbours, visit after heavy rain, and look at drainage trenches and sea defences. On Lot & Key every listing can state its flood history: never flooded, floods only in exceptional rain, or flooded in the last 2 years."],
 ["Can I pay with crypto?","Some sellers say they accept Bitcoin, Ethereum, USDT or USDC. Lot & Key only shows which coins a seller says they accept. It never holds money or wallet addresses. Ask your attorney and your bank how such a payment would be recorded for the transport, stamp duty and tax before you agree, and agree the exact amount in writing."],
 ["What does Verified mean?","A Verified listing is one where the team saw the seller's ID and the title documents and the names match. A Verified agent has shown a licence or registration and photo ID that match the profile. Listings without the badge have not been checked."],
 ["How long does a listing stay on Lot & Key?","90 days. The seller can renew it, and should mark it sold or rented when it is gone."]
];
var CHECKS=[
 "Meet the seller in person and see their ID. Confirm the name matches the title.",
 "Hire your own attorney. Do not rely on the seller's attorney.",
 "Have your attorney search the Deeds Registry or Land Registry for the current owner, mortgages and claims.",
 "Ask your attorney to trace the earlier owners, not only the last transaction.",
 "Walk the boundaries with the survey diagram. Meet the neighbours.",
 "Check for people living on the land, rights of way, and drainage or sea defence problems.",
 "Visit after heavy rain, or ask neighbours how the area floods.",
 "Check that electricity, water and road access are really connected and in the seller's name.",
 "Sign an agreement of sale drafted by your attorney before you pay a deposit.",
 "Pay by bank transfer or manager's cheque and keep a receipt for every payment.",
 "Ask your attorney about stamp duty, registration fees and any approvals needed."
];

var $=function(i){return document.getElementById(i)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function safeImg(u){return typeof u==="string"&&(u.indexOf("https://")===0||u.indexOf("data:image/")===0)}
function safeUrl(u){return typeof u==="string"&&/^https:\/\/[^\s]+$/.test(u)&&u.length<=300}
function ld(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}}
function sv(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function rid(){return (window.crypto&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2)}
function loadScript(src){return new Promise(function(res,rej){var s=document.createElement("script");s.src=src;s.onload=res;s.onerror=function(){rej(new Error("Could not load the listings service."))};document.head.appendChild(s)})}
var tt;function toast(m){$("toast").textContent=m;$("toast").hidden=false;clearTimeout(tt);tt=setTimeout(function(){$("toast").hidden=true},3400)}
function ago(ms){var d=Math.floor((Date.now()-ms)/DAY);if(d<=0)return "today";if(d===1)return "yesterday";if(d<30)return d+" days ago";var m=Math.floor(d/30);return m+(m===1?" month ago":" months ago")}
function daysLeft(x){return Math.ceil((x.expiresAt-Date.now())/DAY)}
function copy(t,okMsg){(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t):Promise.reject()).then(function(){toast(okMsg||"Copied")},function(){toast("Select the text to copy it")})}

/* ---------- sample listings (demo mode only) ---------- */
var RAW=[
 {n:1,type:"house",title:"3-bedroom concrete house, corner lot",region:4,town:"Diamond",price:38500000,sqft:7500,beds:3,baths:2,tt:"Transport",am:[0,1,2,3,4],d:"Two-storey concrete house with grilled windows, tiled downstairs and a covered parking area. Corner lot on a paved street, close to the highway and the East Bank market.",age:2,flood:"never",sl:"owner",ver:true,cr:["USDT","BTC"]},
 {n:2,type:"lot",title:"House lot, 50 x 100 ft, ready to build",region:4,town:"Providence",price:14500000,old:15800000,sqft:5000,beds:0,baths:0,tt:"Transport",am:[0,1,2,3,5],d:"Filled and levelled lot in a developed scheme. Water and electricity at the road. Survey diagram available.",age:1,flood:"rain",sl:"agent",ag:"sa1"},
 {n:3,type:"farm",title:"20 acres rice land with drainage access",region:5,town:"Fort Wellington",price:60000000,sqft:20*AC,beds:0,baths:0,tt:"Transport",am:[3],d:"Flat rice land with an irrigation canal on one side and a dam to the main road. Currently planted. Buyer can take over the next crop.",age:5,flood:"rain",sl:"owner"},
 {n:4,type:"house",title:"Wooden house on stilts, large yard",region:3,town:"Vreed-en-Hoop",price:16800000,sqft:9000,beds:3,baths:1,tt:"Transport",am:[0,1,2,4],d:"Traditional elevated wooden house with a shed and fruit trees. Short walk to the stelling and bus route.",age:9,flood:"recent",sl:"owner"},
 {n:5,type:"lot",title:"Two adjoining house lots, Lamaha Gardens",region:4,town:"Georgetown",price:52000000,sqft:12000,beds:0,baths:0,tt:"Certificate of Title",am:[0,1,2,3,4],d:"Two lots sold together or separately. Quiet residential street, walls on three sides.",age:3,flood:"never",sl:"agent",ver:true,ag:"sa2",cr:["USDC"]},
 {n:6,type:"commercial",title:"Corner commercial building, Regent Street area",region:4,town:"Georgetown",price:185000000,sqft:6000,beds:0,baths:4,tt:"Transport",am:[0,1,2,3],d:"Three-level concrete building with ground-floor retail and two floors of offices. High foot traffic.",age:12,flood:"rain",sl:"owner"},
 {n:7,type:"house",title:"4-bedroom house with garden, Linden",region:10,town:"Linden",price:27000000,sqft:8000,beds:4,baths:2,tt:"Certificate of Title",am:[0,1,2,3,4],d:"Well kept family home on a quiet street. Sunroom, large kitchen and a covered back deck.",age:7,flood:"never",sl:"owner"},
 {n:8,type:"apartment",title:"2-bedroom apartment, upstairs unit",region:4,town:"Ogle",price:19500000,sqft:1100,beds:2,baths:1,tt:"Certificate of Title",am:[0,1,2,3],d:"Upper-floor unit in a gated complex with a generator and secured parking. Five minutes from the airport road.",age:4,flood:"never",sl:"developer"},
 {n:9,type:"farm",title:"5 acres cash crop farmland",region:2,town:"Anna Regina",price:11500000,sqft:5*AC,beds:0,baths:0,tt:"Transport",am:[3,5],d:"Cleared land with a trench around three sides. Suitable for vegetables, plantain or small livestock.",age:15,flood:"unknown",sl:"owner"},
 {n:10,type:"lot",title:"Riverfront lot with view of the Essequibo",region:7,town:"Bartica",price:9800000,sqft:8000,beds:0,baths:0,tt:"State lease",am:[0,1],d:"Elevated lot above the flood line, in town and close to the market and stelling.",age:6,flood:"never",sl:"owner"},
 {n:11,type:"house",title:"Newly built 3-bedroom home, Eccles",region:4,town:"Eccles",price:45000000,sqft:6500,beds:3,baths:3,tt:"Transport",am:[0,1,2,3,4],d:"Modern concrete home, built last year. Fitted kitchen, tiled throughout, with water tank and a backup pump.",age:1,flood:"never",sl:"developer",ver:true},
 {n:12,type:"commercial",title:"Warehouse with yard, Houston",region:4,town:"Houston",price:92000000,sqft:15000,beds:0,baths:2,tt:"Transport",am:[0,1,2,4],d:"Steel-frame warehouse with an office, loading bay and a fenced yard. Truck access from the main road.",age:11,flood:"rain",sl:"owner"},
 {n:13,type:"lot",title:"Quarter-acre lot near Lethem town",region:9,town:"Lethem",price:6500000,sqft:AC/4,beds:0,baths:0,tt:"State lease",am:[0,2],d:"Dry, flat savannah land. Road frontage and power poles at the boundary.",age:18,flood:"never",sl:"owner"},
 {n:14,type:"house",title:"2-bedroom house, Rose Hall Town",region:6,town:"Rose Hall",price:14200000,sqft:6000,beds:2,baths:1,tt:"Transport",am:[0,1,2,3],d:"Concrete and wood house on a fenced lot, close to the school and market. Ready to move in.",age:8,flood:"rain",sl:"owner"},
 {n:15,type:"farm",title:"100 acres, mixed farmland and bush",region:6,town:"Corriverton",price:140000000,sqft:100*AC,beds:0,baths:0,tt:"State lease",am:[3],d:"Large block with a mix of cleared land and secondary forest. Road access on the front boundary.",age:20,flood:"unknown",sl:"owner"},
 {n:16,type:"lot",title:"Beachside house lot, Belladrum",region:5,town:"Belladrum",price:5200000,sqft:5000,beds:0,baths:0,tt:"Agreement of sale only",am:[0,2,5],d:"Lot close to the sea defence. The seller holds an agreement of sale, so a buyer's attorney should confirm the title chain.",age:14,flood:"recent",sl:"owner"},
 {n:17,purpose:"rent",type:"apartment",title:"2-bedroom apartment, furnished, Kitty",region:4,town:"Georgetown",price:180000,sqft:950,beds:2,baths:1,am:[0,1,2,3],d:"Furnished upstairs apartment with air conditioning, a generator and secured parking. One month deposit.",age:2,flood:"never",sl:"agent",ver:true,ag:"sa1"},
 {n:18,purpose:"rent",type:"house",title:"3-bedroom family house, Diamond",region:4,town:"Diamond",price:140000,sqft:6000,beds:3,baths:2,am:[0,1,2,3,4],d:"Unfurnished concrete house in a quiet scheme near shops and the main road. Fenced yard with parking for two cars.",age:6,flood:"rain",sl:"owner"},
 {n:19,purpose:"rent",type:"commercial",title:"Ground-floor shop space, Water Street",region:4,town:"Georgetown",price:350000,sqft:1400,beds:0,baths:1,am:[0,1,2],d:"Open shop space on a busy street with a rear storeroom and a back door for deliveries.",age:9,flood:"rain",sl:"owner"},
 {n:20,purpose:"rent",type:"apartment",title:"1-bedroom apartment, Linden",region:10,town:"Linden",price:65000,sqft:600,beds:1,baths:1,am:[0,1,2],d:"Clean one-bedroom flat close to the market. Water included.",age:4,flood:"never",sl:"owner"},
 {n:21,type:"house",title:"4-bedroom house near the market, New Amsterdam",region:6,town:"New Amsterdam",price:22000000,sqft:7000,beds:4,baths:2,tt:"",am:[],d:"Made-up example of an imported listing. The details came from another site and were approved by the team. Use the link to see the original and contact the seller there.",age:1,flood:"unknown",sl:"agent",src:"https://example.com/listings/new-amsterdam-4-bed",srcName:"example.com"}
];
var SAMPLE_AGENTS=[
 {userId:"sa1",name:"Sample Realty (made up)",agency:"Sample Realty",license:"SAMPLE-001",phone:"600-0201",bio:"A made-up agency used to show how agent profiles look.",regions:[3,4],verified:true},
 {userId:"sa2",name:"Demerara Homes (made up)",agency:"Demerara Homes",license:"",phone:"600-0202",bio:"Another made-up agency. This one has not been verified.",regions:[4],verified:false}
];
function samples(){
  var now=Date.now();
  return RAW.map(function(r){return {id:"s"+r.n,sample:true,userId:r.ag||"",createdAt:now-r.age*DAY,expiresAt:now+60*DAY,purpose:r.purpose||"sale",type:r.type,title:r.title,region:r.region,town:r.town,price:r.price,oldPrice:r.old||null,sqft:r.sqft,beds:r.beds,baths:r.baths,tt:r.tt||"",am:r.am.map(function(i){return AMEN[i][0]}),flood:r.flood,sellerType:r.sl,mapUrl:"",d:r.d,seller:"Sample seller",photos:[],status:"active",verified:!!r.ver,crypto:r.cr||[],agentOk:r.sl==="agent",sourceUrl:r.src||"",sourceName:r.srcName||"",phone:r.src?"":"600-01"+(10+r.n),phonePublic:true}});
}

/* ---------- import helpers (admin) ---------- */
function hostOf(u){return String(u).replace(/^https:\/\/(www\.)?/,"").split(/[\/?#]/)[0]}
function guessType(t){t=t.toLowerCase();
  if(/apartment|condo|flat/.test(t))return "apartment";if(/commercial|shop|warehouse|office|building|store/.test(t))return "commercial";
  if(/farm|acre|agricultur|rice|cash crop/.test(t))return "farm";if(/house|home|bungalow|villa|cottage/.test(t))return "house";
  if(/\blot\b|land|plot/.test(t))return "lot";return "house"}
function guessRegion(t){t=t.toLowerCase();for(var k in TOWNS){if(t.indexOf(k)>=0)return TOWNS[k]}return 0}
function mapImport(o){
  function g(){for(var i=0;i<arguments.length;i++){var v=o[arguments[i]];if(v!=null&&v!=="")return v}return ""}
  var url=String(g("url","link","sourceurl","source_url")).trim(),title=String(g("title","name")).trim();
  var rawp=String(g("price","price_gyd","rent")),price=+rawp.replace(/[^0-9.]/g,"");
  if(/USD|US\$/i.test(String(g("currency","price_currency"))+" "+rawp))price*=CONFIG.gydPerUsd;
  if(!safeUrl(url)||title.length<5||!(price>0))return null;
  var purpose=/rent|let|lease/i.test(String(g("purpose","listing_type","status")))?"rent":"sale";
  var type=String(g("type","property_type")).toLowerCase();if(!TYPE1[type])type=guessType(title+" "+type);
  var town=String(g("town","city","location")).trim(),region=+g("region");if(!REGIONS[region])region=guessRegion(town+" "+title);
  return {title:title.slice(0,80),purpose:purpose,type:type,region:region||0,town:town.slice(0,60),price:Math.round(price),sqft:+String(g("sqft","land_sqft","size")).replace(/[^0-9.]/g,"")||0,
    beds:Math.min(20,+g("beds","bedrooms")||0),baths:Math.min(20,+g("baths","bathrooms")||0),d:String(g("description","d")).slice(0,600),sourceUrl:url,sourceName:(String(g("source","sourcename","source_name")).trim()||hostOf(url)).slice(0,60),sellerType:"agent"};
}
function parseCSV(t){
  var rows=[],r=[],f="",q=false;
  for(var i=0;i<t.length;i++){var c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;else if(c===",")  {r.push(f);f=""}
    else if(c==="\n"||c==="\r"){if(c==="\r"&&t[i+1]==="\n")i++;r.push(f);f="";if(r.length>1||r[0]!=="")rows.push(r);r=[]}
    else f+=c}
  r.push(f);if(r.length>1||r[0]!=="")rows.push(r);
  if(!rows.length)return [];
  var h=rows[0].map(function(x){return x.trim().toLowerCase()});
  return rows.slice(1).map(function(a){var o={};h.forEach(function(k,i){o[k]=a[i]});return o});
}
function parseImport(t){
  t=String(t).trim();if(!t)return [];
  if(t[0]==="["||t[0]==="{"){var j=JSON.parse(t);if(Array.isArray(j))return j;return Array.isArray(j.listings)?j.listings:[j]}
  return parseCSV(t);
}

/* ---------- backends ---------- */
function blobToDataURL(b){return new Promise(function(res,rej){var f=new FileReader();f.onload=function(){res(f.result)};f.onerror=function(){rej(new Error("Could not read the photo."))};f.readAsDataURL(b)})}
function hash(s){var h=0;for(var i=0;i<s.length;i++){h=(h*31+s.charCodeAt(i))|0}return Math.abs(h).toString(36)}
function isMine(x){return !!user&&x.userId===user.id}

var Demo={
  key:"lotkey-demo-v3",d:{user:null,listings:[],inq:[],reports:[],stats:{},agents:{},queue:[]},
  init:function(){var j=ld(Demo.key);if(j&&j.listings)Demo.d=j;if(!Demo.d.inq)Demo.d.inq=[];if(!Demo.d.reports)Demo.d.reports=[];if(!Demo.d.stats)Demo.d.stats={};if(!Demo.d.agents)Demo.d.agents={};if(!Demo.d.queue)Demo.d.queue=[];return Promise.resolve(Demo.d.user)},
  persist:function(){try{localStorage.setItem(Demo.key,JSON.stringify(Demo.d));return true}catch(e){return false}},
  find:function(id){return Demo.d.listings.filter(function(l){return l.id===id})[0]},
  signIn:function(email){Demo.d.user={id:"u_"+hash(email.toLowerCase()),email:email,admin:email.toLowerCase()==="admin@demo.test"};Demo.persist();return Promise.resolve(Demo.d.user)},
  signOut:function(){Demo.d.user=null;Demo.persist();return Promise.resolve()},
  isAdmin:function(){return Promise.resolve(!!(Demo.d.user&&Demo.d.user.admin))},
  list:function(){return Promise.resolve(samples().concat(Demo.d.listings.slice()))},
  getContact:function(id){var x=Demo.find(id)||samples().filter(function(s){return s.id===id})[0];
    if(!x||!x.phone)return Promise.resolve(null);
    if(!x.phonePublic&&!Demo.d.user)return Promise.resolve(null);
    return Promise.resolve({phone:x.phone,showToAll:!!x.phonePublic})},
  save:function(x,blobs){
    var d=Demo.d;
    return Promise.all(blobs.map(blobToDataURL)).then(function(urls){
      x.photos=x.photos.concat(urls);
      var i=d.listings.findIndex(function(v){return v.id===x.id}),prev=i>=0?d.listings[i]:null;
      if(prev){
        x.userId=prev.userId;x.createdAt=prev.createdAt;x.expiresAt=prev.expiresAt;x.verified=prev.verified;x.sourceUrl=prev.sourceUrl||"";x.sourceName=prev.sourceName||"";
        if(prev.status==="hidden")x.status="hidden";
        x.oldPrice=x.price<prev.price?prev.price:(x.price>prev.price?null:prev.oldPrice);
        d.listings[i]=x;
      }else{
        if(d.listings.filter(function(l){return l.userId===d.user.id&&l.status==="active"&&l.expiresAt>Date.now()}).length>=10)throw new Error("You can have at most 10 active listings. Mark one sold or delete it first.");
        x.id="d"+rid();x.userId=d.user.id;x.createdAt=Date.now();x.expiresAt=Date.now()+LIFE*DAY;x.verified=false;x.oldPrice=null;x.status="active";x.sourceUrl="";x.sourceName="";d.listings.unshift(x);
      }
      if(!Demo.persist()){
        if(prev)d.listings[i]=prev;else d.listings.shift();
        throw new Error("This browser's storage is full. Remove a photo and try again.");
      }
      return x;
    });
  },
  setStatus:function(id,s){var v=Demo.find(id);if(v)v.status=s;Demo.persist();return Promise.resolve()},
  setVerified:function(id,b){var v=Demo.find(id);if(v)v.verified=b;Demo.persist();return Promise.resolve()},
  renew:function(id){var v=Demo.find(id);var t=Date.now()+LIFE*DAY;if(v)v.expiresAt=t;Demo.persist();return Promise.resolve(t)},
  remove:function(id){Demo.d.listings=Demo.d.listings.filter(function(l){return l.id!==id});Demo.persist();return Promise.resolve()},
  cleanup:function(){},
  track:function(id,kind){var s=Demo.d.stats[id]||(Demo.d.stats[id]={views:0,contacts:0});if(kind==="contact")s.contacts++;else s.views++;Demo.persist()},
  stats:function(){return Promise.resolve(Demo.d.stats)},
  inquire:function(id,p){Demo.d.inq.unshift({id:"q"+rid(),listingId:id,buyerId:Demo.d.user.id,createdAt:Date.now(),name:p.name,phone:p.phone,message:p.message,read:false});Demo.persist();return Promise.resolve()},
  inquiries:function(){return Promise.resolve(Demo.d.inq.slice())},
  markRead:function(id){Demo.d.inq.forEach(function(q){if(q.id===id)q.read=true});Demo.persist();return Promise.resolve()},
  report:function(id,reason,note){
    var uid=Demo.d.user.id;
    if(Demo.d.reports.some(function(r){return r.listingId===id&&r.reporterId===uid}))return Promise.reject(new Error("You already reported this listing."));
    Demo.d.reports.push({id:"r"+rid(),listingId:id,reporterId:uid,createdAt:Date.now(),reason:reason,note:note,resolved:false});
    var n={};Demo.d.reports.forEach(function(r){if(r.listingId===id&&!r.resolved)n[r.reporterId]=1});
    var v=Demo.find(id);if(v&&v.status==="active"&&Object.keys(n).length>=3)v.status="hidden";
    Demo.persist();return Promise.resolve();
  },
  reports:function(){return Promise.resolve(Demo.d.reports.filter(function(r){return !r.resolved}))},
  resolveReports:function(id){Demo.d.reports.forEach(function(r){if(r.listingId===id)r.resolved=true});Demo.persist();return Promise.resolve()},
  agents:function(){var m={};SAMPLE_AGENTS.forEach(function(a){m[a.userId]=Object.assign({},a)});Object.keys(Demo.d.agents).forEach(function(k){m[k]=Demo.d.agents[k]});return Promise.resolve(m)},
  saveAgent:function(p){var u=Demo.d.user.id,prev=Demo.d.agents[u];p.userId=u;p.verified=prev?prev.verified:false;Demo.d.agents[u]=p;Demo.persist();return Promise.resolve(p)},
  setAgentVerified:function(u,b){var a=Demo.d.agents[u];if(a)a.verified=b;Demo.persist();return Promise.resolve()},
  queue:function(){return Promise.resolve(Demo.d.queue.filter(function(q){return q.status==="pending"}))},
  queueAdd:function(items){var have={},n=0;Demo.d.queue.forEach(function(q){have[q.item.sourceUrl]=1});Demo.d.listings.forEach(function(l){if(l.sourceUrl)have[l.sourceUrl]=1});
    items.forEach(function(it){if(have[it.sourceUrl])return;have[it.sourceUrl]=1;Demo.d.queue.push({id:"i"+rid(),createdAt:Date.now(),status:"pending",item:it});n++});Demo.persist();return Promise.resolve(n)},
  queueReject:function(id){Demo.d.queue.forEach(function(q){if(q.id===id)q.status="rejected"});Demo.persist();return Promise.resolve()},
  queueApprove:function(id,it){
    var q=Demo.d.queue.filter(function(v){return v.id===id})[0];if(!q)return Promise.reject(new Error("Not found"));
    var x={id:"d"+rid(),userId:Demo.d.user.id,createdAt:Date.now(),expiresAt:Date.now()+LIFE*DAY,purpose:it.purpose,type:it.type,title:it.title,region:it.region,town:it.town||"Guyana",price:it.price,oldPrice:null,sqft:it.sqft||0,beds:it.beds||0,baths:it.baths||0,tt:"",am:[],flood:"unknown",sellerType:"agent",mapUrl:"",d:it.d||"",seller:it.sourceName,photos:[],status:"active",verified:false,crypto:[],agentOk:false,sourceUrl:it.sourceUrl,sourceName:it.sourceName,phone:"",phonePublic:true};
    Demo.d.listings.unshift(x);q.status="approved";Demo.persist();return Promise.resolve(x)}
};

function toRow(x){return {purpose:x.purpose,type:x.type,title:x.title,region:x.region,town:x.town,price_gyd:x.price,land_sqft:x.sqft,beds:x.beds,baths:x.baths,title_type:(x.purpose==="rent"||!x.tt)?null:x.tt,flood:x.flood,seller_type:x.sellerType,map_url:x.mapUrl||null,amenities:x.am,description:x.d,seller_name:x.seller,photos:x.photos,status:x.status,crypto:x.crypto||[],agent_authorized:!!x.agentOk}}
function fromRow(r){return {id:r.id,userId:r.user_id,createdAt:Date.parse(r.created_at)||0,expiresAt:Date.parse(r.expires_at)||0,purpose:r.purpose||"sale",type:r.type,title:r.title,region:r.region,town:r.town,price:Number(r.price_gyd),oldPrice:r.old_price?Number(r.old_price):null,sqft:Number(r.land_sqft),beds:r.beds,baths:r.baths,tt:r.title_type||"",am:r.amenities||[],flood:r.flood||"unknown",sellerType:r.seller_type||"owner",mapUrl:r.map_url||"",d:r.description||"",seller:r.seller_name,photos:r.photos||[],status:r.status,verified:!!r.verified,crypto:r.crypto||[],agentOk:!!r.agent_authorized,sourceUrl:r.source_url||"",sourceName:r.source_name||""}}
function fromAgent(a){return {userId:a.user_id,name:a.name,agency:a.agency||"",license:a.license_no||"",phone:a.phone||"",bio:a.bio||"",regions:a.regions||[],verified:!!a.verified}}
function fromInq(r){return {id:r.id,listingId:r.listing_id,buyerId:r.buyer_id,createdAt:Date.parse(r.created_at)||0,name:r.name,phone:r.phone,message:r.message,read:!!r.read}}
function fromRep(r){return {id:r.id,listingId:r.listing_id,reporterId:r.reporter_id,createdAt:Date.parse(r.created_at)||0,reason:r.reason,note:r.note||"",resolved:!!r.resolved}}
function chk(r){if(r.error)throw r.error;return r}

var Live={
  sb:null,
  init:function(){
    return loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js").then(function(){
      Live.sb=window.supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseKey);
      Live.sb.auth.onAuthStateChange(function(ev,session){
        if(ev==="PASSWORD_RECOVERY"){openAuth("recover","Choose a new password.")}
        setUser(session&&session.user?{id:session.user.id,email:session.user.email}:null);
      });
      return Live.sb.auth.getSession();
    }).then(function(r){var s=r.data&&r.data.session;return s?{id:s.user.id,email:s.user.email}:null});
  },
  signIn:function(email,pw,create){
    if(create){
      return Live.sb.auth.signUp({email:email,password:pw}).then(function(r){
        if(r.error)throw r.error;
        if(r.data&&r.data.session)return {id:r.data.session.user.id,email:r.data.session.user.email};
        return {pending:true};
      });
    }
    return Live.sb.auth.signInWithPassword({email:email,password:pw}).then(function(r){chk(r);return {id:r.data.user.id,email:r.data.user.email}});
  },
  forgot:function(email){return Live.sb.auth.resetPasswordForEmail(email,{redirectTo:location.href.split("#")[0].split("?")[0]}).then(chk)},
  updatePassword:function(pw){return Live.sb.auth.updateUser({password:pw}).then(chk)},
  signOut:function(){return Live.sb.auth.signOut()},
  isAdmin:function(){return Live.sb.rpc("is_admin").then(function(r){return !!r.data})},
  list:function(){return Live.sb.from("listings").select("*").order("created_at",{ascending:false}).limit(1000).then(function(r){return chk(r).data.map(fromRow)})},
  getContact:function(id){return Live.sb.from("listing_contacts").select("phone,show_to_all").eq("listing_id",id).maybeSingle().then(function(r){chk(r);return r.data?{phone:r.data.phone,showToAll:r.data.show_to_all}:null})},
  save:function(x,blobs){
    var store=Live.sb.storage.from(CONFIG.bucket),isNew=!x.id;
    var ups=blobs.map(function(b){
      var p=user.id+"/"+rid()+".jpg";
      return store.upload(p,b,{contentType:"image/jpeg",cacheControl:"31536000"}).then(function(r){chk(r);return store.getPublicUrl(p).data.publicUrl});
    });
    return Promise.all(ups).then(function(urls){
      x.photos=x.photos.concat(urls);
      var row=toRow(x);if(isNew)delete row.status;
      var q=x.id?Live.sb.from("listings").update(row).eq("id",x.id):Live.sb.from("listings").insert(row);
      return q.select().single();
    }).then(function(r){
      var l=fromRow(chk(r).data);
      return Live.sb.from("listing_contacts").upsert({listing_id:l.id,phone:x.phone,show_to_all:!!x.phonePublic},{onConflict:"listing_id"}).then(function(c){
        if(c.error){if(isNew)Live.sb.from("listings").delete().eq("id",l.id).then(function(){},function(){});throw c.error}
        return l;
      });
    });
  },
  setStatus:function(id,s){return Live.sb.from("listings").update({status:s}).eq("id",id).then(chk)},
  setVerified:function(id,b){return Live.sb.from("listings").update({verified:b}).eq("id",id).then(chk)},
  renew:function(id){var t=Date.now()+LIFE*DAY;return Live.sb.from("listings").update({expires_at:new Date(t).toISOString()}).eq("id",id).then(function(r){chk(r);return t})},
  remove:function(id){return Live.sb.from("listings").delete().eq("id",id).then(chk)},
  cleanup:function(urls){
    var marker="/"+CONFIG.bucket+"/";
    var paths=(urls||[]).map(function(u){var i=String(u).indexOf(marker);return i>=0?decodeURIComponent(String(u).slice(i+marker.length)):null}).filter(Boolean);
    if(paths.length)Live.sb.storage.from(CONFIG.bucket).remove(paths).then(function(){},function(){});
  },
  track:function(id,kind){Live.sb.rpc("track",{p_listing:id,p_kind:kind}).then(function(){},function(){})},
  stats:function(){return Live.sb.from("listing_stats").select("*").then(function(r){var m={};chk(r).data.forEach(function(s){m[s.listing_id]={views:s.views,contacts:s.contacts}});return m})},
  inquire:function(id,p){return Live.sb.from("inquiries").insert({listing_id:id,name:p.name,phone:p.phone,message:p.message}).then(chk)},
  inquiries:function(){return Live.sb.from("inquiries").select("*").order("created_at",{ascending:false}).limit(500).then(function(r){return chk(r).data.map(fromInq)})},
  markRead:function(id){return Live.sb.from("inquiries").update({read:true}).eq("id",id).then(chk)},
  report:function(id,reason,note){return Live.sb.from("reports").insert({listing_id:id,reason:reason,note:note||null}).then(function(r){
    if(r.error&&r.error.code==="23505")throw new Error("You already reported this listing.");chk(r)})},
  reports:function(){return Live.sb.from("reports").select("*").eq("resolved",false).order("created_at",{ascending:false}).limit(500).then(function(r){return chk(r).data.map(fromRep)})},
  resolveReports:function(id){return Live.sb.from("reports").update({resolved:true}).eq("listing_id",id).then(chk)},
  agents:function(){return Live.sb.from("agents").select("*").limit(1000).then(function(r){var m={};chk(r).data.forEach(function(a){m[a.user_id]=fromAgent(a)});return m})},
  saveAgent:function(p){return Live.sb.from("agents").upsert({user_id:user.id,name:p.name,agency:p.agency||null,license_no:p.license||null,phone:p.phone,bio:p.bio||null,regions:p.regions},{onConflict:"user_id"}).select().single().then(function(r){return fromAgent(chk(r).data)})},
  setAgentVerified:function(u,b){return Live.sb.from("agents").update({verified:b}).eq("user_id",u).then(chk)},
  queue:function(){return Live.sb.from("import_queue").select("*").eq("status","pending").order("created_at",{ascending:false}).limit(300).then(function(r){return chk(r).data.map(function(q){return {id:q.id,createdAt:Date.parse(q.created_at)||0,status:q.status,item:q.data||{}}})})},
  queueAdd:function(items){return Live.sb.from("import_queue").upsert(items.map(function(it){return {source_url:it.sourceUrl,source_name:it.sourceName,data:it}}),{onConflict:"source_url",ignoreDuplicates:true}).select("id").then(function(r){return chk(r).data.length})},
  queueReject:function(id){return Live.sb.from("import_queue").update({status:"rejected"}).eq("id",id).then(chk)},
  queueApprove:function(id,it){
    var row=toRow({purpose:it.purpose,type:it.type,title:it.title,region:it.region,town:it.town||"Guyana",price:it.price,sqft:it.sqft||0,beds:it.beds||0,baths:it.baths||0,tt:"",flood:"unknown",sellerType:"agent",mapUrl:"",am:[],d:it.d||"",seller:it.sourceName,photos:[],crypto:[],agentOk:false});
    delete row.status;row.source_url=it.sourceUrl;row.source_name=it.sourceName;
    return Live.sb.from("listings").insert(row).select().single().then(function(r){var l=fromRow(chk(r).data);return Live.sb.from("import_queue").update({status:"approved"}).eq("id",id).then(function(c){chk(c);return l})});
  }
};
var B=LIVE?Live:Demo;

/* ---------- state ---------- */
var all=[],user=null,isAdmin=false,loaded=false,loadErr="",saved=ld("lotkey-saved")||{};
var cur=ld("lotkey-cur")==="USD"?"USD":"GYD";
var cmp=[],shown=PAGE,view="browse",viewed={};
var st=freshSt();
var editing=null,formPh=[],busy=false,stats={},inqs=[],reps=[],agents={},queue=[],rates=null;
function freshSt(p){return {purpose:p||"sale",q:"",type:"all",region:"0",pmin:0,pmax:0,beds:0,size:0,tt:"all",flood:"",sl:"",ver:false,red:false,am:{},savedOnly:false,sort:"new",crypto:false,hideImp:false,agent:""}}

/* ---------- formatting ---------- */
function gyd(n){return "G$"+Math.round(n).toLocaleString("en-US")}
function gydShort(n){return n>=1e6?"G$"+(Math.round(n/1e5)/10)+"M":gyd(n)}
function usdFull(n){return "US$"+Math.round(n/CONFIG.gydPerUsd).toLocaleString("en-US")}
function usdShort(n){var u=n/CONFIG.gydPerUsd;return "US$"+(u>=1e6?(u/1e6).toFixed(2)+"M":u>=1e4?Math.round(u/1e3)+"K":Math.round(u).toLocaleString("en-US"))}
function main(n){return cur==="USD"?usdFull(n):gyd(n)}
function alt(n){return cur==="USD"?gydShort(n):usdShort(n)}
function priceHtml(x,big){
  var was=x.oldPrice&&x.oldPrice>x.price?'<s class="was">'+main(x.oldPrice)+'</s>':"";
  return '<div class="price"'+(big?' style="font-size:28px"':'')+'>'+was+main(x.price)+(x.purpose==="rent"?'<span class="per">/month</span>':'')+'<small>~'+alt(x.price)+'</small></div>';
}
function sizeTxt(s){return s>=AC/2?(Math.round(s/AC*100)/100).toLocaleString("en-US")+" acres":Math.round(s).toLocaleString("en-US")+" sq ft"}
function perUnit(x){
  if(x.purpose!=="sale"||x.sqft<=0)return "";
  if(x.type==="farm")return main(x.price/(x.sqft/AC))+" per acre";
  if(x.type==="lot")return main(x.price/x.sqft)+" per sq ft";
  return "";
}
function isLiveL(x){return x.status==="active"&&x.expiresAt>Date.now()}
function statusOf(x){
  if(x.status==="hidden")return ["Under review","sold"];
  if(x.status==="sold")return [x.purpose==="rent"?"Rented":"Sold","sold"];
  if(x.expiresAt<=Date.now())return ["Expired","sold"];
  return [x.purpose==="rent"?"For rent":"For sale","ok"];
}
var ART={
 house:'<path d="M10 52 50 18l40 34h-8v30H18V52z" fill="currentColor" opacity=".9"/><rect x="42" y="60" width="16" height="22" fill="var(--art-a)"/>',
 apartment:'<rect x="24" y="14" width="52" height="70" fill="currentColor"/><g fill="var(--art-a)"><rect x="32" y="24" width="10" height="10"/><rect x="58" y="24" width="10" height="10"/><rect x="32" y="44" width="10" height="10"/><rect x="58" y="44" width="10" height="10"/><rect x="43" y="66" width="14" height="18"/></g>',
 commercial:'<path d="M8 40h60v44H8zM68 24h24v60H68z" fill="currentColor"/><g fill="var(--art-a)"><rect x="16" y="50" width="14" height="14"/><rect x="38" y="50" width="14" height="14"/><rect x="74" y="34" width="10" height="10"/><rect x="74" y="54" width="10" height="10"/></g>',
 lot:'<path d="M10 78 30 30h60l-20 48z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><path d="M20 54h60M50 30 40 78" stroke="currentColor" stroke-width="3" opacity=".6"/>',
 farm:'<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M10 40q40-14 80 0M10 56q40-14 80 0M10 72q40-14 80 0"/></g>'
};
function art(t){return '<svg viewBox="0 0 100 100" aria-hidden="true">'+(ART[t]||ART.house)+'</svg>'}
function photos(x){return (x.photos||[]).filter(safeImg)}
var heart='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>';
function waNum(p){var d=String(p).replace(/\D/g,"");if(d.indexOf("00")===0)d=d.slice(2);if(d.length===7)d="592"+d;return d}
function byId(id){return all.filter(function(v){return v.id===id})[0]}
function pmt(P,rate,years){var r=rate/1200,n=years*12;if(P<=0||n<=0)return 0;return r===0?P/n:P*r/(1-Math.pow(1+r,-n))}
function pv(pay,rate,years){var r=rate/1200,n=years*12;if(pay<=0||n<=0)return 0;return r===0?pay*n:pay*(1-Math.pow(1+r,-n))/r}

/* ---------- controls ---------- */
var regOpts=Object.keys(REGIONS).map(function(r){return '<option value="'+r+'">Region '+r+' - '+REGIONS[r]+'</option>'}).join("");
$("region").innerHTML='<option value="0">All regions</option>'+regOpts;
$("f-region").innerHTML=regOpts;
$("title").innerHTML='<option value="all">Any title</option>'+TITLES.map(function(t){return '<option>'+t+'</option>'}).join("");
$("f-title-type").innerHTML=TITLES.map(function(t){return '<option>'+t+'</option>'}).join("");
$("f-type").innerHTML=Object.keys(TYPE1).map(function(k){return '<option value="'+k+'">'+TYPE1[k]+'</option>'}).join("");
$("types").innerHTML=['<button class="chip" data-t="all" aria-pressed="true">All</button>'].concat(Object.keys(TYPES).map(function(k){return '<button class="chip" data-t="'+k+'" aria-pressed="false">'+TYPES[k]+'</button>'})).join("");
AMEN.forEach(function(a){
  $("amen").insertAdjacentHTML("beforeend",'<label><input type="checkbox" data-a="'+a[0]+'"> '+a[1]+'</label>');
  $("f-amen").insertAdjacentHTML("beforeend",'<label><input type="checkbox" data-fa="'+a[0]+'"> '+a[1]+'</label>');
});
$("demo-note").hidden=LIVE;
var SALE_STEPS=[5e6,10e6,20e6,35e6,50e6,100e6,250e6],RENT_STEPS=[50e3,100e3,150e3,250e3,400e3,600e3];
function stepLabel(v){return v>=1e6?"G$"+(v/1e6)+"M":"G$"+(v/1e3)+"K"}
function buildSteps(){
  var s=st.purpose==="rent"?RENT_STEPS:SALE_STEPS,suf=st.purpose==="rent"?" a month":"";
  function o(any){return '<option value="0">'+any+'</option>'+s.map(function(v){return '<option value="'+v+'">'+stepLabel(v)+suf+'</option>'}).join("")}
  $("pmin").innerHTML=o("No min");$("pmax").innerHTML=o("No max");
  $("pmin-l").textContent=st.purpose==="rent"?"Min rent":"Min price";$("pmax-l").textContent=st.purpose==="rent"?"Max rent":"Max price";
  $("pmin").value=String(st.pmin);$("pmax").value=String(st.pmax);
}
function paintFilters(){
  $("p-sale").setAttribute("aria-pressed",st.purpose==="sale"?"true":"false");$("p-rent").setAttribute("aria-pressed",st.purpose==="rent"?"true":"false");
  $("hero-h").textContent=st.purpose==="rent"?"Find a place to rent in Guyana":"Find a house or land anywhere in Guyana";
  $("tt-wrap").hidden=st.purpose==="rent";
  buildSteps();
  $("q").value=st.q;$("region").value=st.region;$("beds").value=String(st.beds);$("size").value=String(st.size);$("title").value=st.tt;$("flood").value=st.flood;$("sl").value=st.sl;
  $("ver").checked=st.ver;$("red").checked=st.red;$("cry").checked=st.crypto;$("imp").checked=st.hideImp;$("savedOnly").checked=st.savedOnly;$("sort").value=st.sort;
  Array.prototype.forEach.call($("amen").querySelectorAll("[data-a]"),function(c){c.checked=!!st.am[c.getAttribute("data-a")]});
  Array.prototype.forEach.call($("types").children,function(c){c.setAttribute("aria-pressed",c.getAttribute("data-t")===st.type?"true":"false")});
}
function paintCur(){$("c-gyd").setAttribute("aria-pressed",cur==="GYD"?"true":"false");$("c-usd").setAttribute("aria-pressed",cur==="USD"?"true":"false")}

/* ---------- URL sync (works on a real website; ignored in a sandbox) ---------- */
var QK={purpose:"p",q:"q",type:"t",region:"r",pmin:"pmin",pmax:"pmax",beds:"b",size:"sz",tt:"tt",flood:"fl",sl:"sl",sort:"sort",agent:"ag"};
function toQuery(){
  var p=new URLSearchParams(),d=freshSt("sale");
  Object.keys(QK).forEach(function(k){if(st[k]!==d[k]&&st[k]!==""&&st[k]!==0)p.set(QK[k],st[k])});
  if(st.ver)p.set("v","1");if(st.red)p.set("red","1");if(st.crypto)p.set("cr","1");if(st.hideImp)p.set("noimp","1");
  var am=Object.keys(st.am).filter(function(a){return st.am[a]});if(am.length)p.set("am",am.join(","));
  return p.toString();
}
function syncUrl(){try{var q=toQuery();history.replaceState(null,"",location.pathname+(q?"?"+q:""))}catch(e){}}
function readUrl(){
  try{
    var p=new URLSearchParams(location.search);if(!Array.from(p.keys()).length)return null;
    var s=freshSt(p.get("p")==="rent"?"rent":"sale");
    function g(k){return p.get(QK[k])}
    if(g("q"))s.q=g("q");if(TYPES[g("type")])s.type=g("type");if(REGIONS[g("region")])s.region=g("region");
    s.pmin=+g("pmin")||0;s.pmax=+g("pmax")||0;s.beds=+g("beds")||0;s.size=+g("size")||0;
    if(g("tt")&&TITLES.indexOf(g("tt"))>=0)s.tt=g("tt");if(g("flood")==="never"||g("flood")==="ok")s.flood=g("flood");
    if(SELLERS[g("sl")])s.sl=g("sl");if(["lo","hi","big"].indexOf(g("sort"))>=0)s.sort=g("sort");
    s.ver=p.get("v")==="1";s.red=p.get("red")==="1";s.crypto=p.get("cr")==="1";s.hideImp=p.get("noimp")==="1";
    if(/^[\w-]{1,64}$/.test(g("agent")||""))s.agent=g("agent");
    (p.get("am")||"").split(",").forEach(function(a){if(AMEN_LABEL[a])s.am[a]=true});
    return {st:s,open:p.get("l")};
  }catch(e){return null}
}

/* ---------- browse ---------- */
function match(x){
  if(!isLiveL(x))return false;
  if(x.purpose!==st.purpose)return false;
  if(st.type!=="all"&&x.type!==st.type)return false;
  if(st.region!=="0"&&String(x.region)!==st.region)return false;
  if(st.pmin&&x.price<st.pmin)return false;
  if(st.pmax&&x.price>st.pmax)return false;
  if(st.beds&&x.beds<st.beds)return false;
  if(st.size&&x.sqft<st.size)return false;
  if(st.tt!=="all"&&x.tt!==st.tt)return false;
  if(st.flood==="never"&&x.flood!=="never")return false;
  if(st.flood==="ok"&&x.flood!=="never"&&x.flood!=="rain")return false;
  if(st.sl&&x.sellerType!==st.sl)return false;
  if(st.ver&&!x.verified)return false;
  if(st.crypto&&!(x.crypto&&x.crypto.length))return false;
  if(st.hideImp&&x.sourceUrl)return false;
  if(st.agent&&x.userId!==st.agent)return false;
  if(st.red&&!(x.oldPrice&&x.oldPrice>x.price))return false;
  for(var a in st.am){if(st.am[a]&&x.am.indexOf(a)<0)return false}
  if(st.savedOnly&&!saved[x.id])return false;
  if(st.q){var h=(x.title+" "+x.town+" "+x.d+" "+REGIONS[x.region]+" "+TYPE1[x.type]).toLowerCase();
    if(!st.q.toLowerCase().split(/\s+/).every(function(w){return h.indexOf(w)>=0}))return false}
  return true;
}
function cardArt(x,extra){
  var p=photos(x)[0];
  return '<div class="art">'+(p?'<img class="cover" src="'+esc(p)+'" alt="" loading="lazy">':art(x.type))+extra+'</div>';
}
function render(){
  $("ag-banner").hidden=!st.agent;if(st.agent)$("ag-banner-t").textContent="Showing listings by "+(agents[st.agent]?agents[st.agent].name:"this agent");
  if(loadErr){$("count").textContent="";$("more").hidden=true;$("grid").innerHTML='<div class="empty" style="grid-column:1/-1"><h3>Listings did not load</h3>'+esc(loadErr)+'</div>';return}
  if(!loaded){$("count").textContent="Loading listings";$("grid").innerHTML="";return}
  var r=all.filter(match);
  r.sort(function(a,b){return st.sort==="lo"?a.price-b.price:st.sort==="hi"?b.price-a.price:st.sort==="big"?b.sqft-a.sqft:b.createdAt-a.createdAt});
  $("count").textContent=r.length+(r.length===1?" property":" properties")+(st.region!=="0"?" in Region "+st.region:"");
  if(!r.length){
    var none=!all.some(function(x){return isLiveL(x)&&x.purpose===st.purpose});
    $("more").hidden=true;
    $("grid").innerHTML='<div class="empty" style="grid-column:1/-1"><h3>'+(none?"No listings yet":"Nothing matches yet")+'</h3>'+(none?"Be the first to post a property.":"Try a wider price range, remove a must-have, or search all regions.")+'</div>';return}
  var fresh=Date.now()-3*DAY,page=r.slice(0,shown);
  $("grid").innerHTML=page.map(function(x){
    var specs=[];
    if(x.beds)specs.push(x.beds+" bed");if(x.type!=="lot"&&x.type!=="farm"&&x.baths)specs.push(x.baths+" bath");
    if(x.sqft>0)specs.push(sizeTxt(x.sqft));
    var reduced=x.oldPrice&&x.oldPrice>x.price;
    var badges='<span class="badge">'+(x.sample?"Sample ":"")+TYPE1[x.type]+'</span>'+(x.verified?'<span class="badge ver">Verified</span>':'')+
      (reduced?'<span class="badge r1">Price reduced</span>':(x.createdAt>fresh?'<span class="badge r1">New</span>':''))+
      '<button class="save" data-s="'+esc(x.id)+'" aria-pressed="'+(saved[x.id]?"true":"false")+'" aria-label="Save listing">'+heart+'</button>';
    var fl=x.flood==="never"?'<span class="pill ok">Never flooded</span>':x.flood==="recent"?'<span class="pill sold">Flooded recently</span>':'';
    return '<article class="card">'+cardArt(x,badges)+
      '<button class="body" data-o="'+esc(x.id)+'">'+priceHtml(x)+'<h3>'+esc(x.title)+'</h3>'+
      '<div class="loc">'+esc(x.town)+', Region '+esc(x.region)+'</div><div class="specs">'+specs.map(function(s){return '<span>'+s+'</span>'}).join("")+'</div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+(x.tt?'<span class="pill">'+esc(x.tt)+'</span>':'')+fl+(x.crypto&&x.crypto.length?'<span class="pill blue">Crypto OK</span>':'')+(x.sourceUrl?'<span class="pill">Imported</span>':'')+'</div></button>'+
      '<div class="cf"><label><input type="checkbox" data-c="'+esc(x.id)+'"'+(cmp.indexOf(x.id)>=0?" checked":"")+'> Compare</label><span>'+esc(ago(x.createdAt))+'</span></div></article>';
  }).join("");
  $("more").hidden=r.length<=shown;
}

/* ---------- compare ---------- */
function paintTray(){$("tray").hidden=!cmp.length;$("tray-n").textContent=cmp.length+" to compare";$("tray-go").disabled=cmp.length<2}
$("grid").addEventListener("change",function(e){
  var id=e.target.getAttribute&&e.target.getAttribute("data-c");if(!id)return;
  if(e.target.checked){if(cmp.length>=3){e.target.checked=false;toast("You can compare up to 3 properties");return}cmp.push(id)}
  else cmp=cmp.filter(function(v){return v!==id});
  paintTray();
});
$("tray-clear").onclick=function(){cmp=[];paintTray();render()};
$("tray-go").onclick=function(){
  var xs=cmp.map(function(id){return byId(id)}).filter(Boolean);if(xs.length<2)return;
  var rows=[
   ["Price",function(x){return main(x.price)+(x.purpose==="rent"?" a month":"")}],
   ["Type",function(x){return TYPE1[x.type]}],
   ["Location",function(x){return x.town+", Region "+x.region}],
   ["Size",function(x){return x.sqft>0?sizeTxt(x.sqft):"-"}],
   ["Price per unit",function(x){return perUnit(x)||"-"}],
   ["Bedrooms",function(x){return x.beds||"-"}],
   ["Bathrooms",function(x){return x.baths||"-"}],
   ["Title",function(x){return x.tt||"-"}],
   ["Flooding",function(x){return FLOOD[x.flood]||"-"}],
   ["Has",function(x){return x.am.map(function(a){return AMEN_LABEL[a]||a}).join(", ")||"-"}],
   ["Listed by",function(x){return (SELLERS[x.sellerType]||"")+(x.verified?" (Verified)":"")}],
   ["Accepts crypto",function(x){return x.crypto&&x.crypto.length?x.crypto.join(", "):"-"}],
   ["Listed",function(x){return ago(x.createdAt)}]
  ];
  $("cmp-body").innerHTML='<table class="cmpt"><thead><tr><th></th>'+xs.map(function(x){return '<th style="text-transform:none;letter-spacing:0;color:var(--ink);font-size:14px">'+esc(x.title)+'</th>'}).join("")+'</tr></thead><tbody>'+
    rows.map(function(r){return '<tr><th>'+r[0]+'</th>'+xs.map(function(x){return '<td>'+esc(r[1](x))+'</td>'}).join("")+'</tr>'}).join("")+'</tbody></table>';
  $("cmp-modal").hidden=false;
};
$("cmp-x").onclick=function(){$("cmp-modal").hidden=true};

/* ---------- SEO / AEO (updated live so search engines that run scripts see them) ---------- */
function siteBase(){return CONFIG.siteUrl?CONFIG.siteUrl.replace(/\/$/,""):(function(){try{return location.href.split("#")[0].split("?")[0].replace(/\/index\.html$/,"")}catch(e){return ""}})()}
function setMeta(name,content,prop){var k=prop?"property":"name",m=document.head.querySelector("meta["+k+'="'+name+'"]');if(!m){m=document.createElement("meta");m.setAttribute(k,name);document.head.appendChild(m)}m.setAttribute("content",content)}
function setCanon(u){var l=document.head.querySelector('link[rel="canonical"]');if(!l){l=document.createElement("link");l.rel="canonical";document.head.appendChild(l)}l.href=u}
function setLD(id,obj){var e=document.getElementById(id);if(!obj){if(e)e.remove();return}if(!e){e=document.createElement("script");e.type="application/ld+json";e.id=id;document.head.appendChild(e)}e.textContent=JSON.stringify(obj).replace(/</g,"\\u003c")}
var BASE_TITLE="Lot & Key - houses and land for sale and rent in Guyana",BASE_DESC="Search houses, house lots, farmland, commercial property and rentals across all 10 regions of Guyana. Filter by price, title type and flood history. Prices in G$ and US$.";
function listingLD(x){
  if(x.sample)return null;
  var kind=x.type==="house"?"House":x.type==="apartment"?"Apartment":"Place";
  var about={"@type":kind,"address":{"@type":"PostalAddress","addressLocality":x.town,"addressRegion":"Region "+x.region,"addressCountry":"GY"},"floorSize":{"@type":"QuantitativeValue","value":Math.round(x.sqft*0.092903),"unitCode":"MTK"}};
  if(kind!=="Place"){about.numberOfBedrooms=x.beds;if(x.baths)about.numberOfBathroomsTotal=x.baths}
  var offer={"@type":"Offer","priceCurrency":"GYD","price":x.price,"availability":isLiveL(x)?"https://schema.org/InStock":"https://schema.org/SoldOut"};
  if(x.purpose==="rent")offer.priceSpecification={"@type":"UnitPriceSpecification","price":x.price,"priceCurrency":"GYD","unitCode":"MON"};
  var ph=photos(x).filter(function(u){return u.indexOf("https://")===0});
  var o={"@context":"https://schema.org","@type":"RealEstateListing","name":x.title,"description":x.d||x.title,"url":canonFor(x),"datePosted":new Date(x.createdAt).toISOString().slice(0,10),"about":about,"offers":offer};
  if(ph.length)o.image=ph;return o;
}
function canonFor(x){return CONFIG.siteUrl?siteBase()+"/listing/"+encodeURIComponent(x.id)+"/":linkTo(x)}
function setSeo(x){
  if(x){
    var t=x.title+" | "+(x.purpose==="rent"?"For rent":"For sale")+" in "+x.town+", Guyana | Lot & Key",d=(x.title+". "+(x.d||"")).replace(/\s+/g," ").slice(0,155);
    document.title=t;setMeta("description",d);setMeta("og:title",t,1);setMeta("og:description",d,1);setCanon(canonFor(x));setLD("ld-listing",listingLD(x));
  }else{
    document.title=BASE_TITLE;setMeta("description",BASE_DESC);setMeta("og:title",BASE_TITLE,1);setMeta("og:description",BASE_DESC,1);setCanon(siteBase()||"/");setLD("ld-listing",null);
  }
}
function siteLD(){
  setLD("ld-site",{"@context":"https://schema.org","@type":"WebSite","name":"Lot & Key","url":siteBase()||undefined,"description":BASE_DESC,"potentialAction":{"@type":"SearchAction","target":(siteBase()||"")+"?q={search_term_string}","query-input":"required name=search_term_string"}});
  setLD("ld-faq",{"@context":"https://schema.org","@type":"FAQPage","mainEntity":FAQ.map(function(q){return {"@type":"Question","name":q[0],"acceptedAnswer":{"@type":"Answer","text":q[1]}}})});
}
function getRates(){
  if(rates)return rates;
  rates=fetch("https://api.coingecko.com/api/v3/simple/price?ids="+COINS.map(function(c){return c[2]}).join(",")+"&vs_currencies=usd").then(function(r){if(!r.ok)throw new Error("rates");return r.json()});
  rates.catch(function(){rates=null});return rates;
}
function paintCrypto(x){
  var el=$("cr-amt");if(!el)return;
  var usd=x.price/CONFIG.gydPerUsd;
  getRates().then(function(j){
    var parts=x.crypto.map(function(sym){var c=COINS.filter(function(k){return k[0]===sym})[0],r=c&&j[c[2]]&&j[c[2]].usd;if(!r)return null;var a=usd/r;return (c[3]?a.toFixed(c[3]):Math.round(a).toLocaleString("en-US"))+" "+sym}).filter(Boolean);
    el.textContent=parts.length?"At today's market rates ("+"US$"+Math.round(usd).toLocaleString("en-US")+"): about "+parts.join(", ")+(x.purpose==="rent"?" a month":"")+". Rates move, so agree the exact amount in writing.":"Rates are not available right now.";
  },function(){el.textContent="Live rates are not available. The price is about US$"+Math.round(usd).toLocaleString("en-US")+(x.purpose==="rent"?" a month":"")+"."});
}

/* ---------- detail ---------- */
function linkTo(x){try{return (location.hostname==="localhost"?"https://dwellory.vercel.app/market/index.html":location.href.split("#")[0].split("?")[0])+"?l="+encodeURIComponent(x.id)}catch(e){return ""}}
function shareText(x){return x.title+" - "+main(x.price)+(x.purpose==="rent"?" a month":"")+", "+x.town+", Region "+x.region+". "+linkTo(x)}
function openD(id){
  var x=byId(id);if(!x)return;
  var ph=photos(x),closedL=!isLiveL(x);
  var topH=ph.length?
    '<div class="gal"><img class="gmain" id="gmain" src="'+esc(ph[0])+'" alt="Photo 1 of '+ph.length+'">'+(ph.length>1?'<div class="thumbs">'+ph.map(function(u,i){return '<button data-g="'+i+'" aria-label="Show photo '+(i+1)+'" aria-current="'+(i===0)+'"><img src="'+esc(u)+'" alt=""></button>'}).join("")+'</div>':'')+'</div>':
    '<div class="art">'+art(x.type)+'</div>';
  var pu=perUnit(x),stt=statusOf(x),own=isMine(x);
  var fact=function(l,v){return v?'<div><b>'+l+'</b>'+v+'</div>':''};
  $("sheet").innerHTML='<button class="x" id="dx" aria-label="Close">&times;</button>'+topH+'<div class="in">'+
   '<div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"><span class="pill">'+(x.sample?"Sample ":"")+TYPE1[x.type]+'</span><span class="pill '+(stt[1]==="ok"?"ok":"sold")+'">'+stt[0]+'</span>'+
   (x.verified?'<span class="pill ok" title="The team saw the seller\'s ID and the title documents and they match.">Verified</span>':'')+
   (x.oldPrice&&x.oldPrice>x.price?'<span class="pill blue">Price reduced</span>':'')+'</div>'+
   priceHtml(x,true)+'<h2>'+esc(x.title)+'</h2><div class="loc">'+esc(x.town)+', Region '+esc(x.region)+' ('+esc(REGIONS[x.region]||"")+')'+
   (safeUrl(x.mapUrl)?' &middot; <a href="'+esc(x.mapUrl)+'" target="_blank" rel="noopener">Open map location</a>':'')+'</div></div>'+
   '<div class="facts">'+fact("Land size",x.sqft>0?sizeTxt(x.sqft):"")+fact("Price per unit",pu)+fact("Title",esc(x.tt))+fact("Bedrooms",x.beds?esc(x.beds):"")+
   fact("Bathrooms",x.baths&&x.type!=="lot"&&x.type!=="farm"?esc(x.baths):"")+fact("Flooding",esc(FLOOD[x.flood]||""))+fact("Listed by",esc(SELLERS[x.sellerType]||""))+fact("Listed",esc(ago(x.createdAt)))+'</div>'+
   '<p style="margin:0;white-space:pre-wrap">'+esc(x.d)+'</p>'+
   '<div>'+(x.am.length?x.am.map(function(a){return '<span class="pill" style="margin:0 6px 6px 0">'+esc(AMEN_LABEL[a]||a)+'</span>'}).join(""):'<span class="loc">No services listed</span>')+'</div>'+
   (x.crypto&&x.crypto.length?'<div class="cr" id="cr"><b>The seller says they accept: '+x.crypto.map(esc).join(", ")+'</b><div class="loc" id="cr-amt">Looking up today\'s rates</div>'+
     '<div class="loc">Crypto is not a normal way to pay for property in Guyana. Never send crypto to a wallet address from a chat or an email. Ask your attorney and your bank how the payment would be recorded for the transport, stamp duty and tax, and use your attorney to hold or settle funds. Payments cannot be reversed.</div></div>':'')+
   '<div class="box" id="ct"><div class="loc">Listed by '+esc(x.seller)+'</div><div class="loc">Loading contact details</div></div>'+
   (own||x.sample||closedL||x.sourceUrl?'':'<details class="dd" id="inq-d"><summary>Message the seller</summary><div class="in2">'+
     '<label>Your name<input id="i-name" type="text" autocomplete="name"></label><label>Your phone<input id="i-phone" type="text" autocomplete="tel"></label>'+
     '<label>Message<textarea id="i-msg" rows="3" maxlength="500"></textarea></label><p class="msg err" id="i-err" hidden></p>'+
     '<button class="btn" id="i-go">Send inquiry</button><p class="msg">The seller sees your name, number and message. Sending needs a free account.</p></div></details>')+
   (x.purpose==="sale"?'<details class="dd"><summary>Monthly payment estimate</summary><div class="in2"><div class="row3">'+
     '<label>Down payment %<input id="mc-down" type="number" min="0" max="100" value="20"></label><label>Rate % a year<input id="mc-rate" type="number" min="0" step="0.1" value="7"></label><label>Years<input id="mc-years" type="number" min="1" max="40" value="20"></label></div>'+
     '<div>About<div class="out" id="mc-out"></div></div><p class="msg">An estimate only. The rate is an example. Ask your bank for its current rate and what it will lend.</p></div></details>':'')+
   '<div class="acts2"><button class="btn ghost small" id="sh-link">Copy link</button><a class="btn ghost small" target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent(shareText(x))+'">Share on WhatsApp</a><button class="btn ghost small" id="sh-ad">Copy ad text</button></div>'+
   (own||x.sample?'':'<details class="dd"><summary>Report this listing</summary><div class="in2"><label>Reason<select id="r-why">'+REASONS.map(function(r){return '<option>'+r+'</option>'}).join("")+'</select></label>'+
     '<label>Details (optional)<textarea id="r-note" rows="2" maxlength="300"></textarea></label><p class="msg err" id="r-err" hidden></p><button class="btn ghost" id="r-go">Send report</button></div></details>')+
   (own?'<div class="loc">This is your listing. Manage it under My listings.</div>':'')+
   '<div class="safe">Before you pay anything, ask to see the transport or certificate of title, and have your own attorney search it at the registry. Check boundaries against the survey diagram, and confirm the seller is the registered owner. <a href="#" id="to-guide">Read the buyer\'s guide</a>.</div></div>';
  $("detail").hidden=false;$("dx").focus();setSeo(x);if(x.crypto&&x.crypto.length)paintCrypto(x);
  if(!x.sample&&!own&&!viewed[x.id]){viewed[x.id]=1;B.track(x.id,"view")}
  B.getContact(x.id).then(function(c){paintContact(x,c)},function(){paintContact(x,undefined)});
  function mc(){var P=x.price*(1-(+$("mc-down").value||0)/100),m=pmt(P,+$("mc-rate").value||0,+$("mc-years").value||1);$("mc-out").textContent=main(m)+" a month"}
  if($("mc-out")){["mc-down","mc-rate","mc-years"].forEach(function(i){$(i).addEventListener("input",mc)});mc()}
  $("sh-link").onclick=function(){copy(linkTo(x),"Link copied")};
  $("sh-ad").onclick=function(){copy(shareText(x),"Ad text copied")};
  $("to-guide").onclick=function(e){e.preventDefault();closeD();show("guide")};
  if($("i-go")){
    var c0=ld("lotkey-contact")||{};$("i-name").value=c0.n||"";$("i-phone").value=c0.p||"";$("i-msg").value="Hello, I'm interested in \""+x.title+"\". Is it still available?";
    $("i-go").onclick=function(){
      var err=$("i-err");function bad(m){err.textContent=m;err.hidden=false}
      if(!user){closeD();openAuth("in","Sign in to message the seller.");return}
      var p={name:$("i-name").value.trim(),phone:$("i-phone").value.trim(),message:$("i-msg").value.trim()};
      if(!p.name)return bad("Enter your name.");if(p.phone.replace(/\D/g,"").length<7)return bad("Enter a phone number with at least 7 digits.");if(p.message.length<5)return bad("Write a short message.");
      err.hidden=true;$("i-go").disabled=true;
      B.inquire(x.id,p).then(function(){sv("lotkey-contact",{n:p.name,p:p.phone});B.track(x.id,"contact");$("inq-d").open=false;$("i-go").disabled=false;toast("Inquiry sent. The seller can see it in their account.")},function(e){$("i-go").disabled=false;bad(e.message||"Could not send. Try again.")});
    };
  }
  if($("r-go")){
    $("r-go").onclick=function(){
      var err=$("r-err");function bad(m){err.textContent=m;err.hidden=false}
      if(!user){closeD();openAuth("in","Sign in to report a listing.");return}
      $("r-go").disabled=true;
      B.report(x.id,$("r-why").value,$("r-note").value.trim()).then(function(){$("r-go").disabled=false;err.hidden=true;toast("Thanks. We will review this listing.");closeD()},function(e){$("r-go").disabled=false;bad(e.message||"Could not send the report.")});
    };
  }
}
function paintContact(x,c){
  var el=$("ct");if(!el)return;
  var a=agents[x.userId],h='<div class="loc">Listed by '+esc(x.seller)+'</div>';
  if(a&&x.sellerType==="agent")h='<div><b>'+esc(a.name)+'</b> '+(a.verified?'<span class="pill ok">Verified agent</span>':'')+'</div><div class="loc">'+esc([a.agency,a.license?"Licence "+a.license:""].filter(Boolean).join(" - "))+'</div><div><button class="btn ghost small" id="ag-see">See all listings by '+esc(a.name)+'</button></div>';
  if(x.sourceUrl){
    h+='<div class="loc">Imported from '+esc(x.sourceName||hostOf(x.sourceUrl))+'. Lot &amp; Key does not hold the seller\'s contact details. Use the original listing to contact them, and check the details there.</div>'+(safeUrl(x.sourceUrl)?'<a class="btn" href="'+esc(x.sourceUrl)+'" target="_blank" rel="noopener nofollow ugc">View the original listing</a>':'');
    el.innerHTML=h;return;
  }
  if(x.sample&&c){h+='<div class="phone">'+esc(c.phone)+'</div><div class="loc">This is a sample listing and the number is not real.</div>'}
  else if(c){
    var wa="https://wa.me/"+waNum(c.phone)+"?text="+encodeURIComponent('Hi, I saw your listing "'+x.title+'" on Lot & Key.');
    h+='<div class="phone">'+esc(c.phone)+'</div><div class="acts2"><button class="btn" id="cp">Copy number</button><a class="btn ghost" id="wa" href="'+esc(wa)+'" target="_blank" rel="noopener">WhatsApp</a><a class="btn ghost" id="tel" href="tel:'+esc(encodeURIComponent(c.phone))+'">Call</a></div>';
  }else if(c===null&&!user){h+='<div class="loc">The seller shows their number only to signed-in buyers.</div><button class="btn" id="ct-in">Sign in to see the number</button>'}
  else{h+='<div class="loc">Contact details are not available right now. Use the message form below.</div>'}
  el.innerHTML=h;
  var track=function(){if(!x.sample&&!isMine(x))B.track(x.id,"contact")};
  if($("cp"))$("cp").onclick=function(){copy(c.phone,"Number copied");track()};
  if($("wa"))$("wa").onclick=track;if($("tel"))$("tel").onclick=track;
  if($("ct-in"))$("ct-in").onclick=function(){closeD();openAuth("in","Sign in to see the seller's number.")};
  if($("ag-see"))$("ag-see").onclick=function(){setAgentFilter(x.userId)};
}
function closeD(){if(!$("detail").hidden)setSeo(null);$("detail").hidden=true}
$("detail").addEventListener("click",function(e){
  if(e.target===$("detail")||e.target.id==="dx"){closeD();return}
  var g=e.target.closest("[data-g]");
  if(g){Array.prototype.forEach.call($("sheet").querySelectorAll("[data-g]"),function(b){b.setAttribute("aria-current",b===g?"true":"false")});$("gmain").src=g.querySelector("img").src}
});
document.addEventListener("keydown",function(e){if(e.key==="Escape"){closeD();closeAuth();$("cmp-modal").hidden=true}});

/* ---------- account ---------- */
function setUser(u){
  user=u;isAdmin=false;renderAcct();renderTabs();renderSell();renderMine();renderAgents();
  if(!u&&(view==="mine"||view==="admin"))show("browse");
  if(u)Promise.resolve(B.isAdmin()).then(function(v){isAdmin=!!v;renderTabs()},function(){});
}
function renderAcct(){
  $("acct").innerHTML=user?'<span class="who" title="'+esc(user.email)+'">'+esc(user.email)+'</span><button class="btn ghost small" id="so">Sign out</button>':'<button class="btn ghost small" id="si">Sign in</button>';
}
function renderTabs(){$("tab-mine").hidden=!user;$("tab-admin").hidden=!(user&&isAdmin)}
$("acct").addEventListener("click",function(e){
  if(e.target.id==="si")openAuth("in");
  if(e.target.id==="so")B.signOut().then(function(){setUser(null);toast("Signed out")},function(e2){toast(e2.message||"Could not sign out")});
});
var authMode="in";
function openAuth(mode,note){
  authMode=mode||"in";paintAuth();$("auth-note").textContent=note||(LIVE?"":"Demo mode: any email and a password of 6 or more characters works. Nothing is sent anywhere.");
  $("auth-err").hidden=true;$("auth").hidden=false;(authMode==="recover"?$("a-pw"):$("a-email")).focus();
}
function paintAuth(){
  var m=authMode;
  $("auth-h").textContent=m==="up"?"Create an account":m==="recover"?"New password":"Sign in";
  $("auth-go").textContent=m==="up"?"Create account":m==="recover"?"Save password":"Sign in";
  $("auth-sw").textContent=m==="up"?"I already have an account":"Create an account instead";
  $("auth-sw").hidden=m==="recover";$("a-email-l").hidden=m==="recover";
  $("auth-forgot").hidden=!(LIVE&&m==="in");
  $("a-pw").setAttribute("autocomplete",m==="in"?"current-password":"new-password");
}
function closeAuth(){$("auth").hidden=true}
$("auth-x").onclick=closeAuth;
$("auth-sw").onclick=function(){authMode=authMode==="up"?"in":"up";paintAuth();$("auth-err").hidden=true};
$("auth-forgot").onclick=function(){
  var em=$("a-email").value.trim(),err=$("auth-err");
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){err.textContent="Enter your email above first.";err.hidden=false;return}
  Live.forgot(em).then(function(){err.hidden=true;$("auth-note").textContent="If that email has an account, a reset link is on its way."},function(e){err.textContent=e.message||"Could not send the email.";err.hidden=false});
};
$("auth-form").addEventListener("submit",function(e){
  e.preventDefault();
  var em=$("a-email").value.trim(),pw=$("a-pw").value,err=$("auth-err");
  function bad(m){err.textContent=m;err.hidden=false}
  if(authMode!=="recover"&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return bad("Enter a valid email address.");
  if(pw.length<6)return bad("Use a password of at least 6 characters.");
  var go=$("auth-go");go.disabled=true;
  if(authMode==="recover"){
    Live.updatePassword(pw).then(function(){go.disabled=false;closeAuth();$("a-pw").value="";toast("Password changed")},function(e2){go.disabled=false;bad(e2.message||"Could not change the password.")});return;
  }
  var create=authMode==="up";
  B.signIn(em,pw,create).then(function(u){
    go.disabled=false;
    if(u&&u.pending){$("auth-note").textContent="Check your email and click the link to confirm, then sign in.";authMode="in";paintAuth();return}
    closeAuth();$("a-pw").value="";setUser(u);toast(create?"Account created":"Signed in");
    if(view==="post"&&!editing)renderSell();
  },function(e2){go.disabled=false;bad(e2&&e2.message?e2.message:"Could not sign in. Try again.")});
});

/* ---------- views ---------- */
var VIEWS=["browse","post","agents","guide","mine","admin"];
function show(v){
  view=v;
  VIEWS.forEach(function(k){$("view-"+k).hidden=v!==k;$("tab-"+k).setAttribute("aria-pressed",v===k?"true":"false")});
  if(v==="post")renderSell();
  if(v==="agents")renderAgents();
  if(v==="mine")loadMine();
  if(v==="admin")loadAdmin();
  window.scrollTo(0,0);
}
$("tab-browse").onclick=function(){show("browse")};
$("tab-post").onclick=function(){if(editing)cancelEdit();show("post")};
$("tab-agents").onclick=function(){show("agents")};
$("tab-guide").onclick=function(){show("guide")};
$("tab-mine").onclick=function(){show("mine")};
$("tab-admin").onclick=function(){show("admin")};
$("gate-btn").onclick=function(){openAuth("in","Sign in to post and manage your listings.")};

function renderSell(){
  $("sell-gate").hidden=!!user;$("form").hidden=!user;
  $("sell-h").textContent=editing?"Edit your listing":"Sell or rent out your property";
  $("f-go").textContent=editing?"Save changes":"Post listing";
  $("f-cancel").hidden=!editing;
  if(user&&!editing&&!$("f-seller").value){var c=ld("lotkey-contact");if(c){$("f-seller").value=c.n||"";$("f-phone").value=c.p||""}}
  paintPurpose();
}
function paintPurpose(){
  var rent=$("f-purpose").value==="rent";
  $("f-price-l").textContent=rent?"Rent per month (G$)":"Asking price (G$)";
  $("f-tt-wrap").hidden=rent;
  $("f-agent").hidden=$("f-seller-type").value!=="agent";
}
COINS.forEach(function(c){$("f-crypto").insertAdjacentHTML("beforeend",'<label><input type="checkbox" data-fc="'+c[0]+'"> '+c[1]+'</label>')});
$("f-to-agent").onclick=function(e){e.preventDefault();show("agents")};
$("f-purpose").onchange=paintPurpose;$("f-seller-type").onchange=paintPurpose;

/* ---------- agents ---------- */
function agentCount(u){return all.filter(function(x){return x.userId===u&&isLiveL(x)}).length}
function setAgentFilter(u){
  var mine=all.filter(function(x){return x.userId===u&&isLiveL(x)}).sort(function(a,b){return b.createdAt-a.createdAt});
  st=freshSt(mine.length?mine[0].purpose:"sale");st.agent=u;shown=PAGE;closeD();paintFilters();show("browse");render();syncUrl();
}
$("ag-clear").onclick=function(){st=freshSt(st.purpose);shown=PAGE;paintFilters();render();syncUrl()};
function renderAgents(){
  var me=$("ag-me");me.hidden=false;
  if(!user){me.innerHTML='<h3>Are you an agent or agency?</h3><span class="msg">Sign in to create a profile. It appears in this list and on your listings.</span><div><button class="btn" id="ap-in">Sign in or create an account</button></div>'}
  else{
    var a=agents[user.id]||{},rg=a.regions||[];
    me.innerHTML='<h3>'+(a.userId?"Your agent profile":"Create your agent profile")+'</h3>'+(a.userId?'<div>'+(a.verified?'<span class="pill ok">Verified</span>':'<span class="pill">Not verified yet. Contact us with your licence or registration and photo ID.</span>')+'</div>':'')+
     '<div class="in2" style="padding:0"><label>Your name or agency name<input id="ap-name" type="text" maxlength="60" value="'+esc(a.name||"")+'"></label>'+
     '<label>Agency (optional)<input id="ap-agency" type="text" maxlength="60" value="'+esc(a.agency||"")+'"></label>'+
     '<label>Licence or business registration number (optional)<input id="ap-lic" type="text" maxlength="40" value="'+esc(a.license||"")+'"></label>'+
     '<label>Phone or WhatsApp (shown publicly)<input id="ap-phone" type="text" value="'+esc(a.phone||"")+'"></label>'+
     '<label>About you (optional)<textarea id="ap-bio" rows="3" maxlength="400">'+esc(a.bio||"")+'</textarea></label>'+
     '<div><div class="lab" style="font-size:13px;font-weight:600;color:var(--muted);margin-bottom:6px">Regions you cover</div><div class="checks" id="ap-regs">'+Object.keys(REGIONS).map(function(r){return '<label><input type="checkbox" data-ar="'+r+'"'+(rg.indexOf(+r)>=0?" checked":"")+'> Region '+r+'</label>'}).join("")+'</div></div>'+
     '<p class="msg err" id="ap-msg" hidden></p><div><button class="btn" id="ap-go">Save profile</button></div></div>';
  }
  var list=Object.keys(agents).map(function(k){return agents[k]}).sort(function(a,b){return (b.verified-a.verified)||(agentCount(b.userId)-agentCount(a.userId))||a.name.localeCompare(b.name)});
  $("ag-list").innerHTML=list.length?list.map(function(a){
    var n=agentCount(a.userId),wa=a.phone?"https://wa.me/"+waNum(a.phone)+"?text="+encodeURIComponent("Hi, I found you on Lot & Key."):"";
    return '<div class="agc"><h3>'+esc(a.name)+'</h3><div style="display:flex;gap:6px;flex-wrap:wrap">'+(a.verified?'<span class="pill ok">Verified</span>':'<span class="pill">Not verified</span>')+(a.license?'<span class="pill">Licence '+esc(a.license)+'</span>':'')+'</div>'+
      (a.agency?'<div class="loc">'+esc(a.agency)+'</div>':'')+(a.bio?'<p class="msg">'+esc(a.bio)+'</p>':'')+
      ((a.regions||[]).length?'<div class="loc">Covers '+a.regions.map(function(r){return "Region "+r}).join(", ")+'</div>':'')+
      (a.phone?'<div class="phone" style="font-size:16px">'+esc(a.phone)+'</div>':'')+
      '<div class="acts2"><button class="btn ghost small" data-ags="'+esc(a.userId)+'"'+(n?'':' disabled')+'>'+(n?"See "+n+(n===1?" listing":" listings"):"No active listings")+'</button>'+(wa?'<a class="btn ghost small" target="_blank" rel="noopener" href="'+esc(wa)+'">WhatsApp</a>':'')+'</div></div>';
  }).join(""):'<div class="empty" style="grid-column:1/-1"><h3>No agents yet</h3>Agents who create a profile appear here.</div>';
}
$("view-agents").addEventListener("click",function(e){
  var t=e.target.closest("button");if(!t)return;
  if(t.id==="ap-in"){openAuth("in","Sign in to create your agent profile.");return}
  var u=t.getAttribute("data-ags");if(u){setAgentFilter(u);return}
  if(t.id==="ap-go"){
    var m=$("ap-msg");function bad(x){m.textContent=x;m.hidden=false}
    var p={name:$("ap-name").value.trim(),agency:$("ap-agency").value.trim(),license:$("ap-lic").value.trim(),phone:$("ap-phone").value.trim(),bio:$("ap-bio").value.trim(),regions:[]};
    Array.prototype.forEach.call($("ap-regs").querySelectorAll("[data-ar]"),function(c){if(c.checked)p.regions.push(+c.getAttribute("data-ar"))});
    if(p.name.length<2)return bad("Enter your name or agency name.");
    if(p.phone.replace(/\D/g,"").length<7)return bad("Enter a phone number with at least 7 digits.");
    m.hidden=true;t.disabled=true;
    B.saveAgent(p).then(function(a){agents[user.id]=a;renderAgents();toast("Profile saved")},function(er){t.disabled=false;bad(er.message||"Could not save the profile.")});
  }
});

/* ---------- my listings ---------- */
function loadMine(){
  renderMine();if(!user)return;
  Promise.all([B.stats().catch(function(){return {}}),B.inquiries().catch(function(){return []})]).then(function(r){stats=r[0]||{};inqs=r[1]||[];renderMine()});
}
function renderMine(){
  var el=$("mine");
  if(!user){el.innerHTML="";return}
  var list=all.filter(isMine);
  if(!list.length){el.innerHTML='<div class="empty"><h3>You have no listings yet</h3><span>Post your first house, land or rental. It appears in search straight away.</span><button class="btn" id="m-new">Post a listing</button></div>';return}
  list.sort(function(a,b){return b.createdAt-a.createdAt});
  el.innerHTML=list.map(function(x){
    var p=photos(x)[0],s=stats[x.id]||{views:0,contacts:0},stt=statusOf(x),i=esc(x.id),dl=daysLeft(x);
    var qs=inqs.filter(function(q){return q.listingId===x.id}),nu=qs.filter(function(q){return !q.read}).length;
    var closed=x.status==="sold",expired=x.status==="active"&&x.expiresAt<=Date.now();
    var exp=closed||x.status==="hidden"?"":(expired?'<span class="pill sold">Expired. Renew to show it in search again.</span>':'<span class="pill'+(dl<=14?' blue':'')+'">'+(dl===1?"Expires tomorrow":"Expires in "+dl+" days")+'</span>');
    return '<div class="mrow"><div class="top2"><div class="th">'+(p?'<img src="'+esc(p)+'" alt="">':art(x.type))+'</div><div style="min-width:0">'+
      '<h3>'+esc(x.title)+'</h3>'+priceHtml(x)+'<div class="loc">'+esc(x.town)+', Region '+esc(x.region)+'</div>'+
      '<div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap"><span class="pill '+(stt[1])+'">'+stt[0]+'</span>'+(x.verified?'<span class="pill ok">Verified</span>':'<span class="pill">Not verified yet</span>')+exp+'</div></div></div>'+
      (x.status==="hidden"?'<p class="msg err">This listing is hidden while reports about it are reviewed. Contact us if you think this is a mistake.</p>':'')+
      '<div class="stats"><span>'+(s.views||0)+' views</span><span>'+(s.contacts||0)+' contacts</span><span>'+qs.length+' inquiries'+(nu?' ('+nu+' new)':'')+'</span></div>'+
      '<div class="acts"><button class="btn ghost small" data-v="'+i+'">View</button>'+(x.sourceUrl?'':'<button class="btn ghost small" data-e="'+i+'">Edit</button>')+
      (closed?'':'<button class="btn ghost small" data-rn="'+i+'">Renew 90 days</button>')+
      (x.status==="hidden"?'':'<button class="btn ghost small" data-st="'+i+'">'+(closed?"Put back on the market":(x.purpose==="rent"?"Mark as rented":"Mark as sold"))+'</button>')+
      '<button class="btn ghost small danger" data-d="'+i+'">Delete</button></div>'+
      (qs.length?'<details class="dd"><summary>Inquiries ('+qs.length+')</summary><div class="in2">'+qs.map(function(q){
        var wa="https://wa.me/"+waNum(q.phone)+"?text="+encodeURIComponent('Hi '+q.name+', thanks for your inquiry about "'+x.title+'" on Lot & Key.');
        return '<div class="inq'+(q.read?'':' new')+'"><div><b>'+esc(q.name)+'</b> &middot; '+esc(q.phone)+' <span class="loc">'+esc(ago(q.createdAt))+'</span></div><div style="white-space:pre-wrap">'+esc(q.message)+'</div>'+
          '<div class="acts"><a class="btn ghost small" href="'+esc(wa)+'" target="_blank" rel="noopener">Reply on WhatsApp</a>'+(q.read?'':'<button class="btn ghost small" data-rd="'+esc(q.id)+'">Mark as read</button>')+'</div></div>';
      }).join("")+'</div></details>':'')+'</div>';
  }).join("");
}
$("mine").addEventListener("click",function(e){
  var t=e.target.closest("button");if(!t)return;
  if(t.id==="m-new"){show("post");return}
  var id;
  if(id=t.getAttribute("data-v")){openD(id);return}
  if(id=t.getAttribute("data-e")){startEdit(id);return}
  if(id=t.getAttribute("data-rd")){B.markRead(id).then(function(){inqs.forEach(function(q){if(q.id===id)q.read=true});renderMine()},function(er){toast(er.message||"Could not update")});return}
  if(id=t.getAttribute("data-rn")){var y=byId(id);t.disabled=true;B.renew(id).then(function(ts){if(y)y.expiresAt=ts;renderMine();render();toast("Renewed for 90 days")},function(er){t.disabled=false;toast(er.message||"Could not renew")});return}
  if(id=t.getAttribute("data-st")){
    var x=byId(id);if(!x)return;var ns=x.status==="sold"?"active":"sold";t.disabled=true;
    B.setStatus(id,ns).then(function(){x.status=ns;renderMine();render();toast(ns==="sold"?"Marked as "+(x.purpose==="rent"?"rented":"sold")+". It no longer shows in search.":"Back on the market")},function(er){t.disabled=false;toast(er.message||"Could not update the listing")});return}
  if(id=t.getAttribute("data-d")){
    if(t.getAttribute("data-armed")!=="1"){t.setAttribute("data-armed","1");t.textContent="Confirm delete";setTimeout(function(){if(t.isConnected){t.removeAttribute("data-armed");t.textContent="Delete"}},4000);return}
    var z=byId(id);t.disabled=true;
    B.remove(id).then(function(){all=all.filter(function(v){return v.id!==id});if(z)B.cleanup(z.photos);renderMine();render();toast("Listing deleted")},function(er){t.disabled=false;toast(er.message||"Could not delete the listing")});
  }
});

/* ---------- admin ---------- */
function loadAdmin(){
  renderAdmin();if(!isAdmin)return;
  Promise.all([B.reports(),B.queue(),B.agents()]).then(function(r){reps=r[0];queue=r[1];agents=r[2];renderAdmin()},function(er){toast(er.message||"Could not load the admin lists")});
}
function adminRow(x,extra,acts){
  var p=photos(x)[0];
  return '<div class="mrow"><div class="top2"><div class="th">'+(p?'<img src="'+esc(p)+'" alt="">':art(x.type))+'</div><div style="min-width:0"><h3>'+esc(x.title)+'</h3>'+priceHtml(x)+
    '<div class="loc">'+esc(x.town)+', Region '+esc(x.region)+' &middot; '+esc(SELLERS[x.sellerType]||"")+' '+esc(x.seller)+'</div><div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap"><span class="pill '+statusOf(x)[1]+'">'+statusOf(x)[0]+'</span>'+(x.verified?'<span class="pill ok">Verified</span>':'')+'</div></div></div>'+extra+'<div class="acts">'+acts+'</div></div>';
}
function renderAdmin(){
  var el=$("admin");
  if(!isAdmin){el.innerHTML='<div class="empty"><h3>Admins only</h3></div>';return}
  var by={};reps.forEach(function(r){(by[r.listingId]=by[r.listingId]||[]).push(r)});
  var rl=Object.keys(by).map(function(id){return byId(id)}).filter(Boolean);
  var hidden=all.filter(function(x){return x.status==="hidden"&&!by[x.id]});
  var unver=all.filter(function(x){return !x.sample&&isLiveL(x)&&!x.verified&&!by[x.id]});
  var h='<h2 class="section-h">Reported listings ('+rl.length+')</h2>';
  h+=rl.length?rl.map(function(x){
    var rs=by[x.id];
    return adminRow(x,'<div class="inq"><b>'+rs.length+' report'+(rs.length===1?'':'s')+'</b>'+rs.map(function(r){return '<div>'+esc(r.reason)+(r.note?': '+esc(r.note):'')+' <span class="loc">'+esc(ago(r.createdAt))+'</span></div>'}).join("")+'</div>',
      '<button class="btn ghost small" data-vw="'+esc(x.id)+'">View</button>'+(x.status==="hidden"?'<button class="btn ghost small" data-au="'+esc(x.id)+'">Show again</button>':'<button class="btn ghost small" data-ah="'+esc(x.id)+'">Hide</button>')+
      '<button class="btn ghost small" data-ar="'+esc(x.id)+'">Dismiss reports</button><button class="btn ghost small danger" data-ad="'+esc(x.id)+'">Delete</button>');
  }).join(""):'<div class="empty">No open reports.</div>';
  if(hidden.length)h+='<h2 class="section-h">Hidden listings ('+hidden.length+')</h2>'+hidden.map(function(x){return adminRow(x,'','<button class="btn ghost small" data-vw="'+esc(x.id)+'">View</button><button class="btn ghost small" data-au="'+esc(x.id)+'">Show again</button><button class="btn ghost small danger" data-ad="'+esc(x.id)+'">Delete</button>')}).join("");
  h+='<h2 class="section-h">Waiting for verification ('+unver.length+')</h2>';
  h+=unver.length?'<p class="msg">Check the seller\'s ID and the title or transport, confirm the names match, then mark the listing verified.</p>'+unver.slice(0,50).map(function(x){return adminRow(x,'','<button class="btn ghost small" data-vw="'+esc(x.id)+'">View</button><button class="btn small" data-av="'+esc(x.id)+'">Mark verified</button><button class="btn ghost small" data-ah="'+esc(x.id)+'">Hide</button>')}).join(""):'<div class="empty">Every active listing is verified or reported.</div>';
  var ua=Object.keys(agents).map(function(k){return agents[k]}).filter(function(a){return !a.verified&&a.userId.indexOf("sa")!==0});
  h+='<h2 class="section-h">Agents waiting for verification ('+ua.length+')</h2>';
  h+=ua.length?ua.map(function(a){return '<div class="mrow"><h3>'+esc(a.name)+'</h3><div class="loc">'+esc([a.agency,a.license?"Licence "+a.license:"",a.phone].filter(Boolean).join(" - "))+'</div><div class="acts"><button class="btn small" data-gv="'+esc(a.userId)+'">Mark verified</button></div></div>'}).join(""):'<div class="empty">No agents waiting.</div>';
  h+='<h2 class="section-h">Imported listings ('+queue.length+' waiting)</h2>'+
    '<div class="mrow"><b>Add listings from a file</b><p class="msg">Paste a JSON array or CSV, or choose a file. Each row needs a title, a price and the url of the original listing. Helpful extras: type, region, town, beds, baths, sqft, description, purpose (sale or rent) and currency (GYD or USD). Imports wait here until you approve them. They link back to the original and never copy the other site\'s photos or contact details. Only import what you have the right to use. The command-line importer in the package fills this queue too.</p>'+
    '<textarea id="im-text" rows="4" aria-label="Paste JSON or CSV"></textarea><div class="acts"><input type="file" id="im-file" accept=".json,.csv,text/csv,application/json" aria-label="Choose a file"><button class="btn small" id="im-go">Add to queue</button></div><p class="msg" id="im-msg" hidden></p></div>';
  h+=queue.map(function(q){
    var it=q.item||{};
    return '<div class="mrow" data-q="'+esc(q.id)+'"><h3>'+esc(it.title)+'</h3>'+priceHtml({price:it.price,purpose:it.purpose,oldPrice:null})+
      '<div class="loc">'+esc(it.town||"No town given")+' &middot; from '+(safeUrl(it.sourceUrl)?'<a href="'+esc(it.sourceUrl)+'" target="_blank" rel="noopener nofollow">'+esc(it.sourceName||hostOf(it.sourceUrl))+'</a>':esc(it.sourceName||""))+'</div>'+
      (it.d?'<p class="msg">'+esc(it.d.slice(0,200))+'</p>':'')+
      '<div class="in2" style="padding:0"><div class="row3"><label>Type<select data-qt>'+Object.keys(TYPE1).map(function(k){return '<option value="'+k+'"'+(it.type===k?" selected":"")+'>'+TYPE1[k]+'</option>'}).join("")+'</select></label>'+
      '<label>Region<select data-qr><option value="0">Choose</option>'+Object.keys(REGIONS).map(function(r){return '<option value="'+r+'"'+(+it.region===+r?" selected":"")+'>Region '+r+'</option>'}).join("")+'</select></label>'+
      '<label>For<select data-qp><option value="sale"'+(it.purpose!=="rent"?" selected":"")+'>Sale</option><option value="rent"'+(it.purpose==="rent"?" selected":"")+'>Rent</option></select></label></div></div>'+
      '<div class="acts"><button class="btn small" data-qa="'+esc(q.id)+'">Approve and publish</button><button class="btn ghost small danger" data-qx="'+esc(q.id)+'">Reject</button></div></div>';
  }).join("");
  el.innerHTML=h;
}
function doImport(txt){
  var m=$("im-msg");function say(t){m.textContent=t;m.hidden=false}
  var arr;try{arr=parseImport(txt)}catch(er){return say("Could not read that. Check it is valid JSON or CSV.")}
  var items=arr.map(mapImport).filter(Boolean);
  if(!items.length)return say("No usable rows. Each row needs a title, a price and an https:// url.");
  B.queueAdd(items.slice(0,300)).then(function(n){
    var skipped=arr.length-items.length,dups=items.length-n;
    return B.queue().then(function(qq){queue=qq;renderAdmin();var m2=$("im-msg");m2.textContent="Added "+n+" to the queue."+(dups?" "+dups+" already queued or published.":"")+(skipped?" Skipped "+skipped+" without a title, price or https:// url.":"");m2.hidden=false});
  },function(er){say(er.message||"Could not add them.")});
}
$("admin").addEventListener("click",function(e){
  var t=e.target.closest("button");if(!t)return;var id;
  function done(m){return function(){loadAdmin();render();toast(m)}}
  function fail(er){t.disabled=false;toast(er.message||"That did not work")}
  if(id=t.getAttribute("data-vw")){openD(id);return}
  if(t.id==="im-go"){
    var f=$("im-file").files&&$("im-file").files[0];
    if(f){var fr=new FileReader();fr.onload=function(){doImport(String(fr.result))};fr.onerror=function(){var m=$("im-msg");m.textContent="Could not read the file.";m.hidden=false};fr.readAsText(f)}
    else doImport($("im-text").value);
    return;
  }
  if(id=t.getAttribute("data-qa")){
    var row=t.closest("[data-q]"),qi=queue.filter(function(v){return v.id===id})[0];if(!qi)return;
    var it2=Object.assign({},qi.item,{type:row.querySelector("[data-qt]").value,region:+row.querySelector("[data-qr]").value,purpose:row.querySelector("[data-qp]").value});
    if(!REGIONS[it2.region]){toast("Choose a region first");return}
    t.disabled=true;
    B.queueApprove(id,it2).then(function(l){all.unshift(l);queue=queue.filter(function(v){return v.id!==id});renderAdmin();render();toast("Published")},fail);return;
  }
  if(id=t.getAttribute("data-qx")){t.disabled=true;B.queueReject(id).then(function(){queue=queue.filter(function(v){return v.id!==id});renderAdmin();toast("Rejected")},fail);return}
  t.disabled=true;
  if(id=t.getAttribute("data-gv")){B.setAgentVerified(id,true).then(function(){if(agents[id])agents[id].verified=true}).then(done("Agent verified"),fail);return}
  if(id=t.getAttribute("data-ah")){var a=byId(id);B.setStatus(id,"hidden").then(function(){if(a)a.status="hidden"}).then(done("Hidden"),fail);return}
  if(id=t.getAttribute("data-au")){var b=byId(id);B.setStatus(id,"active").then(function(){if(b)b.status="active"}).then(function(){return B.resolveReports(id)}).then(done("Showing again"),fail);return}
  if(id=t.getAttribute("data-ar")){B.resolveReports(id).then(done("Reports dismissed"),fail);return}
  if(id=t.getAttribute("data-av")){var c=byId(id);B.setVerified(id,true).then(function(){if(c)c.verified=true}).then(done("Marked verified"),fail);return}
  if(id=t.getAttribute("data-ad")){
    if(t.getAttribute("data-armed")!=="1"){t.disabled=false;t.setAttribute("data-armed","1");t.textContent="Confirm delete";return}
    var d=byId(id);B.remove(id).then(function(){all=all.filter(function(v){return v.id!==id});if(d)B.cleanup(d.photos)}).then(done("Deleted"),fail);
  }
});

/* ---------- filters ---------- */
$("grid").addEventListener("click",function(e){
  var s=e.target.closest("[data-s]");
  if(s){var id=s.getAttribute("data-s");if(saved[id])delete saved[id];else saved[id]=1;sv("lotkey-saved",saved);render();return}
  var o=e.target.closest("[data-o]");if(o)openD(o.getAttribute("data-o"));
});
$("types").addEventListener("click",function(e){
  var b=e.target.closest("[data-t]");if(!b)return;st.type=b.getAttribute("data-t");shown=PAGE;
  Array.prototype.forEach.call($("types").children,function(c){c.setAttribute("aria-pressed",c===b?"true":"false")});render();syncUrl();
});
function sync(){
  st.q=$("q").value.trim();st.region=$("region").value;st.pmin=+$("pmin").value;st.pmax=+$("pmax").value;
  st.beds=+$("beds").value;st.size=+$("size").value;st.tt=$("title").value;st.flood=$("flood").value;st.sl=$("sl").value;
  st.ver=$("ver").checked;st.red=$("red").checked;st.crypto=$("cry").checked;st.hideImp=$("imp").checked;st.savedOnly=$("savedOnly").checked;st.sort=$("sort").value;
  Array.prototype.forEach.call($("amen").querySelectorAll("[data-a]"),function(c){st.am[c.getAttribute("data-a")]=c.checked});
  shown=PAGE;render();syncUrl();
}
["q","region","pmin","pmax","beds","size","title","flood","sl","ver","red","cry","imp","savedOnly","sort"].forEach(function(i){$(i).addEventListener(i==="q"?"input":"change",sync)});
$("amen").addEventListener("change",sync);
$("go").onclick=sync;
$("q").addEventListener("keydown",function(e){if(e.key==="Enter")sync()});
$("clear").onclick=function(){st=freshSt(st.purpose);shown=PAGE;paintFilters();render();syncUrl()};
$("ftoggle").onclick=function(){$("panel").classList.toggle("open")};
$("more-btn").onclick=function(){shown+=PAGE;render()};
function setPurpose(p){st=freshSt(p);shown=PAGE;paintFilters();render();syncUrl()}
$("p-sale").onclick=function(){setPurpose("sale")};$("p-rent").onclick=function(){setPurpose("rent")};
$("c-gyd").onclick=function(){cur="GYD";sv("lotkey-cur","GYD");paintCur();render();renderMine()};
$("c-usd").onclick=function(){cur="USD";sv("lotkey-cur","USD");paintCur();render();renderMine()};

/* saved searches (kept on this device) */
function searchName(s){
  var b=[s.purpose==="rent"?"Rent":"Buy"];
  if(s.type!=="all")b.push(TYPES[s.type]);if(s.region!=="0")b.push("Region "+s.region);if(s.q)b.push('"'+s.q+'"');
  if(s.pmax)b.push("under "+stepLabel(s.pmax));if(s.pmin)b.push("over "+stepLabel(s.pmin));if(s.beds)b.push(s.beds+"+ bed");if(s.flood==="never")b.push("never flooded");if(s.ver)b.push("verified");
  return b.join(", ");
}
function paintSaved(){
  var l=ld("lotkey-searches")||[];
  $("saved-list").innerHTML=l.length?l.map(function(s,i){return '<div class="s"><button class="go" data-ss="'+i+'" title="'+esc(s.name)+'">'+esc(s.name)+'</button><button class="x" data-sx="'+i+'" aria-label="Remove saved search">&times;</button></div>'}).join(""):'<span class="msg">Saved searches appear here.</span>';
}
$("save-search").onclick=function(){
  var l=ld("lotkey-searches")||[];sync();
  l.unshift({name:searchName(st),st:JSON.parse(JSON.stringify(st))});l=l.slice(0,8);sv("lotkey-searches",l);paintSaved();toast("Search saved on this device");
};
$("saved-list").addEventListener("click",function(e){
  var l=ld("lotkey-searches")||[],a=e.target.getAttribute("data-ss"),x=e.target.getAttribute("data-sx");
  if(a!==null&&l[+a]){st=Object.assign(freshSt(),l[+a].st);shown=PAGE;paintFilters();render();syncUrl();$("panel").classList.remove("open")}
  if(x!==null){l.splice(+x,1);sv("lotkey-searches",l);paintSaved()}
});

/* ---------- photos ---------- */
function shrink(file){
  var max=LIVE?1400:900,q=LIVE?0.82:0.7;
  return new Promise(function(res,rej){
    var url=URL.createObjectURL(file),img=new Image();
    img.onload=function(){
      var w=img.naturalWidth,h=img.naturalHeight,s=Math.min(1,max/Math.max(w,h));
      var c=document.createElement("canvas");c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s));
      c.getContext("2d").drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
      c.toBlob(function(b){b?res(b):rej(new Error("Could not read that photo."))},"image/jpeg",q);
    };
    img.onerror=function(){URL.revokeObjectURL(url);rej(new Error("This browser cannot open that photo. Try a JPG or PNG."))};
    img.src=url;
  });
}
function paintPh(){
  var h=formPh.map(function(p,i){return '<div class="ph'+(i===0?" first":"")+'"><img src="'+esc(p.url)+'" alt="Photo '+(i+1)+'"><button type="button" data-rm="'+i+'" aria-label="Remove photo '+(i+1)+'">&times;</button></div>'}).join("");
  if(formPh.length<MAXPH)h+='<button type="button" class="add" id="f-add">+ Add photos</button>';
  $("f-photos").innerHTML=h;
}
$("f-photos").addEventListener("click",function(e){
  if(e.target.id==="f-add"){$("f-file").click();return}
  var r=e.target.getAttribute("data-rm");
  if(r!==null){var p=formPh.splice(+r,1)[0];if(p&&p.blob)URL.revokeObjectURL(p.url);paintPh()}
});
$("f-file").addEventListener("change",function(){
  var files=Array.prototype.slice.call($("f-file").files||[]).slice(0,MAXPH-formPh.length);$("f-file").value="";
  if(!files.length)return;
  var m=$("f-msg");m.hidden=true;
  files.reduce(function(chain,f){return chain.then(function(){return shrink(f).then(function(b){formPh.push({blob:b,url:URL.createObjectURL(b)})})})},Promise.resolve())
   .then(paintPh,function(er){paintPh();m.textContent=er.message;m.hidden=false});
});

/* ---------- sell form ---------- */
function resetForm(){
  $("form").reset();formPh.forEach(function(p){if(p.blob)URL.revokeObjectURL(p.url)});formPh=[];editing=null;paintPh();
  $("f-msg").hidden=true;var c=ld("lotkey-contact");if(c){$("f-seller").value=c.n||"";$("f-phone").value=c.p||""}paintPurpose();
}
function cancelEdit(){resetForm();renderSell()}
$("f-cancel").onclick=function(){cancelEdit();show("mine")};
function startEdit(id){
  var x=byId(id);if(!x)return;
  resetForm();editing=x;
  $("f-purpose").value=x.purpose;$("f-type").value=x.type;$("f-price").value=x.price;$("f-title").value=x.title;$("f-region").value=String(x.region);$("f-town").value=x.town;
  $("f-seller-type").value=x.sellerType;$("f-map").value=x.mapUrl||"";$("f-flood").value=x.flood;
  var ac=x.sqft>=AC/2;$("f-unit").value=ac?String(AC):"1";$("f-size").value=ac?Math.round(x.sqft/AC*100)/100:Math.round(x.sqft);
  $("f-beds").value=x.beds;$("f-baths").value=x.baths;if(x.tt)$("f-title-type").value=x.tt;$("f-desc").value=x.d;$("f-seller").value=x.seller;
  Array.prototype.forEach.call($("f-amen").querySelectorAll("[data-fa]"),function(c){c.checked=x.am.indexOf(c.getAttribute("data-fa"))>=0});
  Array.prototype.forEach.call($("f-crypto").querySelectorAll("[data-fc]"),function(c){c.checked=(x.crypto||[]).indexOf(c.getAttribute("data-fc"))>=0});
  $("f-agent-ok").checked=!!x.agentOk;paintPurpose();
  formPh=photos(x).map(function(u){return {old:true,url:u}});paintPh();show("post");
  $("f-phone").value="";$("f-phone-pub").checked=true;
  B.getContact(id).then(function(c){if(c&&editing&&editing.id===id){$("f-phone").value=c.phone;$("f-phone-pub").checked=!!c.showToAll}},function(){});
}
$("form").addEventListener("submit",function(e){
  e.preventDefault();if(busy)return;
  var m=$("f-msg");function bad(t){m.textContent=t;m.hidden=false;m.scrollIntoView({block:"center"})}
  var rent=$("f-purpose").value==="rent",unit=+$("f-unit").value,price=Math.round(+$("f-price").value),size=+$("f-size").value;
  var title=$("f-title").value.trim(),town=$("f-town").value.trim(),seller=$("f-seller").value.trim(),phone=$("f-phone").value.trim(),map=$("f-map").value.trim();
  if(title.length<5)return bad("Give the listing a title of at least 5 characters.");
  if(!(price>0))return bad(rent?"Enter the rent per month in G$.":"Enter the asking price in G$.");
  if(!town)return bad("Enter the town or village.");
  if(map&&!safeUrl(map))return bad("The map link must start with https://");
  if(!(size>0))return bad("Enter the land size.");
  if(!seller)return bad("Enter your name.");
  if($("f-seller-type").value==="agent"&&!$("f-agent-ok").checked)return bad("Agents must confirm they have the owner's written permission to advertise the property.");
  if(phone.replace(/\D/g,"").length<7)return bad("Enter a phone number with at least 7 digits.");
  m.hidden=true;
  var am=[];Array.prototype.forEach.call($("f-amen").querySelectorAll("[data-fa]"),function(c){if(c.checked)am.push(c.getAttribute("data-fa"))});
  var crypto=[];Array.prototype.forEach.call($("f-crypto").querySelectorAll("[data-fc]"),function(c){if(c.checked)crypto.push(c.getAttribute("data-fc"))});
  var kept=formPh.filter(function(p){return p.old}).map(function(p){return p.url});
  var blobs=formPh.filter(function(p){return p.blob}).map(function(p){return p.blob});
  var removed=editing?(editing.photos||[]).filter(function(u){return kept.indexOf(u)<0}):[];
  var x={id:editing?editing.id:null,purpose:rent?"rent":"sale",type:$("f-type").value,title:title,region:+$("f-region").value,town:town,price:price,sqft:size*unit,
    beds:Math.max(0,+$("f-beds").value||0),baths:Math.max(0,+$("f-baths").value||0),tt:rent?"":$("f-title-type").value,am:am,flood:$("f-flood").value,
    sellerType:$("f-seller-type").value,mapUrl:map,d:$("f-desc").value.trim(),seller:seller,phone:phone,phonePublic:$("f-phone-pub").checked,photos:kept,status:editing?editing.status:"active",crypto:crypto,agentOk:$("f-seller-type").value==="agent"&&$("f-agent-ok").checked};
  busy=true;var go=$("f-go"),label=go.textContent;go.disabled=true;go.textContent=blobs.length?"Uploading photos":"Saving";
  var wasEdit=!!editing;
  B.save(x,blobs).then(function(s){
    sv("lotkey-contact",{n:seller,p:phone});
    if(removed.length)B.cleanup(removed);
    var i=all.findIndex(function(v){return v.id===s.id});if(i>=0)all[i]=s;else all.unshift(s);
    resetForm();busy=false;go.disabled=false;renderSell();render();show("mine");
    toast(wasEdit?"Changes saved":"Listing posted. It is now in search.");
  },function(er){busy=false;go.disabled=false;go.textContent=label;bad(er&&er.message?er.message:"Could not save the listing. Try again.")});
});

/* ---------- guide ---------- */
(function(){
  var done=ld("lotkey-checks")||{};
  $("checklist").innerHTML=CHECKS.map(function(t,i){return '<li><label><input type="checkbox" data-k="'+i+'"'+(done[i]?" checked":"")+'><span>'+esc(t)+'</span></label></li>'}).join("");
  $("checklist").addEventListener("change",function(e){var k=e.target.getAttribute("data-k");if(k===null)return;if(e.target.checked)done[k]=1;else delete done[k];sv("lotkey-checks",done)});
  function g(){var v=pv(+$("g-pay").value||0,+$("g-rate").value||0,+$("g-years").value||1)+(+$("g-down").value||0);$("g-out").textContent=main(v)}
  ["g-pay","g-down","g-rate","g-years"].forEach(function(i){$(i).addEventListener("input",g)});g();
  $("c-gyd").addEventListener("click",g);$("c-usd").addEventListener("click",g);
})();

/* ---------- boot ---------- */
$("faq-body").innerHTML=FAQ.map(function(q){return '<p><b>'+esc(q[0])+'</b><br>'+esc(q[1])+'</p>'}).join("");
siteLD();setSeo(null);
try{if(new URLSearchParams(location.search).get("guide"))show("guide")}catch(e){}
var url0=readUrl();if(url0)st=url0.st;
paintFilters();paintCur();paintSaved();renderAcct();renderTabs();paintPh();paintTray();render();
B.init().then(function(u){user=u;renderAcct();renderTabs();renderSell();if(u)Promise.resolve(B.isAdmin()).then(function(v){isAdmin=!!v;renderTabs()},function(){});return B.list()}).then(function(l){
  all=l;loaded=true;render();renderMine();
  Promise.resolve(B.agents()).then(function(m){agents=m;render();renderAgents();if(url0&&url0.open)openD(url0.open)},function(){if(url0&&url0.open)openD(url0.open)});
}).catch(function(er){loadErr=(er&&er.message)||"Check your connection and reload the page.";render()});
})();
