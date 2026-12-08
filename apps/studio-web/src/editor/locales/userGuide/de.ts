import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_DE: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Linke Reglerleiste, Schnellwerkzeug & Pinsel-Engine',
      location: 'Obere Leiste · Linke Reglerleiste · Kontext-Aktionsleiste (über der Leinwand)',
      body: 'Kombiniere die direkten Größen- und Deckkraftregler auf der linken Leiste mit spezialisierten Pinselmodi in der Kontext-Aktionsleiste für präzise Pixel, Dithering, Aquarell-Mischung oder Stempel.',
      items: [
        'Größen- & Deckkraftregler: Pinselgröße reicht von 1–32px (tippe auf die px-Anzeige für Größen-Lesezeichen oder wische horizontal / klicke auf das Board-Symbol für das komplette 1–32px-Größenboard). Deckkraft reicht von 0–100 %; bei 0 % wirkt der Pinsel wie ein nicht-destruktiver Radierer.',
        'Regler-Schnellwerkzeug: Der runde Button zwischen Größe und Deckkraft aktiviert dein Schnellwerkzeug (standardmäßig Pipette). Kurz tippen schaltet um; gedrückt halten (>180 ms) wechselt vorübergehend und springt beim Loslassen zurück.',
        '9 Pinselmodi: Quadrat, Rund, Dither (Bayer 4×4, Diagonal, H-Streifen, V-Streifen, Rauschen), Sprühen, Sprühen mit Deckkraft, Jumble, Kontur (Freihand-Lasso-Füllung), Weichzeichner (3×3 radialer Blur, auch beim Radierer verfügbar) und Benutzerdefiniert (aus Auswahl erfasster Stempel mit ausgerichteter oder fortlaufender Spur).',
        'Strichverfeinerung: Pixel-Perfect verhindert ungewollte L-Ecken bei 1px-Linien; der Stabilizer glättet Kurven und der Aquarell-Modus mischt überlappende Striche weich.',
      ],
      steps: [
        'Wähle den Pinsel (B) in der oberen Leiste und lege über die linke Reglerleiste oder das Größenboard eine Basisgröße fest.',
        'Aktiviere Pixel-Perfect in der Kontext-Aktionsleiste für saubere 1px-Outlines.',
        'Für schnelles Muster-Shading schalte den Pinselmodus auf Dither und wähle Bayer 4×4 oder Diagonal.',
        'Um wiederverwendbare Sprite-Details zu stempeln, markiere Pixel mit Auswahl (S), speichere sie als Preset-Pinsel/Objekt und male im Modus Benutzerdefiniert → Ausgerichtet oder Fortlaufend.',
      ],
      tip: 'Halte das Schnellwerkzeug zwischen den Reglern länger als 180 ms gedrückt, um kurz eine Farbe aufzunehmen oder ein Pixel zu radieren – beim Loslassen kehrst du automatisch zum vorherigen Werkzeug zurück.',
    },
    {
      heading: 'Linien, Kurven, Polylinien, Formen & Füllwerkzeug',
      location: 'Obere Leiste (Linie, Form, Füllen) · Kontext-Aktionsleiste · Form-Modifikatoren links',
      body: 'Konstruiere geometrische Sprites, isometrische Kacheln und abgestufte Flächen präzise mit Winkel-Einrastung, bearbeitbaren Kurvengriffen und Verlaufsfüllungen.',
      items: [
        'Linien- & Kurvenmodi: Gerade Linien mit optionalem Perfect-Angle-Raster (0°, 26,565° 2:1-Isometrie, 45°, 63,435° 1:2 und 90°), Live-Bezierkurve mit 2 Griffpunkten (Doppeltipp nach dem ersten Punkt für schnelles Abschließen) sowie optionalem Strich-Anti-Aliasing.',
        'Polylinien-Verkettung: Aktiviere „Quick Shape bei Linien gedrückt halten“ unter Einstellungen → Eingabe & Werkzeuge und pausiere am Linienende kurz, um weitere Segmente anzuhängen; Enter / Fertig übernimmt, Escape bricht ab.',
        'Formwerkzeug: Gefüllte oder umrandete Rechtecke, abgerundete Rechtecke (Eckenradius), Ellipsen/Kreise oder Polygone (ab 3 Seiten). Shift (oder 1:1) erzwingt exakte Quadrate/Kreise; per Ecken- vs. Zentrums-Ziehen sowie Alt bzw. Verschieben/Drehen links richtest du Formen noch während des Ziehens aus.',
        'Fülleimer & Verlaufsfüllungen: Umschalten zwischen Vollton und Linear-/Radialverlauf (Richtungsvektor mit optionalem 45°-Snap und Bayer 4×4 / Rauschen / H-Streifen-Dithering), Angrenzend vs. Global, Diagonalecken-Verbindung, Toleranz (0–64) und Ebenenabtastung.',
      ],
      steps: [
        'Wähle Linie (L) und schalte Perfect Angle in der Kontext-Aktionsleiste ein, um saubere 2:1-isometrische Kanten zu zeichnen.',
        'Wechsle zu Form (R), wähle Polygon mit 6 Seiten im gefüllten Modus und halte beim Ziehen Alt gedrückt (oder tippe auf Drehen links), um ein Sechseck exakt auszurichten.',
        'Nimm das Füllwerkzeug (G), stelle Linearer Verlauf mit Bayer 4×4-Dithering ein und ziehe diagonal über Himmel oder Boden.',
      ],
      tip: 'Du kannst auch einfach das aktive oder vorherige Farbfeld aus der oberen Leiste direkt auf eine Pixelregion auf der Leinwand ziehen, um sofort dort zu füllen.',
    },
    {
      heading: 'Auswahl, Frei Transformieren, RotSprite & Verflüssigen',
      location: 'Obere Leiste (Auswahl S, Verschieben M, Verflüssigen) · Auswahl-Optionsleiste · Kürzel Mod+T',
      body: 'Isoliere Bereiche mit booleschen Masken, drehe Sprites sauber per RotSprite, verzerre perspektivisch oder übertrage Ausschnitte zwischen Projekten.',
      items: [
        '5 Auswahltypen & 5 Boolesche Modi: Rechteck, Ellipse, Freihand-Lasso, Polygon (Ecken klicken, per Doppelklick oder Übernehmen schließen) und Zauberstab (Angrenzend/Global, Toleranz 0–64, Aktive/Alle Ebenen) mit Ersetzen, Hinzufügen, Subtrahieren, Schnittmenge und XOR sowie einstellbarer Lauflinien-Deckkraft.',
        'Transformieren (Mod+T): Kanten/Ecken ziehen für Verschieben, Skalieren oder Neigen; 4-Ecken-Perspektive; RotSprite-Glättung für saubere Pixelrotation; 1px-D-Pad-Feinversatz; Spiegeln H/V und Ausrichten.',
        'Projektübergreifende Zwischenablage: Kopiere (Mod+C) oder schneide (Mod+X) Auswahlen aus und füge sie (Mod+V) im selben oder einem anderen Galerie-Projekt ein; aktiviere „An Originalkoordinaten einfügen“ unter Einstellungen → Eingabe & Werkzeuge für exakte Frame-Ausrichtung.',
        'Verflüssigen: Verforme Silhouetten organisch mit Drücken, Vergrößern oder Verkleinern vor dem Pixel-Feinschliff.',
      ],
      steps: [
        'Wähle Auswahl (S), nimm den Zauberstab im Modus Ersetzen, tippe auf den Hintergrund und klicke auf Auswahl umkehren, um die Figur zu isolieren.',
        'Drücke Mod+T für Frei Transformieren, aktiviere RotSprite in der Optionsleiste und drehe am Rotationsgriff für deutlich sauberere Pixelwinkel.',
        'Bestätige mit Enter oder verwirf die Transformation verlustfrei mit Escape.',
      ],
      tip: 'Aktiviere „An Originalkoordinaten einfügen“ unter Einstellungen → Eingabe & Werkzeuge, wenn du Gliedmaßen oder Requisiten pixelgenau zwischen Ebenen oder Frames überträgst.',
    },
    {
      heading: 'Weitere Werkzeuge, Farbanpassungen, Effekte & Ansichtshilfen',
      location: 'Obere Leiste → Weitere Werkzeuge (⋯) · Arbeitsbereichs-Panels',
      body: 'Greife auf nicht-destruktive Vorschau-Effekte, Farbkorrekturen, Hilfsraster, Symmetrieachsen, Pixeltext und Cel-Aktionen in vier Funktionsgruppen zu.',
      items: [
        'Projekt & Leinwand: Projekteigenschaften (Leinwandgröße + Indexed8/RGBA8-Umwandlung), Leinwandgröße ändern (B/H, Ursprung X/Y, 9-Anker-Ausrichtung, Skalierung, Seitenverhältnis sperren) und Hilfslinien & Raster (Pixelraster-Zoomschwelle, Rechteck, Isometrie und bis zu 3-Punkt-Perspektive).',
        'Farbe & Anpassungen: Farbanpassung (Farbton/Sättigung/Helligkeit), Tonwertkorrektur/Levels (RGB/R/G/B/A-Histogramm), Farbe ersetzen, Farbhelfer (Schatten-/Licht-Analyse mit Farbtonverschiebung) und Farb-Remap.',
        'Effekte & Feinschliff: Umriss-FX (4- oder 8-Nachbarschaft, Innen/Außen, ignorierte Farben), Textwerkzeug (integrierte Pixelfonts oder eigene Schriftart mit Live-Zoom-Vorschau und AA-Schwelle), Auto-Anti-Aliasing, nicht-destruktiver Post-Processing-Stack (CRT, Vignette, Bloom, Round Pixel) und Modifikatoren (Animationsgeschwindigkeit + Bake).',
        'Presets, Arbeitsbereiche & Cel: Eigene Pinsel-/Objekt-Presets, Tileset- & Tilemap-Arbeitsbereich (über den Modusumschalter oben), Handy-Joystick, Schnell-Umriss, Schnell-Farbtausch (Vorherige → Aktive Farbe), Cel H/V spiegeln, 90° drehen, Cel leeren sowie Symmetrie-Panel (mehrere Spiegel-/Radialgruppen), 3×3-Kachelmodus, Referenzboard und Schwebendes Vorschaufenster.',
      ],
      steps: [
        'Öffne Weitere Werkzeuge → Hilfslinien & Raster für ein 2:1-Isometrie- oder 2-Punkt-Perspektivraster und schalte im Panel-Manager den 3×3-Kachelmodus für nahtlose Texturen ein.',
        'Öffne Weitere Werkzeuge → Umriss-FX und prüfe mit Außen + 4-Wege-Ecken eine saubere Silhouette vor dem Anwenden.',
        'Teste im Post-Processing-Menü live CRT-Scanlines, Bloom oder Vignette über deiner Animation, ohne die Originalpixel zu verändern.',
      ],
      tip: '„Leinwandgröße ändern“ lässt sich nach Bestätigung nicht rückgängig machen – speichere vor dem Verkleinern in der Galerie oder exportiere einen .pxlb-Snapshot.',
    },
  ],
  gestures: [
    {
      heading: 'Touch-Navigation & Mehrfinger-Kürzel',
      location: 'Einstellungen → Eingabe & Werkzeuge → Gesten & Stift',
      body: 'Bewege dich mit flüssigen Multitouch-Gesten über gezoomte Leinwände und stimme Schwellenwerte exakt auf Tablet, Trackpad oder Touchscreen ab.',
      items: [
        'Schwenken, Zoomen & Drehen: Zwei Finger verschieben die Leinwand oder zoomen zwischen 0,5× und 24×; Quick-Pinch-Fit passt das Bild mit einer schnellen Geste ein, und Zweifinger-Drehung erlaubt angenehmes Skizzieren im Winkel.',
        'Mehrfinger-Undo / -Redo: Zweifinger-Tipp macht rückgängig (Undo), Dreifinger-Tipp stellt wieder her (Redo); Halten nach dem Tippen durchläuft den Verlauf kontinuierlich.',
        'Dreifinger-Wischen & Frame-Wischen: Belege horizontales Dreifinger-Wischen mit Größe/Deckkraft, Frame-Wechsel oder Aus; optional wechselt ein Wisch direkt zwischen Frames.',
        'Vierfinger-Modus ohne UI: Vier Finger (oder Tab auf der Tastatur) blenden sämtliche Bedienelemente aus; erneutes Tippen oder der Hinweis-Button holt sie zurück.',
      ],
      steps: [
        'Öffne Einstellungen → Eingabe & Werkzeuge → Gesten & Stift und aktiviere Quick-Pinch-Fit sowie Zweifinger-Undo / Dreifinger-Redo.',
        'Stelle Dreifinger-Wischen auf „Größe / Deckkraft“, um Pinselgrößen direkt auf der Zeichenfläche zu ändern.',
        'Nutze auf kompakten Tablets die Vierfinger-Geste für maximale Zeichenfläche ohne störende Leisten.',
      ],
      tip: 'Berührt dein Handballen oft den Bildschirmrand, aktiviere den reinen Stift-Zeichenmodus (Touch-Zeichnen deaktivieren), damit Finger ausschließlich schwenken und zoomen.',
    },
    {
      heading: 'Stiftdruck, Squeeze & Doppeltipp',
      location: 'Einstellungen → Eingabe & Werkzeuge → Druck & Zwischenablage / Gesten & Stift',
      body: 'Konfiguriere Druckkurven für Apple Pencil / Tablet-Stifte sowie Gehäusetasten für zügiges Schattieren und schnellen Werkzeugwechsel.',
      items: [
        'Druckzuordnung: Binde Stiftdruck getrennt an Pinselgröße und druckabhängige Dither-Dichte (stärkerer Druck erhöht dynamisch die Musterdichte bei Bayer & Co.).',
        'Druckkurven: Wähle Linear, Weich, Fest oder Benutzerdefiniertes Gamma (0,30–3,00).',
        'Stifttasten & langes Drücken: Weise Squeeze Werkzeuganpassung oder Farbpalette zu, belege Doppeltipp mit Radierer, Pipette, Pixelraster oder Undo und nutze Langes-Drücken-Pipette sowie stiftgebundene Ebenenwahl/Schwenken.',
      ],
      steps: [
        'Aktiviere unter Einstellungen → Eingabe & Werkzeuge entweder Druck → Größe oder Druck-Dithering passend zu deinem Zeichenstil.',
        'Stelle die Kurve auf Fest (oder Custom Gamma > 1,2), wenn du feine 1px–4px-Pixelstriche präzise steuern willst.',
        'Lege die Pipette auf Stift-Doppeltipp und Langes Drücken für nahtlose Farbübergänge beim Schattieren.',
      ],
      tip: 'Druckabhängige Dither-Dichte entfaltet ihre Stärke im Pinselmodus Dither: leichter Druck setzt lockere Punkte, fester Druck füllt dichte Schachbrettmuster.',
    },
    {
      heading: 'Gestenpad, Handy-Joystick & Linkshänder-Modus',
      location: 'Arbeitsbereichs-Panels · Weitere Werkzeuge → Handy-Joystick · Einstellungen → Eingabe & Werkzeuge / Arbeitsbereich',
      body: 'Lege häufige Modifikatoren, Undo/Redo und 6 eigene Schnellaktionen griffbereit unter deine freie Hand.',
      items: [
        'Andockbares Gestenpad: Bietet touchfreundliche Buttons für Undo, Redo, Farb-/Werkzeugwechsel und Ansicht-Zurücksetzen im unteren Dock.',
        'Handy-Joystick (6 Slots): Öffne Weitere Werkzeuge → Handy-Joystick und belege 6 Richtungs-Slots unter Einstellungen → Eingabe & Werkzeuge (optional mit automatischem Zurückspringen nach Ausführung).',
        'Linkshänder-Arbeitsbereich: Aktiviere den Linkshänder-Modus unter Einstellungen → Arbeitsbereich, um die Regler- und Werkzeugleiste sauber zu spiegeln.',
      ],
      steps: [
        'Belege unter Einstellungen → Eingabe & Werkzeuge die 6 Joystick-Slots mit deinen Top-Aktionen (z. B. Pipette, Pixelraster, Horizontal spiegeln, Nächster Frame, Symmetrie, Einpassen).',
        'Aktiviere Handy-Joystick unter Weitere Werkzeuge und ziehe den Stick beim Zeichnen in die gewünschte Richtung.',
        'Blende ohne Tastatur im Panel-Manager das Gestenpad ein, sodass Undo/Redo immer einen Daumentipp entfernt bleiben.',
      ],
      tip: 'Zusammen mit dem Schnellwerkzeug-Button auf der linken Reglerleiste muss deine Zeichenhand beim Clean-up kaum noch von der Leinwand weichen.',
    },
  ],
  timeline: [
    {
      heading: '5 Ebenentypen, Masken, Mischmodi & nicht-destruktive Ebenen-FX',
      location: 'Timeline-Panel (Ebenen-Spalte & Ebenenmenü)',
      body: 'Strukturiere komplexe Sprites und Hintergründe mit fünf spezialisierten Ebenentypen, Live-Effekten und vielfältigen Mischmodi.',
      items: [
        '5 Ebenentypen: Normale Pixelebenen, einklappbare Gruppen (mit optionaler Gruppenmaske), Referenzebenen (Bild/GIF-Vorlage mit Skalierung/Position, 1:1-Reset, Beschneiden und Rastern), Tilemap-Ebenen und prozedurale Magic-Ebenen.',
        'Ebenensteuerung & Masken: 16 Mischmodi, Ebenendeckkraft, Alpha-Sperre (nur auf vorhandene deckende Pixel malen), Beschnittmasken, Schnittmasken, Farbmarkierungen, Sichtbar/Sperren und Nach unten / Gruppe zusammenführen.',
        'Nicht-destruktive Ebenen-FX: Kombiniere Farbüberlagerung, Umriss, Anti-Aliasing und Musterüberlagerung live pro Ebene und rastere FX erst bei Bedarf.',
        'Layout-Modi: Docke die Timeline unten, links oder rechts an; nutze die verbreiterte Timeline für lange Animationen oder den Nur-Ebenen-Modus mit großen Vorschaubildern sowie die Ebenen-Blitz-Markierung beim Umschalten.',
      ],
      steps: [
        'Füge über das Timeline-Menü eine Referenzebene hinzu, lade eine Skizze oder ein GIF, passe Größe/Deckkraft an und zeichne sauber auf einer normalen Ebene darüber.',
        'Gruppiere Schattierungsebenen in einer Gruppe und weise einen nicht-destruktiven Ebenen-FX → Umriss zu, damit jede Korrektur automatisch umrandet bleibt.',
        'Schalte Alpha-Sperre auf der Basisfarbe ein, um Schatten exakt innerhalb der Kontur zu malen.',
      ],
      tip: 'Die unterste Basisebene kann weder gelöscht noch Alpha-gesperrt oder nach unten zusammengeführt werden – lege für transparente Sprite-Teile einfach neue Ebenen darüber an.',
    },
    {
      heading: 'Magic-Ebenen (Prozedurale Animation & Bewegung)',
      location: 'Timeline-Panel → Magic-Ebene hinzufügen · Magic-Einstellungen',
      body: 'Erzeuge Wasserwellen, wehende Umhänge, Parallax-Hintergründe oder Farbwechsel prozedural auf Basis einer einzigen statischen Zeichnung.',
      items: [
        'Prozedurale Effekte: Parallax-Scroll, Sinus-Scherung, Wellenverzerrung sowie Farb- oder Bewegungs-Tweening über alle Frames mit 7 integrierten Easing-Kurven.',
        'Einzelner Quell-Frame: Zeichne die Grundgrafik auf Frame 1 der Magic-Ebene – PXLB berechnet alle nachfolgenden Frames live daraus.',
        'Live behalten oder rastern: Lasse Magic-Ebenen beim Abspielen/Export dynamisch laufen oder rastere sie für manuelle Frame-Korrekturen.',
      ],
      steps: [
        'Erstelle eine Magic-Ebene in der Timeline und male auf Frame 1 deinen Umhang, die Wasserfläche oder eine kachelnde Hintergrundebene.',
        'Öffne das Magic-Einstellungsfenster, wähle Effektmodus (z. B. Welle oder Parallax) und eine der 7 Easing-Kurven.',
        'Drücke P zum Abspielen und justiere Amplitude sowie Geschwindigkeit live zur Frame-Anzahl.',
      ],
      tip: 'Wechsle zum Überarbeiten der Pixel einer Magic-Ebene immer zurück zu Frame 1; ab Frame 2 siehst du ausschließlich das berechnete Ergebnis.',
    },
    {
      heading: 'Frames, Frame-Tags, Cel-Z-Index & Zwiebelschalen',
      location: 'Timeline-Panel · Zwiebelschalen-Popover · Animationsgeschwindigkeit',
      body: 'Steuere exaktes Spiel-Timing, Schleifenabschnitte, verknüpfte Cels und Geister-Overlays angrenzender Frames.',
      items: [
        'Frames & Timing: Frames hinzufügen, duplizieren, ausschneiden/kopieren/einfügen, umsortieren oder löschen; Projekt-FPS oder individuelle Millisekunden je Frame festlegen; farbige Frame-Tags mit Vorwärts, Rückwärts oder Ping-Pong und Wiederholungszahl.',
        'Cel-Werkzeuge: Verknüpfte Cels (auch automatisch beim Duplizieren) ändern geteilte Hintergründe oder Teile über viele Frames gleichzeitig; Cel-Deckkraft, individueller Cel-Z-Index („z“-Badge) zum Tiefentausch ohne extra Ebene, Cel-Verschiebung (Tauschen/Lücke) und benutzerdefinierte Cel-Daten.',
        'Zwiebelschalen (Onion Skinning): Konfiguriere Vor-/Zurück-Anzahl, Deckkraftabfall, Schrittweite, Vorher/Nachher-Tönung und Loop-Umbruch im Timeline-Popover oder unter Einstellungen → Arbeitsbereich.',
      ],
      steps: [
        'Lege 4–8 Frames für einen Lauf- oder Idle-Zyklus an und erstelle benannte Tags wie „Idle“ (Ping-Pong) und „Run“ (Vorwärts).',
        'Aktiviere im Zwiebelschalen-Popover 1–2 vorherige Frames mit Blau/Rot-Färbung und Loop-Umbruch, damit der letzte Frame sauber an Frame 1 anschließt.',
        'Muss ein Arm in Frame 3 hinter dem Torso und in Frame 6 davor liegen, ändere einfach den Cel-Z-Index statt eine neue Ebene anzulegen.',
      ],
      tip: 'Springe mit Komma (,) und Punkt (.) frameweise durch den Zwiebelschalen-Vergleich und prüfe das Gesamttempo anschließend mit P.',
    },
    {
      heading: 'Tileset- & Tilemap-Arbeitsbereich',
      location: 'Modusumschalter oben (2D → Tileset / Tilemap) · Timeline-Panel (Tilemap-Ebenen)',
      body: 'Schneide und konfiguriere Kachelsätze samt Kollision, Tags, Animation und 4-Kanten-Terrain im Tileset-Arbeitsbereich, baue gekachelte Chunk-Level im Tilemap-Arbeitsbereich und exportiere PNG, Tiled .tmj/.tsx oder Game-Ready-ZIP-Pakete.',
      items: [
        'Tileset-Arbeitsbereich: Erstelle Tilesets aus importierten PNG-Bögen, leeren Rastern oder 2D-Kunst; schneide mit Kachelgröße, Versatz X/Y, Abstand X/Y, Leere überspringen und Farbschlüssel-Transparenz; bearbeite Namen, Kollisionsboxen (Keine/Voll/Eigene), Tags & Eigenschaften, 4-Kanten-Terrain-Regeln (N/O/S/W) sowie Kachelanimationen.',
        'Tilemap-Arbeitsbereich (9 Werkzeuge): Male auf 16×16-Chunk-Ebenen mit Pinsel, 4-Kanten-Terrainpinsel, Radierer, Rechteck, Füllen, Pipette, Auswahl, Verschieben und Schwenken; drehe oder spiegle Kacheln per H/V und 90°; prüfe animierte Kacheln live und passe das Map-Raster jederzeit an.',
        'Automatische Migration & Engine-Export: Ältere Timeline-Tilemap-Ebenen werden automatisch in das einheitliche Tilemap-Modell überführt; exportiere PNG-Karten, PXLB-JSON, Tiled .tmj/.tsx oder das komplette Game-Ready-Paket (.zip).',
      ],
      steps: [
        'Schalte oben im Modusumschalter auf Tileset, um ein Sheet zu laden oder zu schneiden und Kollision, 4-Kanten-Terrain sowie Animationen festzulegen.',
        'Wechsle zu Tilemap, um Wände, Wasser und automatisches 4-Kanten-Terrain samt Spiegeln/Drehen auf Chunk-Ebenen aufzutragen.',
        'Nutze Rechteck, Eimer und Auswahl/Verschieben für ganze Level-Bereiche und aktiviere die Live-Animation.',
        'Lade unter Export-Studio → Backup / Projekt das Game-Ready-ZIP-Paket oder einzelne .tmj/.tsx- und PNG-Dateien herunter.',
      ],
      tip: 'Halte die Nord/Ost/Süd/West-Kantenmasken im Tileset-Arbeitsbereich konsistent, damit der 4-Kanten-Terrainpinsel Übergänge automatisch sauber schließt.',
    },
  ],
  palette: [
    {
      heading: 'Indexed8 vs. RGBA8 & Live-Umfärbung',
      location: 'Neues Dokument · Weitere Werkzeuge → Projekteigenschaften',
      body: 'Wähle zwischen echtem 256-Farben-Indexmodus mit sofortigem globalem Farbtausch und unbegrenztem 32-Bit-RGBA inklusive Alpha.',
      items: [
        'Indexed8-Modus (bis zu 255 Farben + Index 0 transparent): Speichert pro Pixel den Palettenslot. Änderst du eine Farbe in der Palette, färben sich alle passenden Pixel im gesamten Dokument über alle Frames sofort um.',
        'RGBA8-Modus: Speichert volle 32-Bit-RGBA-Werte pro Pixel ohne Farblimit – ideal für freie Illustrationen und Post-Processing.',
        'Verlustfreie Konvertierung: Wandle bestehende Projekte jederzeit in den Projekteigenschaften zwischen Indexed8 und RGBA8 um.',
      ],
      steps: [
        'Wähle beim Erstellen eines neuen Dokuments (oder später in Projekteigenschaften) Indexed8 oder RGBA8.',
        'Bearbeite im Indexed8-Modus ein Palettenfeld im Farbwähler und beobachte, wie sich Charakterfarben frameübergreifend live anpassen – perfekt für alternative Skins.',
      ],
      tip: 'Ist eine Indexed8-Palette mit 256 Farben voll, wechsle in den Projekteigenschaften zu RGBA8 oder reduziere zuerst die Palettengröße.',
    },
    {
      heading: 'Farbwähler, Drag-to-Fill & Shading-Rampen',
      location: 'Farbfelder oben (Farbwähler-Popover) · Angedocktes Paletten-Panel',
      body: 'Wähle und mische Farben mit mehreren Farbmodellen, fülle Flächen per Drag-and-Drop und schattiere entlang definierter Licht-/Schatten-Rampen.',
      items: [
        'Farbwähler-Ansichten: Farbrad, HSV-, HSL- und RGB-Regler, exakte Hex-Eingabe, Farbverlauf der letzten Farben und Anzeige des nächsten Paletten-Treffers.',
        'Farbe per Ziehen füllen: Ziehe die aktive oder vorherige Farbe aus der oberen Leiste (oder ein Palettenfeld) direkt auf die Leinwand, um dort sofort zu füllen.',
        'Shading-Modi & Verlaufsgenerator: Schalte im Paletten-Panel zwischen Aus, Aufhellen und Abdunkeln entlang deiner Rampe um oder erzeuge weiche RGB/HSV-Verläufe zwischen zwei Farben.',
        'Packed vs. Anywhere & Palettensperre: Ordne Felder kompakt in Packed oder thematisch sortiert im festen Spaltenraster (Anywhere) an und sperre die Palette gegen versehentliche Änderungen.',
      ],
      steps: [
        'Bestimme Schatten- und Highlight-Farbe im Paletten-Panel und erzeuge mit dem Gradient-Generator eine HSV-Rampe für natürliche Farbtonverschiebung.',
        'Stelle den Pinsel auf Shading → Abdunkeln, um Schatten direkt entlang der Rampe aufzutragen.',
        'Schalte das Layout auf Anywhere zum Gruppieren nach Materialien (Haut, Rüstung, Laub) und aktiviere die Palettensperre.',
      ],
      tip: 'Verschiebe beim Schattieren im Farbwähler oder Farbhelfer den Farbton leicht statt nur Weiß oder Schwarz beizumischen – so bleiben Pixelgrafiken lebendig.',
    },
    {
      heading: 'Lospec-Import, Farbextraktion, Sortieren & Reduzieren',
      location: 'Palettenmenü · Neues-Dokument-Vorlagen · Import/Export-Aktionen',
      body: 'Lade Community-Paletten per Slug, extrahiere Farben aus Bildern oder Auswahlen und verschlanke Paletten durch Clustering.',
      items: [
        'Direkter Lospec-Abruf: Gib einen Lospec-Paletten-Slug im Paletten-Panel oder beim Erstellen eines Dokuments ein, um die exakten Hex-Werte zu laden.',
        'Import & Extraktion: Importiere Paletten aus .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, PNG/JPG-Bildern, dem gesamten Kunstwerk oder nur der aktiven Auswahl.',
        'Sortieren, Reduzieren & Bereinigen: Sortiere nach 8 Eigenschaften (Farbton, Sättigung, Helligkeit/Luminanz, R, G, B, Alpha, Nutzung), reduziere mit dem Quantisierungsregler, entferne ungenutzte Farben und exportiere als .hex, .gpl, .pal oder Paletten-PNG.',
      ],
      steps: [
        'Öffne im Palettenmenü den Lospec-Import und gib etwa „endesga-32“ oder „resurrect-64“ ein.',
        'Oder lade ein Referenz-PNG, wähle Extrahieren → Aus Auswahl, entferne ungenutzte Farben und sortiere nach Farbton + Luminanz.',
      ],
      tip: 'Kombiniere Color Remap (unter Weitere Werkzeuge) mit einer importierten Lospec-Palette, um ein komplettes RGBA-Sprite automatisch auf eine Ziel-Retro-Palette umzustellen.',
    },
  ],
  export: [
    {
      heading: 'Einzelbilder & Spritesheets (inkl. Engine-Metadaten)',
      location: 'Obere Leiste → Export-Studio (Tabs Bild & Spritesheet)',
      body: 'Rendere gestochen scharfe Nearest-Neighbor-Exporte in exakter Ganzzahl-Skalierung sowie strukturierte Spritesheets für PXLB, Aseprite, Unity und Godot.',
      items: [
        'Tab Bild: Exportiere PNG, indiziertes PLTE-PNG (echtes Paletten-PNG im Indexed-Modus), BMP oder JPEG mit 1×–16× Skalierung; inklusive Trimmen transparenter Ränder, Nur Auswahl, Nur aktive Ebene als PNG, Alle Frames als ZIP und optionalem Wasserzeichen.',
        'Tab Spritesheet: Horizontaler Streifen, vertikaler Streifen, festes Raster oder kompaktes Packed-Layout mit Außenabstand, Innenabstand, 1×–8× Skalierung und JSON für PXLB, Aseprite, Unity oder Godot.',
        'Spritesheet-Slicer beim Import: Zerschneide externe Spritesheet-PNGs mit frei wählbaren Zellgrößen (4–256px) sauber in eine neue PXLB-Animation.',
      ],
      steps: [
        'Öffne Export-Studio → Bild für ein scharfes 4×- oder 8×-Showcase-PNG und aktiviere Trimmen für enge Ränder.',
        'Wechsle auf Spritesheet, wähle Packed oder Grid mit 1–2px Padding gegen Texture-Bleeding sowie das Unity- oder Godot-JSON-Format.',
      ],
      tip: 'Nutze Indexed PLTE PNG, wenn deine Retro-Engine strikte Hardware-Paletten oder besonders kleine Dateien benötigt.',
    },
    {
      heading: 'Animationen, Tag-Bereiche & Timelapse-Aufnahme (.pxtl)',
      location: 'Export-Studio (Tabs Animation & Timelapse) · Einstellungen → Speicher & Backups',
      body: 'Teile endlos laufende Sprite-Animationen oder automatisch pro Pinselstrich aufgezeichnete Speedpaint-Videos.',
      items: [
        'Tab Animation: Exportiere GIF89a, verlustfreies 32-Bit-APNG oder verlustfreies MOV-Video in 1×–8×; schränke auf Frame-Bereiche oder Frame-Tags ein und überschreibe bei Bedarf die Abspielrichtung (Vorwärts, Rückwärts, Ping-Pong).',
        'Timelapse-Aufzeichnung (.pxtl): Zeichnet Pinselstriche kontinuierlich im Hintergrund auf, sobald sie unter Einstellungen → Speicher & Backups aktiv ist.',
        'Timelapse-Export: Rendere aufgezeichnete .pxtl-Sessions als 24fps-MOV, APNG oder GIF mit wählbarer Geschwindigkeit und Skalierung oder exportiere/importiere die rohe .pxtl-Datei.',
      ],
      steps: [
        'Öffne Export-Studio → Animation, wähle GIF oder APNG, begrenze auf einen Tag wie „Run“ und exportiere mit 4× Skalierung für scharfe Pixel auf Social Media.',
        'Wechsle nach Abschluss auf Timelapse, passe den Geschwindigkeitsfaktor an und exportiere MOV/GIF samt roher .pxtl-Sitzung.',
      ],
      tip: 'APNG erhält echte 8-Bit-Teiltransparenz ohne die 1-Bit-Kantenstufen und das 256-Farben-Limit von GIF.',
    },
    {
      heading: 'Game-Ready-ZIP, Projektdateien, Austausch & Auto-Backup / Google Drive',
      location: 'Export-Studio → Backup / Projekt · Speichern oben · Galerie · Einstellungen → Speicher & Backups',
      body: 'Exportiere fertige Engine-ZIP-Pakete, tausche geschichtete Projekte mit Desktop-Editoren aus und sichere deinen Stand automatisch lokal sowie in Google Drive.',
      items: [
        'Game-Ready-Asset-Paket (.zip): Ein-Klick-Archiv mit export.json-Manifest, Spritesheet PNG + JSON, Palette (.hex), Tileset-PNGs + Tiled .tsx, Tiled .tmj-Karten und 3D-.glb-Modellen (sofern Voxel vorhanden sind) in sauberer Ordnerstruktur.',
        'PXLB-Projekt (.pxlb.json) & Galerie: Jeder Speichervorgang landet in der lokalen Galerie (mit Ordnern, Werk-Statistiken [i], 3-Tage-Papierkorb und URL-Deeplinks). .pxlb.json bewahrt Ebenen, Cels, Tags, Tilemaps und 6-Seiten-3D-Daten.',
        'Pixel-Art-Interoperabilität: Importiere und exportiere binäre .px-Dateien, .aseprite / .ase-Animationen (inkl. Ebenen, Tags, Palette und Tilemap-Chunks) sowie geschichtete .psd-Dateien.',
        'Auto-Backup & Google Drive-Sync: Aktiviere automatisches Speichern und versionierte IndexedDB-Backups mit Ein-Klick-Wiederherstellung oder verbinde Google Drive für geräteübergreifende Synchronisierung inkl. Konfliktlösung.',
      ],
      steps: [
        'Klicke regelmäßig oben auf Speichern, um die Galerie zu aktualisieren und Backup-Punkte anzulegen.',
        'Öffne Export-Studio → Backup / Projekt und lade mit „Game-Ready-ZIP herunterladen“ Sprites, Paletten, Tilesets/Tilemaps und optionale 3D-.glb-Modelle gebündelt herunter.',
        'Exportiere für Teamkollegen .aseprite, .psd oder .px neben .pxlb.json oder aktiviere Google Drive-Sync unter Einstellungen → Speicher & Backups.',
      ],
      tip: 'Gelöschte Werke bleiben 3 Tage im Galerie-Papierkorb erhalten, bevor sie endgültig entfernt werden.',
    },
  ],
  themes: [
    {
      heading: 'Integrierte Presets, 12 Farb-Tokens & eigene Assets',
      location: 'Einstellungen → Erscheinungsbild → Theme & Eigene Icons & Schrift',
      body: 'Passe jedes Panel, Licht-/Schattenkanten, Leinwandhintergrund, Icons und UI-Schriftart von PXLB Studio in Echtzeit an.',
      items: [
        'Presets & 12-Token-Live-Editor: Wähle PXLB Dark, PXLB Classic Gray, Dark Citrus oder wechsele zu Custom, um bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk und focus live einzustellen.',
        'Eigene PNG-Icon-Pakete: Tausche einzelne HUD-/Werkzeug-PNGs im durchsuchbaren Raster aus, lade PNG/ZIP-Pakete hoch oder prüfe fehlende Zuordnungen direkt in den Einstellungen.',
        'Eigene UI-Schrift (.ttf): Lade beliebige TrueType (.ttf)-Schriftdateien direkt (unterstützt Custom/font/ sowie ältere Pixquare/themes/Custom/-Ordner in Archiven).',
      ],
      steps: [
        'Wähle unter Einstellungen → Erscheinungsbild ein Basis-Theme (z. B. PXLB Dark) und passe accent, viewport sowie bevelHi für angenehmen Kontrast an.',
        'Scrolle zu Eigene Icons & Schrift, um eine .ttf-Pixelschrift oder Ersatz-PNG-Icons hochzuladen.',
      ],
      tip: 'Achte auf guten Kontrast zwischen panel, border, text und muted, damit feine Timeline-Linien und aktive Werkzeugränder jederzeit lesbar bleiben.',
    },
    {
      heading: 'Community-Themes & Vollpaket vs. Nur Farben',
      location: 'Einstellungen → Erscheinungsbild → Community-Themes',
      body: 'Durchsuche kuratierte Community-Themes, importiere lokale .zip-Theme-Archive und wechsele Stile risikofrei.',
      items: [
        'Katalog & .zip-Import: Filtere Community-Themes per Suche, prüfe enthaltene Assets (Farben, Icons, Schrift) sowie Hell/Dunkel-Tags oder installiere lokale Archive über „.zip importieren...“.',
        'Anwenden vs. Nur Farben: „Anwenden“ installiert das komplette Paket (Farben + eigene Icons + Schrift), während „Nur Farben“ lediglich die Farbpalette übernimmt und deine Icons/Schrift behält.',
        'Heruntergeladene Pakete verwalten: Wechsle schnell zwischen gespeicherten Paketen oder entferne nicht mehr benötigte Themes.',
      ],
      steps: [
        'Lade unter Einstellungen → Erscheinungsbild → Community-Themes ein gewünschtes Paket im Katalog herunter.',
        'Wechsle zu Heruntergeladen und klicke auf Anwenden (kompletter Look) oder Nur Farben (für Standard-PXLB-Icons).',
      ],
      tip: 'Lokale Theme-Zips lassen sich direkt über „.zip importieren...“ testen – ungültige Archive ohne theme.json oder colors.json werden sicher abgewiesen.',
    },
    {
      heading: 'Eigene Themes paketieren & einreichen (.zip-Bundle)',
      location: 'Einstellungen → Erscheinungsbild → Community-Themes → Theme paketieren & beitragen',
      body: 'Bündele deine aktiven Farben mit optionalen Icons und .ttf-Schriftart zu einem geprüften <id>-theme.zip-Paket.',
      items: [
        'Live-Manifest & Validierung: Trage Theme-Name, kebab-case-ID-Slug, Autor, SemVer-Version (z. B. 1.0.0) und Beschreibung ein und wähle, ob eigene Icons und Schrift mitgepackt werden.',
        'Automatische Größenprüfung: Vor dem Export wird geprüft, ob alle Pflichtfelder gültig sind und das Archiv unter dem Limit von 8 MiB bleibt.',
        'Export, Lokaltest & Einreichung: Lade <id>-theme.zip herunter, teste es sofort über „In Heruntergeladene speichern“, kopiere theme.json oder reiche es über support@pxlb.fun / https://pxlb.fun ein.',
      ],
      steps: [
        'Stelle deine 12 Farb-Tokens sowie optionale Icons/Schrift unter Einstellungen → Erscheinungsbild fertig.',
        'Klappe „Theme paketieren & beitragen“ auf, fülle Name, gültigen ID-Slug, Autor und Version (z. B. 1.0.0) aus und prüfe die Bereit-Anzeige.',
        'Teste per „In Heruntergeladene speichern“ und exportiere anschließend <id>-theme.zip.',
      ],
      tip: 'Überschreitet das Paket durch sehr große Schriftarten oder hochauflösende PNGs die 8-MiB-Grenze, wähle optionale Assets ab oder nutze kompakte 16×16 / 24×24 PNG-Icons.',
    },
  ],
  shortcuts: [
    {
      heading: 'Standard-Tastenkürzel für Werkzeuge, Bearbeitung & Navigation',
      location: 'Leinwand · Tastenkürzel-Übersicht (?) · Einstellungen → Tastenkürzel',
      body: 'Alle wichtigen Werkzeuge, Bearbeitungsbefehle, Ebenenaktionen und Wiedergabekürzel folgen plattformübergreifend einheitlichen Bindungen (Mod = Strg unter Windows/Linux bzw. ⌘ unter macOS).',
      items: [
        'Werkzeuge: B (Pinsel), E (Radierer), L (Linie), R (Form), S (Auswahl), G (Füllen), I (Pipette), M oder V (Verschieben), H (Hand / Schwenken). Halte jederzeit Leertaste (Space) auf der Leinwand gedrückt, um vorübergehend zu schwenken.',
        'Bearbeiten & Auswahl: Mod+Z (Rückgängig), Mod+Y oder Strg/⌘+Shift+Z (Wiederherstellen), Mod+A (Alles auswählen), Mod+C (Kopieren), Mod+X (Ausschneiden), Mod+V (Einfügen), Mod+T (Frei Transformieren), Entf/Backspace (Auswahl löschen).',
        'Pinsel & Ansicht: [ / ] (Pinsel kleiner/größer), Q (Schnellmenü), Tab (UI ein/aus), Mod+0 (Ansicht einpassen), ? (Tastenkürzel-Übersicht öffnen).',
        'Form- & Overlay-Tasten: Shift (1:1 / 45° einschränken), Alt (im Formwerkzeug drehen), Enter (Kurve/Polylinie/Transformation anwenden), Escape (Overlay oder Dialog abbrechen).',
      ],
      steps: [
        'Drücke jederzeit ? auf der Leinwand (oder klicke in diesem Handbuch auf Tastaturkürzel), um deine aktuelle Belegung anzuzeigen.',
        'Nutze Space + Ziehen zum schnellen Navigieren und [ / ] für Pinselgrößen, ohne den Cursor vom Pixel zu nehmen.',
      ],
      tip: 'Die Leertaste (Space) aktiviert vorübergehendes Schwenken – Play/Pause für Animationen liegt standardmäßig auf P, nicht auf Space.',
    },
    {
      heading: 'Ebenen- & Timeline-Wiedergabe-Kürzel',
      location: 'Timeline-Panel · Einstellungen → Tastenkürzel (Kategorien Ebenen & Timeline)',
      body: 'Springe mit Einzeltasten-Frame-Steuerung und Shift/Alt-Ebenen-Kürzeln mühelos durch Ebenenstapel und Animationsframes.',
      items: [
        'Ebenen: Shift+N (Neue Ebene), Shift+D (Ebene duplizieren), Shift+M (Nach unten zusammenführen), Shift+V (Sichtbarkeit umschalten), Alt+↑ (Obere Ebene), Alt+↓ (Untere Ebene).',
        'Timeline-Navigation & Wiedergabe: Komma , (Vorheriger Frame), Punkt . (Nächster Frame) und P (Animation abspielen / pausieren).',
      ],
      steps: [
        'Wechsle mit Alt+↑ / Alt+↓ zwischen Lineart und Schattenebene und verfolge das kurze Aufleuchten der gewählten Ebene.',
        'Steuere mit , und . einzelne Frames durch und prüfe danach die flüssige Bewegung mit P.',
      ],
      tip: 'Solange ein aktives Overlay (Frei Transformieren, Bezierkurve oder Polylinie) geöffnet ist, haben Enter und Escape Vorrang vor Werkzeugkürzeln.',
    },
    {
      heading: 'Eigene Belegungen & Konfliktauflösung',
      location: 'Einstellungen → Tastenkürzel',
      body: 'Passe alle 30 konfigurierbaren Befehle exakt an deinen Workflow oder ein externes Makropad an.',
      items: [
        'Interaktive Tastenaufnahme: Klicke unter Einstellungen → Tastenkürzel auf eine Aktion und drücke die gewünschte Taste oder Mod/Alt/Shift-Kombination.',
        'Automatische Konfliktauflösung: Wird eine bereits vergebene Kombination gewählt, entfernt PXLB Studio sauber die alte Zuweisung und markiert die Änderung.',
        'Aufheben & Zurücksetzen: Entferne einzelne Zuweisungen oder stelle jederzeit den Werkszustand wieder her.',
      ],
      steps: [
        'Öffne Einstellungen → Tastenkürzel (oder springe über Tastaturkürzel oben im Handbuch dorthin).',
        'Wähle die gewünschte Aktion (z. B. Wiedergabe umschalten oder Pipette) und drücke deine neue Tastenkombination.',
        'Drücke zurück auf der Leinwand ?, um die aktualisierte Belegung in der Übersicht zu prüfen.',
      ],
      tip: 'Strukturelle Leinwandtasten (Space Schwenken, Shift Einschränken, Enter Anwenden, Escape Abbrechen, Entf Leeren) bleiben fest reserviert.',
    },
  ],
  workflows3d: [
    {
      heading: '2D-Leinwand als Basis & Wechsel zwischen 2D / Geteilt / 3D',
      location: 'Ansichtsumschalter oben (2D / Geteilt / 3D) · 3D-Bodenleiste · 3D-Inspektor',
      body: 'PXLB Studio behandelt immer dein 2D-Pixeldokument samt Timeline als alleinige Quelle der Wahrheit; ist 3D aktiviert, wird daraus nicht-destruktiv und live ein 3D-Mesh erzeugt.',
      items: [
        'Feature-Gating: Die 3D-Ansicht und der .glb-Export sind sichtbar, wenn NEXT_PUBLIC_PXLB_3D_ENABLED aktiv ist, und bleiben in reinen 2D-Builds verborgen.',
        '2D-, Geteilt- & 3D-Ansicht: Male im Geteilt-Modus links in 2D und sieh rechts live Beleuchtung, Bevel und Volumen entstehen – oder wechsle für 360°-Inspektion und Frame-Wiedergabe in die volle 3D-Ansicht.',
        'Unabhängige Arbeitsbereich-Profile: 2D und 3D speichern getrennte Panel-Layouts, damit der 3D-Inspektor niemals deinen 2D-Zeichenbereich einengt.',
      ],
      steps: [
        'Zeichne dein Sprite oder deinen Charakter in 2D auf transparentem Hintergrund oder einer einfarbigen Basisebene.',
        'Schalte oben auf Geteilt, um Pixelkorrekturen links sofort im 3D-Licht rechts zu überprüfen.',
        'Nutze in der 3D-Bodenleiste Wireframe, Kamera zurücksetzen, Auto-Orbit, Basis ausblenden oder Animations-Wiedergabe.',
      ],
      tip: 'Die 3D-Erzeugung verändert niemals deine 2D-Pixel oder `.pxlb`-Komposition – du kannst 3D jederzeit ab- oder zuschalten.',
    },
    {
      heading: 'Objekt-Workflow, 5 Generatoren, Oberflächen & Multi-Level-Bevel',
      location: '3D-Inspektor (Objekt-Workflow) · Geometrie & Kanten · Erscheinungsbild',
      body: 'Verwandle Requisiten, Icons, Abzeichen und Architektur-Sprites in plastische 3D-Modelle mit echten geometrischen Fasen und haptischen Materialien.',
      items: [
        '5 Mesh-Generatoren: Extrudiert (Tiefe 0,2–6,0×), Aufblasen/Inflate (Kugel, Kissen, Kuppel), Drehkörper/Lathe (um Mittel- oder Spiegelachse für Tränke und Säulen), Voxel (exakte 1:1-Würfel) und Geschichtet/Layered (Z-Abstand 0,1–3,0×).',
        'Multi-Level-Bevel-System: Einzel-, Doppel-, Dreifach- oder benutzerdefinierte Stufen sowie 5 Schnell-Presets; mische Pixel- vs. Weich-Schattierung, Chamfer / Rounded / Concave / Convex oder Custom-Bezierkurve, Übergangsform sowie Breite und Tiefe pro Stufe.',
        'Materialien & Ebenen-3D-Rollen: Wähle zwischen Vertex („Scharfe Pixel“) und Textur („Weiche Textur“), den Finishes Matt, Seidenmatt, Glanz oder Metall sowie 3D-Rollen je Ebene (Erben, Teil, Oberflächendetail Vorne/Beide/Hinten, Ausschließen).',
      ],
      steps: [
        'Wähle im Objekt-Workflow den passenden Generator (z. B. Extrudiert für Schwert/Schild, Lathe für einen Heiltrank oder Voxel für Klötze).',
        'Öffne Geometrie & Kanten → Multi-Level-Bevel, wähle 2 oder 3 Stufen mit Profil Rounded oder Custom Bezier Curve für markante Kantenlichter.',
        'Wähle Glanz oder Metall unter Erscheinungsbild und setze flache Details wie Runen oder Augen als Oberflächendetail.',
      ],
      tip: 'Wirkt ein extrudiertes Sprite anfangs flach, erhöhe die Extrusionstiefe auf ca. 1,2–2,0×, wähle 2 Bevel-Stufen und drehe die Kamera in eine Dreiviertel-Perspektive.',
    },
    {
      heading: 'Volumetrische Charakterrekonstruktion & GLB-3D-Export',
      location: '3D-Inspektor (Charakter-Workflow) · Bodenleiste (Basis ausblenden) · Export-Studio → 3D-Modell (.glb)',
      body: 'Rekonstruiere frontale 2D-Pixelcharaktere als frei um 360° drehbare 3D-Figuren mit eigenständigem Kopf, Torso und Gliedmaßen unter Erhalt gleichfarbiger Innendetails.',
      items: [
        'Konstruktionsstile: Toy Rounded, Toy Block oder Voxel Hero mit einstellbarer Rundung, Tiefenskalierung und stimmiger Seiten-/Rückseiten-Synthese.',
        'Räumliche Hintergrund-Exklusion: „Basis ausblenden“ verwendet räumliches Flood-Fill von den Leinwandrändern statt naivem Farbvergleich – cremefarbene Schuhe oder weiße Augen bleiben selbst auf passendem hellem Hintergrund erhalten.',
        'Teile-Inspektor & Ebenen-Überschreibungen: Erkenne Teile automatisch, prüfe Regionen auf der 2D-Karte und justiere Teil-Typ, Begrenzung, Z-Versatz und Neigung.',
        'GLB-Export (.glb): Exportiere statische oder animierte .glb-Modelle aus Export-Studio → 3D-Modell (.glb) mit Live-Szeneneinstellungen oder Export-Überschreibungen.',
      ],
      steps: [
        'Schalte im 3D-Inspektor von Objekt auf Charakter um und wähle Toy Rounded oder Toy Block.',
        'Klicke bei einfarbigem Hintergrund unten auf Basis ausblenden – die Figur wird sauber freigestellt, ohne helle Details im Inneren auszustanzen.',
        'Klicke auf Teile automatisch erkennen und verfeinere Grenzen oder Z-Offsets im 360°-Rundblick.',
        'Exportiere über Export-Studio → 3D-Modell (.glb) dein statisches oder animiertes .glb für Godot, Unity, Blender oder Web-Viewer.',
      ],
      tip: 'Vermeide einzelne Störpixel direkt am äußersten Leinwandrand bei einfarbigem Hintergrund, damit das räumliche Flood-Fill die Figur lückenlos umschließt.',
    },
  ],
}
