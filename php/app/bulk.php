<?php
declare(strict_types=1);

/** Actions groupées, corbeille (30 jours), journal et annulation des imports (v1.21). Même logique et mêmes requêtes que cdi/bulk.mjs. */

const BULK_MAX_IDS = 5000;
const IN_IDS = '(SELECT value FROM json_each(?))';
const PEOPLE_SCOPES = ['eleves' => "s.class_id NOT LIKE 'personnes-%'", 'personnels' => "s.class_id LIKE 'personnes-%'"];
const IMPORT_LABELS = ['eleves' => 'Élèves', 'prof' => 'Professeurs', 'personnel' => 'Personnels'];

function bulkIds(mixed $value, int $max = BULK_MAX_IDS): array
{
    if (!is_array($value) || !array_is_list($value) || $value === [] || count($value) > $max) {
        fail(400, 'Sélectionnez au moins une ligne.');
    }
    foreach ($value as $item) {
        if (!is_string($item) || $item === '' || strlen($item) > 80) {
            fail(400, 'Sélectionnez au moins une ligne.');
        }
    }
    return array_values(array_unique($value));
}

function plural(int $count, string $word): string
{
    return $count . ' ' . $word . ($count > 1 ? 's' : '');
}

function trashPeople(Store $db, array $ids, string $scope, int $clock, string $author): void
{
    $json = jsonData($ids);
    $db->run('UPDATE students AS s SET active=0 WHERE s.id IN ' . IN_IDS . " AND $scope", $json);
    $db->run('INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT ' . PERSON_KIND . ',s.id,?,? FROM students s
        WHERE s.id IN ' . IN_IDS . " AND $scope", $clock, $author, $json);
    $db->run('UPDATE visits SET ended_at=? WHERE ended_at IS NULL AND expires_at>? AND student_id IN ' . IN_IDS, $clock, $clock, $json);
}

function trashGroups(Store $db, array $ids, int $clock, string $author): void
{
    $json = jsonData($ids);
    $db->run('UPDATE school_groups SET active=0 WHERE id IN ' . IN_IDS, $json);
    $db->run("INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT 'groupe',id,?,? FROM school_groups WHERE id IN " . IN_IDS, $clock, $author, $json);
}

function trashRows(Store $db, array $me): array
{
    $rows = $db->all("SELECT t.kind,t.item_id AS id,t.deleted_at,t.author,s.first_name,s.last_name,
            CASE WHEN t.kind='groupe' THEN g.name ELSE c.name END AS detail,
            CASE WHEN t.kind='groupe' THEN (SELECT count(*) FROM group_members gm WHERE gm.group_id=g.id) ELSE NULL END AS members
        FROM trash_items t LEFT JOIN students s ON t.kind<>'groupe' AND s.id=t.item_id LEFT JOIN classes c ON c.id=s.class_id
        LEFT JOIN school_groups g ON t.kind='groupe' AND g.id=t.item_id
        WHERE ((t.kind='groupe' AND g.active=0 AND ?=1) OR (t.kind<>'groupe' AND s.active=0 AND ?=1))
        ORDER BY t.deleted_at DESC,t.item_id LIMIT 5000",
        in_array('groupes', $me['rights'], true) ? 1 : 0, in_array('eleves', $me['rights'], true) ? 1 : 0);
    return array_map(static fn ($row) => $row + ['expires_at' => $row['deleted_at'] + TRASH_MS], $rows);
}

function bulkAction(Store $db, array $me, array $body, int $clock): array
{
    $target = $body['target'] ?? null;
    $action = $body['action'] ?? null;
    $ids = bulkIds($body['ids'] ?? null);
    $json = jsonData($ids);
    if ($target === 'eleves' || $target === 'personnels') {
        need($me, 'eleves');
        $scope = PEOPLE_SCOPES[$target];
        $found = (int) $db->one('SELECT count(*) AS total FROM students s WHERE s.id IN ' . IN_IDS . " AND $scope", $json)['total'];
        if ($found === 0) {
            fail(404, 'Aucune fiche sélectionnée n’est disponible. Actualisez la page.');
        }
        if ($action === 'supprimer') {
            trashPeople($db, $ids, $scope, $clock, $me['name']);
            $message = plural($found, 'fiche') . ' dans la corbeille. Restaurables pendant ' . TRASH_DAYS . ' jours.';
        } elseif ($action === 'retirer') {
            $db->run('UPDATE students AS s SET active=0 WHERE s.id IN ' . IN_IDS . " AND $scope", $json);
            $db->run('UPDATE visits SET ended_at=? WHERE ended_at IS NULL AND expires_at>? AND student_id IN ' . IN_IDS, $clock, $clock, $json);
            $message = plural($found, 'fiche') . ($found > 1 ? ' retirées' : ' retirée') . ' de la borne.';
        } elseif ($action === 'reactiver') {
            $db->run('UPDATE students AS s SET active=1 WHERE s.id IN ' . IN_IDS . " AND $scope", $json);
            $message = plural($found, 'fiche') . ($found > 1 ? ' réactivées.' : ' réactivée.');
        } elseif ($action === 'classe' && $target === 'eleves') {
            $class = is_string($body['class_id'] ?? null) ? $body['class_id'] : '';
            if (str_starts_with($class, 'personnes-') || !$db->one('SELECT id FROM classes WHERE id=?', $class)) {
                fail(400, 'Choisissez une classe existante.');
            }
            $db->run('UPDATE students AS s SET class_id=? WHERE s.id IN ' . IN_IDS . " AND $scope", $class, $json);
            $message = plural($found, 'élève') . ($found > 1 ? ' déplacés.' : ' déplacé.');
        } else {
            fail(400, 'Action inconnue.');
        }
        audit($db, $me, 'confidentialite', 'Action groupée · ' . $action, $target === 'eleves' ? 'Élèves' : 'Profs et personnels', null, ['fiches' => $found]);
        return ['ok' => true, 'count' => $found, 'message' => $message];
    }
    if ($target === 'groupes') {
        need($me, 'groupes');
        $found = (int) $db->one('SELECT count(*) AS total FROM school_groups WHERE id IN ' . IN_IDS, $json)['total'];
        if ($found === 0) {
            fail(404, 'Aucun groupe sélectionné n’est disponible. Actualisez la page.');
        }
        if ($action === 'supprimer') {
            trashGroups($db, $ids, $clock, $me['name']);
            $message = plural($found, 'groupe') . ' dans la corbeille.';
        } elseif ($action === 'archiver' || $action === 'activer') {
            $db->run('UPDATE school_groups SET active=? WHERE id IN ' . IN_IDS, $action === 'activer' ? 1 : 0, $json);
            $message = plural($found, 'groupe') . ' ' . ($action === 'activer' ? ($found > 1 ? 'activés.' : 'activé.') : ($found > 1 ? 'archivés.' : 'archivé.'));
        } else {
            fail(400, 'Action inconnue.');
        }
        audit($db, $me, 'groupes', 'Action groupée · ' . $action, 'Groupes', null, ['groupes' => $found]);
        return ['ok' => true, 'count' => $found, 'message' => $message];
    }
    if ($target === 'classes') {
        need($me, 'classes');
        if ($action !== 'supprimer') {
            fail(400, 'Action inconnue.');
        }
        foreach ($ids as $id) {
            if (str_starts_with($id, 'personnes-')) {
                fail(409, 'Les classes Professeurs et Personnels sont réservées.');
            }
        }
        $rows = $db->all('SELECT id,name,(SELECT count(*) FROM students WHERE class_id=c.id AND active=1) AS active,
            (SELECT count(*) FROM students WHERE class_id=c.id AND active=0) AS retired FROM classes c WHERE id IN ' . IN_IDS, $json);
        if ($rows === []) {
            fail(404, 'Aucune classe sélectionnée n’est disponible. Actualisez la page.');
        }
        $move = is_string($body['move_to'] ?? null) && $body['move_to'] !== '' ? $body['move_to'] : null;
        if ($move !== null && (in_array($move, $ids, true) || str_starts_with($move, 'personnes-') || !$db->one('SELECT id FROM classes WHERE id=?', $move))) {
            fail(400, 'Choisissez une classe qui n’est pas supprimée.');
        }
        $active = array_sum(array_map('intval', array_column($rows, 'active')));
        $retired = array_sum(array_map('intval', array_column($rows, 'retired')));
        if ($active > 0 && $move === null) {
            fail(409, 'Choisissez la classe qui accueillera les ' . plural($active, 'élève') . ' des classes supprimées.');
        }
        if ($move === null && $retired > 0) {
            $move = $db->one("SELECT id FROM classes WHERE normalized='anciens eleves'")['id'] ?? null;
            if ($move !== null && in_array($move, $ids, true)) {
                fail(409, 'La classe « Anciens élèves » conserve les fiches retirées.');
            }
            if ($move === null) {
                $move = uid();
                $db->run("INSERT INTO classes VALUES (?,'Anciens élèves','anciens eleves')", $move);
            }
        }
        if ($move !== null) {
            $db->run('UPDATE students SET class_id=? WHERE class_id IN ' . IN_IDS, $move, $json);
        }
        $db->run('UPDATE planning SET class_id=NULL WHERE class_id IN ' . IN_IDS, $json);
        $db->run('DELETE FROM classes WHERE id IN ' . IN_IDS, $json);
        audit($db, $me, 'confidentialite', 'Suppression groupée de classes', mb_substr(implode(', ', array_column($rows, 'name')), 0, 300, 'UTF-8'), null,
            ['classes' => count($rows), 'eleves_deplaces' => $active + $retired]);
        $count = count($rows);
        return ['ok' => true, 'count' => $count, 'message' => plural($count, 'classe') . ($count > 1 ? ' supprimées.' : ' supprimée.')];
    }
    fail(400, 'Liste inconnue.');
}

function trashAction(Store $db, array $me, array $body, int $clock): array
{
    $items = $body['items'] ?? null;
    if (!is_array($items) || !array_is_list($items) || $items === [] || count($items) > BULK_MAX_IDS) {
        fail(400, 'Sélectionnez au moins un élément de la corbeille.');
    }
    $people = $groups = [];
    foreach ($items as $item) {
        if (!is_array($item) || !in_array($item['kind'] ?? null, ['eleve', 'prof', 'personnel', 'groupe'], true)
            || !is_string($item['id'] ?? null) || $item['id'] === '' || strlen($item['id']) > 80) {
            fail(400, 'Sélectionnez au moins un élément de la corbeille.');
        }
        if ($item['kind'] === 'groupe') {
            $groups[$item['id']] = true;
        } else {
            $people[$item['id']] = true;
        }
    }
    $people = array_keys($people);
    $groups = array_keys($groups);
    if ($people !== [] && !in_array('eleves', $me['rights'], true) || $groups !== [] && !in_array('groupes', $me['rights'], true)) {
        fail(403, 'Votre compte ne dispose pas de cet accès.');
    }
    if (($body['action'] ?? null) === 'restaurer') {
        $count = $db->run("UPDATE students SET active=1 WHERE id IN (SELECT item_id FROM trash_items WHERE kind<>'groupe' AND item_id IN " . IN_IDS . ')', jsonData($people))
            + $db->run("UPDATE school_groups SET active=1 WHERE id IN (SELECT item_id FROM trash_items WHERE kind='groupe' AND item_id IN " . IN_IDS . ')', jsonData($groups));
        audit($db, $me, 'confidentialite', 'Restauration depuis la corbeille', 'Corbeille', null, ['fiches' => count($people), 'groupes' => count($groups)]);
        return ['ok' => true, 'count' => $count, 'message' => $count > 1 ? "$count éléments restaurés." : ($count ? 'Élément restauré.' : 'Rien à restaurer : actualisez la corbeille.')];
    }
    if (($body['action'] ?? null) === 'supprimer') {
        $json = jsonData([...$people, ...$groups]);
        $count = (int) $db->one('SELECT count(*) AS total FROM trash_items WHERE item_id IN ' . IN_IDS, $json)['total'];
        trashPurge($db, $clock, 'item_id IN ' . IN_IDS, $json);
        audit($db, $me, 'confidentialite', 'Suppression définitive depuis la corbeille', 'Corbeille', null, ['elements' => $count]);
        return ['ok' => true, 'count' => $count, 'message' => $count > 1 ? "$count éléments supprimés définitivement." : 'Élément supprimé définitivement.'];
    }
    fail(400, 'Action inconnue.');
}

// ——— Journal des imports ———
// Les sous-requêtes passent par json() : sans cela, leur résultat serait enregistré comme texte et non comme tableau JSON.
const IMPORT_SNAPSHOT = "json_object(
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
    FROM school_groups g WHERE g.normalized IN (SELECT value FROM json_each(?)))))";

/** Enregistre l’import et l’état avant import ; à appeler avant toute écriture de l’import. */
function importLog(Store $db, array $me, string $id, string $kind, string $source, int $clock, array $created, array $classes, array $groups,
    array $retired, array $touched, array $groupKeys): void
{
    $db->run("INSERT INTO import_log(id,at,actor,kind,source,summary,undo) VALUES (?,?,?,?,?,'{}'," . IMPORT_SNAPSHOT . ')',
        $id, $clock, $me['name'], $kind, mb_substr($source, 0, 60, 'UTF-8'), jsonData(array_values($created)), jsonData(array_values($classes)),
        jsonData(array_values($groups)), jsonData(array_values($retired)), jsonData(array_values($touched)), jsonData(array_values($groupKeys)));
}

const UNDO_SQL = [
    "UPDATE students AS s SET first_name=j->>'first_name',last_name=j->>'last_name',search_name=j->>'search_name',name_key=j->>'name_key',
    class_id=j->>'class_id',external_id=j->>'external_id',active=j->>'active'
    FROM (SELECT value AS j FROM json_each(?,'$.people_before')) WHERE s.id=j->>'id' AND EXISTS(SELECT 1 FROM classes c WHERE c.id=j->>'class_id')",
    "INSERT INTO staff_profiles(student_id,role) SELECT value->>'id',value->>'role' FROM json_each(?,'$.people_before')
    WHERE value->>'role' IS NOT NULL AND EXISTS(SELECT 1 FROM students WHERE id=value->>'id') ON CONFLICT(student_id) DO UPDATE SET role=excluded.role",
    "DELETE FROM staff_classes WHERE staff_id IN (SELECT value->>'id' FROM json_each(?,'$.people_before') WHERE value->>'role' IS NOT NULL)",
    "INSERT OR IGNORE INTO staff_classes SELECT p.value->>'id',c.value FROM json_each(?,'$.people_before') p, json_each(p.value->'classes') c
    WHERE p.value->>'role' IS NOT NULL AND EXISTS(SELECT 1 FROM classes WHERE id=c.value) AND EXISTS(SELECT 1 FROM students WHERE id=p.value->>'id')",
    "UPDATE students SET active=1 WHERE id IN (SELECT value FROM json_each(?,'$.retired'))",
    "UPDATE school_groups AS g SET name=j->>'name',normalized=j->>'normalized',active=j->>'active'
    FROM (SELECT value AS j FROM json_each(?,'$.groups_before')) WHERE g.id=j->>'id'",
    "DELETE FROM group_members WHERE group_id IN (SELECT value->>'id' FROM json_each(?,'$.groups_before'))",
    "INSERT OR IGNORE INTO group_members SELECT g.value->>'id',x.value FROM json_each(?,'$.groups_before') g, json_each(g.value->'members') x
    WHERE EXISTS(SELECT 1 FROM students WHERE id=x.value) AND EXISTS(SELECT 1 FROM school_groups WHERE id=g.value->>'id')",
    "DELETE FROM group_staff WHERE group_id IN (SELECT value->>'id' FROM json_each(?,'$.groups_before'))",
    "INSERT OR IGNORE INTO group_staff SELECT g.value->>'id',x.value FROM json_each(?,'$.groups_before') g, json_each(g.value->'staff') x
    WHERE EXISTS(SELECT 1 FROM students WHERE id=x.value) AND EXISTS(SELECT 1 FROM school_groups WHERE id=g.value->>'id')",
    "DELETE FROM classes WHERE id IN (SELECT value FROM json_each(?,'$.created_classes'))
    AND NOT EXISTS(SELECT 1 FROM students WHERE class_id=classes.id) AND NOT EXISTS(SELECT 1 FROM planning WHERE class_id=classes.id)",
];
const UNDO_TRASH_SQL = [
    "UPDATE students SET active=0 WHERE id IN (SELECT value FROM json_each(?3,'$.created_people')) AND ?1>0 AND ?2 IS NOT NULL",
    'INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT ' . PERSON_KIND . ",s.id,?1,?2 FROM students s
    WHERE s.id IN (SELECT value FROM json_each(?3,'$.created_people'))
    OR (s.active=0 AND s.id IN (SELECT value->>'id' FROM json_each(?3,'$.people_before') WHERE value->>'trashed'=1))",
    "UPDATE visits SET ended_at=?1 WHERE ended_at IS NULL AND expires_at>?1 AND ?2 IS NOT NULL AND student_id IN (SELECT value FROM json_each(?3,'$.created_people'))",
    "UPDATE school_groups SET active=0 WHERE id IN (SELECT value FROM json_each(?3,'$.created_groups')) AND ?1>0 AND ?2 IS NOT NULL",
    "INSERT OR REPLACE INTO trash_items(kind,item_id,deleted_at,author) SELECT 'groupe',g.id,?1,?2 FROM school_groups g
    WHERE g.id IN (SELECT value FROM json_each(?3,'$.created_groups'))
    OR (g.active=0 AND g.id IN (SELECT value->>'id' FROM json_each(?3,'$.groups_before') WHERE value->>'trashed'=1))",
];

function importsList(Store $db): array
{
    $rows = $db->all('SELECT id,at,actor,kind,source,summary,undo IS NOT NULL AS undoable,undone_at,undone_by FROM import_log ORDER BY at DESC,id DESC LIMIT 30');
    $latest = $rows[0]['id'] ?? null;
    return array_map(static function (array $row) use ($latest): array {
        $summary = json_decode($row['summary'] ?: '{}', true);
        $undoable = (bool) $row['undoable'];
        unset($row['undoable']);
        return ['label' => IMPORT_LABELS[$row['kind']] ?? $row['kind'], 'summary' => is_array($summary) && $summary !== [] ? $summary : new stdClass(),
            'can_undo' => $row['id'] === $latest && $undoable && $row['undone_at'] === null] + $row;
    }, $rows);
}

function undoImport(Store $db, array $me, string $id, int $clock): array
{
    $latest = $db->one('SELECT id,kind,undo,undone_at FROM import_log ORDER BY at DESC,id DESC LIMIT 1');
    if (!$latest || $latest['id'] !== $id) {
        fail(409, 'Seul le dernier import peut être annulé.');
    }
    if ($latest['undone_at'] !== null || $latest['undo'] === null) {
        fail(409, 'Cet import ne peut plus être annulé (déjà annulé ou plus de 30 jours).');
    }
    foreach (UNDO_SQL as $sql) {
        $db->run($sql, $latest['undo']);
    }
    foreach (UNDO_TRASH_SQL as $sql) {
        $db->run($sql, $clock, $me['name'], $latest['undo']);
    }
    $db->run('UPDATE import_log SET undo=NULL,undone_at=?,undone_by=? WHERE id=?', $clock, $me['name'], $id);
    audit($db, $me, 'confidentialite', 'Annulation d’un import', IMPORT_LABELS[$latest['kind']] ?? 'Import', null, null);
    return ['ok' => true];
}

function bulkResource(Store $db, string $path, string $method, array $me, int $clock): ?array
{
    if ($path === '/api/gestion/lot' && $method === 'POST') {
        return bulkAction($db, $me, requestData(), $clock);
    }
    if ($path === '/api/gestion/corbeille' && in_array($method, ['GET', 'POST'], true)) {
        need($me, 'eleves', 'groupes');
        return $method === 'GET' ? ['rows' => trashRows($db, $me), 'days' => TRASH_DAYS] : trashAction($db, $me, requestData(), $clock);
    }
    if ($path === '/api/gestion/imports' && $method === 'GET') {
        need($me, 'import');
        return ['rows' => importsList($db)];
    }
    if ($method === 'POST' && preg_match('~^/api/gestion/imports/([a-f0-9-]{36})/annuler$~D', $path, $matches)) {
        need($me, 'import');
        return undoImport($db, $me, $matches[1], $clock);
    }
    return null;
}
