<?php
declare(strict_types=1);

/** Groupes de droits (v1.23). Même logique et mêmes requêtes que cdi/rights.mjs. */

const RIGHT_GROUPS_SQL = 'SELECT g.id,g.name,g.permissions,
    (SELECT count(*) FROM account_groups l JOIN accounts a ON a.id=l.account_id WHERE l.group_id=g.id AND a.admin=0) AS members
    FROM right_groups g ORDER BY g.normalized';

function rightGroupView(array $row): array
{
    return ['id' => $row['id'], 'name' => $row['name'], 'rights' => json_decode($row['permissions'], true), 'members' => (int) $row['members']];
}

/** Groupe choisi pour un compte, ou null pour des droits personnalisés. */
function chosenRightGroup(Store $db, mixed $value): ?array
{
    if ($value === null || $value === '') {
        return null;
    }
    if (!is_string($value) || strlen($value) > 80) {
        fail(400, 'Choisissez un groupe de droits valide.');
    }
    $group = $db->one('SELECT id,name,permissions FROM right_groups WHERE id=?', $value);
    if (!$group) {
        fail(400, 'Ce groupe de droits n’existe plus.');
    }
    return ['id' => $group['id'], 'name' => $group['name'], 'rights' => json_decode($group['permissions'], true)];
}

function linkAccountGroup(Store $db, string $accountId, ?string $groupId): void
{
    if ($groupId === null) {
        $db->run('DELETE FROM account_groups WHERE account_id=?', $accountId);
        return;
    }
    $db->run('INSERT INTO account_groups (account_id,group_id) SELECT ?,? WHERE EXISTS (SELECT 1 FROM accounts WHERE id=? AND admin=0)
        ON CONFLICT(account_id) DO UPDATE SET group_id=excluded.group_id', $accountId, $groupId, $accountId);
}

function rightGroupsResource(Store $db, string $path, string $method, array $me): ?array
{
    if (!preg_match('~^/api/gestion/groupes-droits(?:/([a-z0-9-]{1,80}))?$~D', $path, $match)) {
        return null;
    }
    $id = $match[1] ?? null;
    need($me, 'comptes', 'comptes_voir');
    if ($method === 'GET' && $id === null) {
        return ['rows' => array_map('rightGroupView', $db->all(RIGHT_GROUPS_SQL))];
    }
    need($me, 'comptes');
    $target = $id === null ? null : $db->one('SELECT * FROM right_groups WHERE id=?', $id);
    if ($id !== null && !$target) {
        fail(404, 'Groupe de droits introuvable.');
    }
    $current = $target ? json_decode($target['permissions'], true) : [];
    if ($target && !$me['admin'] && array_diff($current, $me['rights'])) {
        fail(403, 'Ce groupe ne peut pas être modifié avec vos droits.');
    }
    if ($method === 'DELETE' && $target) {
        // Les membres gardent leurs droits actuels, en droits personnalisés.
        $db->run('DELETE FROM account_groups WHERE group_id=?', $target['id']);
        $db->run('DELETE FROM right_groups WHERE id=?', $target['id']);
        audit($db, $me, 'confidentialite', 'Suppression d’un groupe de droits', $target['name'], ['name' => $target['name'], 'rights' => $current], null);
        return ['ok' => true];
    }
    if (($method === 'POST' && $id === null) || ($method === 'PATCH' && $target)) {
        $data = requestData();
        $name = label($data['name'] ?? null, 'Le nom du groupe', 60);
        $normalized = normalize($name);
        $received = is_array($data['rights'] ?? null) ? $data['rights'] : [];
        $rights = array_values(array_filter(RIGHTS, static fn ($right) => in_array($right, $received, true)));
        if (!$rights) {
            fail(400, 'Sélectionnez au moins un droit.');
        }
        if (!$me['admin'] && array_diff($rights, $me['rights'])) {
            fail(403, 'Vous ne pouvez accorder que vos propres droits.');
        }
        if ($db->one('SELECT id FROM right_groups WHERE normalized=? AND id<>?', $normalized, $id ?? '')) {
            fail(409, 'Un groupe porte déjà ce nom.');
        }
        $permissions = jsonData($rights);
        if (!$target) {
            $groupId = uid();
            $db->run('INSERT INTO right_groups (id,name,normalized,permissions) VALUES (?,?,?,?)', $groupId, $name, $normalized, $permissions);
            audit($db, $me, 'confidentialite', 'Création d’un groupe de droits', $name, null, ['name' => $name, 'rights' => $rights]);
            return ['ok' => true, 'id' => $groupId];
        }
        $before = array_values(array_filter(RIGHTS, static fn ($right) => in_array($right, $current, true)));
        if ($rights !== $before && !$me['admin'] && $db->one('SELECT 1 FROM account_groups WHERE account_id=? AND group_id=?', $me['id'], $target['id'])) {
            fail(409, 'Votre compte fait partie de ce groupe : ses droits sont protégés.');
        }
        $db->run('UPDATE right_groups SET name=?,normalized=?,permissions=? WHERE id=?', $name, $normalized, $permissions, $target['id']);
        $members = $db->run('UPDATE accounts SET permissions=? WHERE admin=0 AND id IN (SELECT account_id FROM account_groups WHERE group_id=?)', $permissions, $target['id']);
        audit($db, $me, 'confidentialite', 'Modification d’un groupe de droits', $name, ['name' => $target['name'], 'rights' => $current], ['name' => $name, 'rights' => $rights]);
        return ['ok' => true, 'members' => $members];
    }
    fail(404, 'Action introuvable.');
}
