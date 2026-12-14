<?php
declare(strict_types=1);

const PROFILE_FIELDS = ['institution','contact','dpd','purpose','basis','source','recipients','hosting','rights'];
const MAX_ENVELOPE_BYTES = 19_000_000;
const DAY_MS = 86_400_000;

function privacySettings(Store $db): array
{
    $row = $db->one('SELECT * FROM privacy_settings WHERE id=1');
    $row['profile'] = json_decode($row['profile']);
    $row['public_planning'] = (bool) $row['public_planning'];
    $row['purge_enabled'] = (bool) $row['purge_enabled'];
    return $row;
}

function changePrivacy(Store $db, array $me, array $body): array
{
    $before = privacySettings($db);
    if (!is_array($body['profile'] ?? null) || !is_bool($body['public_planning'] ?? null) || !is_bool($body['purge_enabled'] ?? null)) {
        fail(400, 'Réglages incomplets.');
    }
    $bounds = ['retention_days' => [0,3650], 'audit_days' => [1,3650], 'backup_days' => [1,365], 'backup_limit' => [1,30]];
    $confirm = !$before['purge_enabled'] && $body['purge_enabled'];
    foreach ($bounds as $key => [$min,$max]) {
        $value = $body[$key] ?? null;
        if (!is_int($value) || $value < $min || $value > $max) {
            fail(400, 'Une durée ou une limite de conservation est invalide.');
        }
        $confirm = $confirm || $value < $before[$key];
    }
    if ($body['purge_enabled'] && $confirm && ($body['confirm_retention'] ?? false) !== true) {
        fail(409, 'Confirmez l’application des nouvelles durées aux données existantes.');
    }
    $profile = [];
    foreach (PROFILE_FIELDS as $key) {
        $value = $body['profile'][$key] ?? '';
        if (!is_string($value) || mb_strlen($value, 'UTF-8') > 1500) {
            fail(400, 'Chaque champ de la notice accepte au maximum 1 500 caractères.');
        }
        $profile[$key] = trim($value);
    }
    $db->run('UPDATE privacy_settings SET profile=?,public_planning=?,purge_enabled=?,retention_days=?,audit_days=?,backup_days=?,backup_limit=? WHERE id=1',
        jsonData($profile), $body['public_planning'], $body['purge_enabled'], $body['retention_days'],
        $body['audit_days'], $body['backup_days'], $body['backup_limit']);
    audit($db, $me, 'confidentialite', 'Modification des réglages de confidentialité', 'Établissement', null,
        ['purge' => $body['purge_enabled'], 'passages_jours' => $body['retention_days'], 'journaux_jours' => $body['audit_days']]);
    return privacySettings($db) + $db->one('SELECT last_success FROM privacy_state WHERE id=1');
}

function noticeData(Store $db): array
{
    $settings = privacySettings($db);
    unset($settings['id']);
    return $settings;
}

function task(Store $db, array $settings, int $clock, string $op = 'purge', ?string $student = null): void
{
    $cutoff = $settings['purge_enabled'] ? midnight(shiftDay(parisClock($clock)['day'], -$settings['retention_days']))->getTimestamp()*1000 : 0;
    $db->run('INSERT INTO privacy_tasks(op,clock,cutoff,audit_cutoff,backup_cutoff,student_id) VALUES(?,?,?,?,?,?)',
        $op, $clock, $cutoff, $settings['purge_enabled'] ? $clock-$settings['audit_days']*DAY_MS : 0,
        $settings['purge_enabled'] ? $clock-$settings['backup_days']*DAY_MS : 0, $student);
}

function rotateBackups(Store $db): void
{
    $db->run('DELETE FROM encrypted_backups WHERE id NOT IN (SELECT id FROM encrypted_backups ORDER BY created_at DESC,id DESC
        LIMIT (SELECT backup_limit FROM privacy_settings WHERE id=1))');
}

// Corbeille (v1.21) : mêmes requêtes que cdi/bulk.mjs.
const TRASH_DAYS = 30;
const TRASH_MS = TRASH_DAYS * DAY_MS;
const PERSON_KIND = "CASE s.class_id WHEN 'personnes-prof' THEN 'prof' WHEN 'personnes-personnel' THEN 'personnel' ELSE 'eleve' END";

/** Suppression définitive des éléments de la corbeille qui vérifient la condition (expiration ou demande explicite). */
function trashPurge(Store $db, int $clock, string $condition, mixed ...$params): void
{
    $groups = "SELECT t.item_id FROM trash_items t JOIN school_groups g ON g.id=t.item_id WHERE t.kind='groupe' AND g.active=0 AND ($condition)";
    // Une fiche est supprimée comme un effacement (passages gardés en compteurs anonymes), sans vider les sauvegardes.
    $db->run("INSERT INTO privacy_tasks(op,clock,student_id) SELECT 'trash',?,t.item_id FROM trash_items t JOIN students s ON s.id=t.item_id
        WHERE t.kind<>'groupe' AND s.active=0 AND ($condition)", $clock, ...$params);
    $db->run("UPDATE planning SET group_id=NULL WHERE group_id IN ($groups)", ...$params);
    $db->run("DELETE FROM school_groups WHERE active=0 AND id IN ($groups)", ...$params);
    $db->run("DELETE FROM trash_items WHERE (kind='groupe' AND item_id NOT IN (SELECT id FROM school_groups))
        OR (kind<>'groupe' AND item_id NOT IN (SELECT id FROM students))");
}

function trashExpiry(Store $db, int $clock): void
{
    trashPurge($db, $clock, 'deleted_at<?', $clock - TRASH_MS);
    $db->run('DELETE FROM trash_items WHERE deleted_at<?', $clock - TRASH_MS);
}

function maintain(Store $db, int $clock): array
{
    $settings = privacySettings($db);
    // Corbeille : les éléments supprimés depuis plus de 30 jours disparaissent avant la purge habituelle.
    trashExpiry($db, $clock);
    task($db, $settings, $clock);
    if ($settings['purge_enabled']) {
        rotateBackups($db);
    }
    return $db->one('SELECT last_success FROM privacy_state WHERE id=1');
}

// Statistiques détaillées, sans seuil de masquage (mêmes requêtes que cdi/privacy.mjs).
// Les totaux quotidiens incluent les jours archivés ; les répartitions fines portent sur les passages conservés.
function privateStatistics(Store $db, string $from, string $to, int $clock): array
{
    if (!validDay($from) || !validDay($to) || $from > $to || $to > parisClock($clock)['day']
        || midnight($from)->diff(midnight($to))->days >= 366) {
        fail(400, 'Choisissez une période de 366 jours maximum qui se termine aujourd’hui ou plus tôt.');
    }
    $length = midnight($from)->diff(midnight($to))->days + 1;
    $prevTo = shiftDay($from, -1);
    $prevFrom = shiftDay($from, -$length);
    $start = midnight($from)->getTimestamp() * 1000;
    $end = min(midnight(shiftDay($to, 1))->getTimestamp() * 1000, $clock);
    $daily = $db->all("WITH all_days AS (
        SELECT day,visits,group_visits,early_exits,observed_ms,distinct_floor FROM daily_statistics WHERE day BETWEEN ? AND ?
        UNION ALL
        SELECT day,count(*),sum(source IN ('classe','groupe')),sum(ended_at IS NOT NULL AND ended_at<expires_at),
          sum(max(0,min(coalesce(ended_at,expires_at),expires_at,?)-starts_at)),count(DISTINCT student_id)
        FROM dated_visits WHERE day BETWEEN ? AND ? GROUP BY day
        ) SELECT day,sum(visits) AS visits,sum(group_visits) AS group_visits,sum(early_exits) AS early_exits,sum(observed_ms) AS observed_ms,max(distinct_floor) AS students
          FROM all_days GROUP BY day ORDER BY day", $from, $to, $clock, $from, $to);
    $hours = $db->all("SELECT weekday,hour,sum(visits) AS visits FROM (
          SELECT CAST(strftime('%w',day) AS INTEGER) AS weekday,hour,count(*) AS visits FROM visit_facts WHERE day BETWEEN ? AND ? GROUP BY day,hour
          UNION ALL SELECT CAST(strftime('%w',day) AS INTEGER),CAST(label AS INTEGER),visits FROM archived_breakdown WHERE kind='hour' AND day BETWEEN ? AND ?
        ) GROUP BY weekday,hour ORDER BY weekday,hour", $from, $to, $from, $to);
    $retained = $db->one('SELECT count(*) AS visits,count(DISTINCT student_id) AS students,min(day) AS first_day FROM dated_visits WHERE day BETWEEN ? AND ?', $from, $to);
    $sources = $db->all("SELECT source,sum(visits) AS visits FROM (
          SELECT source,count(*) AS visits FROM visit_facts WHERE day BETWEEN ? AND ? GROUP BY source
          UNION ALL SELECT label,visits FROM archived_breakdown WHERE kind='source' AND day BETWEEN ? AND ?
        ) GROUP BY source ORDER BY visits DESC", $from, $to, $from, $to);
    $classes = $db->all("SELECT name,sum(visits) AS visits,max(students) AS students,sum(partial) AS partial,sum(group_visits) AS group_visits,
          (SELECT count(*) FROM students s2 JOIN classes c2 ON c2.id=s2.class_id WHERE c2.name=x.name AND s2.active=1) AS size
        FROM (
          SELECT class_label AS name,count(*) AS visits,count(DISTINCT student_id) AS students,0 AS partial,sum(source IN ('classe','groupe')) AS group_visits
            FROM visit_facts WHERE day BETWEEN ? AND ? AND class_label IS NOT NULL GROUP BY class_label
          UNION ALL SELECT label,sum(visits),max(students),count(*),sum(group_visits) FROM archived_breakdown WHERE kind='class' AND day BETWEEN ? AND ? GROUP BY label
        ) x WHERE name NOT IN ('Professeurs','Personnels') GROUP BY name ORDER BY visits DESC,name", $from, $to, $from, $to);
    $durations = $db->all("SELECT bucket,sum(visits) AS visits FROM (
          SELECT CASE WHEN d<15 THEN 0 WHEN d<30 THEN 1 WHEN d<60 THEN 2 WHEN d<120 THEN 3 ELSE 4 END AS bucket,count(*) AS visits
            FROM (SELECT max(0,min(coalesce(ended_at,expires_at),expires_at,?)-starts_at)/60000.0 AS d FROM visit_facts WHERE day BETWEEN ? AND ?) GROUP BY bucket
          UNION ALL SELECT CAST(label AS INTEGER),visits FROM archived_breakdown WHERE kind='duration' AND day BETWEEN ? AND ?
        ) GROUP BY bucket", $clock, $from, $to, $from, $to);
    $frequency = $db->all('SELECT CASE WHEN n=1 THEN 0 WHEN n<=3 THEN 1 WHEN n<=9 THEN 2 ELSE 3 END AS bucket,count(*) AS students
        FROM (SELECT count(*) AS n FROM dated_visits WHERE day BETWEEN ? AND ? GROUP BY student_id) GROUP BY bucket', $from, $to);
    $population = (int) $db->one("SELECT count(*) AS total FROM students WHERE active=1 AND class_id NOT LIKE 'personnes-%'")['total'];
    $previous = $db->one('SELECT (SELECT coalesce(sum(visits),0) FROM daily_statistics WHERE day BETWEEN ? AND ?)+(SELECT count(*) FROM dated_visits WHERE day BETWEEN ? AND ?) AS visits',
        $prevFrom, $prevTo, $prevFrom, $prevTo);
    $peak = $db->one('WITH overlap AS (
          SELECT max(starts_at,?) AS a,min(coalesce(ended_at,expires_at),expires_at,?) AS b
          FROM visits WHERE starts_at<? AND expires_at>? AND (ended_at IS NULL OR ended_at>?)),
        changes AS (SELECT a AS ts,1 AS delta FROM overlap WHERE a<b UNION ALL SELECT b,-1 FROM overlap WHERE a<b),
        timeline AS (SELECT sum(sum(delta)) OVER (ORDER BY ts) AS concurrent FROM changes GROUP BY ts)
        SELECT coalesce(max(concurrent),0) AS peak FROM timeline', $start, $end, $end, $start, $start);

    $int = static fn ($value) => (int) ($value ?? 0);
    $visits = array_sum(array_map($int, array_column($daily, 'visits')));
    $observed = array_sum(array_map($int, array_column($daily, 'observed_ms')));
    $busiest = null;
    foreach ($daily as $row) {
        if ($busiest === null || (int) $row['visits'] > $busiest['visits']) {
            $busiest = ['day' => $row['day'], 'visits' => (int) $row['visits']];
        }
    }
    $bucket = static function (array $rows, array $names, string $key): array {
        $out = [];
        foreach ($names as $index => $label) {
            $count = 0;
            foreach ($rows as $row) {
                if ((int) $row['bucket'] === $index) {
                    $count = (int) $row[$key];
                }
            }
            $out[] = ['label' => $label, 'count' => $count];
        }
        return $out;
    };
    return [
        'from' => $from, 'to' => $to, 'hidden' => false, 'visits' => $visits,
        'average' => $visits ? $observed / $visits / 60000 : 0, 'observed_hours' => $observed / 3_600_000,
        'group_visits' => array_sum(array_map($int, array_column($daily, 'group_visits'))),
        'early_exits' => array_sum(array_map($int, array_column($daily, 'early_exits'))),
        'days' => count($daily), 'per_day' => $daily ? $visits / count($daily) : 0, 'busiest' => $busiest,
        'peak' => (int) $peak['peak'], 'previous' => ['from' => $prevFrom, 'to' => $prevTo, 'visits' => (int) $previous['visits']],
        'students' => (int) $retained['students'], 'retained_visits' => (int) $retained['visits'], 'retained_from' => $retained['first_day'],
        'daily' => array_map(static fn ($row) => ['day' => $row['day'], 'visits' => (int) $row['visits'], 'group_visits' => (int) $row['group_visits'],
            'early_exits' => (int) $row['early_exits'], 'students' => (int) $row['students']], $daily),
        'hours' => array_map(static fn ($row) => ['weekday' => (int) $row['weekday'] === 0 ? 7 : (int) $row['weekday'], 'hour' => (int) $row['hour'],
            'visits' => (int) $row['visits']], $hours),
        'sources' => array_map(static fn ($row) => ['source' => $row['source'], 'visits' => (int) $row['visits']], $sources),
        'classes' => array_map(static fn ($row) => ['name' => $row['name'], 'visits' => (int) $row['visits'], 'students' => (int) $row['students'],
            'group_visits' => (int) $row['group_visits'], 'size' => (int) $row['size'], 'partial' => (int) $row['partial'] > 0], $classes),
        'population' => $population,
        'durations' => $bucket($durations, ['Moins de 15 min', '15 à 30 min', '30 min à 1 h', '1 à 2 h', 'Plus de 2 h'], 'visits'),
        'frequency' => $bucket($frequency, ['1 passage', '2 à 3 passages', '4 à 9 passages', '10 passages et plus'], 'students'),
    ];
}

function studentFile(Store $db, string $id): array
{
    $student = $db->one('SELECT s.id,s.first_name,s.last_name,s.external_id,s.code,s.active,s.class_id,c.name AS class_name
        FROM students s JOIN classes c ON c.id=s.class_id WHERE s.id=?', $id);
    if (!$student) {
        fail(404, 'Élève introuvable.');
    }
    $visits = $db->all("SELECT starts_at,expires_at,ended_at,source,class_name,CASE WHEN ended_at IS NOT NULL THEN 'sortie_enregistree'
        WHEN expires_at<=? THEN 'creneau_expire' ELSE 'en_cours' END AS status FROM visits WHERE student_id=? ORDER BY starts_at DESC", clockMs(),$id);
    $attendance = $db->all('SELECT a.started_at,a.ended_at,am.status,am.class_name FROM attendance_members am
        JOIN attendance a ON a.id=am.attendance_id WHERE am.student_id=? ORDER BY a.started_at DESC', $id);
    $exclusions = $db->all('SELECT reason,until_day,created_at,revoked_at FROM exclusions WHERE student_id=? ORDER BY created_at DESC', $id);
    $archives = $db->all('SELECT year_label,first_name,last_name,class_name FROM school_year_members WHERE student_id=? ORDER BY year_label DESC', $id);
    return compact('student','visits','attendance','exclusions','archives');
}

function checkedPrivacyState(mixed $raw): array
{
    if ($raw === null) {
        return ['archived_before' => 0, 'daily' => [], 'breakdown' => [], 'erased' => []];
    }
    if (!is_array($raw) || !is_int($raw['archived_before'] ?? null) || $raw['archived_before'] < 0
        || $raw['archived_before'] > clockMs()+DAY_MS || !is_array($raw['daily'] ?? null) || !is_array($raw['erased'] ?? null)) {
        fail(400, 'L’état des purges de la sauvegarde est invalide.');
    }
    foreach ($raw['erased'] as $id) {
        if (!is_string($id) || !preg_match('/^[a-f0-9-]{16,64}$/D', $id)) {
            fail(400, 'L’état des purges de la sauvegarde est invalide.');
        }
    }
    foreach ($raw['daily'] as $row) {
        if (!is_array($row) || !validDay($row['day'] ?? null)) {
            fail(400, 'L’état des purges de la sauvegarde est invalide.');
        }
        foreach (['visits','group_visits','early_exits','observed_ms','distinct_floor'] as $key) {
            if (!is_int($row[$key] ?? null) || $row[$key] < 0) {
                fail(400, 'L’état des purges de la sauvegarde est invalide.');
            }
        }
    }
    // Répartitions archivées (v1.12) : absentes des sauvegardes plus anciennes.
    $raw['breakdown'] = $raw['breakdown'] ?? [];
    if (!is_array($raw['breakdown'])) {
        fail(400, 'L’état des purges de la sauvegarde est invalide.');
    }
    foreach ($raw['breakdown'] as $row) {
        if (!is_array($row) || !validDay($row['day'] ?? null) || !in_array($row['kind'] ?? null, ['hour','duration','source','class'], true)
            || !is_string($row['label'] ?? null) || $row['label'] === '' || mb_strlen($row['label'], 'UTF-8') > 120) {
            fail(400, 'L’état des purges de la sauvegarde est invalide.');
        }
        foreach (['visits','group_visits','students'] as $key) {
            if (!is_int($row[$key] ?? null) || $row[$key] < 0) {
                fail(400, 'L’état des purges de la sauvegarde est invalide.');
            }
        }
    }
    // Analyse détaillée archivée (v1.20) : absente des sauvegardes plus anciennes.
    $raw['facts'] = $raw['facts'] ?? [];
    if (!is_array($raw['facts']) || !array_is_list($raw['facts']) || count($raw['facts']) > 500000) {
        fail(400, 'L’état des purges de la sauvegarde est invalide.');
    }
    $text = static fn ($value, int $limit) => is_string($value) && mb_strlen($value, 'UTF-8') <= $limit;
    foreach ($raw['facts'] as $row) {
        if (!is_array($row) || !validDay($row['day'] ?? null) || !is_int($row['hour'] ?? null) || $row['hour'] < 0 || $row['hour'] > 23
            || !in_array($row['public'] ?? null, ['eleve','prof','personnel'], true) || !$text($row['source'] ?? null, 20)
            || !$text($row['class_label'] ?? null, 120) || !$text($row['prof'] ?? null, 160) || !$text($row['role'] ?? null, 60)
            || !$text($row['reason'] ?? null, 60) || !is_int($row['duration'] ?? null) || $row['duration'] < 0 || $row['duration'] > 4) {
            fail(400, 'L’état des purges de la sauvegarde est invalide.');
        }
        foreach (['visits','observed_ms','early_exits'] as $key) {
            if (!is_int($row[$key] ?? null) || $row[$key] < 0) {
                fail(400, 'L’état des purges de la sauvegarde est invalide.');
            }
        }
    }
    return $raw;
}

function recoveryState(Store $db): array
{
    return ['archived_before' => $db->one('SELECT archived_before FROM privacy_state WHERE id=1')['archived_before'],
        'daily' => $db->all('SELECT * FROM daily_statistics ORDER BY day'),
        'breakdown' => $db->all('SELECT * FROM archived_breakdown ORDER BY day,kind,label'),
        'erased' => array_column($db->all('SELECT student_id FROM erased_students ORDER BY student_id'),'student_id'),
        'facts' => $db->all('SELECT * FROM archived_facts ORDER BY day,hour')];
}

function applyRecovery(Store $db, array $privacy, int $clock): void
{
    $db->run('INSERT OR IGNORE INTO erased_students SELECT value FROM json_each(?)', jsonData($privacy['erased']));
    $db->run("INSERT OR IGNORE INTO daily_statistics(day,visits,group_visits,early_exits,observed_ms,distinct_floor)
        SELECT value->>'day',value->>'visits',value->>'group_visits',value->>'early_exits',value->>'observed_ms',value->>'distinct_floor' FROM json_each(?)",
        jsonData($privacy['daily']));
    $db->run("INSERT OR IGNORE INTO archived_breakdown(day,kind,label,visits,group_visits,students)
        SELECT value->>'day',value->>'kind',value->>'label',value->>'visits',value->>'group_visits',value->>'students' FROM json_each(?)",
        jsonData($privacy['breakdown'] ?? []));
    $db->run("INSERT OR IGNORE INTO archived_facts(day,hour,public,source,class_label,prof,role,reason,duration,visits,observed_ms,early_exits)
        SELECT value->>'day',value->>'hour',value->>'public',value->>'source',value->>'class_label',value->>'prof',value->>'role',value->>'reason',
          value->>'duration',value->>'visits',value->>'observed_ms',value->>'early_exits' FROM json_each(?)", jsonData($privacy['facts'] ?? []));
    $db->run('UPDATE privacy_state SET archived_before=max(archived_before,?) WHERE id=1', $privacy['archived_before']);
    task($db, privacySettings($db), $clock, 'restore');
}

function backupPhrase(mixed $value): string
{
    if (!is_string($value) || strlen($value) < 12 || strlen($value) > 512) {
        fail(400, 'Utilisez une phrase secrète de 12 caractères au minimum.');
    }
    return $value;
}

function encryptBackup(string $data, mixed $secret): array
{
    $salt = random_bytes(16);
    $iv = random_bytes(12);
    $key = hash_pbkdf2('sha256', backupPhrase($secret), $salt, 310000, 32, true);
    $encrypted = openssl_encrypt($data, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    if ($encrypted === false) {
        throw new RuntimeException('Chiffrement indisponible');
    }
    return ['format' => 'cdi-encrypted', 'version' => 1, 'salt' => base64_encode($salt),
        'iv' => base64_encode($iv), 'data' => base64_encode($encrypted . $tag)];
}

function decryptBackup(mixed $envelope, mixed $secret): array
{
    if (is_array($envelope) && ($envelope['format'] ?? null) === 'cdi-backup' && ($envelope['version'] ?? null) === 1) {
        return $envelope;
    }
    if (!is_array($envelope) || ($envelope['format'] ?? null) !== 'cdi-encrypted' || ($envelope['version'] ?? null) !== 1
        || !is_string($envelope['salt'] ?? null) || !is_string($envelope['iv'] ?? null) || !is_string($envelope['data'] ?? null)) {
        fail(400, 'Format de sauvegarde inconnu.');
    }
    $phrase = backupPhrase($secret);
    $salt = base64_decode($envelope['salt'], true);
    $iv = base64_decode($envelope['iv'], true);
    $data = base64_decode($envelope['data'], true);
    if ($salt === false || $iv === false || $data === false || strlen($salt) !== 16 || strlen($iv) !== 12 || strlen($data) < 17) {
        fail(400, 'Sauvegarde endommagée.');
    }
    $key = hash_pbkdf2('sha256', $phrase, $salt, 310000, 32, true);
    $plain = openssl_decrypt(substr($data, 0, -16), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, substr($data, -16));
    $decoded = $plain === false ? null : json_decode($plain, true);
    if (!is_array($decoded)) {
        fail(400, 'Phrase secrète incorrecte ou sauvegarde endommagée.');
    }
    return $decoded;
}
