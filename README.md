# Boxe et kickboxing

Un jeu de combat dans le navigateur, en kickboxing ou en boxe. Une caméra te filme, le jeu lit tes gestes et ton combattant les fait. Trois rounds de 90 secondes contre un adversaire à trois niveaux.

## Jouer sur la télé

1. Branche le PC à la télé en HDMI et ouvre https://nightf69.github.io/boxe/ dans Chrome ou Edge.
2. Choisis la discipline, puis la caméra du PC, ou le téléphone : dans ce cas, scanne le code affiché à l'écran.
3. Place-toi à deux ou trois mètres de la caméra, visible de la tête aux hanches, avec une lumière devant toi. En kickboxing, compte plutôt trois mètres : tes pieds doivent entrer dans l'image, et il faut la place de faire un tour sur toi-même.
4. Suis l'échauffement. Lève les deux bras pour le passer.

Bouge la souris pour voir le bouton plein écran, à droite, ou appuie sur F11.

## Jouer à deux, en ligne

Chacun joue chez soi, sur son PC, avec sa caméra, son téléphone ou son clavier. Choisis « Un ami » comme adversaire, puis ta façon de jouer. Le jeu affiche un lien et un code de cinq caractères. L'autre personne ouvre le lien, ou choisit elle aussi « Un ami » et tape le code. Celui qui crée le combat choisit la discipline. Le combat part quand les deux ont fini l'échauffement.

Tu te vois en bleu, et l'autre en rouge. Si l'autre est filmé, tu vois ses vrais mouvements de bras, de buste et de tête.

Les deux combattants ont la même vie et la même force. Les coups partent un peu plus lentement qu'en solo : chacun a un élan visible, de 0,16 seconde pour le jab à 0,36 pour le Geyser. L'autre a ainsi une chance de réagir, et le délai du réseau se cache dans cet élan. Un coup appuyé qui touche pendant l'élan de l'autre annule son attaque. Un coup de poing au corps passe sous la garde. Un coup évité laisse sans garde celui qui l'a lancé : 0,6 seconde pour un jab, 1,35 pour un Geyser, 0,95 pour les autres.

Échap met les deux écrans en pause. Si la liaison tombe, le combat s'arrête après douze secondes de silence ; le même lien permet d'en commencer un autre.

Ces durées et la vie (300 points) se règlent en haut de `js/duel.js`. Les essais ont opposé deux robots au clavier, avec un réseau simulé : jusqu'à 170 ms d'aller-retour et 5 % de pertes, les deux écrans donnent le même vainqueur, les mêmes points et les mêmes statistiques. Aucun combat entre deux personnes n'a encore servi de test.

## Le Geyser

Plie les genoux, puis saute en lançant un uppercut : ton combattant s'accroupit, bondit à près de 40 cm et monte le poing sous le menton dans un jet d'eau. C'est le coup le plus fort du jeu (20 points de dégâts de base, contre 16 pour le high kick) et il décolle l'adversaire du tapis. Il coûte 14 points de souffle, plus du double d'un uppercut, et si l'adversaire l'esquive, il contre aussitôt. Il existe en boxe comme en kickboxing.

En difficile, l'adversaire le lance aussi. Penche-toi sur le côté : il reste ouvert plus d'une seconde.

Au clavier : V pour le bras gauche, B pour le bras droit.

## Le kickboxing

Les coups de poing restent les mêmes. S'y ajoutent le low kick, le middle kick, le high kick, le coup de genou et le poing retourné : un tour complet, dos à l'écran, et le bras sort par derrière. Le low kick entame la jambe de l'adversaire (la barre bleue sous le souffle) ; il boite, prépare ses coups plus lentement et ses coups de pied faiblissent. Contre un low kick, lève le genou pour parer du tibia. Contre un poing retourné ou un high kick, baisse-toi.

Le combat reste debout : pas de projection ni de sol.

Au clavier : R et U pour les low kicks, E et I pour les middle kicks (avec Maj, high kick), S et L pour les genoux, G et H pour le poing retourné, flèche du haut pour parer du tibia.

## Les gestes

Poings près du visage, tu pares. Penche-toi sur le côté contre un coup droit ou un uppercut, baisse-toi contre un crochet. Un coup évité laisse l'adversaire ouvert une seconde et tes coups font alors 65 % de dégâts en plus. S'il se couvre le visage, vise le corps. Si tu tombes, frappe dans le vide pour te relever avant dix.

Au clavier : F et J pour les droites, D et K pour les crochets, C et N pour les uppercuts, Maj pour viser le corps, Espace pour la garde, les flèches pour esquiver, Échap pour la pause.

## Le son

Chaque round a sa musique rock. Elle s'assourdit pendant le compte de l'arbitre et le repos. La touche M coupe tout le son ; le menu de pause (Échap) permet de changer de musique ou de la couper seule.

Pour jouer sur tes propres morceaux, remplace `sons/round1.mp3`, `round2.mp3`, `round3.mp3` ou `accueil.mp3`, puis note la durée de la boucle en secondes dans `BOUCLES`, en haut de `js/son.js`.

## Ce que voit la caméra

L'image reste dans l'appareil qui filme. Avec le téléphone, seules les positions de dix-sept points du corps partent vers le PC, en liaison directe. Le service public de PeerJS met les deux appareils en relation au départ. S'il ne répond pas, il reste la caméra du PC.

À deux, les gestes de ton combattant partent vers le PC de ton adversaire, jamais ton image. La liaison est directe, donc chaque PC connaît l'adresse IP de l'autre. Si les deux réseaux refusent la liaison directe, elle passe, chiffrée, par un relais public de PeerJS.

## Précision de la lecture

Les essais ont été faits avec un boxeur 3D filmé par une caméra virtuelle et lu par MediaPipe, pas avec une personne. Sur 262 coups que le réseau n'avait jamais vus, il en a repéré 250 et bien nommé 241. Avec une caméra deux fois plus lente : 244 et 227. Les coups au corps sont les plus difficiles à distinguer des coups à la tête. Vingt lectures par seconde ou plus donnent un jeu net ; le nombre s'affiche pendant l'échauffement.

Pour les jambes, l'essai porte sur 80 secondes de combat simulé, soit 46 coups de pied, coups de genou et poings retournés : 45 repérés, 42 bien nommés, et 4 coups de poing comptés à tort. Un low kick lancé genou haut peut passer pour un coup de genou. Ces chiffres aussi viennent du boxeur 3D ; aucune personne n'a encore servi de test.

Pour le Geyser, 92 secondes simulées en kickboxing : 22 sauts, 22 repérés, 20 nommés Geyser du bon bras. Le jeu le reconnaît à la montée du corps entier, donc un uppercut lancé en se relevant d'une esquive reste un uppercut (7 sur 7).

## Réglages dans l'adresse

`?sport=kick` ou `?sport=boxe` choisit la discipline.

`?qualite=haute`, `moyenne` ou `basse` fixe la qualité d'image. Sans ce réglage, le jeu part en haute, baisse la définition si le PC peine, puis propose une qualité plus basse au lancement suivant.

`?lecture=CPU-lite` force la lecture du corps sur le processeur, utile si la carte graphique pose problème. Autres valeurs : `GPU-full`, `GPU-lite`, `CPU-full`.

## Lancer en local

Il n'y a rien à compiler.

```bash
python3 -m http.server 8000
```

Puis ouvre http://localhost:8000. La caméra du téléphone exige une adresse en https : elle ne marche donc qu'une fois le jeu en ligne.

## Le code

`js/main.js` tient les écrans et la boucle. `scene.js` contient le ring, la lumière et le public ; `fighter.js` et `anim.js`, le boxeur et ses mouvements ; `combat.js`, les règles et l'adversaire. `geyser.js` anime le saut, le Geyser et l'adversaire soulevé. `jambes.js` anime les appuis, les coups de jambe et le poing retourné ; `detect-jambes.js` les lit à la caméra ; `protections.js` pose les protège-tibias ; `outils-anim.js` lisse les mouvements. `pose.js` ouvre la caméra, `detect.js` transforme les points du corps en garde, esquives et coups, avec un petit réseau de neurones (`traits.js`, `reseau.js`, `modeles/coups.json`). `lien.js` relie le téléphone. Pour le combat à deux, `salon.js` invite et attend l'adversaire, `lien-duel.js` relie les deux PC, `duel.js` tient les règles.

`outils/` contient les scripts qui ont fabriqué les boxeurs et entraîné ce réseau. Le jeu n'en a pas besoin.

## Sources

Le corps des boxeurs part du maillage de base de MakeHuman et des masques de peau de MPFB, tous deux en CC0. Musiques, coups et public viennent d'enregistrements CC0 dont la liste est dans `sons/SOURCES.md`. Muscles, gants, short, chaussures, protège-tibias et textures sont faits par les scripts de `outils/`.

Bibliothèques incluses dans `vendor/` : Three.js (MIT), MediaPipe Tasks Vision et ses modèles de pose (Apache 2.0), PeerJS (MIT), qrcode-generator de Kazuhiko Arase (MIT). Polices : Barlow et Big Shoulders Display (SIL Open Font License 1.1).
