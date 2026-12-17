# Journal des versions

## v1.23.0 · Groupes de droits

- **Groupes de droits** (Administration → Comptes et droits) : créez des groupes (Direction, Vie scolaire, Enseignants…) avec leur tableau de droits, puis rattachez-y des comptes. Modifier un groupe change **aussitôt** les accès de tous ses membres, sans reconnexion ; le nombre de comptes de chaque groupe est affiché.
- Dans la fiche d’un compte, le choix **Groupe de droits** remplace les modèles : le tableau suit alors le groupe en lecture seule ; revenir à « droits personnalisés » part des droits du groupe.
- Les anciens modèles deviennent cinq groupes modifiables (migration `0020_right_groups.sql`) ; un compte créé avec un modèle et resté identique rejoint le groupe correspondant.
- Supprimer un groupe ne retire aucun droit : ses comptes passent en droits personnalisés. Un gestionnaire de comptes non administrateur ne crée et ne modifie que des groupes limités à ses propres droits, et ne peut pas changer les droits d’un groupe dont il fait partie. Créations, modifications et suppressions de groupes sont tracées au journal (avant / après).

## v1.22.0 · Planning du jour et gestion du planning

- **En direct · Planning du jour** refait : état actuel pour les élèves (ouvert, créneau en cours, fermé aux élèves, fermé) avec l’heure du prochain changement, frise graduée heure par heure (horaires d’ouverture, heures hachurées hors ouverture, créneaux nommés, cadenas « élèves refusés », heure actuelle), agenda des créneaux avec statut Terminé / En cours (temps restant et barre d’avancement) / Dans X min. Boutons **Planning de la semaine** et **Créneau** (nouveau créneau à l’heure actuelle).
- **Créneaux répétés** : chaque semaine ou toutes les deux semaines jusqu’à une date (un an, 60 créneaux au plus) ; les semaines occupées sont ignorées et listées. Modification et suppression de **ce créneau seulement** ou **ce créneau et les suivants**. Migration 0019 ; sauvegardes antérieures acceptées.
- **Grille du planning** : clic dans une plage libre pour créer un créneau à cette heure, poignée en bas d’un créneau pour changer sa fin, heures hors ouverture hachurées, total de la semaine (heures planifiées, dont sans accueil des élèves).
- **Formulaire de créneau** : durées rapides (30 min, 55 min, 1 h, 90 min, 2 h), durée affichée, alerte immédiate si la plage est déjà occupée, bouton **Dupliquer**.
- **Correction** : déplacer un créneau à la souris était refusé (« Indiquez si la borne accepte les élèves… ») ; le déplacement fonctionne de nouveau.

## v1.21.2 · Borne : nom retapé = sortie

- Un élève déjà présent qui choisit à nouveau son nom (toucher, ou Entrée avec un seul résultat) est **noté sorti**, comme lorsqu’il rescanne sa carte.

## v1.21.1 · Connexion ENT Hauts-de-France (CAS)

- **Adresse de service fixe** : TiceCDI envoie au CAS exactement l’adresse de retour (`…/api/auth/sso/callback`), sans paramètre d’état. Les ENT qui comparent cette adresse à l’URL du connecteur (Edifice, enthdf.fr) acceptent le ticket : déclarez l’adresse de retour comme **URL du connecteur**, type CAS « Défaut ». L’état reste lié au navigateur par cookie.
- **Tuile du connecteur dans l’ENT** : ouvrir TiceCDI depuis « Mes applis » lance directement la connexion par l’ENT.

- **Ticket CAS refusé** : le journal (rubrique Sécurité des comptes) indique désormais le code et le message renvoyés par l’ENT (`INVALID_SERVICE`, `INVALID_TICKET`…) ou le statut HTTP d’une réponse inattendue, pour savoir quoi corriger dans le connecteur.
- Réponses CAS mieux reconnues : balise de succès avec attributs ou retours à la ligne, identifiant entouré d’espaces.

## v1.21.0 · Import unifié, groupes Pronote, corbeille et planches d’étiquettes

- **Import unifié** (Élèves et classes → Importer) : un seul assistant pour les élèves, les profs et les personnels. Le type de fichier est reconnu (Pronote, SIECLE, STS-Web, services Pronote, tableur) et peut être corrigé ; chaque import se vérifie avant d’être appliqué.
- **Groupes Pronote** : l’export des élèves avec la colonne **Groupes** crée les groupes et les compose (choix des groupes à importer). Les élèves sans classe ou sortis de l’établissement sont ignorés ; seuls nom, prénom, classe, groupes et identifiant quittent le navigateur. Option **Retirer de la borne les élèves absents du fichier**.
- **Profs des groupes** : un groupe a désormais ses profs et personnels, proposés en premier comme accompagnateurs. L’export Pronote des **services** les rattache automatiquement, complète disciplines et classes, et retrouve une fiche existante quel que soit l’ordre nom-prénom (migration `0018_trash_imports.sql`).
- **Journal des imports** avec **annulation du dernier import** pendant 30 jours : fiches et groupes créés mis à la corbeille, fiches et groupes modifiés rétablis.
- **Sélection multiple** dans les listes Élèves, Profs et personnels, Classes et Groupes (Maj + clic pour une plage) : changer de classe, retirer, réactiver, archiver, supprimer en une fois.
- **Corbeille** : les fiches et groupes supprimés restent restaurables **30 jours**, puis sont supprimés comme un effacement (passages conservés en compteurs anonymes, sauvegardes intactes).
- **Codes-barres** : planches d’étiquettes autocollantes en **PDF à l’échelle exacte** — Avery L7159, L7160, L7161, L7162, L7163, L7165, L7173, L7651, 3474, cartes 85 × 54 mm, feuille à découper ou gabarit personnalisé —, choix des personnes, exemplaires, **case de départ** pour une planche entamée, contenu réglable et correction du décalage de l’imprimante.
- **Borne sans écran tactile** (nouveau réglage **Écran tactile**, décoché par défaut) : plus de pavé numérique ni de « touche l’écran » ; choix du nom aux flèches et à Entrée (entrée ou sortie), Échap pour effacer, touche + pour la deuxième heure, une touche ferme la confirmation.
- Les sauvegardes contiennent les profs des groupes ; les sauvegardes plus anciennes restent restaurables. Édition PHP : un code de carte illisible est signalé comme dans l’édition Docker, même CDI fermé.

## v1.20.2 · Analyse détaillée dans le rapport PDF

- Le **rapport PDF** des statistiques contient deux pages d’**analyse détaillée**, avec les filtres choisis à l’écran au moment de l’export (public, prof, heures…) : chiffres clés (passages, durée moyenne et médiane, heures cumulées, part restée plus d’une heure, sorties avant l’échéance), public, temps passé au CDI, durée moyenne par public, arrivées et durée moyenne par heure, profs qui amènent des classes, disciplines, niveaux, classes, fonctions des personnels et motifs.

## v1.20.1 · Import des profs avec plusieurs disciplines

- Import des profs : une ligne avec plusieurs disciplines (export Pronote…) n’est plus refusée. Les disciplines sont gardées tant qu’elles tiennent en 60 caractères, suivies de « … » si besoin.
- Le résumé avant import s’affiche comme une information ; il indique clairement quand des lignes restent à corriger dans le fichier.

## v1.20.0 · Profs et personnels, accompagnateurs et analyse détaillée

- **Profs et personnels** (Élèves et classes) : fiches des professeurs (discipline, classes) et des personnels (fonction), carte CDI dans **Codes-barres**, pointage à la borne par carte ou par nom **sans prendre de place** sur la jauge. Ajout, modification, retrait et réactivation ; jamais touchés par le passage d’année.
- **Import STS-Web** (XML, lu dans le navigateur) ou **CSV** (Nom, Prénom, Discipline ou Fonction, Classes, Identifiant), avec aperçu avant import et mise à jour des fiches existantes.
- **Fiche d’appel** : choix du ou des **profs ou personnels qui accompagnent** la classe (les profs de la classe sont proposés en premier). Ils sont comptés présents au CDI et affichés sur la fiche et dans la liste des séances ; correction possible après coup.
- **Analyse détaillée** sous les statistiques : filtres croisés par public (élèves, profs, personnels), type de venue, niveau, classe, prof accompagnateur, discipline ou fonction, motif, jour, **plage d’heure d’arrivée** et **durée de présence** ; durée moyenne et médiane, heures cumulées, part restée plus d’une heure, arrivées et durée moyenne par heure, profs, disciplines, niveaux, classes, fonctions et motifs ; export CSV.
- Ces passages sont archivés en **compteurs anonymes croisés** à la purge et dans les sauvegardes et états de reprise (migration `0017_staff.sql`). Les sauvegardes plus anciennes restent restaurables.

## v1.19.1 · Bandeau de campagne

- Le nom de la campagne s’affiche dans un **bandeau** en haut de la borne et de l’écran de repos, avec son **symbole** dans la couleur de la campagne (ruban rose d’Octobre rose, ruban rouge du sida, cœur du Parcours du cœur, goutte du don de sang, bulle de « Non au harcèlement », pièce des Pièces jaunes…) et une phrase sur son objet.

## v1.19.0 · Accueil sur la connexion et couleurs de borne

- **Accueil** : l’adresse principale ouvre directement la connexion à l’espace personnel (ou la gestion si une session est ouverte). Le bouton « Borne du CDI » disparaît ; la borne reste accessible par `/borne` et par les liens de borne permanents. Un lien « Voir le planning du CDI » apparaît sous la connexion quand le planning public est activé.
- **Couleur de la borne** (Réglages et horaires → Affichage de la borne) : dix couleurs (bleu par défaut, rose, rouge, vert, jaune, or, orange, violet, turquoise, arc-en-ciel) et **21 journées et campagnes** classées dans l’ordre de l’année scolaire : Septembre en or, Alzheimer, santé mentale, Octobre rose, Non au harcèlement, Novembre bleu, diabète, Orange Day, sida (1er décembre), personnes handicapées, Pièces jaunes, droits des femmes, Mars bleu, eau, Sidaction, autisme, Parcours du cœur, Jour de la Terre, 17 mai, océans, don de sang.
- La couleur s’applique au fond, à l’écran de repos, à la confirmation et aux accents de la carte (le thème sombre en garde une teinte). Une campagne affiche aussi son nom en haut de la borne et sur l’écran de repos. S’applique en quelques secondes, sans recharger la borne.

## v1.18.0 · Lien de borne permanent

- **Lien de borne** (page **Postes de borne**, droit « Borne ») : génère une adresse unique et permanente pour une borne en mode kiosque (KioskOS…) qui efface ses cookies à chaque démarrage. Indiquée comme page de démarrage, elle ouvre la borne déjà activée, sans code à ressaisir.
- Le lien est affiché une seule fois, avec un bouton **Copier** et un QR code. Il n’expire pas et reste valable jusqu’à sa révocation (bouton **Révoquer** du poste, ou **Révoquer tous les postes**). Seule son empreinte est conservée ; sa création est inscrite au journal.
- Sur la borne, un lien révoqué affiche « Ce lien de borne a été révoqué ou n’est plus valide » ; le code d’activation reste possible. Les postes activés par cookie ou par code fonctionnent comme avant (migration `0016_kiosk_links.sql`).

## v1.17.0 · Activer une borne avec un code

- **Code d’activation** (page **Postes de borne**, droit « Borne ») : le personnel génère un code à 8 chiffres depuis son ordinateur ou son téléphone et le saisit sur la borne. Idéal pour une borne en mode kiosque, sans accès au navigateur : plus besoin de s’y connecter.
- Sur la borne non activée : champ **Code d’activation** avec pavé numérique tactile ; le clavier et la douchette fonctionnent aussi (chiffres AZERTY sans majuscule acceptés).
- Code valable **10 minutes**, à **usage unique**, un seul code en cours par compte, annulable. Seule son empreinte est conservée ; tentatives limitées (10 par poste et 60 au total par tranche de 10 minutes). Activation et création du code inscrites au journal (migration `0015_kiosk_codes.sql`).

## v1.16.0 · Réinitialiser les données

- Nouvelle page **Administration → Réinitialiser** (administrateurs) : vider les statistiques, les fiches d’appel, les passages des élèves, les alertes et le journal, **en totalité ou sur une période**. Le nombre d’éléments concernés s’affiche avant validation ; confirmation en tapant `VIDER` ; lien vers la sauvegarde conseillée.
- Les comptes, les élèves, les classes, le planning et les réglages ne sont jamais supprimés. Une ligne « Réinitialisation des données » est toujours conservée au journal.

## v1.15.0 · Tableau de bord en direct, alertes et arrivée manuelle

- **En direct** (nouvelle page d’accueil de la gestion pour les droits Présences) : élèves présents et jauge des places, état de la borne, passages du jour, créneau en cours et suivant, dernières arrivées, départs dans les 15 minutes, classes présentes, planning du jour et alertes. Actualisé toutes les 10 secondes.
- **Alertes** : cloche dans l’en-tête avec compteur (élève exclu qui tente d’entrer, CDI presque plein à 90 %, CDI complet). Alertes du navigateur en option. Conservées 48 heures (migration `0013_kiosk_events.sql`).
- **Motif de présence** : colonne « Motif » dans la liste des présents (travail personnel, lecture, recherche documentaire, ordinateur, devoir, orientation, envoyé par un professeur, permanence ou motif libre), modifiable d’un clic et proposé lors d’une arrivée manuelle. Supprimé avec le passage lors de la purge (migration `0014_visit_reason.sql`).
- **Ajouter un élève** depuis la gestion (Présences et En direct) : recherche par nom, prénom ou classe, deuxième heure possible. Fonctionne hors horaires et pendant un créneau fermé aux élèves ; refusé pour un élève exclu ou si le CDI est complet. Droit « Arrivées ».

## v1.14.0 · Accès des élèves pendant un créneau

- Chaque créneau du planning indique s’il accepte les élèves au CDI. Case décochée : la borne refuse les entrées pendant ce créneau (« Le CDI accueille une séance… »), les sorties restent possibles. Une fermeture exceptionnelle refuse toujours.
- Le planning signale ces créneaux (« Borne fermée aux élèves »), comme l’écran public et la frise du jour de la borne.
- Migration `0012_planning_students.sql` : les créneaux existants acceptent les élèves, sauf les fermetures. Les anciennes sauvegardes se restaurent avec la même règle.

## v1.13.3 · Saisie toujours prête sur la borne

- Carte refusée : le champ se vide aussitôt et la même carte peut être rescannée.
- Le champ de saisie est sélectionné automatiquement à l’ouverture, au retour sur la page et après un toucher hors bouton : plus besoin de cliquer avant de scanner.

## v1.13.2 · Borne fermée

- CDI fermé : la borne reste sur l’écran de repos (horloge, « CDI fermé » et motif), sans annonce, règles ni « Touche l’écran ». Un scan de sortie reste possible.
- Annonces longues : l’icône reste collée au texte, la taille s’adapte et les points de défilement passent sous le texte.

## v1.13.1 · Annonces plus visibles, écran de repos stable

- Annonces centrées, plus grandes, sur fond de couleur franche (texte blanc).
- Plus de clignotement : la bulle d’annonce et l’écran de repos ne sont redessinés que lorsque leur contenu change.

## v1.13.0 · Affichage de la borne

Nouveau bloc **Affichage de la borne** dans *Réglages et horaires* (droit « Réglages ») :

- **Places libres en grand** avec jauge (vert, orange, rouge selon le remplissage) quand une capacité est indiquée.
- **Confirmation plein écran** après chaque passage (« Bienvenue Lina M. », heure de fin, « Au revoir »), durée réglable de 2 à 10 secondes ; un toucher la ferme.
- **Annonces** : six au maximum, en couleur (information, bonne nouvelle, attention, important, événement), affichées à tour de rôle.
- **Planning du jour** : frise ouvert / réservé / fermé, repère de l’heure et créneau en cours ou à venir (sans nom de classe).
- **Règles du CDI** : six au maximum, sous la borne et sur l’écran de repos.
- **Écran de repos** réglable (30 s à 10 min) : grande horloge, état du CDI, annonce et règles ; un toucher ou un scan réveille la borne.
- **Animation de lecture** quand la douchette tape un code.
- **Thème de la borne** : clair, sombre, ou sombre entre deux heures.

Migration `0011_kiosk_display.sql` (réglages visuels, non inclus dans les sauvegardes).

## v1.12.1 · Jours purgés avant la v1.12

- L’affluence jour × heure affiche aussi les jours purgés avant la v1.12 (par exemple un dimanche) avec leur total dans une colonne « Sans heure » : plus aucun jour ne disparaît du tableau ni du PDF.
- Le détail par classe indique le nombre de passages dont la classe n’a pas été conservée.
- Borne adaptée au tactile : champ, noms et boutons plus grands (cibles de 72 px et plus), deux colonnes de résultats sur grand écran. Le bouton « Installer la borne » est retiré (installation par le menu du navigateur).
- Cartes codes-barres : de nouveau trois par ligne à l’impression, code-barres sur toute la largeur de la carte.

## v1.12.0 · Statistiques complètes et graphiques, borne repensée

**Statistiques**

- **Correctif** : l’affluence jour × heure et le détail (classes, durées, types de venue) ne gardaient que les passages non purgés — avec la purge en fin de journée, seul le jour courant apparaissait (par exemple le lundi sans le dimanche). La purge archive désormais ces répartitions en compteurs anonymes par jour (migration `0010_archived_breakdown.sql`). Les jours purgés avant la mise à jour restent dans les totaux seulement.
- Tableau de bord avec graphiques et infobulles : évolution (jour, semaine, mois), moyenne par jour de la semaine, arrivées par heure, affluence avec totaux, passages et taux de venue par niveau, classes les plus présentes, assiduité, type de venue, durée de présence.
- Nouveaux indicateurs : taux de fréquentation (élèves venus / inscrits), classes venues, jour le plus fréquenté, heure de pointe.
- Rapport PDF refait : synthèse, moments de fréquentation, publics et modalités, puis **toutes les classes** sur autant de pages que nécessaire (plus de troncature). CSV enrichi (mois, jours de la semaine, niveaux, heures).
- Les sauvegardes et la reprise incluent les répartitions archivées.

**Borne**

- Douchettes : lecture fiable même en QWERTY sur un poste AZERTY, avec préfixe `]C0` ou majuscules verrouillées (Node et PHP).
- Cartes imprimées deux par ligne avec des barres plus larges.
- Recherche par nom : dès 2 lettres, résultats classés par pertinence, mots dans n’importe quel ordre, classe possible (« lina 2nde3 »), suggestions en cas de faute de frappe.
- Interface plus sobre et plus compacte. Retrait de la caméra, du bouton plein écran et du lien « Protection des données » (déjà sur l’ENT).

**Interface**

- Navigation sans rechargement dans l’espace de gestion, barre de progression et écran de chargement affichés seulement si l’attente dépasse 300 ms.

**Distribution**

- L’image Docker est désormais publiée dans l’organisation : `ghcr.io/ticeconnect-dev/ticecdi`. Dans la stack Portainer, remplacez `image: ghcr.io/xeros59/gestion-cdi:latest` par `image: ghcr.io/ticeconnect-dev/ticecdi:latest` en gardant le même nom de stack (le volume `cdi_data` est conservé).

## v1.11.0 · Statistiques détaillées, borne épurée

**Statistiques**

- Plus aucun masquage : toutes les valeurs s’affichent, même sous 5 (détail quotidien, affluence jour × heure).
- Nouveaux indicateurs : élèves différents, moyenne par jour d’ouverture, heures cumulées, pic de présence simultanée, part des venues avec la classe ou un groupe, sorties avant l’échéance, évolution par rapport à la période précédente, journée la plus chargée, passages par élève.
- Nouvelles répartitions : fréquentation par classe (élèves venus, effectif, taux de venue, passages par élève), durée de présence, assiduité des élèves, type de venue.
- Raccourcis « Ce trimestre » et « Année scolaire » ; regroupement par semaine au-delà de deux mois.
- Rapport PDF sur trois pages (synthèse, affluence, détail) et CSV complet.

**Borne**

- Les boutons Entrée et Sortie ont disparu : la carte bascule seule entre entrée et sortie, et le nom se touche dans la liste (bouton « Sortir » par nom).

**Interface**

- Logo TiceCDI légèrement réduit dans l’en-tête.

## v1.10.0 · Exports séparés des sauvegardes et droits encore plus fins

- **L’ancien droit « Exporter » est découpé** : chaque rubrique a sa case « Exporter » dans le tableau des droits (PDF du planning, CSV des fiches d’appel, rapport PDF/CSV des statistiques, export d’un dossier individuel). Un compte peut donc exporter le planning en PDF **sans aucun accès aux sauvegardes**.
- Les sauvegardes ont leurs propres droits : « Créer et télécharger les sauvegardes chiffrées » et « Restaurer une sauvegarde ».
- **Dossiers individuels** en trois niveaux : consulter, rectifier (gérer) et effacer sur demande validée (case séparée), plus l’export.
- **Comptes du personnel** : nouveau niveau « Consulter » (liste des comptes et de leurs accès en lecture seule).
- L’impression des cartes codes-barres ne dépend plus que du droit « Imprimer les cartes ».
- La case « Exporter » se grise tant que la rubrique est sur « Aucun ». Nouveau modèle « Référent données » ; les modèles Enseignant, Direction et Équipe CDI incluent les exports utiles.
- Le serveur vérifie chaque export séparément (Node et PHP) ; contrôle de syntaxe des scripts du navigateur ajouté aux tests.

La migration `0009_finer_rights.sql` s’applique seule : un compte qui avait « Exporter » reçoit tous les nouveaux droits d’export et les sauvegardes, un compte qui traitait les dossiers garde consulter, rectifier et effacer. Rien ne change pour les utilisateurs existants.

## v1.9.0 · Thème clair par défaut et droits de consultation

- Le thème clair s’affiche par défaut ; le thème sombre ne s’active que sur demande (choix mémorisé par navigateur).
- **Droits plus fins** : chaque rubrique se règle sur Aucun, Consulter ou Gérer (planning, fiches d’appel, exclusions, élèves, classes, groupes, réglages et horaires). Les actions sensibles restent des cases séparées.
- Nouveaux droits de consultation : `planning_voir`, `seances_voir`, `exclusions_voir`, `eleves_voir`, `classes_voir`, `groupes_voir`, `reglages_voir`, ainsi que `journal` (journal des modifications sans être administrateur).
- Pages en lecture seule avec le badge « Consultation seule » : boutons de création, de modification et de glisser-déposer masqués ; le serveur refuse toute écriture (Node et PHP).
- Modèles de compte (vie scolaire, enseignant, direction, personnel du CDI) et résumé lisible des accès dans la liste des comptes.
- Les réglages et horaires peuvent être délégués à un compte non administrateur (droit « Gérer »).

Les droits existants sont conservés tels quels ; aucune migration n’est nécessaire.

## v1.8.0 · Pointage par le nom en un geste

- La borne propose directement un champ unique « Ton nom, ton prénom ou ta carte CDI » : plus besoin de cliquer sur « Pas de carte ? ».
- Les noms s’affichent pendant la frappe (3 lettres minimum) ; **toucher son nom enregistre l’entrée immédiatement**, sans bouton Entrée. Un bouton « Sortir » sur chaque nom enregistre la sortie.
- Touche Entrée du clavier : s’il ne reste qu’un nom, il est enregistré.
- **Carte scannée = enregistrement automatique** : premier passage, entrée ; passage suivant, sortie. Plus de bouton à toucher. Un double scan accidentel dans les 10 secondes est ignoré. Fonctionne avec une douchette (avec ou sans touche Entrée), le code tapé à la main et la caméra.
- Si la recherche par nom est désactivée dans **Postes de borne**, la borne revient au pointage par carte uniquement.

## v1.7.0 · Nouvelle borne, recherche par nom et suppression de classe

**Borne élèves**

- Nouvelle page plein écran, plus grande et plus lisible : horloge, état du CDI (ouvert, fermé, places libres), grand champ de saisie, gros boutons Entrée et Sortie, messages de confirmation bien visibles.
- Le code de la carte s’affiche en clair pendant la saisie (plus de points masqués).
- Plus de liens « Données personnelles » ni « Espace personnel » dans l’en-tête : la borne ne montre que le pointage. Un petit lien « Protection des données » reste en pied de page pour l’information des élèves (RGPD).
- **Recherche par nom pour les élèves sans carte** : « Pas de carte ? Cherche ton nom », 3 lettres minimum, au plus 6 résultats affichés en « Prénom N. · classe ». La sélection est valable 3 minutes sur ce seul poste ; le code de la carte n’est jamais envoyé au navigateur. Désactivable dans **Postes de borne**.

**Classes**

- Supprimer une classe qui contient des élèves propose de les déplacer vers une autre classe (fiches retirées comprises). Une classe sans élève actif se supprime directement : ses fiches retirées rejoignent la classe « Anciens élèves ».

La migration `0008_kiosk_search.sql` s’applique seule.

## v1.6.0 · Postes de borne, pleine largeur et menu regroupé

**Borne**

- Durée d’activation réglable par l’administrateur : 12 heures, 7 jours, 30 jours ou jusqu’à la fin de l’année scolaire (31 août). **Par défaut : 30 jours.**
- Renouvellement automatique (activé par défaut) : une borne utilisée régulièrement est prolongée d’elle-même et n’a plus besoin d’être réactivée.
- Nouvelle page **Postes de borne** : nom du poste à l’activation, liste des postes (activé par, date, dernière activité, navigateur et poste, validité) et révocation poste par poste.

**Interface**

- Le site occupe toute la largeur de l’écran (les pages de connexion et de borne restent centrées).
- Menu de gestion regroupé en sections repliables (Au quotidien, Élèves et classes, Borne, Administration, Mon compte), libellés raccourcis, état mémorisé. Sur téléphone, toutes les rubriques restent dans le bandeau défilant.

La migration `0007_kiosk_devices.sql` s’applique seule. Les postes déjà activés passent au renouvellement automatique dès leur prochaine utilisation.

## v1.5.0 · Connexion ENT, règles de connexion, statistiques, imports et caméra

**Connexion et sécurité** (nouvelle rubrique réservée aux administrateurs)

- Connexion par l’ENT : CAS (ENT académiques, Skolengo, Atrium…) ou OpenID Connect avec PKCE. Bouton « Se connecter avec … » sur la page de connexion. L’identifiant renvoyé par l’ENT doit correspondre à un compte TiceCDI existant ; aucun compte n’est créé automatiquement. Si le compte a la double authentification, le code est demandé au retour de l’ENT.
- Double authentification exigée au choix : facultative, obligatoire pour les administrateurs ou pour tous. Un compte concerné ne voit plus que « Sécurité du compte » tant qu’elle n’est pas activée.
- Déconnexion après inactivité (60 min par défaut, réglable, 0 pour désactiver). Les actualisations automatiques de la page Présences ne comptent pas comme activité.
- Encart d’alerte pour les administrateurs quand un compte dépasse un seuil d’échecs de connexion sur 24 h (5 par défaut).

**Statistiques**

- Moyenne des passages par jour de la semaine et carte d’affluence jour × heure (cases de moins de 5 passages masquées).
- Rapport PDF de fréquentation (synthèse, passages par jour, moyennes, affluence) pour le conseil pédagogique ou le rapport d’activité.

**Import des élèves**

- Exports Pronote reconnus, y compris la colonne « Élève » au format NOM Prénom et une ligne de titre avant l’en-tête.
- SIECLE : import direct du fichier `ElevesSansAdresses.xml` (division comme classe, élèves sortis ignorés, identifiant SIECLE conservé) ou d’un CSV avec la colonne Division. Le format reconnu est indiqué à la vérification.

**Borne et écran**

- Scan de la carte par la caméra (bouton « Scanner avec la caméra », HTTPS requis), avec le détecteur du navigateur ou un décodeur Code 128 intégré.
- L’écran de planning public affiche les places libres en temps réel (ou le nombre d’élèves présents sans capacité définie).

La migration `0006_connection_settings.sql` s’applique seule. Après la mise à jour, la déconnexion après 60 minutes d’inactivité est active : ajustez-la dans **Connexion et sécurité**.

## v1.4.0 · Double authentification, sessions, thème sombre et borne installable

**Sécurité des comptes**

- Double authentification par code à 6 chiffres (TOTP, compatible Microsoft Authenticator, Google Authenticator, FreeOTP, Aegis…). Activation par QR code généré dans le navigateur, sans service externe.
- Dix codes de secours à usage unique, à copier ou télécharger, régénérables à tout moment. Un code déjà utilisé ne peut pas être rejoué.
- Un administrateur peut réinitialiser la double authentification d’un agent qui a perdu son téléphone (ses sessions sont alors fermées).
- Nouvelle page **Sécurité du compte** pour chaque agent : sessions ouvertes (navigateur, poste, ouverture, dernière activité), fermeture d’une session ou de toutes les autres. Les administrateurs voient et ferment les sessions de tous les comptes.
- Le journal, rubrique **Sécurité des comptes**, trace les échecs de connexion et de double authentification (poste et navigateur), les connexions par code de secours, les activations, désactivations, réinitialisations et fermetures de sessions.
- Colonne « Double authentification » dans **Comptes et droits**.

**Interface**

- Thème sombre automatique (selon le système) ou au choix via le bouton lune/soleil de l’en-tête, mémorisé par navigateur. Cartes CDI et QR codes restent sur fond clair.
- Borne installable comme application (PWA) : bouton **Installer la borne**, ouverture en plein écran, écran maintenu allumé, bandeau en cas de coupure réseau, page de reconnexion automatique si le serveur redémarre et rechargement chaque nuit pour appliquer les mises à jour.
- La case « deuxième heure » de la borne n’est plus collée au champ du code-barres.

La migration `0005_account_security.sql` s’applique seule au démarrage. Aucune action n’est requise : la double authentification reste facultative.

## v1.3.0 · Affichage et sécurité

**Affichage**

- Les en-têtes des tableaux (présences, élèves, classes, exclusions, comptes, codes-barres, journal) ne sont plus collés au bord des panneaux : marges, séparation et alignement des filtres.
- Sur téléphone, le contenu ne déborde plus de l’écran : le planning et les tableaux défilent dans leur cadre.
- Sur téléphone, le menu de gestion devient un bandeau horizontal défilant et l’en-tête n’affiche plus que des icônes (libellés conservés pour les lecteurs d’écran).
- La barre latérale défile seule lorsqu’elle dépasse la hauteur de l’écran.
- La barre d’outils du planning passe à la ligne par groupes de boutons.
- La colonne « Code CDI », toujours vide dans l’annuaire des élèves, est retirée : les codes restent réservés à la planche des codes-barres.

**Sécurité**

- Mots de passe hachés en PBKDF2-SHA256 à 600 000 itérations. Les anciennes empreintes sont converties automatiquement à la connexion suivante, sans action des utilisateurs.
- En-têtes de sécurité sur toutes les réponses : `X-Frame-Options`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Robots-Tag`, CSP stricte pour l’API et `Strict-Transport-Security` en HTTPS.
- Méthodes HTTP limitées à GET, HEAD, POST, PATCH et DELETE. Adresses trop longues refusées.
- Délais de connexion bornés sur l’édition Docker contre les connexions lentes.
- Nouvelle variable `CDI_TRUST_PROXY=1` derrière un reverse proxy de confiance : la limitation des tentatives de connexion s’applique alors à l’adresse réelle de chaque poste.
- Image Docker allégée (npm, npx, yarn et corepack retirés), code en lecture seule, `HEALTHCHECK` intégré.
- Stacks Docker durcies : système de fichiers en lecture seule, `cap_drop: ALL`, `no-new-privileges`, limites de mémoire et de processus.
- Édition PHP : `.htaccess` renforcé (pas de liste de dossiers, fichiers cachés et sensibles refusés, en-têtes de sécurité, méthodes limitées) et exemple de configuration Nginx dans le guide.

La mise à jour conserve les comptes et les données. Voir [SECURITY.md](SECURITY.md) pour la liste des protections et les recommandations de déploiement.

## v1.2.0

- Publication de TiceCDI (édition PHP et image Docker) et réglages de protection des données.
