import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_FR: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Barre de curseurs gauche, outil rapide & moteur de pinceau',
      location: 'Barre supérieure · Barre de curseurs gauche · Barre d’action contextuelle (au-dessus du canevas)',
      body: 'Associez les curseurs directs de taille/opacité à gauche aux modes de pinceau spécialisés de la barre contextuelle pour un placement net des pixels, du tramage, du mélange aquarelle ou du tamponnage.',
      items: [
        'Curseurs Taille & Opacité : Taille de 1–32px (touchez la valeur px pour les favoris de taille ou glissez horizontalement / cliquez sur l’icône tableau pour ouvrir le tableau complet 1–32px). Opacité de 0–100 % ; à 0 %, le pinceau agit comme une gomme non destructive.',
        'Outil rapide du curseur : Le bouton rond entre Taille et Opacité active votre outil rapide configuré (Pipette par défaut). Un appui court bascule l’outil ; un maintien >180 ms effectue un basculement momentané qui revient au relâchement.',
        '9 modes de pinceau : Carré, Rond, Tramage/Dither (Bayer 4×4, Diagonal, Rayures H/V, Bruit), Aérographe, Aérographe à opacité, Mélange aléatoire (Jumble), Contour (remplissage lasso à main levée), Flou (flou radial 3×3, actif aussi sur Gomme) et Personnalisé (tampon capturé depuis une sélection avec espacement Aligné ou Continu).',
        'Affinage du trait : Pixel-Perfect supprime les angles en L involontaires en 1px ; le Stabilisateur adoucit les courbes et le mode Aquarelle fusionne proprement les traits superposés.',
      ],
      steps: [
        'Sélectionnez Pinceau (B) en haut et réglez l’épaisseur de base sur la barre gauche ou le tableau des tailles.',
        'Activez Pixel-Perfect dans la barre contextuelle lors de l’encrage en 1px.',
        'Pour ombrer vite avec motif, passez en mode Dither et choisissez Bayer 4×4 ou Diagonal.',
        'Pour tamponner un motif réutilisable, encadrez-le avec Sélection (S), capturez un pinceau personnalisé et peignez en mode Personnalisé → Aligné ou Continu.',
      ],
      tip: 'Maintenez l’outil rapide >180 ms entre les curseurs pour prélever une couleur à la pipette ou effacer un pixel parasite, puis relâchez pour revenir aussitôt à l’outil précédent.',
    },
    {
      heading: 'Lignes, courbes, polylignes, formes & pot de peinture',
      location: 'Barre supérieure (Ligne, Forme, Remplissage) · Barre contextuelle · Modificateurs de forme à gauche',
      body: 'Construisez sprites géométriques, tuiles isométriques et aplats dégradés avec précision grâce à l’aimantation angulaire, aux poignées Bézier et au pot de remplissage vectoriel.',
      items: [
        'Modes Ligne & Courbe : Lignes droites avec aimantation isométrique Angle parfait (0°, 26,565° isométrique 2:1, 45°, 63,435° 1:2 et 90°), Courbe de Bézier en direct à 2 poignées (double-clic au premier point pour validation rapide) et Anti-crénelage automatique optionnel.',
        'Chaînage en polyligne : Activez « Maintien forme rapide sur Ligne » dans Paramètres → Entrée et outils et marquez une pause en fin de trait pour enchaîner les segments ; Entrée valide, Échap annule.',
        'Outil Forme : Rectangles pleins ou contour, rectangles arrondis (rayon d’angle), ellipses/cercles ou polygones (3+ côtés). Maintenez Maj (ou 1:1) pour un ratio exact, basculez entre coin et centre, et maintenez Alt ou utilisez Déplacer/Pivoter à gauche pendant le tracé.',
        'Pot de peinture & dégradés : Basculez entre Couleur unie et Dégradé linéaire/radial (vecteur avec aimantation 45° et tramage Bayer 4×4 / Bruit / Rayures H), mode Contigu/Global, raccord diagonal, Tolérance (0–64) et calque actif ou visible.',
      ],
      steps: [
        'Prenez Ligne (L) et activez Angle parfait dans la barre contextuelle pour tracer des arêtes isométriques 2:1 impeccables.',
        'Passez sur Forme (R), choisissez Polygone à 6 côtés plein et maintenez Alt (ou appuyez sur Pivoter à gauche) en glissant pour orienter l’hexagone.',
        'Avec Pot de peinture (G), choisissez Dégradé linéaire avec tramage Bayer 4×4 et glissez en diagonale sur un ciel ou un sol.',
      ],
      tip: 'Vous pouvez également glisser directement l’échantillon de couleur active ou précédente depuis la barre supérieure sur une zone du canevas pour remplir instantanément.',
    },
    {
      heading: 'Sélections, Transformation libre, RotSprite & Fluidité',
      location: 'Barre supérieure (Sélection S, Déplacement M, Fluidité) · Barre de sélection · Raccourci Mod+T',
      body: 'Isolez des régions par masques booléens, pivotez proprement en pixel art via RotSprite, déformez en perspective ou transférez des découpes entre projets.',
      items: [
        '5 types de sélection & 5 modes booléens : Rectangle, Ellipse, Lasso, Polygone (cliquez les sommets puis double-clic ou Appliquer) et Baguette magique (Contigu/Global, Tolérance 0–64, Calque actif/Tous). Combinez via Remplacer, Ajouter, Soustraire, Intersection ou XOR et réglez l’opacité du contour.',
        'Transformation (Mod+T) : Déplacez, mettez à l’échelle ou inclinez par les bords/poignées ; mode Perspective 4 coins ; rotation lissée RotSprite ; micro-déplacement 1px via croix directionnelle ; Retournement H/V et alignement.',
        'Presse-papiers inter-projets : Copiez (Mod+C) ou coupez (Mod+X) et collez (Mod+V) dans le même fichier ou une autre œuvre de la Galerie ; activez « Coller aux coordonnées d’origine » dans Paramètres → Entrée et outils.',
        'Outil Fluidité (Liquify) : Déformez organiquement vos silhouettes en modes Pousser, Dilater ou Contracter avant de finaliser les pixels.',
      ],
      steps: [
        'Choisissez Sélection (S), prenez la Baguette magique en mode Remplacer, touchez le fond puis cliquez sur Inverser dans la barre de sélection pour isoler le personnage.',
        'Appuyez sur Mod+T, activez RotSprite et tournez la poignée pour obtenir des angles bien plus propres qu’une rotation brute.',
        'Validez avec Entrée ou annulez sans altération avec Échap.',
      ],
      tip: 'Activez « Coller aux coordonnées d’origine » sous Paramètres → Entrée et outils lors de la copie de membres ou d’accessoires entre images ou calques.',
    },
    {
      heading: 'Menu Plus d’outils, réglages couleur, effets & aides visuelles',
      location: 'Barre supérieure → Outils supplémentaires (⋯) · Gestionnaire des panneaux',
      body: 'Accédez aux effets d’aperçu non destructifs, corrections colorimétriques, grilles, symétrie, texte pixel et utilitaires de cellule répartis en quatre groupes.',
      items: [
        'Projet & Canevas : Propriétés du projet (dimensions + conversion Indexed8/RGBA8), Redimensionner le canevas (L/H, Origine X/Y, ancrage 9 points, mise à l’échelle, verrou ratio) et Guides & Grilles (seuil de grille de pixels, grille rectangulaire, isométrique et perspective jusqu’à 3 points).',
        'Couleur & Réglages : Réglage couleur (teinte/saturation/luminosité), Niveaux (histogramme RGB/R/G/B/A), Remplacer couleur, Assistant couleur (ombres/lumières avec décalage de teinte) et Remappage de palette.',
        'Effets & Finitions : Contour FX (4 ou 8 voisins, Intérieur/Extérieur, couleurs ignorées), Outil Texte (polices pixel intégrées ou police personnalisée avec aperçu synchronisé au zoom et seuil AA), Auto-Anti-Aliasing, Pile de post-traitement non destructive (CRT, Vignettage, Bloom, Pixel arrondi) et Modificateurs (multiplicateur de vitesse d’animation + Bake).',
        'Préréglages, espaces & cellule : Pinceaux/Objets personnalisés, Tileset Workspace & Tilemap Workspace (via le sélecteur de mode supérieur), Joystick pratique, Contour rapide, Remplacement rapide (Précédente → Active), Retourner H/V, Pivoter 90°, Effacer cellule, Panneau Symétrie (axes multiples), mode Mosaïque 3×3, Tableau de référence et Aperçu flottant.',
      ],
      steps: [
        'Ouvrez Outils supplémentaires → Guides & Grilles pour configurer un guide isométrique 2:1 ou perspective 2 points, puis activez le mode Mosaïque 3×3 pour peindre des textures raccord.',
        'Dans Contour FX, réglez Extérieur à 4 directions pour vérifier le détourage avant application.',
        'Testez les effets CRT, Bloom ou Vignettage dans Post-traitement par-dessus votre animation sans toucher aux pixels réels.',
      ],
      tip: 'Redimensionner le canevas est définitif une fois confirmé : sauvegardez dans la Galerie ou exportez un fichier .pxlb avant de réduire la taille.',
    },
  ],
  gestures: [
    {
      heading: 'Navigation tactile & raccourcis multi-doigts',
      location: 'Paramètres → Entrée et outils → Gestes et stylet',
      body: 'Naviguez avec fluidité sur des canevas fortement zoomés grâce au multipoint, avec seuils adaptés aux tablettes, pavés tactiles et écrans tactiles.',
      items: [
        'Déplacement, zoom & rotation : Glissez à deux doigts pour déplacer et pincez entre 0,5× et 24× ; activez le pincement rapide d’ajustement et la rotation à deux doigts pour dessiner sous n’importe quel angle.',
        'Annuler / Rétablir multi-doigts : Tapez à deux doigts pour Annuler, à trois doigts pour Rétablir ; maintenir le contact après le tap défile l’historique en continu.',
        'Glissement à trois doigts & changement d’image : Affectez le glissement horizontal à trois doigts à Taille/Opacité, Parcourir les images ou Désactivé, et activez le balayage entre images.',
        'Mode sans interface à quatre doigts : Tapez avec quatre doigts (ou Tab au clavier) pour masquer toute l’interface ; répétez ou cliquez sur restaurer pour la réafficher.',
      ],
      steps: [
        'Dans Paramètres → Entrée et outils → Gestes et stylet, activez Pincement rapide et Annuler 2 doigts / Rétablir 3 doigts.',
        'Réglez Glissement 3 doigts sur « Taille / Opacité » pour ajuster la brosse sans quitter la toile.',
        'Utilisez le tapotement à 4 doigts sur petite tablette pour profiter de tout l’écran.',
      ],
      tip: 'Si votre paume touche les bords de la tablette, activez le mode stylet uniquement afin de réserver les doigts au déplacement et au zoom.',
    },
    {
      heading: 'Pression du stylet, pincement & double-tap',
      location: 'Paramètres → Entrée et outils → Pression et presse-papiers / Gestes et stylet',
      body: 'Réglez les courbes de pression de l’Apple Pencil ou du stylet et personnalisez les commandes matérielles du corps du stylet.',
      items: [
        'Affectation de la pression : Liez indépendamment la pression à la Taille du pinceau et à la Densité de tramage par pression (densifie automatiquement les motifs Bayer sous forte pression).',
        'Courbes de pression : Linéaire, Douce, Ferme ou Gamma personnalisé (0,30–3,00).',
        'Commandes du stylet & appui long : Assignez le pincement (Squeeze) aux outils ou à la palette rapide, le double-tap à Gomme, Pipette, Grille ou Annuler, plus Pipette sur appui long et sélection/panoramique rapide au stylet seul.',
      ],
      steps: [
        'Activez Pression → Taille ou Densité de tramage selon que vous peignez en aplat ou en tramage.',
        'Choisissez une courbe Ferme (ou Gamma > 1,2) pour mieux doser les traits fins de 1px à 4px.',
        'Associez la Pipette au double-tap et activez l’appui long pour accélérer les transitions d’ombrage.',
      ],
      tip: 'La densité de tramage par pression excelle avec le pinceau en mode Dither : pression légère pour aérer les points, pression ferme pour densifier le motif.',
    },
    {
      heading: 'Pavé gestuel, Handy Joystick & mode gaucher',
      location: 'Gestionnaire des panneaux · Outils supplémentaires → Handy Joystick · Paramètres → Entrée et outils / Espace de travail',
      body: 'Gardez modificateurs, annulation/rétablissement et 6 raccourcis personnels sous le pouce de la main auxiliaire.',
      items: [
        'Pavé gestuel ancrable : Boutons tactiles confortables pour Annuler, Rétablir, bascule outil/couleur et réinitialisation de vue dans le dock inférieur.',
        'Handy Joystick (6 emplacements) : Ouvrez Outils supplémentaires → Handy Joystick et configurez 6 actions directionnelles dans Paramètres → Entrée et outils (avec retour au centre automatique en option).',
        'Espace gaucher : Activez le mode gaucher dans Paramètres → Espace de travail pour inverser proprement la barre de curseurs.',
      ],
      steps: [
        'Configurez vos 6 actions favorites dans Paramètres → Entrée et outils (ex. Pipette, Grille pixel, Miroir H, Image suivante, Symétrie, Ajuster vue).',
        'Affichez le Handy Joystick et orientez le stick vers la commande voulue en plein tracé.',
        'Sans clavier sur tablette, gardez le Pavé gestuel visible pour Annuler/Rétablir en un appui.',
      ],
      tip: 'Combinez le Pavé gestuel avec le bouton d’outil rapide gauche pour éviter à votre main directrice de quitter le canevas.',
    },
  ],
  timeline: [
    {
      heading: '5 types de calques, masques, modes de fusion & Layer FX non destructifs',
      location: 'Panneau Timeline (colonne Calques & menu Calque)',
      body: 'Organisez sprites et décors complexes avec cinq types de calques spécialisés, des effets en direct et une composition avancée.',
      items: [
        '5 types de calques : Pixel standard, Groupes repliables (avec Masque de groupe optionnel), Calques de référence (import image/GIF avec échelle/position, Réinitialiser 1:1, Rogner et Pixelliser), Calques Tilemap et Calques magiques procéduraux.',
        'Propriétés & masques : 16 modes de fusion, opacité par calque, Verrouillage alpha (peindre uniquement sur pixels opaques existants), Masques de rognage et d’écrêtage, étiquettes couleur, visibilité/verrou et Fusionner vers le bas / Fusionner le groupe.',
        'Layer FX non destructif : Empilez Incrustation couleur, Contour, Anti-crénelage et Motif en temps réel par calque, puis pixellisez les FX uniquement si nécessaire.',
        'Disposition : Ancrez la Timeline en bas, à gauche ou à droite ; activez Timeline étendue pour de longues séquences ou Mode Calques uniquement pour agrandir les vignettes sur des illustrations fixes, plus le flash de changement de calque.',
      ],
      steps: [
        'Ajoutez un calque de Référence depuis le menu Timeline pour charger un croquis ou GIF, ajustez son échelle et dessinez au-dessus sur un calque normal.',
        'Regroupez vos calques d’ombrage et ajoutez un Layer FX → Contour afin que chaque retouche conserve un liseré impeccable.',
        'Activez Verrouillage alpha sur le calque de couleur de base pour poser vos ombres sans jamais déborder.',
      ],
      tip: 'Le calque de base reste toujours tout en bas et ne peut être ni supprimé, ni verrouillé en alpha, ni fusionné vers le bas ; créez de nouveaux calques au-dessus pour les éléments transparents.',
    },
    {
      heading: 'Calques magiques (animation et mouvement procédural)',
      location: 'Timeline → Ajouter calque magique · Paramètres Magic',
      body: 'Animez vagues, capes flottantes, décors parallaxe ou cycles colorés de façon procédurale sur une seule image source statique.',
      items: [
        'Effets procéduraux : Défilement Parallaxe, Cisaillement sinusoïdal, Ondulation et Interpolation couleur/mouvement avec 7 courbes d’accélération (easing).',
        'Image source unique : Dessinez l’élément de base sur l’Image 1 du calque magique ; PXLB évalue dynamiquement toutes les images suivantes.',
        'Conserver en direct ou pixelliser : Gardez le calcul en temps réel à la lecture et à l’export ou convertissez en images standards pour des retouches manuelles.',
      ],
      steps: [
        'Ajoutez un calque magique dans la Timeline et sélectionnez l’Image 1 pour dessiner eau, cape ou motif défilant.',
        'Ouvrez les réglages du calque magique, choisissez l’effet (Onde ou Parallaxe par ex.) et l’une des 7 courbes Easing.',
        'Appuyez sur P pour lire l’animation et affinez amplitude et vitesse en direct.',
      ],
      tip: 'Pensez à revenir sur l’Image 1 à chaque retouche des pixels source d’un calque magique ; à partir de l’Image 2, vous visualisez le rendu calculé.',
    },
    {
      heading: 'Images, étiquettes, Z-Index par cellule & pelure d’oignon',
      location: 'Timeline · Fenêtre Pelure d’oignon · Contrôle de vitesse d’animation',
      body: 'Maîtrisez le minutage précis pour le jeu vidéo, les boucles nommées, les cellules liées et les fantômes d’images voisines.',
      items: [
        'Images & minutage : Ajoutez, dupliquez, coupez/copiez/collez, réordonnez ou supprimez des images ; réglez les FPS globaux ou la durée en millisecondes par image ; définissez des étiquettes colorées en lecture Avant, Arrière ou Ping-Pong avec compteur de boucles.',
        'Outils de cellule : Liez des cellules (avec liaison auto à la duplication) pour modifier des éléments communs simultanément ; réglez l’Opacité par cellule ; assignez un Z-Index personnalisé par cellule (badge « z ») afin d’inverser la profondeur selon l’image sans multiplier les calques ; décalez les cellules (Échanger/Espace) ou attachez des données.',
        'Pelure d’oignon : Réglez le nombre d’images avant/après, la courbe d’opacité, le pas, les teintes personnalisées et le bouclage continu depuis la Timeline ou Paramètres → Espace de travail.',
      ],
      steps: [
        'Créez 4 à 8 images pour un cycle de marche et définissez des étiquettes « Idle » (Ping-Pong) et « Run » (Avant).',
        'Ouvrez Pelure d’oignon, activez 1 à 2 images précédentes teintées bleu/rouge avec bouclage pour vérifier le raccord entre la dernière image et l’Image 1.',
        'Si un bras passe derrière le torse à l’image 3 puis devant à l’image 6, changez uniquement le Z-Index de cette cellule.',
      ],
      tip: 'Utilisez Virgule (,) et Point (.) pour parcourir image par image sous pelure d’oignon, puis P pour vérifier le rythme réel.',
    },
    {
      heading: 'Tileset Workspace & Tilemap Workspace',
      location: 'Sélecteur de mode supérieur (2D → Tileset / Tilemap) · Panneau Timeline (calques Tilemap)',
      body: 'Découpez ou peignez des planches de tuiles avec collisions, étiquettes, animations et règles de terrain 4 bords dans Tileset Workspace, composez des cartes multi-calques par blocs dans Tilemap Workspace et exportez en PNG, Tiled .tmj/.tsx ou pack Game-Ready ZIP.',
      items: [
        'Tileset Workspace : Créez des tilesets depuis un PNG importé, une grille vide ou le dessin 2D classique ; découpez avec Taille de tuile, Décalage X/Y, Espacement X/Y, Ignorer vides et Clé couleur ; éditez noms, boîtes de collision (Aucune/Pleine/Personnalisée), étiquettes et propriétés personnalisées, règles de terrain 4 bords (masques N/E/S/O) et animations multi-images ; réordonnez, dupliquez ou nettoyez les tuiles inutilisées.',
        'Tilemap Workspace (9 outils) : Peignez des calques par blocs 16×16 avec Pinceau, Pinceau Terrain 4 bords, Gomme, Rectangle, Pot de peinture, Pipette, Sélection, Déplacement et Panoramique ; appliquez Retournement H, Retournement V et Rotation 90° ; prévisualisez les tuiles animées et la grille en direct ; redimensionnez la carte.',
        'Migration héritée & interopérabilité moteur : Les anciens calques Tilemap de la Timeline restent lisibles et migrent automatiquement vers le modèle unifié ; exportez en PNG, JSON PXLB, Tiled .tmj/.tsx ou Archive Game-Ready (.zip).',
      ],
      steps: [
        'Passez le sélecteur de mode supérieur sur Tileset pour importer ou découper une planche (taille, décalage/espacement, clé couleur, collisions, règles de terrain 4 bords et animations).',
        'Passez sur Tilemap dans le sélecteur supérieur pour peindre briques, eau et terrain automatique 4 bords par blocs avec Retournement H/V et Rotation 90°.',
        'Utilisez Rectangle, Pot de peinture et Sélection/Déplacement pour éditer de grandes zones, puis prévisualisez l’animation en direct.',
        'Ouvrez Studio d’export → Sauvegarde / Projet (ou les actions d’export Tilemap) pour télécharger PNG, Tiled .tmj/.tsx ou le pack complet Game-Ready ZIP.',
      ],
      tip: 'Attribuez des masques Nord/Est/Sud/Ouest cohérents dans Tileset Workspace afin que le pinceau Terrain 4 bords raccorde automatiquement bordures et angles.',
    },
  ],
  palette: [
    {
      heading: 'Modes Indexed8 vs RGBA8 & recoloration en direct',
      location: 'Nouveau document · Outils supplémentaires → Propriétés du projet',
      body: 'Passez librement du mode indexé 256 couleurs à recoloration globale instantanée au mode 32 bits RGBA illimité.',
      items: [
        'Mode Indexed8 (jusqu’à 255 couleurs + index 0 transparent) : Stocke l’index d’emplacement par pixel. Modifier une case de palette recolore instantanément toutes les images concernées.',
        'Mode RGBA8 : Stocke les vraies valeurs 32 bits RGBA sans plafond de couleurs, idéal pour l’illustration et le post-traitement.',
        'Conversion non destructive : Basculez à tout moment entre Indexed8 et RGBA8 dans les Propriétés du projet.',
      ],
      steps: [
        'Choisissez Indexed8 ou RGBA8 à la création (ou convertissez plus tard dans Propriétés du projet).',
        'En Indexed8, modifiez une teinte dans le sélecteur pour voir tous les cadres s’actualiser en direct — parfait pour des variantes de tenue ou d’équipe.',
      ],
      tip: 'Si la palette atteint 256 couleurs en Indexed8, convertissez en RGBA8 ou lancez une réduction avant d’ajouter de nouvelles nuances.',
    },
    {
      heading: 'Sélecteurs de couleur, glisser-remplir & rampes d’ombrage',
      location: 'Échantillons en barre supérieure · Panneau Palette ancré',
      body: 'Échantillonnez, glissez pour remplir et ombrez le long de dégradés harmonieux grâce à plusieurs espaces colorimétriques.',
      items: [
        'Vues du sélecteur : Roue chromatique, curseurs HSV, HSL, RGB, saisie Hex exacte, historique récent et indicateur de teinte palette la plus proche.',
        'Glisser pour remplir : Faites glisser l’échantillon Actif ou Précédent depuis la barre supérieure (ou la palette) directement sur le canevas pour remplir une zone.',
        'Modes d’ombrage & générateur de dégradés : Activez Éclaircir ou Assombrir dans la section Shading du panneau Palette, ou générez des transitions RGB/HSV internes ou externes entre deux couleurs.',
        'Disposition Compacte (Packed) vs Libre (Anywhere) & verrouillage : Compactez les cases ou groupez-les en colonnes fixes avant de verrouiller la palette.',
      ],
      steps: [
        'Sélectionnez une couleur d’ombre et une de lumière, puis générez un dégradé (le mode HSV donne un décalage de teinte naturel).',
        'Passez le pinceau en mode Shading → Assombrir pour poser vos ombres le long de la rampe sans repiquer chaque case.',
        'Passez en vue Anywhere pour séparer Peau, Armure et Feuillage, puis verrouillez la palette.',
      ],
      tip: 'Décalez légèrement la teinte dans le sélecteur ou l’Assistant couleur au lieu d’ajouter du blanc ou du noir pur pour garder des couleurs vibrantes.',
    },
    {
      heading: 'Import Lospec, extraction, tri & réduction',
      location: 'Menu du panneau Palette · Nouveau document · Actions Import/Export',
      body: 'Téléchargez des palettes par identifiant Lospec, extrayez des gammes depuis vos images ou réduisez le nombre de couleurs automatiquement.',
      items: [
        'Chargement direct Lospec : Saisissez un slug Lospec dans le panneau Palette ou Nouveau document pour importer la gamme exacte.',
        'Import & extraction : Importez depuis .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, PNG/JPG, l’œuvre complète ou la sélection active.',
        'Tri, réduction & nettoyage : Triez selon 8 attributs (Teinte, Saturation, Luminosité/Luminance, R, V, B, Alpha, Fréquence), quantifiez avec le curseur de Réduction, supprimez les teintes inutilisées et exportez en .hex, .gpl, .pal ou PNG.',
      ],
      steps: [
        'Dans le menu Palette, choisissez Importer depuis Lospec et entrez par exemple « endesga-32 » ou « resurrect-64 ».',
        'Ou sélectionnez une zone d’un PNG, lancez Extraire → Depuis la sélection, supprimez les inutilisées puis triez par Teinte + Luminance.',
      ],
      tip: 'Combinez Remapper les couleurs (Outils supplémentaires) et une palette Lospec pour convertir automatiquement un sprite RGBA complet vers une palette rétro.',
    },
  ],
  export: [
    {
      heading: 'Images fixes & feuilles de sprites (avec métadonnées moteur)',
      location: 'Barre supérieure → Studio d’export (onglets Image & Feuille de sprites)',
      body: 'Exportez des pixels nets sans interpolation floue à facteurs entiers et des feuilles de sprites structurées pour PXLB, Aseprite, Unity ou Godot.',
      items: [
        'Onglet Image : Export PNG, PNG indexé PLTE (en mode Indexed), BMP ou JPEG de 1× à 16× avec rognage transparent (Trim), sélection seule, calque actif seul en PNG, archive ZIP de toutes les images et filigrane.',
        'Onglet Feuille de sprites : Bande horizontale, verticale, grille fixe ou atlas Packed avec marge extérieure, espacement, échelle 1×–8× et JSON pour PXLB, Aseprite, Unity ou Godot.',
        'Découpeur à l’import : Importez un spritesheet PNG externe en réglant des cellules de 4 à 256px pour créer aussitôt une nouvelle animation.',
      ],
      steps: [
        'Dans Export → Image, produisez un PNG 4× ou 8× en cochant Rogner pour ajuster les bordures.',
        'Dans Feuille de sprites, choisissez Packed ou Grille avec 1–2px de marge pour éviter les bavures de texture puis téléchargez PNG + JSON Unity ou Godot.',
      ],
      tip: 'Privilégiez Indexed PLTE PNG pour des fichiers ultra-compacts respectant strictement la table de palette.',
    },
    {
      heading: 'Animations, plages d’étiquettes & enregistrement Timelapse (.pxtl)',
      location: 'Studio d’export (Animation & Timelapse) · Paramètres → Stockage et sauvegardes',
      body: 'Partagez des animations en boucle ou des vidéos accélérées enregistrées automatiquement à chaque coup de pinceau.',
      items: [
        'Onglet Animation : Export GIF89a en boucle, APNG 32 bits sans perte ou vidéo MOV sans perte en 1×–8×, filtrables par plage ou étiquette d’image avec sens personnalisable (Avant, Arrière, Ping-Pong).',
        'Enregistrement Timelapse (.pxtl) : Capture vos traits en continu en arrière-plan dès qu’il est activé dans Paramètres → Stockage et sauvegardes.',
        'Export Timelapse : Convertissez vos sessions .pxtl en MOV, APNG ou GIF 24fps avec vitesses préréglées et échelle entière, ou exportez/importez le fichier brut .pxtl.',
      ],
      steps: [
        'Sous Export → Animation, choisissez GIF ou APNG, ciblez une étiquette (ex. « Run ») et une échelle 4× pour des pixels nets.',
        'Une fois votre œuvre achevée, ouvrez Timelapse, ajustez l’accélération et exportez MOV/GIF ainsi que la session .pxtl.',
      ],
      tip: 'L’APNG préserve la semi-transparence 8 bits complète sans crénelage 1 bit ni limite à 256 couleurs par image.',
    },
    {
      heading: 'Game-Ready ZIP, fichiers projet, interopérabilité & Auto-Backup / Google Drive',
      location: 'Studio d’export → Sauvegarde / Projet · Enregistrer en haut · Galerie · Paramètres → Stockage et sauvegardes',
      body: 'Livrez des archives ZIP structurées prêtes pour les moteurs de jeu, échangez des formats multi-calques avec les éditeurs desktop et protégez vos œuvres via sauvegarde locale et Google Drive.',
      items: [
        'Game-Ready Asset Package (.zip) : Export en un clic regroupant le manifeste export.json, spritesheet PNG + JSON, palette .hex, planches tileset PNG + Tiled .tsx, cartes Tiled .tmj et modèles 3D .glb (si des voxels existent) dans des dossiers relatifs propres.',
        'Projet PXLB (.pxlb.json) & Galerie : Chaque enregistrement met à jour la Galerie (dossiers, Statistiques [i], Corbeille 3 jours, liens directs) ; .pxlb.json conserve fidèlement calques, cellules, tags, tilemaps et données 3D Six-Face.',
        'Interopérabilité : Import et export de projets .px, d’animations .aseprite / .ase (calques, tags, palette et segments tilemap) et de fichiers .psd multicouches.',
        'Auto-Backup & Google Drive : Activez sauvegarde continue et instantanés versionnés dans IndexedDB avec restauration en un clic, ou connectez Google Drive pour synchroniser entre appareils avec gestion des conflits.',
      ],
      steps: [
        'Cliquez régulièrement sur Enregistrer en haut pour actualiser la Galerie et créer des points de restauration.',
        'Ouvrez Studio d’export → Sauvegarde / Projet et cliquez sur Télécharger le ZIP Game-Ready pour empaqueter sprites, palettes, tilesets/tilemaps et modèles .glb éventuels.',
        'Pour échanger avec d’autres logiciels pixel art, exportez en .aseprite, .psd ou .px en plus du .pxlb.json, ou activez Google Drive.',
      ],
      tip: 'Les projets supprimés restent 3 jours dans la Corbeille de la Galerie avant suppression définitive.',
    },
  ],
  themes: [
    {
      heading: 'Thèmes intégrés, 12 jetons couleur & ressources perso',
      location: 'Paramètres → Apparence → Thème et Icônes et police personnalisées',
      body: 'Personnalisez en temps réel panneaux, biseaux, fond du canevas, icônes et police d’interface de PXLB Studio.',
      items: [
        'Préréglages & éditeur 12 jetons : Passez entre PXLB Dark, PXLB Classic Gray, Dark Citrus ou Personnalisé pour ajuster bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk et focus en direct.',
        'Packs d’icônes PNG : Remplacez des icônes individuelles via la grille filtrable, importez un lot PNG/ZIP ou repérez les emplacements non remplacés.',
        'Police UI (.ttf) : Chargez directement n’importe quelle police TrueType (.ttf) (compatible Custom/font/ et dossiers hérités Pixquare/themes/Custom/).',
      ],
      steps: [
        'Dans Paramètres → Apparence, partez d’un thème comme PXLB Dark puis ajustez accent, viewport et bevelHi.',
        'Faites défiler vers Icônes et police personnalisées pour importer une police pixel .ttf ou vos icônes PNG.',
      ],
      tip: 'Veillez à conserver un contraste net entre panel, border, text et muted afin de lire aisément les fines lignes de la Timeline.',
    },
    {
      heading: 'Thèmes communautaires & Complet vs Couleurs uniquement',
      location: 'Paramètres → Aparence → Thèmes de la communauté',
      body: 'Parcourez et téléchargez des thèmes créés par la communauté, testez des archives .zip locales et basculez de style sans risque.',
      items: [
        'Catalogue & import .zip : Filtrez par recherche, consultez les badges d’actifs (Couleurs, Icônes, Police) et schémas clair/sombre, ou importez un .zip local.',
        'Appliquer vs Couleurs uniquement : Appliquer charge le pack entier (couleurs + icônes + police) ; Couleurs uniquement ne modifie que la palette en préservant vos icônes et police actuelles.',
        'Gestion locale : Changez rapidement entre thèmes téléchargés ou supprimez ceux dont vous n’avez plus besoin.',
      ],
      steps: [
        'Dans Paramètres → Apparence → Thèmes de la communauté, cliquez sur Télécharger pour un pack du catalogue.',
        'Passez sur Téléchargés puis cliquez sur Appliquer ou sur Couleurs uniquement selon votre préférence.',
      ],
      tip: 'Pour vérifier un zip local, cliquez directement sur Importer .zip... : toute archive sans theme.json ni colors.json est rejetée sans perturber l’éditeur.',
    },
    {
      heading: 'Empaqueter et partager votre propre thème (archive .zip)',
      location: 'Paramètres → Apparence → Thèmes de la communauté → Empaqueter et contribuer un thème',
      body: 'Assemblez vos couleurs actives, icônes optionnelles et police .ttf dans un fichier validé <id>-theme.zip prêt à être partagé.',
      items: [
        'Formulaire & contrôle en direct : Renseignez nom, slug ID kebab-case, auteur, version SemVer (ex. 1.0.0) et description, puis cochez les icônes et la police à inclure.',
        'Vérification de taille : Vérifie les champs obligatoires et s’assure que l’archive reste sous la limite des 8 Mio.',
        'Export, test local & envoi : Téléchargez <id>-theme.zip, enregistrez-le dans Téléchargés pour le tester en direct, copiez theme.json ou envoyez-le via support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Finalisez vos 12 jetons couleur et ressources optionnelles dans Paramètres → Apparence.',
        'Dépliez « Empaqueter et contribuer un thème », remplissez nom, ID, auteur et version (ex. 1.0.0) jusqu’au statut Prêt.',
        'Cliquez sur Enregistrer dans Téléchargés pour tester puis téléchargez <id>-theme.zip.',
      ],
      tip: 'Si le pack dépasse 8 Mio à cause d’icônes haute résolution ou d’une grosse police, décochez ces éléments ou réduisez les icônes en PNG 16×16 / 24×24.',
    },
  ],
  shortcuts: [
    {
      heading: 'Raccourcis par défaut des outils, de l’édition et de la vue',
      location: 'Canevas · Référence des raccourcis (?) · Paramètres → Raccourcis',
      body: 'Les outils principaux, commandes d’édition, actions de calques et contrôles de lecture suivent des raccourcis multiplateformes cohérents (Mod = Ctrl sous Windows/Linux ou ⌘ sous macOS).',
      items: [
        'Outils : B (Pinceau), E (Gomme), L (Ligne), R (Forme), S (Sélection), G (Remplissage), I (Pipette), M ou V (Déplacer), H (Main / Panoramique). Maintenez Espace (Space) sur le canevas pour déplacer temporairement.',
        'Édition & sélection : Mod+Z (Annuler), Mod+Y ou Ctrl/⌘+Maj+Z (Rétablir), Mod+A (Tout sélectionner), Mod+C (Copier), Mod+X (Couper), Mod+V (Coller), Mod+T (Transformation libre), Suppr/Retour arrière (Effacer la sélection).',
        'Pinceau & affichage : [ / ] (Réduire/Agrandir pinceau), Q (Menu rapide), Tab (Mode sans interface), Mod+0 (Ajuster à l’écran), ? (Ouvrir l’aide des raccourcis).',
        'Modificateurs de forme et superposition : Maj (Contraindre 1:1 / 45°), Alt (Pivoter dans Forme), Entrée (Valider courbe/polyligne/transformation), Échap (Annuler superposition ou fenêtre).',
      ],
      steps: [
        'Appuyez sur ? à tout moment sur le canevas (ou cliquez sur Raccourcis clavier dans ce guide) pour consulter vos touches actives.',
        'Utilisez Espace + glisser pour parcourir le zoom et [ / ] pour changer la taille sans quitter votre pixel.',
      ],
      tip: 'Espace maintenu active le panoramique temporaire ; la lecture/pause de l’animation est assignée à P par défaut, et non à Espace.',
    },
    {
      heading: 'Raccourcis de calques & lecture Timeline',
      location: 'Panneau Timeline · Paramètres → Raccourcis (Calques & Timeline)',
      body: 'Naviguez rapidement entre images et calques grâce aux touches simples de Timeline et aux raccourcis Shift/Alt.',
      items: [
        'Calques : Maj+N (Nouveau calque), Maj+D (Dupliquer), Maj+M (Fusionner vers le bas), Maj+V (Visibilité), Alt+↑ (Calque supérieur), Alt+↓ (Calque inférieur).',
        'Navigation & lecture : Virgule , (Image précédente), Point . (Image suivante) et P (Lire / Mettre en pause).',
      ],
      steps: [
        'Alternez entre trait et ombres avec Alt+↑ / Alt+↓ en vous repérant au flash du calque actif.',
        'Parcourez image par image avec , et . puis appuyez sur P pour valider le rythme réel.',
      ],
      tip: 'Lorsqu’une superposition active est ouverte (Transformation libre, Courbe Bézier ou Polyligne), Entrée valide et Échap annule avant les raccourcis d’outils.',
    },
    {
      heading: 'Personnalisation des touches & gestion des conflits',
      location: 'Paramètres → Raccourcis',
      body: 'Réattribuez les 30 commandes personnalisables selon vos habitudes ou votre pavé de raccourcis externe.',
      items: [
        'Saisie interactive : Cliquez sur n’importe quelle ligne dans Paramètres → Raccourcis et appuyez sur la touche ou combinaison Mod/Alt/Maj souhaitée.',
        'Résolution automatique : Affecter une touche déjà utilisée libère proprement l’ancienne action et met le changement en évidence.',
        'Dissocier & réinitialiser : Effacez une touche individuelle ou restaurez les valeurs par défaut à tout moment.',
      ],
      steps: [
        'Ouvrez Paramètres → Raccourcis (ou passez par le bouton Raccourcis clavier en haut de ce guide).',
        'Sélectionnez l’action à modifier et appuyez sur la nouvelle combinaison.',
        'Revenez sur le canevas et appuyez sur ? pour vérifier la mise à jour.',
      ],
      tip: 'Les touches structurelles du canevas (Espace panoramique, Maj contrainte, Entrée valider, Échap annuler, Suppr effacer) restent réservées.',
    },
  ],
  workflows3d: [
    {
      heading: '2D classique prioritaire & bascule 2D / 3D en barre supérieure',
      location: 'Sélecteur supérieur (2D / 3D) · Sous-barre (Faces 2D / Vue 3D) · Panneau Canvases',
      body: 'PXLB Studio garde l’édition 2D classique de sprites, tilesets et tilemaps au premier plan tout en offrant un espace Six-Face Pixel-to-3D additif dans le même ProjectDocument.',
      items: [
        'Activation par indicateur : Le basculement 2D ↔ 3D et l’export .glb apparaissent uniquement lorsque NEXT_PUBLIC_PXLB_3D_ENABLED est actif et restent masqués dans les builds 2D pures.',
        'Entrée 2D non destructive : Passer en 3D propose de copier votre vue de face 2D (jusqu’à 256px par axe) sur la face Avant (+Z) tout en gardant vos calques 2D et le modèle volumétrique séparés.',
        'Dimensions du volume & minimap en croix : Ajustez Largeur × Hauteur × Profondeur jusqu’à 256px et naviguez entre les 6 faces (Avant +Z, Arrière -Z, Droite +X, Gauche -X, Haut +Y, Bas -Y) depuis le panneau Canvases.',
      ],
      steps: [
        'Dessinez votre vue de face proprement en mode 2D classique.',
        'Cliquez sur 3D dans la barre supérieure et confirmez la copie vers la face Avant (+Z) du mode volumétrique Six-Face.',
        'Alternez entre Faces 2D (pour peindre les vues orthographiques) et Vue 3D (pour orbiter et inspecter les voxels).',
      ],
      tip: 'Revenir en 2D conserve intactes vos données volumétriques Six-Face dans `.pxlb.json` sans jamais modifier vos calques 2D classiques.',
    },
    {
      heading: 'Six faces orthographiques, Provenance, Pelure d’oignon croisée & Miroir',
      location: 'Bandeau Six-Face · Panneau Canvases volumétriques · Menu Pelure d’oignon',
      body: 'Construisez des proportions multi-vues précises sur six axes orthographiques avec badges de provenance, miroir opposé et guides d’alignement réservés à l’éditeur.',
      items: [
        'Provenance & actions par face : Chaque face indique Dessinée (Drawn), Auto-miroir (Auto-mirrored) ou Vide (Empty) ; basculez Visible, Mirror face opposée, Materialize pour éditer une face miroir en pixels propres, ou Clear.',
        'Pelure d’oignon croisée & Guides d’alignement : Projetez les silhouettes translucides des faces adjacentes ou opposées (Off, Adjacent, Opposite, All) avec opacité réglable et guides de bordure — aides d’édition strictement non exportées.',
        'Symétrie & coque alpha : Activez le miroir automatique des faces opposées manquantes et Preserve translucent pour conserver les voxels semi-transparents en bordure.',
      ],
      steps: [
        'Peignez votre silhouette sur Avant (+Z), puis sélectionnez Droite (+X) ou Haut (+Y) dans le bandeau Six-Face.',
        'Ouvrez Pelure d’oignon, choisissez Adjacent ou All, et alignez hauteur et profondeur sur les repères fantômes.',
        'Cliquez sur Materialize sur une face en auto-miroir dès que vous souhaitez des détails asymétriques.',
      ],
      tip: 'La pelure d’oignon croisée et les guides d’alignement sont des aides visuelles pures et ne contaminent jamais les voxels reconstruits ni les exports `.glb`.',
    },
    {
      heading: 'Algorithmes de reconstruction, Sync explicite & Export 3D GLB',
      location: 'Contrôles latéraux 3D · Barre viewport 3D · Studio d’export → Modèle 3D (.glb)',
      body: 'Reconstruisez des maillages voxel optimisés (greedy-meshed) via Visual Hull ou Carve & Fill avec contrôle explicite de synchronisation, inspection à 360° et export binaire .glb.',
      items: [
        'Algorithmes & remplissage interne : Choisissez Visual Hull (intersection de silhouettes orthographiques) ou Carve & Fill, combinés aux modes Hollow, Solid ou Shell (épaisseur réglable).',
        'Priorité des couleurs : Résolvez les intersections multi-vues via Nearest surface, Average visible, Priority axis ou Front priority.',
        'Contrat explicite Reconstruct 3D : Surveillez l’état de synchronisation (Empty, In sync, 2D pending, 3D ahead, Diverged) et cliquez sur Reconstruct 3D pour rebâtir la géométrie voxel depuis vos faces peintes.',
        'Inspection 3D & export GLB (.glb) : Orbite libre à 360°, vues rapides Droite/Gauche/Dessous, Rotation 90°, bascule Axes/Modèle et export binaire .glb depuis Studio d’export → Modèle 3D (.glb) ou dans le Game-Ready ZIP.',
      ],
      steps: [
        'Sélectionnez Visual Hull ou Carve & Fill, un remplissage Hollow/Solid/Shell et une règle de priorité des couleurs.',
        'Cliquez sur Reconstruct 3D dès que le statut affiche 2D pending pour mettre à jour les voxels.',
        'Inspectez le modèle sous tous les angles puis exportez un .glb pour Godot, Unity ou Blender.',
      ],
      tip: 'Peignez au moins une face orthographique et exécutez Reconstruct 3D avant d’exporter en .glb afin que le modèle contienne des voxels actifs.',
    },
  ],
}
