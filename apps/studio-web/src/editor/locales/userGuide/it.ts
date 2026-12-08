import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_IT: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Barra di scorrimento sinistra, Strumento rapido e Motore pennelli',
      location: 'Strumenti barra superiore · Barra di scorrimento sinistra · Barra azioni contestuali (sopra la tela)',
      body: 'Combina i cursori diretti di Dimensione/Opacità sul lato sinistro con le modalità pennello specializzate nella barra contestuale per pixel precisi, dithering, fusione acquerello o timbri pixel.',
      items: [
        'Cursori Dimensione e Opacità: la dimensione del pennello va da 1–32px (tocca l’indicatore px per i segnalibri di dimensione oppure scorri orizzontalmente / clicca sull’icona della griglia per il pannello completo 1–32px). L’opacità va da 0–100%; impostare 0% trasforma il pennello in una gomma non distruttiva.',
        'Strumento rapido dei cursori: il pulsante circolare tra Dimensione e Opacità attiva lo strumento rapido configurato (Contagocce per impostazione predefinita). Tocca per cambiare strumento oppure tieni premuto (>180 ms) per un passaggio momentaneo che torna indietro al rilascio.',
        '9 modalità pennello: Quadrato, Rotondo, Dither (motivi Bayer 4×4, Diagonale, Righe O, Righe V, Rumore), Spray, Spray con opacità, Caos, Contorno (riempimento lazo a mano libera), Sfocatura (sfocatura radiale 3×3, supportata anche sulla Gomma) e Personalizzato (timbro pixel catturato da una selezione con spaziatura Allineata o Continua).',
        'Rifiniture del tratto: attiva la pulizia Pixel-Perfect sui pennelli da 1px per evitare angoli a L indesiderati, regola il cursore Stabilizzatore per curve più fluide o attiva la modalità Acquerello per fondere i tratti sovrapposti in modo pulito.',
      ],
      steps: [
        'Seleziona Pennello (B) nella barra superiore e scegli una dimensione base dalla barra di scorrimento sinistra o dal pannello dimensioni.',
        'Attiva Pixel-Perfect nella barra azioni contestuali quando tracci linee nette da 1px.',
        'Per ombreggiare rapidamente con motivi, imposta la modalità pennello su Dither e scegli Bayer 4×4 o Diagonale.',
        'Per timbrare un dettaglio sprite riutilizzabile, seleziona i pixel con Selezione (S), salva o cattura un pennello personalizzato in Oggetti/Pennelli predefiniti e dipingi in modalità Personalizzato → Allineato o Continua.',
      ],
      tip: 'Tieni premuto >180 ms sullo Strumento rapido tra i cursori per campionare un colore con il Contagocce o cancellare un pixel fuori posto, poi rilascia per tornare subito allo strumento precedente.',
    },
    {
      heading: 'Linee, Curve, Polilinee, Forme e Secchiello',
      location: 'Barra superiore (Linea, Forma, Riempimento) · Barra contestuale · Modificatori forma barra sinistra',
      body: 'Costruisci sprite geometrici, tile isometrici e riempimenti sfumati con precisione grazie allo snap agli angoli, alle maniglie di curva modificabili e ai secchielli con gradiente.',
      items: [
        'Modalità Linea e Curva: linee rette con snap isometrico Angolo perfetto opzionale (0°, 26.565° isometrico 2:1, 45°, 63.435° 1:2 e 90°), modalità Curva di Bézier a 2 maniglie in tempo reale (doppio tocco con un punto per chiudere subito una retta o singola curva) e Anti-Aliasing automatico opzionale.',
        'Concatenamento Polilinea: attiva Tieni premuto Forma rapida in Impostazioni → Input e strumenti e fai una breve pausa al termine di un tratto Linea per concatenare segmenti; premi Invio / Fine per confermare o Esc per annullare.',
        'Strumento Forma: disegna Rettangoli pieni o solo contorno, Rettangoli arrotondati (Raggio angolo), Ellissi/Cerchi o Poligoni (3+ lati). Tieni premuto Shift (o attiva 1:1) per quadrati/cerchi a proporzioni perfette, passa tra trascinamento da Angolo o dal Centro e tieni premuto Alt o usa Sposta/Ruota nella barra sinistra durante il trascinamento.',
        'Secchiello e Riempimenti gradiente: alterna tinta Piena o Gradiente Lineare/Radiale (trascina il vettore di direzione con snap opzionale a 45° e dithering Bayer 4×4 / Rumore / Righe O), corrispondenza Contigua o Globale, collegamento agli angoli diagonali, Tolleranza (0–64) e campionamento Livello corrente o Visibili.',
      ],
      steps: [
        'Scegli Linea (L) e attiva Angolo perfetto nella barra azioni contestuali per tracciare bordi isometrici 2:1 puliti.',
        'Passa a Forma (R), scegli Poligono con 6 lati in modalità Pieno, poi tieni premuto Alt (o tocca Ruota nella barra sinistra) durante il trascinamento per allineare l’esagono.',
        'Seleziona Secchiello (G), passa a Gradiente lineare con dither Bayer 4×4 e trascina in diagonale su cielo o pavimento per ottenere una sfumatura istantanea.',
      ],
      tip: 'Puoi anche trascinare il campione di colore principale o precedente dalla barra superiore direttamente su qualsiasi area della tela per attivare un riempimento immediato.',
    },
    {
      heading: 'Selezioni, Trasformazione libera, RotSprite e Fluidifica',
      location: 'Barra superiore (Selezione S, Sposta M, Fluidifica) · Barra opzioni selezione · Scorciatoia Mod+T',
      body: 'Isola regioni con maschere booleane, trasforma i pixel con rotazione ottimizzata per pixel art, deforma silhouette o trasferisci ritagli tra progetti.',
      items: [
        '5 tipi di selezione e 5 modalità booleane: scegli Riquadro, Ellisse, Lazo a mano libera, Poligono (clicca i vertici, doppio clic o Applica per chiudere) o Bacchetta magica (Contigua/Globale, Tolleranza 0–64, Livello corrente/Tutti). Combina con Sostituisci, Aggiungi, Sottrai, Interseca o XOR e regola l’opacità delle formiche in marcia.',
        'Trasforma (Mod+T): trascina bordi/angoli per Spostare, Scalare o Inclinare; trascina gli angoli in modalità Prospettiva a 4 angoli; attiva lo smoothing di rotazione pixel-art RotSprite; sposta di 1px con il D-pad su schermo; Rifletti O/V; o allinea allo snap.',
        'Appunti tra opere diverse: Copia (Mod+C) o Taglia (Mod+X) selezioni e Incolla (Mod+V) nello stesso documento o tra opere diverse della Galleria; attiva «Incolla alle coordinate originali» in Impostazioni → Input e strumenti per allineare fotogrammi e livelli.',
        'Strumento Fluidifica: deforma le sagome in modo organico con le modalità Spingi, Espandi o Contrai prima di rifinire i singoli pixel.',
      ],
      steps: [
        'Scegli Selezione (S), imposta Bacchetta magica in modalità Sostituisci, tocca lo sfondo vuoto o uniforme e clicca Inverti nella barra opzioni per isolare il personaggio.',
        'Premi Mod+T per entrare in Trasformazione libera, attiva RotSprite nella barra delle opzioni e trascina la maniglia di rotazione per angoli più puliti rispetto al nearest-neighbor puro.',
        'Premi Invio per applicare, oppure Esc per annullare la trasformazione senza alterare i pixel.',
      ],
      tip: 'Attiva «Incolla alle coordinate originali» in Impostazioni → Input e strumenti quando copi oggetti o arti da un fotogramma o livello a un altro per mantenere l’allineamento esatto.',
    },
    {
      heading: 'Hub Altri strumenti, Regolazioni, Effetti e Guide visive',
      location: 'Barra superiore → Altri strumenti (⋯) · Gestore pannelli area di lavoro',
      body: 'Accedi a effetti di anteprima non distruttivi, regolazioni colore, griglie, simmetria, strumento testo e utilità per cel organizzati in quattro gruppi dentro Altri strumenti.',
      items: [
        'Progetto e Tela: Proprietà progetto (dimensioni tela + conversione Indexed8/RGBA8), Ridimensiona tela (L/A, Origine X/Y, allineamento a 9 ancore, opzione Riscala, Blocca proporzioni) e Guide e griglie (soglia zoom griglia pixel, griglie Rettangolari, Isometriche e Prospettiva fino a 3 punti con priorità snap).',
        'Colore e Regolazioni: Regola colore (tonalità/saturazione/luminosità), Livelli (istogramma RGB/R/G/B/A), Sostituisci colore, Assistente colore (analisi ombre/luci con spostamento di tonalità) e Rimappa colore (adatta facilmente l’opera a una nuova palette).',
        'Effetti e Rifinitura: Contorno FX (4 o 8 direzioni, Interno/Esterno, Colori ignorati), Strumento Testo (font pixel integrati o importati con posizionamento sincronizzato allo zoom e soglia AA), Anti-Aliasing automatico, Post-Elaborazione non distruttiva (CRT, Vignetta, Bloom, Pixel rotondi) e Modificatori (Moltiplicatore velocità animazione + Bake).',
        'Predefiniti, Spazi e Cel: Oggetti/Pennelli personalizzati, Tileset Workspace & Tilemap Workspace (dal selettore modalità in alto), Handy Joystick, Contorno rapido, Sostituzione rapida colore (Precedente → Attivo), Rifletti cel O/V, Ruota cel 90°, Pulisci cel, più Pannello Simmetria (assi multi-gruppo), modalità Tile 3×3, Lavagna di riferimento e Anteprima mobile.',
      ],
      steps: [
        'Apri Altri strumenti → Guide e griglie, configura una guida Isometrica 2:1 o Prospettiva a 2 punti e attiva la modalità Tile 3×3 da Pannelli area di lavoro quando disegni texture ripetibili.',
        'Apri Altri strumenti → Contorno FX, scegli Esterno con angoli a 4 direzioni e verifica in anteprima il bordo netto prima di applicare.',
        'Apri Post-Elaborazione per provare scanline CRT, Bloom o Vignetta dal vivo sull’animazione senza modificare i pixel dei cel.',
      ],
      tip: 'Ridimensiona tela è permanente e non può essere annullato dopo la conferma: salva in Galleria o esporta una copia .pxlb prima di ridurre la tela.',
    },
  ],
  gestures: [
    {
      heading: 'Navigazione touch e scorciatoie multi-dito',
      location: 'Impostazioni → Input e strumenti → Gesti e stilo',
      body: 'Spostati con fluidità sulle tele ingrandite tramite gesti multi-touch personalizzando le soglie per tablet, trackpad o schermi touch.',
      items: [
        'Panoramica, Pizzico e Rotazione: trascina con due dita per spostarti mentre pizzichi per fare zoom tra 0.5× e 24×. Attiva Adattamento rapido con pizzico per inquadrare tutta la tela e abilita Rotazione tela a due dita per schizzi inclinati.',
        'Annulla / Ripeti multi-dito: il tocco con due dita esegue Annulla e con tre dita esegue Ripeti; mantenere il contatto dopo il tocco scorre continuamente nella cronologia.',
        'Scorrimento a tre dita e Cambio fotogramma: assegna lo scorrimento orizzontale a tre dita a Dimensione e Opacità, scorrimento Fotogrammi o Disattivo. Attiva Navigazione a scorrimento per cambiare fotogramma con uno swipe.',
        'Modalità Senza UI a quattro dita: tocca con quattro dita (o premi Tab sulla tastiera) per nascondere tutta l’interfaccia; ripeti il gesto o clicca sul suggerimento per ripristinare i pannelli.',
      ],
      steps: [
        'Apri Impostazioni → Input e strumenti → Gesti e stilo e attiva Adattamento rapido con pizzico e Annulla a due dita / Ripeti a tre dita.',
        'Imposta Scorrimento a tre dita su «Dimensione e Opacità» per regolare rapidamente il pennello senza raggiungere la barra laterale sinistra.',
        'Attiva la modalità Senza UI a quattro dita quando lavori a schermo intero su schermi compatti.',
      ],
      tip: 'Se appoggi il palmo vicino al bordo del tablet, attiva le modalità Solo stilo (o disattiva Disegno touch) in modo che le dita muovano solo la vista mentre la penna disegna.',
    },
    {
      heading: 'Pressione stilo, Apple Pencil Squeeze e Doppio tocco',
      location: 'Impostazioni → Input e strumenti → Pressione e appunti / Gesti e stilo',
      body: 'Configura la risposta alla pressione dello stilo e i comandi sul corpo della penna per sfumare pixel e cambiare strumento all’istante.',
      items: [
        'Mappatura pressione: associa la pressione dello stilo in modo indipendente alla Dimensione pennello e alla Densità dithering a pressione (variando la densità Bayer/motivo in base alla forza del tratto).',
        'Curve di pressione: scegli Lineare, Morbida, Decisa o Gamma personalizzato (0.30–3.00) con grafico in tempo reale.',
        'Azioni stilo e Pressione prolungata: assegna Pencil Squeeze all’apertura di Personalizzazione strumento o Palette colori, imposta il Doppio tocco su Gomma, Contagocce, Griglia o Annulla e attiva Contagocce a pressione prolungata più Selezione rapida livello / Panoramica solo stilo.',
      ],
      steps: [
        'Apri Impostazioni → Input e strumenti e attiva Pressione → Dimensione oppure Dithering a pressione in base al tuo stile di ombreggiatura.',
        'Imposta Curva pressione su Decisa (o porta Gamma personalizzato sopra 1.2) per maggiore controllo su tratti sottili da 1px–4px.',
        'Associa Doppio tocco e Pressione prolungata al Contagocce per transizioni cromatiche velocissime.',
      ],
      tip: 'La Densità dithering a pressione dà il meglio con il Pennello in modalità Dither: una pressione leggera dirada i pixel, mentre una pressione decisa riempie schemi fitti.',
    },
    {
      heading: 'Pannello gesti, Handy Joystick ed ergonomia per mancini',
      location: 'Gestore pannelli area di lavoro · Altri strumenti → Handy Joystick · Impostazioni → Input e strumenti / Area di lavoro',
      body: 'Tieni modificatori frequenti, annulla/ripeti e 6 scorciatoie personalizzate direttamente sotto la mano non dominante.',
      items: [
        'Pannello gesti ancorabile: offre pulsanti touch comodi per Annulla, Ripeti, cambio strumento/colore e ripristino vista nel dock inferiore.',
        'Handy Joystick (6 slot): apri Altri strumenti → Handy Joystick e configura 6 direzioni in Impostazioni → Input e strumenti per attivarle con il pollice; attiva «Ripristina dopo» per far tornare subito lo stick al centro.',
        'Area di lavoro per mancini: attiva Modalità mancini in Impostazioni → Area di lavoro per specchiare in modo ordinato le barre laterali dello studio.',
      ],
      steps: [
        'Apri Impostazioni → Input e strumenti e assegna le tue 6 azioni più usate (ad esempio Contagocce, Griglia pixel, Rifletti O, Fotogramma successivo, Simmetria, Adatta vista) agli slot di Handy Joystick.',
        'Attiva Handy Joystick da Altri strumenti e trascina o dai un colpetto verso uno slot quando ti serve un’azione mentre disegni.',
        'Su tablet senza tastiera, mostra il Pannello gesti da Pannelli area di lavoro per avere Annulla/Ripeti sempre a portata di pollice.',
      ],
      tip: 'Abbina il Pannello gesti al pulsante Strumento rapido della barra sinistra così la mano dominante non lascia mai la tela durante la rifinitura.',
    },
  ],
  timeline: [
    {
      heading: '5 tipi di livello, Maschere, Metodi di fusione e FX livello',
      location: 'Pannello Timeline (colonna Livelli e menu Livello)',
      body: 'Organizza sprite complessi e sfondi usando cinque tipi di livello dedicati, effetti non distruttivi e composizione avanzata per ogni livello.',
      items: [
        '5 tipi di livello: livelli Pixel regolari, Gruppi gerarchici comprimibili (con Maschera di gruppo opzionale), livelli Riferimento (importa immagine/GIF sotto la tela con trasformazione scala/posizione, Ripristina 1:1, Ritaglia e Rasterizza), livelli Tilemap e livelli Magic procedurali.',
        'Proprietà livello e Maschere: 16 Metodi di fusione, Opacità per livello, Blocco alfa (dipingi solo sui pixel opachi esistenti), Maschere di ritaglio (Cropping), Maschere di livello (Clipping), Etichette colore, Visibilità/Blocco e Unisci sotto / Unisci gruppo.',
        'Effetti livello non distruttivi (FX): sovrapponi Colore sovrapposto, Contorno, Anti-Aliasing e Pattern sovrapposto in tempo reale su ogni livello, poi Rasterizza FX solo quando vuoi fissare i pixel.',
        'Modalità area di lavoro: ancora la Timeline in Basso, a Sinistra o a Destra; attiva Timeline a larghezza espansa per animazioni lunghe o Modalità solo livelli per miniature più grandi su illustrazioni statiche; attiva Lampeggio livello attivo per evidenziare il livello scelto.',
      ],
      steps: [
        'Aggiungi un livello Riferimento dal menu della Timeline per ricalcare uno schizzo o una GIF, regolane scala/opacità e disegna su un livello Regolare sopra di esso.',
        'Raggruppa i livelli di ombreggiatura del personaggio in un Gruppo e applica Livello FX → Contorno al gruppo o al livello dello sprite così le modifiche mantengono sempre un bordo pulito.',
        'Attiva Blocco alfa sul livello del colore base per dipingere ombre all’interno della sagoma senza uscire dai bordi.',
      ],
      tip: 'Il livello Base rimane sempre in fondo alla pila e non può essere eliminato, bloccato con Blocco alfa o unito sotto: crea nuovi livelli sopra di esso per parti trasparenti.',
    },
    {
      heading: 'Livelli Magic (Animazione e movimento procedurale)',
      location: 'Pannello Timeline → Aggiungi livello Magic · Impostazioni Magic',
      body: 'Anima increspature d’acqua, stendardi, sfondi parallasse o cicli di colore in modo procedurale partendo da grafica statica.',
      items: [
        'Effetti procedurali: configura scorrimento Parallasse, Inclinazione sinusoidale, distorsione Onda e Tween colore o movimento tra fotogrammi con 7 curve di easing integrate.',
        'Fotogramma sorgente unico: disegna la grafica base sul Fotogramma 1 del livello Magic; PXLB calcola dinamicamente tutti i fotogrammi successivi da quella sorgente.',
        'Converti e combina: mantieni i livelli Magic dinamici in riproduzione ed esportazione oppure rasterizzali in fotogrammi standard per ritocchi manuali pixel per pixel.',
      ],
      steps: [
        'Aggiungi un livello Magic nella Timeline e seleziona il Fotogramma 1 per dipingere un mantello, la superficie dell’acqua o un tile scorrevole.',
        'Apri il menu impostazioni del livello Magic, scegli una modalità effetto (come Onda o Parallasse) e una delle 7 opzioni di Easing.',
        'Premi P per avviare o fermare la riproduzione e regola ampiezza e velocità in diretta.',
      ],
      tip: 'Ricorda di tornare al Fotogramma 1 ogni volta che modifichi i pixel dipinti di un livello Magic; i fotogrammi 2+ mostrano il risultato procedurale.',
    },
    {
      heading: 'Fotogrammi, Tag fotogrammi, Z-Index cel e Onion Skinning',
      location: 'Pannello Timeline · Menu Onion Skin · Controllo velocità animazione',
      body: 'Gestisci con precisione tempi di gioco, segmenti in loop, parti di sprite collegate e sovrapposizioni fantasma tra fotogrammi.',
      items: [
        'Fotogrammi e tempi: aggiungi, duplica, taglia/copia/incolla, riordina o elimina fotogrammi; imposta FPS di progetto o durata in millisecondi per singolo fotogramma; organizza le sequenze in Tag fotogrammi colorati con riproduzione Avanti, Indietro o Ping-Pong e contatore di loop.',
        'Strumenti Cel: Collega cel (e attiva Collegamento automatico alla duplicazione) così sfondi o arti condivisi si aggiornano insieme su più fotogrammi; Scollega per diversificare; regola Opacità per cel; imposta Z-Index personalizzato del cel (badge «z») per cambiare l’ordine di profondità per fotogramma senza duplicare livelli; Sposta cel (Scambia o Spazio) o allega Dati personalizzati cel.',
        'Onion Skinning: apri il menu Onion Skin nella Timeline (o Impostazioni → Area di lavoro per i valori predefiniti) per regolare numero di fotogrammi precedenti/successivi, curva opacità, spaziatura, tinte prima/dopo e continuità sul loop.',
      ],
      steps: [
        'Crea 4–8 fotogrammi per una camminata o posa idle, quindi clicca sulla barra dei Tag fotogrammi per creare tag come «Idle» (Ping-Pong) e «Run» (Avanti).',
        'Apri il menu Onion Skin, attiva 1–2 fotogrammi precedenti in tinta blu/rossa e abilita il raccordo di loop per collegare l’ultimo fotogramma al Fotogramma 1.',
        'Se il braccio del personaggio deve passare dietro il busto al Fotogramma 3 e davanti al Fotogramma 6, modifica lo Z-Index personalizzato di quel cel invece di dividere il livello.',
      ],
      tip: 'Premi Virgola (,) e Punto (.) per scorrere un fotogramma alla volta verificando gli archi con Onion Skin, poi premi P per controllare la fluidità.',
    },
    {
      heading: 'Tileset Workspace e Tilemap Workspace',
      location: 'Selettore modalità barra superiore (2D → Tileset / Tilemap) · Pannello Timeline (livelli Tilemap)',
      body: 'Ritaglia o disegna fogli di tile con collisioni, tag, animazioni e regole terreno a 4 lati in Tileset Workspace, componi mappe a più livelli a chunk in Tilemap Workspace ed esporta PNG, Tiled .tmj/.tsx o pacchetti Game-Ready ZIP.',
      items: [
        'Tileset Workspace: crea tileset da PNG importati, griglie vuote o grafica 2D classica; suddividi con Dimensione tile, Offset X/Y, Spaziatura X/Y, Salta vuoti e Chiave colore; modifica nomi, collisioni (Nessuna/Piena/Personalizzata), tag e proprietà personalizzate, regole Terrain 4 lati (bitmask N/E/S/O) e animazioni multi-fotogramma; riordina, duplica o pulisci i tile inutilizzati.',
        'Tilemap Workspace (9 strumenti): dipingi livelli a chunk 16×16 con Pennello, Pennello Terrain 4 lati, Gomma, Rettangolo, Secchiello, Contagocce, Selezione, Sposta e Pan; applica Rifletti O, Rifletti V e Ruota 90°; attiva l’anteprima animata dal vivo e la griglia; ridimensiona la griglia mappa.',
        'Migrazione legacy e compatibilità engine: i livelli Tilemap legacy nella Timeline restano leggibili e migrano automaticamente nel modello unificato; esporta mappe PNG, PXLB JSON, Tiled .tmj/.tsx o il pacchetto completo Game-Ready Asset Package (.zip).',
      ],
      steps: [
        'Imposta il selettore modalità superiore su Tileset per importare o ritagliare uno sheet (dimensione, offset/spaziatura, chiave colore, collisioni, regole Terrain 4 lati e animazioni).',
        'Passa a Tilemap nel selettore superiore per dipingere mattoni, acqua e terreno automatico a 4 lati sui chunk con Rifletti O/V e Ruota 90°.',
        'Usa Rettangolo, Secchiello e Selezione/Sposta per modificare grandi aree rapidamente e controlla dal vivo i tile animati.',
        'Apri Export Studio → Backup / Progetto (o le azioni di esportazione Tilemap) per scaricare PNG, Tiled .tmj/.tsx o il pacchetto completo Game-Ready ZIP.',
      ],
      tip: 'Assegna maschere Nord/Est/Sud/Ovest coerenti in Tileset Workspace affinché il Pennello Terrain 4 lati raccordi automaticamente bordi e angoli.',
    },
  ],
  palette: [
    {
      heading: 'Modalità colore Indexed8 vs RGBA8 e Ricolorazione dal vivo',
      location: 'Finestra Nuovo documento · Altri strumenti → Proprietà progetto',
      body: 'Scegli tra sprite autentici a 256 colori indicizzati con scambio immediato di palette e pittura libera a 32-bit RGBA + canale alfa.',
      items: [
        'Modalità Indexed8 (fino a 255 colori + Indice trasparente 0): memorizza l’indice dello slot palette per ogni pixel. Modificando un campione nella palette, tutti i pixel di quell’indice si aggiornano all’istante nell’intera opera.',
        'Modalità RGBA8: salva valori colore 32-bit completi per pixel senza limite di tinte e sfumature, ideale per illustrazioni libere o post-elaborazione.',
        'Conversione non distruttiva: converti un progetto esistente tra Indexed8 e RGBA8 in qualsiasi momento da Proprietà progetto.',
      ],
      steps: [
        'Scegli Indexed8 o RGBA8 nella finestra Nuovo documento (o cambia in seguito da Altri strumenti → Proprietà progetto).',
        'In modalità Indexed8, seleziona un campione, modificane il colore nel Selettore colori e guarda aggiornarsi simultaneamente tutti i fotogrammi che usano quello slot: perfetto per skin alternative o colori di squadra.',
      ],
      tip: 'Se la palette è piena (massimo 256 colori in Indexed8), converti in RGBA8 in Proprietà progetto oppure esegui Riduzione palette prima di importare altri campioni.',
    },
    {
      heading: 'Selettori colore, Trascina campione e Rampe di ombreggiatura',
      location: 'Campioni barra superiore (Selettore colori) · Pannello Palette ancorato',
      body: 'Campiona, sfuma e ombreggia in pixel art con più modelli colore, riempimento per trascinamento e generazione automatica di rampe luce/ombra.',
      items: [
        'Viste Selettore colori: passa tra Ruota colori, cursori HSV, cursori HSL, cursori RGB, inserimento Hex esatto, Cronologia colori recenti e indicatore di corrispondenza palette più vicina.',
        'Trascina campione per riempire: trascina il campione Attivo o Precedente dalla barra superiore (o dalla palette) direttamente sulla tela per eseguire subito un riempimento.',
        'Modalità Ombreggiatura e Generatore gradienti: apri la sezione Ombreggiatura nel Pannello Palette per impostare gli strumenti su Disattivo, Schiarisci o Scurisci lungo la rampa attiva, oppure genera sfumature RGB/HSV (Interne/Esterne) tra due colori.',
        'Disposizione Compatta vs Libera e Blocco palette: disponi i campioni in griglia compatta oppure raggruppali liberamente per materiale in una griglia a colonne fisse, poi Blocca la palette per evitare modifiche accidentali.',
      ],
      steps: [
        'Scegli un colore ombra e un colore luce nel Pannello Palette, poi avvia Generatore gradienti (la modalità HSV crea ottime rampe con cambio di tonalità naturale).',
        'Imposta Modalità ombreggiatura su Scurisci sul Pennello per applicare ombre lungo la rampa definita senza dover riselezionare i campioni a ogni tratto.',
        'Passa al layout Libero (Anywhere) per separare gruppi come Pelle, Armatura, Foglie e attiva Blocca palette a lavoro impostato.',
      ],
      tip: 'Nel Selettore colori o in Altri strumenti → Assistente colore, genera luci e ombre variando la tonalità anziché mescolare solo bianco o nero puri.',
    },
    {
      heading: 'Importazione Lospec, Estrazione palette, Ordinamento e Riduzione',
      location: 'Menu Pannello Palette · Predefiniti Nuovo documento · Azioni Esporta/Importa',
      body: 'Scarica palette della community tramite slug, estrai colori da immagini o livelli esistenti e riduci i colori in eccesso automaticamente.',
      items: [
        'Recupero diretto da Lospec: inserisci qualsiasi slug di Lospec nel Pannello Palette o nella finestra Nuovo documento per scaricare e caricare la rampa esatta.',
        'Importazione ed Estrazione: importa palette da .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, immagini PNG/JPG, dall’opera corrente o dalla sola Selezione attiva.',
        'Ordina, Riduci e Pulisci: ordina i campioni per 8 attributi (Tonalità, Saturazione, Luminosità/Luminanza, Rosso, Verde, Blu, Alfa, Utilizzo), usa il cursore Riduzione per quantizzare palette grandi o esegui Rimuovi non usati ed esporta in .hex, .gpl, .pal o PNG Palette.',
      ],
      steps: [
        'Apri il menu del Pannello Palette, scegli Importa da Lospec e digita uno slug come «endesga-32» o «resurrect-64».',
        'Oppure apri un PNG di riferimento, scegli Estrai → Da selezione, poi esegui Rimuovi non usati e Ordina per Tonalità + Luminanza.',
      ],
      tip: 'Abbina Rimappa colore (sotto Altri strumenti) a una palette Lospec importata per ricolorare automaticamente un intero sprite RGBA secondo una palette rétro.',
    },
  ],
  export: [
    {
      heading: 'Immagini statiche e Sprite Sheet (con metadati per Game Engine)',
      location: 'Barra superiore → Export Studio (schede Immagine e Sprite Sheet)',
      body: 'Esporta pixel art nitida con scaling nearest-neighbor a fattore intero e sprite sheet strutturati pronti per PXLB, Aseprite, Unity o Godot.',
      items: [
        'Scheda Immagine: esporta PNG, PNG indicizzato PLTE (vero PNG indicizzato quando sei in modalità Indexed), BMP o JPEG in scala 1×–16×. Filtra con Ritaglia bordi trasparenti, Solo selezione, Esporta solo livello attivo PNG, Esporta tutti i fotogrammi come ZIP o applica una Filigrana personalizzata.',
        'Scheda Sprite Sheet: scegli striscia Orizzontale, striscia Verticale, Griglia fissa o atlante Packed compatto con padding esterno, spaziatura interna, scala 1×–8× e metadati JSON per PXLB, Aseprite, Unity o Godot.',
        'Suddivisione importazione Sprite Sheet: importa un PNG sprite sheet esterno specificando dimensioni celle/tile 4–256px per ricavare automaticamente una nuova animazione PXLB.',
      ],
      steps: [
        'Apri Export Studio → Immagine per salvare un PNG nitido in scala 4× o 8×, attivando Ritaglia se vuoi margini aderenti allo sprite.',
        'Passa alla scheda Sprite Sheet, scegli Packed o Griglia con 1–2px di padding per evitare bleeding delle texture, seleziona il formato JSON Unity o Godot e scarica sia PNG che JSON.',
      ],
      tip: 'Usa PNG indicizzato PLTE quando lavori con pipeline rétro rigorose o vuoi file compatti che preservino esattamente gli indici della palette.',
    },
    {
      heading: 'Animazioni, Intervalli Tag e Registrazione Timelapse (.pxtl)',
      location: 'Export Studio (schede Animazione e Timelapse) · Impostazioni → Archiviazione e backup',
      body: 'Condividi sprite animati in loop o video speedpaint registrati automaticamente tratto dopo tratto.',
      items: [
        'Scheda Animazione: esporta GIF in loop (GIF89a), APNG 32-bit senza perdita o video MOV lossless in scala 1×–8×; limita l’output a un intervallo di fotogrammi o a un Frame Tag e sovrascrivi la direzione (Avanti, Indietro, Ping-Pong).',
        'Registrazione Timelapse (.pxtl): registra i tratti in background quando è abilitata in Impostazioni → Archiviazione e backup.',
        'Esportazione Timelapse: renderizza le sessioni .pxtl a 24fps in MOV, APNG o GIF con velocità e scala intera configurabili, oppure esporta/importa direttamente l’archivio .pxtl.',
      ],
      steps: [
        'Apri Export Studio → Animazione, scegli GIF o APNG, seleziona un Frame Tag (come «Run») e scala 4× affinché i social mostrino pixel nitidi.',
        'Apri la scheda Timelapse al termine del lavoro, regola il moltiplicatore velocità ed esporta MOV/GIF insieme al file di sessione .pxtl.',
      ],
      tip: 'APNG conserva la piena semitrasparenza alfa a 8-bit senza i bordi netti della trasparenza 1-bit o il limite a 256 colori per fotogramma delle GIF.',
    },
    {
      heading: 'Game-Ready ZIP, File di progetto, Interscambio e Backup / Google Drive',
      location: 'Export Studio → Backup / Progetto · Salva barra superiore · Galleria · Impostazioni → Archiviazione e backup',
      body: 'Esporta pacchetti ZIP pronti per i motori di gioco, scambia formati multi-livello con editor desktop e proteggi i tuoi progetti con backup locali e Google Drive.',
      items: [
        'Game-Ready Asset Package (.zip): esportazione in un clic che raccoglie il manifesto export.json, spritesheet PNG + JSON, palette .hex, fogli tileset PNG + Tiled .tsx, mappe Tiled .tmj e modelli 3D .glb (se presenti voxel) in cartelle relative pulite.',
        'Progetto PXLB (.pxlb.json) e Galleria: ogni Salva aggiorna la Galleria interna (Cartelle, Statistiche [i], Cestino 3 giorni, deep link URL). Esporta .pxlb.json per conservare integralmente livelli, cel, tag, tilemap e dati 3D Six-Face.',
        'Interscambio Pixel Art: importa ed esporta progetti binari .px, animazioni .aseprite / .ase (livelli, tag, palette e chunk tilemap) e file .psd a livelli.',
        'Auto-Backup e Google Drive Sync: attiva Salvataggio automatico e Auto-Backup con versioni in IndexedDB e Ripristino con un clic, oppure collega Google Drive per sincronizzare tra dispositivi con gestione dei conflitti.',
      ],
      steps: [
        'Premi regolarmente Salva nella barra superiore per aggiornare la Galleria e creare un punto di ripristino automatico.',
        'Apri Export Studio → Backup / Progetto e clicca Scarica Game-Ready ZIP per impacchettare sprite, palette, tileset/tilemap ed eventuali modelli 3D .glb.',
        'Per collaborare con altri editor pixel art, esporta .aseprite, .psd o .px oltre a .pxlb.json, oppure attiva Google Drive.',
      ],
      tip: 'I progetti eliminati restano nel Cestino della Galleria per 3 giorni prima dell’eliminazione definitiva: apri il Cestino per recuperarli.',
    },
  ],
  themes: [
    {
      heading: 'Temi predefiniti, 12 Token colore e Asset personalizzati',
      location: 'Impostazioni → Aspetto → Tema e Icone e font personalizzati',
      body: 'Personalizza pannelli, riflessi smussati, sfondo della tela, icone e carattere dell’interfaccia di PXLB Studio in tempo reale.',
      items: [
        'Predefiniti ed Editor live 12 token: scegli PXLB Dark, PXLB Classic Gray, Dark Citrus oppure Personalizzato per regolare bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk e focus con anteprima istantanea.',
        'Pacchetti icone PNG personalizzati: sostituisci singole icone HUD/strumenti tramite griglia ricercabile, carica pacchetti PNG/ZIP o verifica le icone mancanti direttamente nelle Impostazioni.',
        'Font UI personalizzato (.ttf): carica qualsiasi file TrueType (.ttf) per l’interfaccia (supporta sia Custom/font/ che le directory legacy Pixquare/themes/Custom/ negli archivi tema).',
      ],
      steps: [
        'Apri Impostazioni → Aspetto e scegli un tema di partenza (ad esempio PXLB Dark), poi regola accent, viewport e bevelHi finché il contrasto è ottimale.',
        'Scorri fino a Icone e font personalizzati per caricare un font .ttf o sostituire singole icone PNG dalla tua cartella.',
      ],
      tip: 'Mantieni un buon contrasto tra panel, border, text e muted affinché le linee sottili della Timeline e i contorni dello strumento attivo restino sempre leggibili.',
    },
    {
      heading: 'Downloader Temi della community e Completo vs Solo colori',
      location: 'Impostazioni → Aspetto → Temi della community',
      body: 'Esplora i temi curati dalla community offline o online, importa pacchetti .zip di terze parti e cambia stile in sicurezza.',
      items: [
        'Catalogo e Importa .zip: filtra i Temi della community per ricerca, controlla gli asset inclusi (Colori, Icone, Font) e il badge chiaro/scuro, oppure clicca Importa .zip... per installare archivi locali.',
        'Applica vs Solo colori: clicca Applica per installare l’intero pacchetto (colori + icone personalizzate + font UI), oppure scegli Solo colori per usare la palette mantenendo le tue icone e il tuo font attuali.',
        'Gestione pacchetti scaricati: passa facilmente tra i temi Scaricati o Rimuovi quelli che non usi più.',
      ],
      steps: [
        'In Impostazioni → Aspetto → Temi della community, clicca Scarica su qualsiasi pacchetto nella scheda Catalogo.',
        'Passa a Scaricati e clicca Applica (per il look completo) oppure Solo colori (se preferisci le icone predefinite di PXLB).',
      ],
      tip: 'Stai testando un file zip locale? Clicca direttamente su Importa .zip...: gli archivi non validi privi di theme.json o colors.json vengono rifiutati in sicurezza.',
    },
    {
      heading: 'Impacchettare e inviare il tuo tema (Pacchetto .zip)',
      location: 'Impostazioni → Aspetto → Temi della community → Impacchetta e contribuisci un tema',
      body: 'Impacchetta i tuoi colori attivi, le icone opzionali e il font .ttf opzionale in un file <id>-theme.zip validato e pronto per la condivisione.',
      items: [
        'Modulo manifesto e validazione live: inserisci Nome tema, Slug ID in kebab-case, Autore, Versione SemVer (es. 1.0.0) e Descrizione; scegli se includere Icone personalizzate e Font UI caricati.',
        'Controlli automatici pre-esportazione: il packager verifica i metadati richiesti e controlla che l’archivio resti entro il limite di 8 MiB prima del download.',
        'Esportazione, Salvataggio locale e Invio: scarica <id>-theme.zip, salva in Scaricati per provarlo subito, copia il manifesto theme.json oppure invia tramite support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Completa i 12 token colore e gli eventuali asset personalizzati in Impostazioni → Aspetto.',
        'Espandi «Impacchetta e contribuisci un tema», compila Nome tema, slug ID valido, Autore e Versione (come 1.0.0) e verifica che lo stato indichi Pronto.',
        'Clicca «Salva in Scaricati» per provare il pacchetto dal vivo, poi «Scarica pacchetto .zip» per esportare <id>-theme.zip.',
      ],
      tip: 'Se il pacchetto supera gli 8 MiB a causa di PNG ad alta risoluzione o font troppo grandi, disattiva gli asset pesanti opzionali o usa icone PNG 16×16 / 24×24 nitide.',
    },
  ],
  shortcuts: [
    {
      heading: 'Tasti predefiniti per Strumenti, Modifica e Navigazione',
      location: 'Tela · Riepilogo scorciatoie (?) · Impostazioni → Scorciatoie',
      body: 'Tutti gli strumenti principali, i comandi di modifica, i livelli e la riproduzione usano scorciatoie coerenti tra piattaforme (Mod = Ctrl su Windows/Linux o ⌘ su macOS).',
      items: [
        'Strumenti: B (Pennello), E (Gomma), L (Linea), R (Forma), S (Selezione), G (Secchiello), I (Contagocce), M o V (Sposta), H (Mano / Panoramica). Tieni premuto Space sulla tela per spostare temporaneamente la vista.',
        'Modifica e Selezione: Mod+Z (Annulla), Mod+Y o Ctrl/⌘+Shift+Z (Ripeti), Mod+A (Seleziona tutto), Mod+C (Copia), Mod+X (Taglia), Mod+V (Incolla), Mod+T (Trasformazione libera), Delete/Backspace (Pulisci selezione).',
        'Pennello e Vista: [ / ] (Riduci / Aumenta dimensione pennello), Q (Menu azioni rapide), Tab (Attiva/disattiva modalità Senza UI), Mod+0 (Adatta tela alla vista), ? (Apri Riepilogo scorciatoie).',
        'Modificatori Forma e Overlay: Shift (Vincola 1:1 / 45°), Alt (Ruota nello strumento Forma), Enter (Conferma Curva/Polilinea/Trasformazione), Escape (Annulla overlay o finestra attiva).',
      ],
      steps: [
        'Premi ? in qualsiasi momento sulla tela (o clicca Scorciatoie da tastiera in questa guida) per vedere la scheda aggiornata con le tue assegnazioni.',
        'Usa Space + trascinamento per spostarti nella tela zoomata e [ / ] per regolare la dimensione del pennello senza staccarti dai pixel.',
      ],
      tip: 'Space attiva la Panoramica temporanea: Play/Pausa dell’animazione è assegnato a P per impostazione predefinita, non a Space.',
    },
    {
      heading: 'Scorciatoie per Livelli e Riproduzione Timeline',
      location: 'Pannello Timeline · Impostazioni → Scorciatoie (categorie Livelli e Timeline)',
      body: 'Scorri livelli e fotogrammi con comandi a tasto singolo e modificatori Shift/Alt dedicati ai livelli.',
      items: [
        'Livelli: Shift+N (Nuovo livello), Shift+D (Duplica livello), Shift+M (Unisci sotto), Shift+V (Mostra/Nascondi livello), Alt+↑ (Seleziona livello sopra), Alt+↓ (Seleziona livello sotto).',
        'Navigazione Timeline e Riproduzione: Virgola , (Fotogramma precedente), Punto . (Fotogramma successivo) e P (Play / Pausa animazione).',
      ],
      steps: [
        'Tieni premuto Alt+Freccia su / Alt+Freccia giù per muoverti tra line art e ombreggiatura osservando il lampeggio del livello attivo.',
        'Avanza o arretra fotogramma per fotogramma con , e . per controllare gli archi di movimento, poi premi P per vedere l’animazione in tempo reale.',
      ],
      tip: 'Quando è aperto un overlay di strumento (Trasformazione libera, Curva di Bézier o Polilinea), Enter conferma ed Escape annulla prima che vengano attivate le scorciatoie degli strumenti.',
    },
    {
      heading: 'Riassegnazione personalizzata e Gestione conflitti',
      location: 'Impostazioni → Scorciatoie',
      body: 'Riassegna qualsiasi dei 30 comandi personalizzabili per adattarli alla tua memoria muscolare o a un tastierino esterno.',
      items: [
        'Acquisizione tasti interattiva: clicca qualsiasi riga in Impostazioni → Scorciatoie e premi la combinazione desiderata (tasto singolo o combinazioni Mod/Alt/Shift).',
        'Risoluzione automatica dei conflitti: assegnare un tasto già occupato libera in modo pulito il comando precedente ed evidenzia la riassegnazione senza sovrapposizioni.',
        'Rimuovi o Ripristina: elimina una singola scorciatoia o ripristina in ogni momento il valore predefinito di PXLB Studio.',
      ],
      steps: [
        'Apri Impostazioni → Scorciatoie (oppure clicca Scorciatoie da tastiera in alto e passa a Impostazioni → Scorciatoie).',
        'Seleziona il comando da modificare (ad esempio Play/Pausa o Contagocce) e premi la nuova combinazione.',
        'Torna sulla tela e premi ? per verificare che la nuova combinazione appaia subito nel riepilogo.',
      ],
      tip: 'I tasti strutturali della tela (Space panoramica, Shift vincolo, Enter conferma, Escape annulla, Delete pulisci) restano riservati per garantire una navigazione affidabile.',
    },
  ],
  workflows3d: [
    {
      heading: '2D Classico Principale & Cambio Modalità 2D / 3D nella Barra Superiore',
      location: 'Selettore barra superiore (2D / 3D) · Barra sotto-vista (Facce 2D / Vista 3D) · Pannello Tele',
      body: 'PXLB Studio mantiene al centro l’editor 2D classico per sprite, tileset e tilemap e aggiunge uno spazio volumetrico a Sei Facce Pixel-to-3D nello stesso ProjectDocument.',
      items: [
        'Attivazione con flag: Il selettore 2D ↔ 3D e l’esportazione .glb compaiono solo quando NEXT_PUBLIC_PXLB_3D_ENABLED è attivo e restano nascosti nelle build puramente 2D.',
        'Accesso non distruttivo: Passando al 3D puoi copiare la vista frontale 2D (fino a 256px per asse) sulla faccia Fronte (+Z), mantenendo separati livelli 2D e modello volumetrico.',
        'Dimensioni volume & Minimappa a croce: Regola Larghezza × Altezza × Profondità fino a 256px e naviga tra le 6 facce ortografiche (Fronte +Z, Retro -Z, Destra +X, Sinistra -X, Alto +Y, Basso -Y) nel Pannello Tele.',
      ],
      steps: [
        'Disegna la vista frontale dello sprite in 2D classico.',
        'Premi 3D nel selettore superiore e conferma la copia su Fronte (+Z) nella modalità volumetrica a Sei Facce.',
        'Alterna Facce 2D (disegno ortografico) e Vista 3D (orbita e controllo voxel) nella barra 3D.',
      ],
      tip: 'Tornando alla vista 2D i dati volumetrici a Sei Facce restano salvati in `.pxlb.json` senza alterare la composizione 2D classica.',
    },
    {
      heading: 'Sei Facce Ortografiche, Provenienza, Carta Cipolla Incrociata & Specchio',
      location: 'Barra Sei Facce · Pannello Tele Volumetrico · Popover Carta Cipolla',
      body: 'Progetta proporzioni coerenti su sei assi ortografici con badge di provenienza, specchiatura automatica del lato opposto e guide visive solo editor.',
      items: [
        'Provenienza e azioni faccia: Ogni faccia mostra Disegnata, Auto-specchiata o Vuota; gestisci Visibile, Specchia lato opposto, Materializza vista specchiata in pixel modificabili o Svuota.',
        'Carta Cipolla incrociata e guide di allineamento: Proietta sagome semitrasparenti dalle facce adiacenti o opposte (Spento, Adiacenti, Opposta, Tutte) con Opacità e Guide regolabili — mai esportate.',
        'Simmetria & guscio alfa: Attiva Specchia facce opposte mancanti per completare i lati e Mantieni traslucido per preservare voxel di bordo semitrasparenti.',
      ],
      steps: [
        'Dipingi la sagoma su Fronte (+Z), poi scegli Destra (+X) o Alto (+Y) nella barra Sei Facce.',
        'Apri le opzioni Carta Cipolla, seleziona Adiacenti o Tutte e allinea altezza e profondità alle guide proiettate.',
        'Clicca Materializza su una faccia auto-specchiata quando desideri dettagli asimmetrici su retro o fianchi.',
      ],
      tip: 'La Carta Cipolla incrociata e le guide sono overlay puramente visivi: non contaminano mai voxel ricostruiti o file `.glb`.',
    },
    {
      heading: 'Algoritmi di Ricostruzione, Sincronizzazione Esplicita & Esportazione GLB',
      location: 'Controlli 3D Volumetrici · Barra Viewport 3D · Export Studio → Modello 3D (.glb)',
      body: 'Ricostruisci modelli voxel greedy-meshed tramite Visual Hull o Scava e Riempi con stato di sincronizzazione esplicito, orbita 360° ed esportazione .glb binaria.',
      items: [
        'Algoritmi & riempimento interno: Scegli Visual Hull (intersezione silhouette ortografiche) oppure Scava e Riempi (Carve & Fill) con modalità Vuoto (Hollow), Solido (Solid) o Guscio (Shell a spessore configurabile).',
        'Regole priorità colore: Risolvi le intersezioni cromatiche scegliendo Superficie più vicina, Media visibile, Asse prioritario o Priorità Fronte.',
        'Contratto esplicito Reconstruct 3D: Controlla lo stato (Vuoto, Sincronizzato, 2D in attesa, 3D avanti, Divergente) e clicca Reconstruct 3D per rigenerare la mesh dalle facce dipinte.',
        'Ispezione 3D & GLB (.glb): Orbita a 360°, usa le viste Destra/Sinistra/Basso, Ruota 90° ed esporta .glb da Export Studio → Modello 3D (.glb) oppure dentro il pacchetto Game-Ready ZIP.',
      ],
      steps: [
        'Imposta Visual Hull o Scava e Riempi, il riempimento Hollow/Solid/Shell e la regola di priorità colore nei controlli 3D.',
        'Premi Reconstruct 3D quando il badge indica 2D in attesa per aggiornare la mesh.',
        'Verifica ogni lato in orbita 360° ed esporta .glb o Game-Ready ZIP per Godot, Unity o Blender.',
      ],
      tip: 'Dipingi almeno una faccia ortografica ed esegui Reconstruct 3D prima di esportare in `.glb`, così la mesh conterrà voxel attivi.',
    },
  ],
}
