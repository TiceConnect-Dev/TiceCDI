-- Lien de borne permanent (v1.18) : l'administration génère une adresse unique pour une borne en mode kiosque
-- (KioskOS…) qui efface ses cookies à chaque démarrage. La clé du lien remplace le cookie ; elle n'expire pas
-- et reste valable jusqu'à sa révocation. Seule son empreinte SHA-256 est conservée, comme pour les autres postes.
ALTER TABLE kiosk_devices ADD COLUMN link INTEGER NOT NULL DEFAULT 0 CHECK(link IN (0,1));
