import React, { useCallback, useEffect, useState } from "react";
import { Search, Plus, X, Heart, MessageCircle, ShieldCheck, Globe2, RefreshCw } from "lucide-react";
import { supabase } from "./lib/supabase.js";
import { isNative, WEB_URL } from "./lib/native.js";
import "./marketplace.css";

const TYPES = ["house","apartment","condo","land","farm","commercial","industrial","mixed_use","other"];
const money = (amount, currency) => {
  try { return new Intl.NumberFormat(undefined,{style:"currency",currency,maximumFractionDigits:2}).format(Number(amount)); }
  catch { return currency+" "+Number(amount).toLocaleString(); }
};
const clean = (s) => String(s || "").trim().slice(0,160);

export default function Marketplace() {
  const [items,setItems] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [term,setTerm] = useState("");
  const [country,setCountry] = useState("");
  const [purpose,setPurpose] = useState("sale");
  const [type,setType] = useState("");
  const [currency,setCurrency] = useState("");
  const [region,setRegion] = useState("");
  const [savedSearches,setSavedSearches] = useState([]);
  const [sort,setSort] = useState("new");
  const [user,setUser] = useState(null);
  const [saved,setSaved] = useState([]);
  const [savedListings,setSavedListings] = useState([]);
  const [showSaved,setShowSaved] = useState(false);
  const [selected,setSelected] = useState(null);
  const [showForm,setShowForm] = useState(false);
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [form,setForm] = useState({title:"",country_code:"",region:"",locality:"",purpose:"sale",property_type:"house",price_amount:"",currency_code:"",price_period:"total",bedrooms:"",bathrooms:"",land_area:"",land_area_unit:"",floor_area:"",floor_area_unit:"",address_display:"",location_precision:"approximate",location_lat:"",location_lng:"",description:""});
  const [message,setMessage] = useState("");
  const [files,setFiles] = useState([]);
  const [moderation,setModeration] = useState({listings:[],media:[],reports:[]});
  const [showModeration,setShowModeration] = useState(false);
  const [showSeller,setShowSeller] = useState(false);
  const [sellerListings,setSellerListings] = useState([]);
  const [sellerEnquiries,setSellerEnquiries] = useState([]);
  const [sellerLoading,setSellerLoading] = useState(false);
  const [moderationLoading,setModerationLoading] = useState(false);
  const [showAuth,setShowAuth] = useState(false);
  const [showReport,setShowReport] = useState(false);
  const [reportReason,setReportReason] = useState("fraud");
  const [reportDetails,setReportDetails] = useState("");
  const [authMode,setAuthMode] = useState("in");
  const [authEmail,setAuthEmail] = useState("");
  const [authPassword,setAuthPassword] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    if (!supabase) { setItems([]); setLoading(false); return; }
    try {
      let query = supabase.from("marketplace_public_listings").select("id,country_code,region,locality,purpose,property_type,title,description,price_amount,currency_code,price_period,bedrooms,bathrooms,land_area,land_area_unit,floor_area,floor_area_unit,features,verification_status,published_at,expires_at").limit(60);
      if (country) query=query.eq("country_code",country);
      if (purpose) query=query.eq("purpose",purpose);
      if (type) query=query.eq("property_type",type);
      if (currency) query=query.eq("currency_code",currency);
      if (region.trim()) query=query.ilike("region","%"+region.trim().replace(/[%_]/g,"")+"%");
      if (term.trim()) { const safeTerm=term.trim().replace(/[^\p{L}\p{N}\s-]/gu,"").slice(0,80); if(safeTerm) query=query.or("title.ilike.%"+safeTerm+"%,locality.ilike.%"+safeTerm+"%,region.ilike.%"+safeTerm+"%"); }
      if (sort==="price_asc") query=query.order("price_amount",{ascending:true});
      else if (sort==="price_desc") query=query.order("price_amount",{ascending:false});
      else query=query.order("published_at",{ascending:false});
      const {data,error:e}=await query;
      if (e) throw e;
      const rows=data||[];
      if (rows.length) {
        const {data:media,error:mediaError}=await supabase.from("marketplace_public_listing_media").select("listing_id,object_path,media_type,display_order").in("listing_id",rows.map(x=>x.id)).order("display_order",{ascending:true});
        if (mediaError) throw mediaError;
        const covers={};
        await Promise.all((media||[]).filter(m=>m.media_type==="image").map(async m=>{
          if(covers[m.listing_id]) return;
          const {data:signed,error:signError}=await supabase.storage.from("dwellory-listing-media").createSignedUrl(m.object_path,3600);
          if(signError) throw signError;
          if(signed?.signedUrl) covers[m.listing_id]=signed.signedUrl;
        }));
        setItems(rows.map(x=>({...x,cover:covers[x.id]||""})));
      } else setItems([]);
    } catch(e) { setError(e.message||"Could not load listings."); }
    finally { setLoading(false); }
  },[country,purpose,type,currency,region,term,sort]);

  useEffect(()=>{ load(); },[load]);
  useEffect(()=>{
    if (!supabase) return;
    supabase.auth.getUser().then(({data})=>setUser(data.user||null)).catch(()=>setUser(null));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));
    return ()=>subscription.unsubscribe();
  },[]);
  const isAdmin=user?.app_metadata?.role==="admin";

  useEffect(()=>{
    if (!supabase || !user) { setSaved([]); setSavedListings([]); setSavedSearches([]); return; }
    supabase.from("marketplace_favorites").select("listing_id").eq("user_id",user.id)
      .then(async ({data})=>{
        const ids=(data||[]).map(x=>x.listing_id); setSaved(ids);
        if(ids.length) {
          const {data:listings}=await supabase.from("marketplace_public_listings")
            .select("id,title,country_code,region,locality,purpose,property_type,price_amount,currency_code,price_period")
            .in("id",ids);
          setSavedListings(listings||[]);
        } else setSavedListings([]);
      }).catch(()=>{setSaved([]);setSavedListings([]);});
    supabase.from("marketplace_saved_searches").select("id,name,filters").eq("user_id",user.id)
      .order("created_at",{ascending:false}).limit(20)
      .then(({data})=>setSavedSearches(data||[])).catch(()=>setSavedSearches([]));
  },[user]);

  const loadSellerData = useCallback(async () => {
    if (!supabase || !user) { setSellerListings([]); setSellerEnquiries([]); return; }
    setSellerLoading(true);
    const {data:listings,error:listingError}=await supabase.from("marketplace_listings")
      .select("id,title,country_code,region,locality,purpose,property_type,price_amount,currency_code,status,created_at,expires_at")
      .eq("seller_id",user.id).order("created_at",{ascending:false}).limit(100);
    if(listingError) setNotice(listingError.message);
    const rows=listings||[]; setSellerListings(rows);
    if(rows.length) {
      const {data:enquiries,error:enquiryError}=await supabase.from("marketplace_enquiries")
        .select("id,listing_id,buyer_id,message,contact_email,status,created_at")
        .in("listing_id",rows.map(x=>x.id)).order("created_at",{ascending:false}).limit(100);
      if(enquiryError) setNotice(enquiryError.message);
      setSellerEnquiries(enquiries||[]);
    } else setSellerEnquiries([]);
    setSellerLoading(false);
  },[user]);

  useEffect(()=>{ loadSellerData(); },[loadSellerData]);

  const changeListingStatus = async (id,status) => {
    setBusy(true);
    const {error:e}=await supabase.from("marketplace_listings").update({status}).eq("id",id).eq("seller_id",user.id);
    if(e) setNotice(e.message); else { setNotice("Listing status updated."); await loadSellerData(); await load(); }
    setBusy(false);
  };

  const changeEnquiryStatus = async (id,status) => {
    const {error:e}=await supabase.from("marketplace_enquiries").update({status}).eq("id",id);
    if(e) setNotice(e.message); else setSellerEnquiries(old=>old.map(x=>x.id===id?{...x,status}:x));
  };

  const loadModerationQueue = useCallback(async () => {
    if (!supabase || !isAdmin) { setModeration({listings:[],media:[],reports:[]}); return; }
    setModerationLoading(true);
    const {data,error:e}=await supabase.functions.invoke("marketplace-moderate",{body:{action:"list_queue"}});
    if(e) setNotice(e.message||"Could not load moderation queue.");
    else setModeration(data||{listings:[],media:[]});
    setModerationLoading(false);
  },[isAdmin]);

  useEffect(()=>{ if(isAdmin) loadModerationQueue(); },[isAdmin,loadModerationQueue]);

  const moderate = async (action,id,kind) => {
    setBusy(true);
    const body=kind==="listing"?{action,listingId:id}:kind==="media"?{action,mediaId:id}:{action,reportId:id};
    const {error:e}=await supabase.functions.invoke("marketplace-moderate",{body});
    if(e) setNotice(e.message||"Moderation action failed.");
    else { setNotice("Moderation action completed."); await loadModerationQueue(); await load(); }
    setBusy(false);
  };

  const toggleSaved = async (id) => {
    if (!user) { setShowAuth(true); return; }
    const exists=saved.includes(id);
    setSaved(old=>exists?old.filter(x=>x!==id):[...old,id]);
    const result=exists
      ? await supabase.from("marketplace_favorites").delete().eq("user_id",user.id).eq("listing_id",id)
      : await supabase.from("marketplace_favorites").insert({user_id:user.id,listing_id:id});
    if (result.error) { setSaved(old=>exists?[...old,id]:old.filter(x=>x!==id)); setNotice(result.error.message); }
    else if (exists) setSavedListings(old=>old.filter(x=>x.id!==id));
    else {
      const {data:item}=await supabase.from("marketplace_public_listings")
        .select("id,title,country_code,region,locality,purpose,property_type,price_amount,currency_code,price_period")
        .eq("id",id).maybeSingle();
      if(item) setSavedListings(old=>[item,...old.filter(x=>x.id!==id)]);
    }
  };

  const saveSearch = async () => {
    if (!user) { setShowAuth(true); return; }
    const name=window.prompt("Name this search (for example, 3-bedroom homes in Georgetown):");
    if (!name || !name.trim()) return;
    const filters={term,country,purpose,type,currency,region,sort};
    const {data,error:e}=await supabase.from("marketplace_saved_searches").insert({user_id:user.id,name:name.trim().slice(0,100),filters}).select("id,name,filters").single();
    if(e) setNotice(e.message); else { setSavedSearches(old=>[data,...old].slice(0,20)); setNotice("Search saved."); }
  };

  const applySavedSearch = (id) => {
    const item=savedSearches.find(x=>x.id===id); if(!item) return;
    const f=item.filters||{}; setTerm(f.term||"");setCountry(f.country||"");setPurpose(f.purpose||"sale");setType(f.type||"");setCurrency(f.currency||"");setRegion(f.region||"");setSort(f.sort||"new");
  };

  const submitListing = async (event) => {
    event.preventDefault();
    if (!user) { setShowAuth(true); return; }
    const title=clean(form.title), price=Number(form.price_amount);
    const lat=form.location_lat===""?null:Number(form.location_lat), lng=form.location_lng===""?null:Number(form.location_lng);
    const land=form.land_area===""?null:Number(form.land_area), floor=form.floor_area===""?null:Number(form.floor_area);
    if (files.length>8 || files.some(x=>x.size>20*1024*1024 || !["image/jpeg","image/png","image/webp","video/mp4"].includes(x.type))) { setNotice("Choose up to 8 JPG, PNG, WebP or MP4 files, each no larger than 20 MB."); return; }
    if (title.length<8 || !Number.isFinite(price) || price<=0 || !/^[A-Z]{2}$/.test(form.country_code) || !/^[A-Z]{3}$/.test(form.currency_code) || (lat===null)!==(lng===null) || (lat!==null&&(!Number.isFinite(lat)||lat < -90||lat>90||!Number.isFinite(lng)||lng < -180||lng>180)) || (form.location_precision==="exact"&&lat===null) || (form.land_area!==""&&(!form.land_area_unit||!Number.isFinite(land)||land<=0)) || (form.floor_area!==""&&(!form.floor_area_unit||!Number.isFinite(floor)||floor<=0))) {
      setNotice("Check the title, ISO country and currency codes, price, area units and location coordinates."); return;
    }
    setBusy(true); setNotice("");
    try {
      const row={
        seller_id:user.id,country_code:form.country_code,region:clean(form.region),locality:clean(form.locality),address_display:clean(form.address_display),location_precision:form.location_precision,location_lat:lat,location_lng:lng,
        purpose:form.purpose,property_type:form.property_type,title,description:String(form.description).slice(0,12000),
        price_amount:price,currency_code:form.currency_code,price_period:form.price_period,
        bedrooms:form.bedrooms===""?null:Number(form.bedrooms),bathrooms:form.bathrooms===""?null:Number(form.bathrooms),
        land_area:land,land_area_unit:form.land_area?form.land_area_unit:null,
        floor_area:floor,floor_area_unit:form.floor_area?form.floor_area_unit:null,
        status:"pending_review",verification_status:"unverified"
      };
      const {data:created,error:e}=await supabase.from("marketplace_listings").insert(row).select("id").single();
      if (e) throw e;
      const bucket=supabase.storage.from("dwellory-listing-media"), uploaded=[];
      try {
        for (let i=0;i<files.length;i++) {
          const file=files[i], ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,8)||"jpg";
          const path="listings/"+created.id+"/"+crypto.randomUUID()+"."+ext;
          const {error:uploadError}=await bucket.upload(path,file,{contentType:file.type,upsert:false});
          if(uploadError) throw uploadError;
          uploaded.push(path);
          const {error:metaError}=await supabase.from("marketplace_listing_media").insert({listing_id:created.id,seller_id:user.id,object_path:path,media_type:file.type==="video/mp4"?"video":"image",alt_text:title,display_order:i,moderation_status:"pending"});
          if(metaError) throw metaError;
        }
      } catch(uploadError) {
        if(uploaded.length) { try { await bucket.remove(uploaded); } catch { /* metadata remains private and unapproved */ } }
        await supabase.from("marketplace_listings").delete().eq("id",created.id).eq("seller_id",user.id);
        throw uploadError;
      }
      setShowForm(false); setFiles([]); setForm({...form,title:"",description:"",price_amount:"",region:"",locality:"",address_display:"",location_precision:"approximate",location_lat:"",location_lng:"",bedrooms:"",bathrooms:"",land_area:"",land_area_unit:"",floor_area:"",floor_area_unit:""});
      setNotice("Your listing was submitted for review. It will appear publicly after moderation.");
    } catch(e) { setNotice(e.message||"Could not submit listing."); }
    finally { setBusy(false); }
  };

  const submitAuth = async (event) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setNotice("");
    try {
      const result = authMode==="up"
        ? await supabase.auth.signUp({email:authEmail,password:authPassword,options:{emailRedirectTo:(isNative?WEB_URL:window.location.origin)+"/marketplace/"}})
        : await supabase.auth.signInWithPassword({email:authEmail,password:authPassword});
      if (result.error) throw result.error;
      if (authMode==="up" && !result.data.session) {
        setShowAuth(false); setNotice("Check your email to confirm your account, then sign in.");
      } else {
        setShowAuth(false); setAuthPassword("");
      }
    } catch(e) { setNotice(e.message||"Could not authenticate."); }
    finally { setBusy(false); }
  };

  const submitReport = async (event) => {
    event.preventDefault();
    if (!user) { setShowAuth(true); return; }
    if (!selected) return;
    setBusy(true);
    try {
      const {error:e}=await supabase.from("marketplace_reports").insert({
        listing_id:selected.id,reporter_id:user.id,reason:reportReason,details:reportDetails.trim().slice(0,2000),status:"open"
      });
      if(e) throw e;
      setShowReport(false); setReportDetails(""); setNotice("Thank you. Your report has been sent to marketplace moderation.");
    } catch(e) { setNotice(e.message||"Could not submit report."); }
    finally { setBusy(false); }
  };

  const sendEnquiry = async () => {
    if (!user) { setShowAuth(true); return; }
    if (!selected || message.trim().length<10) { setNotice("Write a message of at least 10 characters."); return; }
    setBusy(true);
    try {
      const {error:e}=await supabase.from("marketplace_enquiries").insert({listing_id:selected.id,buyer_id:user.id,message:message.trim(),contact_email:user.email||null});
      if (e) throw e;
      setMessage(""); setNotice("Your enquiry has been sent."); setSelected(null);
    } catch(e) { setNotice(e.message||"Could not send enquiry."); }
    finally { setBusy(false); }
  };

  return <section className="marketplace">
    <div className="marketplace-hero">
      <div className="marketplace-eyebrow"><Globe2 size={15}/> DWELLORY · GLOBAL PROPERTY MARKETPLACE</div>
      <h2>Find your place in the world.</h2>
      <p>Explore homes, apartments, land and commercial property across countries. Prices remain in the seller's stated currency.</p>
      <div className="marketplace-search"><Search size={18}/><input aria-label="Search property titles" placeholder="Search property, town or keyword" value={term} onChange={e=>setTerm(e.target.value)}/><button onClick={load}>Search</button></div>
    </div>
    <div className="marketplace-toolbar">
      <div className="marketplace-filters">
        <input aria-label="Country code filter" maxLength="2" placeholder="Country code" value={country} onChange={e=>setCountry(e.target.value.toUpperCase().replace(/[^A-Z]/g,"").slice(0,2))}/>
        <select aria-label="Buy or rent" value={purpose} onChange={e=>setPurpose(e.target.value)}><option value="sale">Buy</option><option value="rent">Rent</option><option value="lease">Lease</option><option value="short_stay">Short stay</option></select>
        <select aria-label="Property type" value={type} onChange={e=>setType(e.target.value)}><option value="">All property types</option>{TYPES.map(v=><option key={v} value={v}>{v.replace("_"," ").replace(/^./,s=>s.toUpperCase())}</option>)}</select>
        <input aria-label="Currency code" maxLength="3" placeholder="Currency (e.g. USD)" value={currency} onChange={e=>setCurrency(e.target.value.toUpperCase().replace(/[^A-Z]/g,""))}/>
        <input aria-label="Region or state" maxLength="120" placeholder="Region / state" value={region} onChange={e=>setRegion(e.target.value)}/>
        <select aria-label="Sort listings" value={sort} onChange={e=>setSort(e.target.value)}><option value="new">Newest</option><option value="price_asc" disabled={!currency}>Price: low to high (select currency)</option><option value="price_desc" disabled={!currency}>Price: high to low (select currency)</option></select>
      </div>
      <div className="marketplace-toolbar-actions">
        {user && <><button className="marketplace-secondary" onClick={saveSearch}>Save search</button>
          <select aria-label="Saved searches" defaultValue="" onChange={e=>applySavedSearch(e.target.value)}>
            <option value="">Saved searches</option>{savedSearches.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
          </select></>}
        {user && <button className="marketplace-secondary" onClick={()=>setShowSaved(!showSaved)}>Saved properties ({savedListings.length})</button>}
        {user && <button className="marketplace-secondary" onClick={()=>{setShowSeller(!showSeller);if(!showSeller)loadSellerData();}}>My listings &amp; leads</button>}
        {isAdmin && <button className="marketplace-secondary" onClick={()=>{setShowModeration(!showModeration);if(!showModeration)loadModerationQueue();}}>Moderation queue</button>}
        {supabase && !user && <button className="marketplace-secondary" onClick={()=>{setAuthMode("in");setShowAuth(true);}}>Sign in</button>}
        {supabase && user && <button className="marketplace-secondary" onClick={()=>supabase.auth.signOut()}>Sign out</button>}
        <button className="marketplace-primary" disabled={!supabase} onClick={()=>user?setShowForm(true):setShowAuth(true)}><Plus size={16}/> List a property</button>
      </div>
    </div>
    {showSaved && user && <section className="marketplace-seller-panel">
      <div className="marketplace-results-head"><b>Saved properties</b><span>{savedListings.length} saved</span></div>
      {!savedListings.length?<p>You have not saved any properties yet. Use the heart icon on a listing to save it.</p>:savedListings.map(x=><div className="marketplace-review-row" key={x.id}><div><b>{x.title}</b><small>{[x.locality,x.region,x.country_code].filter(Boolean).join(", ")} · {money(x.price_amount,x.currency_code)}</small></div><div className="marketplace-review-actions"><button onClick={()=>toggleSaved(x.id)}>Remove</button></div></div>)}
    </section>}
    {showSeller && user && <section className="marketplace-seller-panel">
      <div className="marketplace-results-head"><b>My listings and enquiries</b><button className="marketplace-secondary" onClick={loadSellerData}>Refresh</button></div>
      {sellerLoading?<p>Loading your listings…</p>:<>
        <h3>Your listings ({sellerListings.length})</h3>
        {!sellerListings.length&&<p>You have not submitted any properties yet.</p>}
        {sellerListings.map(x=><div className="marketplace-review-row" key={x.id}><div><b>{x.title}</b><small>{[x.locality,x.region,x.country_code].filter(Boolean).join(", ")} · {money(x.price_amount,x.currency_code)} · {x.status.replace("_"," ")}</small></div><div className="marketplace-review-actions">
          {x.status==="published"&&<button disabled={busy} onClick={()=>changeListingStatus(x.id,x.purpose==="sale"?"sold":"rented")}>{x.purpose==="sale"?"Mark sold":"Mark rented"}</button>}
          {!["sold","rented","archived","rejected"].includes(x.status)&&<button disabled={busy} onClick={()=>changeListingStatus(x.id,"archived")}>Archive</button>}
        </div></div>)}
        <h3>Buyer enquiries ({sellerEnquiries.length})</h3>
        {!sellerEnquiries.length&&<p>No buyer enquiries yet.</p>}
        {sellerEnquiries.map(x=><div className="marketplace-review-row" key={x.id}><div><b>{sellerListings.find(l=>l.id===x.listing_id)?.title||"Your listing"} · {x.status}</b><small>{x.contact_email||"Buyer contact not supplied"} · {new Date(x.created_at).toLocaleString()}</small><p>{x.message}</p></div><div className="marketplace-review-actions"><button disabled={x.status==="read"} onClick={()=>changeEnquiryStatus(x.id,"read")}>Mark read</button><button disabled={x.status==="responded"} onClick={()=>changeEnquiryStatus(x.id,"responded")}>Responded</button><button disabled={x.status==="closed"} onClick={()=>changeEnquiryStatus(x.id,"closed")}>Close</button></div></div>)}
      </>}
    </section>}
    {showModeration && isAdmin && <section className="marketplace-moderation">
      <div className="marketplace-results-head"><b>Administrator moderation</b><button className="marketplace-secondary" onClick={loadModerationQueue}>Refresh queue</button></div>
      <p>Review listing claims and uploaded media separately. Approving a listing does not verify ownership or legal title.</p>
      {moderationLoading?<p>Loading moderation queue…</p>:<>
        <h3>Listings awaiting review ({moderation.listings.length})</h3>
        {!moderation.listings.length&&<p>No listings awaiting review.</p>}
        {moderation.listings.map(x=><div className="marketplace-review-row" key={x.id}><div><b>{x.title}</b><small>{[x.locality,x.region,x.country_code].filter(Boolean).join(", ")} · {money(x.price_amount,x.currency_code)} · {x.property_type}</small><p>{x.description}</p></div><div className="marketplace-review-actions"><button disabled={busy} onClick={()=>moderate("approve_listing",x.id,"listing")}>Publish</button><button disabled={busy} onClick={()=>moderate("reject_listing",x.id,"listing")}>Reject</button></div></div>)}
        <h3>Media awaiting review ({moderation.media.length})</h3>
        {!moderation.media.length&&<p>No media awaiting review.</p>}
        <div className="marketplace-review-media">{moderation.media.map(x=><div key={x.id}>{x.signed_url&&x.media_type==="image"?<img src={x.signed_url} alt={x.alt_text||"Submitted listing media"}/>:<span>{x.media_type==="video"?"Video upload":"Media preview unavailable"}</span>}<small>{x.alt_text||x.object_path.split("/").pop()}</small><div className="marketplace-review-actions"><button disabled={busy} onClick={()=>moderate("approve_media",x.id,"media")}>Approve</button><button disabled={busy} onClick={()=>moderate("reject_media",x.id,"media")}>Reject</button></div></div>)}</div>
        <h3>Open reports ({(moderation.reports||[]).length})</h3>
        {!(moderation.reports||[]).length&&<p>No open reports.</p>}
        {(moderation.reports||[]).map(x=><div className="marketplace-review-row" key={x.id}><div><b>{x.reason.replace(/_/g," ")}</b><small>Listing {x.listing_id} · {new Date(x.created_at).toLocaleString()}</small><p>{x.details||"No additional details."}</p></div><div className="marketplace-review-actions"><button disabled={busy} onClick={()=>moderate("resolve_report",x.id,"report")}>Resolve</button><button disabled={busy} onClick={()=>moderate("dismiss_report",x.id,"report")}>Dismiss</button></div></div>)}
      </>}
    </section>}
    {notice && <div className="marketplace-notice" role="status">{notice}<button aria-label="Dismiss" onClick={()=>setNotice("")}><X size={14}/></button></div>}
    {!supabase && <div className="marketplace-empty"><h3>Marketplace backend not connected yet</h3><p>The global marketplace interface is ready, but live listings are not available in this copy of the app. No sample properties are shown as real inventory.</p></div>}
    {error && <div className="marketplace-notice" role="alert">{error}<button onClick={load}><RefreshCw size={14}/> Retry</button></div>}
    {supabase && <div className="marketplace-results"><div className="marketplace-results-head"><b>{loading?"Loading listings…":items.length+" properties"}</b><span>Worldwide discovery · seller currency</span></div>
      {loading ? <div className="marketplace-empty">Loading property listings…</div> : !items.length ? <div className="marketplace-empty"><h3>No matching listings yet</h3><p>Try another country or property type. New properties will appear after sellers publish them and moderation is complete.</p></div> :
      <div className="marketplace-grid">{items.map(x=><article className="marketplace-card" key={x.id}>
        <div className="marketplace-card-cover">{x.cover&&<img src={x.cover} alt="" loading="lazy"/>}<span>{x.property_type.replace("_"," ")}</span><button aria-label="Save property" onClick={()=>toggleSaved(x.id)}><Heart size={17} fill={saved.includes(x.id)?"currentColor":"none"}/></button><div className="marketplace-cover-icon"><Globe2 size={30}/></div></div>
        <div className="marketplace-card-body"><div className="marketplace-card-location">{[x.locality,x.region,x.country_code].filter(Boolean).join(", ")}</div><h3>{x.title}</h3><strong>{money(x.price_amount,x.currency_code)}{x.price_period!=="total"&&<small> / {x.price_period.replace("ly","")}</small>}</strong>
          <div className="marketplace-card-meta">{x.bedrooms!=null?x.bedrooms+" beds · ":""}{x.bathrooms!=null?x.bathrooms+" baths · ":""}{x.land_area?x.land_area+" "+x.land_area_unit:""}</div>
          <div className="marketplace-card-actions"><button onClick={()=>setSelected(x)}>View details</button><span>{x.verification_status==="verified"?<><ShieldCheck size={13}/> Verified</>:"Seller not verified"}</span></div>
        </div>
      </article>)}</div>}
    </div>}
    {selected && <div className="marketplace-modal" role="dialog" aria-modal="true" aria-label="Property details"><div className="marketplace-dialog"><button className="marketplace-close" onClick={()=>setSelected(null)} aria-label="Close"><X/></button><div className="marketplace-detail-cover">{selected.cover?<img src={selected.cover} alt="Property cover"/>:<Globe2 size={40}/>}</div><div className="marketplace-card-location">{[selected.locality,selected.region,selected.country_code].filter(Boolean).join(", ")}</div><h2>{selected.title}</h2><h3>{money(selected.price_amount,selected.currency_code)}</h3><p>{selected.description||"The seller has not added a description."}</p><p>{selected.bedrooms??"—"} bedrooms · {selected.bathrooms??"—"} bathrooms · {selected.property_type.replace("_"," ")}</p><p className="marketplace-disclaimer">Listing information is supplied by the seller. Verification status is shown separately; always perform independent legal and ownership checks.</p><label>Message seller<textarea rows="4" value={message} onChange={e=>setMessage(e.target.value)} placeholder="Ask about availability, viewing or property details."/></label><button className="marketplace-primary" disabled={busy} onClick={sendEnquiry}><MessageCircle size={16}/> Send enquiry</button>
      <button className="marketplace-secondary" onClick={()=>{if(!user){setShowAuth(true);return;}setShowReport(true);}}>Report this listing</button>
      {showReport&&<form className="marketplace-report-form" onSubmit={submitReport}><label>Report reason<select value={reportReason} onChange={e=>setReportReason(e.target.value)}><option value="fraud">Suspected fraud</option><option value="misleading">Misleading information</option><option value="duplicate">Duplicate listing</option><option value="sold_or_unavailable">Sold or unavailable</option><option value="ownership_concern">Ownership concern</option><option value="other">Other</option></select></label><label>Details<textarea rows="3" maxLength="2000" value={reportDetails} onChange={e=>setReportDetails(e.target.value)} placeholder="Describe the issue (optional)."/></label><button className="marketplace-primary" disabled={busy} type="submit">Submit report</button></form>}</div></div>}
    {showAuth && <div className="marketplace-modal" role="dialog" aria-modal="true" aria-label="Account access"><form className="marketplace-dialog marketplace-form" onSubmit={submitAuth}><button type="button" className="marketplace-close" onClick={()=>setShowAuth(false)} aria-label="Close"><X/></button><h2>{authMode==="in"?"Sign in to Dwellory":"Create your Dwellory account"}</h2><p>Accounts let you save properties, contact sellers and publish listings.</p><label>Email<input type="email" required autoComplete="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)}/></label><label>Password<input type="password" required minLength="8" autoComplete={authMode==="up"?"new-password":"current-password"} value={authPassword} onChange={e=>setAuthPassword(e.target.value)}/></label><button className="marketplace-primary" disabled={busy} type="submit">{busy?"Please wait…":authMode==="in"?"Sign in":"Create account"}</button><button className="marketplace-secondary" type="button" onClick={()=>setAuthMode(authMode==="in"?"up":"in")}>{authMode==="in"?"Create an account":"I already have an account"}</button></form></div>}
    {showForm && <div className="marketplace-modal" role="dialog" aria-modal="true" aria-label="Create listing"><form className="marketplace-dialog marketplace-form" onSubmit={submitListing}><button type="button" className="marketplace-close" onClick={()=>setShowForm(false)} aria-label="Close"><X/></button><h2>List a property</h2><p>New listings are reviewed before becoming public. Do not include private identity documents in the description.</p>
      <label>Listing title<input required minLength="8" maxLength="160" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <div className="marketplace-form-row"><label>Country code (ISO alpha-2)<input required maxLength="2" placeholder="e.g. GY or US" value={form.country_code} onChange={e=>setForm({...form,country_code:e.target.value.toUpperCase()})}/></label><label>Currency code (ISO 4217)<input required maxLength="3" placeholder="e.g. GYD or USD" value={form.currency_code} onChange={e=>setForm({...form,currency_code:e.target.value.toUpperCase()})}/></label></div>
      <div className="marketplace-form-row"><label>Region / state<input maxLength="120" value={form.region} onChange={e=>setForm({...form,region:e.target.value})}/></label><label>City / locality<input maxLength="120" value={form.locality} onChange={e=>setForm({...form,locality:e.target.value})}/></label></div>
      <div className="marketplace-form-row"><label>Purpose<select value={form.purpose} onChange={e=>setForm({...form,purpose:e.target.value})}><option value="sale">For sale</option><option value="rent">For rent</option><option value="lease">For lease</option><option value="short_stay">Short stay</option></select></label><label>Property type<select value={form.property_type} onChange={e=>setForm({...form,property_type:e.target.value})}>{TYPES.map(v=><option key={v} value={v}>{v.replace("_"," ")}</option>)}</select></label></div>
      <div className="marketplace-form-row"><label>Price<input required type="number" min="0.01" step="0.01" value={form.price_amount} onChange={e=>setForm({...form,price_amount:e.target.value})}/></label><label>Price period<select value={form.price_period} onChange={e=>setForm({...form,price_period:e.target.value})}><option value="total">Total</option><option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="nightly">Nightly</option><option value="yearly">Yearly</option><option value="per_sqft">Per sq ft</option><option value="per_acre">Per acre</option></select></label></div>
      <div className="marketplace-form-row"><label>Bedrooms<input type="number" min="0" max="100" value={form.bedrooms} onChange={e=>setForm({...form,bedrooms:e.target.value})}/></label><label>Bathrooms<input type="number" min="0" max="100" step="0.5" value={form.bathrooms} onChange={e=>setForm({...form,bathrooms:e.target.value})}/></label></div>
      <div className="marketplace-form-row"><label>Land area<input type="number" min="0.01" step="any" value={form.land_area} onChange={e=>setForm({...form,land_area:e.target.value})}/></label><label>Land unit<select value={form.land_area_unit} onChange={e=>setForm({...form,land_area_unit:e.target.value})}><option value="">Choose unit</option><option value="sqft">Square feet</option><option value="sqm">Square metres</option><option value="acre">Acres</option><option value="hectare">Hectares</option></select></label></div>
      <div className="marketplace-form-row"><label>Floor area<input type="number" min="0.01" step="any" value={form.floor_area} onChange={e=>setForm({...form,floor_area:e.target.value})}/></label><label>Floor unit<select value={form.floor_area_unit} onChange={e=>setForm({...form,floor_area_unit:e.target.value})}><option value="">Choose unit</option><option value="sqft">Square feet</option><option value="sqm">Square metres</option></select></label></div>
      <label>Private address (not publicly displayed yet)<input maxLength="300" value={form.address_display} onChange={e=>setForm({...form,address_display:e.target.value})}/></label>
      <label>Location privacy<select value={form.location_precision} onChange={e=>setForm({...form,location_precision:e.target.value})}><option value="hidden">Hide address and coordinates</option><option value="approximate">Show city/region only</option><option value="exact">Record exact address and coordinates privately</option></select></label>
      <div className="marketplace-form-row"><label>Latitude<input type="number" min="-90" max="90" step="any" value={form.location_lat} onChange={e=>setForm({...form,location_lat:e.target.value})}/></label><label>Longitude<input type="number" min="-180" max="180" step="any" value={form.location_lng} onChange={e=>setForm({...form,location_lng:e.target.value})}/></label></div>
      {form.location_precision==="exact"&&<p className="marketplace-disclaimer">Exact address and coordinates are stored privately and are not exposed in public search at this stage.</p>}
      <label>Description<textarea rows="5" maxLength="12000" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
      <label>Photos / video (up to 8 files, 20 MB each)<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4" multiple onChange={e=>setFiles(Array.from(e.target.files||[]).slice(0,8))}/></label>
      {files.length>0&&<p>{files.length} file(s) selected · {files.map(x=>x.name).join(", ")}</p>}
      <button className="marketplace-primary" disabled={busy} type="submit">{busy?"Submitting…":"Submit for review"}</button>
    </form></div>}
  </section>;
}
