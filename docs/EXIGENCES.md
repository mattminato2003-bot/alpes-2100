# Exigences de l'utilisateur (à respecter dans chaque lot)

Les citations sont les mots de l'utilisateur.

## Rigueur scientifique
- « Ne jamais inventer de données manquantes. »
- « Ne jamais remplacer les données réelles par des données de démonstration non signalées. »
- « Ne pas attribuer aux stations des données climatiques locales fictives. » Une station hérite des valeurs de son département et de ses tranches d'altitude.
- « Ne pas inventer de dates de fermeture, de pertes économiques ou de probabilités de disparition. »
- « Ne pas présenter 1986-2005 comme la situation climatique actuelle. »
- « Ne pas présenter une corrélation comme une preuve de causalité. »
- Une meilleure résolution topographique n'est jamais présentée comme une meilleure résolution climatique.
- Aucune donnée climatique hors des 6 départements.

## Services et licences
- « Ne pas utiliser de services payants ou nécessitant une clé API sans le signaler. » Aucune dépense sans conditions précises connues.
- « Respecter les licences. » Chaque source est citée avec sa licence (SOURCES.md et attributions de la carte).
- « Ne me promets pas un résultat comparable à Google Earth si tu ne disposes pas des moyens nécessaires pour le réaliser. »

## Ambition et forme
- Atlas riche, long à prendre en main : ne rien simplifier, ne supprimer aucune fonction.
- Pas de look PowerPoint, de tableau de bord générique, de jeu vidéo ou de néon ; aucun effet décoratif sans intérêt géographique ou scientifique.
- Carte 3D immersive façon Google Earth : relief ≥ 80 % de l'écran à l'ouverture, barre d'outils à icônes, panneaux fermés par défaut, plein écran. Vérifier en 1920×1080 et 1366×768.
- Sept espaces indépendants : accueil, exploration 3D, climat observé, projections, territoires, laboratoire, méthode. L'exploration 3D reste séparée des espaces statistiques.
- Aucune limite artificielle de carte : fond géographique continu, sans masquer le bord par du brouillard.
- Hébergement gratuit, sans abonnement ni clé payante si possible.

## Méthode de travail
- Tester dans un navigateur avant de livrer ; dire ce qui n'a pas pu être vérifié (rendu WebGL).
- Études : répondre, proposer, puis attendre l'autorisation explicite avant de modifier, prototyper, installer ou développer.
- Prototype comparatif avant toute migration de moteur.
- Sauvegarde intégrale de la version précédente, développement indépendant (une branche par lot), aucune régression, décisions documentées.
