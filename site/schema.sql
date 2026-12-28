-- Réponses facultatives à la désinstallation. Ni adresse IP, ni identifiant, ni texte libre.
CREATE TABLE IF NOT EXISTS uninstall (day TEXT NOT NULL, reason TEXT NOT NULL, version TEXT NOT NULL, lang TEXT NOT NULL);
