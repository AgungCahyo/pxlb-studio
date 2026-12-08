import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_PL: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Lewy pasek suwaków, Szybkie narzędzie i Silnik pędzla',
      location: 'Górny pasek narzędzi · Lewy pasek suwaków · Pasek akcji kontekstowych (nad płótnem)',
      body: 'Połącz bezpośrednie suwaki Rozmiar/Krycie po lewej stronie ze specjalnymi trybami pędzla w pasku kontekstowym, aby uzyskać ostre piksele, dithering, mieszanie akwarelowe lub stemple pikselowe.',
      items: [
        'Suwaki Rozmiar i Krycie: Rozmiar pędzla wynosi 1–32px (stuknij odczyt px dla zakładek rozmiaru lub przesuń poziomo / kliknij ikonę planszy, aby otworzyć pełną planszę 1–32px). Krycie wynosi 0–100%; ustawienie 0% zamienia Pędzel w niedestrukcyjną gumkę.',
        'Szybkie narzędzie na pasku suwaków: Okrągły przycisk między Rozmiarem a Kryciem uruchamia wybrane szybkie narzędzie (domyślnie Kroplomierz). Stuknij, aby przełączyć, lub przytrzymaj (>180 ms), aby chwilowo użyć narzędzia i wrócić po puszczeniu.',
        '9 trybów pędzla: Kwadratowy, Okrągły, Dither (wzory Bayer 4×4, Ukośny, Paski poz., Paski pion., Szum), Spray, Spray z kryciem, Rozrzut (Jumble), Kontur (wypełnianie odręcznym lassem), Rozmycie (promieniowe 3×3, działa też na Gumce) oraz Własny (pikselowy stempel z zaznaczenia z odstępem Wyrównanym lub Ciągłym).',
        'Wygładzanie pociągnięć: Włącz czyszczenie Pixel-Perfect na pędzlach 1px, aby unikać przypadkowych narożników w kształcie L, dopasuj suwak Stabilizatora dla płynniejszych łuków lub włącz tryb Akwareli do czystego łączenia nakładających się pociągnięć.',
      ],
      steps: [
        'Wybierz Pędzel (B) na górnym pasku i dobierz rozmiar bazowy na lewym suwaku lub planszy rozmiarów.',
        'Włącz Pixel-Perfect na pasku akcji kontekstowych podczas rysowania precyzyjnego konturu 1px.',
        'Aby szybko cieniować wzorem, przełącz tryb pędzla na Dither i wybierz Bayer 4×4 lub Ukośny.',
        'Aby stemplować powtarzalny detal sprite’a, zaznacz piksele narzędziem Zaznaczenie (S), zapisz własny pędzel w Własnych obiektach/pędzlach i maluj w trybie Własny → Wyrównany lub Ciągły.',
      ],
      tip: 'Przytrzymaj >180 ms na przycisku Szybkiego narzędzia między suwakami, aby pobrać kolor Kroplomierzem lub wymazać zbędny piksel, a potem puść, by natychmiast wrócić do poprzedniego narzędzia.',
    },
    {
      heading: 'Linie, Krzywe, Polilinie, Kształty i Wiadro z farbą',
      location: 'Górny pasek (Linia, Kształt, Wypełnienie) · Pasek kontekstowy · Modyfikatory kształtu po lewej',
      body: 'Twórz geometryczne sprite’y, kafelki izometryczne i cieniowane wypełnienia z dokładnym przyciąganiem kątów, uchwytami krzywych oraz wypełnieniem gradientowym.',
      items: [
        'Tryby Linii i Krzywej: Proste linie z opcjonalnym przyciąganiem izometrycznym Idealny kąt (0°, 26.565° izometria 2:1, 45°, 63.435° 1:2 i 90°), krzywa Béziera z 2 uchwytami na żywo (dwuklik z jednym punktem zatwierdza od razu linię prostą lub pojedyncze wygięcie) oraz opcjonalny Auto Anti-Aliasing pociągnięcia.',
        'Łączenie Polilinii: Włącz Przytrzymanie szybkiego kształtu w Ustawienia → Wejście i narzędzia i zatrzymaj się na chwilę na końcu linii, aby połączyć kolejne odcinki; naciśnij Enter / Zakończ, by zatwierdzić, lub Escape, by anulować.',
        'Narzędzie Kształt: Rysuj wypełnione lub obrysowane Prostokąty, Zaokrąglone prostokąty (Promień narożnika), Elipsy/Okręgi lub Wielokąty (3+ boki). Przytrzymaj Shift (lub włącz 1:1) dla idealnych kwadratów/okręgów, przełączaj rysowanie od Narożnika lub Środka i przytrzymaj Alt lub użyj przycisków Przesuń/Obróć po lewej podczas przeciągania.',
        'Wiadro i Wypełnienia gradientowe: Przełączaj między Jednolitym a Liniowym/Promieniowym gradientem (przeciągnij wektor kierunku z przyciąganiem 45° i ditheringiem Bayer 4×4 / Szum / Paski poz.), trybem Przyległym lub Globalnym, łączeniem po przekątnej, Tolerancją (0–64) oraz próbkowaniem Bieżącej lub Widocznych warstw.',
      ],
      steps: [
        'Wybierz Linię (L) i włącz Idealny kąt w pasku akcji kontekstowych, aby narysować czyste krawędzie izometryczne 2:1.',
        'Przełącz na Kształt (R), wybierz Wielokąt o 6 bokach w trybie Wypełniony, a następnie przytrzymaj Alt (lub stuknij Obróć po lewej) podczas przeciągania, aby równo ustawić sześciokąt.',
        'Wybierz Wiadro z farbą (G), zmień tryb na Gradient liniowy z ditheringiem Bayer 4×4 i przeciągnij ukośnie po niebie lub podłodze, uzyskując gotowe przejście.',
      ],
      tip: 'Możesz także przeciągnąć próbkę koloru głównego lub poprzedniego bezpośrednio z górnego paska na dowolny obszar płótna, aby natychmiast go wypełnić.',
    },
    {
      heading: 'Zaznaczenia, Swobodne przekształcanie, RotSprite i Skraplanie',
      location: 'Górny pasek (Zaznaczenie S, Przesunięcie M, Skraplanie) · Pasek opcji zaznaczenia · Skrót Mod+T',
      body: 'Wydzielaj fragmenty za pomocą operacji logicznych na maskach, obracaj sprite’y z wygładzaniem pixel-artowym, formuj sylwetki i przenoś wycinki między projektami.',
      items: [
        '5 typów zaznaczenia i 5 trybów logicznych: Prostokąt, Elipsa, Lasso odręczne, Wielokąt (klikaj wierzchołki, dwuklik lub Zastosuj zamyka) lub Różdżka (Przyległa/Globalna, Tolerancja 0–64, Bieżąca/Wszystkie warstwy). Łącz maski trybami Zastąp, Dodaj, Odejmij, Część wspólna lub XOR oraz reguluj widoczność obrysu zaznaczenia.',
        'Przekształcanie (Mod+T): Przeciągaj krawędzie/narożniki do Przesuwania, Skalowania i Pochylania; przeciągaj rogi w trybie Perspektywy 4-narożnikowej; włącz wygładzanie obrotu pixel-art RotSprite; przesuwaj o 1px krzyżakiem na ekranie; Odbijaj Poz./Pion. lub wyrównuj.',
        'Schowek między projektami: Kopiuj (Mod+C) lub Wytnij (Mod+X) zaznaczenia i Wklej (Mod+V) w tym samym dokumencie lub między pracami z Galerii; włącz „Wklejaj na oryginalnych współrzędnych” w Ustawienia → Wejście i narzędzia przy dopasowywaniu klatek i warstw.',
        'Skraplanie: Organicznie deformuj kontury w trybach Pchnij, Rozszerz lub Zwęź przed dopracowaniem pikseli.',
      ],
      steps: [
        'Wybierz Zaznaczenie (S), ustaw Różdżkę w trybie Zastąp, kliknij puste lub jednolite tło i wybierz Odwróć w pasku opcji, aby wydzielić postać.',
        'Naciśnij Mod+T, włącz RotSprite na pasku opcji i użyj uchwytu obrotu, uzyskując znacznie czystsze kąty niż przy zwykłym nearest-neighbor.',
        'Naciśnij Enter, aby zatwierdzić, lub Escape, aby odrzucić transformację bez straty pikseli.',
      ],
      tip: 'Włącz „Wklejaj na oryginalnych współrzędnych” w Ustawienia → Wejście i narzędzia podczas kopiowania rekwizytów lub kończyn między klatkami i warstwami.',
    },
    {
      heading: 'Więcej narzędzi, Korekty, Efekty i Pomoce widoku',
      location: 'Górny pasek → Dodatkowe narzędzia (⋯) · Menedżer paneli obszaru roboczego',
      body: 'Korzystaj z niedestrukcyjnych efektów podglądu, korekcji barw, siatek, symetrii, narzędzia tekstu i narzędzi celów ułożonych w cztery grupy w Dodatkowych narzędziach.',
      items: [
        'Projekt i Płótno: Właściwości projektu (rozmiar płótna + konwersja Indexed8/RGBA8), Zmień rozmiar płótna (Szer./Wys., Początek X/Y, 9 punktów kotwiczenia, opcja Przeskaluj, Blokada proporcji) oraz Prowadnice i siatki (próg powiększenia siatki pikseli, siatki Prostokątna, Izometryczna i do 3-punktowej Perspektywy z priorytetem przyciągania).',
        'Kolor i Korekty: Regulacja koloru (barwa/nasycenie/jasność), Poziomy (histogram RGB/R/G/B/A), Zamiana koloru, Asystent koloru (analiza cieni i świateł z przesunięciem barwy) i Przemapowanie koloru.',
        'Efekty i Wykończenie: Obrys FX (4- lub 8-kierunkowy, Wewnątrz/Na zewnątrz, Ignorowane kolory), Narzędzie Tekst (wbudowane czcionki pikselowe lub własny plik fontu z pozycjonowaniem pod zoomem i progiem AA), Auto Anti-Aliasing, Niedestrukcyjny stos Post-Processing (CRT, Winieta, Bloom, Zaokrąglone piksele) i Modyfikatory (Mnożnik szybkości animacji + Bake).',
        'Szablony, Przestrzenie i Cel: Własne pędzle i obiekty, Tileset Workspace & Tilemap Workspace (przełącznik trybu na górnym pasku), Handy Joystick, Szybki obrys, Szybka zamiana koloru (Poprzedni → Aktywny), Odbij cel Poz./Pion., Obróć cel o 90°, Wyczyść cel, plus Panel symetrii, tryb Zawijania 3×3, Tablica referencyjna i Pływający podgląd.',
      ],
      steps: [
        'Otwórz Dodatkowe narzędzia → Prowadnice i siatki, skonfiguruj siatkę Izometryczną 2:1 lub Perspektywę 2-punktową i włącz tryb Zawijania 3×3 w Panelach obszaru roboczego podczas malowania bezszwowych tekstur.',
        'Otwórz Dodatkowe narzędzia → Obrys FX, wybierz Na zewnątrz w 4 kierunkach i obejrzyj podgląd czystej krawędzi przed zatwierdzeniem.',
        'Otwórz Post-Processing, aby przetestować linie CRT, Bloom lub Winietę na żywo bez ingerencji w piksele celów.',
      ],
      tip: 'Zmiana rozmiaru płótna jest nieodwracalna po zatwierdzeniu — przed zmniejszeniem zapisz projekt w Galerii lub wyeksportuj kopię .pxlb.',
    },
  ],
  gestures: [
    {
      heading: 'Nawigacja dotykowa i skróty wielopalcowe',
      location: 'Ustawienia → Wejście i narzędzia → Gesty i rysik',
      body: 'Sprawnie poruszaj się po powiększonym płótnie za pomocą gestów wielodotykowych oraz dopasuj progi czułości pod tablet, gładzik lub ekran dotykowy.',
      items: [
        'Przesuwanie, Szczypanie i Obrót: Przeciągnięcie dwoma palcami przesuwa płótno, a szczypanie przybliża w zakresie 0.5×–24×. Włącz Szybkie dopasowanie szczypnięciem oraz opcjonalny Obrót płótna dwoma palcami przy rysowaniu pod kątem.',
        'Cofnij / Ponów wieloma palcami: Stuknięcie dwoma palcami cofa zmianę, a trzema palcami ponawia; przytrzymanie palców po stuknięciu płynnie przewija historię.',
        'Przesunięcie trzema palcami i Zmiana klatek: Przypisz poziomy ruch trzema palcami do Rozmiaru i Krycia, przewijania Klatek lub Wyłącz. Włącz Nawigację przesunięciem do szybkiego przełączania klatek.',
        'Tryb Bez UI czterema palcami: Stuknij czterema palcami (lub naciśnij Tab na klawiaturze), aby ukryć wszystkie panele; powtórz gest lub kliknij podpowiedź przywrócenia.',
      ],
      steps: [
        'Otwórz Ustawienia → Wejście i narzędzia → Gesty i rysik i włącz Szybkie dopasowanie szczypnięciem oraz Cofanie dwoma / Ponawianie trzema palcami.',
        'Ustaw Przesunięcie trzema palcami na „Rozmiar i Krycie”, aby płynnie zmieniać grubość pędzla bez sięgania do lewego paska.',
        'Włącz tryb Bez UI czterema palcami podczas pracy pełnoekranowej na mniejszych tabletach.',
      ],
      tip: 'Jeśli opierasz dłoń przy krawędzi tabletu, włącz tryby Tylko rysik (lub wyłącz Rysowanie dotykiem), aby palce służyły wyłącznie do przesuwania i zoomu.',
    },
    {
      heading: 'Nacisk rysika, Ściśnięcie (Squeeze) i Podwójne stuknięcie',
      location: 'Ustawienia → Wejście i narzędzia → Nacisk i schowek / Gesty i rysik',
      body: 'Dostosuj krzywą nacisku piórka i gesty obudowy rysika do szybkiego cieniowania oraz przełączania narzędzi.',
      items: [
        'Mapowanie nacisku: Przypisz nacisk rysika niezależnie do Rozmiaru pędzla oraz Gęstości ditheringu naciskiem (dynamiczna gęstość wzoru Bayer w miarę mocniejszego docisku).',
        'Krzywe nacisku: Wybierz krzywą Liniową, Miękką, Twardą lub Własną gammę (0.30–3.00) z podglądem odpowiedzi na żywo.',
        'Akcje piórka i Długie przytrzymanie: Przypisz Ściśnięcie rysika do Dostosowania narzędzia lub Palety kolorów, ustaw Podwójne stuknięcie na Gumkę, Kroplomierz, Siatkę lub Cofnij oraz włącz Kroplomierz długim przytrzymaniem i szybki wybór warstwy / przesuwanie tylko rysikiem.',
      ],
      steps: [
        'Otwórz Ustawienia → Wejście i narzędzia i włącz Nacisk → Rozmiar lub Dithering naciskiem zależnie od techniki cieniowania.',
        'Ustaw Krzywą nacisku na Twardą (lub zwiększ Własną gammę powyżej 1.2) dla lepszej kontroli drobnych kresek 1px–4px.',
        'Przypisz Podwójne stuknięcie oraz Długie przytrzymanie do Kroplomierza, aby błyskawicznie pobierać odcienie przy cieniowaniu.',
      ],
      tip: 'Gęstość ditheringu naciskiem najlepiej działa w trybie Dither pędzla — lekki nacisk stawia rzadkie piksele, a mocniejszy zagęszcza szachownicę.',
    },
    {
      heading: 'Panel gestów, Handy Joystick i ergonomia dla leworęcznych',
      location: 'Menedżer paneli obszaru roboczego · Dodatkowe narzędzia → Handy Joystick · Ustawienia → Wejście i narzędzia / Obszar roboczy',
      body: 'Miej najczęstsze modyfikatory, cofanie/ponawianie oraz 6 własnych skrótów bezpośrednio pod niedominującą ręką.',
      items: [
        'Dokowalny Panel gestów: Zawiera wygodne przyciski dotykowe dla Cofnij, Ponów, przełączników narzędzia/koloru i resetu widoku w dolnym doku.',
        'Handy Joystick (6 gniazd): Otwórz Dodatkowe narzędzia → Handy Joystick i przypisz 6 kierunków w Ustawienia → Wejście i narzędzia dla obsługi kciukiem; włącz „Resetuj po użyciu”, by drążek sam wracał do środka.',
        'Układ dla leworęcznych: Włącz Tryb leworęczny w Ustawienia → Obszar roboczy, aby odbić układ bocznych pasków studia.',
      ],
      steps: [
        'Otwórz Ustawienia → Wejście i narzędzia i przypisz 6 najczęstszych akcji (np. Kroplomierz, Siatka pikseli, Odbij Poz., Następna klatka, Symetria, Dopasuj widok) do gniazd Handy Joysticka.',
        'Włącz Handy Joystick w Dodatkowych narzędziach i odchyl go w stronę gniazda zawsze, gdy potrzebujesz akcji w trakcie rysowania.',
        'Podczas rysowania samym dotykiem na tablecie przypnij Panel gestów z Paneli obszaru roboczego, aby Cofnij/Ponów mieć pod kciukiem.',
      ],
      tip: 'Połącz Panel gestów z Szybkim narzędziem na lewym pasku suwaków, aby ręka rysująca nie musiała opuszczać płótna podczas poprawek.',
    },
  ],
  timeline: [
    {
      heading: '5 typów warstw, Maski, Tryby mieszania i Efekty warstw (FX)',
      location: 'Panel Osi czasu (kolumna Warstwy i menu Warstwy)',
      body: 'Porządkuj złożone sprite’y i tła dzięki pięciu wyspecjalizowanym typom warstw, efektom niedestrukcyjnym oraz zaawansowanemu mieszaniu każdej warstwy.',
      items: [
        '5 typów warstw: Zwykłe warstwy pikselowe, zwijane Grupy hierarchiczne (z opcjonalną Maską grupy), Warstwy referencyjne (import obrazu/GIF-a pod spód ze skalą/pozycją, Reset 1:1, Przytnij i Rasteryzuj), Warstwy mapy kafelków (Tilemap) oraz proceduralne warstwy Magic.',
        'Właściwości i Maski: 16 Trybów mieszania, Krycie warstwy, Blokada alfa (malowanie wyłącznie po istniejących nieprzezroczystych pikselach), Maski przycinające (Cropping), Maski odcinające (Clipping), Znaczniki kolorów, Widoczność/Blokada oraz Scal w dół / Scal grupę.',
        'Niedestrukcyjne Efekty warstw (FX): Nakładaj w czasie rzeczywistym Nałożenie koloru, Obrys, Anti-Aliasing i Nałożenie wzoru dla warstwy, a Rasteryzuj FX dopiero wtedy, gdy chcesz wypalić piksele na stałe.',
        'Tryby obszaru roboczego: Dokuj Oś czasu na Dole, z Lewej lub z Prawej; włącz Poszerzoną oś czasu dla długich animacji lub Tryb samych warstw dla większych miniatur przy ilustracjach; włącz Błysk aktywnej warstwy do szybkiego podglądu wyboru.',
      ],
      steps: [
        'Dodaj Warstwę referencyjną z menu Osi czasu, aby przerysować szkic lub GIF-a, dopasuj skalę/krycie i rysuj na Zwykłej warstwie powyżej.',
        'Zgrupuj warstwy cieniowania postaci w Grupie i zastosuj Warstwa FX → Obrys na grupie lub warstwie sprite’a, aby kontur aktualizował się sam przy każdej poprawce.',
        'Włącz Blokadę alfa na warstwie koloru bazowego, aby nakładać cienie wyłącznie wewnątrz sylwetki bez wyjeżdżania za krawędź.',
      ],
      tip: 'Warstwa bazowa zawsze pozostaje na samym dole stosu i nie można jej usunąć, zablokować alfą ani scalić w dół — dodaj nowe warstwy nad nią dla elementów z przezroczystością.',
    },
    {
      heading: 'Warstwy Magic (Animacja i ruch proceduralny)',
      location: 'Panel Osi czasu → Dodaj warstwę Magic · Ustawienia Magic',
      body: 'Animuj fale wody, powiewające sztandary, tła paralaksy lub cykle barw proceduralnie na bazie jednej statycznej klatki źródłowej.',
      items: [
        'Efekty proceduralne: Konfiguruj przewijanie Paralaksy, Pochylenie sinusoidalne, zniekształcenie Fali oraz Tween koloru lub ruchu z 7 wbudowanymi krzywymi przyspieszenia (easing).',
        'Jedna klatka źródłowa: Namaluj grafikę bazową na Klatce 1 warstwy Magic — PXLB dynamicznie wyliczy każdą kolejną klatkę osi czasu.',
        'Konwersja i łączenie: Zachowuj żywe warstwy Magic podczas odtwarzania i eksportu albo zrasteryzuj je do zwykłych klatek, gdy zechcesz ręcznie poprawiać poszczególne piksele.',
      ],
      steps: [
        'Dodaj warstwę Magic w panelu Osi czasu i wybierz Klatkę 1, aby namalować pelerynę, taflę wody lub przewijany kafel tła.',
        'Otwórz ustawienia warstwy Magic, wybierz tryb efektu (np. Fala lub Paralaksa) oraz jedną z 7 krzywych Easing.',
        'Naciśnij P, aby włączyć podgląd i dostroić amplitudę oraz prędkość na żywo.',
      ],
      tip: 'Pamiętaj o powrocie na Klatkę 1 przed edycją pikseli warstwy Magic — klatki 2+ prezentują wyłącznie wynik proceduralny.',
    },
    {
      heading: 'Klatki, Tagi klatek, Z-Index cela i Onion Skinning',
      location: 'Panel Osi czasu · Okno Onion Skin · Kontrola prędkości animacji',
      body: 'Precyzyjnie kontroluj tempo animacji do gier, pętle, połączone części sprite’ów oraz półprzezroczyste warstwy sąsiednich klatek.',
      items: [
        'Klatki i czasowanie: Dodawaj, duplikuj, wycinaj/kopiuj/wklejaj, przestawiaj lub usuwaj klatki; ustawiaj FPS projektu albo indywidualny czas w milisekundach na klatkę; porządkuj sekwencje w kolorowe Tagi klatek z odtwarzaniem W przód, Wstecz lub Ping-Pong i własną liczbą pętli.',
        'Narzędzia Cela: Łącz cele (oraz włącz Auto-łączenie przy duplikowaniu klatki), aby współdzielone tła lub kończyny aktualizowały się naraz; Rozłączaj do niezależnej edycji; zmieniaj Krycie cela; ustawiaj własny Z-Index cela (znacznik „z”) do zamiany kolejności głębi w wybranej klatce bez dzielenia warstw; Przesuwaj cele (Zamiana lub Przerwa) lub dodawaj Własne dane cela.',
        'Onion Skinning: Otwórz okno Onion Skin na Osi czasu (lub Ustawienia → Obszar roboczy), aby ustawić liczbę poprzednich/następnych klatek, krzywą krycia, odstęp kroków, kolory zabarwienia przed/po oraz zawijanie pętli.',
      ],
      steps: [
        'Utwórz 4–8 klatek cyklu chodu lub bezruchu, a następnie kliknij pasek Tagów klatek, aby dodać nazwane etykiety, np. „Idle” (Ping-Pong) i „Run” (W przód).',
        'Otwórz okno Onion Skin, włącz 1–2 poprzednie klatki w odcieniu niebieskim/czerwonym i włącz zawijanie pętli, by ostatnia klatka płynnie łączyła się z Klatką 1.',
        'Jeśli ramię postaci ma przejść za tułowiem na Klatce 3 i przed tułowiem na Klatce 6, zmień własny Z-Index tego cela zamiast rozbijać warstwę.',
      ],
      tip: 'Naciskaj Przecinek (,) i Kropkę (.), aby przeskakiwać klatka po klatce z włączonym Onion Skinem, a następnie naciśnij P do podglądu ruchu.',
    },
    {
      heading: 'Tileset Workspace i Tilemap Workspace',
      location: 'Przełącznik trybu na górnym pasku (2D → Tileset / Tilemap) · Panel Osi czasu (warstwy Tilemap)',
      body: 'Krój lub maluj arkusze kafelków z kolizjami, tagami, animacjami i regułami terenu 4-krawędziowego w Tileset Workspace, układaj wielowarstwowe mapy chunkowe w Tilemap Workspace i eksportuj PNG, Tiled .tmj/.tsx lub paczkę Game-Ready ZIP.',
      items: [
        'Tileset Workspace: Twórz zestawy kafelków z arkuszy PNG, pustych siatek lub grafiki 2D; tnij z parametrami Rozmiar kafelka, Przesunięcie X/Y, Odstęp X/Y, Pomiń puste i Kolor kluczowy; edytuj nazwy, pola kolizji (Brak/Pełna/Własna), tagi i właściwości własne, reguły terenu 4-krawędziowego (maski N/E/S/W) oraz wieloklatkowe animacje; porządkuj, duplikuj lub czyść nieużywane kafelki.',
        'Tilemap Workspace (9 narzędzi): Maluj warstwy oparte na chunkach 16×16 narzędziami Pędzel, Pędzel terenu 4-krawędziowego, Gumka, Prostokąt, Wypełnienie, Kroplomierz, Zaznaczenie, Przesunięcie i Panoramowanie; stosuj Odbicie Poz., Odbicie Pion. i Obrót 90°; odtwarzaj animowane kafelki na żywo oraz przełączaj siatkę i rozmiar mapy.',
        'Migracja starszych warstw i zgodność z silnikami: Starsze warstwy Tilemap z osi czasu migrują automatycznie do zunifikowanego modelu; eksportuj mapy PNG, PXLB JSON, Tiled .tmj/.tsx lub archiwum Game-Ready Asset Package (.zip).',
      ],
      steps: [
        'Przełącz tryb na górnym pasku na Tileset, aby zaimportować lub pociąć arkusz (rozmiar, przesunięcie/odstęp, kolor kluczowy, kolizje, reguły terenu i animacje).',
        'Przejdź do Tilemap, aby układać cegły, wodę i automatyczny teren 4-krawędziowy na warstwach chunkowych z odbiciem H/V i obrotem 90°.',
        'Użyj narzędzi Prostokąt, Wypełnienie i Zaznaczenie/Przesunięcie przy dużych obszarach i podejrzyj animowane kafelki w podglądzie na żywo.',
        'Otwórz Export Studio → Kopia / Projekt (lub akcje eksportu Tilemap), aby pobrać PNG, Tiled .tmj/.tsx lub pełny pakiet Game-Ready ZIP.',
      ],
      tip: 'Ustaw spójne maski Północ/Wschód/Południe/Zachód (N/E/S/W) w Tileset Workspace, aby Pędzel terenu automatycznie dopasowywał brzegi i narożniki.',
    },
  ],
  palette: [
    {
      heading: 'Tryby koloru Indexed8 vs RGBA8 i Żywe przekolorowanie',
      location: 'Okno Nowy dokument · Dodatkowe narzędzia → Właściwości projektu',
      body: 'Wybierz między autentycznym trybem 256 indeksowanych kolorów z natychmiastową podmianą całej palety a swobodnym malowaniem w pełnym 32-bitowym RGBA + alfa.',
      items: [
        'Tryb Indexed8 (do 255 kolorów + Indeks przezroczysty 0): Zapisuje w pikselu numer pola z palety. Edycja próbki w palecie natychmiast zmienia barwę wszystkich odpowiadających pikseli w całym projekcie.',
        'Tryb RGBA8: Przechowuje pełne wartości 32-bit RGBA na piksel bez limitu kolorów i przejść; świetny do swobodnych ilustracji i post-processingu.',
        'Niedestrukcyjna konwersja: Przełączaj istniejący projekt między Indexed8 i RGBA8 w dowolnym momencie we Właściwościach projektu.',
      ],
      steps: [
        'Wybierz Indexed8 lub RGBA8 w oknie Nowy dokument (albo zmień później przez Dodatkowe narzędzia → Właściwości projektu).',
        'W trybie Indexed8 kliknij próbkę, zmień ją w Próbniku kolorów i obserwuj jednoczesną aktualizację wszystkich klatek — idealne do alternatywnych skórek i barw drużyn.',
      ],
      tip: 'Gdy paleta się zapełni (maks. 256 kolorów w Indexed8), przełącz na RGBA8 we Właściwościach projektu lub użyj Redukcji palety przed dodaniem nowych próbek.',
    },
    {
      heading: 'Próbniki kolorów, Przeciągnij i wypełnij oraz Rampy cieniowania',
      location: 'Próbki na górnym pasku (Próbnik kolorów) · Dokowany Panel palety',
      body: 'Dobieraj, mieszaj i cieniuj pixel art dzięki wielu modelom barw, wypełnianiu przez przeciągnięcie próbki oraz generatorowi ramp światła i cienia.',
      items: [
        'Widoki Próbnika kolorów: Przełączaj między Kołem barw, suwakami HSV, HSL, RGB, wpisem kodu Hex, Historią ostatnich kolorów oraz wskaźnikiem najbliższego dopasowania w palecie.',
        'Przeciągnij, aby wypełnić: Chwyć aktywną lub poprzednią próbkę koloru z górnego paska (albo z palety) i upuść wprost na obszar płótna, aby natychmiast go zalać.',
        'Tryby cieniowania i Generator gradientów: W sekcji Cieniowanie Panelu palety ustaw narzędzia rysowania na Wył., Rozjaśniaj lub Przyciemniaj wzdłuż wybranej rampy, albo wygeneruj płynny gradient RGB/HSV (Wewnętrzny/Zewnętrzny) między dwiema barwami.',
        'Układ Zwarty vs Dowolny i Blokada palety: Ustaw próbki ciasno w siatce Zwartej lub pogrupuj je swobodnie w siatce Dowolnej według materiału, a następnie Zablokuj paletę przed przypadkową zmianą.',
      ],
      steps: [
        'Wskaż kolor cienia i światła w Panelu palety, po czym uruchom Generator gradientów (tryb HSV tworzy naturalne przejścia z przesunięciem odcienia).',
        'Przełącz Tryb cieniowania Pędzla na Przyciemniaj, aby nakładać cienie dokładnie po swojej rampie bez ręcznego klikania kolejnych próbek.',
        'Zmień układ palety na Dowolny (Anywhere), aby rozdzielić grupy np. Skóra, Pancerz, Roślinność i włącz Blokadę palety po zakończeniu.',
      ],
      tip: 'W Próbniku kolorów lub w Asystencie koloru twórz światła i cienie z lekkim przesunięciem barwy zamiast mieszać wyłącznie czystą biel i czerń.',
    },
    {
      heading: 'Import z Lospec, Ekstrakcja palety, Sortowanie i Redukcja',
      location: 'Menu Panelu palety · Predefiniowane w Nowym dokumencie · Akcje Eksport/Import',
      body: 'Pobieraj palety społeczności po identyfikatorze slug, wydobywaj barwy z obrazków lub warstw i automatycznie redukuj nadmiar kolorów.',
      items: [
        'Bezpośrednie pobieranie z Lospec: Wpisz dowolny slug Lospec w Panelu palety lub oknie Nowego dokumentu, aby pobrać i załadować dokładną paletę.',
        'Import i Ekstrakcja: Importuj palety z .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, obrazów PNG/JPG, bieżącej Pracy lub samego aktywnego Zaznaczenia.',
        'Sortuj, Redukuj i Czyść: Sortuj próbki według 8 kryteriów (Barwa, Nasycenie, Jasność/Luminancja, Czerwony, Zielony, Niebieski, Alfa, Użycie), użyj suwaka Redukcji do kwantyzacji dużych palet, uruchom Usuń nieużywane i eksportuj do .hex, .gpl, .pal lub Palety PNG.',
      ],
      steps: [
        'Otwórz menu Panelu palety, wybierz Importuj z Lospec i wpisz slug taki jak „endesga-32” lub „resurrect-64”.',
        'Lub otwórz zaimportowany PNG referencyjny, wybierz Ekstrakcja → Z zaznaczenia, potem Usuń nieużywane i Sortuj wg Barwy + Luminancji.',
      ],
      tip: 'Połącz Przemapowanie koloru (w Dodatkowych narzędziach) z paletą z Lospec, aby automatycznie dopasować pełny sprite RGBA do docelowej palety retro.',
    },
  ],
  export: [
    {
      heading: 'Obrazy statyczne i Arkusze duszków (z metadanymi dla silników gier)',
      location: 'Górny pasek → Export Studio (zakładki Obraz i Arkusz duszków)',
      body: 'Renderuj ostre eksporty nearest-neighbor w całkowitych skalach oraz gotowe arkusze duszków dla PXLB, Aseprite, Unity i Godot.',
      items: [
        'Zakładka Obraz: Eksportuj PNG, Indeksowany PLTE PNG (prawdziwy indeksowany PNG w trybie Indexed), BMP lub JPEG w skali 1×–16×. Stosuj Przytnij przezroczyste krawędzie, Tylko zaznaczenie, Eksportuj tylko aktywną warstwę PNG, Wszystkie klatki jako ZIP lub własny Znak wodny.',
        'Zakładka Arkusz duszków (Sprite Sheet): Wybierz układ Poziomy, Pionowy, stałą Siatkę lub gęsto spakowany atlas Packed z marginesem zewnętrznym, odstępem wewnętrznym, skalą 1×–8× i metadanymi JSON dla PXLB, Aseprite, Unity lub Godot.',
        'Importer arkuszy duszków: Wczytaj zewnętrzny plik PNG arkusza z konfigurowalnym wymiarem kafelka 4–256px, aby pociąć go na klatki nowej animacji PXLB.',
      ],
      steps: [
        'Otwórz Export Studio → Obraz, aby zapisać wyraźny PNG 4× lub 8× z opcją Przytnij dla ciasnych granic wokół sprite’a.',
        'Przejdź na zakładkę Arkusz duszków, wybierz Packed lub Siatkę z 1–2px marginesu przeciw przenikaniu tekstur, wskaż format JSON Unity lub Godot i pobierz oba pliki (PNG + JSON).',
      ],
      tip: 'Użyj Indeksowanego PLTE PNG przy rygorystycznych potokach retro lub gdy zależy Ci na bardzo małym pliku z zachowaniem numerów pól palety.',
    },
    {
      heading: 'Animacje, Zakresy tagów i Nagrywanie Timelapse (.pxtl)',
      location: 'Export Studio (zakładki Animacja i Timelapse) · Ustawienia → Pamięć i kopie zapasowe',
      body: 'Udostępniaj zapętlone animacje sprite’ów lub filmy speedpaint rejestrowane automatycznie pociągnięcie po pociągnięciu.',
      items: [
        'Zakładka Animacja: Eksportuj zapętlony GIF (GIF89a), bezstratny 32-bitowy APNG lub bezstratne wideo MOV w skali 1×–8×; ogranicz eksport do zakresu klatek lub wybranego Taga oraz zmień kierunek odtwarzania (W przód, Wstecz, Ping-Pong).',
        'Nagrywanie Timelapse (.pxtl): Zapisuje kroki rysowania w tle po włączeniu tej opcji w Ustawienia → Pamięć i kopie zapasowe.',
        'Eksport Timelapse: Renderuj nagrane sesje .pxtl jako 24fps MOV, APNG lub GIF z wybranym przyspieszeniem i skalą całkowitą albo eksportuj/importuj surowe archiwum .pxtl.',
      ],
      steps: [
        'Otwórz Export Studio → Animacja, wybierz GIF lub APNG, wskaż Tag klatek (np. „Run”) i skalę 4×, aby platformy społecznościowe zachowały ostre piksele.',
        'Po ukończeniu grafiki otwórz zakładkę Timelapse, dobierz mnożnik prędkości do krótkiej pętli i wyeksportuj MOV/GIF razem z plikiem sesji .pxtl.',
      ],
      tip: 'Format APNG zachowuje pełną 8-bitową półprzezroczystość alfa bez poszarpanych 1-bitowych krawędzi i limitu 256 barw z GIF-a.',
    },
    {
      heading: 'Game-Ready ZIP, Pliki projektu, Wymiana i Auto-Backup / Google Drive',
      location: 'Export Studio → Kopia / Projekt · Zapisz na górnym pasku · Galeria · Ustawienia → Pamięć i kopie zapasowe',
      body: 'Dostarczaj paczki ZIP gotowe dla silników gier, wymieniaj warstwowe formaty z edytorami desktopowymi i chroń prace automatycznymi kopiami lokalnymi oraz w Google Drive.',
      items: [
        'Game-Ready Asset Package (.zip): Eksport jednym kliknięciem zawierający manifest export.json, spritesheet PNG + JSON, paletę .hex, arkusze tilesetów PNG + Tiled .tsx, mapy Tiled .tmj oraz modele 3D .glb (gdy istnieją woksele) w uporządkowanych folderach względnych.',
        'Projekt PXLB (.pxlb.json) i Galeria: Każde Zapisz trafia do wbudowanej Galerii (Foldery, Statystyki [i], 3-dniowy Kosz, linki URL). Eksportuj .pxlb.json, aby zachować warstwy, cele, tagi, tilemapy i dane 3D Six-Face.',
        'Wymiana pixel art: Importuj i eksportuj binarne projekty .px, animacje .aseprite / .ase (warstwy, tagi, palety i chunki tilemap) oraz warstwowe pliki .psd.',
        'Auto-Backup i Synchronizacja Google Drive: Włącz ciągły Auto-Zapis oraz wersjonowane kopie w IndexedDB z przywracaniem jednym kliknięciem lub połącz Google Drive z bezpiecznym rozwiązywaniem konfliktów.',
      ],
      steps: [
        'Regularnie klikaj Zapisz na górnym pasku, aby aktualizować wpis w Galerii i tworzyć punkt przywracania.',
        'Otwórz Export Studio → Kopia / Projekt i kliknij Pobierz Game-Ready ZIP, aby zapisać sprite’y, palety, tilesety/tilemapy i opcjonalne modele 3D .glb.',
        'Przy współpracy z innymi edytorami zapisz .aseprite, .psd lub .px obok .pxlb.json albo włącz synchronizację Google Drive.',
      ],
      tip: 'Usunięte projekty pozostają w Koszu Galerii przez 3 dni przed trwałym skasowaniem.',
    },
  ],
  themes: [
    {
      heading: 'Wbudowane motywy, 12 Tokenów kolorów i Własne zasoby',
      location: 'Ustawienia → Wygląd → Motyw oraz Własne ikony i czcionka',
      body: 'Zmieniaj wygląd każdego panelu, podświetleń fazowanych krawędzi, tła obszaru roboczego, ikon oraz czcionki interfejsu PXLB Studio na żywo.',
      items: [
        'Gotowe zestawy i Edytor 12 tokenów: Wybierz PXLB Dark, PXLB Classic Gray, Dark Citrus lub Własny, aby dopasować bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk i focus z podglądem na żywo.',
        'Pakiety własnych ikon PNG: Podmieniaj pojedyncze ikony HUD i narzędzi w przeszukiwalnej siatce, wgrywaj paczki PNG/ZIP oraz sprawdzaj brakujące nadpisania bez opuszczania Ustawień.',
        'Własna czcionka UI (.ttf): Wczytaj dowolny plik TrueType (.ttf) dla interfejsu (obsługuje zarówno katalogi Custom/font/, jak i starsze Pixquare/themes/Custom/ wewnątrz archiwów motywów).',
      ],
      steps: [
        'Otwórz Ustawienia → Wygląd, wybierz motyw wyjściowy (np. PXLB Dark), a następnie dostrój tokeny accent, viewport i bevelHi do komfortowego kontrastu.',
        'Przewiń do sekcji Własne ikony i czcionka, aby wgrać pikselowy plik .ttf lub zamienić wybrane ikony PNG ze swojego folderu.',
      ],
      tip: 'Dbaj o wyraźny kontrast między panel, border, text i muted, by cienka siatka osi czasu oraz aktywne obrysy narzędzi pozostały czytelne.',
    },
    {
      heading: 'Pobieranie motywów społeczności i Pełny vs Tylko kolory',
      location: 'Ustawienia → Wygląd → Motywy społeczności',
      body: 'Przeglądaj wybrane motywy społeczności offline lub online, importuj własne paczki .zip i bezpiecznie zmieniaj styl interfejsu.',
      items: [
        'Katalog i Import .zip: Filtruj Motywy społeczności wyszukiwarką, sprawdzaj zawarte zasoby (Kolory, Ikony, Czcionka) oraz oznaczenia jasny/ciemny lub kliknij Importuj .zip..., aby zainstalować lokalne archiwum.',
        'Zastosuj vs Tylko kolory: Kliknij Zastosuj, aby zainstalować pełną paczkę (kolory + ikony + czcionka UI), lub wybierz Tylko kolory, aby pobrać same barwy przy zachowaniu obecnych ikon i czcionki.',
        'Zarządzanie pobranymi pakietami: Wygodnie przełączaj się między pobranymi motywami lub usuwaj te, których już nie potrzebujesz.',
      ],
      steps: [
        'W Ustawienia → Wygląd → Motywy społeczności kliknij Pobierz na dowolnym motywie w zakładce Katalog.',
        'Przejdź do Pobranych i kliknij Zastosuj (pełny wygląd) albo Tylko kolory (jeśli wolisz domyślne ikony PXLB).',
      ],
      tip: 'Testujesz lokalny plik zip? Kliknij od razu Importuj .zip... — uszkodzone archiwa bez pliku theme.json lub colors.json są bezpiecznie odrzucane.',
    },
    {
      heading: 'Pakowanie i zgłaszanie własnego motywu (Paczka .zip)',
      location: 'Ustawienia → Wygląd → Motywy społeczności → Spakuj i wyślij motyw',
      body: 'Spakuj aktywne kolory, opcjonalne ikony i opcjonalną czcionkę .ttf do zweryfikowanego archiwum <id>-theme.zip gotowego do udostępnienia.',
      items: [
        'Formularz manifestu i walidacja na żywo: Wpisz Nazwę motywu, slug ID w formacie kebab-case, Autora, Wersję SemVer (np. 1.0.0) oraz Opis i zdecyduj, czy dołączyć załadowane Ikony oraz Czcionkę UI.',
        'Automatyczne limity wstępne: Narzędzie sprawdza wymagane pola i pilnuje, by archiwum nie przekroczyło limitu 8 MiB przed eksportem.',
        'Eksport, Zapis lokalny i Kanały zgłoszeń: Pobierz <id>-theme.zip, Zapisz w Pobranych dla natychmiastowego testu, Skopiuj manifest theme.json albo prześlij na support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Dokończ konfigurację 12 tokenów koloru oraz opcjonalnych ikon/czcionki w Ustawienia → Wygląd.',
        'Rozwiń „Spakuj i wyślij motyw”, uzupełnij Nazwę motywu, poprawny slug ID, Autora i Wersję (np. 1.0.0) i upewnij się, że wskaźnik statusu pokazuje Gotowe.',
        'Kliknij „Zapisz w Pobranych”, aby przetestować paczkę na żywo, a następnie „Pobierz paczkę .zip”, aby zapisać <id>-theme.zip.',
      ],
      tip: 'Jeśli paczka przekracza 8 MiB przez duże ikony PNG lub ciężki plik czcionki, odznacz ciężkie zasoby opcjonalne lub zoptymalizuj ikony do wymiarów 16×16 / 24×24 PNG.',
    },
  ],
  shortcuts: [
    {
      heading: 'Domyślne skróty narzędzi, edycji i nawigacji',
      location: 'Płótno · Lista skrótów klawiszowych (?) · Ustawienia → Skróty',
      body: 'Wszystkie główne narzędzia, polecenia edycji, operacje na warstwach i kontrola odtwarzania korzystają ze spójnych skrótów międzyplatformowych (Mod = Ctrl w Windows/Linux lub ⌘ w macOS).',
      items: [
        'Narzędzia: B (Pędzel), E (Gumka), L (Linia), R (Kształt), S (Zaznaczenie), G (Wiadro), I (Kroplomierz), M lub V (Przesuń), H (Rączka / Przesuwanie). Przytrzymaj Space na płótnie, aby chwilowo przesuwać widok.',
        'Edycja i Zaznaczenie: Mod+Z (Cofnij), Mod+Y lub Ctrl/⌘+Shift+Z (Ponów), Mod+A (Zaznacz wszystko), Mod+C (Kopiuj), Mod+X (Wytnij), Mod+V (Wklej), Mod+T (Swobodne przekształcanie), Delete/Backspace (Wyczyść zaznaczenie).',
        'Pędzel i Widok: [ / ] (Zmniejsz / Zwiększ rozmiar pędzla), Q (Menu szybkich akcji), Tab (Tryb Bez UI), Mod+0 (Dopasuj płótno do widoku), ? (Otwórz listę skrótów klawiszowych).',
        'Modyfikatory Kształtów i Nakładek: Shift (Wymuś 1:1 / 45°), Alt (Obracaj w narzędziu Kształt), Enter (Zatwierdź krzywą/polilinię/transformację), Escape (Anuluj aktywną nakładkę lub okno).',
      ],
      steps: [
        'Naciśnij ? w dowolnym miejscu na płótnie (lub kliknij Skróty klawiszowe w tym poradniku), aby podejrzeć aktualną ściągawkę z własnymi zmianami.',
        'Używaj Space + przeciąganie do płynnego przesuwania powiększonej grafiki oraz [ / ] do zmiany grubości pędzla bez odrywania wzroku od pikseli.',
      ],
      tip: 'Space uruchamia tymczasowe Przesuwanie (Pan) — Odtwarzanie/Pauza animacji jest domyślnie pod klawiszem P, a nie pod Space.',
    },
    {
      heading: 'Skróty warstw i odtwarzania osi czasu',
      location: 'Panel Osi czasu · Ustawienia → Skróty (kategorie Warstwy i Oś czasu)',
      body: 'Przełączaj warstwy i klatki jednym klawiszem lub kombinacjami z Shift i Alt.',
      items: [
        'Warstwy: Shift+N (Nowa warstwa), Shift+D (Duplikuj warstwę), Shift+M (Scal w dół), Shift+V (Przełącz widoczność), Alt+↑ (Wybierz warstwę wyżej), Alt+↓ (Wybierz warstwę niżej).',
        'Nawigacja Osi czasu i Odtwarzanie: Przecinek , (Poprzednia klatka), Kropka . (Następna klatka) oraz P (Odtwarzaj / Wstrzymaj animację).',
      ],
      steps: [
        'Używaj Alt+Strzałka w górę / Alt+Strzałka w dół, aby przeskakiwać między konturem a cieniowaniem z błyskiem podświetlenia aktywnej warstwy.',
        'Przeglądaj łuki ruchu klatka po klatce klawiszami , i ., a następnie naciśnij P do testu w czasie rzeczywistym.',
      ],
      tip: 'Gdy otwarta jest nakładka narzędzia (Swobodne przekształcanie, Krzywa Béziera lub Polilinia), Enter ją zatwierdza, a Escape anuluje przed działaniem skrótów narzędzi.',
    },
    {
      heading: 'Własne przypisania i rozwiązywanie konfliktów',
      location: 'Ustawienia → Skróty',
      body: 'Przypisz dowolne z 30 konfigurowalnych poleceń zgodnie ze swoimi nawykami lub zewnętrznym makro-padem.',
      items: [
        'Interaktywne przechwytywanie klawiszy: Kliknij dowolny wiersz akcji w Ustawienia → Skróty i naciśnij wybraną kombinację (pojedynczy klawisz lub akord Mod/Alt/Shift).',
        'Automatyczne rozwiązywanie konfliktów: Przypisanie zajętego skrótu czyści poprzednie powiązanie i wyróżnia zmianę, dzięki czemu dwa narzędzia nigdy nie rywalizują o ten sam klawisz.',
        'Odpinanie i Reset: Wyczyść pojedynczy skrót lub przywróć domyślne ustawienie PXLB Studio w każdej chwili.',
      ],
      steps: [
        'Otwórz Ustawienia → Skróty (lub kliknij Skróty klawiszowe u góry poradnika i przejdź do Ustawienia → Skróty).',
        'Wskaż polecenie do zmiany (np. Odtwarzanie lub Kroplomierz) i wciśnij nowy skrót.',
        'Wróć na płótno i naciśnij ?, aby potwierdzić zmianę na liście skrótów.',
      ],
      tip: 'Klawisze strukturalne płótna (Space przesuwanie, Shift blokada proporcji, Enter zatwierdzenie, Escape anulowanie, Delete czyszczenie) są zastrzeżone dla stabilnej obsługi.',
    },
  ],
  workflows3d: [
    {
      heading: '2D jako źródło prawdy i Przełączanie widoków 2D / Podzielony / 3D',
      location: 'Przełącznik widoku na górnym pasku (2D / Podzielony / 3D) · Dolny pasek 3D · Panel Inspektora 3D',
      body: 'PXLB Studio zawsze traktuje dokument pikselowy 2D i oś czasu jako jedyne źródło prawdy; opcjonalny tryb 3D generuje bryły na żywo bez niszczenia pracy 2D.',
      items: [
        'Flaga środowiska: Przełączanie widoku 3D i eksport .glb pojawiają się po włączeniu NEXT_PUBLIC_PXLB_3D_ENABLED i są całkowicie ukryte w czystych kompilacjach 2D.',
        'Widoki 2D, Podzielony i 3D: Maluj poprawki pikselowe w widoku Podzielonym, aby obserwować na bieżąco zmiany geometrii, fazowania i światła obok płótna, lub przejdź do pełnego 3D na obrót 360° i podgląd klatek.',
        'Niezależne profile obszaru roboczego: Tryby 2D i 3D pamiętają osobne układy paneli, więc otwarcie Inspektora 3D nie zaśmieca przestrzeni 2D.',
      ],
      steps: [
        'Namaluj sprite’a lub postać na czystym przezroczystym tle (lub jednolitej warstwie bazowej) w widoku 2D.',
        'Przełącz widok na górnym pasku na Podzielony, mając edytor 2D po lewej i oświetlony model 3D po prawej.',
        'Korzystaj z dolnego paska 3D do włączania Siatki (Wireframe), Resetu kamery, Auto-obrotu, Ukryj bazę (wykluczenie tła) lub Odtwarzania klatek.',
      ],
      tip: 'Generowanie 3D nigdy nie modyfikuje pikseli 2D ani kompozycji `.pxlb` — możesz włączać i wyłączać 3D z zachowaniem pełnej zgodności.',
    },
    {
      heading: 'Przepływ Obiekt, 5 Generatorów, Wykończenia i Wieloetapowe Fazowanie',
      location: 'Panel Inspektora 3D (Przepływ Obiekt) · Geometria i krawędzie · Wygląd',
      body: 'Zmieniaj rekwizyty, ikony, odznaki i sprite’y w bryły 3D z fizycznymi przejściami fazowania (Multi-Level Bevel) oraz materiałami o fakturze modeli kolekcjonerskich.',
      items: [
        '5 Generatorów siatki: Wytłaczanie (głębokość 0.2–6.0×), Wypełnianie/Inflate (Kula, Poduszka lub Kopuła), Toczenie/Lathe (obrót wokół środka lub osi odbicia dla butelek, mikstur i kolumn), Woksele (prawdziwe kostki 1:1) oraz Warstwowy (rozsunięty stos Z z odstępem 0.1–3.0×).',
        'System Wieloetapowego Fazowania (Multi-Level Bevel): Wybierz Pojedynczy, Podwójny, Potrójny lub Własny poziom albo użyj 5 szybkich szablonów. Łącz cieniowanie krawędzi Pikselowe lub Gładkie, profile Fazowany / Zaokrąglony / Wklęsły / Wypukły lub edytor Własnej krzywej Béziera, Kształt przejścia oraz niezależną Szerokość i Głębokość dla każdego poziomu.',
        'Materiały i Tryby powierzchni: Przełączaj tryb Wierzchołki („Ostre piksele”) i Tekstura („Gładka tekstura”), wybieraj wykończenia Matowe, Satynowe, Błyszczące lub Metaliczne i ustawiaj Role 3D warstw (Dziedzicz, Część, Detal powierzchni Przód/Oba/Tył, Wyklucz).',
      ],
      steps: [
        'W przepływie Obiekt wybierz generator pasujący do obiektu (np. Wytłaczanie dla miecza/tarczy, Toczenie dla flakonika lub Woksele dla kanciastych przedmiotów).',
        'Rozwiń Geometria i krawędzie → Wieloetapowe fazowanie, wybierz Podwójny lub Potrójny poziom oraz profil Zaokrąglony lub Własną krzywą Béziera dla wyraźnych błysków na krawędziach.',
        'Wybierz wykończenie Błyszczące lub Metaliczne w sekcji Wygląd i przypisz płaskie detale (jak runy czy oczy) do Roli 3D warstwy → Detal powierzchni.',
      ],
      tip: 'Jeśli wytłoczony sprite wydaje się płaski, zwiększ lekko Głębokość wytłaczania (np. 1.2–2.0×), ustaw 2-poziomowe fazowanie i delikatnie obróć kamerę pod kątem do światła.',
    },
    {
      heading: 'Wolumetryczna rekonstrukcja postaci i Eksport 3D GLB',
      location: 'Panel Inspektora 3D (Przepływ Postać) · Dolny pasek (Ukryj bazę) · Export Studio → Model 3D (.glb)',
      body: 'Przekształcaj dwuwymiarowe postacie widziane z przodu w obracane w 360° figurki 3D z niezależną głową, tułowiem i kończynami przy zachowaniu detali w kolorze tła.',
      items: [
        'Style budowy postaci: Wybierz proporcje Toy Zaokrąglony, Toy Blokowy lub Voxel Hero z regulowanym zaokrągleniem części, skalą głębokości i syntezą boków oraz pleców.',
        'Przestrzenne wykluczanie tła: Opcja „Ukryj bazę” wykonuje przestrzenne zalewanie (flood-fill) od krawędzi płótna zamiast ślepego porównania kolorów — dzięki temu kremowe buty, białe oczy czy jasne detale pasujące barwą do tła zostają wewnątrz sylwetki nietknięte.',
        'Inspektor części i Nadpisania warstw: Uruchom Automatyczne wykrywanie części, podświetlaj strefy na mapie 2D, reguluj Rodzaj części, Granice, Przesunięcie Z i Pochylenie lub nadpisuj właściwości warstw.',
        'Eksport GLB (.glb): Eksportuj statyczne lub Animowane modele GLB w Export Studio → Model 3D (.glb), dziedzicząc bieżącą scenę 3D albo włączając Nadpisania 3D tylko dla eksportu.',
      ],
      steps: [
        'Przełącz tryb Inspektora 3D z Obiektu na Postać i wybierz styl Toy Zaokrąglony lub Toy Blokowy.',
        'Jeśli postać stoi na jednolitym tle papierowym, kliknij Ukryj bazę na dolnym pasku 3D — przestrzenny flood-fill odetnie samo tło bez wycinania dziur w pasujących jasnych detalach.',
        'Kliknij Automatycznie wykryj części i dopracuj głowę, tułów, ręce lub akcesoria w Inspektorze części podczas obrotu 360°.',
        'Otwórz Export Studio → Model 3D (.glb), aby wyeksportować statyczny lub Animowany plik .glb dla Godot, Unity, Blendera lub przeglądarek web.',
      ],
      tip: 'Unikaj przypadkowych pojedynczych pikseli szumu stykających się z zewnętrzną ramką płótna przy jednolitym tle, aby przestrzenny flood-fill czysto objął całą sylwetkę.',
    },
  ],
}
