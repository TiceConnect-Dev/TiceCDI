// Groupes de droits (v1.23) : chaque compte peut suivre un groupe ; modifier le groupe change les droits de tous ses membres.
// accounts.permissions garde les droits effectifs (recopiés depuis le groupe), si bien que les contrôles d’accès restent inchangés.
// Logique identique à php/app/rights.php (édition PHP) : les requêtes SQL sont les mêmes.
import { audit } from "./audit.mjs";

const GROUP_PATH = /^\/api\/gestion\/groupes-droits(?:\/([a-z0-9-]{1,80}))?$/;

export const groupsSql = `SELECT g.id,g.name,g.permissions,
  (SELECT count(*) FROM account_groups l JOIN accounts a ON a.id=l.account_id WHERE l.group_id=g.id AND a.admin=0) AS members
  FROM right_groups g ORDER BY g.normalized`;

export function groupView(row) {
  return { id:row.id, name:row.name, rights:JSON.parse(row.permissions), members:Number(row.members ?? 0) };
}

// Droits d’un compte rattaché à un groupe : ceux du groupe, sinon null (droits personnalisés).
export async function chosenGroup(m, value, fail) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 80) fail(400, "Choisissez un groupe de droits valide.");
  const group = await m.one("SELECT id,name,permissions FROM right_groups WHERE id=?", value);
  if (!group) fail(400, "Ce groupe de droits n’existe plus.");
  return { id:group.id, name:group.name, rights:JSON.parse(group.permissions) };
}

export function linkStatements(m, accountId, groupId) {
  return groupId
    ? [m.stmt(`INSERT INTO account_groups (account_id,group_id) SELECT ?,? WHERE EXISTS (SELECT 1 FROM accounts WHERE id=? AND admin=0)
        ON CONFLICT(account_id) DO UPDATE SET group_id=excluded.group_id`, accountId, groupId, accountId)]
    : [m.stmt("DELETE FROM account_groups WHERE account_id=?", accountId)];
}

export async function rightGroupsApi({ m, me, path, method, request, json, fail, payload, RIGHTS, helpers }) {
  const match = GROUP_PATH.exec(path);
  if (!match) return null;
  const { label, normalize, id } = helpers;
  const need = (...rights) => { if (!rights.some((right) => me.rights.includes(right))) fail(403, "Votre compte ne dispose pas de cet accès."); };
  const itemId = match[1] ?? null;
  need("comptes", "comptes_voir");
  if (method === "GET" && !itemId) return json({ rows:(await m.list(groupsSql)).map(groupView) });
  need("comptes");
  const target = itemId ? await m.one("SELECT * FROM right_groups WHERE id=?", itemId) : null;
  if (itemId && !target) fail(404, "Groupe de droits introuvable.");
  const current = target ? JSON.parse(target.permissions) : [];
  if (target && !me.admin && current.some((right) => !me.rights.includes(right))) fail(403, "Ce groupe ne peut pas être modifié avec vos droits.");
  if (method === "DELETE" && target) {
    // Les membres gardent leurs droits actuels, en droits personnalisés.
    await m.batch([
      m.stmt("DELETE FROM account_groups WHERE group_id=?", target.id),
      m.stmt("DELETE FROM right_groups WHERE id=?", target.id),
      audit(m, me, "confidentialite", "Suppression d’un groupe de droits", target.name, { name:target.name, rights:current }, null),
    ]);
    return json({ ok:true });
  }
  if ((method === "POST" && !itemId) || (method === "PATCH" && target)) {
    const data = await payload(request);
    const name = label(data.name, "Le nom du groupe", 60);
    const normalized = normalize(name);
    const rights = RIGHTS.filter((right) => Array.isArray(data.rights) && data.rights.includes(right));
    if (!rights.length) fail(400, "Sélectionnez au moins un droit.");
    if (!me.admin && rights.some((right) => !me.rights.includes(right))) fail(403, "Vous ne pouvez accorder que vos propres droits.");
    if (await m.one("SELECT id FROM right_groups WHERE normalized=? AND id<>?", normalized, itemId ?? "")) fail(409, "Un groupe porte déjà ce nom.");
    const permissions = JSON.stringify(rights);
    if (!target) {
      const groupId = id();
      await m.batch([
        m.stmt("INSERT INTO right_groups (id,name,normalized,permissions) VALUES (?,?,?,?)", groupId, name, normalized, permissions),
        audit(m, me, "confidentialite", "Création d’un groupe de droits", name, null, { name, rights }),
      ]);
      return json({ ok:true, id:groupId });
    }
    const changed = permissions !== JSON.stringify(RIGHTS.filter((right) => current.includes(right)));
    if (changed && !me.admin && await m.one("SELECT 1 FROM account_groups WHERE account_id=? AND group_id=?", me.id, target.id)) {
      fail(409, "Votre compte fait partie de ce groupe : ses droits sont protégés.");
    }
    const [, updated] = await m.batch([
      m.stmt("UPDATE right_groups SET name=?,normalized=?,permissions=? WHERE id=?", name, normalized, permissions, target.id),
      m.stmt("UPDATE accounts SET permissions=? WHERE admin=0 AND id IN (SELECT account_id FROM account_groups WHERE group_id=?)", permissions, target.id),
      audit(m, me, "confidentialite", "Modification d’un groupe de droits", name, { name:target.name, rights:current }, { name, rights }),
    ]);
    return json({ ok:true, members:updated.meta.changes });
  }
  fail(404, "Action introuvable.");
}
