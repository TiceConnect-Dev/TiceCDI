// Tableau de bord en direct, arrivée manuelle d’un élève, motif de présence et notifications du personnel.
import { api, e, icon, notice, time, urlFor } from "./shared.js";

// Motifs proposés (un autre motif peut être saisi librement).
export const reasons = ["Travail personnel","Lecture","Recherche documentaire","Ordinateur ou impression","Devoir ou exposé","Orientation","Envoyé par un professeur","Permanence"];
export const reasonField = (current = "") => {
  const custom = current && !reasons.includes(current);
  return `<label class="field"><span>Motif de présence</span><select name="reason_pick">
      <option value="">Non précisé</option>${reasons.map((item) => `<option ${item === current ? "selected" : ""}>${e(item)}</option>`).join("")}
      <option value="__autre" ${custom ? "selected" : ""}>Autre…</option></select></label>
    <label class="field" data-reason-other ${custom ? "" : "hidden"}><span>Préciser le motif</span><input name="reason_other" maxlength="60" value="${custom ? e(current) : ""}" placeholder="Ex. Club lecture"></label>`;
};
export const bindReason = (form) => {
  const sync = () => { form.querySelector("[data-reason-other]").hidden = form.elements.reason_pick.value !== "__autre"; };
  form.elements.reason_pick.addEventListener("change", () => { sync(); if (form.elements.reason_pick.value === "__autre") form.elements.reason_other.focus(); });
  sync();
};
export const readReason = (form) => form.elements.reason_pick.value === "__autre" ? form.elements.reason_other.value.trim() || null : form.elements.reason_pick.value || null;
export function editReason({ dialogForm, visit, done }) {
  dialogForm(`Motif de présence · ${visit.first_name} ${visit.last_name}`, reasonField(visit.reason ?? ""), "Enregistrer", async (form) => {
    await api("/gestion/presences/" + visit.id, "PATCH", { reason:readReason(form) });
    await done?.();
    return "Motif enregistré.";
  }, { ready:bindReason });
}

const $ = (selector, root = document) => root.querySelector(selector);
const hm = (minute) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const kindLabel = { exclu:"Exclusion", presque_plein:"Presque plein", complet:"Complet" };
const kindIcon = { exclu:"ban", presque_plein:"warning", complet:"warning" };
const ago = (at, now) => {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  return minutes < 1 ? "à l’instant" : minutes < 60 ? `il y a ${minutes} min` : `à ${time(at)}`;
};
export const eventList = (rows, now) => rows.length
  ? `<ul class="live-events">${rows.map((row) => `<li data-kind="${e(row.kind)}">${icon(kindIcon[row.kind] ?? "info")}<div><b>${e(kindLabel[row.kind] ?? "Alerte")}</b><p>${e(row.message)}</p><small>${ago(row.at, now)}</small></div></li>`).join("")}</ul>`
  : `<p class="hint live-empty">Aucune alerte depuis 24 heures.</p>`;

// Page « En direct » : rafraîchie toutes les 10 secondes sans clignotement (seul le contenu change).
export async function renderLive(target, { section, button, canArrive, canPlan = false, canSeePlanning = false, openArrival, setTimer }) {
  target.innerHTML = section("Tableau de bord en direct", "Présences, places, arrivées et alertes du CDI, actualisés toutes les 10 secondes.",
    (canArrive ? button("Ajouter un élève", "plus", 'id="live-add"', "primary") : ""))
    + `<div id="live-body" aria-live="polite"></div>`;
  $("#live-add", target)?.addEventListener("click", () => openArrival(() => load()));
  const body = $("#live-body", target);
  let last = "";
  async function load() {
    try {
      const data = await api("/gestion/direct", "GET", undefined, { background:true });
      const html = board(data, { canPlan, canSeePlanning });
      if (html !== last) { last = html; body.innerHTML = html; paint(body); }
    } catch (error) { body.innerHTML = notice(error.message, "error"); }
  }
  await load();
  setTimer(setInterval(load, 10_000));
}

function board(d, rights = {}) {
  const ratio = d.capacity ? Math.min(1, d.occupied / d.capacity) : 0;
  const level = !d.capacity ? "none" : d.places === 0 ? "full" : ratio >= .9 ? "high" : ratio >= .6 ? "mid" : "low";
  const current = d.planning.find((row) => row.start_min <= d.minute && row.end_min > d.minute);
  const next = d.planning.find((row) => row.start_min > d.minute);
  const slot = (row) => `${hm(row.start_min)} – ${hm(row.end_min)} · ${e(row.title)}${row.class_name ? ` · ${e(row.class_name)}` : ""}${row.students_allowed === 0 && row.kind !== "fermeture" ? " · élèves refusés" : ""}`;
  const person = (row) => `${e(row.first_name)} ${e(row.last_name)}`;
  return `<div class="live-top">
    <section class="live-gauge" data-level="${level}">
      <div><b>${d.present}</b><span>élève${d.present > 1 ? "s" : ""} présent${d.present > 1 ? "s" : ""}</span></div>
      ${d.capacity ? `<progress max="${d.capacity}" value="${d.occupied}" aria-label="${d.occupied} sur ${d.capacity} places"></progress>
        <small>${d.places === 0 ? "CDI complet" : `${d.places} place${d.places > 1 ? "s" : ""} libre${d.places > 1 ? "s" : ""} sur ${d.capacity}`}</small>` : `<small>Capacité non renseignée</small>`}
    </section>
    <section class="live-card live-state" data-open="${d.open}">${icon(d.open ? "check" : "lock")}<div><b>${d.open ? "Borne ouverte" : "Borne fermée"}</b><p>${e(d.open ? "Les élèves peuvent pointer." : d.reason)}</p></div></section>
    <section class="live-card"><span class="live-label">Aujourd’hui</span><b class="live-number">${d.today.visits}</b><p>passage${d.today.visits > 1 ? "s" : ""} · ${d.today.students} élève${d.today.students > 1 ? "s" : ""}</p></section>
    <section class="live-card"><span class="live-label">Créneau</span><p class="live-slot">${current ? `<b>En cours</b> ${slot(current)}` : "Aucun créneau en cours"}</p>${next ? `<p class="live-next">Ensuite : ${slot(next)}</p>` : ""}</section>
  </div>
  ${dayPlan(d, rights)}
  <div class="live-grid">
    <section class="panel panel-body live-panel"><h2>${icon("login")} Dernières arrivées</h2>${d.arrivals.length ? `<ul class="live-list">${d.arrivals.map((row) => `<li><time>${time(row.starts_at)}</time><span>${person(row)}</span><small>${e(row.class_name)}${row.source !== "individuel" ? " · avec la classe" : ""}${row.reason ? " · " + e(row.reason) : ""}</small></li>`).join("")}</ul>` : `<p class="hint live-empty">Aucune arrivée aujourd’hui.</p>`}</section>
    <section class="panel panel-body live-panel"><h2>${icon("clock")} Départs dans 15 minutes</h2>${d.leaving.length ? `<ul class="live-list">${d.leaving.map((row) => `<li><time>${time(row.expires_at)}</time><span>${person(row)}</span><small>${e(row.class_name)}</small></li>`).join("")}</ul>` : `<p class="hint live-empty">Aucun départ prévu dans le quart d’heure.</p>`}</section>
    <section class="panel panel-body live-panel"><h2>${icon("grid")} Classes présentes</h2>${d.classes.length ? `<ul class="live-classes">${d.classes.map((row) => `<li><span>${e(row.name)}</span><progress max="${Math.max(...d.classes.map((item) => item.total))}" value="${row.total}" aria-hidden="true"></progress><b>${row.total}</b></li>`).join("")}</ul>` : `<p class="hint live-empty">Personne au CDI.</p>`}</section>
    <section class="panel panel-body live-panel"><h2>${icon("bell")} Alertes</h2>${eventList(d.events, d.now)}</section>
  </div>`;
}

// Planning du jour : état actuel de l’accueil, frise graduée (horaires, créneaux, heure actuelle) et agenda.
const kindName = { cours:"Cours", atelier:"Atelier", reservation:"Réservation", fermeture:"Fermeture", autre:"Autre" };
const duration = (minutes) => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? " " + String(minutes % 60).padStart(2, "0") : ""}`;
const blocksStudents = (row) => row.kind === "fermeture" || row.students_allowed === 0;
export function dayState(d) {
  const minute = d.minute;
  const open = (at) => !d.use_hours || d.hours.some((row) => row.start_min <= at && row.end_min > at);
  const slotAt = (at) => d.planning.find((row) => row.start_min <= at && row.end_min > at);
  const label = (at) => {
    const slot = slotAt(at);
    if (slot && blocksStudents(slot)) return "closed-slot";
    if (!open(at)) return "closed";
    return slot ? "booked" : "open";
  };
  const current = label(minute), slot = slotAt(minute);
  // Prochain changement d’état visible par les élèves (ouverture, fermeture, début ou fin de créneau).
  const edges = [...new Set([...d.hours, ...d.planning].flatMap((row) => [row.start_min, row.end_min]))].filter((at) => at > minute).sort((a, b) => a - b);
  const change = edges.find((at) => label(at) !== current || slotAt(at) !== slot);
  return { current, slot, change, after: change === undefined ? null : label(change), nextSlot: d.planning.find((row) => row.start_min > minute) };
}
function dayPlan(d, { canPlan, canSeePlanning }) {
  const actions = `${canSeePlanning ? `<a class="btn secondary tiny" href="${urlFor("/gestion/planning")}">${icon("calendar")} Planning de la semaine</a>` : ""}
    ${canPlan ? `<a class="btn secondary tiny" href="${urlFor("/gestion/planning?nouveau=" + hm(Math.min(1380, Math.ceil(d.minute / 15) * 15)))}">${icon("plus")} Créneau</a>` : ""}`;
  const items = [...d.hours, ...d.planning];
  if (!items.length) return `<section class="panel live-day"><header class="live-day-head"><h2>${icon("calendar")} Planning du jour</h2><div class="live-day-actions">${actions}</div></header>
    <p class="hint live-empty">Aucun horaire d’ouverture ni créneau aujourd’hui.</p></section>`;
  const state = dayState(d);
  const words = { open:"Ouvert aux élèves", booked:"Ouvert · créneau en cours", closed:"Fermé", "closed-slot":"Fermé aux élèves" };
  const until = state.change === undefined ? "jusqu’à la fin de la journée" : `jusqu’à ${hm(state.change)} · dans ${duration(state.change - d.minute)}`;
  const detail = state.slot ? `${e(state.slot.title)}${state.slot.class_name ? ` · ${e(state.slot.class_name)}` : ""}` : "";
  const after = state.after && state.change !== undefined ? `Ensuite : ${{ open:"ouvert", booked:"ouvert avec un créneau", closed:"fermé", "closed-slot":"fermé aux élèves" }[state.after]}` : "";
  return `<section class="panel live-day">
    <header class="live-day-head"><h2>${icon("calendar")} Planning du jour</h2><div class="live-day-actions">${actions}</div></header>
    <div class="live-day-status" data-state="${state.current}">
      <span class="live-day-dot" aria-hidden="true"></span>
      <div><b>${words[state.current]}</b>${detail ? `<span>${detail}</span>` : ""}</div>
      <p><strong>${until}</strong>${after ? `<small>${after}</small>` : ""}</p>
    </div>
    ${timeline(d)}
    ${agenda(d)}
  </section>`;
}
function timeline(d) {
  const items = [...d.hours, ...d.planning];
  const start = Math.floor(Math.min(...items.map((row) => row.start_min), d.minute) / 60) * 60;
  const end = Math.ceil(Math.max(...items.map((row) => row.end_min), Math.min(d.minute + 1, 1440)) / 60) * 60;
  const span = Math.max(60, end - start);
  const pos = (minute) => ((Math.max(start, Math.min(end, minute)) - start) / span * 100).toFixed(2);
  const hours = Array.from({ length:span / 60 + 1 }, (_, i) => start + i * 60);
  const openRows = d.use_hours ? d.hours : [{ start_min:start, end_min:end }];
  const now = d.minute >= start && d.minute <= end;
  return `<div class="day-line" role="img" aria-label="Frise du ${hm(start)} au ${hm(end)}">
    <div class="day-track">
      ${openRows.map((row) => `<i class="day-open" data-from="${pos(row.start_min)}" data-to="${pos(row.end_min)}"></i>`).join("")}
      ${d.planning.map((row) => `<span class="day-slot cal-${e(row.kind)}${blocksStudents(row) ? " is-blocking" : ""}${row.end_min <= d.minute ? " is-past" : ""}" data-from="${pos(row.start_min)}" data-to="${pos(row.end_min)}" title="${hm(row.start_min)} – ${hm(row.end_min)} · ${e(row.title)}${row.class_name ? " · " + e(row.class_name) : ""}">
        ${blocksStudents(row) ? icon("lock") : ""}<b>${e(row.title)}</b>${row.class_name ? `<small>${e(row.class_name)}</small>` : ""}</span>`).join("")}
      ${now ? `<i class="day-past" data-from="0" data-to="${pos(d.minute)}"></i>` : ""}
    </div>
    ${now ? `<i class="day-now" data-at="${pos(d.minute)}"><em>${hm(d.minute)}</em></i>` : ""}
    <div class="day-ticks" aria-hidden="true">${hours.map((minute, i) => `<span data-at="${pos(minute)}"${i % 2 && i < hours.length - 1 ? ' class="is-odd"' : ""}>${String(minute / 60).padStart(2, "0")} h</span>`).join("")}</div>
  </div>
  <div class="day-legend"><span><i class="day-key-open"></i>Ouvert</span>${d.use_hours ? `<span><i class="day-key-closed"></i>Hors horaires</span>` : ""}
    ${[...new Set(d.planning.map((row) => row.kind))].map((kind) => `<span><i class="cal-${e(kind)} day-key-slot"></i>${kindName[kind] ?? "Créneau"}</span>`).join("")}
    ${d.planning.some(blocksStudents) ? `<span>${icon("lock")} Borne fermée aux élèves</span>` : ""}</div>`;
}
function agenda(d) {
  if (!d.planning.length) return `<p class="hint live-empty">Aucun créneau réservé aujourd’hui : le CDI suit ses horaires d’ouverture.</p>`;
  return `<ol class="day-agenda">${d.planning.map((row) => {
    const done = row.end_min <= d.minute, running = row.start_min <= d.minute && !done;
    const status = done ? `<em class="day-tag">Terminé</em>` : running ? `<em class="day-tag is-now">En cours · encore ${duration(row.end_min - d.minute)}</em>` : `<em class="day-tag is-soon">Dans ${duration(row.start_min - d.minute)}</em>`;
    const progress = running ? `<progress max="${row.end_min - row.start_min}" value="${d.minute - row.start_min}" aria-hidden="true"></progress>` : "";
    return `<li class="${done ? "is-done" : running ? "is-now" : ""}">
      <time>${hm(row.start_min)}<small>${hm(row.end_min)}</small></time>
      <span class="day-kind cal-${e(row.kind)}" aria-hidden="true"></span>
      <div><b>${e(row.title)}</b><small>${kindName[row.kind] ?? "Créneau"}${row.class_name ? ` · ${e(row.class_name)}` : ""}${blocksStudents(row) ? ` · ${icon("lock")} élèves refusés` : " · élèves acceptés"}</small>${progress}</div>
      ${status}</li>`;
  }).join("")}</ol>`;
}
// Positions appliquées en JavaScript (politique CSP : pas de style en ligne dans le HTML).
function paint(root) {
  root.querySelectorAll("[data-from]").forEach((node) => { node.style.left = node.dataset.from + "%"; node.style.width = (node.dataset.to - node.dataset.from) + "%"; });
  root.querySelectorAll("[data-at]").forEach((node) => { node.style.left = node.dataset.at + "%"; });
}

// Arrivée manuelle : recherche par nom, prénom ou classe, puis enregistrement (deuxième heure possible).
export function manualArrival({ dialogForm, toast, done }) {
  let picked = null, version = 0, timer;
  dialogForm("Ajouter un élève au CDI", `
    <label class="field"><span>Élève</span><input name="q" autocomplete="off" placeholder="Nom, prénom ou classe" required></label>
    <div class="arrival-results" id="arrival-results" role="listbox" aria-label="Élèves trouvés"><p class="hint">Tapez au moins deux lettres.</p></div>
    ${reasonField()}
    <label class="check-line"><input type="checkbox" name="two_hours"> Jusqu’à la deuxième heure</label>
    <p class="hint">L’arrivée est enregistrée même hors horaires ou pendant un créneau fermé aux élèves. Un élève exclu ne peut pas être ajouté.</p>`,
  "Enregistrer l’arrivée", async (form) => {
    if (!picked) throw new Error("Sélectionnez un élève dans la liste.");
    const result = await api("/gestion/presences", "POST", { student_id:picked.id, two_hours:form.elements.two_hours.checked, reason:readReason(form) });
    done?.();
    return result.already ? `${picked.first_name} ${picked.last_name} est déjà au CDI (jusqu’à ${time(result.expires_at)}).`
      : `Arrivée de ${picked.first_name} ${picked.last_name} enregistrée jusqu’à ${time(result.expires_at)}.`;
  }, {
    ready(form) {
      bindReason(form);
      const list = $("#arrival-results", form);
      form.elements.q.focus();
      form.elements.q.addEventListener("input", () => {
        clearTimeout(timer);
        picked = null;
        const query = form.elements.q.value.trim();
        if (query.replace(/\s/g, "").length < 2) { list.innerHTML = `<p class="hint">Tapez au moins deux lettres.</p>`; return; }
        timer = setTimeout(async () => {
          const index = ++version;
          try {
            const { rows } = await api("/gestion/presences/recherche", "POST", { q:query });
            if (index !== version) return;
            list.innerHTML = rows.length ? rows.map((row) => `<button type="button" role="option" aria-selected="false" class="arrival-option" data-id="${e(row.id)}" ${row.excluded ? "disabled" : ""}>
              <span><b>${e(row.first_name)} ${e(row.last_name)}</b><small>${e(row.class_name)}</small></span>
              ${row.excluded ? `<em class="pill pill-danger">Exclu</em>` : row.present ? `<em class="pill">Déjà présent</em>` : ""}</button>`).join("")
              : `<p class="hint">Aucun élève trouvé.</p>`;
            list.onclick = (event) => {
              const option = event.target.closest(".arrival-option");
              if (!option || option.disabled) return;
              picked = rows.find((row) => row.id === option.dataset.id);
              list.querySelectorAll(".arrival-option").forEach((node) => node.setAttribute("aria-selected", String(node === option)));
            };
          } catch (error) { list.innerHTML = notice(error.message, "error"); }
        }, 200);
      });
      form.elements.q.addEventListener("keydown", (event) => { if (event.key === "Enter" && !picked) { event.preventDefault(); list.querySelector(".arrival-option:not([disabled])")?.click(); } });
    },
  });
}

// Cloche des notifications : interrogée toutes les 20 secondes ; alerte du navigateur si l’agent l’a autorisée.
export function startNotifications(button, panel, { toast }) {
  const key = "ticecdi-notifications-vues";
  let seen = Number(localStorage.getItem(key) || 0), latest = 0, rows = [], first = true;
  const badge = button.querySelector(".notif-badge");
  const render = (now) => {
    const unread = rows.filter((row) => row.id > seen).length;
    badge.textContent = unread > 9 ? "9+" : String(unread);
    badge.hidden = unread === 0;
    button.setAttribute("aria-label", unread ? `Alertes : ${unread} nouvelle${unread > 1 ? "s" : ""}` : "Alertes");
    const permission = "Notification" in globalThis ? Notification.permission : "unsupported";
    panel.innerHTML = `<div class="notif-head"><b>Alertes du CDI</b>${permission === "default" ? `<button type="button" class="btn secondary tiny" data-enable>${icon("bell")} Alertes du navigateur</button>` : ""}</div>${eventList(rows, now)}`;
  };
  async function poll() {
    try {
      const data = await api("/gestion/notifications", "GET", undefined, { background:true });
      const fresh = data.rows.filter((row) => row.id > latest);
      rows = data.rows;
      latest = Math.max(latest, ...rows.map((row) => row.id), 0);
      if (!first) for (const row of fresh.reverse()) {
        toast(row.message, row.kind === "exclu" ? "error" : "");
        if ("Notification" in globalThis && Notification.permission === "granted") new Notification("TiceCDI · " + (kindLabel[row.kind] ?? "Alerte"), { body:row.message, tag:"ticecdi-" + row.id });
      }
      first = false;
      render(data.now);
    } catch { /* nouvelle tentative au prochain passage */ }
  }
  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) { seen = latest; try { localStorage.setItem(key, String(seen)); } catch { /* sans stockage */ } render(Date.now()); }
  });
  panel.addEventListener("click", async (event) => {
    if (!event.target.closest("[data-enable]")) return;
    await Notification.requestPermission().catch(() => null);
    render(Date.now());
  });
  document.addEventListener("click", (event) => { if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) panel.hidden = true; });
  poll();
  return setInterval(poll, 20_000);
}
