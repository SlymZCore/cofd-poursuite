# CofD 2e — Poursuite

Module pour Foundry VTT 14 et `mta`. Il suit les règles de poursuite de *Chronicles of Darkness*, p. 84-86.

## Installation

Dans Foundry VTT, **Modules complémentaires → Installer un module**, puis collez :

```
https://github.com/SlymZCore/cofd-poursuite/releases/latest/download/module.json
```

## Mener une poursuite

1. Outils de tokens → **Poursuite** (icône du coureur).
2. Dans **Proies** et **Poursuivants**, **Choisir des personnages** ouvre la liste des acteurs du monde, avec une recherche. Vous pouvez aussi y glisser un acteur. Avec **PNJ Express**, **PNJ rapide** crée d’un à six PNJ et les ajoute.
3. Réglez l’avance de départ, le danger du lieu et, pour chacun, la connaissance du terrain. Dans **Réglages**, choisissez aussi un véhicule : sa Vitesse, sa Taille et son malus de maniabilité sont ceux du livre.
4. **Lancer la poursuite** tire un premier obstacle. Quand vient le tour d’un personnage, la poursuite et son jet s’ouvrent chez son joueur, et seulement chez lui. Les autres peuvent suivre la course avec l’outil **Poursuite**. Le MJ lance pour les PNJ et les joueurs absents.

Chacun doit réunir un nombre de succès : 5, modifié par la Vitesse, l’Initiative, la Taille, le terrain, le danger et l’avance. Passez la souris sur une barre pour voir le détail. L’avance et le retard comparent ce qu’il reste à faire à chaque camp.

## Un tour

- Le camp qui a **l’Avantage** lance d’abord. Son premier jet fixe la réserve du tour.
- L’autre camp peut choisir une autre réserve : −1 dé de plus à chaque fois, sans 10 relancé.
- **Échec** : perdre 1 succès ou subir la conséquence de l’obstacle. Les dégâts indiqués sont appliqués à la fiche. Sur un échec critique, le Conteur ajoute un État.
- **Succès exceptionnel** : un adversaire subit les effets d’un échec.
- **Saisir l’Avantage** : pariez sur vos succès. Si un seul camp voit juste, il a l’Avantage au tour suivant.

- **Travail d’équipe** : lancer pour un équipier qui n’a pas encore joué. Vos succès deviennent ses dés ; un échec critique lui en retire quatre.
- **Action…** propose les réserves que les livres donnent pour courir, conduire, semer, filer ou pister.

La proie qui atteint sa cible s’échappe. Le poursuivant qui atteint la sienne la rattrape. **Tour suivant** tire un nouvel obstacle.

## Temps et distance

Un tour de poursuite dure de 30 secondes à une minute (p. 85). Le titre affiche le temps écoulé. Les règles ne mesurent pas la distance : l’écart se compte en succès. Une poursuite de plusieurs heures est une suite d’incidents : **Incident suivant** garde les coureurs et remet les compteurs à zéro.

## Atouts et pouvoirs

Le module lit la fiche. Rien n’apparaît pour qui ne possède pas l’Atout ou le pouvoir, et un bonus déjà compté par la fiche n’est pas ajouté deux fois.

**Toujours actifs** : Vif à la course, Parkour, Lévrier, Implacable, Prendre l’avantage, Vitesse augmentée, Puissance, forme Urhan (la Vitesse remplace Vigueur + Athlétisme), Longs membres, Réflexes surhumains et Ailes si la forme démoniaque est active, Jambe hors d’usage, Estropié, Handicapé, Résigné, Isolé.

**À cocher dans la fenêtre du jet**, coût retiré de la fiche :

- Vampires : Célérité, Aspect du prédateur.
- Loups-garous : Poursuite inégalée du prédateur, Chair de vif-argent, Métamorphose tactique, Chasseur de l’Ombre, Chasseur implacable, Stratégie de sortie, Protection labyrinthique, Étreinte des vents hurlants, Fin de l’histoire, Supplice, aspect du chasseur, Raccourci le plus rapide.
- Autres : Parkour •••• et •••••, Conduite agressive •, pousser un véhicule, Pointe de vitesse, Fulgurant, Numen Vitesse.

Quand l’adversaire résiste, son jet part chez le MJ. Le rite du Territoire de chasse (+2) se coche dans les réglages d’un loup-garou. D’autres capacités, comme Frapper et fuir ou le J-turn, sont rappelées sous **À voir avec le Conteur**.

## Obstacles

90 obstacles dans sept décors : rue et toits, bâtiment, nature, humains, véhicules, souterrain, surnaturel. Cochez-en un ou plusieurs. Un tirage sur trois environ ajoute une circonstance. Rien ne se répète avant d’avoir tout vu.

## Choix du module, hors du livre

- Avec plusieurs proies, le poursuivant rattrape la plus en retard et sort de la course.
- Contre plusieurs adversaires, seul le meilleur compte pour la Vitesse et l’Initiative.
- Réserves des acteurs sans compétences : Attribut seul pour un antagoniste simple, Puissance + Finesse pour un être éphémère, meilleure réserve pour un cauchemar bref.
- Un pouvoir qui dure un tour dure un tour de poursuite. L’activer accompagne le jet au lieu de le remplacer.
- Une Vitesse saisie par le MJ remplace celle de la fiche et ses bonus permanents.
- Les sorts de mage ne sont pas lus : saisissez la Vitesse obtenue.
- Les obstacles, leurs modificateurs et leurs conséquences sont originaux.

Tests : `node --test tests/*.test.mjs`
