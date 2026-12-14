// Actions groupées, corbeille (30 jours), profs et personnels des groupes, journal et annulation des imports (v1.21).
// Logique identique à php/app/bulk.php (édition PHP) : les requêtes SQL sont les mêmes.
import { audit } from "./audit.mjs";

export const TRASH_DAYS = 30;
export const TRASH_MS = TRASH_DAYS * 86_400_000;
const MAX_IDS = 5000;
// Type d’une fiche de l’annuaire selon sa classe (les profs et personnels sont dans des classes réservées).
export const PERSON_KIND = "CASE s.class_id WHEN 'personnes-prof' THEN 'prof' WHEN 'personnes-personnel' THEN 'personnel' ELSE 'eleve' END";
const inIds = "(SELECT value FROM json_each(?))";
const SCOPES = { eleves:"s.class_id NOT LIKE 'personnes-%'", personnels:"s.class_id LIKE 'personnes-%'" };

export function idList(value, fail, max = MAX_IDS) {
  if (!Array.isArray(value) || !value.length || value.length > max || value.some((item) => typeof item !== "string" || !item || item.length > 80)) {
    fail(400, "Sélectionnez au moins une ligne.");
  }
  return [...new Set(value)];
}

// Fiches de l’annuaire mises à la corbeille : retirées de la borne, présence en cours terminée, restaurables 30 jours.
export function trashPeople(m, ids, scope, clock, author) {
  const json = JSON.stringify(ids);
  return [
    m.stmt(`UPDATE students AS s SET active=0 WHERE s.id IN ${inIds} AND ${scope}`, json),
    m.stmt(`INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT ${PERSON_KIND},s.id,?,? FROM students s
      WHERE s.id IN ${inIds} AND ${scope}`, clock, author, json),
    m.stmt(`UPDATE visits SET ended_at=? WHERE ended_at IS NULL AND expires_at>? AND student_id IN ${inIds}`, clock, clock, json),
  ];
}
export function trashGroups(m, ids, clock, author) {
  const json = JSON.stringify(ids);
  return [
    m.stmt(`UPDATE school_groups SET active=0 WHERE id IN ${inIds}`, json),
    m.stmt(`INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT 'groupe',id,?,? FROM school_groups WHERE id IN ${inIds}`, clock, author, json),
  ];
}
// Suppression définitive des éléments de la corbeille qui vérifient `condition` (expiration ou demande explicite).
// Une fiche est supprimée comme un effacement (passages gardés en compteurs anonymes), sans vider les sauvegardes.
export function trashPurge(m, clock, condition, ...params) {
  const groups = `SELECT t.item_id FROM trash_items t JOIN school_groups g ON g.id=t.item_id WHERE t.kind='groupe' AND g.active=0 AND (${condition})`;
  return [
    m.stmt(`INSERT INTO privacy_tasks(op,clock,student_id) SELECT 'trash',?,t.item_id FROM trash_items t JOIN students s ON s.id=t.item_id
      WHERE t.kind<>'groupe' AND s.active=0 AND (${condition})`, clock, ...params),
    m.stmt(`UPDATE planning SET group_id=NULL WHERE group_id IN (${groups})`, ...params),
    m.stmt(`DELETE FROM school_groups WHERE active=0 AND id IN (${groups})`, ...params),
    m.stmt(`DELETE FROM trash_items WHERE (kind='groupe' AND item_id NOT IN (SELECT id FROM school_groups))
      OR (kind<>'groupe' AND item_id NOT IN (SELECT id FROM students))`),
  ];
}
// Passage régulier (purge) : fin des 30 jours de corbeille.
export function trashExpiry(m, clock) {
  return [...trashPurge(m, clock, "deleted_at<?", clock - TRASH_MS), m.stmt("DELETE FROM trash_items WHERE deleted_at<?", clock - TRASH_MS)];
}

export async function trashRows(m, me) {
  const people = me.rights.includes("eleves"), groups = me.rights.includes("groupes");
  const rows = await m.list(`SELECT t.kind,t.item_id AS id,t.deleted_at,t.author,s.first_name,s.last_name,
      CASE WHEN t.kind='groupe' THEN g.name ELSE c.name END AS detail,
      CASE WHEN t.kind='groupe' THEN (SELECT count(*) FROM group_members gm WHERE gm.group_id=g.id) ELSE NULL END AS members
    FROM trash_items t LEFT JOIN students s ON t.kind<>'groupe' AND s.id=t.item_id LEFT JOIN classes c ON c.id=s.class_id
    LEFT JOIN school_groups g ON t.kind='groupe' AND g.id=t.item_id
    WHERE ((t.kind='groupe' AND g.active=0 AND ?=1) OR (t.kind<>'groupe' AND s.active=0 AND ?=1))
    ORDER BY t.deleted_at DESC,t.item_id LIMIT 5000`, Number(groups), Number(people));
  return rows.map((row) => ({ ...row, expires_at:row.deleted_at + TRASH_MS }));
}

// Actions groupées depuis les listes (élèves, profs et personnels, groupes, classes).
export async function bulkAction(m, me, body, clock, fail) {
  const need = (...rights) => { if (!rights.some((right) => me.rights.includes(right))) fail(403, "Votre compte ne dispose pas de cet accès."); };
  const { target, action } = body ?? {};
  const ids = idList(body?.ids, fail);
  const json = JSON.stringify(ids);
  const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
  if (target === "eleves" || target === "personnels") {
    need("eleves");
    const scope = SCOPES[target];
    const label = target === "eleves" ? "Élèves" : "Profs et personnels";
    const found = (await m.one(`SELECT count(*) AS total FROM students s WHERE s.id IN ${inIds} AND ${scope}`, json)).total;
    if (!found) fail(404, "Aucune fiche sélectionnée n’est disponible. Actualisez la page.");
    let statements, message;
    if (action === "supprimer") {
      statements = trashPeople(m, ids, scope, clock, me.name);
      message = `${plural(found, "fiche")} dans la corbeille. Restaurables pendant ${TRASH_DAYS} jours.`;
    } else if (action === "retirer") {
      statements = [m.stmt(`UPDATE students AS s SET active=0 WHERE s.id IN ${inIds} AND ${scope}`, json),
        m.stmt(`UPDATE visits SET ended_at=? WHERE ended_at IS NULL AND expires_at>? AND student_id IN ${inIds}`, clock, clock, json)];
      message = `${plural(found, "fiche")} ${found > 1 ? "retirées" : "retirée"} de la borne.`;
    } else if (action === "reactiver") {
      statements = [m.stmt(`UPDATE students AS s SET active=1 WHERE s.id IN ${inIds} AND ${scope}`, json)];
      message = `${plural(found, "fiche")} ${found > 1 ? "réactivées" : "réactivée"}.`;
    } else if (action === "classe" && target === "eleves") {
      const classId = typeof body.class_id === "string" ? body.class_id : "";
      if (classId.startsWith("personnes-") || !await m.one("SELECT id FROM classes WHERE id=?", classId)) fail(400, "Choisissez une classe existante.");
      statements = [m.stmt(`UPDATE students AS s SET class_id=? WHERE s.id IN ${inIds} AND ${scope}`, classId, json)];
      message = `${plural(found, "élève")} ${found > 1 ? "déplacés" : "déplacé"}.`;
    } else fail(400, "Action inconnue.");
    await m.batch([...statements, audit(m, me, "confidentialite", "Action groupée · " + action, label, null, { fiches:found })]);
    return { ok:true, count:found, message };
  }
  if (target === "groupes") {
    need("groupes");
    const found = (await m.one(`SELECT count(*) AS total FROM school_groups WHERE id IN ${inIds}`, json)).total;
    if (!found) fail(404, "Aucun groupe sélectionné n’est disponible. Actualisez la page.");
    let statements, message;
    if (action === "supprimer") { statements = trashGroups(m, ids, clock, me.name); message = `${plural(found, "groupe")} dans la corbeille.`; }
    else if (action === "archiver" || action === "activer") {
      statements = [m.stmt(`UPDATE school_groups SET active=? WHERE id IN ${inIds}`, Number(action === "activer"), json)];
      message = `${plural(found, "groupe")} ${action === "activer" ? (found > 1 ? "activés" : "activé") : (found > 1 ? "archivés" : "archivé")}.`;
    } else fail(400, "Action inconnue.");
    await m.batch([...statements, audit(m, me, "groupes", "Action groupée · " + action, "Groupes", null, { groupes:found })]);
    return { ok:true, count:found, message };
  }
  if (target === "classes") {
    need("classes");
    if (action !== "supprimer") fail(400, "Action inconnue.");
    if (ids.some((item) => item.startsWith("personnes-"))) fail(409, "Les classes Professeurs et Personnels sont réservées.");
    const rows = await m.list(`SELECT id,name,(SELECT count(*) FROM students WHERE class_id=c.id AND active=1) AS active,
      (SELECT count(*) FROM students WHERE class_id=c.id AND active=0) AS retired FROM classes c WHERE id IN ${inIds}`, json);
    if (!rows.length) fail(404, "Aucune classe sélectionnée n’est disponible. Actualisez la page.");
    let moveTo = typeof body.move_to === "string" && body.move_to ? body.move_to : null;
    if (moveTo && (ids.includes(moveTo) || moveTo.startsWith("personnes-") || !await m.one("SELECT id FROM classes WHERE id=?", moveTo))) fail(400, "Choisissez une classe qui n’est pas supprimée.");
    const active = rows.reduce((total, row) => total + row.active, 0), retired = rows.reduce((total, row) => total + row.retired, 0);
    if (active && !moveTo) fail(409, `Choisissez la classe qui accueillera les ${plural(active, "élève")} des classes supprimées.`);
    const statements = [];
    if (!moveTo && retired) {
      moveTo = (await m.one("SELECT id FROM classes WHERE normalized=?", "anciens eleves"))?.id;
      if (moveTo && ids.includes(moveTo)) fail(409, "La classe « Anciens élèves » conserve les fiches retirées.");
      if (!moveTo) { moveTo = crypto.randomUUID(); statements.push(m.stmt("INSERT INTO classes VALUES (?,?,?)", moveTo, "Anciens élèves", "anciens eleves")); }
    }
    if (moveTo) statements.push(m.stmt(`UPDATE students SET class_id=? WHERE class_id IN ${inIds}`, moveTo, json));
    statements.push(m.stmt(`UPDATE planning SET class_id=NULL WHERE class_id IN ${inIds}`, json),
      m.stmt(`DELETE FROM classes WHERE id IN ${inIds}`, json),
      audit(m, me, "confidentialite", "Suppression groupée de classes", rows.map((row) => row.name).join(", ").slice(0, 300), null, { classes:rows.length, eleves_deplaces:active + retired }));
    await m.batch(statements);
    return { ok:true, count:rows.length, message:`${plural(rows.length, "classe")} ${rows.length > 1 ? "supprimées" : "supprimée"}.` };
  }
  fail(400, "Liste inconnue.");
}

export async function trashAction(m, me, body, clock, fail) {
  const items = Array.isArray(body?.items) ? body.items : null;
  if (!items || !items.length || items.length > MAX_IDS || items.some((item) => !["eleve", "prof", "personnel", "groupe"].includes(item?.kind)
    || typeof item.id !== "string" || !item.id || item.id.length > 80)) fail(400, "Sélectionnez au moins un élément de la corbeille.");
  const people = [...new Set(items.filter((item) => item.kind !== "groupe").map((item) => item.id))];
  const groups = [...new Set(items.filter((item) => item.kind === "groupe").map((item) => item.id))];
  if (people.length && !me.rights.includes("eleves")) fail(403, "Votre compte ne dispose pas de cet accès.");
  if (groups.length && !me.rights.includes("groupes")) fail(403, "Votre compte ne dispose pas de cet accès.");
  const json = JSON.stringify([...people, ...groups]);
  if (body.action === "restaurer") {
    const [restored, restoredGroups] = await m.batch([
      m.stmt(`UPDATE students SET active=1 WHERE id IN (SELECT item_id FROM trash_items WHERE kind<>'groupe' AND item_id IN ${inIds})`, JSON.stringify(people)),
      m.stmt(`UPDATE school_groups SET active=1 WHERE id IN (SELECT item_id FROM trash_items WHERE kind='groupe' AND item_id IN ${inIds})`, JSON.stringify(groups)),
      audit(m, me, "confidentialite", "Restauration depuis la corbeille", "Corbeille", null, { fiches:people.length, groupes:groups.length }),
    ]);
    const count = restored.meta.changes + restoredGroups.meta.changes;
    return { ok:true, count, message:count > 1 ? `${count} éléments restaurés.` : count ? "Élément restauré." : "Rien à restaurer : actualisez la corbeille." };
  }
  if (body.action === "supprimer") {
    const count = (await m.one(`SELECT count(*) AS total FROM trash_items WHERE item_id IN ${inIds}`, json)).total;
    await m.batch([...trashPurge(m, clock, `item_id IN ${inIds}`, json),
      audit(m, me, "confidentialite", "Suppression définitive depuis la corbeille", "Corbeille", null, { elements:count })]);
    return { ok:true, count, message:count > 1 ? `${count} éléments supprimés définitivement.` : "Élément supprimé définitivement." };
  }
  fail(400, "Action inconnue.");
}

// ——— Journal des imports ———
// État avant import (lu dans la même transaction, avant les écritures) : fiches mises à jour, groupes touchés.
export const IMPORT_SNAPSHOT = `json_object(
  'created_people',json(?),'created_classes',json(?),'created_groups',json(?),'retired',json(?),
  'people_before',json((SELECT json_group_array(json_object('id',s.id,'first_name',s.first_name,'last_name',s.last_name,'search_name',s.search_name,
    'name_key',s.name_key,'class_id',s.class_id,'external_id',s.external_id,'active',s.active,'role',p.role,
    'classes',json((SELECT json_group_array(x.class_id) FROM staff_classes x WHERE x.staff_id=s.id)),
    'trashed',EXISTS(SELECT 1 FROM trash_items t WHERE t.kind<>'groupe' AND t.item_id=s.id)))
    FROM students s LEFT JOIN staff_profiles p ON p.student_id=s.id WHERE s.id IN (SELECT value FROM json_each(?)))),
  'groups_before',json((SELECT json_group_array(json_object('id',g.id,'name',g.name,'normalized',g.normalized,'active',g.active,
    'trashed',EXISTS(SELECT 1 FROM trash_items t WHERE t.kind='groupe' AND t.item_id=g.id),
    'members',json((SELECT json_group_array(x.student_id) FROM group_members x WHERE x.group_id=g.id)),
    'staff',json((SELECT json_group_array(x.staff_id) FROM group_staff x WHERE x.group_id=g.id))))
    FROM school_groups g WHERE g.normalized IN (SELECT value FROM json_each(?)))))`;
export function importLog(m, me, entry) {
  const { id, kind, source, created = [], classes = [], groups = [], retired = [], touched = [], groupKeys = [], clock } = entry;
  return m.stmt(`INSERT INTO import_log(id,at,actor,kind,source,summary,undo) VALUES (?,?,?,?,?,'{}',${IMPORT_SNAPSHOT})`,
    id, clock, me.name, kind, String(source ?? "").slice(0, 60), JSON.stringify(created), JSON.stringify(classes), JSON.stringify(groups),
    JSON.stringify(retired), JSON.stringify(touched), JSON.stringify(groupKeys));
}
// Annulation : mêmes requêtes dans les deux éditions ; `?` = état avant import (JSON).
export const UNDO_SQL = [
  `UPDATE students AS s SET first_name=j->>'first_name',last_name=j->>'last_name',search_name=j->>'search_name',name_key=j->>'name_key',
    class_id=j->>'class_id',external_id=j->>'external_id',active=j->>'active'
    FROM (SELECT value AS j FROM json_each(?,'$.people_before')) WHERE s.id=j->>'id' AND EXISTS(SELECT 1 FROM classes c WHERE c.id=j->>'class_id')`,
  `INSERT INTO staff_profiles(student_id,role) SELECT value->>'id',value->>'role' FROM json_each(?,'$.people_before')
    WHERE value->>'role' IS NOT NULL AND EXISTS(SELECT 1 FROM students WHERE id=value->>'id') ON CONFLICT(student_id) DO UPDATE SET role=excluded.role`,
  `DELETE FROM staff_classes WHERE staff_id IN (SELECT value->>'id' FROM json_each(?,'$.people_before') WHERE value->>'role' IS NOT NULL)`,
  `INSERT OR IGNORE INTO staff_classes SELECT p.value->>'id',c.value FROM json_each(?,'$.people_before') p, json_each(p.value->'classes') c
    WHERE p.value->>'role' IS NOT NULL AND EXISTS(SELECT 1 FROM classes WHERE id=c.value) AND EXISTS(SELECT 1 FROM students WHERE id=p.value->>'id')`,
  `UPDATE students SET active=1 WHERE id IN (SELECT value FROM json_each(?,'$.retired'))`,
  `UPDATE school_groups AS g SET name=j->>'name',normalized=j->>'normalized',active=j->>'active'
    FROM (SELECT value AS j FROM json_each(?,'$.groups_before')) WHERE g.id=j->>'id'`,
  `DELETE FROM group_members WHERE group_id IN (SELECT value->>'id' FROM json_each(?,'$.groups_before'))`,
  `INSERT OR IGNORE INTO group_members SELECT g.value->>'id',x.value FROM json_each(?,'$.groups_before') g, json_each(g.value->'members') x
    WHERE EXISTS(SELECT 1 FROM students WHERE id=x.value) AND EXISTS(SELECT 1 FROM school_groups WHERE id=g.value->>'id')`,
  `DELETE FROM group_staff WHERE group_id IN (SELECT value->>'id' FROM json_each(?,'$.groups_before'))`,
  `INSERT OR IGNORE INTO group_staff SELECT g.value->>'id',x.value FROM json_each(?,'$.groups_before') g, json_each(g.value->'staff') x
    WHERE EXISTS(SELECT 1 FROM students WHERE id=x.value) AND EXISTS(SELECT 1 FROM school_groups WHERE id=g.value->>'id')`,
  `DELETE FROM classes WHERE id IN (SELECT value FROM json_each(?,'$.created_classes'))
    AND NOT EXISTS(SELECT 1 FROM students WHERE class_id=classes.id) AND NOT EXISTS(SELECT 1 FROM planning WHERE class_id=classes.id)`,
];
// Requêtes avec (horodatage, auteur, état) : fiches et groupes créés par l’import mis à la corbeille, corbeille d’avant rétablie.
export const UNDO_TRASH_SQL = [
  `UPDATE students SET active=0 WHERE id IN (SELECT value FROM json_each(?3,'$.created_people')) AND ?1>0 AND ?2 IS NOT NULL`,
  `INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT ${PERSON_KIND},s.id,?1,?2 FROM students s
    WHERE s.id IN (SELECT value FROM json_each(?3,'$.created_people'))
    OR (s.active=0 AND s.id IN (SELECT value->>'id' FROM json_each(?3,'$.people_before') WHERE value->>'trashed'=1))`,
  `UPDATE visits SET ended_at=?1 WHERE ended_at IS NULL AND expires_at>?1 AND ?2 IS NOT NULL AND student_id IN (SELECT value FROM json_each(?3,'$.created_people'))`,
  `UPDATE school_groups SET active=0 WHERE id IN (SELECT value FROM json_each(?3,'$.created_groups')) AND ?1>0 AND ?2 IS NOT NULL`,
  `INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT 'groupe',g.id,?1,?2 FROM school_groups g
    WHERE g.id IN (SELECT value FROM json_each(?3,'$.created_groups'))
    OR (g.active=0 AND g.id IN (SELECT value->>'id' FROM json_each(?3,'$.groups_before') WHERE value->>'trashed'=1))`,
];
const SOURCE_LABELS = { eleves:"Élèves", prof:"Professeurs", personnel:"Personnels" };
export async function importsList(m) {
  const rows = await m.list("SELECT id,at,actor,kind,source,summary,undo IS NOT NULL AS undoable,undone_at,undone_by FROM import_log ORDER BY at DESC,id DESC LIMIT 30");
  const latest = rows[0]?.id;
  return rows.map(({ summary, undoable, ...row }) => ({ ...row, label:SOURCE_LABELS[row.kind], summary:JSON.parse(summary || "{}"),
    can_undo:row.id === latest && Boolean(undoable) && !row.undone_at }));
}
export async function undoImport(m, me, ident, clock, fail) {
  const latest = await m.one("SELECT id,kind,undo,undone_at FROM import_log ORDER BY at DESC,id DESC LIMIT 1");
  if (!latest || latest.id !== ident) fail(409, "Seul le dernier import peut être annulé.");
  if (latest.undone_at || !latest.undo) fail(409, "Cet import ne peut plus être annulé (déjà annulé ou plus de 30 jours).");
  const undo = latest.undo;
  await m.batch([
    ...UNDO_SQL.map((sql) => m.stmt(sql, undo)),
    ...UNDO_TRASH_SQL.map((sql) => m.stmt(sql, clock, me.name, undo)),
    m.stmt("UPDATE import_log SET undo=NULL,undone_at=?,undone_by=? WHERE id=?", clock, me.name, ident),
    audit(m, me, "confidentialite", "Annulation d’un import", SOURCE_LABELS[latest.kind] ?? "Import", null, null),
  ]);
  return { ok:true };
}

export async function bulkApi({ m, me, path, method, request, clock, json, fail, payload }) {
  if (path === "/api/gestion/lot" && method === "POST") return json(await bulkAction(m, me, await payload(request), clock, fail));
  if (path === "/api/gestion/corbeille" && ["GET", "POST"].includes(method)) {
    if (!me.rights.includes("eleves") && !me.rights.includes("groupes")) fail(403, "Votre compte ne dispose pas de cet accès.");
    if (method === "GET") return json({ rows:await trashRows(m, me), days:TRASH_DAYS });
    return json(await trashAction(m, me, await payload(request), clock, fail));
  }
  if (path === "/api/gestion/imports" && method === "GET") {
    if (!me.rights.includes("import")) fail(403, "Votre compte ne dispose pas de cet accès.");
    return json({ rows:await importsList(m) });
  }
  const undo = path.match(/^\/api\/gestion\/imports\/([a-f0-9-]{36})\/annuler$/)?.[1];
  if (undo && method === "POST") {
    if (!me.rights.includes("import")) fail(403, "Votre compte ne dispose pas de cet accès.");
    return json(await undoImport(m, me, undo, clock, fail));
  }
  return null;
}
