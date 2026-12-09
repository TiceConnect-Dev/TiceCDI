// Analyse détaillée des statistiques (v1.20) : passages croisés par public, type de venue, niveau, classe, prof
// accompagnateur, discipline ou fonction, motif, jour, heure d'arrivée et durée de présence. Les filtres s'appliquent
// dans le navigateur sur les compteurs renvoyés par /api/gestion/statistiques/analyse (passages conservés + archives).
import { api, day, e, icon, notice } from "./shared.js";
import { button, saveFile } from "./schedule.js";
import { bindTips, columnChart, donutChart, rankChart } from "./charts.js";
import { levelOf } from "./attendance.js";

const $=(q,root=document)=>root.querySelector(q);
const fmt=new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1});
const n=value=>fmt.format(value);
const publics={eleve:"Élèves",prof:"Professeurs",personnel:"Personnels"};
const sources={individuel:"Venue individuelle",classe:"Avec la classe",groupe:"Avec un groupe"};
const durations=["Moins de 15 min","15 à 30 min","30 min à 1 h","1 à 2 h","Plus de 2 h"];
const weekdays=["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];
const hourLabel=h=>`${h} h`;
const minutes=(ms,count)=>count?Math.round(ms/count/60000):0;
const duration=value=>value>=60?`${Math.floor(value/60)} h ${String(value%60).padStart(2,"0")}`:`${value} min`;

function metric(label,value,mark,detail="") {
  return `<div class="metric"><span class="icon-box">${icon(mark)}</span><div><b>${e(value)}</b><span>${e(label)}</span>${detail?`<small>${e(detail)}</small>`:""}</div></div>`;
}
function panel(title, caption, body) {
  return `<section class="panel panel-body stat-panel"><div class="stat-head"><h3>${e(title)}</h3>${caption?`<p class="hint">${e(caption)}</p>`:""}</div>${body}</section>`;
}
// Totaux regroupés par une clé : passages, temps cumulé et sorties anticipées.
function group(rows, key) {
  const map=new Map();
  for(const row of rows) {
    const k=key(row);
    if(k===""||k===null||k===undefined) continue;
    const entry=map.get(k)??{key:k,visits:0,ms:0,early:0};
    entry.visits+=row.visits; entry.ms+=row.observed_ms; entry.early+=row.early_exits;
    map.set(k,entry);
  }
  return [...map.values()];
}
const byVisits=(a,b)=>b.visits-a.visits||String(a.key).localeCompare(String(b.key),"fr");
const weekdayOf=value=>new Date(value+"T12:00:00Z").getUTCDay();

const filterDefs=[
  ["public","Public",row=>row.public,value=>publics[value]??value],
  ["source","Type de venue",row=>row.source,value=>sources[value]??value],
  ["level","Niveau",row=>row.public==="eleve"&&row.class_label?levelOf(row.class_label):"",value=>value],
  ["class","Classe",row=>row.class_label,value=>value],
  ["prof","Prof accompagnateur",row=>row.prof,value=>value],
  ["role","Discipline ou fonction",row=>row.role,value=>value],
  ["reason","Motif",row=>row.reason,value=>value],
  ["weekday","Jour",row=>String(weekdayOf(row.day)),value=>weekdays[Number(value)]],
  ["duration","Durée de présence",row=>String(row.duration),value=>durations[Number(value)]],
];

// Dernier état affiché (filtres compris), repris dans le rapport PDF.
let latest=null;
export function currentAnalysis() { return latest; }

export async function renderAnalysis(target, {from, to, canExport, toast}) {
  latest=null;
  target.innerHTML=`<h2 class="stat-section">Analyse détaillée</h2><div class="is-loading">${notice("Chargement de l’analyse…")}</div>`;
  let data;
  try { data=await api("/gestion/statistiques/analyse?"+new URLSearchParams({from,to})); }
  catch(error) { target.innerHTML=`<h2 class="stat-section">Analyse détaillée</h2>`+notice(error.message,"error"); return; }
  if(!data.rows.length) {
    target.innerHTML=`<h2 class="stat-section">Analyse détaillée</h2>`+notice("Aucun passage à analyser sur cette période.");
    return;
  }
  const options=(key,get,name)=>{
    const values=[...new Set(data.rows.map(get).filter(value=>value!==""&&value!==null))];
    values.sort((a,b)=>key==="weekday"?((Number(a)+6)%7)-((Number(b)+6)%7):key==="duration"?a-b:String(name(a)).localeCompare(String(name(b)),"fr",{numeric:true}));
    return values.map(value=>`<option value="${e(value)}">${e(name(value))}</option>`).join("");
  };
  const hours=Array.from({length:24},(_,h)=>h);
  target.innerHTML=`<h2 class="stat-section">Analyse détaillée</h2>
    <p class="hint">Croisez les filtres pour affiner : public, type de venue, classe, prof qui amène la classe, discipline, jour, heure d’arrivée et temps passé au CDI.${data.since?` Données disponibles depuis le ${day(data.since)}.`:""}</p>
    <form class="panel analysis-filters" id="analysis-form">
      ${filterDefs.map(([key,label,get,name])=>{
        const list=options(key,get,name);
        return list?`<label class="field"><span>${label}</span><select class="input" name="${key}"><option value="">Tous</option>${list}</select></label>`:"";
      }).join("")}
      <label class="field"><span>Arrivée à partir de</span><select class="input" name="hour_from">${hours.map(h=>`<option value="${h}" ${h===0?"selected":""}>${hourLabel(h)}</option>`).join("")}</select></label>
      <label class="field"><span>Arrivée avant</span><select class="input" name="hour_to">${hours.map(h=>`<option value="${h+1}" ${h===23?"selected":""}>${hourLabel(h+1)}</option>`).join("")}</select></label>
      <div class="analysis-actions">${button("Réinitialiser","refresh",'id="analysis-reset"')}${canExport?button("Exporter l’analyse (CSV)","download",'id="analysis-export"'):""}</div>
    </form>
    <div id="analysis-results" aria-live="polite"></div>`;
  const form=$("#analysis-form",target), out=$("#analysis-results",target);
  bindTips(out);
  const getters=Object.fromEntries(filterDefs.map(([key,,get])=>[key,get]));
  function filtered() {
    const values=Object.fromEntries(new FormData(form));
    const fromHour=Number(values.hour_from), toHour=Number(values.hour_to);
    return data.rows.filter(row=>row.hour>=fromHour && row.hour<toHour
      && filterDefs.every(([key])=>!values[key] || getters[key](row)===values[key]));
  }
  // Filtres actifs, en clair, pour le rapport PDF.
  function describe() {
    const values=Object.fromEntries(new FormData(form));
    const parts=filterDefs.filter(([key])=>values[key]).map(([key,label,,name])=>`${label} : ${name(values[key])}`);
    if(values.hour_from!=="0"||values.hour_to!=="24") parts.push(`Arrivée de ${values.hour_from} h à ${values.hour_to} h`);
    return parts;
  }
  function render() {
    const rows=filtered();
    const visits=rows.reduce((t,row)=>t+row.visits,0);
    if(!visits) { latest={from,to,filters:describe(),visits:0}; out.innerHTML=notice("Aucun passage ne correspond à ces filtres."); return; }
    const ms=rows.reduce((t,row)=>t+row.observed_ms,0), early=rows.reduce((t,row)=>t+row.early_exits,0);
    const long=rows.filter(row=>row.duration>=3).reduce((t,row)=>t+row.visits,0);
    const days=new Set(rows.map(row=>row.day)).size;
    const avg=minutes(ms,visits);
    // Médiane approchée : tranche de durée qui contient la moitié des passages.
    let seen=0; const half=visits/2;
    const median=durations[[0,1,2,3,4].find(bucket=>(seen+=rows.filter(row=>row.duration===bucket).reduce((t,row)=>t+row.visits,0))>=half)];
    const pub=group(rows,row=>row.public).sort(byVisits);
    // Heures entre la première et la dernière arrivée de la sélection.
    const active=hours.filter(h=>rows.some(row=>row.hour===h));
    const perHour=hours.filter(h=>h>=active[0] && h<=active.at(-1))
      .map(h=>[String(h),rows.filter(row=>row.hour===h).reduce((t,row)=>t+row.visits,0),hourLabel(h)]);
    const avgHour=hours.map(h=>{ const list=rows.filter(row=>row.hour===h); const count=list.reduce((t,row)=>t+row.visits,0);
      return [String(h),minutes(list.reduce((t,row)=>t+row.observed_ms,0),count),hourLabel(h),count]; }).filter(row=>row[3]);
    const buckets=durations.map((label,index)=>[label.replace("Moins de ","< ").replace("Plus de ","> "),rows.filter(row=>row.duration===index).reduce((t,row)=>t+row.visits,0),label]);
    const level=group(rows.filter(row=>row.public==="eleve"&&row.class_label),row=>levelOf(row.class_label)).sort(byVisits);
    const classes=group(rows,row=>row.class_label).sort(byVisits);
    const profs=group(rows.filter(row=>row.public==="eleve"),row=>row.prof).sort(byVisits);
    const disciplines=group(rows.filter(row=>row.public!=="personnel"),row=>row.role).sort(byVisits);
    const functions=group(rows.filter(row=>row.public==="personnel"),row=>row.role).sort(byVisits);
    const reasons=group(rows,row=>row.reason).sort(byVisits);
    const weekday=[1,2,3,4,5,6,0].map(d=>[weekdays[d].slice(0,3)+".",rows.filter(row=>weekdayOf(row.day)===d).reduce((t,row)=>t+row.visits,0),weekdays[d]]).filter(row=>row[1]||[1,2,3,4,5].includes(weekdays.indexOf(row[2])));
    const stay=(list,unit="passage(s)")=>list.map(row=>[row.key,minutes(row.ms,row.visits),`${n(row.visits)} ${unit}`]);
    const pairs=list=>list.map(row=>[row.key,row.visits]);
    latest={from,to,filters:describe(),visits,days,average:avg,median,hours:Math.round(ms/3600000),
      long:Math.round(long/visits*1000)/10,early:Math.round(early/visits*1000)/10,
      publics:pub.map(row=>[publics[row.key]??row.key,row.visits]),publicStay:pub.map(row=>[publics[row.key]??row.key,minutes(row.ms,row.visits)]),
      durations:buckets.map(([,value,label])=>[label,value]),perHour:perHour.map(([h,value])=>[h+" h",value]),avgHour:avgHour.map(([h,value])=>[h+" h",value]),
      weekdays:weekday.map(([short,value])=>[short,value]),profs:pairs(profs),disciplines:pairs(disciplines),levels:pairs(level),classes:pairs(classes),
      functions:pairs(functions),reasons:pairs(reasons)};
    out.innerHTML=`<div class="metrics stat-metrics">
        ${metric("Passages",n(visits),"scan",`${n(days)} jour(s)`)}
        ${metric("Durée moyenne de présence",duration(avg),"clock")}
        ${metric("Durée médiane",median??"—","clock","tranche de durée")}
        ${metric("Heures cumulées au CDI",n(Math.round(ms/3600000)),"clock")}
        ${metric("Restés plus d’une heure",visits?n(Math.round(long/visits*1000)/10)+" %":"—","clock")}
        ${metric("Sorties avant l’échéance",visits?n(Math.round(early/visits*1000)/10)+" %":"—","logout")}
      </div>
      <div class="stat-layout">
        ${panel("Public","Élèves, professeurs et personnels",donutChart(pub.map(row=>[publics[row.key]??row.key,row.visits])))}
        ${panel("Temps passé au CDI","Passages selon la durée de présence",columnChart(buckets,{highlightMax:false}))}
      </div>
      <div class="stat-layout">
        ${panel("Arrivées par heure","Selon les filtres choisis",columnChart(perHour,{unit:"arrivée(s)"}))}
        ${panel("Durée moyenne selon l’heure d’arrivée","En minutes",columnChart(avgHour.map(([k,v,l,c])=>[k,v,`${l} · ${n(c)} passage(s)`]),{unit:"min en moyenne",highlightMax:false}))}
      </div>
      <div class="stat-layout">
        ${panel("Jours de la semaine","Passages selon le jour",columnChart(weekday,{highlightMax:true}))}
        ${panel("Durée moyenne par public","En minutes",rankChart(stay(pub.map(row=>({...row,key:publics[row.key]??row.key}))),{unit:"min",suffix:" min"}))}
      </div>
      ${profs.length||disciplines.length?`<div class="stat-layout">
        ${profs.length?panel("Profs qui amènent des classes","Passages d’élèves venus avec chaque prof",rankChart(profs.map(row=>[row.key,row.visits,`durée moyenne ${duration(minutes(row.ms,row.visits))}`]),{limit:15})):""}
        ${disciplines.length?panel("Disciplines","Élèves amenés et venues des profs, par discipline",rankChart(disciplines.map(row=>[row.key,row.visits,`durée moyenne ${duration(minutes(row.ms,row.visits))}`]),{limit:15})):""}
      </div>`:""}
      ${level.length||classes.length?`<div class="stat-layout">
        ${level.length?panel("Niveaux","Passages d’élèves par niveau",rankChart(level.map(row=>[row.key,row.visits,`durée moyenne ${duration(minutes(row.ms,row.visits))}`]),{limit:13})):""}
        ${classes.length?panel("Classes","Les 15 premières classes",rankChart(classes.map(row=>[row.key,row.visits,`durée moyenne ${duration(minutes(row.ms,row.visits))}`]),{limit:15})):""}
      </div>`:""}
      ${functions.length||reasons.length?`<div class="stat-layout">
        ${functions.length?panel("Fonctions des personnels","Passages par fonction",rankChart(functions.map(row=>[row.key,row.visits,`durée moyenne ${duration(minutes(row.ms,row.visits))}`]))):""}
        ${reasons.length?panel("Motifs de présence","Motifs indiqués par le personnel",rankChart(reasons.map(row=>[row.key,row.visits]))):""}
      </div>`:""}`;
  }
  form.addEventListener("change",render);
  $("#analysis-reset",target).addEventListener("click",()=>{ form.reset(); render(); });
  $("#analysis-export",target)?.addEventListener("click",async()=>{
    try {
      await api("/gestion/export","POST",{type:"statistiques"});
      const cell=value=>{ const text=String(value??""); return '"'+((/^[=+\-@\t\r]/.test(text)?"'":"")+text).replace(/"/g,'""')+'"'; };
      const lines=[["Jour","Heure d’arrivée","Public","Type de venue","Niveau","Classe","Prof accompagnateur","Discipline ou fonction","Motif","Durée de présence","Passages","Minutes cumulées","Sorties avant l’échéance"],
        ...filtered().map(row=>[row.day,row.hour,publics[row.public]??row.public,sources[row.source]??row.source,row.public==="eleve"&&row.class_label?levelOf(row.class_label):"",
          row.class_label,row.prof,row.role,row.reason,durations[row.duration],row.visits,Math.round(row.observed_ms/60000),row.early_exits])];
      saveFile(`TiceCDI-analyse-${from}-${to}.csv`,"text/csv;charset=utf-8","﻿"+lines.map(line=>line.map(cell).join(";")).join("\r\n"));
    } catch(error) { toast(error.message,"error"); }
  });
  render();
}
