// Profs et personnels (v1.20) : fiches de l'annuaire rattachées aux classes réservées « personnes-prof » et
// « personnes-personnel », avec discipline ou fonction, classes du prof, import et analyse détaillée des statistiques.
// Logique identique à php/app/staff.php (édition PHP).
import { audit } from "./audit.mjs";
import { importLog } from "./bulk.mjs";
import { parisClock, shiftDay, validDay } from "./calendar.mjs";

export const STAFF_CLASS = { prof:"personnes-prof", personnel:"personnes-personnel" };
export const STAFF_SQL = "s.class_id LIKE 'personnes-%'";
const kindOf = (classId) => classId === STAFF_CLASS.prof ? "prof" : classId === STAFF_CLASS.personnel ? "personnel" : null;

function staffKind(value, fail) {
  if (!Object.hasOwn(STAFF_CLASS, value)) fail(400, "Choisissez professeur ou personnel.");
  return value;
}
function roleLabel(value, kind, fail) {
  const role = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (role.length > 60) fail(400, kind === "prof" ? "La discipline dépasse 60 caractères." : "La fonction dépasse 60 caractères.");
  return role;
}
async function classIds(m, value, kind, fail) {
  if (kind !== "prof" || value === undefined) return [];
  if (!Array.isArray(value) || value.length > 60 || value.some((item) => typeof item !== "string" || item.length > 80)) fail(400, "Sélectionnez des classes valides.");
  const ids = [...new Set(value)];
  if (!ids.length) return [];
  const found = await m.list("SELECT id FROM classes WHERE id IN (SELECT value FROM json_each(?)) AND id NOT LIKE 'personnes-%'", JSON.stringify(ids));
  if (found.length !== ids.length) fail(400, "Une des classes n’existe plus. Rechargez la page.");
  return ids;
}

export async function staffList(m, kind, archived, withCode) {
  const rows = await m.list(`SELECT s.id,s.first_name,s.last_name,s.external_id,s.active,${withCode ? "s.code," : ""}coalesce(p.role,'') AS role,
      (SELECT json_group_array(json_object('id',c.id,'name',c.name)) FROM staff_classes x JOIN classes c ON c.id=x.class_id WHERE x.staff_id=s.id) AS classes
    FROM students s LEFT JOIN staff_profiles p ON p.student_id=s.id
    WHERE s.class_id=? AND s.active=? AND NOT EXISTS(SELECT 1 FROM trash_items t WHERE t.kind<>'groupe' AND t.item_id=s.id)
    ORDER BY s.last_name,s.first_name LIMIT 5000`, STAFF_CLASS[kind], archived ? 0 : 1);
  return rows.map((row) => ({ ...row, kind, classes:JSON.parse(row.classes ?? "[]").sort((a, b) => a.name.localeCompare(b.name, "fr")) }));
}

export async function saveStaff(m, me, body, staffId, h) {
  const { fail, studentData, barcode, id } = h;
  const existing = staffId ? await m.one("SELECT id,class_id FROM students WHERE id=?", staffId) : null;
  if (staffId && !kindOf(existing?.class_id)) fail(404, "Fiche introuvable.");
  const kind = staffId ? kindOf(existing.class_id) : staffKind(body.kind, fail);
  const s = studentData(body);
  const role = roleLabel(body.role, kind, fail);
  const classes = await classIds(m, body.class_ids, kind, fail);
  if (s.external_id && await m.one("SELECT id FROM students WHERE external_id=? AND id<>?", s.external_id, staffId ?? "")) fail(409, "Cet identifiant externe est déjà utilisé.");
  const target = staffId ?? id();
  const statements = staffId
    ? [m.stmt("UPDATE students SET first_name=?,last_name=?,search_name=?,name_key=?,external_id=?,active=CASE WHEN ?=1 THEN 1 ELSE active END WHERE id=?",
        s.first_name, s.last_name, s.search_name, s.name_key, s.external_id, Number(body.reactivate === true), target)]
    : [m.stmt("INSERT INTO students (id,first_name,last_name,search_name,name_key,class_id,code,external_id,active) VALUES (?,?,?,?,?,?,?,?,1)",
        target, s.first_name, s.last_name, s.search_name, s.name_key, STAFF_CLASS[kind], barcode(), s.external_id)];
  statements.push(
    m.stmt("INSERT INTO staff_profiles (student_id,role) VALUES (?,?) ON CONFLICT(student_id) DO UPDATE SET role=excluded.role", target, role),
  );
  if (kind === "prof" && body.class_ids !== undefined) statements.push(
    m.stmt("DELETE FROM staff_classes WHERE staff_id=?", target),
    m.stmt("INSERT INTO staff_classes SELECT ?,value FROM json_each(?)", target, JSON.stringify(classes)),
  );
  statements.push(audit(m, me, "confidentialite", staffId ? "Modification d’une fiche du personnel" : "Création d’une fiche du personnel",
    kind === "prof" ? "Professeurs" : "Personnels", null, null, true));
  await m.batch(statements);
  return { ok:true, id:target };
}

// Import : plusieurs disciplines sur une ligne (Pronote…) sont gardées tant qu’elles tiennent en 60 caractères.
export function shortRole(value) {
  const role = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (role.length <= 60) return role;
  let kept = "";
  for (const part of role.split(/\s*[,;/|]\s*/).filter(Boolean)) {
    const next = kept ? kept + ", " + part : part;
    if (next.length > 58) break;
    kept = next;
  }
  return kept ? kept + (kept.length < role.length ? "…" : "") : role.slice(0, 59) + "…";
}
// Import : profs ou personnels d’un fichier CSV, STS-Web ou des services Pronote (analysé dans le navigateur).
// v1.21 : groupes du prof (Pronote), fiches retrouvées aussi par « nom prénom » quel que soit le découpage, journal et annulation.
export async function importStaff(m, me, data, h) {
  const { fail, studentData, barcode, id, normalize, InputError } = h;
  const kind = staffKind(data.kind, fail);
  if (!Array.isArray(data.rows) || !data.rows.length || data.rows.length > 2000) fail(400, "L’import accepte de 1 à 2 000 lignes.");
  const create = data.create !== false, clock = Date.now();
  const [classes, people, knownGroups] = await Promise.all([
    m.list("SELECT id,name,normalized FROM classes WHERE id NOT LIKE 'personnes-%'"),
    m.list("SELECT id,external_id,name_key,first_name,last_name FROM students WHERE class_id=?", STAFF_CLASS[kind]),
    m.list("SELECT id,normalized FROM school_groups"),
  ]);
  const compact = (value) => normalize(value).replace(/[^\p{L}\p{N}]+/gu, "");
  const byClass = new Map();
  for (const c of classes) { byClass.set(c.normalized, c.id); byClass.set(compact(c.name), c.id); }
  const byRef = new Map(people.filter((p) => p.external_id).map((p) => [p.external_id, p]));
  const byName = new Map(people.map((p) => [p.name_key, p]));
  const byFull = new Map();
  for (const p of people) for (const key of [compact(p.last_name + p.first_name), compact(p.first_name + p.last_name)]) if (!byFull.has(key)) byFull.set(key, p);
  const groupIds = new Map(knownGroups.map((g) => [g.normalized, g.id]));
  const newGroups = new Map(), links = [], touchedGroups = new Set();
  const entries = [], errors = [], seen = new Set(), targeted = new Set();
  let unknownClasses = 0, skipped = 0, notFound = 0;
  for (const [index, raw] of data.rows.entries()) {
    try {
      if (!raw || typeof raw !== "object") fail(400, "Ligne invalide.");
      const s = studentData(raw);
      const role = shortRole(raw.role);
      const key = s.external_id ? "ref:" + s.external_id : "name:" + s.name_key;
      if (seen.has(key)) { skipped++; continue; }
      seen.add(key);
      const names = kind === "prof" ? (Array.isArray(raw.classes) ? raw.classes : String(raw.classes ?? "").split(/[,;|]/)) : [];
      const linked = [];
      for (const name of names.slice(0, 60)) {
        if (typeof name !== "string" || !name.trim()) continue;
        const found = byClass.get(normalize(name)) ?? byClass.get(compact(name));
        if (found) linked.push(found); else unknownClasses++;
      }
      const byReference = s.external_id ? byRef.get(s.external_id) : null;
      const existing = byReference || byName.get(s.name_key) || byFull.get(compact(s.last_name + s.first_name));
      if (existing && targeted.has(existing.id)) { skipped++; continue; }
      if (!existing && !create) { notFound++; continue; }
      if (existing) targeted.add(existing.id);
      const entry = { ...s, role, classes:[...new Set(linked)], id:existing?.id ?? id(), code:barcode(), existing:Boolean(existing) };
      // Fiche retrouvée par le nom : nom et prénom gardés tels quels (Pronote ne distingue pas toujours le prénom du nom).
      if (existing && !byReference) Object.assign(entry, { first_name:existing.first_name, last_name:existing.last_name, name_key:existing.name_key,
        search_name:normalize(existing.first_name + " " + existing.last_name).replace(/[^\p{L}\p{N}]+/gu, " ").trim(), external_id:s.external_id ?? existing.external_id });
      // Groupes du prof (services Pronote) : rattachement aux groupes, créés s’ils manquent.
      if (kind === "prof" && Array.isArray(raw.groups)) {
        for (const value of raw.groups.slice(0, 80)) {
          const groupName = typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 65) : "";
          const groupKey = normalize(groupName);
          if (!groupKey) continue;
          if (!groupIds.has(groupKey)) { const created = id(); groupIds.set(groupKey, created); newGroups.set(groupKey, { id:created, name:groupName, normalized:groupKey }); }
          touchedGroups.add(groupKey);
          links.push({ group_id:groupIds.get(groupKey), staff_id:entry.id });
        }
      }
      entries.push(entry);
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      errors.push({ line:index + 2, message:error.message });
    }
  }
  const result = { added:entries.filter((row) => !row.existing).length, updated:entries.filter((row) => row.existing).length, skipped, unknown_classes:unknownClasses,
    not_found:notFound, groups:touchedGroups.size, new_groups:newGroups.size, errors };
  if (data.preview) return result;
  if (errors.length) fail(400, "Corrigez les lignes signalées avant de confirmer l’import.");
  const json = JSON.stringify(entries), logId = id(), groupKeys = JSON.stringify([...touchedGroups]);
  await m.batch([
    importLog(m, me, { id:logId, kind, source:typeof data.source === "string" ? data.source : "", clock, created:entries.filter((row) => !row.existing).map((row) => row.id),
      groups:[...newGroups.values()].map((row) => row.id), touched:[...targeted], groupKeys:[...touchedGroups] }),
    m.stmt(`UPDATE students AS s SET first_name=j->>'first_name',last_name=j->>'last_name',search_name=j->>'search_name',name_key=j->>'name_key',
        external_id=coalesce(j->>'external_id',s.external_id),active=1
      FROM (SELECT value AS j FROM json_each(?)) WHERE s.id=j->>'id' AND j->>'existing'=1`, json),
    m.stmt(`INSERT OR IGNORE INTO students (id,first_name,last_name,search_name,name_key,class_id,code,external_id,active)
      SELECT j->>'id',j->>'first_name',j->>'last_name',j->>'search_name',j->>'name_key',?,j->>'code',j->>'external_id',1
      FROM (SELECT value AS j FROM json_each(?)) WHERE j->>'existing'=0`, STAFF_CLASS[kind], json),
    m.stmt(`INSERT INTO staff_profiles (student_id,role) SELECT j->>'id',j->>'role' FROM (SELECT value AS j FROM json_each(?))
      WHERE EXISTS(SELECT 1 FROM students WHERE id=j->>'id') ON CONFLICT(student_id) DO UPDATE SET role=excluded.role`, json),
    m.stmt(`INSERT OR IGNORE INTO staff_classes SELECT j->>'id',c.value FROM (SELECT value AS j FROM json_each(?)), json_each(j->'classes') c
      WHERE EXISTS(SELECT 1 FROM students WHERE id=j->>'id')`, json),
    m.stmt(`INSERT OR IGNORE INTO school_groups(id,name,normalized,active) SELECT value->>'id',value->>'name',value->>'normalized',1 FROM json_each(?)`,
      JSON.stringify([...newGroups.values()])),
    m.stmt(`DELETE FROM group_staff WHERE group_id IN (SELECT id FROM school_groups WHERE normalized IN (SELECT value FROM json_each(?)))
      AND staff_id IN (SELECT id FROM students WHERE class_id=?)`, groupKeys, STAFF_CLASS[kind]),
    m.stmt(`INSERT OR IGNORE INTO group_staff SELECT value->>'group_id',value->>'staff_id' FROM json_each(?)
      WHERE EXISTS(SELECT 1 FROM students WHERE id=value->>'staff_id') AND EXISTS(SELECT 1 FROM school_groups WHERE id=value->>'group_id')`, JSON.stringify(links)),
    m.stmt("UPDATE import_log SET summary=? WHERE id=?", JSON.stringify({ added:result.added, updated:result.updated, groups:result.groups }), logId),
    audit(m, me, "confidentialite", "Import de fiches du personnel", kind === "prof" ? "Professeurs" : "Personnels", null, { lignes:entries.length, groupes:touchedGroups.size }),
  ]);
  return { ...result, import_id:logId };
}

// Accompagnateurs proposés pour une classe ou un groupe : profs de la classe (ou du groupe) d’abord, puis les autres adultes.
export async function companions(m, classId, groupId = "") {
  const rows = await m.list(`SELECT s.id,s.first_name,s.last_name,coalesce(p.role,'') AS role,
      CASE s.class_id WHEN 'personnes-prof' THEN 'prof' ELSE 'personnel' END AS kind,
      EXISTS(SELECT 1 FROM staff_classes x WHERE x.staff_id=s.id AND x.class_id=?)
        OR EXISTS(SELECT 1 FROM group_staff y WHERE y.staff_id=s.id AND y.group_id=?) AS suggested
    FROM students s LEFT JOIN staff_profiles p ON p.student_id=s.id
    WHERE s.active=1 AND ${STAFF_SQL} ORDER BY suggested DESC,kind,s.last_name,s.first_name LIMIT 2000`, classId ?? "", groupId ?? "");
  return rows.map((row) => ({ ...row, suggested:Boolean(row.suggested) }));
}
export async function checkedCompanions(m, value, fail) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 6 || value.some((item) => typeof item !== "string" || item.length > 80)) fail(400, "Six accompagnateurs au maximum.");
  const ids = [...new Set(value)];
  if (!ids.length) return [];
  const rows = await m.list(`SELECT s.id,s.first_name,s.last_name,coalesce(p.role,'') AS role FROM students s LEFT JOIN staff_profiles p ON p.student_id=s.id
    WHERE s.id IN (SELECT value FROM json_each(?)) AND s.active=1 AND ${STAFF_SQL}`, JSON.stringify(ids));
  if (rows.length !== ids.length) fail(409, "Un accompagnateur n’est plus disponible. Rechargez la fiche.");
  return ids.map((ident, position) => ({ ...rows.find((row) => row.id === ident), position }));
}

// Analyse détaillée : passages regroupés par jour et par dimension (encore nominatifs + archivés anonymes).
export async function statisticsCube(m, from, to, clock, fail) {
  if (!validDay(from) || !validDay(to) || from > to || to > parisClock(clock).day || Date.parse(to) - Date.parse(from) >= 366 * 86_400_000)
    fail(400, "Choisissez une période de 366 jours maximum qui se termine aujourd’hui ou plus tôt.");
  const rows = await m.list(`SELECT day,hour,public,source,class_label,prof,role,reason,duration,sum(visits) AS visits,sum(observed_ms) AS observed_ms,sum(early_exits) AS early_exits FROM (
      SELECT day,hour,public,source,class_label,prof,role,reason,
        CASE WHEN ms<900000 THEN 0 WHEN ms<1800000 THEN 1 WHEN ms<3600000 THEN 2 WHEN ms<7200000 THEN 3 ELSE 4 END AS duration,
        1 AS visits,ms AS observed_ms,(ended_at IS NOT NULL AND ended_at<expires_at) AS early_exits
      FROM (SELECT *,max(0,min(coalesce(ended_at,expires_at),expires_at,?)-starts_at) AS ms FROM visit_cube WHERE day BETWEEN ? AND ?)
      UNION ALL
      SELECT day,hour,public,source,class_label,prof,role,reason,duration,visits,observed_ms,early_exits FROM archived_facts WHERE day BETWEEN ? AND ?
    ) GROUP BY day,hour,public,source,class_label,prof,role,reason,duration ORDER BY day`, clock, from, to, from, to);
  const since = await m.one("SELECT min(day) AS first FROM (SELECT min(day) AS day FROM archived_facts UNION ALL SELECT min(day) FROM visit_cube)");
  return { from, to, rows, since:since?.first ?? null };
}

export async function staffApi({ m, me, path, method, request, url, clock, json, fail, payload, helpers }) {
  if (!path.startsWith("/api/gestion/personnels") && path !== "/api/gestion/statistiques/analyse") return null;
  const need = (...rights) => { if (!rights.some((right) => me.rights.includes(right))) fail(403, "Votre compte ne dispose pas de cet accès."); };
  if (path === "/api/gestion/statistiques/analyse" && method === "GET") {
    need("statistiques");
    return json(await statisticsCube(m, url.searchParams.get("from"), url.searchParams.get("to"), clock, fail));
  }
  // Liste des adultes : fiche d’appel (accompagnateurs) et composition des groupes (profs du groupe).
  if (path === "/api/gestion/personnels/accompagnateurs" && method === "GET") {
    need("arrivees", "groupes");
    return json({ rows:await companions(m, url.searchParams.get("class"), url.searchParams.get("group") ?? "") });
  }
  if (path === "/api/gestion/personnels/import" && method === "POST") {
    need("import");
    return json(await importStaff(m, me, await payload(request), helpers));
  }
  const item = path.match(/^\/api\/gestion\/personnels\/([a-f0-9-]{8,80})$/)?.[1];
  if (path === "/api/gestion/personnels" && method === "GET") {
    need("eleves", "eleves_voir", "badges");
    const archived = url.searchParams.get("archived") === "1" && me.rights.includes("eleves");
    return json({ rows:await staffList(m, staffKind(url.searchParams.get("kind"), fail), archived, me.rights.includes("badges") || me.rights.includes("eleves")) });
  }
  if ((path === "/api/gestion/personnels" && method === "POST") || (item && method === "PATCH")) {
    need("eleves");
    return json(await saveStaff(m, me, await payload(request), item ?? null, helpers));
  }
  if (item && method === "DELETE") {
    need("eleves");
    const [removed] = await m.batch([
      m.stmt(`UPDATE students SET active=0 WHERE id=? AND class_id LIKE 'personnes-%'`, item),
      m.stmt("UPDATE visits SET ended_at=? WHERE student_id=? AND ended_at IS NULL AND expires_at>?", clock, item, clock),
    ]);
    if (!removed.meta.changes) fail(404, "Fiche introuvable.");
    return json({ ok:true });
  }
  return null;
}
