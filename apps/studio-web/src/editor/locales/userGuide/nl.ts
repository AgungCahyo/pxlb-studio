import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_NL: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Linker schuifbalk, Snelgereedschap en Penseel-engine',
      location: 'Bovenste werkbalk · Linker schuifbalk · Contextuele actiebalk (boven het canvas)',
      body: 'Combineer directe Grootte-/Dekkingsschuiven op de linker balk met gespecialiseerde penseelmodi in de contextuele balk voor strakke pixels, dithering, aquarelmenging of pixelstempels.',
      items: [
        'Grootte- & Dekkingsschuiven: Penseelgrootte loopt van 1–32px (tik op de px-uitlezing voor formaatbladwijzers of veeg horizontaal / klik op het bordpictogram voor het volledige 1–32px Groottebord). Dekking loopt van 0–100%; bij 0% dekking werkt het penseel als een niet-destructieve gum.',
        'Schuif-snelgereedschap: De ronde knop tussen Grootte en Dekking activeert je ingestelde snelgereedschap (standaard Pipet). Tik om te wisselen, of houd ingedrukt (>180 ms) voor een tijdelijke wissel die bij loslaten terugkeert.',
        '9 Penseelmodi: Vierkant, Rond, Dither (Bayer 4×4, Diagonaal, H-streep, V-streep, Ruis-patronen), Spray, Spray met dekking, Chaos, Contour (vrije lasso-vulling), Vervagen (3×3 radiale vervaging, ook ondersteund op Gum) en Aangepast (pixelstempel vastgelegd uit een selectie met Uitgelijnde of Continue tussenruimte).',
        'Lijnverfijning: Schakel Pixel-Perfect in op 1px-penselen om ongewenste L-hoeken te voorkomen, stel de Stabilizer in voor vloeiende bochten of zet Aquarel-modus aan om overlappende streken netjes te mengen.',
      ],
      steps: [
        'Selecteer Penseel (B) in de bovenste balk en kies een basisformaat via de linker schuifbalk of het Groottebord.',
        'Schakel Pixel-Perfect in op de contextuele actiebalk wanneer je strakke 1px-lijnkunst tekent.',
        'Om snel met patronen te schaduwen, zet je de penseelmodus op Dither en kies je Bayer 4×4 of Diagonaal.',
        'Om een herbruikbaar spritedetail te stempelen, selecteer je pixels met Selectie (S), sla je een Aangepast penseel op bij Vooraf ingestelde objecten/penselen en schilder je in Aangepast → Uitgelijnd of Continu.',
      ],
      tip: 'Houd het Snelgereedschap tussen de schuiven >180 ms ingedrukt om een kleur te meten met het Pipet of een foutieve pixel te gummen, en laat los om direct terug te springen naar je vorige gereedschap.',
    },
    {
      heading: 'Lijnen, Curven, Polylijnen, Vormen & Emmertje',
      location: 'Bovenste balk (Lijn, Vorm, Vullen) · Contextuele actiebalk · Vormmodifiers linker balk',
      body: 'Bouw geometrische sprites, isometrische tiles en verlopende vullingen nauwkeurig met hoek-snapping, bewerkbare curvegrepen en vectorachtige gradiëntvullingen.',
      items: [
        'Lijn- & Curvemodi: Rechte lijnen met optionele Perfecte hoek isometrische snapping (0°, 26.565° 2:1 isometrisch, 45°, 63.435° 1:2 en 90°), live 2-greeps Bézier-curvemodus (dubbeltik met één punt voor snelle rechte of enkelvoudige bocht) en optionele automatische anti-aliasing.',
        'Polylijn-koppeling: Schakel Snelvorm vasthouden in bij Instellingen → Invoer & gereedschap en pauzeer kort aan het einde van een Lijn om verbonden segmenten aan te sluiten; druk op Enter / Voltooien om vast te leggen of Escape om te annuleren.',
        'Vormgereedschap: Teken gevulde of omlijnde Rechthoeken, Afgeronde rechthoeken (Hoekradius), Ellipsen/Cirkels of Veelhoeken (3+ zijden). Houd Shift ingedrukt (of kies 1:1) voor perfecte verhoudingen, wissel tussen Hoek- en Midden-slepen en houd Alt ingedrukt of gebruik Verplaatsen/Roteren op de linker balk tijdens het slepen.',
        'Emmertje & Verloopvulling: Schakel tussen Effen of Lineair/Radiaal verloop (sleep richtingsvector met optionele 45°-snap en Bayer 4×4 / Ruis / H-streep dithering), Aangrenzend vs Globaal, Diagonale hoekkoppeling, Tolerantie (0–64) en Huidige vs Zichtbare lagen.',
      ],
      steps: [
        'Kies Lijn (L) en zet Perfecte hoek aan in de contextuele actiebalk om strakke 2:1 isometrische randen te tekenen.',
        'Wissel naar Vorm (R), kies Veelhoek met 6 zijden en Gevuld, houd daarna Alt ingedrukt (of tik op Roteren links) tijdens het slepen om een zeshoek netjes uit te lijnen.',
        'Selecteer Emmertje (G), schakel naar Lineair verloop met Bayer 4×4 dither en sleep diagonaal over lucht of vloer voor een directe dither-overgang.',
      ],
      tip: 'Je kunt ook het actieve of vorige kleurstaal rechtstreeks vanuit de bovenste balk op elk pixelgebied slepen voor een onmiddellijke vulling.',
    },
    {
      heading: 'Selecties, Vrij transformeren, RotSprite & Vloeibaar maken',
      location: 'Bovenste balk (Selectie S, Verplaatsen M, Vloeibaar maken) · Selectie-optiebalk · Sneltoets Mod+T',
      body: 'Isoleer gebieden met booleaanse selectiemaskers, bewerk pixels met scherpe pixel-artrotatie, vervorm silhouetten of zet uitsneden over tussen projecten.',
      items: [
        '5 Selectietypes & 5 Booleaanse modi: Kies Rechthoek, Ellips, Vrije lasso, Veelhoek (klik hoeken, dubbelklik of Toepassen om te sluiten) of Toverstaf (Aangrenzend/Globaal, Tolerantie 0–64, Huidige/Alle lagen). Combineer met Vervangen, Toevoegen, Aftrekken, Doorsnijden of XOR en pas de dekking van de selectierand aan.',
        'Transformeren (Mod+T): Sleep randen/hoeken om te Verplaatsen, Schalen of Scheeftrekken; sleep hoeken in 4-punts Perspectief; schakel RotSprite pixel-artrotatie in; verschuif 1px met de D-pad op het scherm; Spiegel H/V; of lijn uit.',
        'Klembord tussen werken: Kopieer (Mod+C) of Knip (Mod+X) selecties en Plak (Mod+V) in hetzelfde document of tussen verschillende werken in de Galerij; zet "Plakken op oorspronkelijke coördinaten" aan in Instellingen → Invoer & gereedschap bij het uitlijnen van frames of lagen.',
        'Vloeibaar maken: Vervorm silhouetten organisch met Duwen, Uitbreiden of Krimpen voordat je afzonderlijke pixels verfijnt.',
      ],
      steps: [
        'Kies Selectie (S), zet Toverstaf op Vervangen, tik op de lege of effen achtergrond en klik op Omkeren in de optiebalk om het personage te isoleren.',
        'Druk op Mod+T voor Vrij transformeren, zet RotSprite aan in de optiebalk en sleep de rotatiegreep voor schonere hoeken dan ruwe nearest-neighbor rotatie.',
        'Druk op Enter om vast te leggen of op Escape om de transformatie te annuleren zonder pixelverlies.',
      ],
      tip: 'Zet "Plakken op oorspronkelijke coördinaten" aan bij Instellingen → Invoer & gereedschap wanneer je voorwerpen of ledematen tussen frames of lagen kopieert.',
    },
    {
      heading: 'Overige gereedschappen, Aanpassingen, Effecten & Hulplijnen',
      location: 'Bovenste balk → Extra gereedschappen (⋯) · Werkruimtepanelen',
      body: 'Gebruik niet-destructieve voorbeeldeffecten, kleurbewerkingen, rasters, symmetrie, tekststempels en celhulpmiddelen gegroepeerd in vier categorieën onder Extra gereedschappen.',
      items: [
        'Project & Canvas: Projecteigenschappen (canvasformaat + Indexed8/RGBA8-conversie), Canvasformaat wijzigen (B/H, Oorsprong X/Y, 9-ankers uitlijning, Schalen aan/uit, Verhouding vergrendelen) en Hulplijnen & Rasters (Pixelraster-zoomdrempel, Rechthoekig, Isometrisch en tot 3-punts Perspectiefraster met snapprioriteit).',
        'Kleur & Aanpassingen: Kleur aanpassen (tint/verzadiging/lichtheid), Niveaus (RGB/R/G/B/A-histogram), Kleur vervangen, Kleurhulp (tintverschoven licht/schaduwanalyse) en Kleur opnieuw toewijzen.',
        'Effecten & Afwerking: Omlijning FX (4- of 8-richtingen, Binnen/Buiten, Genegeerde kleuren), Tekstgereedschap (ingebouwde pixelfonts of eigen .ttf-import met zoom-gesynchroniseerde positionering en AA-drempel), Automatische anti-aliasing, Niet-destructieve nabewerking (CRT, Vignet, Bloom, Ronde pixels) en Modifiers (Animatiesnelheid + Bake).',
        'Voorinstellingen, Werkruimtes & Cel: Aangepaste penselen/objecten, Tileset Workspace & Tilemap Workspace (via bovenste modusschakelaar), Handy Joystick, Snelle omlijning, Snel kleur vervangen (Vorige → Actief), Cel spiegelen H/V, Cel 90° roteren, Cel wissen, plus Symmetriepaneel, 3×3 Tegelweergave, Referentiebord en Zwevend voorbeeld.',
      ],
      steps: [
        'Open Extra gereedschappen → Hulplijnen & Rasters, stel een 2:1 Isometrisch of 2-punts Perspectiefraster in en activeer 3×3 Tegelweergave via Werkruimtepanelen bij naadloze textures.',
        'Open Extra gereedschappen → Omlijning FX, kies Buiten met 4-richtingen en bekijk de strakke silhouetrand voordat je toepast.',
        'Open Nabewerking om CRT-scanlines, Bloom of Vignet live over je animatie te testen zonder de onderliggende celpixels aan te passen.',
      ],
      tip: 'Canvasformaat wijzigen is definitief na bevestiging — sla eerst op in de Galerij of exporteer een .pxlb-snapshot voordat je een canvas verkleint.',
    },
  ],
  gestures: [
    {
      heading: 'Aanraaknavigatie & Multi-vinger snelkoppelingen',
      location: 'Instellingen → Invoer & gereedschap → Gebaren & stylus',
      body: 'Navigeer soepel over ingezoomde canvassen met multi-touchgebaren en pas drempels aan voor tablet, trackpad of touchscreen.',
      items: [
        'Pannen, Knijpen & Roteren: Sleep met twee vingers om te pannen en knijp om te zoomen tussen 0.5× en 24×. Schakel Snel knijpen om te passen in en zet Canvasrotatie met twee vingers aan voor schuine schetsen.',
        'Multi-vinger Ongedaan maken / Opnieuw: Tik met twee vingers voor Ongedaan maken en met drie vingers voor Opnieuw; vasthouden na het tikken stapt doorlopend door de geschiedenis.',
        'Drievinger-vegen & Frame-navigatie: Koppel horizontaal vegen met drie vingers aan Grootte & Dekking, Frames doorbladeren of Uit. Zet Veegnavigatie aan om direct door frames te bladeren.',
        'Viervinger Zonder-UI-modus: Tik met vier vingers (of druk op Tab) om alle interface te verbergen; herhaal of klik op de herstelknop om panelen terug te halen.',
      ],
      steps: [
        'Open Instellingen → Invoer & gereedschap → Gebaren & stylus en schakel Snel knijpen om te passen en Tweevinger Ongedaan maken / Drievinger Opnieuw in.',
        'Zet Drievinger-veeg op "Grootte & Dekking" zodat je het penseelformaat kunt bijsturen zonder naar de linker schuifbalk te reiken.',
        'Zet Viervinger Zonder-UI-modus aan wanneer je schermvullend op een compacte tablet werkt.',
      ],
      tip: 'Rust je handpalm op het scherm, schakel dan Alleen-stylusmodi in (of zet Touch-tekenen uit) zodat vingers alleen pannen/zoomen terwijl de pen tekent.',
    },
    {
      heading: 'Stylusdruk, Pencil Squeeze & Dubbeltikken',
      location: 'Instellingen → Invoer & gereedschap → Druk & klembord / Gebaren & stylus',
      body: 'Stel drukgevoeligheid en zijknopacties van Apple Pencil of tekentablets af voor razendsnelle pixelarcering en gereedschapswissels.',
      items: [
        'Druktoewijzing: Koppel stylusdruk afzonderlijk aan Penseelgrootte en aan Druk-ditheringdichtheid (variërende Bayer-/patroondichtheid naarmate je harder drukt).',
        'Drukcurven: Kies Lineair, Zacht, Stevig of Aangepaste gamma (0.30–3.00) met directe curveweergave.',
        'Penacties & Lang indrukken: Koppel Pencil Squeeze aan Gereedschapsaanpassing of Kleurenpalet, stel Dubbeltikken op Gum, Pipet, Raster of Ongedaan maken in, en schakel Lang indrukken voor Pipet plus Alleen-stylus snelle laagselectie / pannen in.',
      ],
      steps: [
        'Open Instellingen → Invoer & gereedschap en activeer Druk → Grootte of Druk-dithering afhankelijk van of je met volle lijnen of ditherpenselen schaduwt.',
        'Zet Drukcurve op Stevig (of verhoog Aangepaste gamma boven 1.2) voor nauwkeurige controle bij dunne 1px–4px lijnen.',
        'Koppel Dubbeltikken en Lang indrukken aan het Pipet voor snelle kleurovergangen tijdens het schaduwen.',
      ],
      tip: 'Druk-ditheringdichtheid werkt optimaal met Penseel in Dither-modus: lichte druk plaatst spaarzame pixels, terwijl stevige druk dichte schaakbordpatronen vult.',
    },
    {
      heading: 'Gebarenpad, Handy Joystick & Linkshandige ergonomie',
      location: 'Werkruimtepanelen · Extra gereedschappen → Handy Joystick · Instellingen → Invoer & gereedschap / Werkruimte',
      body: 'Houd veelgebruikte modifiers, ongedaan maken/opnieuw en 6 aangepaste sneltoetsen direct onder je vrije hand.',
      items: [
        'Dockbaar Gebarenpad: Biedt aanraakvriendelijke knoppen voor Ongedaan maken, Opnieuw, gereedschap-/kleurwissels en weergavereset in het onderste dock.',
        'Handy Joystick (6 vakken): Open Extra gereedschappen → Handy Joystick en stel 6 richtingen in bij Instellingen → Invoer & gereedschap voor duimbediening; schakel "Terugzetten na actie" in om de stick terug te laten veren.',
        'Linkshandige werkruimte: Zet Linkshandige modus aan in Instellingen → Werkruimte om de studiobalken netjes te spiegelen.',
      ],
      steps: [
        'Open Instellingen → Invoer & gereedschap en wijs je 6 meest gebruikte acties (bijv. Pipet, Pixelraster, Spiegel H, Volgende frame, Symmetrie, Passend maken) toe aan Handy Joystick.',
        'Zet Handy Joystick aan via Extra gereedschappen en sleep of tik richting een vak zodra je die actie tijdens het tekenen nodig hebt.',
        'Voor werken zonder toetsenbord op tablet open je het Gebarenpad via Werkruimtepanelen zodat Ongedaan maken/Opnieuw binnen duimbereik blijven.',
      ],
      tip: 'Combineer het Gebarenpad met het Snelgereedschap op de linker schuifbalk zodat je tekenhand bij het afwerken op het canvas blijft.',
    },
  ],
  timeline: [
    {
      heading: '5 Laagtypen, Maskers, Mengmodi & Niet-destructieve Laag-FX',
      location: 'Tijdlijnpaneel (Laagkolom & Laagmenu)',
      body: 'Bouw complexe sprites en achtergronden op met vijf gespecialiseerde laagtypen, live laageffecten en nauwkeurige compositing per laag.',
      items: [
        '5 Laagtypen: Reguliere pixellagen, inklapbare Groepen (met optioneel Groepsmasker), Referentielagen (importeer afbeelding/GIF-onderlegger met schaal/positie, Reset 1:1, Bijsnijden en Rasteren), Tilemap-lagen en procedurele Magic-lagen.',
        'Laageigenschappen & Maskers: 16 Mengmodi, Laagdekking, Alfaveld vergrendelen (alleen schilderen op bestaande dekkende pixels), Bijsnijdmaskers (Cropping), Uitknipmaskers (Clipping), Kleurlabels, Zichtbaarheid/Slot en Omlaag samenvoegen / Groep samenvoegen.',
        'Niet-destructieve Laag-FX: Stapel Kleuroverlay, Omlijning, Anti-Aliasing en Patroonoverlay live per laag, en voer FX rasteren pas uit wanneer je definitieve pixels wilt bakken.',
        'Werkruimtemodi: Dock de Tijdlijn Onder, Links of Rechts; kies Brede tijdlijn voor lange animaties of Alleen-laagmodus voor grotere miniaturen bij stilstaande kunst; schakel Actieve-laagflits in om je geselecteerde laag kort op te lichten.',
      ],
      steps: [
        'Voeg een Referentielaag toe vanuit het Tijdlijnmenu om over een schets of GIF te tekenen, stel schaal en dekking in en teken op een Reguliere laag erboven.',
        'Groepeer je schaduwlagen in een Groepslaag en pas Laag-FX → Omlijning toe op de groep of sprite zodat bewerkingen automatisch een nette rand behouden.',
        'Schakel Alfavergrendeling in op je basiskleurlaag om schaduwen strikt binnen het bestaande silhouet te schilderen.',
      ],
      tip: 'De basislaag blijft altijd onderaan staan en kan niet worden verwijderd, alfagrendeld of samengevoegd — maak erboven nieuwe lagen voor transparante onderdelen.',
    },
    {
      heading: 'Magic-lagen (Procedurele animatie & beweging)',
      location: 'Tijdlijnpaneel → Magic-laag toevoegen · Magic-instellingen',
      body: 'Animeer watergolven, wapperende vlaggen, parallax-achtergronden of kleurcycli procedureel bovenop stilstaand bronwerk.',
      items: [
        'Procedurele effecten: Stel Parallax-scroll, Sinus-scheeftrekking, Golfvervorming en Kleur-/Bewegingstweening over frames in met 7 ingebouwde easingcurven.',
        'Eén bronframe: Schilder je basispixels op Frame 1 van de Magic-laag; PXLB berekent elk volgend tijdlijnframe dynamisch vanuit die bron.',
        'Omzetten & Combineren: Houd Magic-lagen live tijdens export en weergave, of raster ze naar gewone frames zodra je per frame pixels met de hand wilt bijwerken.',
      ],
      steps: [
        'Voeg een Magic-laag toe in het Tijdlijnpaneel en selecteer Frame 1 om een mantel, wateroppervlak of schuivende achtergrond te tekenen.',
        'Open de Magic-laaginstellingen, kies een effectmodus (zoals Golf of Parallax) en kies een van de 7 Easing-opties.',
        'Druk op P om de animatie af te spelen en pas amplitude en snelheid live aan.',
      ],
      tip: 'Keer terug naar Frame 1 wanneer je de geschilderde pixels van een Magic-laag wilt aanpassen; frames 2+ tonen uitsluitend de live procedurele uitvoer.',
    },
    {
      heading: 'Frames, Frame-tags, Cel Z-Index & Onion Skinning',
      location: 'Tijdlijnpaneel · Onion Skin-venster · Animatiesnelheid',
      body: 'Beheers spelanimatietiming, herhalende lussen, gekoppelde sprite-onderdelen en doorzichtige overlay-frames.',
      items: [
        'Frames & Timing: Voeg frames toe, dupliceer, knip/kopieer/plak, herorden of verwijder frames; stel project-FPS of individuele milliseconden per frame in; groepeer reeksen in gekleurde Frame-tags met Vooruit, Achteruit of Ping-Pong en aangepaste herhaling.',
        'Cel-gereedschap: Koppel Cels (en schakel Automatisch koppelen bij dupliceren in) zodat gedeelde achtergronden of ledematen overal tegelijk updaten; Ontkoppel om af te wijken; stel Cel-dekking in; wijzig Cel Z-Index ("z"-badge) om dieptevolgorde per frame te wisselen zonder extra lagen; Verschuif Cels (Wisselen of Ruimte) of voeg Aangepaste celdata toe.',
        'Onion Skinning: Open het Onion Skin-venster in de Tijdlijn (of Instellingen → Werkruimte voor standaarden) om vorige/volgende frames, dekkingsverloop, stapgrootte, voor-/na-tinten en doorlopen over de lusgrens in te stellen.',
      ],
      steps: [
        'Maak 4–8 frames voor een loop- of wandelcyclus en klik op de balk Frame-tags om tags als "Idle" (Ping-Pong) en "Run" (Vooruit) toe te voegen.',
        'Open Onion Skin, schakel 1–2 vorige frames in met blauw/rode tint en activeer Lus-omslag zodat het laatste frame netjes aansluit op Frame 1.',
        'Moet een arm op Frame 3 achter het bovenlichaam zwaaien en op Frame 6 ervoor, wijzig dan de Cel Z-Index in plaats van de laag te splitsen.',
      ],
      tip: 'Gebruik Komma (,) en Punt (.) om stap voor stap door frames te bladeren onder Onion Skin en druk op P om de animatie direct te controleren.',
    },
    {
      heading: 'Tileset-werkruimte & Tilemap-werkruimte',
      location: 'Modusschakelaar bovenste balk (2D → Tileset / Tilemap) · Tijdlijnpaneel (Tilemap-lagen)',
      body: 'Snijd of teken tilesheets met botsingsvakken, tags, animaties en 4-zijde-terreinregels in Tileset Workspace, stel chunked kaarten met meerdere lagen samen in Tilemap Workspace en exporteer naar PNG, Tiled .tmj/.tsx of Game-Ready ZIP.',
      items: [
        'Tileset Workspace: Maak tilesets uit geïmporteerde PNG-sheets, lege rasters of Klassiek 2D-werk; snijd met Tile-formaat, Offset X/Y, Tussenruimte X/Y, Lege overslaan en Kleursleutel-transparantie; bewerk namen, botsingsvakken (Geen/Volledig/Aangepast), tags & eigen eigenschappen, 4-zijde-terreinregels (N/O/Z/W-bitmaskers) en animaties over meerdere frames; herschik, dupliceer of ruim ongebruikte tiles op.',
        'Tilemap Workspace (9 gereedschappen): Schilder chunked 16×16-lagen met Penseel, 4-zijde-terrein-penseel, Gum, Rechthoek, Vullen, Pipet, Selectie, Verplaatsen en Pannen; pas Spiegel H, Spiegel V en Roteer 90° toe; bekijk geanimeerde tiles en het raster live; wijzig kaartafmetingen.',
        'Legacy-migratie & Engine-interop: Oudere Tilemap-lagen in de Tijdlijn blijven leesbaar en migreren automatisch naar het uniforme Tilemap-model; exporteer PNG-kaarten, PXLB JSON, Tiled .tmj/.tsx of het gebundelde Game-Ready Asset Package (.zip).',
      ],
      steps: [
        'Zet de modusschakelaar in de bovenste balk op Tileset om een sheet te importeren of in te snijden (formaat, offset/tussenruimte, kleursleutel, botsingen, terreinregels en animaties).',
        'Schakel over naar Tilemap om stenen, water en autotile-terrein met Spiegel H/V en Roteer 90° op chunked lagen te schilderen.',
        'Gebruik Rechthoek, Emmertje en Selectie/Verplaatsen voor grote gebieden en bekijk geanimeerde tiles live in de viewport.',
        'Open Export Studio → Backup / Project (of Tilemap-exportacties) om PNG, Tiled .tmj/.tsx of een compleet Game-Ready ZIP-pakket te downloaden.',
      ],
      tip: 'Stel consistente Noord/Oost/Zuid/West-maskers in binnen Tileset Workspace zodat het 4-zijde-terrein-penseel randen en hoeken automatisch laat aansluiten.',
    },
  ],
  palette: [
    {
      heading: 'Indexed8 vs RGBA8 Kleurmodi & Live herkleuren',
      location: 'Nieuw document-venster · Extra gereedschappen → Projecteigenschappen',
      body: 'Kies tussen echte 256-kleuren geïndexeerde sprites met directe paletwissels en onbegrensd 32-bits RGBA + alfa schilderen.',
      items: [
        'Indexed8-modus (tot 255 kleuren + Transparante index 0): Slaat per pixel een paletnummer op. Bewerk je een kleurstaal, dan veranderen alle bijbehorende pixels in het hele project onmiddellijk mee.',
        'RGBA8-modus: Slaat volledige 32-bits RGBA-waarden op zonder kleurlimiet; ideaal voor vrije illustraties en nabewerking.',
        'Niet-destructieve conversie: Zet een bestaand project op elk moment om tussen Indexed8 en RGBA8 via Projecteigenschappen.',
      ],
      steps: [
        'Kies Indexed8 of RGBA8 bij Nieuw document (of wissel later via Extra gereedschappen → Projecteigenschappen).',
        'Selecteer in Indexed8 een kleurstaal, pas de tint aan in de Kleurkiezer en zie hoe elk frame met dat kleurvak direct verandert — ideaal voor alternatieve skins of teamkleuren.',
      ],
      tip: 'Zit het palet vol (maximaal 256 kleuren in Indexed8), schakel dan om naar RGBA8 in Projecteigenschappen of voer Paletreductie uit voordat je meer stalen importeert.',
    },
    {
      heading: 'Kleurkiezers, Sleep-vulling & Schaduwverlopen',
      location: 'Stalen bovenste balk (Kleurkiezer) · Gedockt Paletpaneel',
      body: 'Kies, meng en schaduw pixelart efficiënt met meerdere kleurmodellen, sleep-naar-vulling en automatische licht/schaduwreeksen.',
      items: [
        'Kleurkiezerweergaven: Schakel tussen Kleurenwiel, HSV-schuiven, HSL-schuiven, RGB-schuiven, directe Hex-invoer, Recente kleuren en dichtstbijzijnde paletmatch.',
        'Sleep-om-te-vullen: Sleep het Actieve of Vorige kleurstaal uit de bovenste balk (of vanuit het palet) direct op het canvas om dat gebied te vullen.',
        'Schaduwmodi & Verloopgenerator: Open Schaduwen in het Paletpaneel om gereedschappen op Uit, Lichter of Donkerder langs je reeks te zetten, of genereer vloeiende Binnen-/Buiten-verlopen in RGB/HSV tussen twee kleuren.',
        'Compact vs Vrij plaatsen & Paletslot: Orden stalen strak in Compacte weergave of groepeer reeksen vrij op vaste kolommen in Vrije modus, en vergrendel daarna het palet.',
      ],
      steps: [
        'Kies een schaduwkleur en lichtkleur in het Paletpaneel en start de Verloopgenerator (HSV levert natuurlijke tintverschuiving op).',
        'Zet Schaduwmodus op Donkerder bij het Penseel om langs je reeks schaduwen aan te brengen zonder handmatig nieuwe stalen te hoeven aanklikken.',
        'Zet het palet op Vrij (Anywhere) om kleuren per onderwerp (Huid, Pantser, Groen) te groeperen en activeer het Paletslot zodra je klaar bent.',
      ],
      tip: 'Gebruik in de Kleurkiezer of Extra gereedschappen → Kleurhulp licht verschoven tinten voor hooglichten en schaduwen in plaats van puur wit of zwart.',
    },
    {
      heading: 'Lospec-import, Paletextractie, Sorteren & Reductie',
      location: 'Paletpaneelmenu · Nieuw document-presets · Export/Import-acties',
      body: 'Haal community-paletten op via slug, oogst kleuren uit bestaande afbeeldingen of lagen en beperk kleuraantallen slim via clustering.',
      items: [
        'Direct ophalen van Lospec: Typ een Lospec-slug in het Paletpaneel of Nieuw document-venster om het exacte hex-palet direct te laden.',
        'Import & Extractie: Importeer uit .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, PNG/JPG-afbeeldingen, het huidige Werk of alleen je actieve Selectie.',
        'Sorteren, Reduceren & Opschonen: Sorteer stalen op 8 eigenschappen (Tint, Verzadiging, Helderheid/Luminantie, Rood, Groen, Blauw, Alfa, Gebruik), kwantiseer grote paletten met de Reductieschuif, verwijder ongebruikte kleuren en exporteer naar .hex, .gpl, .pal of Palet-PNG.',
      ],
      steps: [
        'Open het menu van het Paletpaneel, kies Importeren uit Lospec en typ bijvoorbeeld "endesga-32" of "resurrect-64".',
        'Of open een referentie-PNG, kies Extractie → Uit selectie en voer Ongebruikte verwijderen + Sorteren op Tint + Luminantie uit.',
      ],
      tip: 'Combineer Kleur opnieuw toewijzen (onder Extra gereedschappen) met een geïmporteerd Lospec-palet om een RGBA-sprite automatisch om te kleuren naar een retro-palet.',
    },
  ],
  export: [
    {
      heading: 'Afbeeldingen & Sprite Sheets (met Game-Engine Metadata)',
      location: 'Bovenste balk → Export Studio (tabbladen Afbeelding en Sprite Sheet)',
      body: 'Exporteer haarscherpe nearest-neighbor pixelkunst op gehele schalen en gestructureerde sprite sheets klaar voor PXLB, Aseprite, Unity of Godot.',
      items: [
        'Tabblad Afbeelding: Exporteer PNG, Geïndexeerde PLTE PNG (echte geïndexeerde PNG in Indexed-modus), BMP of JPEG op schaal 1×–16×. Filter met Transparante randen bijsnijden, Alleen selectie, Alleen actieve laag PNG, Alle frames als ZIP of een eigen Watermerk.',
        'Tabblad Sprite Sheet: Kies Horizontale strook, Verticale strook, vast Raster of strakke Packed atlas met buitenmarge, tussenruimte, schaal 1×–8× en JSON-metadata voor PXLB, Aseprite, Unity of Godot.',
        'Sprite Sheet Import-slicer: Importeer een extern sprite sheet PNG met instelbare celmaten (4–256px) om frames zuiver in een nieuwe PXLB-animatie op te delen.',
      ],
      steps: [
        'Open Export Studio → Afbeelding voor een scherpe 4×- of 8×-presentatie-PNG en zet Bijsnijden aan voor strakke randen.',
        'Ga naar Sprite Sheet, kies Packed of Raster met 1–2px marge tegen texture bleeding, kies Unity of Godot JSON en download zowel PNG als JSON.',
      ],
      tip: 'Kies Geïndexeerde PLTE PNG voor klassieke hardwarepipelines of compacte bestanden waarin paletslots exact behouden blijven.',
    },
    {
      heading: 'Animaties, Tag-bereiken & Timelapse (.pxtl) Opnames',
      location: 'Export Studio (tabbladen Animatie en Timelapse) · Instellingen → Opslag & back-ups',
      body: 'Deel herhalende sprite-animaties of speedpaint-video’s die automatisch op penseelstreekniveau worden vastgelegd.',
      items: [
        'Tabblad Animatie: Exporteer vloeiende GIF (GIF89a), lossless 32-bits APNG of lossless MOV-video op schaal 1×–8×; beperk uitvoer tot een framebereik of Frame-tag en kies een eigen afspeelrichting (Vooruit, Achteruit, Ping-Pong).',
        'Timelapse-opname (.pxtl): Legt bewerkingen continu op de achtergrond vast wanneer dit aanstaat onder Instellingen → Opslag & back-ups.',
        'Timelapse-export: Render opgenomen .pxtl-sessies als 24fps MOV, APNG of GIF met instelbare snelheid en schaal, of exporteer/importeer het ruwe .pxtl-archief zelf.',
      ],
      steps: [
        'Open Export Studio → Animatie, kies GIF of APNG, selecteer een Frame-tag (zoals "Run") en 4×-schaal zodat pixels op sociale media scherp blijven.',
        'Open na afloop het tabblad Timelapse, stel een geschikte snelheidsfactor in en exporteer MOV/GIF samen met het ruwe .pxtl-sessiebestand.',
      ],
      tip: 'APNG behoudt volledige 8-bits alfatransparantie zonder de kartelige 1-bits transparantie of 256-kleurenlimiet van GIF.',
    },
    {
      heading: 'Game-Ready ZIP, Projectbestanden, Interop & Auto-Backup / Google Drive',
      location: 'Export Studio → Backup / Project · Opslaan bovenste balk · Galerij · Instellingen → Opslag & back-ups',
      body: 'Lever direct bruikbare engine-ZIP-bundels, wissel gelaagde projecten uit met desktopeditors en bescherm je werk met geautomatiseerde lokale en Google Drive-herstelpunten.',
      items: [
        'Game-Ready Asset Package (.zip): Eén-klik export met export.json-manifest, samengestelde spritesheet PNG + JSON, .hex-palet, tileset PNG-sheets + Tiled .tsx, Tiled .tmj-tilemaps en 3D .glb-modellen (indien voxels bestaan) in nette relatieve mappen.',
        'PXLB-project (.pxlb.json) & Galerij: Elke Opslaan-actie bewaart in de browser-Galerij (Mappen, Werkstatistieken [i], 3-daagse Prullenbak, directe URL-links). Exporteer .pxlb.json voor volledig behoud van lagen, cels, tags, tilemaps en Six-Face 3D-data.',
        'Pixel-art uitwisseling: Importeer en exporteer binaire .px-projecten, .aseprite / .ase-animaties (lagen, tags, paletten en tilemap-chunks) en gelaagde .psd-bestanden.',
        'Auto-Backup & Google Drive Sync: Activeer doorlopend Auto-Opslaan en versie-back-ups in IndexedDB met herstel via één klik, of koppel Google Drive voor synchronisatie tussen apparaten met conflictbeheer.',
      ],
      steps: [
        'Klik regelmatig op Opslaan in de bovenste balk om je Galerij-item bij te werken en een automatisch herstelpunt vast te leggen.',
        'Open Export Studio → Backup / Project en klik op Download Game-Ready ZIP om sprites, paletten, tilesets/tilemaps en eventuele 3D .glb-modellen te bundelen.',
        'Voor samenwerking met andere pixel-art-editors exporteer je .aseprite, .psd of .px naast .pxlb.json, of zet je Google Drive-synchronisatie aan.',
      ],
      tip: 'Verwijderde projecten blijven 3 dagen in de Prullenbak van de Galerij staan voordat ze definitief verdwijnen.',
    },
  ],
  themes: [
    {
      heading: 'Ingebouwde presets, 12 Kleurtokens & Eigen assets',
      location: 'Instellingen → Weergave → Thema & Aangepaste pictogrammen & lettertype',
      body: 'Geef elk paneel, bevel-highlight, canvasachtergrond, pictogram en UI-lettertype in PXLB Studio realtime een eigen stijl.',
      items: [
        'Presets & Live 12-token-editor: Kies PXLB Dark, PXLB Classic Gray, Dark Citrus of Aangepast om bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk en focus live af te stellen.',
        'Aangepaste PNG-pictogrampakketten: Vervang losse HUD-/gereedschapspictogrammen via het doorzoekbare raster, upload PNG/ZIP-bundels of controleer ontbrekende pictogrammen vanuit Instellingen.',
        'Eigen UI-lettertype (.ttf): Laad elk TrueType (.ttf) UI-lettertype direct (ondersteunt zowel Custom/font/ als oudere Pixquare/themes/Custom/-mappen in thema-archieven).',
      ],
      steps: [
        'Open Instellingen → Weergave, kies een basispreset (bijvoorbeeld PXLB Dark) en pas accent, viewport en bevelHi aan tot het contrast prettig oogt.',
        'Scrol naar Aangepaste pictogrammen & lettertype om een eigen .ttf-lettertype te uploaden of PNG-pictogrammen te vervangen.',
      ],
      tip: 'Zorg voor voldoende contrast tussen panel, border, text en muted zodat dunne tijdlijnlijnen en actieve gereedschapsranden goed zichtbaar blijven.',
    },
    {
      heading: 'Communitythema’s Downloader & Volledig vs Alleen kleuren',
      location: 'Instellingen → Weergave → Communitythema’s',
      body: 'Blader offline of online door samengestelde communitythema’s, importeer externe .zip-bundels en wissel veilig van uiterlijk.',
      items: [
        'Catalogus & .zip importeren: Filter Communitythema’s op zoekterm, bekijk inbegrepen onderdelen (Kleuren, Pictogrammen, Lettertype) en licht/donker-badges, of klik op .zip importeren... voor lokale archieven.',
        'Toepassen vs Alleen kleuren: Klik op Toepassen voor het volledige pakket (kleuren + eigen pictogrammen + UI-lettertype), of kies Alleen kleuren om enkel de kleurtokens over te nemen.',
        'Gedownloade pakketten beheren: Wissel vlot tussen Gedownloade thema’s of Verwijder bundels die je niet meer gebruikt.',
      ],
      steps: [
        'Klik bij Instellingen → Weergave → Communitythema’s op Downloaden bij elk gewenst pakket in de Catalogus.',
        'Ga naar Gedownload en klik op Toepassen (volledige stijl) of Alleen kleuren (om de standaard PXLB-pictogrammen te behouden).',
      ],
      tip: 'Test je een lokaal zip-thema? Gebruik direct .zip importeren... — ongeldige archieven zonder theme.json of colors.json worden veilig geweigerd.',
    },
    {
      heading: 'Eigen thema verpakken & bijdragen (.zip-bundel)',
      location: 'Instellingen → Weergave → Communitythema’s → Thema verpakken en bijdragen',
      body: 'Verpak je actieve kleuren, optionele eigen pictogrammen en optioneel .ttf-lettertype in een gevalideerde <id>-theme.zip klaar om te delen.',
      items: [
        'Live manifestformulier & validatie: Vul Themanaam, kebab-case Thema-ID-slug, Auteur, SemVer-versie (bijv. 1.0.0) en Beschrijving in en kies of geladen pictogrammen en lettertype worden meegepakt.',
        'Automatische limieten: De packager controleert verplichte velden en waakt over de maximale bundelgrootte van 8 MiB voor export.',
        'Export, Lokaal opslaan & Indienen: Download <id>-theme.zip, sla op bij Gedownload om direct te testen, kopieer theme.json of stuur in via support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Werk je 12 kleurtokens en eventuele pictogrammen/lettertype af in Instellingen → Weergave.',
        'Klap "Thema verpakken en bijdragen" open, vul Themanaam, geldige Thema-ID-slug, Auteur en Versie (zoals 1.0.0) in en controleer of de status Gereed aangeeft.',
        'Klik op "Opslaan in Gedownload" om live te testen en daarna op ".zip-bundel downloaden" om <id>-theme.zip te exporteren.',
      ],
      tip: 'Overschrijdt je bundel de 8 MiB door grote PNG’s of zware lettertypen, vink dan optionele zware assets uit of houd pictogrammen strak op 16×16 / 24×24 PNG.',
    },
  ],
  shortcuts: [
    {
      heading: 'Standaard toetsen voor Gereedschap, Bewerken & Navigatie',
      location: 'Canvas · Sneltoetsenoverzicht (?) · Instellingen → Sneltoetsen',
      body: 'Alle hoofdgereedschappen, bewerkingscommando’s, laagacties en afspeeltoetsen gebruiken consistente platform-sneltoetsen (Mod = Ctrl op Windows/Linux of ⌘ op macOS).',
      items: [
        'Gereedschap: B (Penseel), E (Gum), L (Lijn), R (Vorm), S (Selectie), G (Emmertje), I (Pipet), M of V (Verplaatsen), H (Hand / Pannen). Houd Space op elk moment ingedrukt om tijdelijk te pannen.',
        'Bewerken & Selectie: Mod+Z (Ongedaan maken), Mod+Y of Ctrl/⌘+Shift+Z (Opnieuw), Mod+A (Alles selecteren), Mod+C (Kopiëren), Mod+X (Knippen), Mod+V (Plakken), Mod+T (Vrij transformeren), Delete/Backspace (Selectie wissen).',
        'Penseel & Weergave: [ / ] (Penseel kleiner / groter), Q (Snelactiemenu), Tab (Zonder-UI-modus), Mod+0 (Canvas passend maken), ? (Open sneltoetsenoverzicht).',
        'Vorm- & Overlaymodifiers: Shift (1:1 / 45° vergrendelen), Alt (Roteren in Vormgereedschap), Enter (Curve/Polylijn/Transformatie bevestigen), Escape (Actieve overlay of venster sluiten).',
      ],
      steps: [
        'Druk op ? op het canvas (of klik op Sneltoetsen in deze handleiding) om het actuele overzicht met jouw aangepaste toetsen te zien.',
        'Gebruik Space + slepen om over een ingezoomd canvas te glijden en [ / ] om penseelgrootte te wisselen zonder het canvas te verlaten.',
      ],
      tip: 'Space houdt tijdelijk Pannen ingedrukt — Afspelen/Pauzeren van animaties staat standaard op P, niet op Space.',
    },
    {
      heading: 'Toetsen voor Lagen & Tijdlijnafspelen',
      location: 'Tijdlijnpaneel · Instellingen → Sneltoetsen (categorieën Lagen en Tijdlijn)',
      body: 'Wissel vlot tussen lagen en frames met enkelvoudige tijdlijntoetsen en Shift/Alt-laagcombinaties.',
      items: [
        'Lagen: Shift+N (Nieuwe laag), Shift+D (Laag dupliceren), Shift+M (Omlaag samenvoegen), Shift+V (Zichtbaarheid wisselen), Alt+↑ (Laag omhoog selecteren), Alt+↓ (Laag omlaag selecteren).',
        'Tijdlijnnavigatie & Afspelen: Komma , (Vorig frame), Punt . (Volgend frame) en P (Animatie afspelen / pauzeren).',
      ],
      steps: [
        'Gebruik Alt+Pijl omhoog / Alt+Pijl omlaag om tussen lijnkunst en schaduwlagen te wisselen met directe laagflits-feedback.',
        'Stap frame voor frame met , en . om bewegingsbogen te controleren en druk op P om de animatie vloeiend af te spelen.',
      ],
      tip: 'Wanneer een actieve overlay openstaat (Vrij transformeren, Bézier-curve of Polylijn), bevestigt Enter en annuleert Escape vóór andere toetsen.',
    },
    {
      heading: 'Zelf toewijzen & Conflictafhandeling',
      location: 'Instellingen → Sneltoetsen',
      body: 'Wijs elk van de 30 aanpasbare opdrachten opnieuw toe voor jouw eigen voorkeur of macro-toetsenbord.',
      items: [
        'Interactieve toetsopname: Klik op een opdrachtregel in Instellingen → Sneltoetsen en druk je gewenste toets of Mod/Alt/Shift-combinatie in.',
        'Automatische conflictafhandeling: Wijs je een bezette toets opnieuw toe, dan wordt de oude koppeling netjes gewist en gemarkeerd zodat twee gereedschappen nooit botsen.',
        'Wissen & Herstellen: Maak een enkele sneltoets leeg of herstel een actie op elk moment terug naar de standaardwaarde van PXLB Studio.',
      ],
      steps: [
        'Open Instellingen → Sneltoetsen (of klik bovenaan deze gids op Sneltoetsen en ga naar Instellingen → Sneltoetsen).',
        'Selecteer de opdracht die je wilt aanpassen (zoals Afspelen wisselen of Pipet) en druk op de nieuwe toetscombinatie.',
        'Keer terug naar het canvas en druk op ? om te bevestigen dat de nieuwe sneltoets in het live overzicht staat.',
      ],
      tip: 'Structurele canvastoegevoegde toetsen (Space pannen, Shift beperken, Enter bevestigen, Escape annuleren, Delete wissen) blijven gereserveerd.',
    },
  ],
  workflows3d: [
    {
      heading: 'Klassiek 2D primair & 2D / 3D schakelen in de bovenste balk',
      location: 'Bovenste schakelaar (2D / 3D) · Subbalk (2D Faces / 3D View) · Canvases-paneel',
      body: 'PXLB Studio houdt klassieke 2D sprite-, tileset- en tilemap-bewerking voorop en biedt daarnaast een additieve Six-Face Pixel-to-3D-werkruimte binnen hetzelfde ProjectDocument.',
      items: [
        'Feature-flag-sturing: De schakelaar 2D ↔ 3D en .glb-export verschijnen alleen wanneer NEXT_PUBLIC_PXLB_3D_ENABLED actief is en blijven verborgen in pure 2D-builds.',
        'Niet-destructieve 2D-instap: Bij het openen van 3D kun je je 2D-vooraanzicht (tot 256px per as) kopiëren naar het voorvlak (+Z), terwijl 2D-lagen en het volumetrische model volledig gescheiden blijven.',
        'Volume-afmetingen & uitslag-minimap: Stel Breedte × Hoogte × Diepte in tot 256px en wissel tussen de 6 zijden (Front +Z, Back -Z, Right +X, Left -X, Top +Y, Bottom -Y) via het Canvases-paneel.',
      ],
      steps: [
        'Teken je basis-vooraanzicht netjes in de klassieke 2D-weergave.',
        'Klik op 3D in de bovenste balk en bevestig het kopiëren naar het Front (+Z)-vlak van Six-Face Volumetric.',
        'Wissel tussen 2D Faces (orthografisch tekenen) en 3D View (voxels inspecteren en draaien).',
      ],
      tip: 'Terugschakelen naar 2D bewaart je Six-Face volumetrische gegevens veilig in `.pxlb.json` zonder 2D-compositing te beïnvloeden.',
    },
    {
      heading: 'Zes orthografische zijden, Herkomst, Cross-View Onion Skin & Spiegelen',
      location: 'Six-Face Switcher Strip · Volumetrisch Canvases-paneel · Onion Skin-venster',
      body: 'Bepaal echte meerzijdige pixelverhoudingen over zes orthografische assen met herkomstbadges, tegenoverliggend spiegelen en uitlijnhulplijnen die nooit worden geëxporteerd.',
      items: [
        'Herkomst & vlakacties: Elke zijde toont Drawn, Auto-mirrored of Empty; schakel Visible per zijde, Mirror het tegenoverliggende vlak, gebruik Materialize om een spiegelzijde om te zetten in bewerkbare pixels, of Clear.',
        'Cross-View Onion Skin & Alignment Guides: Projecteer doorschijnende silhouetten van aangrenzende of tegenoverliggende zijden (Off, Adjacent, Opposite, All) met instelbare dekking en uitlijnhulplijnen — puur voor bewerking en nooit geëxporteerd.',
        'Symmetrie & Alfa-schil: Schakel automatisch spiegelen van ontbrekende tegenoverliggende zijden in en gebruik Preserve translucent voor halftransparante randvoxels.',
      ],
      steps: [
        'Schilder je silhouet op Front (+Z) en selecteer daarna Right (+X) of Top (+Y) in de Six-Face strip.',
        'Open Onion Skin, kies Adjacent of All en lijn hoogte en diepte strak uit op de geprojecteerde spookranden.',
        'Klik op Materialize op een automatisch gespiegeld vlak zodra je asymmetrische achter- of zijdetails wilt tekenen.',
      ],
      tip: 'Cross-View Onion Skin en Alignment Guides zijn uitsluitend weergave-overlays en komen nooit in gereconstrueerde voxels of `.glb`-exports terecht.',
    },
    {
      heading: 'Reconstructie-algoritmen, Expliciete Sync & GLB 3D-export',
      location: 'Volumetrische 3D-zijbalk · 3D Viewport-balk · Export Studio → 3D-model (.glb)',
      body: 'Reconstrueer greedy-meshed voxelmodellen met Visual Hull of Carve & Fill, expliciete sync-statuscontrole, 360°-inspectie en binaire .glb-export.',
      items: [
        'Algoritmen & binnenvulling: Kies Visual Hull (orthografische silhouetdoorsnede) of Carve & Fill in combinatie met Hollow, Solid of Shell (instelbare wanddikte).',
        'Kleurprioriteitsregels: Los kruispunten tussen aanzichten op met Nearest surface, Average visible, Priority axis of Front priority.',
        'Expliciet Reconstruct 3D-contract: Volg de synchronisatiestatus (Empty, In sync, 2D pending, 3D ahead, Diverged) en klik op Reconstruct 3D om de voxelgeometrie vanuit je geschilderde zijden opnieuw op te bouwen.',
        '3D-inspectie & GLB-export (.glb): Draai 360°, kies Rechts/Links/Onder-camerastanden, Rotate 90°, schakel Assen/Model en exporteer binaire .glb vanuit Export Studio → 3D-model (.glb) of de Game-Ready ZIP.',
      ],
      steps: [
        'Kies Visual Hull of Carve & Fill, een Hollow/Solid/Shell-vulling en een kleurprioriteit in de 3D-zijbalk.',
        'Klik op Reconstruct 3D zodra de status 2D pending aangeeft om de voxelmesh bij te werken.',
        'Controleer alle zijden in 360° en exporteer .glb voor Godot, Unity of Blender.',
      ],
      tip: 'Teken ten minste één orthografische zijde en klik op Reconstruct 3D voordat je .glb exporteert, zodat het bestand actieve voxels bevat.',
    },
  ],
}
