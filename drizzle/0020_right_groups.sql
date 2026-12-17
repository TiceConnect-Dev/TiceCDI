-- Groupes de droits (v1.23) : un compte peut suivre un groupe ; modifier le groupe change les droits de tous ses membres.
-- accounts.permissions reste la liste des droits effectifs, recopiée depuis le groupe à chaque modification.
CREATE TABLE right_groups (
	id TEXT PRIMARY KEY NOT NULL,
	name TEXT NOT NULL,
	normalized TEXT NOT NULL UNIQUE,
	permissions TEXT NOT NULL
);
CREATE TABLE account_groups (
	account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
	group_id TEXT NOT NULL REFERENCES right_groups(id) ON DELETE CASCADE
);
CREATE INDEX account_groups_group ON account_groups (group_id);
-- Les anciens modèles deviennent des groupes modifiables.
INSERT INTO right_groups VALUES
	('groupe-vie-scolaire', 'Vie scolaire', 'vie scolaire', '["presence","exclusions_voir","eleves_voir","planning_voir"]'),
	('groupe-enseignant', 'Enseignants', 'enseignants', '["seances_voir","planning_voir","export_planning"]'),
	('groupe-direction', 'Direction', 'direction', '["presence","exclusions_voir","eleves_voir","classes_voir","seances_voir","planning_voir","statistiques","groupes_voir","reglages_voir","journal","export_planning","export_appel","export_statistiques","comptes_voir"]'),
	('groupe-equipe-cdi', 'Équipe CDI', 'equipe cdi', '["sorties","exclusions","eleves","classes","import","badges","arrivees","planning","statistiques","groupes","borne","export_planning","export_appel","export_statistiques"]'),
	('groupe-referent-donnees', 'Référent données', 'referent donnees', '["eleves_voir","journal","export_dossiers","dossiers_voir","donnees","effacer"]');
-- Un compte créé avec un modèle, resté identique, rejoint le groupe correspondant.
INSERT INTO account_groups (account_id, group_id)
SELECT a.id, g.id FROM accounts a JOIN right_groups g
WHERE a.admin = 0
	AND (SELECT count(DISTINCT value) FROM json_each(a.permissions)) = (SELECT count(*) FROM json_each(g.permissions))
	AND NOT EXISTS (SELECT 1 FROM json_each(a.permissions) x WHERE x.value NOT IN (SELECT value FROM json_each(g.permissions)));
