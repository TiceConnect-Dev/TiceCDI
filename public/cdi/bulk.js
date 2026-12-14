// Sélection multiple dans les listes et actions groupées (v1.21), page Corbeille.
import { api, day, e, icon, notice, time } from "./shared.js";

const $=(q,root=document)=>root.querySelector(q);
const $$=(q,root=document)=>[...root.querySelectorAll(q)];
const gestion=(path,method,body)=>api("/gestion/"+path,method,body);
const button=(text,glyph,attrs="",mode="secondary")=>`<button class="btn ${mode}" type="button" ${attrs}>${glyph?icon(glyph):""}${text}</button>`;

// Case « tout sélectionner » de l’en-tête et case de chaque ligne.
export const selectHead=(label="Tout sélectionner")=>`<span class="select-cell"><input type="checkbox" data-select-all aria-label="${e(label)}" title="${e(label)}"></span>`;
export const selectCell=(id,name="")=>`<td class="select-cell"><input type="checkbox" data-select value="${e(id)}" aria-label="Sélectionner ${e(name)}"></td>`;
// Barre d’actions affichée dès qu’une ligne est cochée : [action, libellé, icône, style].
export function bulkBar(actions) {
  return `<div class="bulk-bar" data-bulk-bar role="region" aria-label="Actions sur la sélection" hidden>
    <strong data-bulk-count aria-live="polite"></strong>
    <div class="button-row">${actions.map(([action,text,glyph,mode="secondary"])=>button(text,glyph,`data-bulk="${action}"`,mode+" tiny")).join("")}</div>
    ${button("Désélectionner","close","data-bulk-clear","quiet tiny")}</div>`;
}

/** Gère les cases à cocher d’une liste : Maj + clic coche une plage, la sélection suit les lignes affichées. */
export function bindSelection(root, onAction, unit=["ligne","lignes"]) {
  const selected=new Set();
  let anchor=null;
  const boxes=()=>$$("input[data-select]",root);
  function paint() {
    const list=boxes(), visible=new Set(list.map(box=>box.value));
    for(const id of [...selected]) if(!visible.has(id)) selected.delete(id);
    for(const box of list) { box.checked=selected.has(box.value); box.closest("tr")?.classList.toggle("is-selected",box.checked); }
    const all=$("input[data-select-all]",root);
    if(all) { all.checked=list.length>0&&selected.size===list.length; all.indeterminate=selected.size>0&&selected.size<list.length; all.disabled=!list.length; }
    const bar=$("[data-bulk-bar]",root);
    if(bar) { bar.hidden=!selected.size; $("[data-bulk-count]",bar).textContent=`${selected.size} ${selected.size>1?unit[1]:unit[0]} sélectionnée${selected.size>1?"s":""}`; }
  }
  root.addEventListener("click",event=>{
    const box=event.target.closest("input[data-select]");
    if(box) {
      const list=boxes();
      if(event.shiftKey&&anchor!==null) {
        const [from,to]=[list.indexOf(anchor),list.indexOf(box)].sort((a,b)=>a-b);
        if(from>=0) for(const item of list.slice(from,to+1)) { if(box.checked) selected.add(item.value); else selected.delete(item.value); }
      }
      if(box.checked) selected.add(box.value); else selected.delete(box.value);
      anchor=box; paint(); return;
    }
    if(event.target.closest("input[data-select-all]")) {
      const check=event.target.closest("input[data-select-all]").checked;
      for(const item of boxes()) { if(check) selected.add(item.value); else selected.delete(item.value); }
      paint(); return;
    }
    if(event.target.closest("[data-bulk-clear]")) { selected.clear(); paint(); return; }
    const action=event.target.closest("[data-bulk]")?.dataset.bulk;
    if(action&&selected.size) onAction(action,[...selected]);
  });
  return { sync:paint, clear:()=>{ selected.clear(); paint(); }, ids:()=>[...selected] };
}

/** Action groupée confirmée : appel du serveur, message, puis actualisation de la liste. */
export function runBulk(ctx, { title, text, action:label, danger=true, body, refresh, extra="" }) {
  ctx.dialogForm(title,`<p>${e(text)}</p>${extra}`,label,async form=>{
    const data={...body};
    if(form.elements.move_to) data.move_to=form.elements.move_to.value;
    if(form.elements.class_id) data.class_id=form.elements.class_id.value;
    return (await gestion("lot","POST",data)).message;
  },{danger,refresh});
}

const KIND_LABELS={eleve:"Élève",prof:"Prof",personnel:"Personnel",groupe:"Groupe"};
export async function renderTrash(target, ctx) {
  const { section, toast, confirmDialog }=ctx;
  target.innerHTML=section("Corbeille","Les élèves, profs, personnels et groupes supprimés restent ici 30 jours, puis disparaissent définitivement.")
    +`<section class="panel table-panel"><div class="table-top"><h2>Éléments supprimés</h2>
      <form class="filter-form" role="search" id="trash-filters"><label><select class="input" name="kind" aria-label="Type"><option value="">Tout</option>
        ${Object.entries(KIND_LABELS).map(([key,label])=>`<option value="${key}">${label}s</option>`).join("")}</select></label></form></div>
      ${bulkBar([["restaurer","Restaurer","refresh","primary"],["supprimer","Supprimer définitivement","trash","danger"]])}
      <div id="trash-list"><p class="hint">Chargement…</p></div></section>
      <p class="hint">Une suppression définitive retire la fiche comme un effacement : ses passages restent seulement dans les statistiques, en compteurs anonymes.</p>`;
  let rows=[], kind="";
  const list=$("#trash-list",target);
  const selection=bindSelection(target,(action,ids)=>{
    const items=rows.filter(row=>ids.includes(row.kind+":"+row.id)).map(row=>({kind:row.kind,id:row.id}));
    if(action==="restaurer") gestion("corbeille","POST",{action,items}).then(result=>{ toast(result.message); return load(); }).catch(error=>toast(error.message,"error"));
    if(action==="supprimer") confirmDialog("Supprimer définitivement",`${items.length} élément${items.length>1?"s":""} ne pourra${items.length>1?"ont":""} plus être restauré${items.length>1?"s":""}.`,
      "Supprimer définitivement",async()=>(await gestion("corbeille","POST",{action,items})).message,"Suppression effectuée.",load);
  },["élément","éléments"]);
  function draw() {
    const shown=rows.filter(row=>!kind||row.kind===kind);
    list.innerHTML=shown.length?`<div class="scroll-table"><table><thead><tr><th scope="col" class="select-cell">${selectHead()}</th><th scope="col">Élément</th><th scope="col">Type</th><th scope="col">Supprimé</th><th scope="col">Suppression définitive</th></tr></thead><tbody>
      ${shown.map(row=>{
        const name=row.kind==="groupe"?row.detail:`${row.first_name} ${row.last_name}`;
        const detail=row.kind==="groupe"?`${row.members} élève${row.members>1?"s":""}`:row.kind==="eleve"?row.detail:"";
        const left=Math.max(0,Math.ceil((row.expires_at-Date.now())/86_400_000));
        return `<tr>${selectCell(row.kind+":"+row.id,name)}<td><strong>${e(name)}</strong>${detail?`<small>${e(detail)}</small>`:""}</td>
          <td><span class="pill pill-gray">${KIND_LABELS[row.kind]}</span></td><td>${day(row.deleted_at)} à ${time(row.deleted_at)}<small>par ${e(row.author||"—")}</small></td>
          <td>${day(row.expires_at)}<small>${left?`dans ${left} jour${left>1?"s":""}`:"aujourd’hui"}</small></td></tr>`;
      }).join("")}</tbody></table></div>`
      :`<div class="empty"><span class="icon-box">${icon("trash")}</span><strong>Corbeille vide</strong><p>${rows.length?"Aucun élément de ce type.":"Les fiches et groupes supprimés depuis les listes apparaîtront ici."}</p></div>`;
    selection.sync();
  }
  async function load() {
    try { rows=(await gestion("corbeille")).rows; draw(); }
    catch(error) { list.innerHTML=notice(error.message,"error"); }
  }
  $("#trash-filters",target).addEventListener("change",event=>{ kind=event.target.value; draw(); });
  $("#trash-filters",target).addEventListener("submit",event=>event.preventDefault());
  await load();
}
