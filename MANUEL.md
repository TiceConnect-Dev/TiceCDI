# Manuel TiceCDI

Présences, planning et fréquentation du CDI · Une application de TiceConnect

## 1. Mettre en service

Le menu de gestion est regroupé en sections (**Au quotidien**, **Élèves et classes**, **Borne**, **Administration**, **Mon compte**) que l’on replie d’un clic ; le choix est mémorisé sur le navigateur. Le site occupe toute la largeur de l’écran.

Suivez le [guide PHP](docs/INSTALLATION-PHP.md) ou le [guide Docker et Portainer](docs/INSTALLATION-PORTAINER.md). Au premier démarrage, créez un compte administrateur nominatif avec la clé d’installation générée localement. Attribuez un compte nominatif à chaque agent et les seuls droits utiles à ses missions. Avant l’ouverture, suivez la [check-list de sécurité](SECURITY.md#check-list-de-mise-en-production) : HTTPS, adresse publique dans `CDI_ORIGIN` et accès à la gestion limité au réseau de l’établissement.

Dans **Établissement et données personnelles**, renseignez l’identité et le contact de l’établissement, le contact du DPD, la finalité, la base légale, la source, les destinataires, l’hébergement, les durées et les modalités d’exercice des droits. Vérifiez les trois documents avant diffusion. La notice courte est accessible depuis la borne et la notice complète peut être téléchargée pour l’ENT. La fiche de registre est un modèle à valider et compléter localement.

Pour un traitement mis en œuvre localement dans un collège ou lycée public, le chef d’établissement assure la responsabilité du traitement local. L’établissement détermine la base légale, les habilitations, les durées et l’hébergement avec l’appui du DPD. Il documente son évaluation du besoin d’analyse d’impact en fonction de l’usage prévu et réalise l’AIPD lorsque le traitement présente un risque élevé. La fin de journée proposée par le logiciel est un **choix de configuration**. L’appel scolaire officiel suit les procédures de l’établissement.

[Éducation nationale – protection des données personnelles](https://www.education.gouv.fr/la-protection-des-donnees-personnelles-1421) · [CNIL – déterminer le besoin d’AIPD](https://www.cnil.fr/sites/cnil/files/atoms/files/infographie_aipd.pdf)

## 2. Borne et accès du personnel

L’adresse principale de TiceCDI ouvre directement la **connexion à l’espace personnel** (avec un lien vers le planning s’il est public). La borne n’y est plus proposée : elle s’ouvre par son adresse `/borne` ou son lien de borne permanent.

| Habilitation | Peut effectuer |
| --- | --- |
| Vie scolaire | Consulter les présences, selon le droit attribué. |
| Personnel du CDI | Consulter et gérer les présences et prolongations selon ses droits. |
| Activer un poste | Ouvrir une borne de pointage sur un navigateur dédié (durée fixée par l’administrateur). |
| Exporter (par rubrique) | Planning en PDF, fiches d’appel en CSV, statistiques, dossier individuel. Exige aussi de consulter la rubrique. |
| Sauvegardes | Créer et télécharger les sauvegardes chiffrées (droit distinct des exports). |
| Restaurer | Analyser et appliquer une sauvegarde ou un état de reprise. |
| Dossiers individuels | Consulter, rectifier ou effacer (droit séparé) un dossier sur demande validée. |
| Administrateur | Configurer l’établissement et les droits, accéder au journal et exécuter les opérations d’administration. |

Dans **Comptes et droits**, chaque rubrique se règle sur **Aucun**, **Consulter** ou **Gérer** : planning, fiches d’appel, exclusions, élèves, classes, groupes, réglages et horaires de la borne. « Consulter » ouvre la page en lecture seule (badge « Consultation seule », boutons de modification masqués et refusés par le serveur). Les actions sensibles (import, codes-barres, activation de borne, exports, restauration, dossiers individuels, gestion des comptes) se cochent à part, comme le journal et les statistiques. La colonne **Exporter** autorise les PDF et CSV d’une rubrique (planning, fiches d’appel, statistiques, dossiers individuels) ; elle ne donne jamais accès aux sauvegardes complètes, qui ont leurs propres cases (créer et télécharger, restaurer). Les dossiers individuels distinguent consulter, rectifier et effacer. Les **groupes de droits** donnent les mêmes accès à plusieurs comptes : choisissez un groupe dans la fiche du compte, et ses droits suivent ceux du groupe. Modifier un groupe (**Groupes de droits** → Modifier) change aussitôt les accès de tous ses membres, sans reconnexion. Cinq groupes sont fournis et modifiables : Vie scolaire, Enseignants, Direction (consultation complète), Équipe CDI, Référent données ; créez-en d’autres selon vos besoins. Supprimer un groupe ne retire rien : ses comptes gardent leurs droits, en droits personnalisés. Un agent qui gère les comptes sans être administrateur ne peut attribuer que les droits qu’il possède.

Sur le poste dédié, ouvrez **Borne → Postes de borne**, choisissez **Activer ce poste**, donnez-lui un nom (par exemple « Borne accueil ») et confirmez. La session du personnel se ferme et la borne s’ouvre.

**Borne verrouillée (mode kiosque, sans accès à la barre d’adresse)** : depuis n’importe quel ordinateur ou téléphone, ouvrez **Borne → Postes de borne → Code d’activation**, donnez un nom au poste et générez le code. Sur la borne non activée, saisissez ces 8 chiffres au pavé tactile, au clavier ou à la douchette, puis validez. Le code est valable 10 minutes, ne sert qu’une fois et un nouveau code remplace le précédent ; **Annuler le code** le rend inutilisable. Le poste apparaît ensuite dans la liste, activé à votre nom. Le navigateur de la borne doit conserver ses cookies (pas de navigation privée ni d’effacement automatique), sinon l’activation est perdue au redémarrage : dans ce cas, utilisez plutôt un lien de borne.

**Borne qui efface ses cookies à chaque démarrage (KioskOS, navigateur kiosque)** : ouvrez **Borne → Postes de borne → Lien de borne**, donnez un nom au poste et générez le lien. Copiez l’adresse affichée (ou scannez son QR code) et indiquez-la comme page de démarrage du navigateur kiosque. La borne s’ouvre alors activée à chaque démarrage, sans code à ressaisir. Le lien n’est affiché qu’une fois, n’expire pas et reste valable jusqu’à sa révocation ; il donne accès au pointage comme une borne activée, ne le diffusez donc pas aux élèves. Lien perdu : révoquez le poste et générez-en un nouveau.

Une restauration révoque les activations en cours. Les agents chargés de la seule consultation disposent de leur propre accès dans **Présences**.

L’administrateur choisit sur la même page la **durée d’activation** (12 heures, 7 jours, 30 jours ou jusqu’au 31 août) et le **renouvellement automatique** : une borne qui sert régulièrement est alors prolongée d’elle-même et n’a plus à être réactivée ; une borne éteinte plus longtemps que la durée choisie expire. Par défaut : 30 jours, renouvelés à l’usage. La liste des postes indique qui les a activés, leur dernière activité et leur validité ; **Révoquer** désactive un seul poste, **Révoquer tous les postes** les désactive tous.

Sur la borne, l’élève tape son nom ou son prénom dans le champ unique : dès 2 lettres, les élèves correspondants s’affichent (prénom, initiale du nom et classe, 6 au plus), les plus proches en premier. Les mots se tapent dans n’importe quel ordre (« martin lina »), un mot peut désigner la classe (« lina 2nde3 ») et, si rien ne correspond exactement, la borne propose les noms proches (une ou deux fautes de frappe). Comme pour la carte, **choisir son nom une deuxième fois enregistre la sortie** d’un élève déjà présent. Sur un écran tactile (réglage **Écran tactile**), toucher son nom enregistre l’entrée (ou la sortie s’il est déjà là) ; le bouton **Sortir** à côté du nom enregistre la sortie. Sans écran tactile (réglage par défaut depuis la v1.21), l’élève choisit son nom avec les flèches **↑ ↓** puis **Entrée** : l’entrée est enregistrée, ou la sortie s’il est déjà présent ; **Échap** efface la saisie et la touche **+** choisit la deuxième heure. Avec une carte CDI, l’élève la scanne (douchette Code 128 en mode clavier, ou code tapé) : il est **enregistré automatiquement**, en entrée au premier passage et en sortie au suivant. Un double scan dans les 10 secondes est ignoré. La borne affiche l’état du CDI (ouvert, fermé, places libres), efface la saisie après chaque pointage et ne montre ni annuaire ni liste des présents. Elle ne contient aucun lien vers l’espace du personnel ni vers la notice (accessible depuis l’ENT et la page d’accueil). La recherche par nom se désactive dans **Postes de borne** (la borne n’accepte alors que les cartes).

### En direct, alertes et arrivée manuelle

La page **En direct** résume la situation du CDI (présents, places, état de la borne, arrivées et départs proches, classes, planning du jour, alertes) et s’actualise seule. Son **planning du jour** indique l’état actuel pour les élèves (ouvert, créneau en cours, fermé) et jusqu’à quand, une frise graduée heure par heure avec l’heure actuelle, puis chaque créneau avec son statut (terminé, en cours avec le temps restant, à venir) ; les boutons **Planning de la semaine** et **Créneau** ouvrent le planning. Dans **Présences**, la colonne **Motif** indique pourquoi l’élève est au CDI (cliquez pour le choisir ou le modifier). La cloche de l’en-tête signale un élève exclu qui tente d’entrer, un CDI presque plein ou complet ; **Alertes du navigateur** affiche aussi une notification système. **Ajouter un élève** (Présences ou En direct) enregistre, avec un motif facultatif, l’arrivée d’un élève sans carte, même hors horaires, sauf s’il est exclu ou si le CDI est complet.

### Accès des élèves pendant un créneau

Dans le planning, chaque créneau porte la case **Accepter les élèves au CDI pendant ce créneau**. Décochée, la borne refuse les entrées pendant la plage (les sorties restent possibles) et le créneau affiche « Borne fermée aux élèves ». Une fermeture exceptionnelle refuse toujours les élèves. L’arrivée groupée d’une classe par le personnel reste possible.

### Affichage de la borne

Dans **Réglages et horaires → Affichage de la borne** : places libres en grand (avec une capacité renseignée), planning du jour, animation de lecture, durée de la confirmation plein écran, annonces en couleur (six au maximum, à tour de rôle), règles du CDI (une par ligne), écran de repos (délai de 30 secondes à 10 minutes), **écran tactile** (décoché par défaut : ni pavé numérique ni « touche l’écran », la borne se pilote à la douchette et au clavier), thème (clair, sombre ou sombre entre deux heures) et **couleur de la borne** : une couleur simple ou une journée de campagne (Octobre rose, Non au harcèlement, Parcours du cœur, Sidaction, Mars bleu, Pièces jaunes…), dont le nom s’affiche alors en haut de la borne et sur l’écran de repos ; le thème sombre en garde une teinte. Les changements s’appliquent sur la borne en quelques secondes, sans la recharger.

### Installer la borne comme application

En HTTPS, la borne peut être installée comme une application : après l’activation du poste, utilisez le menu du navigateur **Installer l’application** (Chrome, Edge). Elle s’ouvre alors en plein écran sur la page de pointage, garde l’écran allumé et affiche un bandeau si le réseau tombe. Si le serveur redémarre, une page **Connexion au serveur perdue** s’affiche et la borne revient seule dès que le service répond. Elle se recharge chaque nuit vers 4 h pour appliquer les mises à jour.

### Douchette et cartes

La borne accepte une douchette Code 128 en mode clavier, même réglée en QWERTY sur un poste AZERTY (chiffres tapés « & é " ' ( … ») et même avec un préfixe d’identification (`]C0`) ou le verrouillage majuscule. **Codes-barres** produit un PDF à l’échelle exacte pour des planches d’étiquettes autocollantes : Avery L7159 (3 × 8, 63,5 × 33,9 mm), L7160, L7161, L7162, L7163, L7165, L7173, L7651, Avery 3474, cartes 85 × 54 mm (papier cartonné), feuille A4 à découper ou **gabarit personnalisé** (colonnes, lignes, dimensions, écarts et marges en millimètres). Cochez les personnes à imprimer (ou toute la classe), choisissez le nombre d’exemplaires et, pour une planche déjà entamée, cliquez dans l’aperçu la première case libre. Le contenu se règle (classe ou discipline, code en clair, contour de découpe, titre des cartes) et un **réglage fin** corrige le décalage de l’imprimante, gardé sur le navigateur. Imprimez le PDF en **taille réelle (100 %)**, sans « ajuster à la page ». Un avertissement s’affiche si les barres deviennent trop fines pour une douchette (petites étiquettes).

### Sécurité du compte

Chaque agent dispose de la rubrique **Sécurité du compte** :

1. **Activer la double authentification** : saisissez votre mot de passe, scannez le QR code avec une application d’authentification (Microsoft Authenticator, Google Authenticator, FreeOTP, Aegis…) puis entrez le code à 6 chiffres affiché.
2. **Conservez les dix codes de secours** (copie ou téléchargement). Chacun ne sert qu’une fois et remplace le téléphone en cas de perte. **Nouveaux codes de secours** invalide les anciens.
3. À la connexion suivante, TiceCDI demande le code de l’application après le mot de passe. Un code de secours s’écrit sous la forme `xxxx-xxxx`.
4. **Mes sessions ouvertes** liste les navigateurs connectés à votre compte : fermez une session inconnue ou **Fermez les autres sessions**.

Un administrateur voit les sessions de tous les comptes et peut les fermer. Si un agent perd son téléphone et ses codes, l’administrateur choisit **Réinitialiser la 2FA** dans **Comptes et droits** : l’agent se reconnecte avec son mot de passe puis réactive la double authentification.

### Connexion et sécurité (administrateurs)

- **Double authentification** : facultative, obligatoire pour les administrateurs ou pour tous. Un compte concerné qui ne l’a pas encore ne voit que **Sécurité du compte** jusqu’à son activation.
- **Déconnexion après inactivité** : 60 minutes par défaut (0 pour désactiver). Une page laissée ouverte qui s’actualise seule ne prolonge pas la session.
- **Seuil d’alerte** : au-delà de ce nombre d’échecs de connexion en 24 heures pour un même compte, un encart prévient les administrateurs.
- **Connexion par l’ENT** : choisissez CAS (adresse du serveur CAS, par exemple `https://cas.ent.exemple.fr/cas`) ou OpenID Connect (émetteur, identifiant et secret client, champ portant l’identifiant). Déclarez auprès de l’ENT l’**adresse de retour** affichée sur la page comme URL du connecteur (ENT Hauts-de-France et autres ENT Edifice : connecteur CAS, type « Défaut » ; la tuile ouvre alors TiceCDI déjà connecté), puis utilisez **Tester les réglages enregistrés**. En cas d’échec, le journal (Sécurité des comptes) indique la raison et le code renvoyé par l’ENT. L’identifiant de l’ENT doit être identique à l’identifiant du compte TiceCDI : créez les comptes avec les identifiants ENT du personnel.

Le bouton lune/soleil de l’en-tête bascule entre thème clair et sombre. Sans choix, TiceCDI suit le réglage du système.

## 3. Présences, planning et appel interne

Un pointage à 8 h 30 expire à 9 h. L’option deuxième heure, si l’établissement l’autorise, ou la prolongation d’un créneau par le personnel, porte cette échéance à 10 h. La liste des présents se recalcule côté serveur. Dans le dossier individuel, **Créneau expiré** désigne une échéance atteinte. **Sortie enregistrée** désigne une action de sortie.

Dans **Présences → Arrivée groupée**, sélectionnez une classe ou un groupe et décochez les élèves absents. La fiche d’appel sert à la gestion interne du CDI. Le personnel peut rectifier le statut, fermer une séance ou garder certains élèves au CDI. L’impression des cartes et l’export de l’appel exigent l’habilitation d’export.

Dans **Planning du CDI**, configurez les horaires et ajoutez une réservation, un cours ou une fermeture. Cliquez dans une plage libre de la grille pour créer un créneau à cette heure, faites glisser un créneau pour le déplacer, ou étirez son bord inférieur pour changer l’heure de fin ; le formulaire (ouvert au clic ou au clavier) propose aussi des durées rapides (30 min, 55 min, 1 h, 90 min, 2 h), signale une plage déjà occupée et permet de **dupliquer** le créneau. Les heures hors ouverture sont hachurées. À la création, **Répétition** crée la même séance chaque semaine ou toutes les deux semaines jusqu’à une date (un an et 60 créneaux au plus) ; les semaines déjà occupées sont ignorées et signalées. Un créneau répété porte une petite flèche circulaire : en le modifiant ou en le supprimant, choisissez **ce créneau seulement** ou **ce créneau et les suivants de la série**. Un agent habilité peut exporter le PDF du jour ou de la semaine. Les horaires ouverts, fermés et réservés sont également présentés dans **Version tableau du planning**. Pour activer l’écran sans connexion, utilisez le réglage de confidentialité. Le public reçoit uniquement les horaires et ces statuts. Les titres, affectations, notes et jauges sont réservés aux vues habilitées.

La borne, les formulaires et le planning proposent des libellés explicites, un focus visible, des commandes au clavier et des états exprimés en texte. Toute déclaration de conformité RGAA repose sur une évaluation effective de l’instance. [Évaluer et déclarer l’accessibilité](https://accessibilite.numerique.gouv.fr/obligations/evaluation-conformite/)

## 4. Import et droits individuels

### Profs et personnels

**Élèves et classes → Profs et personnels** regroupe les fiches des **professeurs** (avec leur discipline et leurs classes) et des **personnels** (avec leur fonction : CPE, AED, AESH, direction…). Chaque fiche reçoit une carte CDI, imprimable dans **Codes-barres** (classes « Professeurs » et « Personnels »). Les adultes pointent à la borne comme les élèves, par carte ou par nom, **sans prendre de place** sur la jauge, et ne sont jamais concernés par le passage d’année.

**Importer** (page unique pour les élèves, les profs et les personnels) accepte l’export **STS-Web** (XML de l’emploi du temps : profs avec discipline et classes, personnels avec fonction), l’export **Pronote des services** (voir plus bas) ou un CSV avec `Nom`, `Prénom` et, au choix, `Discipline` ou `Fonction`, `Classes` (séparées par des virgules) et `Identifiant`. Le fichier est lu dans le navigateur : seuls ces champs sont envoyés. Un réimport met à jour les fiches retrouvées par identifiant ou par nom (dans un sens ou dans l’autre) ; les classes inconnues sont ignorées et signalées.

Dans une **fiche d’appel**, la rubrique **Prof ou personnel qui accompagne** propose d’abord les profs de la classe (ou du groupe), puis tous les adultes par recherche. Les accompagnateurs sont comptés présents au CDI (sans place) et le premier devient l’accompagnateur principal dans les statistiques. Ils se corrigent ensuite avec **Modifier** sur la fiche.

**Supprimer une classe** : si elle contient des élèves, choisissez la classe qui les accueillera (les fiches retirées suivent). Une classe sans élève actif se supprime directement et ses fiches retirées sont rangées dans « Anciens élèves ».

### Sélection multiple et corbeille

Les listes **Élèves**, **Profs et personnels**, **Classes** et **Groupes** ont une case par ligne : **Maj + clic** coche une plage, la case d’en-tête coche toute la liste affichée (après recherche ou filtre). Une barre propose alors les actions groupées : changer de classe, retirer de la borne, réactiver ou **supprimer** pour les fiches ; activer, archiver ou supprimer pour les groupes ; supprimer pour les classes (avec la classe qui accueille leurs élèves).

Une fiche ou un groupe supprimé va dans la **Corbeille** (Élèves et classes → Corbeille) : il y reste **30 jours**, restaurable en un clic, puis disparaît définitivement lors d’une purge automatique. Une suppression définitive (immédiate depuis la corbeille, ou au bout des 30 jours) retire la fiche comme un effacement : ses passages ne restent que dans les statistiques, en compteurs anonymes ; elle ne vide pas les sauvegardes. « Retirer de la borne » reste distinct : la fiche retirée est gardée sans limite dans « Fiches retirées ». Un nouvel import qui contient une fiche de la corbeille la restaure.

### Groupes et profs des groupes

Un groupe hors classe réunit des élèves de plusieurs classes et, depuis la v1.21, ses **profs et personnels**. Ils sont proposés en premier comme accompagnateurs quand le groupe vient au CDI. La colonne « Profs et personnels » de la liste les rappelle. Les groupes et leurs profs s’importent aussi depuis Pronote.

### Importer depuis Pronote (élèves, groupes, profs des groupes)

Le choix **Élèves**, **Professeurs**, **Personnels** ou **Services Pronote** est reconnu automatiquement d’après le fichier et peut être corrigé. Chaque import se **vérifie** (résumé des ajouts, mises à jour, classes et groupes) avant d’être appliqué.

- **Élèves et groupes** : dans le client Pronote, *Imports/Exports → TXT/CSV/XML → Exporter un fichier texte*, type **Élèves**, avec au moins Nom, Prénom, Classes, **Groupes** et Ident (séparateur point-virgule ; renommez `.txt` en `.csv` si besoin). TiceCDI ne lit que ces colonnes : adresses, responsables, mots de passe ENT ou données de santé de l’export restent sur le poste. Les élèves sans classe ou sortis de l’établissement (date de sortie passée) sont ignorés. Les groupes cochés sont créés s’ils manquent et reprennent exactement les élèves du fichier ; les profs rattachés aux groupes sont conservés. L’option **Retirer de la borne les élèves absents du fichier** sert avec un export complet (rentrée, départs).
- **Profs des groupes** : même menu, type **Services**. Chaque prof est rattaché à ses groupes (créés s’ils manquent), sa discipline et ses classes sont complétées. Un nom écrit tout en capitales (« M. GROSSE YOANN ») est découpé au dernier mot ; une fiche existante (import STS-Web, ajout manuel) est retrouvée quel que soit l’ordre nom-prénom. Décochez **Créer les fiches des profs absents** pour ne mettre à jour que les profs déjà présents.
- **Journal des imports** : sous l’assistant, **Derniers imports** liste chaque import (date, auteur, résultat). **Le dernier import s’annule pendant 30 jours** : les fiches et groupes qu’il a créés vont dans la corbeille, les fiches et groupes modifiés retrouvent leur état d’avant (noms, classes, groupes, profs des groupes, élèves retirés). Au-delà de 30 jours, l’état d’avant import est effacé ; seul le résumé reste, avec la durée du journal.

**Pronote (liste simple)** : un CSV avec les colonnes Nom, Prénom et Classe, ou Élève au format NOM Prénom, reste accepté. **SIECLE** : importez directement `ElevesSansAdresses.xml` depuis l’export « Base élèves » ; la division devient la classe, les élèves sortis sont ignorés et l’identifiant SIECLE permet de suivre un élève qui change de classe à la rentrée. Le fichier XML est lu dans le navigateur : seuls le nom, le prénom, la classe et l’identifiant sont envoyés au serveur.

Préparez un CSV avec `Nom`, `Prénom`, `Classe` et, si nécessaire, `Identifiant interne` stable pour les homonymes et les réimports. Le navigateur extrait ces champs, ignore les autres colonnes et transmet les seules valeurs retenues. Le serveur ne reçoit pas le fichier brut. Pour un passage d’année, l’identifiant interne doit être renseigné de manière stable. Conservez les documents d’origine selon les règles de votre établissement.

Dans **Dossiers individuels**, recherchez l’élève puis ouvrez son dossier. La vue distingue l’annuaire, les passages conservés, les appels internes, les exclusions et les éventuelles archives. Rectifiez les données d’identité ou utilisez l’export ciblé selon vos droits. L’effacement demande une confirmation explicite. Il supprime les données nominatives associées, invalide les anciennes copies locales de sauvegarde et enregistre un identifiant technique dans l’état de reprise pour empêcher une réapparition. Les agrégats de fréquentation sont conservés.

## 5. Purge, statistiques et journal

### Réinitialiser les données

**Administration → Réinitialiser** (administrateurs) vide au choix les statistiques, les fiches d’appel, les passages des élèves, les alertes et le journal, en totalité ou sur une période (du… au…). Le nombre d’éléments concernés s’affiche avant validation et il faut taper `VIDER`. Téléchargez d’abord une sauvegarde : c’est le seul moyen de revenir en arrière. Comptes, élèves, classes, planning et réglages ne sont jamais touchés, et l’opération reste tracée au journal.

L’**analyse détaillée**, sous les statistiques, croise les passages par **public** (élèves, profs, personnels), **type de venue**, **niveau**, **classe**, **prof qui amène la classe**, **discipline ou fonction**, **motif**, **jour**, **heure d’arrivée** (plage « à partir de… avant… ») et **durée de présence**. Elle donne la durée moyenne et médiane, les heures cumulées, la part restée plus d’une heure, l’affluence et la durée moyenne selon l’heure d’arrivée, et s’exporte en CSV ; le **rapport PDF** reprend cette analyse avec les filtres choisis. Après la purge, ces passages restent disponibles en compteurs anonymes croisés par jour (le nom du prof accompagnateur y est conservé pour le bilan d’activité).

Les **Statistiques** affichent toutes les valeurs, même les plus petites : passages, élèves différents, moyenne par jour d’ouverture, durée moyenne, heures cumulées, pic de présence simultanée, part des venues avec la classe ou un groupe, sorties avant l’échéance, évolution par rapport à la période précédente et journée la plus chargée. S’y ajoutent le taux de fréquentation (élèves venus / élèves inscrits), le nombre de classes venues, le jour le plus fréquenté et l’heure de pointe. Les graphiques sont regroupés en quatre parties : **Évolution** (passages par jour ou par semaine, par mois), **Moments de fréquentation** (moyenne par jour de la semaine, arrivées par heure, affluence jour × heure avec totaux), **Publics** (passages et taux de venue par niveau, classes les plus présentes, assiduité) et **Modalités de venue** (type de venue, durée de présence), puis le détail de toutes les classes. Le niveau (6e … Terminale, BTS, CAP…) est déduit du nom de la classe. Depuis la v1.12, la purge conserve aussi ces répartitions en compteurs anonymes par jour (heure d’arrivée, durée, type de venue, classe) : l’affluence et le détail restent complets après la purge de fin de journée. Seuls l’assiduité et le nombre exact d’élèves différents demandent les passages nominatifs ; pour les jours archivés, le nombre d’élèves est un minimum (« ≥ »). **Rapport PDF** (synthèse, moments, publics, puis toutes les classes sans troncature) et **Exporter en CSV** reprennent l’ensemble.

Le réglage **0 jour supplémentaire** conserve les passages jusqu’à la fin de leur journée (heure de Paris). Un créneau encore actif est conservé jusqu’à son échéance. Les fiches d’appel, les archives nominatives des années closes et les exclusions échues suivent aussi la purge configurée. L’annuaire des élèves en activité sert aux pointages et se gère séparément.

La tâche enregistre les totaux journaliers et les répartitions agrégées (heure, durée, type de venue, classe) avant de retirer le nominatif. Les statistiques ne présentent aucun classement nominatif d’élèves ; le détail par classe et les petits effectifs sont affichés, l’accès est donc réservé aux comptes disposant du droit « Statistiques ». Pensez-y en attribuant ce droit.

Sous Docker la tâche tourne au démarrage puis toutes les minutes. Sous PHP programmez [la tâche CLI](docs/INSTALLATION-PHP.md#programmer-la-purge). Le tableau de bord affiche le dernier succès. Le journal consigne les changements de droits, les échecs de connexion et les opérations de double authentification (rubrique **Sécurité des comptes**), les opérations d’export, les restaurations et les effacements, avec une durée dédiée. Réservez les champs libres du planning et le message de la borne aux informations de service.

## 6. Sauvegardes et restauration

Dans **Sauvegarde et restauration**, créez une sauvegarde chiffrée avec une phrase secrète et conservez-la séparément dans les outils internes autorisés. Les archives locales sont limitées en nombre et expirent selon les réglages lorsque la purge est active. L’export et la restauration sont des habilitations distinctes. Les comptes et les réglages de confidentialité sont gérés sur l’instance d’accueil.

Pour restaurer, sélectionnez le fichier et analysez-le avant confirmation. Avant de rendre la restauration visible, l’application réapplique les purges et les effacements connus, et conserve les événements d’administration encore valides. Une sauvegarde historique JSON en clair peut être reprise. Protégez-la comme toute copie nominative.

Après un effacement validé et avant toute sauvegarde d’infrastructure, utilisez **Exporter l’état de reprise**. Conservez ce petit fichier chiffré, mis à jour, séparément du stockage de l’application. En cas de perte du volume, préparez le serveur hors accès usagers, saisissez les durées validées, importez l’état de reprise le plus récent avec **Importer l’état de reprise**, puis restaurez la sauvegarde. Si l’état à jour a été perdu, l’établissement doit reconstituer les demandes validées avant de rouvrir. Un ancien fichier ne contient que les décisions connues à sa date.

## 7. Mettre à jour une installation existante

Faites une sauvegarde hors accès usagers. Gardez le dossier de données PHP, le chemin d’installation, les variables et la même stack Docker avec le volume `cdi_data`. La migration ajoute les nouveaux réglages et préserve les passages existants tant que les durées ne sont pas validées. Elle retire des entrées de journal anciennes les noms recopiés lors de corrections d’appel ou de prolongations. Vérifiez ensuite les comptes, nommez les agents autorisés à activer la borne et validez la purge. Le planning sans connexion est fermé par défaut.

Si vous restaurez directement un volume ou un dossier SQLite (au lieu de la restauration dans TiceCDI), gardez l’instance hors accès usagers et importez l’état de reprise courant avant de rouvrir. La rotation gérée par TiceCDI concerne ses copies locales. Les autres sauvegardes et leurs durées relèvent de l’établissement.
