// Import unifié (v1.21) : élèves, profs et personnels dans un seul assistant, groupes Pronote, journal et annulation du dernier import.
// Les fichiers sont lus dans le navigateur : seuls nom, prénom, classe, identifiant, groupes et discipline ou fonction sont envoyés.
import { api, csvRows, day, e, icon, notice, siecleRows, time } from "./shared.js";
import { staffCsvRows, stsRows } from "./staff.js";
import { button } from "./schedule.js";

const $=(q,root=document)=>root.querySelector(q);
const $$=(q,root=document)=>[...root.querySelectorAll(q)];
const gestion=(path,method,body)=>api("/gestion/"+path,method,body);
const plural=(n,one,many=one+"s")=>`${n} ${n>1?many:one}`;
const simplify=value=>String(value??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const KINDS={
  eleves:{title:"Élèves",hint:"Pronote (export des élèves, avec les groupes), SIECLE (XML ou CSV) ou tableur : Nom, Prénom, Classe."},
  prof:{title:"Professeurs",hint:"STS-Web (XML) ou tableur : Nom, Prénom, Discipline, Classes, Identifiant."},
  personnel:{title:"Personnels",hint:"STS-Web (XML) ou tableur : Nom, Prénom, Fonction, Identifiant."},
  services:{title:"Services Pronote",hint:"Export Pronote des services (EXP_SERVICE) : profs, disciplines, classes et groupes."},
};

// Lecture d’un tableau CSV (séparateur deviné, guillemets) : grille de cellules.
export function csvGrid(text) {
  const source=String(text).replace(/^\uFEFF/,"");
  const firstLine=source.split(/\r?\n/,1)[0];
  const separator=[";","\t",","].sort((a,b)=>firstLine.split(b).length-firstLine.split(a).length)[0];
  const grid=[]; let row=[], cell="", quoted=false;
  for(let i=0;i<source.length;i++) {
    const char=source[i];
    if(quoted) { if(char==='"'&&source[i+1]==='"'){cell+='"';i++;} else if(char==='"') quoted=false; else cell+=char; }
    else if(char==='"'&&!cell.trim()) quoted=true;
    else if(char===separator){row.push(cell.trim());cell="";}
    else if(char==="\n"||char==="\r"){ if(char==="\r"&&source[i+1]==="\n") i++; row.push(cell.trim()); grid.push(row); row=[]; cell=""; }
    else cell+=char;
  }
  row.push(cell.trim()); grid.push(row);
  return grid.filter(fields=>fields.some(Boolean));
}
const title=value=>value.toLocaleLowerCase("fr").replace(/(^|[\s'’-])\p{L}/gu,match=>match.toLocaleUpperCase("fr"));
// « ALLEMAND LV2 » → « Allemand LV2 » : les mots de quatre lettres ou plus prennent une majuscule initiale.
const SMALL_WORDS=new Set(["et","de","des","du","la","le","les","en","au","aux","à"]), SHORT_WORDS=new Set(["vie","art","bts"]);
export function subjectLabel(value) {
  return String(value??"").trim().split(/\s+/).map((word,index)=>{
    if(word!==word.toLocaleUpperCase("fr")||!/^[\p{L}'’-]+$/u.test(word)) return word;
    const lower=word.toLocaleLowerCase("fr");
    if(index>0&&SMALL_WORDS.has(lower)) return lower;
    return word.length>=4||SHORT_WORDS.has(lower)?title(word):word;
  }).join(" ");
}
// « M. GROSSE YOANN » ou « M. LECLERCQ Olivier » : civilité retirée, NOM en capitales puis prénom.
// Tout en capitales : le dernier mot est pris pour le prénom (repéré comme « deviné » dans l’aperçu).
export function personName(value) {
  const words=String(value??"").trim().replace(/^(m\.|mme|mlle|mr\.?|monsieur|madame|mademoiselle)\s+/i,"").split(/\s+/).filter(Boolean);
  if(words.length<2) return null;
  const lower=words.findIndex(word=>word!==word.toLocaleUpperCase("fr"));
  if(lower>0) return {last_name:title(words.slice(0,lower).join(" ")),first_name:words.slice(lower).join(" "),guessed:false};
  return {last_name:title(words.slice(0,-1).join(" ")),first_name:title(words.at(-1)),guessed:true};
}
// Export Pronote des services : une ligne par service (matière, classes, groupe, profs). Regroupé par prof.
export function servicesRows(text) {
  const grid=csvGrid(text);
  const head=(grid[0]??[]).map(simplify);
  const col=(...names)=>head.findIndex(name=>names.includes(name));
  const columns={subject:col("matiere","libellematiere"),classes:col("classes","classe"),group:col("groupes","groupe"),profs:col("profs","professeurs","prof","enseignants")};
  if(columns.profs<0||(columns.classes<0&&columns.group<0)) throw new Error("Le fichier doit contenir les colonnes Profs et Classes ou Groupes (export Pronote des services).");
  const people=new Map(), groups=new Map();
  for(const fields of grid.slice(1)) {
    const group=columns.group>=0?(fields[columns.group]??"").trim():"";
    const classes=columns.classes>=0?(fields[columns.classes]??"").split(/\s*,\s*/).filter(Boolean):[];
    const subject=columns.subject>=0?subjectLabel(fields[columns.subject]):"";
    for(const raw of (fields[columns.profs]??"").split(/\s*,\s*/).filter(Boolean)) {
      const name=personName(raw);
      if(!name) continue;
      const key=simplify(name.last_name+name.first_name);
      if(!people.has(key)) people.set(key,{...name,roles:new Set(),classes:new Set(),groups:new Set()});
      const person=people.get(key);
      if(subject) person.roles.add(subject);
      classes.forEach(item=>person.classes.add(item));
      if(group) { person.groups.add(group); if(!groups.has(group)) groups.set(group,new Set()); groups.get(group).add(key); }
    }
  }
  const rows=[...people.values()].map(person=>({last_name:person.last_name,first_name:person.first_name,role:[...person.roles].join(", "),
    classes:[...person.classes],groups:[...person.groups],guessed:person.guessed}));
  return {rows,groups:new Map([...groups].map(([name,set])=>[name,set.size]))};
}
// Type de fichier deviné d’après son contenu.
export function detectKind(text) {
  if(/^\s*<\?xml/.test(text)||/<\s*(STS_EDT|BEE_ELEVES|ELEVES|INDIVIDUS)\b/i.test(text.slice(0,4000))) return /INDIVIDU/i.test(text)?"sts":"siecle";
  const head=text.replace(/^\uFEFF/,"").split(/\r?\n/,1)[0].split(/[;,\t]/).map(simplify);
  if(head.includes("profs")&&(head.includes("matiere")||head.includes("groupes"))) return "services";
  if(head.some(name=>["classe","classes","division","divisions","eleve"].includes(name))&&!head.some(name=>["discipline","fonction"].includes(name))) return "eleves";
  if(head.includes("fonction")) return "personnel";
  if(head.includes("discipline")||head.includes("matiere")) return "prof";
  return "eleves";
}
async function readText(file) {
  if(!file) throw new Error("Choisissez un fichier.");
  const xml=/\.xml$/i.test(file.name);
  if(file.size>(xml?25_000_000:5_000_000)) throw new Error(xml?"Le fichier dépasse 25 Mo.":"Le fichier dépasse 5 Mo.");
  const bytes=await file.arrayBuffer();
  try { return new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
  catch { return new TextDecoder(xml?"iso-8859-15":"windows-1252").decode(bytes); }
}

function summaryText(summary={}) {
  const parts=[];
  if(summary.added) parts.push(plural(summary.added,"ajout"));
  if(summary.updated) parts.push(plural(summary.updated,"mise à jour","mises à jour"));
  if(summary.classes) parts.push(plural(summary.classes,"classe créée","classes créées"));
  if(summary.groups) parts.push(plural(summary.groups,"groupe"));
  if(summary.retired) parts.push(plural(summary.retired,"élève retiré","élèves retirés"));
  return parts.join(" · ")||"Aucun changement";
}

export async function renderImport(target, { section, toast, confirmDialog }) {
  const params=new URLSearchParams(location.search);
  let kind=Object.hasOwn(KINDS,params.get("type")??"")?params.get("type"):"eleves";
  target.innerHTML=section("Importer","Un seul assistant pour les élèves, les profs et les personnels : Pronote, SIECLE, STS-Web ou tableur.")
    +`<div class="import-grid">
    <section class="panel panel-body import-main"><h2>Fichier à importer</h2>
      <form class="stack" id="import-form">
        <fieldset class="import-kinds"><legend>Le fichier contient</legend>
          <div class="import-kind-grid" role="radiogroup">${Object.entries(KINDS).map(([key,info])=>`<label class="import-kind"><input type="radio" name="kind" value="${key}" ${key===kind?"checked":""}>
            <span><b>${e(info.title)}</b><small>${e(info.hint)}</small></span></label>`).join("")}</div>
          <p class="hint" id="import-detected" hidden></p></fieldset>
        <label class="file-box"><span class="icon-box">${icon("upload")}</span><strong>Choisir un fichier CSV ou XML</strong><p class="hint">Jusqu’à 5 000 élèves ou 2 000 profs et personnels par fichier</p>
          <input type="file" name="file" accept=".csv,.tsv,.txt,.xml,text/csv,text/tab-separated-values,application/xml,text/xml" required></label>
        <div id="import-read" aria-live="polite"></div>
        <div id="import-options"></div>
        <div id="import-preview" aria-live="polite"></div>
        <div class="form-actions">${button("Recommencer","refresh",'id="import-reset" hidden')}<button class="btn primary" type="submit" disabled>${icon("search")} Vérifier le fichier</button></div>
      </form>
    </section>
    <aside class="panel panel-body import-aside"><h2>Depuis Pronote</h2>
      <p class="subtle"><b>Élèves et groupes</b> : client Pronote, menu <i>Imports/Exports → TXT/CSV/XML → Exporter un fichier texte</i>, type <b>Élèves</b>, avec les champs Nom, Prénom, Classes, <b>Groupes</b> et Ident.</p>
      <p class="subtle"><b>Profs des groupes</b> : même menu, type <b>Services</b> (matière, classes, groupes, profs).</p>
      <p class="subtle">TiceCDI ne lit que les nom, prénom, classe, groupes, identifiant et discipline ou fonction : les autres colonnes de l’export (adresses, responsables, mots de passe ENT, santé…) restent sur votre poste.</p>
      <p class="subtle">Les élèves sortis de l’établissement ou sans classe sont ignorés. Un import se vérifie avant d’être appliqué et <b>le dernier import peut être annulé</b>.</p>
      ${button("Modèle CSV élèves","download",'id="import-sample"')}
    </aside></div>
    <section class="panel table-panel"><div class="table-top"><h2>Derniers imports</h2></div><div id="import-journal"><p class="hint">Chargement…</p></div></section>`;
  const form=$("#import-form",target), submit=$("[type=submit]",form), read=$("#import-read",target), options=$("#import-options",target), preview=$("#import-preview",target);
  let parsed=null, checked=false;
  const reset=()=>{ checked=false; preview.innerHTML=""; submit.innerHTML=icon("search")+" Vérifier le fichier"; };

  function groupPicker(groups, unit) {
    const list=[...groups].sort((a,b)=>a[0].localeCompare(b[0],"fr",{numeric:true}));
    return `<details class="import-groups" ${list.length<=30?"open":""}><summary>${plural(list.length,"groupe")} dans le fichier</summary>
      <div class="import-group-tools"><input class="input" type="search" id="group-filter" placeholder="Filtrer les groupes" aria-label="Filtrer les groupes">
        ${button("Tout cocher","check",'data-groups="all"',"secondary tiny")}${button("Tout décocher","close",'data-groups="none"',"secondary tiny")}</div>
      <div class="import-group-list">${list.map(([name,count])=>`<label class="check-line"><input type="checkbox" name="group" value="${e(name)}" checked><span>${e(name)}</span><small class="subtle">${plural(count,unit)}</small></label>`).join("")}</div></details>`;
  }
  function bindGroupPicker() {
    const filter=$("#group-filter",options);
    filter?.addEventListener("input",()=>{ const q=simplify(filter.value); $$(".import-group-list .check-line",options).forEach(line=>{line.hidden=Boolean(q)&&!simplify(line.textContent).includes(q);}); });
    options.addEventListener("click",event=>{
      const mode=event.target.closest("[data-groups]")?.dataset.groups; if(!mode) return;
      $$(".import-group-list .check-line",options).filter(line=>!line.hidden).forEach(line=>{ line.querySelector("input").checked=mode==="all"; });
      reset();
    });
  }
  const selectedGroups=()=>new Set($$("input[name=group]:checked",options).map(input=>input.value));

  // Lignes et options envoyées au serveur selon le type de fichier.
  function batches() {
    if(!parsed) throw new Error("Choisissez un fichier.");
    if(parsed.kind==="eleves") {
      const withGroups=form.elements.groups?.checked, keep=selectedGroups();
      const rows=parsed.rows.map(({left,groups,...row})=>withGroups&&groups?{...row,groups:groups.filter(name=>keep.has(name))}:row);
      return [["import",{rows,source:parsed.source,retire_missing:Boolean(form.elements.retire?.checked)}]];
    }
    if(parsed.kind==="services") {
      const withGroups=form.elements.groups?.checked, keep=selectedGroups(), roles=form.elements.roles?.checked;
      const rows=parsed.rows.map(({guessed,...row})=>({...row,role:roles?row.role:"",classes:roles?row.classes:[],groups:withGroups?row.groups.filter(name=>keep.has(name)):[]}));
      return [["personnels/import",{kind:"prof",rows,source:"Services Pronote",create:Boolean(form.elements.create?.checked)}]];
    }
    return Object.entries(parsed.staff).filter(([,rows])=>rows.length).map(([who,rows])=>["personnels/import",{kind:who,rows,source:parsed.source}]);
  }

  async function load(file) {
    parsed=null; reset(); options.innerHTML=""; read.innerHTML=""; submit.disabled=true;
    if(!file) return;
    try {
      const text=await readText(file);
      const detected=detectKind(text);
      if(["eleves","prof","personnel","services"].includes(detected) && detected!==kind && !form.dataset.manual) {
        kind=detected; form.querySelector(`[name=kind][value="${kind}"]`).checked=true;
        $("#import-detected",target).hidden=false; $("#import-detected",target).textContent="Type reconnu automatiquement : "+KINDS[kind].title+". Vous pouvez le changer.";
      }
      if(detected==="sts") {
        const staff=stsRows(text);
        parsed={kind:"staff",source:"STS-Web",staff};
        read.innerHTML=notice(`Fichier STS-Web lu : ${plural(staff.prof.length,"prof")} et ${plural(staff.personnel.length,"personnel")}.`);
      } else if(kind==="eleves" || detected==="siecle") {
        const all=detected==="siecle"?siecleRows(text):csvRows(text);
        const noClass=all.filter(row=>!row.class_name).length, left=all.filter(row=>row.left&&row.class_name).length;
        const rows=all.filter(row=>row.class_name&&!row.left);
        if(!rows.length) throw new Error("Aucun élève avec une classe dans ce fichier.");
        const groups=new Map();
        for(const row of rows) for(const name of row.groups??[]) groups.set(name,(groups.get(name)??0)+1);
        parsed={kind:"eleves",source:all.format,rows};
        read.innerHTML=notice(`Format reconnu : ${all.format}. ${plural(rows.length,"élève")} à importer`+(noClass?` · ${plural(noClass,"ligne")} sans classe ignorée${noClass>1?"s":""}`:"")
          +(left?` · ${plural(left,"élève sorti","élèves sortis")} de l’établissement ignoré${left>1?"s":""}`:"")+".");
        options.innerHTML=`<fieldset class="settings-options"><legend>Options</legend>
          ${groups.size?`<label class="check-line"><input type="checkbox" name="groups" checked> Créer et mettre à jour les groupes (colonne Groupes)</label>
            <p class="hint">Chaque groupe coché reprend exactement les élèves du fichier. Les profs rattachés aux groupes sont conservés.</p>${groupPicker(groups,"élève")}`:""}
          <label class="check-line"><input type="checkbox" name="retire"> Retirer de la borne les élèves absents du fichier</label>
          <p class="hint">À cocher avec un export complet (rentrée, départs) : les fiches retirées restent consultables et réactivables. Les profs et personnels ne sont pas concernés.</p></fieldset>`;
      } else if(kind==="services") {
        const services=servicesRows(text);
        if(!services.rows.length) throw new Error("Aucun prof trouvé dans ce fichier.");
        const guessed=services.rows.filter(row=>row.guessed).length;
        parsed={kind:"services",rows:services.rows};
        read.innerHTML=notice(`Services Pronote lus : ${plural(services.rows.length,"prof")}, ${plural(services.groups.size,"groupe")}.`
          +(guessed?` Pour ${plural(guessed,"nom")} écrit${guessed>1?"s":""} tout en capitales, le dernier mot est pris pour le prénom : une fiche existante est retrouvée quel que soit l’ordre.`:""));
        options.innerHTML=`<fieldset class="settings-options"><legend>Options</legend>
          <label class="check-line"><input type="checkbox" name="groups" checked> Rattacher les profs à leurs groupes (groupes créés s’ils manquent)</label>
          ${services.groups.size?groupPicker(services.groups,"prof"):""}
          <label class="check-line"><input type="checkbox" name="roles" checked> Mettre à jour les disciplines et ajouter les classes des profs</label>
          <label class="check-line"><input type="checkbox" name="create" checked> Créer les fiches des profs absents de TiceCDI</label>
          <p class="hint">Décoché, seuls les profs déjà présents (import STS-Web, ajout manuel) sont mis à jour.</p></fieldset>`;
      } else {
        const rows=staffCsvRows(text);
        if(!rows.length) throw new Error("Aucune fiche trouvée dans ce fichier.");
        parsed={kind:"staff",source:"Tableur",staff:{prof:kind==="prof"?rows:[],personnel:kind==="personnel"?rows:[]}};
        read.innerHTML=notice(`Fichier lu : ${plural(rows.length,kind==="prof"?"prof":"personnel")}.`);
      }
      bindGroupPicker();
      submit.disabled=false;
      $("#import-reset",target).hidden=false;
    } catch(error) { read.innerHTML=notice(error.message,"error"); }
  }

  async function journal() {
    const box=$("#import-journal",target);
    try {
      const {rows}=await gestion("imports");
      box.innerHTML=rows.length?`<div class="scroll-table"><table><thead><tr><th scope="col">Date</th><th scope="col">Import</th><th scope="col">Résultat</th><th scope="col">État</th></tr></thead><tbody>
        ${rows.map(row=>`<tr><td>${day(row.at)} à ${time(row.at)}<small>${e(row.actor)}</small></td><td><strong>${e(row.label)}</strong>${row.source?`<small>${e(row.source)}</small>`:""}</td>
          <td>${e(summaryText(row.summary))}</td>
          <td>${row.undone_at?`<span class="pill pill-gray">Annulé le ${day(row.undone_at)}</span><small>par ${e(row.undone_by)}</small>`
            :row.can_undo?button("Annuler cet import","previous",`data-undo="${e(row.id)}"`,"secondary tiny"):'<span class="subtle">—</span>'}</td></tr>`).join("")}</tbody></table></div>
        <p class="hint table-note">Seul le dernier import s’annule, pendant 30 jours : les fiches et groupes qu’il a créés vont dans la corbeille, les fiches et groupes modifiés retrouvent leur état d’avant.</p>`
        :`<div class="empty"><span class="icon-box">${icon("upload")}</span><strong>Aucun import</strong><p>Les imports apparaîtront ici avec leur résultat.</p></div>`;
    } catch(error) { box.innerHTML=notice(error.message,"error"); }
  }
  $("#import-journal",target).addEventListener("click",event=>{
    const id=event.target.closest("[data-undo]")?.dataset.undo;
    if(id) confirmDialog("Annuler le dernier import","Les fiches et groupes créés par cet import iront dans la corbeille ; les fiches et groupes modifiés retrouveront leur état d’avant l’import.",
      "Annuler l’import",()=>gestion("imports/"+id+"/annuler","POST",{}),"Import annulé.",journal);
  });

  form.addEventListener("change",event=>{
    if(event.target.name==="kind") { kind=event.target.value; form.dataset.manual="1"; $("#import-detected",target).hidden=true; load(form.elements.file.files[0]); }
    else if(event.target.name==="file") { delete form.dataset.manual; load(form.elements.file.files[0]); }
    else if(event.target.closest("#import-options")) reset();
  });
  $("#import-reset",target).addEventListener("click",()=>{ form.reset(); delete form.dataset.manual; parsed=null; reset(); options.innerHTML=""; read.innerHTML=""; submit.disabled=true; $("#import-reset",target).hidden=true;
    form.querySelector(`[name=kind][value="${kind}"]`).checked=true; });
  $("#import-sample",target).addEventListener("click",()=>{
    const file=new Blob(["\uFEFFNom;Prénom;Classe;Groupes;Identifiant externe\r\nMartin;Camille;6e A;Club lecture, 6e A Anglais G1;EXEMPLE-01\r\nBernard;Noé;5e B;;EXEMPLE-02\r\n"],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(file), anchor=document.createElement("a");
    anchor.download="modele-import-cdi.csv"; anchor.href=url; anchor.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    submit.disabled=true;
    try {
      const work=batches(), results=[];
      for(const [path,body] of work) results.push([body.kind??"eleves",await gestion(path,"POST",{...body,preview:!checked})]);
      const describe=([who,result])=>{
        const label=who==="eleves"?"Élèves":KINDS[who].title, parts=[`${plural(result.added,"ajout")}`,`${plural(result.updated,"mise à jour","mises à jour")}`];
        if(result.classes) parts.push(plural(result.classes,"nouvelle classe","nouvelles classes"));
        if(result.groups) parts.push(`${plural(result.groups,"groupe")}${result.new_groups?` dont ${result.new_groups} nouveau${result.new_groups>1?"x":""}`:""}`);
        if(result.retired) parts.push(plural(result.retired,"élève retiré","élèves retirés"));
        if(result.not_found) parts.push(plural(result.not_found,"prof absent ignoré","profs absents ignorés"));
        if(result.unknown_classes) parts.push(plural(result.unknown_classes,"classe inconnue ignorée","classes inconnues ignorées"));
        if(result.skipped) parts.push(plural(result.skipped,"doublon ignoré","doublons ignorés"));
        return `${label} : ${parts.join(", ")}.`;
      };
      const errors=results.flatMap(([,result])=>result.errors??[]);
      if(errors.length) {
        preview.innerHTML=notice("Corrigez les lignes signalées dans le fichier, puis choisissez-le à nouveau.","error")
          +`<div class="preview-info"><ol>${errors.slice(0,100).map(row=>`<li>Ligne ${row.line} · ${e(row.message)}</li>`).join("")}</ol></div>`;
        return;
      }
      if(!checked) {
        checked=true;
        preview.innerHTML=notice("Vérification terminée. "+results.map(describe).join(" "));
        submit.innerHTML=icon("check")+" Importer";
      } else {
        preview.innerHTML=notice("Import terminé. "+results.map(describe).join(" ")+" Il peut être annulé dans « Derniers imports ».","success");
        toast("Import terminé.");
        checked=false; parsed=null; form.reset(); options.innerHTML=""; read.innerHTML=""; submit.innerHTML=icon("search")+" Vérifier le fichier";
        await journal();
        return;
      }
    } catch(error) { preview.innerHTML=notice(error.message,"error"); checked=false; submit.innerHTML=icon("search")+" Vérifier le fichier"; }
    finally { if(parsed) submit.disabled=false; }
  });
  if(params.get("type")) form.dataset.manual="1";
  await journal();
}
