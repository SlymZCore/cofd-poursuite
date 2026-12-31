export const ENVS = {
  urbain: "Rue et toits", batiment: "Bâtiment", nature: "Nature", humains: "Humains",
  route: "Véhicules", souterrain: "Souterrain", surnaturel: "Surnaturel"
};

// [nom, description, approches (attribut+compétence), modificateur, conséquence d'un échec, dégâts : c = contondants, l = létaux]
export const OBSTACLES = {
  urbain: [
    ["Grillage", "Trois mètres de grillage barrent la ruelle.", "str+athletics dex+athletics wit+streetwise", 0, "Le pantalon s’accroche aux barbelés et la chair avec.", "l1"],
    ["Bennes renversées", "Des poubelles viennent de rouler en travers du passage.", "dex+athletics str+athletics", 0, "Chute dans les ordures : le personnage est Renversé."],
    ["Carrefour en pleine circulation", "Le feu est vert, et pas pour les piétons.", "wit+athletics dex+athletics res+athletics", -1, "Un pare-chocs le cueille à la hanche.", "c2"],
    ["D’un toit à l’autre", "Quatre mètres de vide, cinq étages plus bas une cour.", "str+athletics dex+athletics res+athletics", -2, "Réception ratée sur la corniche.", "c2"],
    ["Escalier de secours", "L’échelle rouillée est coincée à mi-hauteur.", "str+athletics dex+larceny int+crafts", 0, "Un barreau cède et le métal rouillé entaille la main.", "l1"],
    ["Chantier", "Échafaudages, trous béants et câbles qui traînent.", "dex+athletics wit+crafts", -1, "Un pied dans le vide, le reste contre une poutre.", "c2"],
    ["Dédale de ruelles", "Toutes les cours se ressemblent, une sur deux est sans issue.", "wit+streetwise int+investigation wit+survival", 0, "Mauvaise cour : il faut revenir sur ses pas."],
    ["Chien de garde", "La cour est à lui, et sa chaîne est plus longue que prévu.", "pre+animalKen wit+animalKen dex+athletics", 0, "Les crocs se referment sur le mollet.", "l1"],
    ["Verrière", "Le toit du passage est en verre, et il craque.", "dex+athletics com+stealth wit+crafts", -1, "Le pied passe à travers.", "l1"],
    ["Rue en travaux", "Tranchée ouverte, plaques métalliques et bitume frais.", "dex+athletics wit+streetwise", 0, "Les chaussures collent au bitume : précieuses secondes perdues."],
    ["Ligne de métro aérienne", "Traverser les voies est le plus court. Le prochain train aussi arrive vite.", "wit+athletics res+athletics", -2, "Il se jette de côté au dernier instant, contre le ballast.", "c2"],
    ["Porte cochère", "Un digicode, une lourde porte, et la cour qui donne sur l’autre rue.", "dex+larceny str+athletics man+subterfuge", 0, "La porte tient bon. Il faut faire le tour."],
    ["Fontaine et pavés mouillés", "La place entière est une patinoire.", "dex+athletics com+athletics", 0, "Il finit à plat dos : Renversé."],
    ["Quai et péniches", "Sauter de pont en pont évite le long détour par la passerelle.", "dex+athletics str+athletics", -1, "Il tombe à l’eau : trempé, lourd et ralenti."]
  ],
  batiment: [
    ["Porte verrouillée", "Une porte de service, fermée à clé.", "str+athletics dex+larceny", 0, "L’épaule encaisse mieux que le verrou.", "c2"],
    ["Cage d’escalier", "Huit étages, les marches quatre à quatre.", "sta+athletics dex+athletics", 0, "Il rate une marche et dévale la volée.", "c2"],
    ["Ascenseur qui se ferme", "Deux battants, un mètre, une seconde.", "dex+athletics wit+athletics", 0, "Trop tard : il reste l’escalier."],
    ["Cuisine de restaurant", "Sol gras, casseroles bouillantes, cuisiniers furieux.", "dex+athletics pre+intimidation wit+subterfuge", -1, "Une marmite se renverse sur lui.", "l1"],
    ["Bureaux en open space", "Un labyrinthe de cloisons et de chaises à roulettes.", "wit+athletics dex+stealth", 0, "Il s’étale par-dessus une imprimante : Renversé."],
    ["Alarme incendie", "Sirènes, gicleurs, et tout l’étage qui sort en même temps.", "com+athletics str+athletics wit+computer", -1, "Le flot des évacués l’emporte dans l’autre sens."],
    ["Coupure de courant", "Plus aucune lumière, sauf les blocs de secours.", "wit+stealth com+survival", -1, "Il heurte de plein fouet un montant de porte.", "c2"],
    ["Baie vitrée", "Dehors, c’est de l’autre côté.", "str+athletics res+athletics dex+larceny", -1, "Le verre cède, la peau aussi.", "l1"],
    ["Entrepôt encombré", "Des palettes empilées jusqu’au plafond, instables.", "str+athletics wit+crafts dex+athletics", 0, "Une caisse lui tombe dessus.", "c2"],
    ["Couloir d’hôpital", "Brancards, chariots et personnel à éviter.", "dex+athletics wit+medicine pre+persuasion", 0, "Il percute un chariot, tout le service se retourne."],
    ["Portique de sécurité", "Badges, tourniquets et vitres blindées.", "dex+athletics dex+larceny int+computer", 0, "Le tourniquet se bloque et le retient."],
    ["Conduit technique", "Étroit, sombre, mais il débouche au bon endroit.", "dex+athletics sta+athletics int+crafts", -1, "Une arête de tôle lui ouvre l’avant-bras.", "l1"]
  ],
  nature: [
    ["Rivière", "Le courant est vif et les pierres couvertes d’algues.", "str+athletics sta+survival wit+survival", -1, "Le courant l’emporte vingt mètres plus bas.", "c2"],
    ["Ronciers", "Un mur d’épines aussi haut qu’un homme.", "sta+athletics wit+survival res+survival", 0, "Il en ressort en sang.", "l1"],
    ["Pente d’éboulis", "Chaque pas décroche une cascade de pierres.", "dex+athletics wit+survival", -1, "La pente se dérobe et l’entraîne.", "c2"],
    ["Marécage", "La terre a l’air ferme. Elle ne l’est pas.", "sta+athletics wit+survival", -1, "Il s’enfonce jusqu’aux cuisses : Immobilisé un instant."],
    ["Arbre abattu", "Un tronc énorme en travers du sentier.", "str+athletics dex+athletics", 0, "Un pied pris dans les branches : Renversé."],
    ["Fourrés épais", "On ne voit pas à deux mètres.", "wit+survival int+investigation com+stealth", 0, "Il perd la piste et tourne en rond."],
    ["Ravin", "Trois mètres de large, davantage de profondeur.", "str+athletics res+athletics wit+survival", -2, "Il s’accroche au bord et se hisse, meurtri.", "c2"],
    ["Animal dérangé", "Un sanglier, une laie peut-être. Elle charge.", "wit+animalKen dex+athletics com+animalKen", -1, "Les défenses lui ouvrent la cuisse.", "l1"],
    ["Champ de maïs", "Les tiges se referment derrière chaque passage.", "wit+survival dex+stealth sta+athletics", 0, "Il débouche du mauvais côté."],
    ["Lac gelé", "La glace chante sous les pas.", "dex+athletics com+survival int+science", -2, "La glace cède : eau glacée jusqu’à la taille.", "c2"],
    ["Nid de guêpes", "Au ras du sol, et quelqu’un vient de marcher dessus.", "res+survival sta+athletics", 0, "Une dizaine de piqûres.", "c2"],
    ["Clôture électrique", "Un fil, un cliquètement régulier, des vaches indifférentes.", "dex+athletics wit+crafts", 0, "La décharge lui coupe les jambes.", "c2"],
    ["Paroi rocheuse", "Six mètres à grimper, ou un très long détour.", "str+athletics dex+athletics wit+survival", -1, "La prise s’effrite.", "c2"],
    ["Vieux piège", "Un collet, une mâchoire rouillée : un braconnier est passé là.", "wit+survival wit+investigation dex+athletics", -1, "Le métal se referme.", "l1"]
  ],
  humains: [
    ["Foule compacte", "Un marché, une sortie de concert : personne ne s’écarte.", "str+athletics wit+streetwise pre+intimidation", 0, "La foule se referme et le garde prisonnier."],
    ["Patrouille de police", "Deux agents, et courir attire l’œil.", "man+subterfuge com+stealth wit+streetwise", -1, "« Vous, là ! » Il faut perdre du temps à s’expliquer ou à les semer."],
    ["Bon Samaritain", "Un passant décide de s’interposer.", "pre+intimidation man+persuasion str+brawl", 0, "Un croche-pied : Renversé."],
    ["Manifestation", "Banderoles, fumigènes et cordon de CRS.", "man+socialize wit+politics str+athletics", -1, "Pris entre les deux lignes, il reçoit un coup de matraque.", "c2"],
    ["Bande du quartier", "C’est leur trottoir. Ils veulent savoir ce qui se passe.", "pre+streetwise pre+intimidation man+persuasion", -1, "L’un d’eux frappe d’abord et demande ensuite.", "c2"],
    ["Cortège de mariage", "Toute la famille occupe la rue, et trinque.", "man+socialize dex+athletics", 0, "On l’embrasse, on le retient, on lui tend un verre."],
    ["Livreurs avec une vitre", "Cliché, mais bien réel : deux hommes, une grande plaque de verre.", "dex+athletics wit+athletics", 0, "Il passe au travers.", "l1"],
    ["Touristes", "Un groupe entier recule pour prendre une photo.", "wit+athletics pre+expression man+persuasion", 0, "Il en renverse trois et tombe avec : Renversé."],
    ["Vigile zélé", "Un agent de sécurité lui barre la sortie.", "man+subterfuge pre+intimidation str+brawl", 0, "Une clé de bras le retient quelques secondes."],
    ["Sortie d’école", "Des enfants partout. Hors de question d’en blesser un.", "com+athletics wit+empathy", -1, "Il freine net et laisse filer de précieux mètres."],
    ["Bagarre générale", "Un bar se vide sur le trottoir, à coups de poing.", "dex+brawl wit+streetwise com+stealth", 0, "Une bouteille perdue trouve son crâne.", "c2"],
    ["Témoin qui filme", "Un téléphone est braqué sur la scène.", "man+subterfuge com+stealth pre+intimidation", 0, "Son visage est en ligne avant la fin de la rue : complication à venir."],
    ["Procession", "Des fidèles avancent en silence, cierges à la main.", "com+socialize int+occult dex+stealth", 0, "Des mains indignées l’agrippent."],
    ["Complice inattendu", "Quelqu’un crie une direction. La bonne ?", "wit+empathy com+investigation", 0, "C’était un mensonge : il part du mauvais côté."]
  ],
  route: [
    ["Feu rouge", "Le croisement est encombré et personne ne ralentit.", "wit+drive res+drive", -1, "Un choc latéral le secoue.", "c2"],
    ["Contresens", "Le chemin le plus court est à sens unique, dans l’autre sens.", "dex+drive com+drive", -2, "Il évite le camion, pas la glissière.", "c2"],
    ["Embouteillage", "Tout est à l’arrêt, sauf le trottoir.", "wit+drive int+streetwise", 0, "Coincé entre deux utilitaires."],
    ["Virage en épingle", "La route tourne beaucoup plus que prévu.", "dex+drive wit+drive", -1, "Tête-à-queue, moteur calé."],
    ["Chaussée glissante", "Pluie, huile ou verglas : les roues n’accrochent plus.", "dex+drive com+drive", -1, "La voiture part en glissade contre un poteau.", "c2"],
    ["Passage à niveau", "Les barrières descendent, le train siffle.", "res+drive wit+drive", -2, "Il pile. Les wagons défilent, interminables."],
    ["Zone de travaux", "Cônes, voie unique et un engin qui manœuvre.", "dex+drive wit+crafts", 0, "Un pneu éclate sur la ferraille."],
    ["Pont levant", "Le tablier commence à se dresser.", "res+drive str+drive int+science", -2, "L’atterrissage est brutal.", "c2"],
    ["Ruelle trop étroite", "Ça passe. Probablement.", "dex+drive com+drive", 0, "Les deux rétroviseurs et un phare y restent."],
    ["Barrage routier", "Deux véhicules en travers, des gyrophares.", "wit+drive man+subterfuge wit+streetwise", -1, "La carrosserie ouvre le passage, le conducteur encaisse.", "c2"],
    ["Parking souterrain", "Rampe en spirale, piliers et angles morts.", "dex+drive wit+stealth", 0, "Un pilier l’arrête net.", "c2"],
    ["Animal sur la route", "Deux yeux brillent dans les phares.", "wit+drive com+drive", 0, "Coup de volant, fossé."]
  ],
  souterrain: [
    ["Égout inondé", "L’eau arrive à la taille et le courant tire.", "str+athletics sta+athletics", -1, "Il boit la tasse. Il en sera Malade."],
    ["Embranchement", "Quatre tunnels, aucun panneau.", "wit+survival int+investigation wit+streetwise", 0, "Cul-de-sac. Il revient sur ses pas."],
    ["Boyau étroit", "Il faut vider ses poumons pour passer.", "dex+athletics res+athletics", -1, "Coincé, il s’arrache la peau pour se dégager.", "l1"],
    ["Voies du métro", "Le troisième rail bourdonne, un phare approche.", "wit+athletics com+athletics", -2, "Il se plaque dans une niche, soufflé par la rame.", "c2"],
    ["Plafond instable", "La poussière tombe à chaque pas.", "dex+athletics wit+crafts", -1, "Une pierre se détache.", "c2"],
    ["Noir complet", "La lampe s’éteint au pire moment.", "wit+survival com+stealth", -2, "Il court droit dans un mur.", "c2"],
    ["Grille scellée", "Les barreaux sont vieux, mais il y en a beaucoup.", "str+athletics dex+larceny int+crafts", 0, "Le métal rouillé l’entaille.", "l1"],
    ["Colonie de rats", "Le sol bouge.", "com+animalKen res+athletics", 0, "Ils grimpent, ils mordent.", "l1"],
    ["Poche de gaz", "Une odeur d’œuf pourri, puis plus d’odeur du tout.", "sta+survival int+science", -1, "La tête lui tourne : Étourdi."],
    ["Puits", "Un trou au milieu du passage, une planche pour pont.", "dex+athletics com+athletics", -1, "La planche casse ; il se rattrape au rebord.", "c2"],
    ["Ossuaire", "Les os roulent sous les pieds, et le bruit porte loin.", "dex+stealth dex+athletics com+occult", 0, "Une pile s’effondre et l’ensevelit à moitié : Renversé."],
    ["Squatteurs des tunnels", "Ils vivent ici et n’aiment pas les visiteurs.", "pre+streetwise man+persuasion pre+intimidation", 0, "Une main l’agrippe dans le noir."]
  ],
  surnaturel: [
    ["Rue qui n’existe pas", "Cette impasse n’était pas là hier.", "wit+occult int+streetwise", -1, "Il en ressort trois rues plus loin, sans savoir comment."],
    ["Brouillard anormal", "Il se lève d’un coup, et il chuchote.", "com+occult wit+survival", -1, "La voix imite quelqu’un qu’il connaît. Il la suit un instant."],
    ["Présence froide", "Quelque chose d’invisible occupe le couloir.", "res+occult com+athletics", -1, "Le froid traverse la poitrine.", "c2"],
    ["Boucle", "Il repasse devant la même porte. Encore.", "int+occult wit+investigation", -1, "Un tour de plus dans la boucle."],
    ["Meute d’ombres", "Elles courent à côté de lui, un peu en retrait.", "com+athletics pre+occult", -2, "L’une d’elles le griffe au passage.", "l1"],
    ["Seuil gardé", "Un symbole barre la porte et l’air s’épaissit.", "int+occult res+occult str+athletics", -1, "Le symbole brûle la paume.", "l1"],
    ["Corbeaux", "Des dizaines, muets, sur chaque rebord. Puis ils s’envolent ensemble.", "com+animalKen dex+athletics", 0, "Becs et griffes au visage.", "l1"],
    ["Souvenir d’un mort", "La scène d’un meurtre se rejoue au milieu du passage.", "com+empathy int+occult", 0, "Il s’arrête malgré lui pour regarder."],
    ["Mannequins", "La vitrine est vide. Ils sont dans la rue.", "wit+stealth com+athletics res+occult", -1, "Des doigts de plastique lui serrent la cheville : Renversé."],
    ["Pas de trop", "Un pas de plus que les siens résonne derrière lui.", "com+athletics wit+empathy", 0, "Il se retourne. Il ne fallait pas."],
    ["Lumières qui meurent", "Les réverbères s’éteignent un à un, dans le sens de la course.", "wit+occult sta+athletics", -1, "Le noir le rattrape et il chute.", "c2"],
    ["Porte vers ailleurs", "Derrière cette porte, un ciel qui n’est pas le bon.", "res+occult wit+athletics", -2, "Il en revient l’oreille en sang.", "l1"]
  ]
};

export const TWISTS = [
  ["La visibilité est mauvaise.", -1], ["Le bruit couvre tout.", -1], ["Le sol est glissant.", -1],
  ["Un point de côté arrive au pire moment.", -1], ["Tout se passe dans un espace très resserré.", -1],
  ["Un débris vient de tomber en travers.", -1], ["Quelqu’un a déjà ouvert la voie.", 1],
  ["Un raccourci évident se présente.", 1], ["La pente aide.", 1], ["L’obstacle est moins sérieux qu’il n’en a l’air.", 1]
];
