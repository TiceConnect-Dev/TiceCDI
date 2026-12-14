import { audit } from "./audit.mjs";
import { scheduleKinds, validDay } from "./calendar.mjs";

const FORMAT = "cdi-backup";
const VERSION = 1;
export const maxBackupBytes = 14_000_000;
const chunkBytes = 450_000;
const encoder = new TextEncoder();

// Les références précèdent les tables qui en dépendent. Le suffixe ? indique une colonne nullable.
const schema = {
  classes: { text: "id name normalized", unique: ["id", "normalized"] },
  students: { text: "id first_name last_name search_name name_key class_id code external_id?", integer: "active",
    unique: ["id", "code", "external_id"], references: {class_id:"classes"} },
  // Profs et personnels (v1.20) : discipline ou fonction, et classes de chaque prof.
  staff_profiles: { text: "student_id role", unique: ["student_id"], references: {student_id:"students"} },
  staff_classes: { text: "staff_id class_id", unique: ["staff_id class_id"], references: {staff_id:"students",class_id:"classes"} },
  school_groups: { text: "id name normalized", integer: "active", unique: ["id", "normalized"] },
  group_members: { text: "group_id student_id", unique: ["group_id student_id"], references: {group_id:"school_groups",student_id:"students"} },
  // Profs et personnels des groupes (v1.21).
  group_staff: { text: "group_id staff_id", unique: ["group_id staff_id"], references: {group_id:"school_groups",staff_id:"students"} },
  planning: { text: "id day title kind class_id? notes group_id? series_id?", integer: "start_min end_min students_allowed", unique: ["id"],
    references: {class_id:"classes",group_id:"school_groups"} },
  attendance: { text: "id plan_id? roster_kind roster_id roster_name title actor", integer: "started_at ended_at? duration",
    unique: ["id", "plan_id"], references: {plan_id:"planning"} },
  attendance_members: { text: "attendance_id student_id first_name last_name class_name status", unique: ["attendance_id student_id"],
    references: {attendance_id:"attendance",student_id:"students"} },
  attendance_staff: { text: "attendance_id staff_id name role", integer: "position", unique: ["attendance_id staff_id"], references: {attendance_id:"attendance"} },
  visits: { text: "id student_id source class_name? attendance_id? reason?", integer: "starts_at expires_at ended_at?", unique: ["id"],
    references: {student_id:"students",attendance_id:"attendance"} },
  exclusions: { text: "id student_id reason until_day author", integer: "created_at revoked_at?", unique: ["id"], references: {student_id:"students"} },
  kiosk_settings: { text: "message", integer: "id is_open allow_second_hour use_hours capacity? hide_weekend", unique: ["id"] },
  opening_hours: { integer: "weekday start_min end_min", unique: ["weekday start_min"] },
  school_year: { text: "label transition_id? actor", integer: "opened_at closed_at?", unique: ["label"] },
  school_year_members: { text: "year_label student_id first_name last_name class_name", unique: ["year_label student_id"],
    references: {year_label:"school_year",student_id:"students"} },
  audit_log: { text: "id actor area action target before_json? after_json?", integer: "at", unique: ["id"] },
};

const tables = Object.entries(schema).map(([name, spec]) => {
  const columns = ["text", "integer"].flatMap(type => (spec[type] ?? "").split(" ").filter(Boolean).map(key => ({
    key: key.replace(/\?$/, ""), nullable: key.endsWith("?"), type,
  })));
  return {name, columns, columnList:columns.map(({key})=>key).join(","), unique:spec.unique.map(key=>key.split(" ")), references:spec.references ?? {}};
});
function object(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
function flag(value) { return value === 0 || value === 1; }
function validSpan(row) { return row.start_min >= 0 && row.start_min < row.end_min && row.end_min <= 1440; }
function validAudit(raw) {
  if (raw === null) return true;
  try { return object(JSON.parse(raw)); } catch { return false; }
}
const validRow = {
  students: row => flag(row.active),
  school_groups: row => flag(row.active),
  planning: row => validDay(row.day) && validSpan(row)
    && scheduleKinds.includes(row.kind) && flag(row.students_allowed),
  attendance: row => ["classe","groupe"].includes(row.roster_kind) && row.duration >= 5 && row.duration <= 240,
  attendance_members: row => ["present","retard","absent","excuse","attente","exclu"].includes(row.status),
  visits: row => row.starts_at < row.expires_at && ["individuel","classe","groupe"].includes(row.source),
  exclusions: row => validDay(row.until_day),
  kiosk_settings: row => row.id === 1 && [row.is_open,row.allow_second_hour,row.use_hours,row.hide_weekend].every(flag)
    && (row.capacity === null || (row.capacity >= 1 && row.capacity <= 1000)),
  opening_hours: row => row.weekday >= 1 && row.weekday <= 7 && validSpan(row),
  audit_log: row => validAudit(row.before_json) && validAudit(row.after_json),
};

function validColumn(row, {key, nullable, type}) {
  if (!Object.hasOwn(row, key)) return false;
  const value = row[key];
  if (value === null) return nullable;
  return type === "integer" ? Number.isSafeInteger(value) : typeof value === "string";
}

export async function exportBackup(m, clock, fail) {
  const data = await m.batch([
    ...tables.map(({name,columnList})=>m.stmt(`SELECT ${columnList} FROM ${name}`)),
    m.stmt("SELECT archived_before FROM privacy_state WHERE id=1"),
    m.stmt("SELECT * FROM daily_statistics ORDER BY day"),
    m.stmt("SELECT * FROM archived_breakdown ORDER BY day,kind,label"),
    m.stmt("SELECT * FROM archived_facts ORDER BY day,hour"),
    m.stmt("SELECT student_id FROM erased_students ORDER BY student_id"),
  ]);
  const backup = {
    format:FORMAT, version:VERSION, created_at:new Date(clock).toISOString(),
    tables:Object.fromEntries(tables.map(({name},index)=>[name,data[index].results])),
    privacy:{archived_before:data.at(-5).results[0].archived_before,daily:data.at(-4).results,breakdown:data.at(-3).results,facts:data.at(-2).results,erased:data.at(-1).results.map(r=>r.student_id)},
  };
  const serialized = JSON.stringify(backup);
  if (encoder.encode(serialized).byteLength > maxBackupBytes) fail(413, "Les données dépassent la taille maximale d’une sauvegarde depuis l’administration.");
  return serialized;
}

// Sauvegardes antérieures à la v1.14 : l’accès des élèves aux créneaux est déduit du type (fermeture = refusé).
function upgradeBackup(backup) {
  for (const row of Array.isArray(backup?.tables?.planning) ? backup.tables.planning : []) {
    if (object(row) && !Object.hasOwn(row, "students_allowed")) row.students_allowed = row.kind === "fermeture" ? 0 : 1;
    // Antérieures à la v1.22 : pas de créneaux répétés.
    if (object(row) && !Object.hasOwn(row, "series_id")) row.series_id = null;
  }
  // Antérieures à la v1.20 : ni profs ni personnels (classes réservées ajoutées, tables vides).
  if (object(backup?.tables)) {
    for (const name of ["staff_profiles", "staff_classes", "attendance_staff"]) backup.tables[name] ??= [];
    // Antérieures à la v1.21 : pas de profs ni de personnels rattachés aux groupes.
    backup.tables.group_staff ??= [];
    const classes = Array.isArray(backup.tables.classes) ? backup.tables.classes : [];
    for (const [id, name, normalized] of [["personnes-prof","Professeurs","~professeurs"],["personnes-personnel","Personnels","~personnels"]]) {
      if (!classes.some(row => object(row) && row.id === id)) classes.push({id, name, normalized});
    }
  }
  // Antérieures à la v1.15 : pas de motif de présence.
  for (const row of Array.isArray(backup?.tables?.visits) ? backup.tables.visits : []) {
    if (object(row) && !Object.hasOwn(row, "reason")) row.reason = null;
  }
}
export function inspectBackup(backup, fail) {
  upgradeBackup(backup);
  if (!object(backup) || backup.format !== FORMAT || backup.version !== VERSION
    || typeof backup.created_at !== "string" || !Number.isFinite(Date.parse(backup.created_at))
    || !object(backup.tables) || Object.keys(backup.tables).length !== tables.length) {
    fail(400, "Le fichier n’est pas une sauvegarde CDI dans un format pris en charge.");
  }
  const counts = {};
  const keys = new Map();
  for (const {name,columns,unique,references} of tables) {
    const rows = backup.tables[name];
    if (!Array.isArray(rows)) fail(400, "La sauvegarde est incomplète.");
    const indexes = unique.map(fields=>({fields,seen:new Set()}));
    for (const row of rows) {
      if (!object(row) || Object.keys(row).length !== columns.length || !columns.every(column=>validColumn(row,column))
        || (validRow[name] && !validRow[name](row))) fail(400, `Données invalides dans la rubrique « ${name} ».`);
      for (const [field, target] of Object.entries(references)) {
        if (row[field] !== null && !keys.get(target).has(JSON.stringify([row[field]]))) {
          fail(400, `Référence introuvable dans la rubrique « ${name} ».`);
        }
      }
      for (const {fields,seen} of indexes) {
        const values = fields.map(field=>row[field]);
        if (values.includes(null)) continue;
        const key = JSON.stringify(values);
        if (seen.has(key)) fail(400, `Des données sont en double dans la rubrique « ${name} ».`);
        seen.add(key);
      }
    }
    keys.set(name, indexes[0].seen);
    counts[name] = rows.length;
  }
  return {created_at:backup.created_at, counts};
}

export async function restoreBackup(m, me, backup, summary, fail, recovery = []) {
  const statements = [...tables].reverse().filter(({name})=>name!=="audit_log").map(({name})=>m.stmt(`DELETE FROM ${name}`));
  for (const {name,columns,columnList} of tables) {
    const extract = columns.map(({key})=>`json_extract(value,'$.${key}')`).join(",");
    const sql = `INSERT ${name==="audit_log"?"OR IGNORE ":""}INTO ${name} (${columnList}) SELECT ${extract} FROM json_each(?)`;
    let chunk = [];
    let bytes = 2;
    for (const row of backup.tables[name]) {
      const data = JSON.stringify(row);
      const size = encoder.encode(data).byteLength + 1;
      if (size > chunkBytes - 2) fail(400, `Une ligne de la rubrique « ${name} » est trop volumineuse.`);
      if (bytes + size > chunkBytes) {
        statements.push(m.stmt(sql, "[" + chunk.join(",") + "]"));
        chunk = [];
        bytes = 2;
      }
      chunk.push(data);
      bytes += size;
    }
    if (chunk.length) statements.push(m.stmt(sql, "[" + chunk.join(",") + "]"));
  }
  // La corbeille et l’état avant import désignent des fiches de la base remplacée : ils ne s’appliquent plus.
  statements.push(m.stmt("DELETE FROM trash_items"), m.stmt("UPDATE import_log SET undo=NULL"));
  statements.push(...recovery);
  statements.push(audit(m, me, "sauvegarde", "Restauration d’une sauvegarde", "Données du CDI", null, {
    sauvegarde_du:summary.created_at,
    élèves:summary.counts.students,
    présences:summary.counts.visits,
    créneaux:summary.counts.planning,
  }));
  await m.batch(statements);
}
