import { renderPrivacy, renderNotice, renderDossier } from "./privacy.js";
import { renderBackup, renderGroups, renderJournal, renderSessions, renderYears, startCall } from "./school.js";
import { renderPlanning, renderScreen } from "./schedule.js";
import { openingForm, renderStatistics } from "./attendance.js";
import { siecleRows, BORNE_PALETTES, BORNE_CAMPAIGNS, borneColor, borneSymbol } from "./shared.js";
import { routePath, urlFor, brand, api, cardCode, loader, csvRows, day, e, fullName, icon, notice, time, today, themeButton } from "./shared.js";
import { renderReset } from "./reset.js";
import { editReason, manualArrival, renderLive, startNotifications } from "./live.js";
import { renderConnection, renderDevices, renderSecurity, securityAlerts } from "./account.js";
import { qrSvg } from "./qr.js";
import { renderStaff } from "./staff.js";
import { bindSelection, bulkBar, renderTrash, runBulk, selectCell, selectHead } from "./bulk.js";
import { renderImport } from "./imports.js";
import { renderLabels } from "./labels.js";

const app = document.querySelector("#app");
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const button = (text, glyph, attrs = "", mode = "secondary") =>
  `<button class="btn ${mode}" type="button" ${attrs}>${glyph ? icon(glyph) : ""}${text}</button>`;
const link = (text, href, glyph, mode = "secondary") =>
  `<a class="btn ${mode}" href="${href}">${glyph ? icon(glyph) : ""}${text}</a>`;
const box = (symbol) => `<span class="icon-box">${icon(symbol)}</span>`;
const pill = (text, tone = "") => `<span class="pill ${tone ? "pill-" + tone : ""}">${e(text)}</span>`;

function header(area = "home", canActivate = false) {
  const links=themeButton()+`<a href="${urlFor("/notice")}" title="Données personnelles">${icon("info")}<span class="sr-label">Données personnelles</span></a>`+
    (area==="admin" ? `${me && ["presence","sorties","arrivees"].some((right)=>me.rights.includes(right)) ? `<span class="notif-wrap"><button id="notif-button" class="notif-button" type="button" title="Alertes" aria-label="Alertes">${icon("bell")}<span class="notif-badge" hidden></span></button><div id="notif-panel" class="notif-panel" role="dialog" aria-label="Alertes du CDI" hidden></div></span>` : ""}${canActivate?`<a href="${urlFor("/gestion/borne-poste")}" title="Activer la borne">${icon("scan")}<span class="sr-label">Activer la borne</span></a>`:""}
      <button id="logout" type="button" title="Déconnexion">${icon("logout")}<span class="sr-label">Déconnexion</span></button>`
      : `<a href="${urlFor("/gestion")}" title="Espace personnel">${icon("lock")}<span class="sr-label">Espace personnel</span></a>`);
  return `<header class="masthead"><div class="wrap masthead-inner">
    <a class="brand" href="${urlFor("/")}">${brand(area==="kiosk")}</a>
    <nav class="top-links" aria-label="Accès rapides">${links}</nav>
  </div></header>`;
}

const footer = '<footer class="footer"><div class="wrap footer-inner"><b>TiceCDI</b><span>Une application de TiceConnect</span></div></footer>';
function kiosk() {
  // Borne élèves : page plein écran, sobre, sans liens vers l’espace du personnel. Écran tactile facultatif (réglage « touch »).
  app.innerHTML=`<div class="borne" id="main">
    <div class="borne-banner" id="borne-campaign" role="note" hidden></div>
    <header class="borne-top">
      <div class="borne-brand">${brand(true)}<div><b>CDI</b><span>Centre de documentation et d’information</span></div></div>
      <div class="borne-clock"><time id="borne-time"></time><span id="borne-date"></span></div>
    </header>
    <main class="borne-stage">
      <section class="borne-card" aria-labelledby="kiosk-title">
        <div class="borne-head">
          <div><h1 id="kiosk-title">Entrée et sortie du CDI</h1>
          <p id="borne-help">Scanne ta carte, ou tape ton nom puis sélectionne-le dans la liste.</p></div>
          <div class="borne-places" id="borne-places" hidden></div>
          <div class="borne-status" id="borne-status" hidden></div>
        </div>
        <div class="borne-news" id="borne-news" role="status" aria-live="polite" hidden></div>
        <div id="kiosk-state" class="borne-state" role="status"><p>Vérification de l’activation du poste…</p></div>
        <form id="activate-form" class="borne-activate" autocomplete="off" hidden>
          <label class="borne-label" for="activate-input">Code d’activation</label>
          <p class="borne-activate-help">Un membre du personnel génère ce code dans <b>Espace personnel → Postes de borne → Code d’activation</b>, sur son ordinateur ou son téléphone.</p>
          <input id="activate-input" class="borne-activate-input" type="text" inputmode="numeric" maxlength="12" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="0000 0000" aria-describedby="activate-message">
          <div class="borne-keypad" role="group" aria-label="Pavé numérique">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-key="${n}">${n}</button>`).join("")}<button type="button" data-key="back" aria-label="Effacer">⌫</button><button type="button" data-key="0">0</button><button type="submit" class="borne-keypad-ok" aria-label="Activer">${icon("check")}</button></div>
          <p id="activate-message" class="borne-activate-message" role="status" aria-live="polite"></p>
        </form>
        <form id="entry-form" autocomplete="off" hidden>
          <label class="borne-label" for="entry-input" id="entry-label">Carte CDI, nom ou prénom</label>
          <div class="borne-scan">${icon("search")}<input id="entry-input" type="text" autofocus maxlength="60" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Ex. Lina, Martin ou Lina 2nde 3" required></div>
          <div id="name-results" class="borne-results" role="list" aria-live="polite"></div>
          <label class="borne-toggle" id="second-hour"><input type="checkbox" id="two-hours"><span class="borne-switch" aria-hidden="true"></span><span>Rester jusqu’à la deuxième heure</span></label>
        </form>
        <div id="entry-message" class="borne-feedback" role="status" aria-live="polite" aria-atomic="true"></div>
        <div class="borne-day" id="borne-day" hidden></div>
        <ul class="borne-rules" id="borne-rules" aria-label="Règles du CDI" hidden></ul>
      </section>
    </main>
    <div class="borne-confirm" id="borne-confirm" role="alertdialog" aria-live="assertive" hidden></div>
    <div class="borne-idle" id="borne-idle" hidden></div>
  </div>`;
  const root=$(".borne"), card=$(".borne-card");
  const clockFormat=new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Paris"});
  const dateFormat=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",timeZone:"Europe/Paris"});
  const hourFormat=new Intl.DateTimeFormat("fr-FR",{hour:"numeric",hourCycle:"h23",timeZone:"Europe/Paris"});
  let display={show_places:true,show_planning:true,scan_animation:true,confirm_seconds:4,announcements:[],rules:[],idle_enabled:true,idle_delay:60,theme:"clair",color:"bleu",dark_from:17,dark_to:8,touch:false};
  // Sans écran tactile : pas de pavé ni de « touche l’écran », choix du nom aux flèches et à Entrée, deuxième heure avec la touche +.
  const touch=()=>Boolean(display.touch);
  let state={activated:false,open:false,places:null,capacity:null,occupied:0,today:null};
  const tick=()=>{
    const now=new Date();
    $("#borne-time").textContent=clockFormat.format(now); $("#borne-date").textContent=dateFormat.format(now);
    applyTheme();
    if(!$("#borne-idle").hidden) updateIdle();
  };
  // Thème : clair, sombre ou sombre entre deux heures (réglé dans la gestion).
  function applyTheme() {
    const hour=Number(hourFormat.format(new Date()));
    const {theme,dark_from:from,dark_to:to}=display;
    const dark=theme==="sombre" || (theme==="horaire" && (from===to ? false : from<to ? hour>=from && hour<to : hour>=from || hour<to));
    root.classList.toggle("borne-dark",dark);
    const {palette,campaign,cause,symbol}=borneColor(display.color);
    if(root.dataset.color!==palette) root.dataset.color=palette;
    // Bandeau de campagne : symbole (ruban, cœur, goutte…), nom et objet de la campagne.
    const banner=campaign?`${borneSymbol(symbol,palette)}<b>${e(campaign)}</b><span>${e(cause)}</span>`:"";
    for(const id of ["borne-campaign","idle-campaign"]) { const node=$("#"+id); if(node && node.dataset.html!==banner) { node.dataset.html=banner; node.innerHTML=banner; node.hidden=!banner; } }
  }
  const form=$("#entry-form"), input=$("#entry-input"), two=$("#two-hours"), message=$("#entry-message");
  const results=$("#name-results");
  // Activation par code : saisie au clavier, à la douchette ou au pavé tactile (borne sans clavier).
  const activation=$("#activate-form"), activationInput=$("#activate-input"), activationMessage=$("#activate-message");
  const formatCode=(value)=>{ const digits=value.replace(/\D/g,"").slice(0,8); return digits.length>4?digits.slice(0,4)+" "+digits.slice(4):digits; };
  activation.addEventListener("click",event=>{
    const key=event.target.closest("[data-key]")?.dataset.key;
    if(!key) return;
    activationInput.value=formatCode(key==="back" ? activationInput.value.replace(/\D/g,"").slice(0,-1) : activationInput.value+key);
    activationMessage.textContent=""; activationMessage.dataset.tone="";
  });
  activation.addEventListener("submit",async event=>{
    event.preventDefault();
    const submit=$(".borne-keypad-ok",activation);
    if(submit.disabled) return;
    submit.disabled=true;
    activationMessage.dataset.tone=""; activationMessage.textContent="Vérification du code…";
    try {
      await api("/borne/activation","POST",{code:activationInput.value});
      activationMessage.dataset.tone="success"; activationMessage.textContent="Poste activé.";
      await refresh();
    } catch(error) {
      activationMessage.dataset.tone="error"; activationMessage.textContent=error.message;
      activationInput.value="";
    } finally { submit.disabled=false; }
  });
  // Début d’un code de carte (y compris tapé par une douchette en QWERTY sur un poste AZERTY).
  const isCode=(value)=>/^\s*(\]c0)?cdi/i.test(value) || Boolean(cardCode(value));
  let nameSearchEnabled=true, searchTimer, searchVersion=0, clearTimer, rows=[], picked=0;
  function clearSearch() { rows=[]; picked=0; results.replaceChildren(); input.value=""; syncMode(); }
  // Élève choisi au clavier (borne sans tactile) : surligné, Entrée enregistre l’entrée ou la sortie.
  function pick(index) {
    const items=[...results.querySelectorAll(".borne-result")];
    if(!items.length) return;
    picked=(index+items.length)%items.length;
    items.forEach((item,i)=>{ item.classList.toggle("is-picked",i===picked); item.setAttribute("aria-selected",String(i===picked)); });
    items[picked].scrollIntoView({block:"nearest"});
  }
  function syncMode() {
    const value=input.value.trim();
    const code=!nameSearchEnabled || !value || isCode(value);
    input.classList.toggle("is-code",nameSearchEnabled ? Boolean(value) && isCode(value) : true);
    // Animation de lecture : la carte pulse dès que la douchette commence à taper un code.
    card.classList.toggle("is-scanning",display.scan_animation && Boolean(value) && isCode(value));
    if(code) { rows=[]; results.replaceChildren(); }
  }
  let lastCard="", lastCardAt=0;
  input.addEventListener("input",()=>{
    wake();
    syncMode();
    const full=cardCode(input.value);
    if(full) {
      if(full===lastCard && Date.now()-lastCardAt<10_000) { input.value=""; syncMode(); show("Carte déjà prise en compte.","info"); return; }
      lastCard=full; lastCardAt=Date.now();
      checkIn("auto",{code:full,two_hours:two.checked});
      return;
    }
    clearTimeout(searchTimer);
    clearTimeout(clearTimer);
    clearTimer=setTimeout(clearSearch,60_000);
    const query=input.value.trim();
    if(!nameSearchEnabled || !query || isCode(query)) return;
    if(query.replace(/\s/g,"").length<2) { results.innerHTML=`<p class="borne-hint">Continue à taper…</p>`; return; }
    searchTimer=setTimeout(async()=>{
      const version=++searchVersion;
      try {
        const result=await api("/borne/recherche","POST",{q:query});
        if(version!==searchVersion || input.value.trim()!==query) return;
        rows=result.rows; picked=0;
        results.innerHTML=rows.length
          ? (result.fuzzy?`<p class="borne-hint">Aucun nom exact. Est-ce l’un de ces élèves ?</p>`:"")
            +rows.map(row=>`<div class="borne-result" role="${touch()?"listitem":"option"}">
              <button type="button" class="borne-result-in" data-ref="${e(row.ref)}" data-name="${e(row.label)}" data-direction="auto"><span class="borne-avatar" aria-hidden="true">${e(row.label.charAt(0))}</span><span class="borne-who"><strong>${e(row.label)}</strong><small>${e(row.class_name)}</small></span><em>${icon("login")} Entrer / sortir</em></button>
              <button type="button" class="borne-result-out" data-ref="${e(row.ref)}" data-name="${e(row.label)}" data-direction="sortie" aria-label="Sortie de ${e(row.label)}">${icon("logout")}<span>Sortir</span></button></div>`).join("")
            +(result.more?`<p class="borne-hint">D’autres élèves correspondent : ajoute ton nom ou ta classe.</p>`:"")
            +(touch()?"":`<p class="borne-keys"><kbd>↑</kbd><kbd>↓</kbd> choisir · <kbd>Entrée</kbd> entrer ou sortir · <kbd>Échap</kbd> effacer</p>`)
          : `<p class="borne-hint">Aucun élève trouvé. Vérifie l’orthographe ou adresse-toi au personnel.</p>`;
        if(rows.length && !touch()) pick(0);
      } catch(error) { results.innerHTML=`<p class="borne-hint">${e(error.message)}</p>`; }
    },180);
  });
  input.addEventListener("keydown",event=>{
    if(touch()) return;
    if(event.key==="ArrowDown"||event.key==="ArrowUp") { if(rows.length) { event.preventDefault(); pick(picked+(event.key==="ArrowDown"?1:-1)); } }
    else if(event.key==="Escape") { event.preventDefault(); clearSearch(); }
    // Touche + : rester jusqu’à la deuxième heure (case affichée seulement si elle est autorisée).
    else if(event.key==="+" && !$("#second-hour").hidden) { event.preventDefault(); two.checked=!two.checked; show(two.checked?"Deuxième heure choisie.":"Deuxième heure retirée.","info"); }
  });
  results.addEventListener("click",event=>{
    const choice=event.target.closest("[data-ref]");
    if(choice) checkIn(choice.dataset.direction,{ref:choice.dataset.ref,two_hours:two.checked},choice.dataset.name);
  });
  let busy=false, expiry, refreshing=false, closed=false, confirmTimer;
  function show(text,tone) {
    clearTimeout(expiry);
    message.className="borne-feedback "+(tone||"info");
    message.innerHTML=`${icon(tone==="success"?"check":tone==="error"?"warning":"info")}<p>${e(text)}</p>`;
    expiry=setTimeout(()=>{message.replaceChildren();message.className="borne-feedback";},6000);
  }
  // Confirmation en grand, lisible de loin ; un toucher la ferme.
  function confirmScreen(tone,title,detail) {
    const box=$("#borne-confirm");
    clearTimeout(confirmTimer);
    box.dataset.tone=tone;
    box.innerHTML=`<div class="borne-confirm-box"><span class="borne-confirm-icon">${icon(tone==="error"?"warning":tone==="out"?"logout":"check")}</span>
      <strong>${e(title)}</strong>${detail?`<p>${e(detail)}</p>`:""}<i class="borne-confirm-timer"></i></div>`;
    box.style.setProperty("--confirm",(tone==="error"?Math.max(display.confirm_seconds,4):display.confirm_seconds)+"s");
    box.hidden=false;
    confirmTimer=setTimeout(()=>{box.hidden=true;},(tone==="error"?Math.max(display.confirm_seconds,4):display.confirm_seconds)*1000);
  }
  $("#borne-confirm").addEventListener("pointerdown",()=>{ clearTimeout(confirmTimer); $("#borne-confirm").hidden=true; input.focus({preventScroll:true}); });
  // Sans tactile : une touche ferme la confirmation (la saisie continue dans le champ).
  addEventListener("keydown",()=>{ if(!touch() && !$("#borne-confirm").hidden) { clearTimeout(confirmTimer); $("#borne-confirm").hidden=true; } });

  // Annonces : défilement toutes les 8 secondes, une couleur par annonce.
  let newsIndex=0, newsKey="";
  const toneIcon={info:"info",succes:"check",attention:"warning",alerte:"warning",evenement:"calendar"};
  const newsHtml=(item,list)=>`<p>${icon(toneIcon[item.tone]??"info")}<span>${e(item.text)}</span></p>${list.length>1?`<span class="borne-news-dots">${list.map((_,i)=>`<i class="${i===newsIndex%list.length?"on":""}"></i>`).join("")}</span>`:""}`;
  // Une bulle n’est redessinée que si l’annonce affichée change (pas de clignotement à chaque actualisation).
  function paintNews(box,list) {
    box.hidden=!list.length;
    if(box.hidden) { box.dataset.key=""; return; }
    const item=list[newsIndex%list.length], key=newsIndex%list.length+"|"+item.tone+"|"+item.text+"|"+list.length;
    if(box.dataset.key===key) return;
    box.dataset.key=key;
    box.dataset.tone=item.tone;
    box.classList.toggle("is-long",item.text.length>70);
    box.innerHTML=newsHtml(item,list);
    box.classList.remove("is-new"); void box.offsetWidth; box.classList.add("is-new");
  }
  // CDI fermé : aucune annonce, seul l’état « CDI fermé » reste affiché.
  const shownNews=()=>state.activated && state.open ? display.announcements : [];
  function renderNews() { paintNews($("#borne-news"),shownNews()); }
  setInterval(()=>{ if(shownNews().length>1){ newsIndex++; renderNews(); if(!$("#borne-idle").hidden) updateIdle(); } },8000);

  // Places libres en grand, avec une jauge.
  function renderPlaces() {
    const box=$("#borne-places"), status=$("#borne-status");
    const gauge=display.show_places && state.activated && state.open && state.capacity;
    box.hidden=!gauge;
    status.hidden=!state.activated || Boolean(gauge);
    const full=state.open && state.places===0;
    status.dataset.state=!state.open||full?"closed":"open";
    status.textContent=!state.open?"CDI fermé":full?"CDI complet":state.places===null||state.places===undefined?"CDI ouvert":`${state.places} place${state.places>1?"s":""} libre${state.places>1?"s":""}`;
    if(!gauge) return;
    const ratio=Math.min(1,state.occupied/state.capacity);
    box.dataset.level=state.places===0?"full":ratio>=.85?"high":ratio>=.6?"mid":"low";
    box.innerHTML=`<b>${state.places}</b><span>${state.places===0?"CDI complet":`place${state.places>1?"s":""} libre${state.places>1?"s":""}`}</span>
      <progress max="${state.capacity}" value="${state.occupied}" aria-label="${state.occupied} élèves sur ${state.capacity} places"></progress><small>${state.occupied} / ${state.capacity}</small>`;
  }

  // Planning du jour : frise horaire (ouvert, réservé, fermé) et repère de l’heure actuelle.
  const hm=n=>`${Math.floor(n/60)} h${n%60?String(n%60).padStart(2,"0"):""}`;
  function renderDay() {
    const box=$("#borne-day"), today=state.today;
    const items=[...(today?.hours??[]).map(row=>({...row,kind:"ouvert"})),...(today?.rows??[])];
    box.hidden=!display.show_planning || !state.activated || !items.length;
    if(box.hidden) return;
    const start=Math.min(...items.map(row=>row.start_min)), end=Math.max(...items.map(row=>row.end_min));
    const span=Math.max(60,end-start), pos=n=>((n-start)/span*100).toFixed(2);
    const upcoming=(today.rows??[]).find(row=>row.end_min>today.minute);
    const now=today.minute>=start&&today.minute<=end?`<i class="borne-day-now" data-at="${pos(today.minute)}"></i>`:"";
    box.innerHTML=`<div class="borne-day-head"><b>Aujourd’hui</b><span>${upcoming?`${upcoming.start_min<=today.minute?"En cours":"À venir"} : ${e(upcoming.title)} de ${hm(upcoming.start_min)} à ${hm(upcoming.end_min)}`:(today.hours?.length?`Ouvert ${today.hours.map(row=>`${hm(row.start_min)} – ${hm(row.end_min)}`).join(" · ")}`:"")}</span></div>
      <div class="borne-day-bar">${items.map(row=>`<i class="seg-${row.kind}" data-from="${pos(row.start_min)}" data-to="${pos(row.end_min)}" title="${e((row.title??"Ouvert")+" "+hm(row.start_min)+" – "+hm(row.end_min))}"></i>`).join("")}${now}</div>
      <div class="borne-day-scale"><span>${hm(start)}</span><span class="legend"><i class="seg-ouvert"></i>Ouvert<i class="seg-reservation"></i>Réservé<i class="seg-fermeture"></i>Fermé</span><span>${hm(end)}</span></div>`;
    // Positions appliquées en JavaScript (politique CSP : pas de style en ligne dans le HTML).
    box.querySelectorAll("[data-from]").forEach(node=>{ node.style.left=node.dataset.from+"%"; node.style.width=(node.dataset.to-node.dataset.from)+"%"; });
    box.querySelectorAll("[data-at]").forEach(node=>{ node.style.left=node.dataset.at+"%"; });
  }
  function renderRules() {
    const box=$("#borne-rules");
    box.hidden=!state.activated || !display.rules.length;
    box.innerHTML=display.rules.map(rule=>`<li>${e(rule)}</li>`).join("");
  }

  // Écran de repos : horloge, état du CDI, annonce et règles ; un toucher ou un scan réveille la borne.
  let idleTimer;
  function renderIdle() {
    $("#borne-idle").innerHTML=`<div class="borne-idle-box">
      <div class="borne-banner" id="idle-campaign" role="note" hidden></div>
      <time id="idle-time"></time><span class="borne-idle-date" id="idle-date"></span>
      <p class="borne-idle-state" id="idle-state"></p><p class="borne-idle-reason" id="idle-reason" hidden></p>
      <div class="borne-news" id="idle-news" hidden></div>
      <ul class="borne-rules" id="idle-rules"></ul>
      <p class="borne-idle-hint">${icon("scan")} ${touch()?"Touche l’écran ou scanne ta carte":"Scanne ta carte ou appuie sur une touche"}</p></div>`;
    applyTheme(); updateIdle();
  }
  // Mise à jour sans reconstruire l’écran : seuls les textes qui changent sont remplacés.
  function updateIdle() {
    const now=new Date(), set=(id,value)=>{ const node=$("#"+id); if(node && node.textContent!==value) node.textContent=value; };
    set("idle-time",clockFormat.format(now)); set("idle-date",dateFormat.format(now));
    set("idle-state",!state.open?"CDI fermé":state.places===0?"CDI complet":state.places!==null&&state.places!==undefined?`CDI ouvert · ${state.places} place${state.places>1?"s":""} libre${state.places>1?"s":""}`:"CDI ouvert");
    const status=$("#idle-state"); if(status) status.dataset.state=state.open&&state.places!==0?"open":"closed";
    const reason=$("#idle-reason"); if(reason) { const text=!state.open?state.reason||"":""; if(reason.textContent!==text) reason.textContent=text; reason.hidden=!text; }
    const news=$("#idle-news"); if(news) paintNews(news,shownNews());
    const rules=$("#idle-rules"), html=display.rules.map(rule=>`<li>${e(rule)}</li>`).join("");
    if(rules && rules.dataset.html!==html) { rules.dataset.html=html; rules.innerHTML=html; rules.hidden=!html; }
  }
  function sleep() {
    if(!state.activated || busy || input.value.trim() || (!display.idle_enabled && state.open)) return armIdle();
    renderIdle();
    $("#borne-idle").hidden=false;
    input.focus({preventScroll:true});
  }
  function armIdle() { clearTimeout(idleTimer); if(display.idle_enabled) idleTimer=setTimeout(sleep,display.idle_delay*1000); }
  // CDI fermé : l’écran de repos reste affiché (un scan de sortie reste possible et s’affiche par-dessus).
  function wake() { if(state.activated && !state.open) return; if(!$("#borne-idle").hidden) $("#borne-idle").hidden=true; armIdle(); }
  $("#borne-idle").addEventListener("pointerdown",event=>{ event.preventDefault(); wake(); input.focus({preventScroll:true}); });
  for(const type of ["pointerdown","keydown"]) root.addEventListener(type,wake,{passive:true});

  async function refresh() {
    if(refreshing) return;
    refreshing=true;
    try {
      const settings=await api("/borne/reglages");
      const wasHidden=form.hidden;
      const before=JSON.stringify(display);
      if(settings.display) display=settings.display;
      // Mode tactile ou clavier : pavé numérique, textes d’aide et choix du nom.
      root.classList.toggle("borne-notouch",!touch());
      $(".borne-keypad",activation).hidden=!touch();
      if(root.dataset.touch!==String(touch())) {
        root.dataset.touch=String(touch());
        $(".borne-activate-help",activation).innerHTML=`Un membre du personnel génère ce code dans <b>Espace personnel → Postes de borne → Code d’activation</b>${touch()?"":", puis le tape au clavier ou à la douchette, suivi de Entrée"}.`;
        $("#second-hour span:last-child").textContent=touch()?"Rester jusqu’à la deuxième heure":"Rester jusqu’à la deuxième heure (touche +)";
      }
      const wasClosed=state.activated && !state.open;
      state={activated:Boolean(settings.activated),open:Boolean(settings.open),reason:settings.reason??"",places:settings.places,capacity:settings.capacity,occupied:settings.occupied??0,today:settings.today??null};
      const isClosed=state.activated && !state.open;
      root.classList.toggle("is-closed",isClosed);
      if(isClosed && $("#borne-idle").hidden) { renderIdle(); $("#borne-idle").hidden=false; clearTimeout(idleTimer); }
      if(wasClosed && !isClosed) { $("#borne-idle").hidden=true; armIdle(); }
      form.hidden=!settings.activated;
      activation.hidden=Boolean(settings.activated);
      if(settings.activated) activation.reset();
      closed=!settings.open;
      $("#second-hour").hidden=!settings.open || !settings.second_hour;
      const helpMode=`${settings.name_search}|${touch()}`;
      if(nameSearchEnabled!==Boolean(settings.name_search) || root.dataset.help!==helpMode) {
        root.dataset.help=helpMode;
        nameSearchEnabled=Boolean(settings.name_search);
        $("#entry-label").textContent=nameSearchEnabled?"Carte CDI, nom ou prénom":"Carte CDI";
        input.placeholder=nameSearchEnabled?"Ex. Lina, Martin ou Lina 2nde 3":"Scanne ta carte";
        $("#borne-help").textContent=!nameSearchEnabled?"Scanne ta carte CDI pour entrer ou sortir."
          :touch()?"Scanne ta carte, ou tape ton nom puis sélectionne-le dans la liste.":"Scanne ta carte, ou tape ton nom puis valide avec Entrée.";
        syncMode();
      }
      if($("#second-hour").hidden) two.checked=false;
      const text=!settings.activated ? (settings.link_invalid ? "Ce lien de borne a été révoqué ou n’est plus valide. Demandez un nouveau lien au personnel du CDI." : "Ce poste doit être activé par le personnel du CDI.")
        : !settings.open ? settings.reason : settings.message || "";
      if($("#kiosk-state").textContent!==text) $("#kiosk-state").textContent=text;
      $("#kiosk-state").dataset.tone=!settings.activated||!settings.open?"warning":"info";
      const key=JSON.stringify(display.announcements);
      if(key!==newsKey){ newsKey=key; newsIndex=0; }
      renderPlaces(); renderNews(); renderDay(); renderRules(); applyTheme();
      if(!$("#borne-idle").hidden) updateIdle();
      if(before!==JSON.stringify(display)) armIdle();
      if (form.hidden) { form.reset(); }
      else if(wasHidden) input.focus({preventScroll:true});
    } catch {
      form.hidden=true;
      form.reset();
      activation.hidden=true;
      $("#kiosk-state").textContent="La borne est momentanément indisponible.";
    } finally {refreshing=false;}
  }
  async function checkIn(direction,data,name="") {
    if(busy || form.hidden) return;
    if(direction==="entree" && closed) { confirmScreen("error","CDI fermé",$("#kiosk-state").textContent); return; }
    busy=true;
    results.querySelectorAll("button").forEach(button=>button.disabled=true);
    try {
      const result=await api("/borne/"+direction,"POST",data);
      const out=(result.direction ?? direction)==="sortie";
      confirmScreen(out?"out":"in",
        out?(name?`Au revoir ${name}`:"Sortie enregistrée"):result.already?(name?`${name}, tu es déjà enregistré·e`:"Tu es déjà enregistré·e"):(name?`Bienvenue ${name}`:"Bienvenue au CDI"),
        out?"À bientôt !":"Présence enregistrée jusqu’à "+time(result.expires_at));
      form.reset();
      clearSearch();
    } catch(error) {
      confirmScreen("error","Passage non enregistré",error.message);
      show(error.message,"error");
      results.querySelectorAll("button").forEach(button=>button.disabled=false);
      // Carte refusée : le champ se vide pour le scan suivant (la même carte peut être rescannée aussitôt).
      if(data.code) { input.value=""; lastCard=""; syncMode(); }
    }
    finally {
      busy=false;
      card.classList.remove("is-scanning");
      refresh();
      input.focus({preventScroll:true});
    }
  }
  form.addEventListener("submit",event=>{
    event.preventDefault();
    const value=input.value.trim();
    if(nameSearchEnabled && value && !isCode(value)) {
      // Sans tactile : Entrée valide l’élève surligné (entrée, ou sortie s’il est déjà présent).
      if(!touch() && rows.length) { const row=rows[picked]??rows[0]; checkIn("auto",{ref:row.ref,two_hours:two.checked},row.label); }
      // Tactile : un seul résultat suffit (entrée, ou sortie si l’élève est déjà présent).
      else if(rows.length===1) checkIn("auto",{ref:rows[0].ref,two_hours:two.checked},rows[0].label);
      else show(rows.length?"Touche ton nom dans la liste.":touch()?"Tape ton nom puis touche-le dans la liste.":"Tape ton nom puis valide avec Entrée.","info");
      return;
    }
    if(!value) return;
    const card=cardCode(value);
    if(!card) { confirmScreen("error","Carte illisible","Scanne à nouveau ta carte."); input.value=""; syncMode(); return; }
    checkIn("auto",{code:card,two_hours:two.checked});
  });
  // Le champ reçoit toujours la saisie : à l’ouverture, au retour sur la page et après un toucher hors bouton.
  const focusInput=()=>{ if(!form.hidden && document.activeElement!==input && !document.activeElement?.matches?.("input,select,textarea")) input.focus({preventScroll:true}); };
  addEventListener("focus",focusInput);
  addEventListener("pageshow",focusInput);
  document.addEventListener("visibilitychange",()=>{ if(!document.hidden) focusInput(); });
  root.addEventListener("pointerup",event=>{ if(!event.target.closest("button,label,input,a")) setTimeout(focusInput,0); });
  setInterval(focusInput,2000);
  tick();
  setInterval(tick,10_000);
  refresh().then(focusInput);
  setInterval(refresh,5000);
  armIdle();
  kioskApp();
}

// Borne en application (PWA) : écran toujours allumé, reconnexion et mise à jour automatiques.
// L’installation passe par le menu du navigateur (aucun bouton sur la borne).
function kioskApp() {
  navigator.serviceWorker?.register(urlFor("/sw.js")).catch(()=>{});
  let lock=null;
  const keepAwake=async()=>{
    if(document.visibilityState!=="visible" || lock || !navigator.wakeLock) return;
    try { lock=await navigator.wakeLock.request("screen"); lock.addEventListener("release",()=>{lock=null;}); } catch { lock=null; }
  };
  keepAwake();
  document.addEventListener("visibilitychange",keepAwake);
  const banner=document.createElement("div");
  banner.className="offline-banner";
  banner.setAttribute("role","alert");
  banner.hidden=true;
  banner.innerHTML=`${icon("warning")}<span>Réseau indisponible · reconnexion automatique…</span>`;
  document.body.append(banner);
  const network=()=>{ banner.hidden=navigator.onLine; };
  addEventListener("online",()=>{ network(); keepAwake(); });
  addEventListener("offline",network);
  network();
  // Rechargement chaque nuit vers 4 h pour appliquer les mises à jour de l'application sans intervention.
  const next=new Date(); next.setHours(4,0,0,0);
  if(next<=new Date()) next.setDate(next.getDate()+1);
  setTimeout(()=>location.reload(),next-new Date());
}

function login(status) {
  const heading = status.setup ? "Configurer TiceCDI" : "Connexion à TiceCDI";
  app.innerHTML = `<div class="login-page">${header("login")}
    <main class="wrap login-layout" id="main">
    <section class="panel login-card">${box("lock")}<h1>${heading}</h1><p class="subtle">${status.setup ? "Créez le premier compte administrateur du CDI." : "Connectez-vous avec le compte fourni par votre administrateur."}</p>
    <form id="login-form" class="stack">
      ${status.setup && status.keyRequired ? '<label class="field"><span>Clé d’installation</span><input name="key" type="password" required autocomplete="off"><small>La clé est dans les journaux Docker ou dans le dossier privé de l’installation PHP.</small></label>' : ""}
      ${status.setup ? '<label class="field"><span>Nom d’affichage</span><input name="name" placeholder="Ex. Thomas Luc" maxlength="100" required autocomplete="name"></label>' : ""}
      <div id="password-step" class="stack">
      <label class="field"><span>Identifiant</span><input name="username" autocomplete="username" maxlength="80" required></label>
      <label class="field"><span>Mot de passe</span><input name="password" type="password" autocomplete="${status.setup ? "new-password" : "current-password"}" required maxlength="160" ${status.setup ? 'minlength="12"' : ""}>${status.setup ? "<small>12 caractères au minimum.</small>" : ""}</label>
      </div>
      ${status.setup ? "" : `<div id="mfa-step" class="mfa-step" hidden>${notice("Votre compte est protégé par la double authentification.", "", "shield")}
        <label class="field"><span>Code de vérification</span><input name="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="123 456"><small>Code à 6 chiffres de votre application, ou un code de secours (xxxx-xxxx).</small></label></div>`}
      ${status.setup && status.demoAllowed ? '<label class="check-line"><input name="demo" type="checkbox" checked> Ajouter des élèves fictifs pour essayer la borne</label>' : ""}
      <div id="login-error" aria-live="polite" hidden></div>
      <button class="btn primary" type="submit">${icon(status.setup ? "check" : "login")} ${status.setup ? "Créer mon compte" : "Se connecter"}</button>
      ${!status.setup && status.sso?.enabled ? `<div class="sso-divider"><span>ou</span></div><a class="btn secondary sso-button" id="sso-link" href="${urlFor("/api/auth/sso/start")}">${icon("shield")} Se connecter avec ${e(status.sso.label)}</a>` : ""}
    </form></section>
    <p class="login-planning" id="login-planning" hidden><a href="${urlFor("/planning-ecran")}">${icon("calendar")} Voir le planning du CDI</a></p></main>${footer}</div>`;
  if (!status.setup) api("/notice").then(data=>{ if($("#login-planning")) $("#login-planning").hidden=!data.public_planning; }).catch(()=>{});
  const params = new URLSearchParams(location.search);
  const intro = params.get("sso") === "echec" ? ["La connexion par l’ENT a échoué ou aucun compte TiceCDI ne correspond à votre identifiant. Contactez l’administrateur du CDI.", "error"]
    : params.has("expire") ? ["Votre session a expiré. Reconnectez-vous.", ""] : null;
  if (intro) { $("#login-error").innerHTML = notice(...intro); $("#login-error").hidden = false; }
  const challenge = !status.setup && params.get("etape") === "code";
  if (challenge) {
    // Retour de l’ENT : seul le code de double authentification reste à saisir.
    $("#password-step").remove();
    $("#sso-link")?.remove();
    $("#mfa-step").hidden = false;
    $("#login-form [name=code]").required = true;
    $("#login-form [type=submit]").innerHTML = icon("check") + " Vérifier";
  }
  $("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    data.demo = Boolean(form.elements.demo?.checked);
    const submit = $("[type=submit]", form);
    const target = $("#login-error");
    submit.disabled = true;
    target.hidden = true;
    try {
      const result = await api("/auth/" + (challenge ? "challenge" : status.setup ? "setup" : "login"), "POST", challenge ? { code:data.code } : data);
      if (result.mfa) {
        // Deuxième étape : code de l’application d’authentification ou code de secours.
        $("#mfa-step", form).hidden = false;
        $("#password-step", form).hidden = true;
        const code = form.elements.code;
        code.required = true;
        code.focus();
        submit.innerHTML = icon("check") + " Vérifier";
        submit.disabled = false;
        return;
      }
      location.assign(urlFor("/gestion"));
    }
    catch (error) {
      target.innerHTML = notice(error.message, "error"); target.hidden = false; submit.disabled = false;
      if (error.status === 401 && form.elements.code && !$("#mfa-step", form).hidden) { form.elements.code.value = ""; form.elements.code.focus(); }
      if (challenge && /expiré/.test(error.message)) setTimeout(() => location.assign(urlFor("/connexion")), 2500);
    }
  });
}

// Droits par rubrique : [libellé, droit « consulter », droit « gérer », précision].
// Rubriques : [libellé, droit « consulter », droit « gérer », aide, droit « exporter »].
const rightAreas = [
  ["Présences", "presence", "sorties", "Gérer : prolonger et enregistrer les sorties"],
  ["Planning du CDI", "planning_voir", "planning", "Gérer : créer, déplacer et supprimer des créneaux", "export_planning"],
  ["Fiches d’appel", "seances_voir", "arrivees", "Gérer : faire l’appel et pointer une classe ou un groupe", "export_appel"],
  ["Exclusions", "exclusions_voir", "exclusions", "Gérer : exclure un élève et lever une exclusion"],
  ["Élèves, profs et personnels", "eleves_voir", "eleves", "Gérer : ajouter, modifier et retirer des fiches"],
  ["Classes", "classes_voir", "classes", "Gérer : créer, renommer et supprimer des classes"],
  ["Groupes hors classe", "groupes_voir", "groupes", "Gérer : composer et archiver des groupes"],
  ["Dossiers individuels", "dossiers_voir", "donnees", "Gérer : rectifier l’identité et la classe d’un élève", "export_dossiers"],
  ["Réglages et horaires de la borne", "reglages_voir", "reglages", "Gérer : ouverture, capacité, message et horaires"],
  ["Statistiques", "statistiques", null, "", "export_statistiques"],
  ["Journal des modifications", "journal", null, ""],
  ["Comptes du personnel", "comptes_voir", "comptes", "Gérer : créer, modifier et supprimer des comptes (dans la limite de ses propres droits)"],
];
const rightActions = [
  ["import", "Importer des élèves, profs et personnels (CSV, Pronote, SIECLE, STS-Web)"], ["badges", "Imprimer les cartes codes-barres"], ["borne", "Activer des postes de borne"],
  ["effacer", "Effacer un dossier individuel sur demande validée"],
  ["sauvegarde", "Créer et télécharger les sauvegardes chiffrées"], ["restaurer", "Restaurer une sauvegarde"],
];
const rightNames = Object.fromEntries([
  ...rightAreas.flatMap(([label, view, manage, , exportKey]) => [[view, label + (manage ? " (consulter)" : "")], ...(manage ? [[manage, label + " (gérer)"]] : []), ...(exportKey ? [[exportKey, label + " (exporter)"]] : [])]),
  ...rightActions,
]);
// Résumé lisible : une rubrique gérée n’affiche pas aussi « consulter ».
function rightsSummary(rights) {
  const areas = rightAreas.map(([label, view, manage, , exportKey]) => {
    const level = rights.includes(manage) ? label + " · gérer" : rights.includes(view) ? label + (manage ? " · consulter" : "") : "";
    return level && exportKey && rights.includes(exportKey) ? level + " + export" : level;
  }).filter(Boolean);
  return [...areas, ...rightActions.filter(([key]) => rights.includes(key)).map(([, label]) => label)].join(", ");
}
// Menu de gestion : [clé, titre de la page, icône, droits, groupe, libellé court du menu].
const tabs = [
  ["direct", "Tableau de bord en direct", "pulse", ["presence", "sorties", "arrivees"], "jour", "En direct"],
  ["presences", "Présences", "users", ["presence", "sorties", "arrivees"], "jour"],
  ["planning", "Planning du CDI", "calendar", ["planning","planning_voir"], "jour", "Planning"],
  ["seances", "Fiches d’appel", "check", ["arrivees","seances_voir"], "jour"],
  ["exclusions", "Exclusions", "ban", ["exclusions","exclusions_voir"], "jour"],
  ["statistiques", "Statistiques", "chart", ["statistiques"], "jour"],
  ["eleves", "Élèves", "user", ["eleves","eleves_voir"], "eleves"],
  ["personnels", "Profs et personnels", "users", ["eleves","eleves_voir"], "eleves", "Profs et personnels"],
  ["classes", "Classes", "grid", ["classes","classes_voir"], "eleves"],
  ["groupes", "Groupes hors classe", "users", ["groupes","groupes_voir"], "eleves", "Groupes"],
  ["import", "Importer", "upload", ["import"], "eleves", "Importer"],
  ["badges", "Codes-barres", "scan", ["badges"], "eleves"],
  ["dossiers", "Dossiers individuels", "users", ["dossiers_voir","donnees"], "eleves", "Dossiers"],
  ["corbeille", "Corbeille", "trash", ["eleves","groupes"], "eleves"],
  ["borne-poste", "Activation de la borne", "scan", ["borne"], "borne", "Postes de borne"],
  ["reglages", "Réglages de la borne", "settings", ["reglages","reglages_voir"], "borne", "Réglages et horaires"],
  ["comptes", "Comptes et droits", "lock", ["comptes","comptes_voir"], "admin", "Comptes"],
  ["connexion", "Connexion et sécurité", "shield", ["admin"], "admin", "Connexion"],
  ["annees", "Années scolaires", "calendar", ["admin"], "admin"],
  ["journal", "Journal des modifications", "chart", ["journal"], "admin", "Journal"],
  ["sauvegarde", "Sauvegarde et restauration", "download", ["sauvegarde","restaurer"], "admin", "Sauvegardes"],
  ["reinitialisation", "Réinitialiser les données", "trash", ["admin"], "admin", "Réinitialiser"],
  ["confidentialite", "Établissement et données personnelles", "info", ["admin"], "admin", "Données personnelles"],
  ["securite", "Sécurité du compte", "shield", ["self"], "compte", "Sécurité du compte"],
];
const tabGroups = { jour:"Au quotidien", eleves:"Élèves et classes", borne:"Borne", admin:"Administration", compte:"Mon compte" };
const menuKey = "ticecdi-menu";
function menuState() { try { return JSON.parse(localStorage.getItem(menuKey)) || {}; } catch { return {}; } }
function saveMenuState(state) { try { localStorage.setItem(menuKey, JSON.stringify(state)); } catch { /* navigateur sans stockage */ } }
let me, view, records = [], rightGroups = [], classes = [], activeFilters = { q:"", class:"", archived:"" }, toastTimer, refreshTimer, rosterVersion = 0;
const can = (right) => right === "self" || (right === "admin" ? me.admin : me.rights.includes(right));
const gestion = (resource, method, body) => api("/gestion/" + resource, method, body);
const rowAction = (text, glyph, action, id, mode = "secondary tiny") => button(text, glyph, `data-action="${action}" data-id="${e(id)}"`, mode);
const classOptions = () => classes.map((row) => `<option value="${e(row.id)}" ${row.id === activeFilters.class ? "selected" : ""}>${e(row.name)}</option>`).join("");
const empty = (title, message, symbol = "users") => `<div class="empty">${box(symbol)}<strong>${title}</strong><p>${message}</p></div>`;
const table = (heads, rows) => `<div class="scroll-table"><table><thead><tr>${heads.map((head) => `<th scope="col">${head}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const identity = (row) => `<strong>${fullName(row)}</strong>`;
const filter = (kind = "all") => `<form class="filter-form" id="filters" role="search">
    ${kind === "all" ? `<label class="with-icon">${icon("search")}<input class="input" type="search" name="q" aria-label="Rechercher un élève" placeholder="Rechercher un élève" value="${e(activeFilters.q)}"></label>` : ""}
    <label><select class="input" name="class" aria-label="Filtrer par classe"><option value="">Toutes les classes</option>${classOptions()}</select></label>
    ${view === "eleves" && can("eleves") ? `<label class="check-line"><input type="checkbox" name="archived" ${activeFilters.archived ? "checked" : ""}> Fiches retirées</label>` : ""}</form>`;
function toast(message, tone = "success") {
  const target = $("#toast");
  clearTimeout(toastTimer);
  target.innerHTML = notice(message, tone);
  target.hidden = false;
  toastTimer = setTimeout(() => { target.hidden = true; }, 4700);
}
function section(title, desc, actions = "") {
  return `<nav class="crumb" aria-label="Fil d’Ariane"><span>TiceCDI</span>${icon("chevron")}<span>${title}</span></nav>
  <div class="page-head"><div><h1>${title}</h1><p>${desc}</p></div><div class="head-actions">${actions}</div></div>`;
}
function adminShell(user, selected) {
  me = user;
  // Double authentification exigée par l’établissement : seule la page « Sécurité du compte » reste accessible.
  const visible = tabs.filter((tab) => (user.mfa_missing ? tab[0] === "securite" : tab[3].some(can)));
  const selectedTab = visible.find((entry) => entry[0] === selected) ?? visible[0];
  if (!selectedTab) { login({ setup:false }); return; }
  view = selectedTab[0];
  if (routePath() !== "/gestion/" + view) history.replaceState(null, "", urlFor("/gestion/" + view));
  app.innerHTML = `<div class="admin-bg">${header("admin",can("borne"))}<div class="wrap admin-shell">
    <aside class="sidebar"><p class="sidebar-title">Espace de gestion</p><nav aria-label="Administration du CDI">
      ${menu(visible)}
    </nav><p class="user-info">${icon("user")}${e(me.name)}</p></aside>
    <main class="admin-main" id="main" tabindex="-1">${loader()}</main>
    <dialog class="dialog" id="dialog" aria-labelledby="dialog-title"></dialog><div role="status" class="toast" id="toast" hidden></div>
    </div></div>`;
  $(".side-link[aria-current]")?.scrollIntoView({ block:"nearest", inline:"center" });
  for (const toggle of $$(".side-toggle")) toggle.addEventListener("click", () => {
    const group = toggle.closest(".side-group");
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    group.classList.toggle("collapsed", !open);
    const state = menuState();
    state[group.dataset.group] = open;
    saveMenuState(state);
  });
  $("#logout").addEventListener("click", async () => {
    try { await api("/auth/logout", "POST"); location.assign(urlFor("/connexion")); }
    catch (error) { toast(error.message, "error"); }
  });
  $("#main").addEventListener("click", actionHandler);
  if ($("#notif-button")) startNotifications($("#notif-button"), $("#notif-panel"), { toast });
  // Navigation dans l’espace de gestion sans recharger la page : seul le contenu change.
  $(".sidebar nav").addEventListener("click", (event) => {
    const link = event.target.closest("a.side-link");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const key = new URL(link.href).pathname.split("/").filter(Boolean).at(-1);
    if (!visible.some((tab) => tab[0] === key)) return;
    event.preventDefault();
    go(key, true);
  });
  addEventListener("popstate", () => {
    const key = routePath().split("/")[2];
    if (visible.some((tab) => tab[0] === key) && key !== view) go(key, false);
  });
  showPage().then(() => { if (me.admin && !me.mfa_missing) securityAlerts($("#main")); });
}
let rendering = false, pendingRender = false;
// Affiche la page demandée ; un écran de chargement n’apparaît que si l’attente se prolonge (voir .page-loader).
async function showPage() {
  if (rendering) { pendingRender = true; return; }
  rendering = true;
  document.body.classList.add("is-navigating");
  try { await render(); }
  catch (error) { pageError(error); }
  finally {
    rendering = false;
    document.body.classList.remove("is-navigating");
    if (pendingRender) { pendingRender = false; showPage(); }
  }
}
function go(key, push) {
  if (key === view && push) return;
  view = key;
  if (push) history.pushState(null, "", urlFor("/gestion/" + key));
  for (const link of $$(".side-link")) {
    const current = new URL(link.href).pathname.split("/").filter(Boolean).at(-1) === key;
    if (current) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    if (current) link.closest(".side-group")?.classList.remove("collapsed");
  }
  $("#dialog")?.open && $("#dialog").close();
  $("#main").innerHTML = loader();
  $("#main").focus({ preventScroll:true });
  scrollTo({ top:0 });
  showPage();
}

// Sections repliables ; la section de la page ouverte est toujours dépliée, les autres gardent le dernier choix.
function menu(visible) {
  const state = menuState();
  return Object.entries(tabGroups).map(([group, label]) => {
    const items = visible.filter((tab) => tab[4] === group);
    if (!items.length) return "";
    const open = items.some((tab) => tab[0] === view) || state[group] !== false;
    const link = ([key, title, glyph, , , short]) => `<a class="side-link" href="${urlFor("/gestion/" + key)}" ${key === view ? 'aria-current="page"' : ""} title="${e(title)}">${icon(glyph)}<span>${e(short ?? title)}</span></a>`;
    if (visible.length <= 6) return items.map(link).join("");
    return `<div class="side-group ${open ? "" : "collapsed"}" data-group="${group}">
      <button type="button" class="side-toggle" aria-expanded="${open}" aria-controls="menu-${group}">${e(label)}${icon("chevron")}</button>
      <div class="side-items" id="menu-${group}">${items.map(link).join("")}</div></div>`;
  }).join("");
}
// Consultation seule : boutons d’édition retirés, champs désactivés, mention « Consultation » dans l’en-tête.
function readOnlyPill() { return `<span class="pill read-only-pill">${icon("info")} Consultation seule</span>`; }
function lockPage(target, remove, disable = "") {
  target.querySelectorAll(remove).forEach((node) => node.remove());
  if (disable) target.querySelectorAll(disable).forEach((node) => { node.disabled = true; });
  const actions = target.querySelector(".head-actions");
  if (actions && !actions.querySelector(".read-only-pill")) actions.insertAdjacentHTML("afterbegin", readOnlyPill());
}
function pageError(error) {
  if (error.status === 401) location.assign(urlFor("/connexion?expire=1"));
  else $("#main").innerHTML = `<div class="panel panel-body">${notice(error.message, "error")}</div>`;
}
async function render() {
  clearInterval(refreshTimer);
  clearTimeout(presenceExpiryTimer);
  clearTimeout(filterDebounce);
  if (["presences", "eleves", "classes", "badges"].includes(view)) classes = (await gestion(view === "badges" ? "classes?personnels=1" : "classes")).rows;
  if (view === "direct") {
    await renderLive($("#main"), { section, button, canArrive:can("arrivees"), canPlan:can("planning"), canSeePlanning:can("planning")||can("planning_voir"),
      openArrival:(done) => manualArrival({ dialogForm, toast, done }), setTimer:(timer) => { refreshTimer = timer; } });
  } else if (view === "presences") {
    $("#main").innerHTML = section("Présences au CDI", "Consultez les élèves présents et leur heure de départ prévue.", button("Actualiser", "refresh", 'data-action="refresh"') + (can("arrivees") ? button("Ajouter un élève","plus",'data-action="manual-arrival"') + button("Arrivée groupée","users",'data-action="class-arrival"',"primary") : ""))
      + '<div id="metrics" class="metrics"></div><section class="panel table-panel"><div class="table-top"><h2>Élèves présents</h2>'
      + filter() + '</div><div id="roster"></div></section>';
    bindFilters(renderPresence);
    await fetchPresence();
    refreshTimer = setInterval(refreshPresence, 10_000);
  } else if (view === "eleves") {
    $("#main").innerHTML = section("Élèves", "Consultez les fiches élèves et modifiez leur affectation.", can("eleves") ? button("Ajouter un élève", "plus", 'data-action="student-new"', "primary") : readOnlyPill())
      + '<section class="panel table-panel" id="students-panel"><div class="table-top"><h2>Annuaire des élèves</h2>' + filter() + '</div><div id="bulk-slot"></div><div id="roster"></div></section>';
    // Sélection multiple : changer de classe, retirer, réactiver ou mettre à la corbeille plusieurs fiches.
    studentSelection = can("eleves") ? bindSelection($("#students-panel"), studentBulk, ["élève", "élèves"]) : null;
    bindFilters(fetchStudents);
    await fetchStudents();
  } else if (view === "personnels") {
    await renderStaff($("#main"), { section, can, confirmDialog, toast, dialogForm, readOnlyPill });
  } else if (view === "classes") {
    const manage = can("classes");
    $("#main").innerHTML = section("Classes", "Créez les classes et retrouvez les effectifs associés.", manage ? button("Créer une classe", "plus", 'data-action="class-new"', "primary") : readOnlyPill())
      + `<section class="panel table-panel" id="classes-panel"><div class="table-top"><h2>Classes enregistrées</h2>${pill(classes.length + " classe" + (classes.length !== 1 ? "s" : ""))}</div>`
      + (manage ? bulkBar([["supprimer", "Supprimer", "trash", "danger"]]) : "")
      + (classes.length ? table([...(manage ? [selectHead()] : []), "Classe", "Élèves", ...(manage ? ["Actions"] : [])], classes.map((row) =>
          `<tr>${manage ? selectCell(row.id, row.name) : ""}<td><strong>${e(row.name)}</strong></td><td>${row.total}</td>${manage ? `<td><div class="button-row">${rowAction("Modifier","edit","class-edit",row.id)}${rowAction("Supprimer","trash","class-delete",row.id,"danger tiny")}</div></td>` : ""}</tr>`))
        : empty("Aucune classe", "Créez une classe ou importez un fichier élèves.", "grid")) + "</section>";
    if (manage) bindSelection($("#classes-panel"), (action, ids) => {
      const chosen = classes.filter((row) => ids.includes(row.id)), pupils = chosen.reduce((total, row) => total + row.total, 0);
      const others = classes.filter((row) => !ids.includes(row.id));
      runBulk({ dialogForm }, { title:"Supprimer les classes", action:"Supprimer",
        text:`${chosen.length} classe${chosen.length > 1 ? "s" : ""} : ${chosen.map((row) => row.name).join(", ")}.`,
        extra:pupils ? `<label class="field"><span>Déplacer leurs ${pupils} élève${pupils > 1 ? "s" : ""} vers</span><select name="move_to" required><option value="">Choisir une classe</option>
          ${others.map((row) => `<option value="${e(row.id)}">${e(row.name)}</option>`).join("")}</select><small>Les fiches retirées suivent aussi. Les créneaux du planning de ces classes perdent leur classe.</small></label>`
          : `<p class="subtle">Aucun élève actif. Les éventuelles fiches retirées seront rangées dans la classe « Anciens élèves ».</p>`,
        body:{ target:"classes", action, ids }, refresh:render });
    }, ["classe", "classes"])?.sync();
  } else if (view === "import") {
    await renderImport($("#main"), { section, toast, confirmDialog });
  } else if (view === "corbeille") {
    await renderTrash($("#main"), { section, toast, confirmDialog, dialogForm });
  } else if (view === "planning") {
    const noticeSettings=await api("/notice");
    await renderPlanning($("#main"),{section,dialogForm,confirmDialog,toast,showScreenLink:noticeSettings.public_planning, canExport:can("export_planning"), readOnly:!can("planning"),
      openClassArrival:can("arrivees") ? (classes,options)=>startCall(classes,dialogForm,options) : null});
  } else if (view === "seances") {
    await renderSessions($("#main"),{section,dialogForm,toast,canExport:can("export_appel"),canEdit:can("arrivees")});
    if (!can("arrivees")) lockPage($("#main"), "#new-call,#keep-at-cdi,#finish-call", ".call-status");
  } else if (view === "groupes") {
    await renderGroups($("#main"),{section,dialogForm,toast,canEdit:can("groupes")});
    if (!can("groupes")) lockPage($("#main"), "#new-group,[data-group]");
  } else if (view === "securite") {
    await renderSecurity($("#main"),{section,toast,me});
  } else if (view === "connexion") {
    await renderConnection($("#main"),{section,toast});
  } else if (view === "journal") {
    await renderJournal($("#main"),{section,toast});
  } else if (view === "sauvegarde") {
    await renderBackup($("#main"),{section,toast,confirmDialog,canExport:can("sauvegarde"),canRestore:can("restaurer")});
  } else if (view === "reinitialisation") {
    await renderReset($("#main"), { section, toast, canBackup:can("sauvegarde") });
  } else if (view === "annees") {
    await renderYears($("#main"),{section,toast,confirmDialog,readCsv});
  } else if (view === "statistiques") {
    await renderStatistics($("#main"),{section,toast,canExport:can("export_statistiques")});
  } else if (view==="confidentialite") {
    await renderPrivacy($("#main"),{section,toast,confirmDialog});
  } else if (view==="dossiers") {
    await renderDossier($("#main"),{section,toast,dialogForm,canExport:can("export_dossiers"),canRectify:can("donnees"),canErase:can("effacer"),readOnlyPill});
  } else if (view==="borne-poste") {
    await renderDevices($("#main"),{section,toast,me,confirmDialog});
  } else if (view === "reglages") {
    await renderKioskSettings();
    await openingForm($("#main"),toast);
    if (!can("reglages")) lockPage($("#main"), "form [type=submit],[data-hours],.opening-form button", "form input,form select,form textarea");
  } else if (view === "badges") {
    await renderLabels($("#main"), { section, toast, classes });
  } else if (view === "exclusions") {
    const list = await gestion("exclusions");
    records = list.rows;
    const active = (row) => !row.revoked_at && row.until_day >= list.today;
    $("#main").innerHTML = section("Exclusions", "Consultez les motifs et les dates de fin. Une exclusion active empêche le pointage à la borne.", can("exclusions") ? button("Ajouter une exclusion", "plus", 'data-action="exclude-new"', "primary") : readOnlyPill())
      + `<section class="panel table-panel"><div class="table-top"><h2>Registre des exclusions</h2>${pill(records.filter(active).length + " en cours")}</div>`
      + (records.length ? table(["Élève", "Motif", "Jusqu’au", "État", "Actions"], records.map((row) =>
        `<tr><td>${identity(row)}<small>${e(row.class_name)}</small></td><td class="multiline">${e(row.reason)}<small>Par ${e(row.author)} · ${day(row.created_at)}</small></td><td>${day(row.until_day)}</td>
        <td>${active(row) ? pill("En cours","red") : pill(row.revoked_at ? "Levée" : "Terminée","gray")}</td><td>${active(row) && can("exclusions") ? rowAction("Lever","check","exclude-lift",row.id) : "—"}</td></tr>`))
        : empty("Aucune exclusion enregistrée", "Les exclusions du CDI apparaîtront ici.", "ban")) + "</section>";
  } else if (view === "comptes") {
    const [accounts, groups] = await Promise.all([gestion("comptes"), gestion("groupes-droits")]);
    records = accounts.rows;
    rightGroups = groups.rows;
    const groupName = (row) => rightGroups.find((group) => group.id === row.group_id)?.name;
    const groupEditable = (group) => me.admin || (can("comptes") && group.rights.every(can));
    $("#main").innerHTML = section("Comptes et droits", "Attribuez les accès au personnel du CDI, à la vie scolaire et aux autres services.", can("comptes") ? button("Créer un compte", "plus", 'data-action="account-new"', "primary") : readOnlyPill())
      + '<section class="panel table-panel"><div class="table-top"><h2>Comptes du personnel</h2></div>'
      + table(["Compte", "Accès", "Double authentification", "Actions"], records.map((row) => {
        const editable = me.admin || (can("comptes") && !row.admin && row.id !== me.id && row.rights.every(can));
        const group = !row.admin && groupName(row);
        return `<tr><td><strong>${e(row.name)}</strong><small>${e(row.username)}${row.id === me.id ? " · Votre compte" : ""}</small></td>
          <td class="multiline">${row.admin ? pill("Administrateur") : group ? `${pill(group)}<small>Droits du groupe</small>` : e(rightsSummary(row.rights))}</td>
          <td>${row.mfa ? pill("Activée","green") : pill("Non","gray")}</td>
          <td>${editable ? `<div class="button-row">${rowAction("Modifier","edit","account-edit",row.id)}${me.admin && row.mfa && row.id !== me.id ? rowAction("Réinitialiser la 2FA","refresh","account-mfa-reset",row.id) : ""}${row.id !== me.id ? rowAction("Supprimer","trash","account-delete",row.id,"danger tiny") : ""}</div>` : "—"}</td></tr>`;
      })) + "</section>"
      + `<section class="panel table-panel"><div class="table-top"><h2>Groupes de droits</h2>${can("comptes") ? button("Nouveau groupe", "plus", 'data-action="right-group-new"') : ""}</div>
        <p class="subtle table-note">Les comptes d’un groupe suivent ses droits : modifier le groupe change aussitôt les accès de tous ses membres.</p>`
      + (rightGroups.length ? table(["Groupe", "Droits", "Comptes", "Actions"], rightGroups.map((group) => `<tr><td><strong>${e(group.name)}</strong></td>
          <td class="multiline">${e(rightsSummary(group.rights))}</td><td>${pill(group.members + (group.members > 1 ? " comptes" : " compte"), group.members ? "" : "gray")}</td>
          <td>${groupEditable(group) ? `<div class="button-row">${rowAction("Modifier","edit","right-group-edit",group.id)}${rowAction("Supprimer","trash","right-group-delete",group.id,"danger tiny")}</div>` : "—"}</td></tr>`))
        : empty("Aucun groupe de droits", "Créez un groupe pour donner les mêmes accès à plusieurs comptes.", "lock")) + "</section>";
  }
}

let filterDebounce;
function bindFilters(update) {
  const form = $("#filters");
  const apply = () => {
    activeFilters = { q:form.elements.q?.value ?? "", class:form.elements.class.value, archived:form.elements.archived?.checked ? "1" : "" };
    Promise.resolve(update()).catch((error) => toast(error.message, "error"));
  };
  form.addEventListener("submit", (event) => { event.preventDefault(); clearTimeout(filterDebounce); apply(); });
  form.elements.class.addEventListener("change", () => { clearTimeout(filterDebounce); apply(); });
  form.elements.archived?.addEventListener("change", apply);
  form.elements.q?.addEventListener("input", () => { clearTimeout(filterDebounce); filterDebounce = setTimeout(apply, 185); });
}
let presenceNow = Date.now(), places=null, capacity=null, presenceExpiryTimer;
function refreshPresence() {
  // Actualisation automatique : ne compte pas comme une activité pour la déconnexion après inactivité.
  fetchPresence(true).catch(error => { if (error.status === 401) pageError(error); else toast(error.message, "error"); });
}
async function fetchPresence(background = false) {
  const version = ++rosterVersion;
  const result = await api("/gestion/presences", "GET", undefined, { background });
  if (version !== rosterVersion) return;
  records = result.rows;
  presenceNow = result.now;
  places=result.places;
  capacity=result.capacity;
  clearTimeout(presenceExpiryTimer);
  const nextExpiry = records[0]?.expires_at - presenceNow;
  if (nextExpiry > 0 && nextExpiry < 10_000) presenceExpiryTimer = setTimeout(refreshPresence, nextExpiry);
  renderPresence();
}
function renderPresence() {
  const roster = $("#roster");
  if (!roster) return;
  const query = activeFilters.q.trim().normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().split(/\s+/).filter(Boolean);
  const group = classes.find((row) => row.id === activeFilters.class)?.name;
  const visible = records.filter((row) => {
    const name = (row.first_name + " " + row.last_name).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
    return (!group || group === row.class_name) && query.every((word) => name.includes(word));
  });
  const metrics = [
    ["users",records.length,"Élèves présents"], ["clock",records.filter((row) => row.expires_at - presenceNow <= 15 * 60_000).length,"Départs dans les 15 min"],
    ["grid",capacity===null ? new Set(records.map(row=>row.class_name)).size : places,capacity===null ? "Classes représentées" : "Places disponibles sur "+capacity],
  ];
  $("#metrics").innerHTML = metrics.map(([glyph, value, title]) => `<div class="metric">${box(glyph)}<div><b>${value}</b><span>${title}</span></div></div>`).join("");
  const actions = can("sorties") || can("exclusions") || can("arrivees");
  const editReasons = can("sorties") || can("arrivees");
  roster.innerHTML = visible.length ? table(["Élève","Classe","Arrivée","Départ prévu","Motif",...(actions ? ["Actions"] : [])], visible.map((row) =>
    `<tr><td>${identity(row)}</td><td>${pill(row.class_name,"gray")}</td><td>${time(row.starts_at)}${row.source === "classe" ? "<small>En classe</small>" : row.source === "groupe" ? "<small>En groupe</small>" : ""}</td>
    <td>${pill(time(row.expires_at),row.expires_at - presenceNow <= 15 * 60_000 ? "gray" : "green")}</td>
    <td>${editReasons ? `<button type="button" class="reason-chip ${row.reason ? "" : "is-empty"}" data-action="visit-reason" data-id="${e(row.id)}" title="Modifier le motif">${row.reason ? e(row.reason) : "Ajouter"}</button>` : row.reason ? e(row.reason) : "—"}</td>
    ${actions ? `<td><div class="button-row">${can("sorties") ? rowAction("Prolonger","clock","visit-extend",row.id) + rowAction("Sortie","logout","visit-close",row.id) : ""}${can("exclusions") ? rowAction("Exclure","ban","exclude-visit",row.id,"danger tiny") : ""}</div></td>` : ""}</tr>`))
    : empty(records.length ? "Aucun résultat" : "Aucun élève présent", records.length ? "Modifiez la recherche ou le filtre de classe." : "Les élèves apparaissent ici dès leur passage à la borne.");
}
let studentSelection = null;
async function fetchStudents() {
  const version = ++rosterVersion;
  const result = await gestion("eleves/recherche","POST",activeFilters);
  if (version !== rosterVersion) return;
  records = result.rows;
  // Les codes CDI ne sont pas renvoyés par l’annuaire : ils restent réservés à la planche des codes-barres.
  const editable = can("eleves");
  if (editable) $("#bulk-slot").innerHTML = bulkBar(activeFilters.archived
    ? [["reactiver", "Réactiver", "check"], ["supprimer", "Supprimer", "trash", "danger"]]
    : [["classe", "Changer de classe", "grid"], ["retirer", "Retirer de la borne", "ban"], ["supprimer", "Supprimer", "trash", "danger"]]);
  $("#roster").innerHTML = records.length ? table([...(editable ? [selectHead()] : []),"Élève","Classe",...(editable ? ["Actions"] : [])], records.map((row) =>
    `<tr>${editable ? selectCell(row.id, row.first_name + " " + row.last_name) : ""}<td>${identity(row)}</td><td>${pill(row.class_name,"gray")}</td>
    ${editable ? `<td><div class="button-row">${rowAction("Modifier","edit","student-edit",row.id)}${activeFilters.archived ? rowAction("Réactiver","check","student-restore",row.id) : rowAction("Retirer","ban","student-delete",row.id,"danger tiny")}</div></td>` : ""}</tr>`))
    : empty("Aucun élève trouvé","Ajoutez un élève ou modifiez les filtres.", "user");
  studentSelection?.sync();
}
// Actions groupées sur les élèves cochés.
function studentBulk(action, ids) {
  const n = ids.length, s = n > 1 ? "s" : "";
  const body = { target:"eleves", action, ids };
  if (action === "classe") runBulk({ dialogForm }, { title:"Changer de classe", action:"Déplacer", danger:false, body, refresh:fetchStudents,
    text:`${n} élève${s} sélectionné${s}.`, extra:`<label class="field"><span>Nouvelle classe</span><select name="class_id" required><option value="">Choisir une classe</option>${classOptions()}</select></label>` });
  if (action === "retirer") runBulk({ dialogForm }, { title:"Retirer de la borne", action:"Retirer", body, refresh:fetchStudents,
    text:`${n} élève${s} ne pourr${n > 1 ? "ont" : "a"} plus pointer à la borne. Les fiches restent dans « Fiches retirées » et peuvent être réactivées.` });
  if (action === "reactiver") runBulk({ dialogForm }, { title:"Réactiver les fiches", action:"Réactiver", danger:false, body, refresh:fetchStudents,
    text:`${n} élève${s} pourr${n > 1 ? "ont" : "a"} à nouveau utiliser leur carte CDI.` });
  if (action === "supprimer") runBulk({ dialogForm }, { title:"Supprimer les élèves", action:"Mettre à la corbeille", body, refresh:fetchStudents,
    text:`${n} élève${s} ${n > 1 ? "vont" : "va"} dans la corbeille : ${n > 1 ? "ils restent restaurables" : "il reste restaurable"} pendant 30 jours, puis ${n > 1 ? "seront supprimés" : "sera supprimé"} définitivement.` });
}
// Affichage de la borne : places, annonces colorées, planning du jour, règles, écran de repos, animation et thème.
const tones = [["info","Information (bleu)"],["succes","Bonne nouvelle (vert)"],["attention","Attention (orange)"],["alerte","Important (rouge)"],["evenement","Événement (violet)"]];
const announceRow = (item = { text:"", tone:"info" }) => `<div class="announce-row">
  <input class="input" name="announce-text" maxlength="160" value="${e(item.text)}" placeholder="Ex. Nouveaux mangas au rayon BD" aria-label="Texte de l’annonce">
  <select class="input" name="announce-tone" aria-label="Couleur de l’annonce">${tones.map(([value,label]) => `<option value="${value}" ${item.tone===value?"selected":""}>${label}</option>`).join("")}</select>
  ${button("Retirer","trash",'data-remove-announce',"secondary tiny")}</div>`;
// Choix de la couleur de la borne : couleurs simples puis journées de campagne.
const colorChoice = (value, label, detail, palette, current, symbol = "") => `<label class="color-choice">
  <input type="radio" name="color" value="${value}" ${current===value?"checked":""}><span class="borne-swatch borne-color-${palette}" aria-hidden="true">${symbol?borneSymbol(symbol,palette==="arc-en-ciel"?"":palette):""}</span>
  <span><b>${e(label)}</b>${detail?`<small>${e(detail)}</small>`:""}</span></label>`;
function displayPanel(d) {
  const hours = (selected) => Array.from({ length:24 }, (_, h) => `<option value="${h}" ${h===selected?"selected":""}>${h} h</option>`).join("");
  const delays = [[30,"30 secondes"],[60,"1 minute"],[120,"2 minutes"],[300,"5 minutes"],[600,"10 minutes"]];
  return `<section class="panel panel-body settings-panel display-panel" aria-label="Affichage de la borne"><h2>Affichage de la borne</h2>
    <form id="display-settings" class="stack">
      <div class="display-grid">
        <fieldset class="settings-options"><legend>Éléments affichés</legend>
          <label class="check-line"><input type="checkbox" name="show_places" ${d.show_places?"checked":""}> Places libres en grand (si une capacité est indiquée)</label>
          <label class="check-line"><input type="checkbox" name="show_planning" ${d.show_planning?"checked":""}> Planning du jour (ouvert, réservé, fermé)</label>
          <label class="check-line"><input type="checkbox" name="scan_animation" ${d.scan_animation?"checked":""}> Animation pendant la lecture d’une carte</label>
          <label class="field"><span>Durée de la confirmation</span><input type="number" name="confirm_seconds" min="2" max="10" value="${d.confirm_seconds}"><small>En secondes, de 2 à 10.</small></label>
          <label class="check-line"><input type="checkbox" name="touch" ${d.touch?"checked":""}> Écran tactile</label>
          <p class="hint">Décoché : pas de pavé numérique ni de « touche l’écran ». La borne se pilote à la douchette et au clavier (flèches et Entrée pour choisir son nom, touche + pour la deuxième heure).</p>
        </fieldset>
        <fieldset class="settings-options"><legend>Écran de repos et thème</legend>
          <label class="check-line"><input type="checkbox" name="idle_enabled" ${d.idle_enabled?"checked":""}> Écran de repos (horloge, état du CDI, annonce, règles)</label>
          <label class="field"><span>Afficher l’écran de repos après</span><select class="input" name="idle_delay">${delays.map(([v,l]) => `<option value="${v}" ${v===d.idle_delay?"selected":""}>${l}</option>`).join("")}${delays.some(([v]) => v===d.idle_delay)?"":`<option value="${d.idle_delay}" selected>${d.idle_delay} s</option>`}</select></label>
          <label class="field"><span>Thème de la borne</span><select class="input" name="theme">
            <option value="clair" ${d.theme==="clair"?"selected":""}>Clair</option><option value="sombre" ${d.theme==="sombre"?"selected":""}>Sombre</option>
            <option value="horaire" ${d.theme==="horaire"?"selected":""}>Sombre à certaines heures</option></select></label>
          <div class="button-row" id="dark-hours" ${d.theme==="horaire"?"":"hidden"}>
            <label class="field"><span>Sombre à partir de</span><select class="input" name="dark_from">${hours(d.dark_from)}</select></label>
            <label class="field"><span>Jusqu’à</span><select class="input" name="dark_to">${hours(d.dark_to)}</select></label></div>
        </fieldset>
      </div>
      <fieldset class="settings-options"><legend>Couleur de la borne</legend>
        <p class="hint">Change le fond de la borne, de l’écran de repos et de la confirmation. Le thème sombre en garde une teinte.</p>
        <h3 class="color-group">Couleurs</h3>
        <div class="color-grid color-grid-small" role="radiogroup" aria-label="Couleurs">${BORNE_PALETTES.map(([value,label]) => colorChoice(value,label,value==="bleu"?"Par défaut":"",value,d.color ?? "bleu")).join("")}</div>
        <h3 class="color-group">Journées et campagnes</h3>
        <p class="hint">Un bandeau avec le symbole de la campagne (ruban, cœur, goutte…), son nom et son objet s’affiche en haut de la borne et de l’écran de repos.</p>
        <div class="color-grid" role="radiogroup" aria-label="Journées et campagnes">${BORNE_CAMPAIGNS.map(([value,label,period,cause,palette,symbol]) => colorChoice(value,label,period+" · "+cause,palette,d.color,symbol)).join("")}</div>
      </fieldset>
      <fieldset class="settings-options"><legend>Annonces</legend>
        <p class="hint">Six au maximum, affichées à tour de rôle (8 secondes chacune). La couleur indique le type d’annonce.</p>
        <div class="announce-list" id="announce-list">${d.announcements.map(announceRow).join("")}</div>
        <div>${button("Ajouter une annonce","plus",'id="announce-add"')}</div>
      </fieldset>
      <label class="field"><span>Règles du CDI</span><textarea class="input" name="rules" rows="4" maxlength="500" placeholder="Une règle par ligne">${e(d.rules.join("\n"))}</textarea>
        <small>Une règle par ligne, six au maximum. Affichées sous la borne et sur l’écran de repos.</small></label>
      <div class="form-actions"><button type="submit" class="btn primary">${icon("check")} Enregistrer l’affichage</button></div>
    </form></section>`;
}
function bindDisplayPanel() {
  const form = $("#display-settings");
  if (!can("reglages")) { form.querySelectorAll("input,select,textarea,button").forEach((node) => { node.disabled = true; }); return; }
  const list = $("#announce-list");
  const sync = () => { $("#announce-add").disabled = list.children.length >= 6; };
  sync();
  $("#announce-add").addEventListener("click", () => { list.insertAdjacentHTML("beforeend", announceRow()); sync(); list.lastElementChild.querySelector("input").focus(); });
  list.addEventListener("click", (event) => { if (event.target.closest("[data-remove-announce]")) { event.target.closest(".announce-row").remove(); sync(); } });
  form.elements.theme.addEventListener("change", () => { $("#dark-hours").hidden = form.elements.theme.value !== "horaire"; });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = {
      show_places:form.elements.show_places.checked, show_planning:form.elements.show_planning.checked, scan_animation:form.elements.scan_animation.checked, touch:form.elements.touch.checked,
      confirm_seconds:Number(form.elements.confirm_seconds.value), idle_enabled:form.elements.idle_enabled.checked, idle_delay:Number(form.elements.idle_delay.value),
      theme:form.elements.theme.value, color:form.elements.color.value || "bleu", dark_from:Number(form.elements.dark_from.value), dark_to:Number(form.elements.dark_to.value),
      announcements:[...list.querySelectorAll(".announce-row")].map((row) => ({ text:row.querySelector("input").value, tone:row.querySelector("select").value })).filter((item) => item.text.trim()),
      rules:form.elements.rules.value.split("\n").map((rule) => rule.trim()).filter(Boolean).slice(0, 6),
    };
    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    try { await gestion("borne/affichage", "PATCH", data); toast("Affichage de la borne enregistré. Il s’applique sur la borne en quelques secondes."); }
    catch (error) { toast(error.message, "error"); }
    finally { submit.disabled = false; }
  });
}
async function renderKioskSettings() {
  const [settings, display] = await Promise.all([gestion("reglages"), gestion("borne/affichage")]);
  $("#main").innerHTML = section("Réglages de la borne", "Gérez les inscriptions et le message visible par les élèves.")
    + `<section class="panel panel-body settings-panel" aria-label="Options de la borne">
      <form id="kiosk-settings" class="stack">
        <fieldset class="settings-options"><legend>Inscriptions</legend>
          <label class="check-line"><input type="checkbox" name="open" ${settings.open ? "checked" : ""}> Accepter les nouvelles arrivées</label>
          <p class="hint">La fermeture temporaire conserve les présences en cours.</p>
          <label class="check-line"><input type="checkbox" name="second_hour" ${settings.second_hour ? "checked" : ""}> Autoriser une deuxième heure</label>
          <p class="hint">Si la case est décochée, les nouveaux départs sont fixés à la prochaine heure pleine.</p>
        </fieldset>
        <label class="field"><span>Capacité du CDI</span><input type="number" name="capacity" min="1" max="1000" step="1" value="${e(settings.capacity)}" placeholder="Ex. 30">
          <small>Laisse vide pour un accueil sans limite de places.</small></label>
        <label class="check-line"><input type="checkbox" name="hide_weekend" ${settings.hide_weekend?"checked":""}> Masquer samedi et dimanche dans le planning, la vue écran et le PDF</label>
        <label class="field"><span>Message d’accueil</span><input name="message" value="${e(settings.message)}" maxlength="180" placeholder="Ex. Les ordinateurs sont réservés aux recherches.">
          <small>Facultatif · 180 caractères maximum</small></label>
        <div class="form-actions"><button type="submit" class="btn primary">${icon("check")} Enregistrer les réglages</button></div>
      </form>
    </section>` + displayPanel(display);
  bindDisplayPanel();
  $("#kiosk-settings").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const inputs = [...form.elements].filter((element) => ["INPUT", "BUTTON"].includes(element.tagName));
    const data = { open:form.elements.open.checked, second_hour:form.elements.second_hour.checked, message:form.elements.message.value,
      capacity:form.elements.capacity.value ? Number(form.elements.capacity.value) : null, hide_weekend:form.elements.hide_weekend.checked };
    inputs.forEach((input) => { input.disabled = true; });
    try {
      const saved = await gestion("reglages", "PATCH", data);
      form.elements.message.value = saved.message;
      toast("Réglages de la borne enregistrés.");
    } catch (error) { toast(error.message, "error"); }
    finally { inputs.forEach((input) => { input.disabled = false; }); }
  });
}

async function readCsv(file) {
  if (!file) throw new Error("Choisissez un fichier CSV.");
  const xml = /\.xml$/i.test(file.name);
  if (file.size > (xml ? 25_000_000 : 1_700_000)) throw new Error(xml ? "Le fichier dépasse 25 Mo." : "Le fichier dépasse 1,7 Mo.");
  const bytes = await file.arrayBuffer();
  let source;
  try { source = new TextDecoder("utf-8", { fatal:true }).decode(bytes); }
  catch { source = new TextDecoder(xml ? "iso-8859-15" : "windows-1252").decode(bytes); }
  // Export SIECLE en XML, analysé dans le navigateur : seuls nom, prénom, division et identifiant sont envoyés.
  return xml || /^\s*<\?xml/.test(source) ? siecleRows(source) : csvRows(source);
}
function dialogForm(title, fields, submitText, save, options = {}) {
  const dialog = $("#dialog");
  dialog.classList.remove("dialog-wide");
  dialog.innerHTML = `<div class="dialog-inner"><div class="dialog-header"><h2 id="dialog-title">${e(title)}</h2>
    <button class="dialog-close" type="button" data-close aria-label="Fermer">${icon("close")}</button></div>
    <form class="stack">${fields}<div id="dialog-error" role="alert" hidden></div>
    <div class="form-actions">${button("Annuler", "", "data-close")}
      <button class="btn ${options.danger ? "danger" : "primary"}" type="submit">${e(submitText)}</button></div></form></div>`;
  const form = $("form", dialog);
  for (const node of $$("[data-close]", dialog)) node.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = $("[type=submit]", form);
    const errorBox = $("#dialog-error");
    submit.disabled = true;
    errorBox.hidden = true;
    try {
      const result = await save(form);
      dialog.close();
      await options.refresh?.();
      toast(typeof result === "string" ? result : options.success ?? "Modification enregistrée.");
    } catch (error) {
      if (dialog.open) {
        errorBox.hidden = false;
        errorBox.innerHTML = notice(error.message, error.soft ? "" : "error");
        submit.disabled = false;
      } else toast(error.message, "error");
    }
  });
  options.ready?.(form);
  dialog.showModal();
}
// Lien de borne permanent : affiché une seule fois (seule son empreinte est conservée), à copier ou scanner.
function showDeviceLink(result) {
  const dialog = $("#dialog");
  const url = new URL(urlFor("/borne"), location.href);
  url.searchParams.set("cle", result.key);
  const link = url.href;
  setTimeout(() => {
    dialog.classList.remove("dialog-wide");
    dialog.innerHTML = `<div class="dialog-inner"><div class="dialog-header"><h2 id="dialog-title">Lien de borne</h2>
      <button class="dialog-close" type="button" data-close aria-label="Fermer">${icon("close")}</button></div>
      <div class="stack"><p>Indiquez cette adresse comme page de démarrage de la borne${result.label ? ` <strong>${e(result.label)}</strong>` : ""} dans KioskOS (ou tout autre navigateur kiosque). Elle reste valable jusqu’à sa révocation dans <b>Postes de borne</b>.</p>
      <div class="qr-box">${qrSvg(link, "QR code du lien de borne")}
        <div><label class="field"><span>Adresse de la borne</span><input class="device-link" readonly value="${e(link)}" aria-label="Adresse de la borne"></label>
        ${button("Copier le lien", "copy", "data-copy", "secondary")}</div></div>
      ${notice("Ce lien ne sera plus affiché : copiez-le maintenant. Il donne accès au pointage, comme une borne activée : ne le diffusez pas aux élèves.", "warning", "warning")}
      <div class="form-actions">${button("Terminé", "check", "data-close", "primary")}</div></div></div>`;
    const field = $(".device-link", dialog);
    field.addEventListener("focus", () => field.select());
    $("[data-copy]", dialog).addEventListener("click", async (event) => {
      const target = event.currentTarget;
      try { await navigator.clipboard.writeText(link); target.innerHTML = icon("check") + " Copié"; }
      catch { field.focus(); field.select(); toast("Copiez le lien sélectionné avec Ctrl + C.", "error"); }
    });
    for (const node of $$("[data-close]", dialog)) node.addEventListener("click", () => { dialog.close(); render(); });
    dialog.showModal();
  });
}
// Code d’activation affiché en grand avec le temps restant ; il ne pourra plus être réaffiché ensuite.
function showDeviceCode(result) {
  const dialog = $("#dialog");
  const code = result.code.slice(0,4) + " " + result.code.slice(4);
  setTimeout(() => {
    dialog.classList.remove("dialog-wide");
    dialog.innerHTML = `<div class="dialog-inner"><div class="dialog-header"><h2 id="dialog-title">Code d’activation</h2>
      <button class="dialog-close" type="button" data-close aria-label="Fermer">${icon("close")}</button></div>
      <div class="stack"><p>Sur la borne, saisissez ce code dans le champ « Code d’activation »${result.label ? ` pour activer <strong>${e(result.label)}</strong>` : ""}.</p>
      <p class="device-code" aria-label="Code ${e(result.code.split("").join(" "))}">${e(code)}</p>
      <p class="subtle device-code-timer" id="device-code-timer"></p>
      <div class="form-actions">${button("Annuler le code", "ban", "data-cancel", "danger")}${button("Terminé", "check", "data-close", "primary")}</div></div></div>`;
    const timer = $("#device-code-timer");
    const tick = () => {
      const left = Math.max(0, Math.round((result.expires_at - Date.now()) / 1000));
      timer.textContent = left ? `Valable encore ${Math.floor(left / 60)} min ${String(left % 60).padStart(2, "0")} s (jusqu’à ${time(result.expires_at)}).` : "Ce code a expiré : générez-en un nouveau.";
      if (!left) { clearInterval(interval); $(".device-code", dialog).classList.add("is-expired"); }
    };
    const interval = setInterval(tick, 1000);
    tick();
    dialog.addEventListener("close", () => clearInterval(interval), { once:true });
    for (const node of $$("[data-close]", dialog)) node.addEventListener("click", () => { dialog.close(); render(); });
    $("[data-cancel]", dialog).addEventListener("click", async () => {
      try { await gestion("borne/code", "DELETE"); dialog.close(); toast("Code d’activation annulé."); }
      catch (error) { toast(error.message, "error"); }
    });
    dialog.showModal();
  });
}
function confirmDialog(title, description, action, save, success, refresh = render, danger = true) {
  dialogForm(title, `<p>${e(description)}</p>`, action, save, { danger, success, refresh });
}
function studentDialog(row) {
  if (!classes.length) { toast("Créez une classe avant d’ajouter un élève.", "error"); return; }
  const title = row ? "Modifier la fiche élève" : "Ajouter un élève";
  dialogForm(title, `<div class="form-grid">
    <label class="field"><span>Nom</span><input name="last_name" value="${e(row?.last_name)}" maxlength="75" required></label>
    <label class="field"><span>Prénom</span><input name="first_name" value="${e(row?.first_name)}" maxlength="75" required></label></div>
    <label class="field"><span>Classe</span><select name="class_id" required><option value="">Choisir une classe</option>${classOptions()}</select></label>
    <label class="field"><span>Identifiant externe <small>facultatif</small></span><input name="external_id" value="${e(row?.external_id)}" maxlength="120"><small>Utilisé lors des prochains imports pour retrouver cet élève.</small></label>`,
    row ? "Enregistrer" : "Ajouter", (form) => gestion("eleves" + (row ? "/" + row.id : ""), row ? "PATCH" : "POST", Object.fromEntries(new FormData(form))), {
      success:row ? "Fiche élève mise à jour." : "Élève ajouté.",
      refresh:fetchStudents,
      ready:(form) => { form.elements.class_id.value = row?.class_id ?? activeFilters.class; },
    });
}
function classDialog(row) {
  dialogForm(row ? "Modifier la classe" : "Créer une classe",
    `<label class="field"><span>Nom de la classe</span><input name="name" value="${e(row?.name)}" placeholder="Ex. 6e A" maxlength="45" required></label>`,
    row ? "Enregistrer" : "Créer", (form) => gestion("classes" + (row ? "/" + row.id : ""), row ? "PATCH" : "POST", Object.fromEntries(new FormData(form))),
    { success:row ? "Classe mise à jour." : "Classe créée.", refresh:render });
}
function exclusionDialog(known) {
  const listing = known ? notice(`${known.first_name} ${known.last_name} · ${known.class_name}`) + `<input type="hidden" name="student_id" value="${e(known.student_id)}">`
    : `<label class="field"><span>Rechercher un élève</span><input type="search" id="exclude-search" placeholder="Ex. Martin" autocomplete="off"><small>Saisissez au moins 2 caractères.</small></label>
       <label class="field"><span>Élève</span><select name="student_id" required><option value="">Sélectionner un élève</option></select></label>`;
  dialogForm("Exclure un élève", `${listing}<label class="field"><span>Fin de l’exclusion (jour inclus)</span><input type="date" name="until_day" min="${today()}" value="${today()}" required></label>
    <label class="field"><span>Motif de l’exclusion</span><textarea name="reason" maxlength="500" required></textarea><small>Le motif est visible dans le registre pour les comptes autorisés.</small></label>`,
    "Confirmer l’exclusion", (form) => gestion("exclusions", "POST", Object.fromEntries(new FormData(form))), {
      danger:true, success:"Exclusion enregistrée.", refresh:view === "presences" ? fetchPresence : render,
      ready(form) {
        const search = $("#exclude-search", form);
        if (!search) return;
        let timer, sequence = 0;
        search.addEventListener("input", () => {
          clearTimeout(timer);
          const token = ++sequence;
          const q = search.value.trim();
          const select = form.elements.student_id;
          select.innerHTML = '<option value="">Sélectionner un élève</option>';
          if (q.length < 2) return;
          timer = setTimeout(async () => {
            try {
              const result = await gestion("eleves/recherche","POST",{q});
              if (token !== sequence) return;
              select.innerHTML = result.rows.length ? '<option value="">Sélectionner un élève</option>' + result.rows.slice(0, 100).map((row) =>
                `<option value="${e(row.id)}">${fullName(row)} · ${e(row.class_name)}</option>`).join("") : '<option value="">Aucun élève trouvé</option>';
              if (result.rows.length === 1) select.value = result.rows[0].id;
            } catch (error) { toast(error.message, "error"); }
          }, 200);
        });
      },
    });
}
// Tableau des droits par rubrique, commun aux comptes et aux groupes de droits.
function rightsMatrix(rights) {
  const has = (right) => Boolean(right && rights.includes(right));
  // Un agent non administrateur ne peut accorder que les droits qu’il possède lui-même.
  const option = (area, level, key) => `<label class="right-level${key && !can(key) ? " locked" : ""}"><input type="radio" name="area-${area}" value="${key ?? ""}" ${key && !can(key) ? "disabled" : ""}
    ${(key ? has(key) && (level !== "view" || !has(rightAreas[area][2])) : !has(rightAreas[area][1]) && !has(rightAreas[area][2])) ? "checked" : ""}><span>${level === "none" ? "Aucun" : level === "view" ? "Consulter" : "Gérer"}</span></label>`;
  return `<div class="rights-matrix" role="group" aria-label="Droits par rubrique">
      <div class="rights-head"><span>Rubrique</span><span>Aucun</span><span>Consulter</span><span>Gérer</span><span>Exporter</span></div>
      ${rightAreas.map(([label, view, manage, hint, exportKey], area) => `<div class="rights-row" data-area="${area}"><div><strong>${e(label)}</strong>${hint ? `<small>${e(hint)}</small>` : ""}</div>
        ${option(area, "none", null)}${option(area, "view", view)}${manage ? option(area, "manage", manage) : `<span class="right-none" aria-hidden="true">—</span>`}
        ${exportKey ? `<label class="right-export${can(exportKey) ? "" : " locked"}" title="Exporter en PDF ou CSV"><input type="checkbox" name="rights" value="${exportKey}" ${has(exportKey) ? "checked" : ""} ${can(exportKey) ? "" : "disabled"}><span>Exporter</span></label>` : `<span class="right-none" aria-hidden="true">—</span>`}</div>`).join("")}
    </div>
    <p class="subtle">« Exporter » permet les PDF et CSV de la rubrique, jamais les sauvegardes complètes, qui ont leur propre case ci-dessous.</p>
    <fieldset><legend>Actions complémentaires</legend><div class="permission-grid">${rightActions.map(([key, label]) =>
      `<label class="check-line${can(key) ? "" : " locked"}"><input type="checkbox" name="rights" value="${key}" ${has(key) ? "checked" : ""} ${can(key) ? "" : "disabled"}> ${e(label)}</label>`).join("")}</div></fieldset>`;
}
// Comportement du tableau : export désactivé sans accès à la rubrique, remplissage depuis un groupe, lecture seule.
function bindRightsMatrix(form) {
  let frozen = false;
  const exportBoxes = () => rightAreas.map(([, , , , exportKey], area) => [area, exportKey && form.querySelector(`input[name="rights"][value="${exportKey}"]`)]).filter(([, box]) => box);
  const sync = () => {
    for (const input of $$('.rights-matrix input[type=radio], .permission-grid input[name="rights"]', form)) input.disabled = frozen || (input.value !== "" && !can(input.value));
    for (const [area, box] of exportBoxes()) {
      const none = !form.querySelector(`input[name="area-${area}"]:checked`)?.value;
      box.disabled = frozen || none || !can(box.value);
      if (none) box.checked = false;
      box.closest(".right-export").classList.toggle("off", none && !frozen);
    }
    form.querySelector(".rights-zone")?.classList.toggle("rights-follow", frozen);
  };
  const fill = (rights) => {
    rightAreas.forEach(([, view, manage], area) => {
      const value = manage && rights.includes(manage) ? manage : rights.includes(view) ? view : "";
      const input = form.querySelector(`input[name="area-${area}"][value="${value}"]`);
      if (input && (frozen || can(value) || value === "")) input.checked = true;
    });
    for (const input of $$('.permission-grid input[name="rights"]', form)) if (frozen || can(input.value)) input.checked = rights.includes(input.value);
    for (const [, box] of exportBoxes()) if (frozen || can(box.value)) box.checked = rights.includes(box.value);
    sync();
  };
  for (const input of $$('.rights-matrix input[type=radio]', form)) input.addEventListener("change", sync);
  sync();
  return {
    fill,
    freeze(value) { frozen = value; sync(); },
    read() {
      const fields = new FormData(form);
      return [...rightAreas.map((_, area) => fields.get("area-" + area)).filter(Boolean), ...fields.getAll("rights")];
    },
  };
}
function accountDialog(row) {
  let matrix;
  const own = row?.id === me.id;
  const usable = (group) => me.admin || group.rights.every(can);
  const current = rightGroups.find((group) => group.id === row?.group_id);
  dialogForm(row ? "Modifier le compte" : "Créer un compte", `
    <div class="form-grid">
      <label class="field"><span>Nom d’affichage</span><input name="name" value="${e(row?.name)}" maxlength="100" required></label>
      <label class="field"><span>Identifiant</span><input name="username" value="${e(row?.username)}" autocomplete="off" minlength="3" maxlength="80" required></label>
    </div>
    <label class="field"><span>${row ? "Nouveau mot de passe (facultatif)" : "Mot de passe"}</span><input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="160" ${row ? "" : "required"}><small>12 caractères au minimum.</small></label>
    ${me.admin ? `<label class="check-line"><input type="checkbox" name="admin" ${row?.admin ? "checked" : ""} ${own ? "disabled" : ""}> Administrateur · tous les accès</label>` : ""}
    <div id="custom-rights" class="stack">
      <label class="field"><span>Groupe de droits</span><select name="group_id"><option value="">Aucun · droits personnalisés</option>
        ${rightGroups.map((group) => `<option value="${e(group.id)}" ${group.id === current?.id ? "selected" : ""} ${usable(group) ? "" : "disabled"}>${e(group.name)}</option>`).join("")}</select>
        <small id="group-hint"></small></label>
      <div class="rights-zone stack">${rightsMatrix(row?.rights ?? [])}</div>
    </div>`, row ? "Enregistrer" : "Créer le compte", (form) => {
      const fields = new FormData(form);
      const data = { name:fields.get("name"), username:fields.get("username"), password:fields.get("password") };
      data.admin = Boolean(form.elements.admin?.checked);
      data.group_id = form.elements.group_id.value;
      data.rights = matrix.read();
      return gestion("comptes" + (row ? "/" + row.id : ""), row ? "PATCH" : "POST", data);
    }, {
      success:row ? "Compte mis à jour." : "Compte créé.", refresh:async () => {
        if (own) {
          const current = (await api("/auth/status")).user;
          adminShell(current, view);
        } else await render();
      },
      ready(form) {
        form.closest(".dialog")?.classList.add("dialog-wide");
        const custom = $("#custom-rights", form);
        const select = form.elements.group_id;
        matrix = bindRightsMatrix(form);
        const sync = () => { custom.hidden = Boolean(form.elements.admin?.checked); };
        // Un groupe choisi impose ses droits ; revenir à « droits personnalisés » part des droits du groupe.
        const follow = () => {
          const group = rightGroups.find((entry) => entry.id === select.value);
          if (group) { matrix.freeze(true); matrix.fill(group.rights); } else matrix.freeze(false);
          $("#group-hint", form).textContent = group
            ? `Les droits suivent le groupe « ${group.name} » : modifiez le groupe pour changer les accès de tous ses membres.`
            : "Cochez les droits de ce compte, ou choisissez un groupe pour lui donner les mêmes accès qu’à d’autres comptes.";
        };
        form.elements.admin?.addEventListener("change", sync);
        select.addEventListener("change", follow);
        follow();
        sync();
      },
    });
}
function rightGroupDialog(group) {
  let matrix;
  dialogForm(group ? "Modifier le groupe de droits" : "Nouveau groupe de droits", `
    <label class="field"><span>Nom du groupe</span><input name="name" value="${e(group?.name)}" maxlength="60" placeholder="Ex. Direction, Vie scolaire, Enseignants" required></label>
    ${group?.members ? `<div class="notice">${icon("info")}<span>Les droits enregistrés s’appliquent aussitôt ${group.members > 1 ? `aux <strong>${group.members} comptes</strong>` : "au <strong>compte</strong>"} de ce groupe.</span></div>` : ""}
    <div class="rights-zone stack">${rightsMatrix(group?.rights ?? [])}</div>`, group ? "Enregistrer" : "Créer le groupe", (form) => {
      const rights = matrix.read();
      return gestion("groupes-droits" + (group ? "/" + group.id : ""), group ? "PATCH" : "POST", { name:form.elements.name.value, rights });
    }, {
      success:group ? "Groupe de droits mis à jour." : "Groupe de droits créé.",
      ready(form) {
        form.closest(".dialog")?.classList.add("dialog-wide");
        matrix = bindRightsMatrix(form);
      },
    });
}
function actionHandler(event) {
  const trigger = event.target.closest("[data-action]");
  if (!trigger) return;
  const { action, id } = trigger.dataset;
  const record = records.find((entry) => entry.id === id);
  const classRow = classes.find((entry) => entry.id === id);
  if (action === "visit-reason" && record) editReason({ dialogForm, visit:record, done:() => fetchPresence() });
  if (action === "manual-arrival" && can("arrivees")) manualArrival({ dialogForm, toast, done:() => fetchPresence() });
  if (action === "class-arrival" && can("arrivees")) startCall(classes,dialogForm,{roster_id:activeFilters.class}).catch(error=>toast(error.message,"error"));
  if (action === "refresh") fetchPresence().catch((error) => toast(error.message, "error"));
  if (action==="activate-device" && can("borne")) {
    dialogForm("Activer ce poste",`<p>La session du personnel se fermera et la borne s’ouvrira sur ce navigateur.</p>
      <label class="field"><span>Nom du poste <small>facultatif</small></span><input name="label" maxlength="60" placeholder="Ex. Borne accueil du CDI" autocomplete="off"></label>`,"Activer",async(form)=>{
      await gestion("borne/activation","POST",{label:form.elements.label.value});
      await api("/auth/logout","POST");
      location.assign(urlFor("/borne"));
    },{success:"Poste activé.",refresh:()=>{}});
  }
  if (action==="device-code" && can("borne")) {
    dialogForm("Code d’activation",`<p>Générez un code à saisir sur la borne : elle s’active sans que vous ayez à vous y connecter. Le code est valable <strong>10 minutes</strong> et ne sert qu’une fois.</p>
      <label class="field"><span>Nom du poste <small>facultatif</small></span><input name="label" maxlength="60" placeholder="Ex. Borne accueil du CDI" autocomplete="off"></label>`,"Générer le code",async(form)=>{
      showDeviceCode(await gestion("borne/code","POST",{label:form.elements.label.value}));
      return "Code d’activation généré.";
    },{refresh:()=>{}});
  }
  if (action==="device-link" && can("borne")) {
    dialogForm("Lien de borne",`<p>Générez une <strong>adresse unique et permanente</strong> pour une borne en mode kiosque (KioskOS…) qui efface ses cookies à chaque démarrage : indiquez-la comme page d’accueil, la borne s’ouvre activée à chaque fois.</p>
      <label class="field"><span>Nom du poste <small>facultatif</small></span><input name="label" maxlength="60" placeholder="Ex. Borne accueil du CDI" autocomplete="off"></label>`,"Générer le lien",async(form)=>{
      showDeviceLink(await gestion("borne/lien","POST",{label:form.elements.label.value}));
      return "Lien de borne généré.";
    },{refresh:()=>{}});
  }
  if (action==="revoke-devices" && can("borne")) confirmDialog("Révoquer les activations","Les postes concernés devront être réactivés.","Révoquer",()=>gestion("borne/activation","DELETE"),"Activations révoquées.");
  if (action === "student-new" || (action === "student-edit" && record)) studentDialog(record);
  if (action === "class-new" || (action === "class-edit" && classRow)) classDialog(classRow);
  if (action === "account-new" || (action === "account-edit" && record)) accountDialog(record);
  const rightGroup = rightGroups.find((entry) => entry.id === id);
  if (action === "right-group-new" || (action === "right-group-edit" && rightGroup)) rightGroupDialog(rightGroup);
  if (action === "right-group-delete" && rightGroup) confirmDialog("Supprimer le groupe de droits",
    rightGroup.members ? `Les comptes du groupe « ${rightGroup.name} » gardent leurs droits actuels, en droits personnalisés.` : `Le groupe « ${rightGroup.name} » sera supprimé.`,
    "Supprimer", () => gestion("groupes-droits/" + id, "DELETE"), "Groupe de droits supprimé.");
  if (action === "exclude-new" || (action === "exclude-visit" && record)) exclusionDialog(record);
  if (action === "student-restore" && record) confirmDialog("Réactiver la fiche élève", `${record.first_name} ${record.last_name} pourra à nouveau utiliser son code CDI.`, "Réactiver", () => gestion("eleves/" + id, "PATCH", { ...record, reactivate:true }), "Fiche réactivée.", fetchStudents, false);
  if (action === "student-delete" && record) confirmDialog("Retirer l’élève", `${record.first_name} ${record.last_name} ne pourra plus pointer à la borne. Sa présence en cours prendra fin.`, "Retirer", () => gestion("eleves/" + id, "DELETE"), "Élève retiré de la borne.", fetchStudents);
  if (action === "class-delete" && classRow) {
    const others = classes.filter((row) => row.id !== classRow.id);
    dialogForm("Supprimer la classe", `<p>La classe <strong>${e(classRow.name)}</strong> va être supprimée.</p>
      ${classRow.total ? `<label class="field"><span>Déplacer ses ${classRow.total} élève${classRow.total > 1 ? "s" : ""} vers</span><select name="move_to" required><option value="">Choisir une classe</option>
        ${others.map((row) => `<option value="${e(row.id)}">${e(row.name)}</option>`).join("")}</select><small>Les fiches retirées de la classe suivent aussi.</small></label>`
        : `<p class="subtle">Aucun élève actif. Les éventuelles fiches retirées seront rangées dans la classe « Anciens élèves ».</p>`}`,
      "Supprimer", (form) => gestion("classes/" + id, "DELETE", { move_to:form.elements.move_to?.value || "" }), { danger:true, success:"Classe supprimée.", refresh:render });
  }
  if (action === "account-mfa-reset" && record && me.admin) confirmDialog("Réinitialiser la double authentification", `${record.name} pourra se connecter avec son seul mot de passe puis réactiver la double authentification. Ses sessions ouvertes seront fermées.`, "Réinitialiser", () => gestion("comptes/" + id + "/double-authentification", "DELETE"), "Double authentification réinitialisée.");
  if (action === "account-delete" && record) confirmDialog("Supprimer le compte", `Le compte de ${record.name} perdra immédiatement son accès.`, "Supprimer", () => gestion("comptes/" + id, "DELETE"), "Compte supprimé.");
  if (action === "exclude-lift" && record) confirmDialog("Lever l’exclusion", `Confirmez la levée de cette exclusion pour ${record.first_name} ${record.last_name}.`, "Lever l’exclusion", () => gestion("exclusions/" + id, "DELETE"), "Exclusion levée.", render, false);
  if (action === "visit-extend" && record && can("sorties")) {
    dialogForm("Prolonger la présence", `<p><strong>${e(record.first_name)} ${e(record.last_name)}</strong> · Départ prévu à ${time(record.expires_at)}</p>
      <label class="field"><span>Temps à ajouter au départ prévu</span><select name="minutes">
        <option value="15">15 minutes · départ à ${time(record.expires_at + 900_000)}</option>
        <option value="30">30 minutes · départ à ${time(record.expires_at + 1_800_000)}</option>
        <option value="60">Un créneau · départ à ${time(record.expires_at + 3_600_000)}</option>
      </select></label>`, "Prolonger", async form => {
      const result = await gestion("presences/" + id, "PATCH", { minutes:Number(form.elements.minutes.value), expires_at:record.expires_at });
      return "Présence prolongée jusqu’à " + time(result.expires_at) + ".";
    }, { refresh:fetchPresence });
  }
  if (action === "visit-close" && record) {
    trigger.disabled = true;
    gestion("presences/" + id, "DELETE").then(fetchPresence).then(() => toast("Sortie enregistrée."), (error) => { trigger.disabled = false; toast(error.message, "error"); });
  }
}

async function start() {
  let pathname = routePath();
  // Accueil : directement la connexion à l’espace personnel (la borne garde ses propres adresses).
  if (pathname==="/") { history.replaceState(null,"",urlFor("/connexion")); pathname="/connexion"; }
  if (pathname==="/notice") {await renderNotice(app,header(),footer);return;}
  if (pathname.replace(/\/$/,"") === "/planning-ecran") { renderScreen(app); return; }
  if (!(pathname === "/connexion" || pathname.startsWith("/gestion"))) { kiosk(); return; }
  try {
    const status = await api("/auth/status");
    if (status.user) adminShell(status.user, pathname.split("/")[2]);
    else login(status);
  } catch (error) {
    app.innerHTML = `<div class="login-page">${header("login")}<main class="wrap login-layout" id="main"><div class="panel panel-body">${notice(error.message, "error")}</div></main>${footer}</div>`;
  }
}
start();
