-- Profs et personnels (v1.20) : leurs fiches sont des fiches de l'annuaire (carte CDI, borne, présences), rattachées
-- à deux classes réservées dont l'identifiant commence par « personnes- » (masquées des listes de classes).
INSERT OR IGNORE INTO classes(id,name,normalized) VALUES ('personnes-prof','Professeurs','~professeurs'),('personnes-personnel','Personnels','~personnels');

-- Discipline (profs) ou fonction (personnels).
CREATE TABLE staff_profiles (
  student_id TEXT PRIMARY KEY NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT '' CHECK(length(role)<=60)
);
-- Classes de chaque prof : le prof est proposé quand on enregistre la venue de ces classes.
CREATE TABLE staff_classes (
  staff_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  PRIMARY KEY(staff_id,class_id)
);
CREATE INDEX staff_classes_class ON staff_classes(class_id);
-- Profs ou personnels qui accompagnent une classe ou un groupe (fiche d'appel) ; le premier est l'accompagnateur principal.
CREATE TABLE attendance_staff (
  attendance_id TEXT NOT NULL REFERENCES attendance(id) ON DELETE CASCADE,
  staff_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL,
  PRIMARY KEY(attendance_id,staff_id)
);

-- Passages avec toutes les dimensions de l'analyse détaillée.
CREATE VIEW visit_cube AS
SELECT f.id,f.student_id,f.starts_at,f.expires_at,f.ended_at,f.source,f.day,f.hour,
  CASE s.class_id WHEN 'personnes-prof' THEN 'prof' WHEN 'personnes-personnel' THEN 'personnel' ELSE 'eleve' END AS public,
  CASE WHEN s.class_id LIKE 'personnes-%' THEN '' ELSE coalesce(f.class_label,'') END AS class_label,
  CASE WHEN s.class_id LIKE 'personnes-%' THEN '' ELSE coalesce(a.name,'') END AS prof,
  CASE WHEN s.class_id LIKE 'personnes-%' THEN coalesce(p.role,'') ELSE coalesce(a.role,'') END AS role,
  coalesce(v.reason,'') AS reason
FROM visit_facts f JOIN visits v ON v.id=f.id
LEFT JOIN students s ON s.id=f.student_id
LEFT JOIN staff_profiles p ON p.student_id=f.student_id
LEFT JOIN attendance_staff a ON a.attendance_id=v.attendance_id AND a.position=0;

CREATE TABLE archived_facts (
  day TEXT NOT NULL,
  hour INTEGER NOT NULL,
  public TEXT NOT NULL CHECK(public IN ('eleve','prof','personnel')),
  source TEXT NOT NULL,
  class_label TEXT NOT NULL,
  prof TEXT NOT NULL,
  role TEXT NOT NULL,
  reason TEXT NOT NULL,
  duration INTEGER NOT NULL CHECK(duration BETWEEN 0 AND 4),
  visits INTEGER NOT NULL,
  observed_ms INTEGER NOT NULL,
  early_exits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day,hour,public,source,class_label,prof,role,reason,duration)
);

DROP TRIGGER privacy_apply;
CREATE TRIGGER privacy_apply AFTER INSERT ON privacy_tasks BEGIN
  DELETE FROM visits
    WHERE NEW.op='restore' AND starts_at<(SELECT archived_before FROM privacy_state)
      AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock;

  INSERT INTO daily_statistics(day,visits,group_visits,early_exits,observed_ms,distinct_floor)
  SELECT day,count(*),sum(source IN ('classe','groupe')),
    sum(ended_at IS NOT NULL AND ended_at<expires_at),
    sum(max(0,min(coalesce(ended_at,expires_at),expires_at,NEW.clock)-starts_at)),count(DISTINCT student_id)
  FROM dated_visits
  WHERE (NEW.op='erase' AND student_id=NEW.student_id)
    OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
        AND student_id NOT IN (SELECT student_id FROM erased_students))
  GROUP BY day
  ON CONFLICT(day) DO UPDATE SET visits=visits+excluded.visits,group_visits=group_visits+excluded.group_visits,
    early_exits=early_exits+excluded.early_exits,observed_ms=observed_ms+excluded.observed_ms,distinct_floor=max(distinct_floor,excluded.distinct_floor);

  -- Répartitions anonymes conservées avec les totaux : heure d’arrivée, durée, type de venue et classe.
  INSERT INTO archived_breakdown(day,kind,label,visits,group_visits,students)
  SELECT day,'hour',printf('%02d',hour),count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM visit_facts WHERE (NEW.op='erase' AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students))
    GROUP BY day,hour
  UNION ALL
  SELECT day,'duration',CASE WHEN d<15 THEN '0' WHEN d<30 THEN '1' WHEN d<60 THEN '2' WHEN d<120 THEN '3' ELSE '4' END AS bucket,
      count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM (SELECT day,source,student_id,max(0,min(coalesce(ended_at,expires_at),expires_at,NEW.clock)-starts_at)/60000.0 AS d
      FROM visit_facts WHERE (NEW.op='erase' AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students)))
    GROUP BY day,bucket
  UNION ALL
  SELECT day,'source',source,count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM visit_facts WHERE (NEW.op='erase' AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students))
    GROUP BY day,source
  UNION ALL
  SELECT day,'class',class_label,count(*),sum(source IN ('classe','groupe')),count(DISTINCT student_id)
    FROM visit_facts WHERE ((NEW.op='erase' AND student_id=NEW.student_id)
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
      FROM visit_cube WHERE (NEW.op='erase' AND student_id=NEW.student_id)
      OR (NEW.op IN ('purge','restore') AND starts_at<NEW.cutoff AND min(coalesce(ended_at,expires_at),expires_at)<=NEW.clock
          AND student_id NOT IN (SELECT student_id FROM erased_students)))
    GROUP BY day,hour,public,source,class_label,prof,role,reason,bucket
  ON CONFLICT(day,hour,public,source,class_label,prof,role,reason,duration) DO UPDATE SET visits=visits+excluded.visits,
    observed_ms=observed_ms+excluded.observed_ms,early_exits=early_exits+excluded.early_exits;

  INSERT OR IGNORE INTO erased_students SELECT NEW.student_id WHERE NEW.op='erase';

  DELETE FROM visits WHERE (NEW.op IN ('erase','restore') AND student_id IN (SELECT student_id FROM erased_students))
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
  DELETE FROM attendance_members WHERE NEW.op IN ('erase','restore') AND student_id IN (SELECT student_id FROM erased_students);

  DELETE FROM school_year_members
    WHERE (NEW.op IN ('erase','restore') AND student_id IN (SELECT student_id FROM erased_students))
       OR (NEW.op IN ('purge','restore') AND year_label IN (SELECT label FROM school_year WHERE closed_at<NEW.cutoff));
  DELETE FROM exclusions
    WHERE (NEW.op IN ('erase','restore') AND student_id IN (SELECT student_id FROM erased_students))
       OR (NEW.op IN ('purge','restore') AND NEW.cutoff>0
          AND (revoked_at<NEW.cutoff OR until_day<date(NEW.cutoff/1000+7200,'unixepoch')));
  DELETE FROM group_members WHERE NEW.op IN ('erase','restore') AND student_id IN (SELECT student_id FROM erased_students);
  DELETE FROM attendance_staff WHERE NEW.op IN ('erase','restore') AND staff_id IN (SELECT student_id FROM erased_students);
  DELETE FROM staff_classes WHERE NEW.op IN ('erase','restore') AND staff_id IN (SELECT student_id FROM erased_students);
  DELETE FROM staff_profiles WHERE NEW.op IN ('erase','restore') AND student_id IN (SELECT student_id FROM erased_students);
  DELETE FROM students WHERE NEW.op IN ('erase','restore') AND id IN (SELECT student_id FROM erased_students);
  DELETE FROM audit_log WHERE NEW.op IN ('purge','restore') AND at<NEW.audit_cutoff;
  DELETE FROM encrypted_backups WHERE NEW.op IN ('purge','restore') AND created_at<NEW.backup_cutoff;
  DELETE FROM encrypted_backups WHERE NEW.op='erase';
  DELETE FROM kiosk_devices WHERE expires_at<=NEW.clock OR NEW.op='restore';
  UPDATE privacy_state SET last_success=NEW.clock, archived_before=max(archived_before,NEW.cutoff)
    WHERE id=1 AND NEW.op IN ('purge','restore');
  DELETE FROM privacy_tasks WHERE rowid=NEW.rowid;
END;
