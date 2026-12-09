// Profs et personnels (v1.20) : annuaire, fiche (discipline ou fonction, classes du prof), import CSV ou STS-Web,
// et choix des accompagnateurs d'une classe sur la fiche d'appel.
import { api, e, fullName, icon, notice } from "./shared.js";
import { button } from "./schedule.js";

const $=(q,root=document)=>root.querySelector(q);
const $$=(q,root=document)=>[...root.querySelectorAll(q)];
const gestion=(path,method,body)=>api("/gestion/"+path,method,body);
const pill=(text,tone="gray")=>`<span class="pill pill-${tone}">${e(text)}</span>`;
const table=(heads,rows)=>`<div class="scroll-table"><table><thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const kinds={prof:{one:"professeur",title:"Professeurs",role:"Discipline",placeholder:"Ex. Mathématiques"},
  personnel:{one:"personnel",title:"Personnels",role:"Fonction",placeholder:"Ex. CPE, AED, AESH"}};
const disciplines=["Allemand","Anglais","Arts plastiques","Documentation","Économie-gestion","Éducation musicale","EPS","Espagnol","Français","Histoire-géographie",
  "Italien","Latin","Lettres","Mathématiques","NSI","Philosophie","Physique-chimie","SES","SVT","Sciences de l’ingénieur","Technologie","ULIS","SEGPA"];
const functions=["AED","AESH","Agent","Assistante sociale","CPE","Direction","Documentaliste","Infirmière","Intendance","Psychologue de l’Éducation nationale","Secrétariat","Service civique"];
// Fonctions STS-Web : « ENS » = enseignant ; les autres sont des personnels.
const stsFunctions={DIR:"Direction",EDU:"CPE",DOC:"Documentaliste",SUR:"AED",ADF:"Administration",AED:"AED",ASE:"AESH",MDS:"Médico-social",
  INF:"Infirmière",SOC:"Assistante sociale",PSY:"Psychologue de l’Éducation nationale",LAB:"Laboratoire",OUV:"Agent",ORI:"Orientation",CTR:"Contractuel"};

// Fichier CSV (Pronote, tableur…) : colonnes reconnues d'après l'en-tête.
export function staffCsvRows(text) {
  const lines=text.replace(/^﻿/,"").split(/\r?\n/).filter(line=>line.trim());
  if(lines.length<2) return [];
  const separator=[";","\t",","].map(sep=>[sep,lines[0].split(sep).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const split=line=>{
    const out=[]; let cell="", quoted=false;
    for(let i=0;i<line.length;i++) {
      const char=line[i];
      if(quoted) { if(char==='"'&&line[i+1]==='"'){cell+='"';i++;} else if(char==='"') quoted=false; else cell+=char; }
      else if(char==='"') quoted=true; else if(char===separator){out.push(cell);cell="";} else cell+=char;
    }
    out.push(cell); return out.map(value=>value.trim());
  };
  const head=split(lines[0]).map(cell=>cell.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase());
  const find=(...patterns)=>head.findIndex(cell=>patterns.some(pattern=>pattern.test(cell)));
  const columns={last:find(/^nom( d.usage| de famille)?$/,/^nom/),first:find(/^prenom/),role:find(/discipline|matiere|fonction|specialite/),
    classes:find(/classes?|divisions?/),ref:find(/identifiant|^id$|numen|login/)};
  if(columns.last<0||columns.first<0) throw new Error("Le fichier doit contenir les colonnes Nom et Prénom.");
  return lines.slice(1).map(split).map(cells=>({last_name:cells[columns.last]??"",first_name:cells[columns.first]??"",
    role:columns.role>=0?cells[columns.role]:"",classes:columns.classes>=0?cells[columns.classes]:"",external_id:columns.ref>=0?cells[columns.ref]:""}))
    .filter(row=>row.last_name||row.first_name);
}
// Export STS-Web (XML) : analysé dans le navigateur, seuls nom, prénom, discipline ou fonction, classes et identifiant sont envoyés.
export function stsRows(xml) {
  const doc=new DOMParser().parseFromString(xml,"application/xml");
  if(doc.getElementsByTagName("parsererror").length) throw new Error("Le fichier XML est illisible.");
  const people=[...doc.getElementsByTagName("INDIVIDU")];
  if(!people.length) throw new Error("Aucun personnel trouvé : choisissez l’export STS-Web (emploi du temps) au format XML.");
  const text=(node,tag)=>node.getElementsByTagName(tag)[0]?.textContent?.trim()??"";
  const divisions=new Map();
  for(const division of doc.getElementsByTagName("DIVISION")) {
    const code=division.getAttribute("CODE"); if(!code) continue;
    for(const teacher of division.getElementsByTagName("ENSEIGNANT")) {
      const id=teacher.getAttribute("ID"); if(!id) continue;
      if(!divisions.has(id)) divisions.set(id,new Set());
      divisions.get(id).add(code);
    }
  }
  const title=value=>value.toLowerCase().replace(/(^|[\s'-])\p{L}/gu,match=>match.toUpperCase());
  const rows={prof:[],personnel:[]};
  for(const person of people) {
    const id=person.getAttribute("ID")??"", fonction=text(person,"FONCTION").toUpperCase();
    const last=text(person,"NOM_USAGE")||text(person,"NOM_PATRONYMIQUE"), first=text(person,"PRENOM");
    if(!last||!first) continue;
    const discipline=person.getElementsByTagName("DISCIPLINE")[0];
    const base={last_name:title(last),first_name:title(first),external_id:id?"STS-"+id:""};
    if(fonction==="ENS"||(!fonction&&discipline)) rows.prof.push({...base,role:discipline?title(text(discipline,"LIBELLE_COURT")):"",classes:[...(divisions.get(id)??[])]});
    else rows.personnel.push({...base,role:stsFunctions[fonction]??fonction,classes:[]});
  }
  return rows;
}

function staffDialog(context, kind, row, classes, refresh) {
  const { dialogForm }=context;
  const info=kinds[kind];
  const linked=new Set((row?.classes??[]).map(item=>item.id));
  dialogForm(row?`Modifier la fiche ${info.one}`:`Ajouter un ${info.one}`,`<div class="form-grid">
      <label class="field"><span>Nom</span><input name="last_name" value="${e(row?.last_name)}" maxlength="75" required></label>
      <label class="field"><span>Prénom</span><input name="first_name" value="${e(row?.first_name)}" maxlength="75" required></label></div>
    <label class="field"><span>${info.role} <small>facultatif</small></span><input name="role" value="${e(row?.role)}" maxlength="60" list="staff-roles" placeholder="${info.placeholder}">
      <datalist id="staff-roles">${(kind==="prof"?disciplines:functions).map(item=>`<option value="${e(item)}">`).join("")}</datalist></label>
    ${kind==="prof"?`<fieldset class="settings-options"><legend>Classes du professeur</legend>
      <p class="hint">Le professeur est proposé en premier quand l’une de ces classes vient au CDI.</p>
      <input class="input" type="search" id="class-filter" placeholder="Filtrer les classes" aria-label="Filtrer les classes">
      <div class="staff-classes" id="staff-classes">${classes.map(item=>`<label class="check-line"><input type="checkbox" name="class_ids" value="${e(item.id)}" ${linked.has(item.id)?"checked":""}><span>${e(item.name)}</span></label>`).join("")||'<p class="hint">Aucune classe enregistrée.</p>'}</div></fieldset>`:""}
    <label class="field"><span>Identifiant externe <small>facultatif</small></span><input name="external_id" value="${e(row?.external_id)}" maxlength="120"><small>Sert à retrouver la fiche lors des prochains imports.</small></label>`,
    row?"Enregistrer":"Ajouter",form=>{
      const data=Object.fromEntries(new FormData(form));
      const body={kind,first_name:data.first_name,last_name:data.last_name,role:data.role,external_id:data.external_id};
      if(kind==="prof") body.class_ids=new FormData(form).getAll("class_ids");
      return gestion("personnels"+(row?"/"+row.id:""),row?"PATCH":"POST",body);
    },{success:row?"Fiche mise à jour.":"Fiche ajoutée. Sa carte CDI est dans Codes-barres.",refresh,
      ready:form=>{
        const filter=$("#class-filter",form);
        filter?.addEventListener("input",()=>{ const q=filter.value.trim().toLowerCase();
          $$("#staff-classes .check-line",form).forEach(line=>{line.hidden=Boolean(q)&&!line.textContent.toLowerCase().includes(q);}); });
      }});
}

function importDialog(context, refresh) {
  const { dialogForm, toast }=context;
  let parsed=null, previewed=false;
  dialogForm("Importer des profs et personnels",`<p class="hint">Fichier <b>STS-Web</b> (export XML de l’emploi du temps : profs avec discipline et classes, personnels avec fonction) ou <b>CSV</b> avec les colonnes Nom, Prénom et, au choix, Discipline ou Fonction, Classes (séparées par des virgules) et Identifiant.</p>
    <label class="field"><span>Pour un fichier CSV, ce sont des</span><select name="kind"><option value="prof">Professeurs</option><option value="personnel">Personnels</option></select></label>
    <label class="file-box"><span class="icon-box">${icon("upload")}</span><strong>Choisir un fichier CSV ou XML</strong><input type="file" name="file" accept=".csv,.txt,.tsv,.xml,text/csv,application/xml,text/xml" required></label>
    <div id="staff-preview" aria-live="polite"></div>`,"Vérifier le fichier",async form=>{
      if(!parsed) throw new Error("Choisissez un fichier.");
      const batches=Object.entries(parsed).filter(([,rows])=>rows.length);
      if(!batches.length) throw new Error("Aucune fiche à importer dans ce fichier.");
      const results=[];
      for(const [kind,rows] of batches) results.push([kind,await gestion("personnels/import","POST",{kind,rows,preview:!previewed})]);
      if(!previewed) {
        previewed=true;
        $("#staff-preview",form).innerHTML=results.map(([kind,result])=>notice(`${kinds[kind].title} : ${result.added} à ajouter, ${result.updated} à mettre à jour`
          +(result.skipped?`, ${result.skipped} doublon(s) ignoré(s)`:"")+(result.unknown_classes?`, ${result.unknown_classes} classe(s) inconnue(s) ignorée(s)`:"")+"."
          +(result.errors.length?` ${result.errors.length} ligne(s) à corriger : `+result.errors.slice(0,5).map(error=>`ligne ${error.line} (${error.message})`).join(", "):""),
          result.errors.length?"error":"")).join("");
        $("[type=submit]",form).textContent="Importer";
        const blocked=results.some(([,result])=>result.errors.length);
        throw Object.assign(new Error(blocked?"Corrigez les lignes signalées dans le fichier, puis choisissez-le à nouveau.":"Vérifiez le résumé puis cliquez sur « Importer »."),{soft:!blocked});
      }
      return results.map(([kind,result])=>`${kinds[kind].title} : ${result.added} ajouté(s), ${result.updated} mis à jour`).join(" · ");
    },{refresh,ready:form=>{
      form.elements.file.addEventListener("change",async()=>{
        previewed=false; parsed=null;
        $("[type=submit]",form).textContent="Vérifier le fichier";
        $("#staff-preview",form).innerHTML="";
        const file=form.elements.file.files[0];
        if(!file) return;
        try {
          if(file.size>25_000_000) throw new Error("Le fichier dépasse 25 Mo.");
          const bytes=await file.arrayBuffer();
          let text; try { text=new TextDecoder("utf-8",{fatal:true}).decode(bytes); } catch { text=new TextDecoder("windows-1252").decode(bytes); }
          parsed=/\.xml$/i.test(file.name)||/^\s*<\?xml/.test(text) ? stsRows(text) : {[form.elements.kind.value]:staffCsvRows(text)};
          const counts=Object.entries(parsed).filter(([,rows])=>rows.length).map(([kind,rows])=>`${rows.length} ${kinds[kind].title.toLowerCase()}`).join(" et ");
          $("#staff-preview",form).innerHTML=notice(counts?`Fichier lu : ${counts}.`:"Aucune fiche trouvée dans ce fichier.",counts?"":"error");
        } catch(error) { $("#staff-preview",form).innerHTML=notice(error.message,"error"); }
      });
      form.elements.kind.addEventListener("change",()=>form.elements.file.dispatchEvent(new Event("change")));
    }});
  void toast;
}

export async function renderStaff(target, context) {
  const { section, can, confirmDialog, toast, readOnlyPill }=context;
  const params=new URLSearchParams(location.search);
  let kind=params.get("type")==="personnel"?"personnel":"prof", archived=false, query="";
  const classes=(await gestion("classes")).rows;
  const editable=can("eleves");
  target.innerHTML=section("Profs et personnels","Fiches des professeurs et des personnels : carte CDI pour la borne, discipline ou fonction, classes de chaque prof.",
    (editable?button("Ajouter","plus",'id="staff-new"',"primary"):readOnlyPill())+(can("import")?button("Importer","upload",'id="staff-import"'):""))
    +`<section class="panel table-panel"><div class="table-top">
      <div class="segmented" role="tablist" aria-label="Type de fiche">${Object.entries(kinds).map(([key,info])=>`<button type="button" role="tab" data-kind="${key}" aria-selected="${key===kind}">${info.title}</button>`).join("")}</div>
      <form class="filter-form" role="search" id="staff-filters"><label class="with-icon">${icon("search")}<input class="input" type="search" name="q" placeholder="Rechercher un nom, une discipline, une classe" aria-label="Rechercher"></label>
      ${editable?'<label class="check-line"><input type="checkbox" name="archived"> Fiches retirées</label>':""}</form></div><div id="staff-list"></div></section>
      <p class="hint">Les profs et personnels pointent à la borne avec leur carte CDI ou leur nom, sans prendre de place sur la jauge. Leurs cartes s’impriment dans <b>Codes-barres</b>.</p>`;
  let rows=[];
  async function load() {
    $("#staff-list",target).innerHTML='<p class="hint">Chargement…</p>';
    try { rows=(await gestion("personnels?"+new URLSearchParams({kind,archived:archived?"1":""}))).rows; draw(); }
    catch(error) { $("#staff-list",target).innerHTML=notice(error.message,"error"); }
  }
  function draw() {
    const words=query.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().split(/\s+/).filter(Boolean);
    const plain=value=>String(value??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
    const shown=rows.filter(row=>words.every(word=>plain(`${row.last_name} ${row.first_name} ${row.role} ${row.classes.map(c=>c.name).join(" ")}`).includes(word)));
    const info=kinds[kind];
    $("#staff-list",target).innerHTML=shown.length?table([info.title.slice(0,-1),info.role,...(kind==="prof"?["Classes"]:[]),...(editable?["Actions"]:[])],shown.map(row=>`<tr>
      <td><strong>${fullName(row)}</strong></td><td>${row.role?e(row.role):'<span class="subtle">—</span>'}</td>
      ${kind==="prof"?`<td><div class="pill-row">${row.classes.map(c=>pill(c.name)).join("")||'<span class="subtle">—</span>'}</div></td>`:""}
      ${editable?`<td><div class="button-row">${button("Modifier","edit",`data-edit="${e(row.id)}"`,"secondary tiny")}${archived?button("Réactiver","check",`data-restore="${e(row.id)}"`,"secondary tiny"):button("Retirer","trash",`data-remove="${e(row.id)}"`,"danger tiny")}</div></td>`:""}</tr>`))
      :`<div class="empty"><span class="icon-box">${icon("users")}</span><strong>Aucune fiche</strong><p>${rows.length?"Aucun résultat pour cette recherche.":`Ajoutez des ${info.title.toLowerCase()} ou importez un fichier STS-Web.`}</p></div>`;
  }
  $$("[data-kind]",target).forEach(tab=>tab.addEventListener("click",()=>{
    kind=tab.dataset.kind;
    $$("[data-kind]",target).forEach(node=>node.setAttribute("aria-selected",String(node===tab)));
    history.replaceState(null,"",location.pathname+(kind==="personnel"?"?type=personnel":"")+location.hash);
    load();
  }));
  const filters=$("#staff-filters",target);
  filters.addEventListener("submit",event=>event.preventDefault());
  filters.elements.q.addEventListener("input",()=>{query=filters.elements.q.value;draw();});
  filters.elements.archived?.addEventListener("change",()=>{archived=filters.elements.archived.checked;load();});
  $("#staff-new",target)?.addEventListener("click",()=>staffDialog(context,kind,null,classes,load));
  $("#staff-import",target)?.addEventListener("click",()=>importDialog(context,load));
  $("#staff-list",target).addEventListener("click",event=>{
    const edit=event.target.closest("[data-edit]")?.dataset.edit, remove=event.target.closest("[data-remove]")?.dataset.remove, restore=event.target.closest("[data-restore]")?.dataset.restore;
    const row=rows.find(item=>item.id===(edit??remove??restore));
    if(!row) return;
    if(edit) staffDialog(context,kind,row,classes,load);
    if(remove) confirmDialog("Retirer la fiche",`${row.first_name} ${row.last_name} ne pourra plus pointer à la borne. Sa présence en cours prendra fin.`,"Retirer",
      ()=>gestion("personnels/"+row.id,"DELETE"),"Fiche retirée.",load);
    if(restore) confirmDialog("Réactiver la fiche",`${row.first_name} ${row.last_name} pourra à nouveau utiliser sa carte CDI.`,"Réactiver",
      ()=>gestion("personnels/"+row.id,"PATCH",{first_name:row.first_name,last_name:row.last_name,role:row.role,external_id:row.external_id??"",reactivate:true}),"Fiche réactivée.",load,false);
  });
  void toast;
  await load();
}

// Accompagnateurs sur la fiche d'appel : profs de la classe proposés en premier, recherche parmi tous les adultes.
export function companionField(selected=[]) {
  return `<fieldset class="settings-options companion-field"><legend>Prof ou personnel qui accompagne <small>facultatif</small></legend>
    <p class="hint">Les profs de la classe sont proposés en premier. Ils sont comptés présents au CDI (sans prendre de place) et dans les statistiques.</p>
    <input class="input" type="search" id="companion-search" placeholder="Rechercher un prof ou un personnel" aria-label="Rechercher un accompagnateur" autocomplete="off">
    <div class="companion-list" id="companion-list" data-selected="${e(selected.join(","))}"><p class="hint">Chargement…</p></div></fieldset>`;
}
export function bindCompanions(form, classId) {
  const list=$("#companion-list",form), search=$("#companion-search",form);
  if(!list) return;
  let rows=[], version=0;
  const keep=new Set((list.dataset.selected||"").split(",").filter(Boolean));
  function draw() {
    for(const input of $$("input[name=staff_ids]",list)) { if(input.checked) keep.add(input.value); else keep.delete(input.value); }
    const q=search.value.trim().normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
    const plain=row=>`${row.first_name} ${row.last_name} ${row.role}`.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
    const shown=rows.filter(row=>keep.has(row.id)||(q?plain(row).includes(q):row.suggested)).slice(0,30);
    list.innerHTML=shown.length?shown.map(row=>`<label class="check-line"><input type="checkbox" name="staff_ids" value="${e(row.id)}" ${keep.has(row.id)?"checked":""}>
      <span>${fullName(row)}${row.role?` <small class="subtle">· ${e(row.role)}</small>`:""}</span>${row.suggested?pill("Prof de la classe","green"):pill(row.kind==="prof"?"Prof":"Personnel")}</label>`).join("")
      :`<p class="hint">${rows.length?(q?"Aucun adulte trouvé.":"Aucun prof rattaché à cette classe : recherchez un nom."):"Aucune fiche prof ou personnel : ajoutez-les dans « Profs et personnels »."}</p>`;
  }
  async function load(id) {
    const current=++version;
    try {
      const result=await gestion("personnels/accompagnateurs?"+new URLSearchParams({class:id??""}));
      if(current!==version) return;
      rows=result.rows; draw();
    } catch(error) { if(current===version) list.innerHTML=notice(error.message,"error"); }
  }
  search.addEventListener("input",draw);
  list.addEventListener("change",()=>{ for(const input of $$("input[name=staff_ids]",list)) { if(input.checked) keep.add(input.value); else keep.delete(input.value); } });
  load(classId);
  return load;
}
