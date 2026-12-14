<?php
declare(strict_types=1);

/** Profs et personnels (v1.20) : même logique que cdi/staff.mjs. */
const STAFF_CLASS = ['prof' => 'personnes-prof', 'personnel' => 'personnes-personnel'];
const STAFF_SQL = "s.class_id LIKE 'personnes-%'";

function staffKindOf(?string $classId): ?string
{
    $kind = array_search($classId, STAFF_CLASS, true);
    return $kind === false ? null : $kind;
}

function staffKind(mixed $value): string
{
    if (!is_string($value) || !array_key_exists($value, STAFF_CLASS)) {
        fail(400, 'Choisissez professeur ou personnel.');
    }
    return $value;
}

function staffRole(mixed $value, string $kind): string
{
    $role = clean($value);
    if (mb_strlen($role, 'UTF-8') > 60) {
        fail(400, $kind === 'prof' ? 'La discipline dépasse 60 caractères.' : 'La fonction dépasse 60 caractères.');
    }
    return $role;
}

function staffClassIds(Store $db, mixed $value, string $kind): array
{
    if ($kind !== 'prof' || $value === null) {
        return [];
    }
    if (!is_array($value) || !array_is_list($value) || count($value) > 60) {
        fail(400, 'Sélectionnez des classes valides.');
    }
    foreach ($value as $item) {
        if (!is_string($item) || strlen($item) > 80) {
            fail(400, 'Sélectionnez des classes valides.');
        }
    }
    $ids = array_values(array_unique($value));
    if (!$ids) {
        return [];
    }
    $found = $db->all("SELECT id FROM classes WHERE id IN (SELECT value FROM json_each(?)) AND id NOT LIKE 'personnes-%'", jsonData($ids));
    if (count($found) !== count($ids)) {
        fail(400, 'Une des classes n’existe plus. Rechargez la page.');
    }
    return $ids;
}

function staffList(Store $db, string $kind, bool $archived, bool $withCode): array
{
    $rows = $db->all('SELECT s.id,s.first_name,s.last_name,s.external_id,s.active,' . ($withCode ? 's.code,' : '') . "coalesce(p.role,'') AS role,
        (SELECT json_group_array(json_object('id',c.id,'name',c.name)) FROM staff_classes x JOIN classes c ON c.id=x.class_id WHERE x.staff_id=s.id) AS classes
        FROM students s LEFT JOIN staff_profiles p ON p.student_id=s.id
        WHERE s.class_id=? AND s.active=? AND NOT EXISTS(SELECT 1 FROM trash_items t WHERE t.kind<>'groupe' AND t.item_id=s.id)
        ORDER BY s.last_name,s.first_name LIMIT 5000", STAFF_CLASS[$kind], $archived ? 0 : 1);
    return array_map(static function (array $row) use ($kind): array {
        $classes = json_decode((string) ($row['classes'] ?? '[]'), true) ?: [];
        usort($classes, static fn ($a, $b) => strcoll($a['name'], $b['name']));
        return ['kind' => $kind, 'classes' => $classes] + $row;
    }, $rows);
}

function saveStaff(Store $db, array $me, array $body, ?string $id): array
{
    $existing = $id === null ? null : $db->one('SELECT id,class_id FROM students WHERE id=?', $id);
    if ($id !== null && staffKindOf($existing['class_id'] ?? null) === null) {
        fail(404, 'Fiche introuvable.');
    }
    $kind = $id !== null ? staffKindOf($existing['class_id']) : staffKind($body['kind'] ?? null);
    $s = studentData($body);
    $role = staffRole($body['role'] ?? null, $kind);
    $classes = staffClassIds($db, $body['class_ids'] ?? null, $kind);
    if ($s['external_id'] !== null && $db->one('SELECT id FROM students WHERE external_id=? AND id<>?', $s['external_id'], $id ?? '')) {
        fail(409, 'Cet identifiant externe est déjà utilisé.');
    }
    $target = $id ?? uid();
    if ($id !== null) {
        $db->run('UPDATE students SET first_name=?,last_name=?,search_name=?,name_key=?,external_id=?,active=CASE WHEN ?=1 THEN 1 ELSE active END WHERE id=?',
            $s['first_name'], $s['last_name'], $s['search_name'], $s['name_key'], $s['external_id'], ($body['reactivate'] ?? null) === true ? 1 : 0, $target);
    } else {
        $db->run('INSERT INTO students (id,first_name,last_name,search_name,name_key,class_id,code,external_id,active) VALUES (?,?,?,?,?,?,?,?,1)',
            $target, $s['first_name'], $s['last_name'], $s['search_name'], $s['name_key'], STAFF_CLASS[$kind], barcode(), $s['external_id']);
    }
    $db->run('INSERT INTO staff_profiles (student_id,role) VALUES (?,?) ON CONFLICT(student_id) DO UPDATE SET role=excluded.role', $target, $role);
    if ($kind === 'prof' && array_key_exists('class_ids', $body)) {
        $db->run('DELETE FROM staff_classes WHERE staff_id=?', $target);
        $db->run('INSERT INTO staff_classes SELECT ?,value FROM json_each(?)', $target, jsonData($classes));
    }
    audit($db, $me, 'confidentialite', $id !== null ? 'Modification d’une fiche du personnel' : 'Création d’une fiche du personnel',
        $kind === 'prof' ? 'Professeurs' : 'Personnels', null, null);
    return ['ok' => true, 'id' => $target];
}

function compactKey(string $value): string
{
    return preg_replace('/[^\p{L}\p{N}]+/u', '', normalize($value)) ?? '';
}

/** Plusieurs disciplines sur une ligne (Pronote…) : gardées tant qu’elles tiennent en 60 caractères. */
function shortRole(mixed $value): string
{
    $role = clean($value);
    if (mb_strlen($role, 'UTF-8') <= 60) {
        return $role;
    }
    $kept = '';
    foreach (array_filter(preg_split('/\s*[,;\/|]\s*/u', $role) ?: [], static fn ($part) => $part !== '') as $part) {
        $next = $kept === '' ? $part : $kept . ', ' . $part;
        if (mb_strlen($next, 'UTF-8') > 58) {
            break;
        }
        $kept = $next;
    }
    return $kept !== '' ? $kept . (mb_strlen($kept, 'UTF-8') < mb_strlen($role, 'UTF-8') ? '…' : '') : mb_substr($role, 0, 59, 'UTF-8') . '…';
}

/**
 * Import de profs ou de personnels (CSV, STS-Web ou services Pronote, analysés dans le navigateur).
 * v1.21 : groupes du prof (Pronote), fiches retrouvées aussi par « nom prénom » quel que soit le découpage, journal et annulation.
 */
function importStaff(Store $db, array $me, array $data): array
{
    $kind = staffKind($data['kind'] ?? null);
    $rows = $data['rows'] ?? null;
    if (!is_array($rows) || !array_is_list($rows) || count($rows) < 1 || count($rows) > 2000) {
        fail(400, 'L’import accepte de 1 à 2 000 lignes.');
    }
    $create = ($data['create'] ?? true) !== false;
    $clock = clockMs();
    $byClass = [];
    foreach ($db->all("SELECT id,name,normalized FROM classes WHERE id NOT LIKE 'personnes-%'") as $class) {
        $byClass[$class['normalized']] = $class['id'];
        $byClass[compactKey($class['name'])] = $class['id'];
    }
    $byRef = $byName = $byFull = [];
    foreach ($db->all('SELECT id,external_id,name_key,first_name,last_name FROM students WHERE class_id=?', STAFF_CLASS[$kind]) as $person) {
        $byName[$person['name_key']] = $person;
        $byFull[compactKey($person['last_name'] . $person['first_name'])] ??= $person;
        $byFull[compactKey($person['first_name'] . $person['last_name'])] ??= $person;
        if ($person['external_id'] !== null) {
            $byRef[$person['external_id']] = $person;
        }
    }
    $groupIds = array_column($db->all('SELECT id,normalized FROM school_groups'), 'id', 'normalized');
    $newGroups = $links = $touchedGroups = [];
    $entries = $errors = $seen = $targeted = [];
    $unknown = $skipped = $notFound = 0;
    foreach ($rows as $index => $raw) {
        try {
            if (!is_array($raw)) {
                fail(400, 'Ligne invalide.');
            }
            $s = studentData($raw);
            $role = shortRole($raw['role'] ?? null);
            $key = $s['external_id'] !== null ? 'ref:' . $s['external_id'] : 'name:' . $s['name_key'];
            if (isset($seen[$key])) {
                ++$skipped;
                continue;
            }
            $seen[$key] = true;
            $names = [];
            if ($kind === 'prof') {
                $names = is_array($raw['classes'] ?? null) ? $raw['classes'] : preg_split('/[,;|]/', (string) (is_string($raw['classes'] ?? null) ? $raw['classes'] : ''));
            }
            $linked = [];
            foreach (array_slice($names, 0, 60) as $name) {
                if (!is_string($name) || trim($name) === '') {
                    continue;
                }
                $found = $byClass[normalize($name)] ?? $byClass[compactKey($name)] ?? null;
                if ($found !== null) {
                    $linked[$found] = true;
                } else {
                    ++$unknown;
                }
            }
            $byReference = $s['external_id'] !== null ? ($byRef[$s['external_id']] ?? null) : null;
            $existing = $byReference ?? $byName[$s['name_key']] ?? $byFull[compactKey($s['last_name'] . $s['first_name'])] ?? null;
            if ($existing !== null && isset($targeted[$existing['id']])) {
                ++$skipped;
                continue;
            }
            if ($existing === null && !$create) {
                ++$notFound;
                continue;
            }
            $entry = $s + ['role' => $role, 'classes' => array_keys($linked), 'id' => $existing['id'] ?? uid(), 'existing' => $existing !== null];
            if ($existing !== null) {
                $targeted[$existing['id']] = true;
                // Fiche retrouvée par le nom : nom et prénom gardés tels quels (Pronote ne distingue pas toujours le prénom du nom).
                if ($byReference === null) {
                    $entry = ['first_name' => $existing['first_name'], 'last_name' => $existing['last_name'], 'name_key' => $existing['name_key'],
                        'search_name' => words($existing['first_name'] . ' ' . $existing['last_name']), 'external_id' => $s['external_id'] ?? $existing['external_id']] + $entry;
                }
            }
            // Groupes du prof (services Pronote) : rattachement aux groupes, créés s’ils manquent.
            if ($kind === 'prof' && is_array($raw['groups'] ?? null)) {
                foreach (array_slice($raw['groups'], 0, 80) as $value) {
                    $groupName = is_string($value) ? mb_substr(clean($value), 0, 65, 'UTF-8') : '';
                    $groupKey = normalize($groupName);
                    if ($groupKey === '') {
                        continue;
                    }
                    if (!isset($groupIds[$groupKey])) {
                        $groupIds[$groupKey] = uid();
                        $newGroups[$groupKey] = $groupName;
                    }
                    $touchedGroups[$groupKey] = true;
                    $links[] = [$groupIds[$groupKey], $entry['id']];
                }
            }
            $entries[] = $entry;
        } catch (RequestError $error) {
            $errors[] = ['line' => $index + 2, 'message' => $error->getMessage()];
        }
    }
    $added = count(array_filter($entries, static fn ($row) => !$row['existing']));
    $result = ['added' => $added, 'updated' => count($entries) - $added, 'skipped' => $skipped, 'unknown_classes' => $unknown,
        'not_found' => $notFound, 'groups' => count($touchedGroups), 'new_groups' => count($newGroups), 'errors' => $errors];
    if (($data['preview'] ?? false) === true) {
        return $result;
    }
    if ($errors) {
        fail(400, 'Corrigez les lignes signalées avant de confirmer l’import.');
    }
    $logId = uid();
    importLog($db, $me, $logId, $kind, is_string($data['source'] ?? null) ? $data['source'] : '', $clock,
        array_column(array_filter($entries, static fn ($row) => !$row['existing']), 'id'), [],
        array_map(static fn ($key) => $groupIds[$key], array_keys($newGroups)), [], array_keys($targeted), array_keys($touchedGroups));
    foreach ($entries as $row) {
        if ($row['existing']) {
            $db->run('UPDATE students SET first_name=?,last_name=?,search_name=?,name_key=?,external_id=coalesce(?,external_id),active=1 WHERE id=?',
                $row['first_name'], $row['last_name'], $row['search_name'], $row['name_key'], $row['external_id'], $row['id']);
        } else {
            $db->run('INSERT OR IGNORE INTO students (id,first_name,last_name,search_name,name_key,class_id,code,external_id,active) VALUES (?,?,?,?,?,?,?,?,1)',
                $row['id'], $row['first_name'], $row['last_name'], $row['search_name'], $row['name_key'], STAFF_CLASS[$kind], barcode(), $row['external_id']);
        }
        if (!$db->one('SELECT id FROM students WHERE id=?', $row['id'])) {
            continue;
        }
        $db->run('INSERT INTO staff_profiles (student_id,role) VALUES (?,?) ON CONFLICT(student_id) DO UPDATE SET role=excluded.role', $row['id'], $row['role']);
        foreach ($row['classes'] as $class) {
            $db->run('INSERT OR IGNORE INTO staff_classes VALUES (?,?)', $row['id'], $class);
        }
    }
    foreach ($newGroups as $key => $name) {
        $db->run('INSERT OR IGNORE INTO school_groups(id,name,normalized,active) VALUES (?,?,?,1)', $groupIds[$key], $name, $key);
    }
    $db->run('DELETE FROM group_staff WHERE group_id IN (SELECT id FROM school_groups WHERE normalized IN (SELECT value FROM json_each(?)))
        AND staff_id IN (SELECT id FROM students WHERE class_id=?)', jsonData(array_keys($touchedGroups)), STAFF_CLASS[$kind]);
    foreach ($links as [$group, $staff]) {
        $db->run('INSERT OR IGNORE INTO group_staff SELECT ?,? WHERE EXISTS(SELECT 1 FROM students WHERE id=?) AND EXISTS(SELECT 1 FROM school_groups WHERE id=?)',
            $group, $staff, $staff, $group);
    }
    $db->run('UPDATE import_log SET summary=? WHERE id=?', jsonData(['added' => $result['added'], 'updated' => $result['updated'], 'groups' => $result['groups']]), $logId);
    audit($db, $me, 'confidentialite', 'Import de fiches du personnel', $kind === 'prof' ? 'Professeurs' : 'Personnels', null,
        ['lignes' => count($entries), 'groupes' => count($touchedGroups)]);
    return $result + ['import_id' => $logId];
}

/** Accompagnateurs proposés : profs de la classe (ou du groupe) d’abord, puis les autres adultes. */
function companions(Store $db, string $classId, string $groupId = ''): array
{
    $rows = $db->all("SELECT s.id,s.first_name,s.last_name,coalesce(p.role,'') AS role,
        CASE s.class_id WHEN 'personnes-prof' THEN 'prof' ELSE 'personnel' END AS kind,
        EXISTS(SELECT 1 FROM staff_classes x WHERE x.staff_id=s.id AND x.class_id=?)
          OR EXISTS(SELECT 1 FROM group_staff y WHERE y.staff_id=s.id AND y.group_id=?) AS suggested
        FROM students s LEFT JOIN staff_profiles p ON p.student_id=s.id
        WHERE s.active=1 AND " . STAFF_SQL . ' ORDER BY suggested DESC,kind,s.last_name,s.first_name LIMIT 2000', $classId, $groupId);
    return array_map(static fn ($row) => ['suggested' => (bool) $row['suggested']] + $row, $rows);
}

function checkedCompanions(Store $db, mixed $value): array
{
    if ($value === null) {
        return [];
    }
    if (!is_array($value) || !array_is_list($value) || count($value) > 6) {
        fail(400, 'Six accompagnateurs au maximum.');
    }
    foreach ($value as $item) {
        if (!is_string($item) || strlen($item) > 80) {
            fail(400, 'Six accompagnateurs au maximum.');
        }
    }
    $ids = array_values(array_unique($value));
    if (!$ids) {
        return [];
    }
    $rows = [];
    foreach ($db->all("SELECT s.id,s.first_name,s.last_name,coalesce(p.role,'') AS role FROM students s LEFT JOIN staff_profiles p ON p.student_id=s.id
        WHERE s.id IN (SELECT value FROM json_each(?)) AND s.active=1 AND " . STAFF_SQL, jsonData($ids)) as $row) {
        $rows[$row['id']] = $row;
    }
    if (count($rows) !== count($ids)) {
        fail(409, 'Un accompagnateur n’est plus disponible. Rechargez la fiche.');
    }
    $out = [];
    foreach ($ids as $position => $id) {
        $out[] = ['id' => $id, 'name' => $rows[$id]['first_name'] . ' ' . $rows[$id]['last_name'], 'role' => $rows[$id]['role'], 'position' => $position];
    }
    return $out;
}

function statisticsCube(Store $db, string $from, string $to, int $clock): array
{
    if (!validDay($from) || !validDay($to) || $from > $to || $to > parisClock($clock)['day']
        || strtotime($to . ' UTC') - strtotime($from . ' UTC') >= 366 * 86_400) {
        fail(400, 'Choisissez une période de 366 jours maximum qui se termine aujourd’hui ou plus tôt.');
    }
    $rows = $db->all('SELECT day,hour,public,source,class_label,prof,role,reason,duration,sum(visits) AS visits,sum(observed_ms) AS observed_ms,sum(early_exits) AS early_exits FROM (
        SELECT day,hour,public,source,class_label,prof,role,reason,
          CASE WHEN ms<900000 THEN 0 WHEN ms<1800000 THEN 1 WHEN ms<3600000 THEN 2 WHEN ms<7200000 THEN 3 ELSE 4 END AS duration,
          1 AS visits,ms AS observed_ms,(ended_at IS NOT NULL AND ended_at<expires_at) AS early_exits
        FROM (SELECT *,max(0,min(coalesce(ended_at,expires_at),expires_at,?)-starts_at) AS ms FROM visit_cube WHERE day BETWEEN ? AND ?)
        UNION ALL
        SELECT day,hour,public,source,class_label,prof,role,reason,duration,visits,observed_ms,early_exits FROM archived_facts WHERE day BETWEEN ? AND ?
      ) GROUP BY day,hour,public,source,class_label,prof,role,reason,duration ORDER BY day', $clock, $from, $to, $from, $to);
    $since = $db->one('SELECT min(day) AS first FROM (SELECT min(day) AS day FROM archived_facts UNION ALL SELECT min(day) FROM visit_cube)');
    return ['from' => $from, 'to' => $to, 'rows' => $rows, 'since' => $since['first'] ?? null];
}

function staffResource(Store $db, string $path, string $method, array $me, int $clock): ?array
{
    if ($path === '/api/gestion/statistiques/analyse' && $method === 'GET') {
        need($me, 'statistiques');
        return statisticsCube($db, q('from'), q('to'), $clock);
    }
    if (!str_starts_with($path, '/api/gestion/personnels')) {
        return null;
    }
    // Liste des adultes : fiche d’appel (accompagnateurs) et composition des groupes (profs du groupe).
    if ($path === '/api/gestion/personnels/accompagnateurs' && $method === 'GET') {
        need($me, 'arrivees', 'groupes');
        return ['rows' => companions($db, q('class'), q('group'))];
    }
    if ($path === '/api/gestion/personnels/import' && $method === 'POST') {
        need($me, 'import');
        return importStaff($db, $me, requestData());
    }
    if ($path === '/api/gestion/personnels' && $method === 'GET') {
        need($me, 'eleves', 'eleves_voir', 'badges');
        $edit = in_array('eleves', $me['rights'], true);
        return ['rows' => staffList($db, staffKind(q('kind')), q('archived') === '1' && $edit, $edit || in_array('badges', $me['rights'], true))];
    }
    $item = preg_match('~^/api/gestion/personnels/([a-f0-9-]{8,80})$~D', $path, $matches) ? $matches[1] : null;
    if (($path === '/api/gestion/personnels' && $method === 'POST') || ($item !== null && $method === 'PATCH')) {
        need($me, 'eleves');
        return saveStaff($db, $me, requestData(), $item);
    }
    if ($item !== null && $method === 'DELETE') {
        need($me, 'eleves');
        if (!$db->run("UPDATE students SET active=0 WHERE id=? AND class_id LIKE 'personnes-%'", $item)) {
            fail(404, 'Fiche introuvable.');
        }
        $db->run('UPDATE visits SET ended_at=? WHERE student_id=? AND ended_at IS NULL AND expires_at>?', $clock, $item, $clock);
        return ['ok' => true];
    }
    return null;
}
