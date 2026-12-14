-- Créneaux répétés (v1.22) : les créneaux d’une même série partagent un identifiant, pour modifier ou supprimer « ce créneau et les suivants ».
ALTER TABLE planning ADD COLUMN series_id TEXT;
CREATE INDEX planning_series ON planning (series_id, day);
