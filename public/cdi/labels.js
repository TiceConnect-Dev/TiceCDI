// Planches d’étiquettes et cartes CDI (v1.21) : modèles Avery, grille personnalisée, case de départ, PDF à l’échelle exacte.
// Le même tracé sert à l’aperçu (SVG en millimètres) et au PDF (A4 portrait, 1 mm = 72 / 25,4 pt).
import { api, barcodeModules, e, icon, notice } from "./shared.js";
import { bindSelection, selectCell, selectHead } from "./bulk.js";

const $=(q,root=document)=>root.querySelector(q);
const gestion=(path,method,body)=>api("/gestion/"+path,method,body);
const button=(text,glyph,attrs="",mode="secondary")=>`<button class="btn ${mode}" type="button" ${attrs}>${glyph?icon(glyph):""}${text}</button>`;
const PAGE={w:210,h:297};
// [identifiant, nom, colonnes, lignes, largeur, hauteur, écart horizontal, écart vertical, marge haute, marge gauche] en mm.
export const TEMPLATES=[
  ["L7159","Avery L7159 · J8159 — 24 étiquettes 63,5 × 33,9 mm",3,8,63.5,33.9,2.5,0,12.9,7.25],
  ["L7160","Avery L7160 · J8160 — 21 étiquettes 63,5 × 38,1 mm",3,7,63.5,38.1,2.5,0,15.15,7.25],
  ["L7161","Avery L7161 · J8161 — 18 étiquettes 63,5 × 46,6 mm",3,6,63.5,46.6,2.5,0,8.7,7.25],
  ["L7162","Avery L7162 · J8162 — 16 étiquettes 99,1 × 33,9 mm",2,8,99.1,33.9,2.5,0,12.9,4.65],
  ["L7163","Avery L7163 · J8163 — 14 étiquettes 99,1 × 38,1 mm",2,7,99.1,38.1,2.5,0,15.15,4.65],
  ["L7173","Avery L7173 · J8173 — 10 étiquettes 99,1 × 57 mm",2,5,99.1,57,2.5,0,6,4.65],
  ["L7165","Avery L7165 · J8165 — 8 étiquettes 99,1 × 67,7 mm",2,4,99.1,67.7,2.5,0,13.1,4.65],
  ["L7651","Avery L7651 · J8651 — 65 étiquettes 38,1 × 21,2 mm",5,13,38.1,21.2,2.5,0,10.7,4.75],
  ["3474","Avery 3474 — 24 étiquettes 70 × 37 mm (bord à bord)",3,8,70,37,0,0,0.5,0],
  ["cartes","Cartes CDI 85 × 54 mm — 10 par page (papier cartonné)",2,5,85,54,10,0,13.5,15],
  ["a4","Feuille A4 à découper — 3 × 8 cartes",3,8,63,33,3,3,10.5,7.5],
].map(([id,name,cols,rows,w,h,gx,gy,top,left])=>({id,name,cols,rows,w,h,gx,gy,top,left}));
const CUSTOM_FIELDS=[["cols","Colonnes",1,10,1],["rows","Lignes",1,30,1],["w","Largeur (mm)",10,210,0.1],["h","Hauteur (mm)",8,297,0.1],
  ["gx","Écart horizontal (mm)",0,50,0.1],["gy","Écart vertical (mm)",0,50,0.1],["top","Marge haute (mm)",0,100,0.1],["left","Marge gauche (mm)",0,100,0.1]];
const STORE="ticecdi-etiquettes";
function stored() { try { return JSON.parse(localStorage.getItem(STORE))||{}; } catch { return {}; } }
function store(value) { try { localStorage.setItem(STORE,JSON.stringify(value)); } catch { /* navigateur sans stockage */ } }

// Largeur approchée d’un texte en Helvetica (en unités de taille de police).
const narrow=/[ilIjtf1.,:;'’!|()[\]\s]/, wide=/[mwMWŒœ@%]/, upper=/[A-ZÀ-ÖØ-Þ]/;
function textWidth(text,bold) { let total=0; for(const char of String(text)) total+=narrow.test(char)?0.28:wide.test(char)?0.86:upper.test(char)?0.69:0.56; return total*(bold?1.06:1); }
const PT=72/25.4;
// Tailles en mm de corps (em) : le texte rétrécit jusqu’au minimum, puis il est raccourci avec « … ».
function fit(text,width,size,minSize,bold) {
  let fitted=size;
  while(fitted>minSize && textWidth(text,bold)*fitted>width) fitted=Math.max(minSize,fitted-0.1);
  let value=String(text);
  while(value.length>1 && textWidth(value+"…",bold)*fitted>width) value=value.slice(0,-1);
  return {size:fitted,text:value===String(text)?value:value.trimEnd()+"…"};
}
const monoWidth=(text,size)=>String(text).length*0.6*size;

/** Tracé d’une étiquette : textes et barres en millimètres (origine en haut à gauche de la page). */
export function labelOps(person,x,y,t,options) {
  const ops=[], pad=Math.min(2.2,Math.max(1,t.h*0.06)), inner=t.w-2*pad;
  if(options.border) ops.push({type:"frame",x,y,w:t.w,h:t.h});
  let cursor=y+pad;
  const big=Math.min(t.h*0.17,options.card?6:4.8), small=Math.max(1.8,big*0.72);
  if(options.card && options.title) {
    const line=fit(options.title,inner,small,1.6,true);
    cursor+=line.size*0.8; ops.push({type:"text",x:x+t.w/2,y:cursor,size:line.size,text:line.text,bold:true,center:true}); cursor+=line.size*0.5;
  }
  const name=fit(`${person.first_name} ${person.last_name}`,inner,big,2,true);
  cursor+=name.size*0.8; ops.push({type:"text",x:x+t.w/2,y:cursor,size:name.size,text:name.text,bold:true,center:true});
  if(options.subtitle && person.subtitle) {
    const line=fit(person.subtitle,inner,small,1.6,false);
    cursor+=line.size*1.15; ops.push({type:"text",x:x+t.w/2,y:cursor,size:line.size,text:line.text,center:true});
  }
  const codeText=person.code.split("").join(" ");
  const codeSize=options.code?Math.min(Math.max(1.8,small*0.8),inner/(codeText.length*0.6)):0;
  const bottom=y+t.h-pad-(options.code?codeSize*1.05:0);
  const top=cursor+Math.max(0.8,t.h*0.035), height=bottom-top;
  const {bars,width}=barcodeModules(person.code), quiet=10, module=Math.min(0.5,inner/(width+2*quiet));
  if(height>2) {
    const start=x+(t.w-width*module)/2;
    for(const [bx,bw] of bars) ops.push({type:"bar",x:start+bx*module,y:top,w:bw*module,h:height});
  }
  if(options.code) ops.push({type:"text",x:x+t.w/2,y:y+t.h-pad,size:codeSize,text:codeText,center:true,mono:true});
  return {ops,module,height};
}
/** Pages de la planche : position de départ (cases déjà utilisées), copies, décalage d’imprimante. */
export function layout(people,t,options) {
  const perPage=t.cols*t.rows, pages=[], items=[];
  for(const person of people) for(let copy=0;copy<options.copies;copy++) items.push(person);
  let slot=Math.min(Math.max(0,(options.start??1)-1),perPage-1), minModule=Infinity, minHeight=Infinity;
  for(const person of items) {
    const page=Math.floor(slot/perPage), index=slot%perPage, col=index%t.cols, row=Math.floor(index/t.cols);
    pages[page]??=[];
    const x=t.left+col*(t.w+t.gx)+(options.dx??0), y=t.top+row*(t.h+t.gy)+(options.dy??0);
    const drawn=labelOps(person,x,y,t,options);
    pages[page].push(...drawn.ops);
    minModule=Math.min(minModule,drawn.module); minHeight=Math.min(minHeight,drawn.height);
    slot++;
  }
  return {pages,labels:items.length,module:minModule,barHeight:minHeight};
}
export function checkTemplate(t) {
  const right=t.left+t.cols*t.w+(t.cols-1)*t.gx, bottom=t.top+t.rows*t.h+(t.rows-1)*t.gy;
  return right>PAGE.w+0.05||bottom>PAGE.h+0.05?`Ce gabarit dépasse la feuille A4 (${right.toFixed(1)} × ${bottom.toFixed(1)} mm pour 210 × 297 mm).`:"";
}

const cp1252={"€":128,"…":133,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"Œ":140,"œ":156,"Ÿ":159};
const literal=text=>"<"+[...String(text)].map(char=>{ const code=cp1252[char]??char.codePointAt(0); return (code>=32&&code<=126||code>=160&&code<=255||code>=128&&code<=159&&cp1252[char]?code:63).toString(16).padStart(2,"0"); }).join("")+">";
const num=value=>Number((value*PT).toFixed(3));
/** PDF A4 portrait à l’échelle exacte (Helvetica, barres vectorielles). */
export function labelsPdf(pages) {
  const H=PAGE.h;
  const streams=pages.map(ops=>ops.map(op=>{
    if(op.type==="bar") return `0 0 0 rg ${num(op.x)} ${num(H-op.y-op.h)} ${num(op.w)} ${num(op.h)} re f\n`;
    if(op.type==="frame") return `0.6 0.6 0.6 RG 0.3 w ${num(op.x)} ${num(H-op.y-op.h)} ${num(op.w)} ${num(op.h)} re S\n`;
    const width=op.mono?monoWidth(op.text,op.size):textWidth(op.text,op.bold)*op.size;
    const x=op.center?op.x-width/2:op.x;
    return `0 0 0 rg BT /${op.bold?"F2":op.mono?"F3":"F1"} ${num(op.size)} Tf 1 0 0 1 ${num(x)} ${num(H-op.y)} Tm ${literal(op.text)} Tj ET\n`;
  }).join(""));
  const font=name=>`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects=["<< /Type /Catalog /Pages 2 0 R >>",`<< /Type /Pages /Kids [${streams.map((_,i)=>`${6+i*2} 0 R`).join(" ")}] /Count ${streams.length} >>`,
    font("Helvetica"),font("Helvetica-Bold"),font("Courier")];
  streams.forEach((stream,i)=>{
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE.w)} ${num(PAGE.h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${7+i*2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });
  let pdf="%PDF-1.4\n";
  const offsets=objects.map((source,i)=>{ const at=pdf.length; pdf+=`${i+1} 0 obj\n${source}\nendobj\n`; return at; });
  const table=pdf.length;
  pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.map(at=>String(at).padStart(10,"0")+" 00000 n \n").join("")
    +`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return new Uint8Array([...pdf].map(char=>char.charCodeAt(0)&255));
}
/** Aperçu d’une page en SVG (unités : mm). */
function pageSvg(ops,t,options) {
  const slots=[];
  for(let row=0;row<t.rows;row++) for(let col=0;col<t.cols;col++) {
    const index=row*t.cols+col;
    slots.push(`<rect class="label-slot${index<(options.start??1)-1?" is-used":""}" data-slot="${index+1}" x="${t.left+col*(t.w+t.gx)}" y="${t.top+row*(t.h+t.gy)}" width="${t.w}" height="${t.h}" rx="1.2"/>`);
  }
  const drawn=ops.map(op=>op.type==="bar"?`<rect x="${op.x.toFixed(3)}" y="${op.y.toFixed(3)}" width="${op.w.toFixed(3)}" height="${op.h.toFixed(3)}"/>`
    :op.type==="frame"?"":`<text x="${op.x.toFixed(2)}" y="${op.y.toFixed(2)}" font-size="${op.size.toFixed(2)}" ${op.center?'text-anchor="middle"':""} ${op.bold?'font-weight="700"':""} ${op.mono?'font-family="Courier New, monospace"':""}>${e(op.text)}</text>`).join("");
  return `<svg class="label-page" viewBox="0 0 ${PAGE.w} ${PAGE.h}" role="img" aria-label="Aperçu de la planche">${slots.join("")}<g class="label-ink">${drawn}</g></svg>`;
}

export async function renderLabels(target, { section, toast, classes }) {
  const settings={template:"L7159",custom:{cols:3,rows:8,w:63.5,h:33.9,gx:2.5,gy:0,top:12.9,left:7.25},copies:1,start:1,dx:0,dy:0,
    subtitle:true,code:true,border:false,title:"",...stored()};
  const notice0=await api("/notice").catch(()=>({profile:{}}));
  settings.title||=notice0.profile?.institution?`CDI · ${notice0.profile.institution}`:"Carte CDI";
  target.innerHTML=section("Codes-barres","Imprimez les cartes CDI sur planches d’étiquettes autocollantes (Avery…), sur cartes ou sur papier.",
    button("Télécharger le PDF","download",'id="labels-pdf" disabled',"primary"))
    +`<div class="labels-layout">
    <section class="panel table-panel"><div class="table-top"><h2>Cartes à imprimer</h2>
      <form class="filter-form" role="search" id="labels-filters">
        <label class="with-icon">${icon("search")}<input class="input" type="search" name="q" placeholder="Rechercher un nom" aria-label="Rechercher un nom"></label>
        <label><select class="input" name="class" aria-label="Classe"><option value="">Toutes les classes</option>${classes.map(row=>`<option value="${e(row.id)}">${e(row.name)}</option>`).join("")}</select></label></form></div>
      <p class="hint table-note" id="labels-count"></p>
      <div id="labels-people"><p class="hint">Chargement…</p></div></section>
    <section class="panel panel-body labels-sheet"><h2>Planche</h2>
      <form class="stack" id="labels-form">
        <label class="field"><span>Modèle</span><select name="template">${TEMPLATES.map(t=>`<option value="${t.id}">${e(t.name)}</option>`).join("")}<option value="perso">Personnalisé (colonnes, lignes, dimensions)</option></select></label>
        <div class="labels-custom form-grid" id="labels-custom" hidden>${CUSTOM_FIELDS.map(([key,text,min,max,step])=>`<label class="field"><span>${text}</span><input type="number" name="c-${key}" min="${min}" max="${max}" step="${step}"></label>`).join("")}</div>
        <div class="form-grid">
          <label class="field"><span>Commencer à l’étiquette</span><input type="number" name="start" min="1" step="1"></label>
          <label class="field"><span>Exemplaires par personne</span><input type="number" name="copies" min="1" max="10" step="1"></label></div>
        <p class="hint">Planche déjà entamée : cliquez dans l’aperçu la première case libre, les précédentes restent vides.</p>
        <fieldset class="settings-options"><legend>Contenu</legend>
          <label class="check-line"><input type="checkbox" name="subtitle"> Classe (ou discipline, fonction)</label>
          <label class="check-line"><input type="checkbox" name="code"> Code en clair sous les barres</label>
          <label class="check-line"><input type="checkbox" name="border"> Contour fin (guide de découpe sur papier)</label>
          <label class="field" id="labels-title"><span>Titre des cartes</span><input name="title" maxlength="60"></label></fieldset>
        <details class="labels-calibrate"><summary>Réglage fin de l’imprimante</summary>
          <p class="hint">Si l’impression est décalée sur la planche, corrigez ici (en mm, positif vers la droite ou vers le bas). Le réglage est gardé sur ce navigateur.</p>
          <div class="form-grid"><label class="field"><span>Décalage horizontal</span><input type="number" name="dx" min="-10" max="10" step="0.1"></label>
          <label class="field"><span>Décalage vertical</span><input type="number" name="dy" min="-10" max="10" step="0.1"></label></div></details>
      </form>
      <div id="labels-warning" aria-live="polite"></div>
      <div class="labels-preview" id="labels-preview"></div>
      <p class="hint" id="labels-pages"></p>
      <p class="hint">Imprimez le PDF en <b>taille réelle (100 %)</b>, sans « ajuster à la page », sur une feuille A4.</p>
    </section></div>`;
  const form=$("#labels-form",target), filters=$("#labels-filters",target);
  let people=[], version=0;
  const template=()=>settings.template==="perso"?{id:"perso",...settings.custom}:TEMPLATES.find(t=>t.id===settings.template)??TEMPLATES[0];
  function fill() {
    form.elements.template.value=settings.template;
    for(const [key] of CUSTOM_FIELDS) form.elements["c-"+key].value=settings.custom[key];
    for(const key of ["start","copies","dx","dy","title"]) form.elements[key].value=settings[key];
    for(const key of ["subtitle","code","border"]) form.elements[key].checked=settings[key];
  }
  function read() {
    settings.template=form.elements.template.value;
    for(const [key,,min,max] of CUSTOM_FIELDS) { const value=Number(form.elements["c-"+key].value); if(Number.isFinite(value)) settings.custom[key]=Math.min(max,Math.max(min,key==="cols"||key==="rows"?Math.round(value):value)); }
    const t=template(), perPage=t.cols*t.rows;
    settings.start=Math.min(perPage,Math.max(1,Math.round(Number(form.elements.start.value)||1)));
    settings.copies=Math.min(10,Math.max(1,Math.round(Number(form.elements.copies.value)||1)));
    for(const key of ["dx","dy"]) settings[key]=Math.min(10,Math.max(-10,Number(form.elements[key].value)||0));
    for(const key of ["subtitle","code","border"]) settings[key]=form.elements[key].checked;
    settings.title=form.elements.title.value.trim().slice(0,60);
    store(settings);
  }
  const chosen=()=>{ const ids=new Set(selection.ids()); return ids.size?people.filter(row=>ids.has(row.id)):people; };
  function preview() {
    const t=template(), card=t.id==="cartes"||t.h>=50;
    $("#labels-custom",target).hidden=settings.template!=="perso";
    $("#labels-title",target).hidden=!card;
    const options={...settings,card};
    const sample=chosen().length?chosen():[{first_name:"Prénom",last_name:"NOM",subtitle:"Classe",code:"CDI0000000000"}];
    const result=layout(sample,t,options);
    const problem=checkTemplate(t);
    const warnings=[problem];
    if(!problem && result.module<0.19) warnings.push(`Barres très fines (${result.module.toFixed(2)} mm) : certaines douchettes liront mal ce code. Préférez un modèle plus large.`);
    if(!problem && result.barHeight<5) warnings.push("Code-barres peu haut : décochez la classe ou le code en clair pour lui laisser plus de place.");
    $("#labels-warning",target).innerHTML=warnings.filter(Boolean).map(text=>notice(text,"warning","warning")).join("");
    $("#labels-preview",target).innerHTML=pageSvg(result.pages[0]??[],t,options);
    const count=chosen().length;
    $("#labels-pages",target).textContent=count?`${count*settings.copies} carte${count*settings.copies>1?"s":""} sur ${result.pages.length} page${result.pages.length>1?"s":""}`
      +(settings.start>1?` · départ à l’étiquette ${settings.start}`:"")+".":"Aperçu avec une carte d’exemple.";
    $("#labels-pdf",target).disabled=!count||Boolean(problem);
  }
  const listBox=$("#labels-people",target);
  const selection=bindSelection(target,()=>{},["personne","personnes"]);
  target.addEventListener("click",()=>setTimeout(()=>{ countLine(); preview(); }));
  function countLine() {
    const n=selection.ids().length;
    $("#labels-count",target).textContent=people.length?(n?`${n} sur ${people.length} sélectionnée${n>1?"s":""} : seules celles-ci seront imprimées.`
      :`${people.length} personne${people.length>1?"s":""} : toutes seront imprimées, ou cochez celles à imprimer.`):"";
  }
  function drawPeople() {
    const words=filters.elements.q.value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().split(/\s+/).filter(Boolean);
    const shown=people.filter(row=>words.every(word=>`${row.first_name} ${row.last_name} ${row.class_name}`.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().includes(word)));
    listBox.innerHTML=shown.length?`<div class="scroll-table labels-people"><table><thead><tr><th scope="col" class="select-cell">${selectHead()}</th><th scope="col">Nom</th><th scope="col">Classe</th></tr></thead><tbody>
      ${shown.map(row=>`<tr>${selectCell(row.id,row.first_name+" "+row.last_name)}<td><strong>${e(row.first_name)} ${e(row.last_name)}</strong></td><td>${e(row.class_name)}</td></tr>`).join("")}</tbody></table></div>`
      :`<div class="empty"><span class="icon-box">${icon("scan")}</span><strong>Aucune carte</strong><p>Ajoutez des élèves ou choisissez une autre classe.</p></div>`;
    selection.sync(); countLine();
  }
  async function load() {
    const current=++version;
    listBox.innerHTML='<p class="hint">Chargement…</p>';
    const classId=filters.elements.class.value;
    const pupils=await gestion("eleves?"+new URLSearchParams({badges:"1",class:classId}));
    if(current!==version) return;
    const roles=new Map();
    if(classId.startsWith("personnes-")) {
      const kind=classId==="personnes-prof"?"prof":"personnel";
      try { for(const row of (await gestion("personnels?kind="+kind)).rows) roles.set(row.id,row.role); } catch { /* sans droit de consultation */ }
    }
    people=pupils.rows.map(row=>({...row,subtitle:roles.get(row.id)||row.class_name}));
    // Toutes les classes : rangées par classe puis par nom, comme on distribue les cartes.
    if(!classId) people.sort((a,b)=>a.class_name.localeCompare(b.class_name,"fr",{numeric:true})||a.last_name.localeCompare(b.last_name,"fr")||a.first_name.localeCompare(b.first_name,"fr"));
    drawPeople(); preview();
  }
  fill();
  form.addEventListener("input",()=>{ read(); preview(); });
  form.addEventListener("change",()=>{ read(); fill(); preview(); });
  filters.addEventListener("submit",event=>event.preventDefault());
  filters.elements.q.addEventListener("input",drawPeople);
  filters.elements.class.addEventListener("change",()=>{ selection.clear(); load().catch(error=>toast(error.message,"error")); });
  $("#labels-preview",target).addEventListener("click",event=>{
    const slot=event.target.closest("[data-slot]")?.dataset.slot;
    if(!slot) return;
    form.elements.start.value=slot; read(); preview();
  });
  $("#labels-pdf",target).addEventListener("click",async()=>{
    try {
      await gestion("export","POST",{type:"badges"});
      const t=template(), card=t.id==="cartes"||t.h>=50;
      const bytes=labelsPdf(layout(chosen(),t,{...settings,card}).pages);
      const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
      const anchor=document.createElement("a");
      anchor.href=url; anchor.download=`Cartes-CDI-${t.id}.pdf`; anchor.click();
      setTimeout(()=>URL.revokeObjectURL(url),60_000);
      toast("PDF prêt : imprimez-le en taille réelle (100 %).");
    } catch(error) { toast(error.message,"error"); }
  });
  await load();
}
