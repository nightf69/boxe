# Boxe

Un jeu de boxe dans le navigateur. Une caméra te filme, le jeu lit tes gestes et ton boxeur les fait. Trois rounds de 90 secondes contre un adversaire à trois niveaux.

## Jouer sur la télé

1. Branche le PC à la télé en HDMI et ouvre https://nightf69.github.io/boxe/ dans Chrome ou Edge.
2. Choisis la caméra du PC, ou le téléphone : dans ce cas, scanne le code affiché à l'écran.
3. Place-toi à deux ou trois mètres de la caméra, visible de la tête aux hanches, avec une lumière devant toi.
4. Suis l'échauffement. Lève les deux bras pour le passer.

Bouge la souris pour voir le bouton plein écran, à droite, ou appuie sur F11.

## Les gestes

Poings près du visage, tu pares. Penche-toi sur le côté contre un coup droit ou un uppercut, baisse-toi contre un crochet. Un coup évité laisse l'adversaire ouvert une seconde et tes coups font alors 65 % de dégâts en plus. S'il se couvre le visage, vise le corps. Si tu tombes, frappe dans le vide pour te relever avant dix.

Au clavier : F et J pour les droites, D et K pour les crochets, C et N pour les uppercuts, Maj pour viser le corps, Espace pour la garde, les flèches pour esquiver, Échap pour la pause.

## Le son

Chaque round a sa musique rock. Elle s'assourdit pendant le compte de l'arbitre et le repos. La touche M coupe tout le son ; le menu de pause (Échap) permet de changer de musique ou de la couper seule.

Pour jouer sur tes propres morceaux, remplace `sons/round1.mp3`, `round2.mp3`, `round3.mp3` ou `accueil.mp3`, puis note la durée de la boucle en secondes dans `BOUCLES`, en haut de `js/son.js`.

## Ce que voit la caméra

L'image reste dans l'appareil qui filme. Avec le téléphone, seules les positions de treize points du corps partent vers le PC, en liaison directe. Le service public de PeerJS met les deux appareils en relation au départ. S'il ne répond pas, il reste la caméra du PC.

## Précision de la lecture

Les essais ont été faits avec un boxeur 3D filmé par une caméra virtuelle et lu par MediaPipe, pas avec une personne. Sur 262 coups que le réseau n'avait jamais vus, il en a repéré 250 et bien nommé 241. Avec une caméra deux fois plus lente : 244 et 227. Les coups au corps sont les plus difficiles à distinguer des coups à la tête. Vingt lectures par seconde ou plus donnent un jeu net ; le nombre s'affiche pendant l'échauffement.

## Réglages dans l'adresse

`?qualite=haute`, `moyenne` ou `basse` fixe la qualité d'image. Sans ce réglage, le jeu part en haute, baisse la définition si le PC peine, puis propose une qualité plus basse au lancement suivant.

`?lecture=CPU-lite` force la lecture du corps sur le processeur, utile si la carte graphique pose problème. Autres valeurs : `GPU-full`, `GPU-lite`, `CPU-full`.

## Lancer en local

Il n'y a rien à compiler.

```bash
python3 -m http.server 8000
```

Puis ouvre http://localhost:8000. La caméra du téléphone exige une adresse en https : elle ne marche donc qu'une fois le jeu en ligne.

## Le code

`js/main.js` tient les écrans et la boucle. `scene.js` contient le ring, la lumière et le public ; `fighter.js` et `anim.js`, le boxeur et ses mouvements ; `combat.js`, les règles et l'adversaire. `pose.js` ouvre la caméra, `detect.js` transforme les points du corps en garde, esquives et coups, avec un petit réseau de neurones (`traits.js`, `reseau.js`, `modeles/coups.json`). `lien.js` relie le téléphone.

`outils/` contient les scripts qui ont fabriqué les boxeurs et entraîné ce réseau. Le jeu n'en a pas besoin.

## Sources

Le corps des boxeurs part du maillage de base de MakeHuman et des masques de peau de MPFB, tous deux en CC0. Musiques, coups et public viennent d'enregistrements CC0 dont la liste est dans `sons/SOURCES.md`. Muscles, gants, short, chaussures et textures sont faits par les scripts de `outils/`.

Bibliothèques incluses dans `vendor/` : Three.js (MIT), MediaPipe Tasks Vision et ses modèles de pose (Apache 2.0), PeerJS (MIT), qrcode-generator de Kazuhiko Arase (MIT). Polices : Barlow et Big Shoulders Display (SIL Open Font License 1.1).
