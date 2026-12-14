-- v1.21 : corbeille, profs et personnels des groupes, journal des imports.

-- Corbeille : fiches (élèves, profs, personnels) et groupes supprimés, restaurables pendant 30 jours.
-- Au-delà, une fiche est supprimée comme un effacement (passages conservés en compteurs anonymes), sans vider les sauvegardes.
CREATE TABLE trash_items (
  kind TEXT NOT NULL CHECK(kind IN ('eleve','prof','personnel','groupe')),
  item_id TEXT NOT NULL,
  deleted_at INTEGER NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(kind,item_id)
);
CREATE INDEX trash_items_time ON trash_items(deleted_at);
-- Une fiche réactivée (restauration, nouvel import, réactivation) sort de la corbeille, quelle que soit l’édition.
CREATE TRIGGER trash_student_back AFTER UPDATE OF active ON students WHEN NEW.active=1 BEGIN
  DELETE FROM trash_items WHERE item_id=NEW.id AND kind<>'groupe';
END;
CREATE TRIGGER trash_group_back AFTER UPDATE OF active ON school_groups WHEN NEW.active=1 BEGIN
  DELETE FROM trash_items WHERE item_id=NEW.id AND kind='groupe';
END;

-- Profs et personnels d’un groupe (référents) : proposés en premier comme accompagnateurs du groupe.
CREATE TABLE group_staff (
  group_id TEXT NOT NULL REFERENCES school_groups(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  PRIMARY KEY(group_id,staff_id)
);
CREATE INDEX group_staff_staff ON group_staff(staff_id);

-- Journal des imports : résumé conservé avec le journal ; état avant import gardé 30 jours pour annuler le dernier import.
CREATE TABLE import_log (
  id TEXT PRIMARY KEY NOT NULL,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('eleves','prof','personnel')),
  source TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '{}',
  undo TEXT,
  undone_at INTEGER,
  undone_by TEXT
);
CREATE INDEX import_log_at ON import_log(at DESC);

-- Nouvelle opération « trash » (fin de corbeille) : la table des tâches, toujours vide, est recréée avec la nouvelle règle.
DROP TRIGGER privacy_apply;
DROP TABLE privacy_tasks;
CREATE TABLE privacy_tasks (
  op TEXT NOT NULL CHECK(op IN ('purge','erase','restore','trash')),
  clock INTEGER NOT NULL,
  cutoff INTEGER NOT NULL DEFAULT 0,
  audit_cutoff INTEGER NOT NULL DEFAULT 0,
  backup_cutoff INTEGER NOT NULL DEFAULT 0,
  student_id TEXT
);
CREATE TRIGGER privacy_apply AFTER INSERT ON privacy_tasks BEGIN
  DELETE FROM visits
    WHERE NEW.op='restore' AND starts_at<(SELECT archived_before FROM privacy_state)
      AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock;

  INSERT INTO daily_statistics(day,visits,group_visits,early_exits,observed_ms,distinct_floor)
  SELECT day,count(*),sum(source IN ('classe','groupe')),
    sum(ended_at IS NOT NULL AND ended_at<expires_at),
    sum(max(0,min(coalesce(ended_at,expires_at),expires_at,NEW.clock)-starts_at)),count(DISTINCT student_id)
  FROM dated_visits
  WHERE (NEW.op IN ('erase','trash') AND student_id=NEW.student_id)
    OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
        AND student_id NOT IN (SELECT student_id FROM erased_students))
  GROUP BY day
  ON CONFLICT(day) DO UPDATE SET visits=visits+excluded.visits,group_visits=group_visits+excluded.group_visits,
    early_exits=early_exits+excluded.early_exits,observed_ms=observed_ms+excluded.observed_ms,distinct_floor=max(distinct_floor,excluded.distinct_floor);

  -- Répartitions anonymes conservées avec les totaux : heure d’arrivée, durée, type de venue et classe.
  INSERT INTO archived_breakdown(day,kind,label,visits,group_visits,students)
  SELECT day,'hour',printf('%02d',hour),count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM visit_facts WHERE (NEW.op IN ('erase','trash') AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students))
    GROUP BY day,hour
  UNION ALL
  SELECT day,'duration',CASE WHEN d<15 THEN '0' WHEN d<30 THEN '1' WHEN d<60 THEN '2' WHEN d<120 THEN '3' ELSE '4' END AS bucket,
      count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM (SELECT day,source,student_id,max(0,min(coalesce(ended_at,expires_at),expires_at,NEW.clock)-starts_at)/60000.0 AS d
      FROM visit_facts WHERE (NEW.op IN ('erase','trash') AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students)))
    GROUP BY day,bucket
  UNION ALL
  SELECT day,'source',source,count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM visit_facts WHERE (NEW.op IN ('erase','trash') AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students))
    GROUP BY day,source
  UNION ALL
  SELECT day,'class',class_label,count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM visit_facts WHERE ((NEW.op IN ('erase','trash') AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students))) AND class_label IS NOT NULL
    GROUP BY day,class_label
  ON CONFLICT(day,kind,label) DO UPDATE SET visits=visits+excluded.visits,group_visits=group_visits+excluded.group_visits,
    students=max(students,excluded.students);

  -- Analyse détaillée (v1.20) : passages archivés en compteurs anonymes croisés (public, type, classe, prof
  -- accompagnateur, discipline ou fonction, motif, heure d'arrivée, durée).
  INSERT INTO archived_facts(day,hour,public,source,class_label,prof,role,reason,duration,visits,observed_ms,early_exits)
  SELECT day,hour,public,source,class_label,prof,role,reason,
      CASE WHEN d<15 THEN 0 WHEN d<30 THEN 1 WHEN d<60 THEN 2 WHEN d<120 THEN 3 ELSE 4 END AS bucket,
      count(*),sum(ms),sum(early)
    FROM (SELECT *,max(0,min(coalesce(ended_at,expires_at),expires_at,NEW.clock)-starts_at) AS ms,
        max(0,min(coalesce(ended_at,expires_at),expires_at,NEW.clock)-starts_at)/60000.0 AS d,
        (ended_at IS NOT NULL AND ended_at<expires_at) AS early
      FROM visit_cube WHERE (NEW.op IN ('erase','trash') AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students)))
    GROUP BY day,hour,public,source,class_label,prof,role,reason,bucket
  ON CONFLICT(day,hour,public,source,class_label,prof,role,reason,duration) DO UPDATE SET visits=visits+excluded.visits,
    observed_ms=observed_ms+excluded.observed_ms,early_exits=early_exits+excluded.early_exits;

  INSERT OR IGNORE INTO erased_students SELECT NEW.student_id WHERE NEW.op IN ('erase','trash');

  DELETE FROM visits WHERE (NEW.op IN ('erase','trash','restore') AND student_id IN (SELECT student_id FROM erased_students))
    OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock);

  UPDATE visits SET attendance_id=NULL
    WHERE NEW.op IN ('purge','restore') AND attendance_id IN
      (SELECT id FROM attendance WHERE started_at<NEW.cutoff)
      AND NOT EXISTS (SELECT 1 FROM visits AS active WHERE active.attendance_id=visits.attendance_id
        AND active.ended_at IS NULL AND active.expires_at>NEW.clock);
  DELETE FROM attendance_staff WHERE NEW.op IN ('purge','restore') AND attendance_id IN (SELECT id FROM attendance WHERE started_at<NEW.cutoff
    AND NOT EXISTS(SELECT 1 FROM visits WHERE attendance_id=attendance.id));
  DELETE FROM attendance WHERE NEW.op IN ('purge','restore') AND started_at<NEW.cutoff
    AND NOT EXISTS(SELECT 1 FROM visits WHERE attendance_id=attendance.id);
  DELETE FROM attendance_members WHERE NEW.op IN ('erase','trash','restore') AND student_id IN (SELECT student_id FROM erased_students);

  DELETE FROM school_year_members
    WHERE (NEW.op IN ('erase','trash','restore') AND student_id IN (SELECT student_id FROM erased_students))
       OR (NEW.op IN ('purge','restore') AND year_label IN (SELECT label FROM school_year WHERE closed_at<NEW.cutoff));
  DELETE FROM exclusions
    WHERE (NEW.op IN ('erase','trash','restore') AND student_id IN (SELECT student_id FROM erased_students))
       OR (NEW.op IN ('purge','restore') AND NEW.cutoff>0
          AND (revoked_at<NEW.cutoff OR until_day<date(NEW.cutoff/1000+7200,'unixepoch')));
  DELETE FROM group_members WHERE NEW.op IN ('erase','trash','restore') AND student_id IN (SELECT student_id FROM erased_students);
  DELETE FROM attendance_staff WHERE NEW.op IN ('erase','trash','restore') AND staff_id IN (SELECT student_id FROM erased_students);
  DELETE FROM staff_classes WHERE NEW.op IN ('erase','trash','restore') AND staff_id IN (SELECT student_id FROM erased_students);
  DELETE FROM staff_profiles WHERE NEW.op IN ('erase','trash','restore') AND student_id IN (SELECT student_id FROM erased_students);
  DELETE FROM group_staff WHERE NEW.op IN ('erase','trash','restore') AND staff_id IN (SELECT student_id FROM erased_students);
  DELETE FROM trash_items WHERE NEW.op IN ('erase','trash','restore') AND kind<>'groupe' AND item_id IN (SELECT student_id FROM erased_students);
  DELETE FROM students WHERE NEW.op IN ('erase','trash','restore') AND id IN (SELECT student_id FROM erased_students);
  DELETE FROM audit_log WHERE NEW.op IN ('purge','restore') AND at<NEW.audit_cutoff;
  -- Journal des imports : l’état avant import (noms, classes) ne sert à l’annulation que 30 jours.
  UPDATE import_log SET undo=NULL WHERE undo IS NOT NULL AND (at<NEW.clock-2592000000 OR NEW.op='restore');
  DELETE FROM import_log WHERE NEW.op IN ('purge','restore') AND at<NEW.audit_cutoff;
  DELETE FROM encrypted_backups WHERE NEW.op IN ('purge','restore') AND created_at<NEW.backup_cutoff;
  DELETE FROM encrypted_backups WHERE NEW.op='erase';
  DELETE FROM kiosk_devices WHERE expires_at<=NEW.clock OR NEW.op='restore';
  UPDATE privacy_state SET last_success=NEW.clock, archived_before=max(archived_before,NEW.cutoff)
    WHERE id=1 AND NEW.op IN ('purge','restore');
  -- Corbeille : la fiche est supprimée sans rester dans la liste des effacements (une sauvegarde plus ancienne peut la restaurer).
  DELETE FROM erased_students WHERE NEW.op='trash' AND student_id=NEW.student_id;
  DELETE FROM privacy_tasks WHERE rowid=NEW.rowid;
END;
