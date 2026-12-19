# PartyParty

Jeux de soirée pour 2 à 12 joueurs selon le jeu. **Le Village** accueille 5 à 12 joueurs. **Chrono Folie** et **Codes Secrets** acceptent 4 à 12 joueurs. **Carton Rouge** et **Le Menteur** acceptent 2 à 8 joueurs. **L’Imposteur**, **Qui a écrit ça ?** et **Téléphone Cassé** demandent 3 à 8 joueurs.

## Installation

Installer Node.js 24 avec npm, extraire le ZIP et ouvrir un terminal dans le dossier contenant package.json. Installer une fois avec `npm ci`. Puis lancer à chaque soirée avec une seule commande.

```sh
npm run dev
```

Sous PowerShell, utiliser npm.cmd à la place de npm si les scripts sont bloqués. Vite compile le client au démarrage. Express et Socket.io partagent ensuite le port 3001. Attendre les adresses dans le terminal. Arrêt avec Ctrl+C. Ce serveur de développement est destiné à un réseau privé de confiance. Ne pas l’exposer à Internet. Les salles restent en mémoire jusqu’à l’arrêt du serveur.

## Essai à la maison

1. Relier le PC et les téléphones au même réseau Wi-Fi. Brancher la TV en HDMI ou partager l’écran du PC. Ouvrir http://localhost:3001 et cliquer sur **Créer une partie**. Passer en plein écran avec F11 si souhaité.
2. Scanner le QR avec chaque téléphone ou ouvrir l’adresse affichée, par exemple http://192.168.1.42:3001/join et saisir les quatre lettres. localhost sur un téléphone désigne le téléphone lui-même.
3. Choisir un pseudo, un avatar et une couleur. Le premier arrivé reçoit la couronne. Pour simuler deux téléphones sur PC, utiliser deux profils de navigateur distincts. Deux onglets partagent le stockage et reprennent la même place.
4. Appuyer sur **Je suis prêt** sur chaque appareil. L’hôte choisit une carte et lance la partie. Les règles s’affichent 20 secondes, ou jusqu’à ce que l’hôte touche **C’est parti !**, puis le plateau compte de 3 à 1. Le bouton **?** du téléphone rouvre les règles à tout moment. Le bouton de sortie permet à l’hôte d’arrêter la partie pour tout le monde. L’hôte revient au lobby avec son téléphone. Le bouton haut-parleur du plateau coupe les sons. La vibration dépend du navigateur et peut être indisponible en HTTP ou sur iPhone.
5. En pleine manche, fermer la manette puis rouvrir l’accueil ou /join dans le même navigateur. Le code et le jeton privé sont enregistrés dans localStorage. La manette retrouve son adresse /join/ABCD, son identité, ses points et la phase en cours. L’avatar devient gris pendant l’absence. L’hôte dispose de 30 secondes après détection de la déconnexion avant la transmission du rôle. Une salle sans aucun joueur connecté expire après 15 minutes.
6. Sur un autre navigateur, saisir le code et le même pseudo, puis demander à reprendre la place. L’hôte vérifie la demande et peut la refuser ou l’accepter dans la minute. L’accord invalide l’ancien jeton. Si l’hôte est absent, attendre le transfert à un autre joueur connecté. Sans joueur habilité, aucune reprise sans jeton n’est possible.
7. Le navigateur décide de l’affichage et du libellé de l’avertissement de sortie. Tester aussi le passage en arrière-plan et le verrouillage sur l’appareil cible.

### Dépannage réseau

Dans Windows, exécuter `ipconfig` et relever l’IPv4 de la carte Wi-Fi active. Si plusieurs interfaces existent, ouvrir directement le plateau sur http://IP_DU_PC:3001 en remplaçant IP_DU_PC par cette adresse. Le QR utilisera la même adresse. Autre possibilité sous PowerShell avant le lancement, définir `$env:LAN_IP="192.168.1.42"` avec la bonne IP. La variable PORT permet de changer le port. Vérifier le pare-feu Windows pour Node.js sur le réseau privé et éviter les réseaux invités qui isolent les appareils.

## Développement

- `npm test` vérifie les trois banques, la confidentialité, les délais, les manches, les points et les salles Socket.io.
- `npm run build` vérifie TypeScript puis compile le client dans client/dist. Après compilation, npm start relance le serveur sans recompiler. Après modification du client, relancer npm run dev ou refaire npm run build puis actualiser le navigateur.
- client/main.tsx contient les deux écrans React, la reprise de session et les commandes. client/style.css associe Tailwind et styles personnalisés.
- server/index.js démarre le serveur. server/rooms.js gère les connexions, les places et les échéances. server/commands.js contrôle les droits et les transitions. server/state.js convertit une salle en données et inversement. server/store.js enregistre les salles dans Redis ou en mémoire. Les commandes cmd reçoivent un accusé de réception et state diffuse une vue adaptée à chaque connexion. Ne jamais transmettre les jetons privés aux autres joueurs.

## Téléphone Cassé

De 3 à 8 joueurs, hôte compris. Chaque personne invente sa propre phrase dans un champ vide. Le bouton **Donne-moi une idée** propose une phrase à ceux qui bloquent. Les textes sont limités à 60 caractères. Le groupe joue simultanément pendant 45 secondes pour la phrase initiale, 75 secondes pour chaque dessin et 40 secondes pour chaque description. Valider tous les téléphones accélère le passage à l’étape suivante.

La rotation fait participer chacun une fois à chaque chaîne. Dès quatre joueurs, elle évite de recevoir deux fois de suite le travail de la même personne. À trois, la contribution unique à chaque chaîne impose le même voisin. Le plateau ne reçoit aucun texte ni dessin pendant la création. Chaque manette reçoit le dernier maillon non vide et son propre brouillon.

Le composant réutilisable games/shared/Drawing.tsx enregistre des traits de couleur et d’épaisseur variables. La gomme enlève le trait touché. Annuler restaure aussi un effacement complet. Limite par dessin de 450 traits et 10 000 points. Une modification déclenche une sauvegarde au prochain intervalle de 450 ms. À expiration, le serveur conserve le dernier brouillon reçu des joueurs connectés et les contributions déjà validées. Une personne encore déconnectée sans validation laisse une étape vide. Le jeu remonte alors au dernier contenu disponible ou invite à improviser.

Pendant la révélation, toucher **Suivant** sur la manette de l’hôte pour avancer, puis comparer le début et la fin. Les autres participants peuvent envoyer une fois chaque réaction par étape. Le meilleur dessin et la meilleure trahison sont départagés par les 😂. Pour les descriptions à égalité, le jeu privilégie celle qui partage le moins de vocabulaire avec le départ. La chaîne de la soirée cumule 😂 et 🔥. Sans réaction pertinente, le prix reste non attribué.

Avant de rejouer ou de revenir au lobby, télécharger sur le grand écran les chaînes souhaitées en PNG vertical de 1 080 × 1 920 pixels. Les images sont générées dans le navigateur. Les créations restent en mémoire pendant la partie, sans galerie publique.

## Qui a écrit ça ?

De 3 à 8 joueurs, hôte compris. Le serveur choisit quatre questions sans répétition dans le thème réglé par l’hôte : Classique (60 questions), Entre potes, En famille ou Soirée (20 chacun). Les questions sont dans games/qui-a-ecrit/questions.json.

1. Chaque personne a 60 secondes pour écrire une réponse de 60 caractères maximum. Répondre sincèrement ou imiter un ami. Les avatars indiquent qui a validé. Même sans réponse, on vote à chaque devinette.
2. Le plateau affiche chaque texte dans un ordre aléatoire. Tout le monde dispose de 20 secondes pour accuser quelqu’un d’autre. Le téléphone compare un reçu personnel au numéro aléatoire de la réponse, même si deux textes sont identiques. Seule la personne concernée voit le rappel de diversion. Le serveur ne transmet pas le lien entre un texte et un joueur avant la révélation.
3. Les avatars des votants se placent sous leurs suspects, puis le plateau révèle l’auteur. Chaque bonne identification rapporte 500 points. L’auteur gagne 300 points par autre joueur qui s’est trompé. Le vote de diversion compte pour déterminer la personne la plus accusée, sans générer 300 points. Si un autre joueur arrive seul en tête, l’auteur gagne 500 points de bonus « Coup monté ». Les abstentions ne comptent pas. La quatrième manche double tous ces points.
4. Le vote pour la réponse préférée dure au maximum 60 secondes et ne modifie pas les scores. Feuilleter les propositions avec les flèches puis toucher son choix. Les réponses personnelles sont exclues. En cas d’égalité, le serveur tire au sort parmi les réponses en tête. Sans vote, le podium s’affiche directement.
5. Les titres distinguent les bonnes identifications reçues (« Le plus prévisible »), les coups montés (« Agent double ») et les bonnes identifications effectuées (« Sherlock »). L’hôte peut relancer une partie avec tous les joueurs connectés, y compris les arrivants en attente, ou retourner au lobby.

Les vibrations signalent le début de chaque vote et la révélation de sa propre réponse. Leur disponibilité dépend du téléphone et du navigateur. Les textes restent en mémoire le temps de la partie. Les réponses sont anonymes pendant la devinette, puis attribuées publiquement. Éviter les informations privées.

## L’Imposteur

Sélectionner la carte **L’Imposteur** sur le téléphone de l’hôte. Il faut 3 à 8 joueurs, hôte compris. Le plateau ne compte pas. Pour simuler trois manettes, utiliser trois profils de navigation indépendants.

Chaque partie comporte cinq manches. Le serveur mélange les 60 paires de games/imposteur/mots.json et choisit leur sens au hasard. Il évite de donner deux fois de suite le rôle au même joueur et tire au sort parmi les joueurs connectés qui l’ont eu le moins souvent.

1. Pendant huit secondes, chacun mémorise son mot. Le bouton Masquer protège des regards voisins. Les deux mots restent absents du plateau jusqu’au résultat.
2. Deux tours se déroulent dans des ordres aléatoires. À ton tour, donne un seul mot de 20 caractères maximum en 20 secondes. Un indice qui contient un des deux mots est refusé. Un tour manqué ou déconnecté est passé. À la reconnexion, le joueur retrouve son mot et la phase en cours.
3. Discuter à voix haute pendant une minute. L’hôte peut avancer au vote. Chacun a ensuite 30 secondes pour désigner une autre personne. Les votes sont dévoilés après clôture. En cas d’égalité en tête ou d’abstention générale, l’imposteur gagne.
4. Si le groupe démasque l’imposteur, il a 20 secondes et un essai pour deviner le mot commun. Les majuscules, accents et pluriels simples sont tolérés. Le plateau révèle ensuite les deux mots.
5. Chaque joueur ordinaire qui a identifié l’imposteur marque 500 points, même en cas d’égalité ou de victoire volée. Tous les joueurs ordinaires marquent 500 points supplémentaires si l’imposteur est désigné et échoue. L’imposteur marque 1 500 points s’il échappe au vote ou 1 000 s’il vole la victoire.

Les titres récompensent le nombre de victoires en tant qu’imposteur, le nombre de votes corrects et le nombre de votes reçus. Au podium, l’hôte peut rejouer avec les personnes connectées, arrivants en attente inclus, ou revenir au lobby.

Le module games/imposteur/server.js conserve les mots, les rôles, les bulletins et les délais. Chaque commande porte un identifiant d’étape pour écarter les envois tardifs. Seul le joueur démasqué reçoit la demande de deviner. Les manettes ne reçoivent pas la paire finale. Les vibrations de tour et de vote nécessitent un navigateur compatible.

## Le Menteur

Choisir **Le Menteur** puis **Lancer la partie**. Chaque partie utilise six questions différentes parmi les 101 du fichier games/le-menteur/questions.json. Chaque fiche contient une URL de vérification. Le domaine apparaît au moment de la solution.

1. Inventer une réponse de 40 caractères maximum en 60 secondes. Les différences de casse, d’accents et d’espaces sont ignorées. La solution est refusée et le joueur peut réessayer pendant le temps restant. Les bluffs identiques sont réunis.
2. Voter en 30 secondes. Tous les auteurs d’un même bluff le voient verrouillé. Sans réponse à temps, on attend la manche suivante. Si personne ne répond, la solution apparaît directement. Chaque phase de saisie se termine dès que tous les participants concernés ont validé.
3. Découvrir les pièges, puis la solution. Trouver la vérité rapporte 1 000 points. Chaque auteur gagne 500 points par personne piégée, même en cas de réponse commune. Les points sont doublés à la sixième manche.
4. Le classement de manche affiche les gains et les totaux. Le podium final classe les joueurs par total. Les titres comptent les votes piégés, sans multiplicateur. Avec deux joueurs, il y a deux places sur le podium.
5. Le bouton **Rejouer** de l’hôte relance les six manches à zéro avec tous les joueurs connectés, y compris les arrivants en attente. Il faut au moins deux personnes. **Retour au lobby** permet de choisir un autre jeu.

Le nombre de places inclut les joueurs en attente, dans la limite de huit ou de douze pour Le Village, Chrono Folie et Codes Secrets. Les places des participants restent réservées pendant la partie, même après une sortie explicite. Au lobby, le bouton de sortie libère la place. Les chronomètres continuent pendant les déconnexions. Une vibration est demandée aux changements de phase et à la révélation d’un piège subi, sous réserve de compatibilité du navigateur.

### Brancher un jeu

Créer un dossier sous games et une entrée dans games/catalog.js. Le dossier exemple illustre les deux vues statiques. Le dossier le-menteur montre le cycle complet et la séparation des données.

- Inscrire le module serveur dans server/state.js. La fonction start reçoit la liste des joueurs avec identifiant, pseudo, couleur et avatar, puis une fonction de notification. Aucun jeton de reconnexion ne lui est transmis.
- La session expose view(id) pour le plateau ou la manette, act(id, commande) pour les actions contrôlées, stop() pour libérer les minuteries et finished pour autoriser la revanche. Déclarer chaque étape minutée avec games/shared/alarm.js, puis exposer due, tick(), save() et load() : save doit contenir toutes les variables de la partie. Le test games/shared/sauvegarde.test.js le vérifie. Ajouter les commandes du futur jeu à la liste de server/commands.js. Le serveur identifie le joueur par sa connexion.
- Dans client/main.tsx, enregistrer Board et Remote et typer les données transmises pour le nouveau jeu. Le Menteur emploie un identifiant de manche pour refuser les anciennes validations. Le serveur conserve la solution, les auteurs et les votes jusqu’aux révélations. Seul client/dist est servi publiquement. Ne jamais importer les solutions dans les vues React.




## Hébergement Vercel

Le projet partyparty compile le client dans client/dist. En HTTPS, le navigateur utilise directement WebSocket sur /api/socket-io. En HTTP local, il utilise le serveur Node classique. Pour tester en famille, ouvrir la page principale sur le grand écran et scanner son QR code. La version en ligne ne demande pas le même Wi-Fi.

### Base Redis (nécessaire en ligne)

1. Dans le tableau de bord Vercel, ouvrir le projet, puis **Storage**, et ajouter une base Redis depuis la Marketplace. Choisir une région proche de celle des fonctions.
2. La relier au projet. Vérifier dans **Settings > Environment Variables** que `REDIS_URL` (ou `KV_URL`) existe. L’adresse doit commencer par `redis://` ou `rediss://`. Une URL REST en https ne convient pas.
3. Redéployer. Sans cette variable, le site fonctionne mais les journaux affichent « REDIS_URL absente » et les salles peuvent être perdues.

Chaque action recharge la salle, la modifie et l’enregistre avec un numéro de version. Deux instances peuvent donc servir la même salle et un redémarrage ne l’efface pas. Les échéances sont enregistrées avec la partie. Vercel ferme chaque connexion après 5 minutes au plus (`maxDuration`) : les appareils se reconnectent seuls, et une absence de moins de 6 secondes n’est pas signalée aux autres joueurs. Une salle sans joueur expire après 15 minutes. Après une mise à jour qui modifie les données d’un jeu, les parties déjà en cours peuvent être à relancer.

La version locale reste disponible avec npm run dev. Sans `REDIS_URL`, elle garde les salles en mémoire jusqu’à l’arrêt du serveur.

## Vitrine et catalogue

Dans `games/catalog.js`, modifier `SITE_NAME` pour renommer le site. Les packs et les fiches du catalogue regroupent les durées, les effectifs, les prix, les règles affichées (`rules`) et les aperçus (captures dans `client/public/apercus`). Le statut commercial pilote le badge, tandis que `playable` détermine les jeux accessibles en salle. Le Faussaire est une fiche provisoire sans module jouable, masquée sur le site.

Sur téléphone tactile étroit, le code ouvre la manette existante. Le lien « Découvrir le site » ouvre la vitrine. La démo du Menteur utilise quatre joueurs fictifs en local. Les pages légales sont provisoires.

## Le Village

Créer la salle et connecter au moins un téléphone. L’hôte compte comme joueur. La salle accepte jusqu’à 12 personnes, puis chaque jeu applique son propre maximum. Le QR code reste visible pendant le choix.

Sur Discord, partager uniquement l’onglet du plateau et son audio. Chaque personne ouvre la même adresse publique sur son téléphone et saisit le code. En local, utiliser le Wi-Fi et le QR code. Une adresse privée du réseau domestique ne fonctionne pas à distance.

Dans « Réglages du Village », l’hôte peut ajuster la durée des étapes de nuit (15, 20, 30, 45 ou 60 secondes), le débat (1 à 5 minutes), la narration et la visibilité des rôles pour les morts. Les voix françaises, le son et les vibrations dépendent du navigateur. La nuit assombrit la page sans changer le réglage de luminosité du téléphone.

Le serveur distribue les rôles au lancement. Les rôles spéciaux sont uniques, les places restantes reviennent aux villageois. La meute peut discuter pendant son étape. Les choix validés sont définitifs. Une absence ne déclenche aucune action automatique. Une nuit sans victime est possible. Si personne ne vote, il n’y a pas d’élimination. En cas de disparition simultanée de tous les joueurs, personne ne gagne.

Les votes de couverture ne comptent pas. Le rôle d’un mort est public. Les amoureux de camps opposés gagnent ensemble s’ils restent les deux derniers en vie. Les morts se taisent mais un hôte éliminé conserve les commandes du débat et du retour au lobby.

## Carton Rouge

De 2 à 8 joueurs, hôte compris. Pour Discord, partager uniquement le plateau. Chaque joueur ouvre le site sur son téléphone. Pour un groupe distant, utiliser la même adresse publique sur tous les appareils.

Sur la manette de l’hôte, choisir Carton Rouge et ouvrir les réglages. Le cumul est activé au départ. Les options de pioche multiple, échange au 7 et rotation au 0 sont indépendantes. Par défaut, chaque tour dure 30 secondes et la victoire se joue à 300 points.

- Rose ♥, cyan ◆, vert ▲ et jaune ●. Toute la main est visible. Toucher une carte allumée pour la poser. Une carte doit correspondre à la couleur ou à la valeur visible. Les jokers demandent une couleur.
- Après une pioche volontaire, seule la nouvelle carte peut être jouée. Pour la garder, toucher « Passer ». Un délai dépassé ne fait pas repiocher si le joueur vient de piocher.
- Le cumul exige la même pénalité. Sans réponse possible, le serveur applique le cumul et saute le tour. À deux, Retour saute le tour adverse.
- Après l’avant-dernière carte, les autres tours sont suspendus pendant les 3 secondes du cri. En cas d’oubli, les autres joueurs disposent de 4 secondes pour dénoncer le joueur. Seule la première dénonciation ajoute deux cartes.
- La dernière carte clôt la manche avant tout échange ou rotation. Une dernière pénalité est appliquée avant le décompte. Les chiffres valent leur valeur, les actions colorées 20 points et chaque joker 50 points. La manche suivante commence automatiquement après le classement.

## Jeux en équipes

Sélectionner le jeu sur la manette de l’hôte pour ouvrir les places 9 à 12. Dans « Réglages et équipes », l’hôte peut déplacer les joueurs et rééquilibrer les équipes. Il faut au moins deux personnes connectées par équipe. Sur Discord, partager uniquement le plateau et utiliser le vocal. Aucun accès au micro ou à la caméra n’est nécessaire sur le site.

### Chrono Folie

Choisir de deux à quatre équipes, une ou plusieurs catégories, 30 à 50 cartes, la durée et la dernière règle. Pour jouer sans webcam, activer les bruitages. Lorsque les cartes personnelles sont activées, ouvrir « Mes cartes » sur chaque téléphone et enregistrer jusqu’à trois propositions. Les propositions uniques ont priorité dans la limite de la taille du paquet. En cas de dépassement, elles sont tirées au sort.

Pendant le tour, le mot est visible sur la manette du donneur et chez ses adversaires. Les autres membres de son équipe devinent à voix haute. Le donneur valide à droite et peut passer à gauche après la première manche. Une faute suspend le chrono. Le donneur a 4,5 secondes pour contester et l’hôte dispose alors de 15 secondes pour accorder le point ou remettre la carte dans la pile. Sans réponse, la carte retourne dans la pile. Une déconnexion du donneur suspend le jeu dix secondes.

Les deux options de revanche renouvellent le paquet en privilégiant les mots encore inutilisés. La première mélange aussi les équipes. La seconde conserve les groupes si leur taille le permet. Le maintien de l’écran allumé dépend de la disponibilité de Wake Lock sur le navigateur et nécessite normalement HTTPS.

### Codes Secrets

Les espions maintiennent le bouton pour voir les couleurs. ◆ désigne Rose et ● désigne Cyan. Les agents proposent une carte en la touchant. Un deuxième appui retire la proposition. Par défaut, une majorité stricte des agents connectés suffit. En mode individuel, maintenir « Valider » après avoir proposé une carte. La fin de tour nécessite toujours la majorité.

En cas d’absence d’un espion, attendre vingt secondes avant de le remplacer depuis la manette de l’hôte. Un espion remplacé connaît les couleurs et reste spectateur pour la grille en cours. Si l’équipe n’a plus d’agent, attendre une arrivée ou retourner au lobby.

Les banques sont dans games/chrono-folie/cartes.json et games/codes-secrets/mots.json. Les tests de confidentialité et de minuterie font partie de npm test.
