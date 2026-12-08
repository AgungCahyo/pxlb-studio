import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_ES: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Barra lateral de deslizadores, herramienta rápida y motor de pincel',
      location: 'Barra superior · Barra deslizante izquierda · Barra contextual (encima del lienzo)',
      body: 'Combina los controles directos de tamaño y opacidad de la barra izquierda con los modos avanzados de pincel en la barra contextual para lograr píxeles nítidos, entramados, acuarela o sellos personalizados.',
      items: [
        'Deslizadores de tamaño y opacidad: El tamaño abarca de 1 a 32px (toca el valor px para ver marcadores de tamaño o desliza horizontalmente / pulsa el icono de tablero para abrir el selector completo 1–32px). La opacidad va de 0 a 100 %; en 0 % el pincel borra sin alterar el color.',
        'Herramienta rápida del deslizador: El botón circular entre tamaño y opacidad activa tu herramienta rápida (Cuentagotas por defecto). Un toque cambia de herramienta; mantener pulsado >180 ms cambia de forma momentánea y vuelve al soltar.',
        '9 modos de pincel: Cuadrado, Redondo, Entramado/Dither (Bayer 4×4, Diagonal, Rayas H/V, Ruido), Aerosol, Aerosol con opacidad, Mezcla aleatoria (Jumble), Contorno (lazo de relleno libre), Desenfoque (blur radial 3×3, disponible también en Borrador) y Personalizado (sello capturado de una selección con espaciado Alineado o Continuo).',
        'Refinado del trazo: Activa Pixel-Perfect en trazos de 1px para evitar esquinas en L accidentales, ajusta el Estabilizador para curvas suaves o activa Acuarela para mezclar trazos superpuestos.',
      ],
      steps: [
        'Elige Pincel (B) en la barra superior y fija el grosor inicial desde la barra izquierda o el tablero de tamaños.',
        'Activa Pixel-Perfect en la barra contextual cuando entintes líneas finas de 1px.',
        'Para sombrear rápido con textura, cambia el modo de pincel a Dither y escoge Bayer 4×4 o Diagonal.',
        'Para estampar un detalle reutilizable, enciérralo con Selección (S), guárdalo como pincel/objeto preestablecido y pinta en Personalizado → Alineado o Continuo.',
      ],
      tip: 'Mantén pulsada >180 ms la herramienta rápida entre los deslizadores para tomar una muestra con el Cuentagotas o borrar un píxel suelto y regresa al instante al soltar.',
    },
    {
      heading: 'Líneas, curvas, polilíneas, formas y bote de pintura',
      location: 'Barra superior (Línea, Forma, Relleno) · Barra contextual · Modificadores izquierdos',
      body: 'Construye sprites geométricos, mosaicos isométricos y degradados tramados con precisión gracias al ajuste angular, curvas Bézier editables y rellenos vectoriales.',
      items: [
        'Modos de línea y curva: Líneas rectas con ajuste isométrico Ángulo perfecto (0°, 26,565° isométrico 2:1, 45°, 63,435° 1:2 y 90°), Curva Bézier en vivo con 2 manejadores (doble toque con un punto para confirmar antes) y suavizado automático opcional.',
        'Encadenado de polilínea: Activa «Mantener forma rápida en Línea» en Ajustes → Entrada y herramientas y haz una breve pausa al final del trazo para encadenar segmentos; Enter / Finalizar aplica y Escape cancela.',
        'Herramienta Forma: Dibuja rectángulos rellenos o de contorno, rectángulos redondeados (radio de esquina), elipses/círculos y polígonos (3+ lados). Mantén Shift (o 1:1) para proporción exacta, alterna arrastre desde esquina o centro y usa Alt o los botones Mover/Rotar izquierdos mientras arrastras.',
        'Bote y relleno degradado: Alterna entre Sólido y Degradado Lineal/Radial (arrastra el vector con ajuste opcional de 45° y dither Bayer 4×4 / Ruido / Rayas H), Contiguo o Global, conexión diagonal por esquinas, Tolerancia (0–64) y muestreo en capa actual o visible.',
      ],
      steps: [
        'Selecciona Línea (L) y activa Ángulo perfecto en la barra contextual para trazar bordes isométricos 2:1 limpios.',
        'Cambia a Forma (R), elige Polígono de 6 lados relleno y mantén Alt (o toca Rotar en la barra izquierda) mientras arrastras para orientar el hexágono.',
        'Con Relleno (G), selecciona Degradado lineal con dither Bayer 4×4 y arrastra en diagonal sobre el cielo o el suelo.',
      ],
      tip: 'También puedes arrastrar directamente cualquiera de los dos cuadros de color de la barra superior sobre el lienzo para rellenar esa región al instante.',
    },
    {
      heading: 'Selecciones, Transformación libre, RotSprite y Licuar',
      location: 'Barra superior (Selección S, Mover M, Licuar) · Barra de selección · Atajo Mod+T',
      body: 'Aísla áreas con máscaras booleanas, rota sprites con nitidez mediante RotSprite, deforma en perspectiva o copia recortes entre proyectos.',
      items: [
        '5 tipos de selección y 5 modos booleanos: Caja, Elipse, Lazo libre, Polígono (marca vértices y cierra con doble clic o Aplicar) y Varita mágica (Contiguo/Global, Tolerancia 0–64, Capa actual/Todas). Combina con Reemplazar, Añadir, Restar, Intersecar o XOR y ajusta la opacidad de la marca.',
        'Transformar (Mod+T): Arrastra bordes/esquinas para trasladar, escalar o sesgar; modo Perspectiva de 4 esquinas; suavizado de rotación RotSprite; desplazamiento fino de 1px con cruceta en pantalla; Voltear H/V y alineación.',
        'Portapapeles entre proyectos: Copia (Mod+C) o corta (Mod+X) y pega (Mod+V) dentro del documento o entre obras de la Galería; activa «Pegar en coordenadas originales» en Ajustes → Entrada y herramientas para alinear fotogramas.',
        'Herramienta Licuar: Empuja, expande o contrae siluetas de forma orgánica antes de afinar píxeles.',
      ],
      steps: [
        'Toma Selección (S), usa la Varita mágica en modo Reemplazar sobre el fondo y pulsa Invertir en la barra de selección para aislar el personaje.',
        'Pulsa Mod+T, activa RotSprite en la barra de opciones y gira con el manejador para obtener ángulos mucho más limpios que una rotación simple.',
        'Pulsa Enter para aplicar o Escape para cancelar sin degradar ningún píxel.',
      ],
      tip: 'Activa «Pegar en coordenadas originales» en Ajustes → Entrada y herramientas cuando copies extremidades u objetos entre capas o fotogramas para mantener el registro exacto.',
    },
    {
      heading: 'Centro de herramientas adicionales, ajustes, efectos y vistas auxiliares',
      location: 'Barra superior → Herramientas adicionales (⋯) · Gestor de paneles',
      body: 'Accede a efectos en vivo no destructivos, corrección tonal, cuadrículas, simetría, texto pixelado y utilidades de celda organizados en cuatro grupos.',
      items: [
        'Proyecto y lienzo: Propiedades del proyecto (tamaño + conversión Indexed8/RGBA8), Redimensionar lienzo (Ancho/Alto, Origen X/Y, anclaje de 9 puntos, reescalado, bloquear proporción) y Guías y cuadrículas (umbral de cuadrícula de píxeles, rectangular, isométrica y perspectiva hasta 3 puntos).',
        'Color y ajustes: Ajuste de color (tono/saturación/luminosidad), Niveles (histograma RGB/R/G/B/A), Reemplazar color, Asistente de color (luces/sombras con cambio de tono) y Remapear paleta.',
        'Efectos y acabado: Contorno FX (4 u 8 direcciones, Interior/Exterior, colores ignorados), Herramienta de texto (fuentes pixeladas o fuente personalizada con vista previa sincronizada al zoom y umbral AA), Auto-Anti-Aliasing, Posprocesado no destructivo (CRT, Viñeta, Bloom, Píxel redondo) y Modificadores (multiplicador de velocidad + horneado).',
        'Preajustes, espacios y celda: Pinceles/objetos personalizados, Espacio de Tileset y Espacio de Tilemap (desde el selector superior de modo), Joystick práctico, Contorno rápido, Reemplazo rápido (Anterior → Activo), Voltear H/V, Rotar 90°, Limpiar celda, Panel de Simetría (múltiples ejes espejo/radiales), modo Mosaico 3×3, Tablero de referencia y Vista previa flotante.',
      ],
      steps: [
        'Abre Herramientas adicionales → Guías y cuadrículas para configurar una guía isométrica 2:1 o de 2 puntos de fuga, y activa Mosaico 3×3 al pintar texturas repetibles.',
        'Abre Contorno FX, elige Exterior con conectividad de 4 direcciones y previsualiza el borde del sprite antes de aplicar.',
        'Usa Posprocesado para probar líneas CRT, Bloom o Viñeta sobre la animación sin tocar los píxeles reales.',
      ],
      tip: 'Redimensionar lienzo es permanente y no puede deshacerse tras confirmar; guarda en la Galería o exporta un .pxlb antes de recortar.',
    },
  ],
  gestures: [
    {
      heading: 'Navegación táctil y atajos multitáctiles',
      location: 'Ajustes → Entrada y herramientas → Gestos y lápiz',
      body: 'Muévete con soltura sobre lienzos ampliados mediante gestos multitáctiles ajustados para tableta, trackpad o pantalla táctil.',
      items: [
        'Desplazar, pellizcar y rotar: Arrastra con dos dedos para mover y pellizca para acercar entre 0,5× y 24×; activa Ajuste rápido por pellizco y Rotación con dos dedos si prefieres inclinar el lienzo al dibujar.',
        'Deshacer / Rehacer multitáctil: Toca con dos dedos para Deshacer y con tres para Rehacer; mantener pulsado tras el toque recorre el historial de forma continua.',
        'Deslizar con tres dedos y pasar fotogramas: Asigna el deslizamiento horizontal de tres dedos a Tamaño/Opacidad, Navegar fotogramas o Desactivado, y activa el gesto de deslizar para cambiar de fotograma.',
        'Modo sin interfaz con cuatro dedos: Toca con cuatro dedos (o pulsa Tab en teclado) para ocultar toda la interfaz al dibujar y vuelve a repetir o pulsa restaurar para recuperarla.',
      ],
      steps: [
        'Ve a Ajustes → Entrada y herramientas → Gestos y lápiz y activa Ajuste rápido por pellizco junto con Deshacer 2 dedos / Rehacer 3 dedos.',
        'Asigna Deslizar 3 dedos a «Tamaño / Opacidad» para variar el grosor del pincel sin apartar la mano del lienzo.',
        'Usa el toque con 4 dedos en tabletas pequeñas para aprovechar toda la pantalla.',
      ],
      tip: 'Si apoyas la palma cerca del borde, activa el modo solo lápiz (o desactiva el dibujo táctil) para que los dedos únicamente muevan y hagan zoom.',
    },
    {
      heading: 'Presión del lápiz, apretón y doble toque',
      location: 'Ajustes → Entrada y herramientas → Presión y portapapeles / Gestos y lápiz',
      body: 'Configura la respuesta de presión de Apple Pencil o lápiz digital y los accesos físicos del cuerpo del lápiz.',
      items: [
        'Mapeo de presión: Vincula la presión por separado al Tamaño del pincel y a la Densidad de entramado por presión (aumenta dinámicamente la densidad Bayer al apretar más).',
        'Curvas de presión: Elige Lineal, Suave, Firme o Gamma personalizada (0,30–3,00).',
        'Acciones del lápiz y pulsación larga: Configura apretar el lápiz para abrir Personalización de herramientas o Paleta rápida, doble toque para Borrador, Cuentagotas, Cuadrícula o Deshacer, además de Cuentagotas por pulsación larga y Selección/Paneo rápido solo con lápiz.',
      ],
      steps: [
        'Activa Presión → Tamaño o Densidad de entramado según pintes trazos sólidos o sombreados dither.',
        'Pon la curva en Firme (o Gamma > 1,2) para controlar mejor trazos finos de 1px–4px.',
        'Asigna Cuentagotas al doble toque del lápiz y activa pulsación larga para alternar tonos al vuelo.',
      ],
      tip: 'La densidad de entramado por presión brilla con el pincel en modo Dither: presión suave crea puntos dispersos y presión fuerte rellena tramas densas.',
    },
    {
      heading: 'Panel de gestos, Joystick práctico y ergonomía para zurdos',
      location: 'Gestor de paneles · Herramientas adicionales → Joystick práctico · Ajustes → Entrada y herramientas / Espacio de trabajo',
      body: 'Ten a mano modificadores frecuentes, Deshacer/Rehacer y 6 accesos configurables justo bajo el pulgar de tu mano auxiliar.',
      items: [
        'Panel de gestos acoplable: Ofrece botones táctiles amplios para Deshacer, Rehacer, cambios rápidos y restablecer vista en la barra inferior.',
        'Joystick práctico (6 ranuras): Actívalo en Herramientas adicionales y asigna 6 acciones direccionales en Ajustes → Entrada y herramientas (con opción de volver al centro tras disparar).',
        'Modo para zurdos: Activa Modo zurdo en Ajustes → Espacio de trabajo para invertir de lado la barra de deslizadores y controles.',
      ],
      steps: [
        'En Ajustes → Entrada y herramientas, asigna a las 6 ranuras del Joystick tus comandos clave (p. ej. Cuentagotas, Cuadrícula, Voltear H, Siguiente fotograma, Simetría, Ajustar vista).',
        'Activa el Joystick práctico desde Herramientas adicionales y desliza hacia una ranura en mitad de un trazo.',
        'Si dibujas sin teclado, muestra el Panel de gestos para tener Deshacer/Rehacer a un toque.',
      ],
      tip: 'Combina el Panel de gestos con el botón de herramienta rápida izquierdo para que la mano que dibuja casi nunca salga del lienzo.',
    },
  ],
  timeline: [
    {
      heading: '5 tipos de capa, máscaras, fusión y efectos de capa no destructivos',
      location: 'Panel Línea de tiempo (columna de capas y menú de capa)',
      body: 'Organiza sprites y escenarios complejos con cinco tipos especializados de capa, efectos en vivo y modos de fusión completos.',
      items: [
        '5 tipos de capa: Píxeles normal, Grupos plegables (con Máscara de grupo opcional), Capas de referencia (imagen/GIF calco con escala/posición, Restablecer 1:1, Recortar y Rasterizar), Capas Tilemap y Capas mágicas procedimentales.',
        'Propiedades y máscaras: 16 modos de fusión, opacidad por capa, Bloqueo alfa (pinta solo sobre píxeles opacos existentes), Máscaras de recorte y de ajuste, etiquetas de color, visibilidad/bloqueo y Combinar hacia abajo / Combinar grupo.',
        'Layer FX no destructivo: Apila Superposición de color, Contorno, Anti-Aliasing y Superposición de patrón en tiempo real por capa y rasteriza solo cuando decidas hornear.',
        'Modos del panel: Acopla la Línea de tiempo abajo, izquierda o derecha; activa Línea de tiempo ancha o Modo solo capas con miniaturas grandes para ilustración estática y Destello de capa activa.',
      ],
      steps: [
        'Añade una capa de Referencia desde el menú de la línea de tiempo para importar un boceto o GIF y dibuja encima en una capa Normal.',
        'Agrupa tus capas de sombreado y aplica un Layer FX → Contorno para mantener automáticamente el borde de la silueta al editar.',
        'Activa Bloqueo alfa en la capa de color base para sombrear sin salirte nunca del contorno.',
      ],
      tip: 'La capa base siempre permanece abajo y no se puede eliminar, bloquear alfa ni combinar hacia abajo; crea capas nuevas encima para partes transparentes.',
    },
    {
      heading: 'Capas mágicas (animación y movimiento procedimental)',
      location: 'Línea de tiempo → Añadir capa mágica · Ajustes Magic',
      body: 'Anima olas, capas ondeantes, fondos parallax o ciclos de color de manera procedimental a partir de una única ilustración fuente.',
      items: [
        'Efectos procedimentales: Desplazamiento Parallax, Sesgo senoidal, distorsión Ondulada y Tween de color o movimiento entre fotogramas con 7 curvas de suavizado (easing).',
        'Fotograma fuente único: Pinta el arte original en el Fotograma 1 de la capa mágica; PXLB calcula dinámicamente el resto de fotogramas.',
        'Mantener en vivo o rasterizar: Conserva la capa mágica viva al reproducir/exportar o rasterízala en fotogramas normales si necesitas retoques manuales.',
      ],
      steps: [
        'Añade una capa mágica en la Línea de tiempo y asegúrate de estar en el Fotograma 1 para dibujar agua, capa o fondo repetible.',
        'Abre los ajustes de la capa mágica, elige el efecto (como Onda o Parallax) y selecciona una de las 7 opciones de Easing.',
        'Pulsa P para reproducir y ajusta amplitud y velocidad en tiempo real.',
      ],
      tip: 'Vuelve siempre al Fotograma 1 cuando edites los píxeles de una capa mágica; del Fotograma 2 en adelante solo ves su salida calculada en vivo.',
    },
    {
      heading: 'Fotogramas, etiquetas, índice Z por celda y papel cebolla',
      location: 'Línea de tiempo · Ventana Papel cebolla · Control de velocidad de animación',
      body: 'Controla con exactitud los tiempos de animación para videojuegos, bucles etiquetados, celdas enlazadas y transparencias de referencia.',
      items: [
        'Fotogramas y duración: Añade, duplica, corta/copia/pega, reordena o elimina fotogramas; define FPS globales o milisegundos individuales; organiza tramos con etiquetas de color en modo Adelante, Atrás o Ping-Pong con conteo de bucles.',
        'Herramientas de celda: Enlaza celdas (con enlace automático opcional al duplicar fotograma) para editar partes compartidas a la vez; ajusta Opacidad por celda; asigna Índice Z personalizado por celda (insignia «z») para cambiar su profundidad por fotograma sin duplicar capas; desplaza celdas (Intercambiar/Hueco) o añade datos propios.',
        'Papel cebolla: Configura fotogramas previos y posteriores, curva de opacidad, paso, tintes personalizados y envolvimiento de bucle desde la ventana contextual o en Ajustes → Espacio de trabajo.',
      ],
      steps: [
        'Crea 4–8 fotogramas para un ciclo de caminar y etiqueta tramos como «Idle» (Ping-Pong) y «Run» (Adelante).',
        'Activa 1–2 fotogramas previos en Papel cebolla con tintes azul/rojo y envolvimiento de bucle para enlazar suave el final con el Fotograma 1.',
        'Si un brazo pasa detrás del torso en el fotograma 3 y delante en el 6, cambia el Índice Z personalizado de esa celda sin dividir la capa.',
      ],
      tip: 'Pulsa Coma (,) y Punto (.) para avanzar fotograma a fotograma revisando los arcos con papel cebolla y luego P para comprobar la fluidez.',
    },
    {
      heading: 'Espacios de trabajo Tileset y Tilemap',
      location: 'Selector de modo superior (2D → Tileset / Tilemap) · Panel Línea de tiempo (capas Tilemap)',
      body: 'Corta hojas en tiles con colisiones, etiquetas, animaciones y reglas de terreno de 4 bordes en el Espacio de Tileset, diseña niveles por chunks multicapa en el Espacio de Tilemap y exporta PNG, Tiled .tmj/.tsx o paquetes Game-Ready ZIP.',
      items: [
        'Espacio de Tileset: Crea tilesets desde hojas PNG, cuadrículas vacías o arte 2D clásico; recorta con Tamaño, Desplazamiento X/Y, Espaciado X/Y, Omitir vacíos y Color clave transparente; edita nombres, colisiones (Ninguna/Completa/Personalizada), etiquetas y propiedades, reglas de terreno de 4 bordes (máscaras N/E/S/O) y animaciones multifotograma.',
        'Espacio de Tilemap (9 herramientas): Pinta capas de chunks de 16×16 con Pincel, Pincel de terreno de 4 bordes, Borrador, Rectángulo, Relleno, Cuentagotas, Selección, Mover y Paneo; aplica Voltear H/V y Rotar 90°; previsualiza tiles animados en vivo y redimensiona el mapa sin pérdidas.',
        'Migración automática e interoperabilidad: Las capas Tilemap antiguas de la línea de tiempo migran automáticamente al modelo unificado; exporta mapas PNG, JSON de PXLB, Tiled .tmj/.tsx o el Paquete Game-Ready (.zip).',
      ],
      steps: [
        'Cambia el selector de modo superior a Tileset para importar o cortar una hoja (ajustando tamaño, márgenes, clave de transparencia, colisiones, reglas de 4 bordes y animaciones).',
        'Pasa a Tilemap para colocar ladrillos, agua y terreno automático de 4 bordes por chunks con Voltear H/V y Rotar 90°.',
        'Usa Rectángulo, Relleno y Selección/Mover para bloquear niveles completos y activa la vista previa animada en el lienzo.',
        'Abre Estudio de exportación → Copia / Proyecto para descargar PNG, Tiled .tmj/.tsx o el paquete Game-Ready ZIP completo.',
      ],
      tip: 'Mantén coherentes las máscaras Norte, Este, Sur y Oeste en el Espacio de Tileset para que el Pincel de terreno de 4 bordes una esquinas y bordes automáticamente.',
    },
  ],
  palette: [
    {
      heading: 'Modos Indexed8 vs RGBA8 y recoloreado en vivo',
      location: 'Nuevo documento · Herramientas adicionales → Propiedades del proyecto',
      body: 'Alterna entre sprites indexados clásicos de 256 colores con cambio global instantáneo y pintura RGBA de 32 bits sin límites.',
      items: [
        'Modo Indexed8 (hasta 255 colores + índice 0 transparente): Cada píxel guarda el índice del color en la paleta. Editar una muestra actualiza al instante todos los píxeles de ese índice en cada fotograma.',
        'Modo RGBA8: Almacena color RGBA completo de 32 bits por píxel sin límite de muestras, ideal para ilustración libre o posprocesado.',
        'Conversión segura: Convierte un proyecto entre Indexed8 y RGBA8 en cualquier momento desde Propiedades del proyecto.',
      ],
      steps: [
        'Elige Indexed8 o RGBA8 al crear un documento (o conviértelo luego desde Propiedades del proyecto).',
        'En Indexed8, edita una muestra desde el selector de color y observa cómo todos los fotogramas cambian al instante, ideal para skins o colores de equipo.',
      ],
      tip: 'Si alcanzas el máximo de 256 colores en Indexed8, pasa a RGBA8 en Propiedades del proyecto o reduce la paleta antes de añadir más muestras.',
    },
    {
      heading: 'Selectores de color, arrastre para rellenar y rampas de sombreado',
      location: 'Muestras en barra superior · Panel de Paleta acoplado',
      body: 'Elige tonos, rellena áreas arrastrando muestras y sombrea a lo largo de rampas luminosas con múltiples modelos cromáticos.',
      items: [
        'Vistas del selector: Rueda de color, deslizadores HSV, HSL, RGB, entrada Hex exacta, historial reciente e indicador de coincidencia más cercana en paleta.',
        'Arrastrar para rellenar: Arrastra la muestra Activa o Anterior desde la barra superior (o desde la paleta) directo al lienzo para rellenar esa zona.',
        'Modos de sombreado y generador de degradados: En el Panel de Paleta cambia entre Apagado, Aclarar y Oscurecer según tu rampa, o genera gradientes RGB/HSV internos o externos entre dos colores.',
        'Disposición Compacta (Packed) vs Libre (Anywhere) y bloqueo: Organiza muestras pegadas o agrupadas por columnas fijas y bloquea la paleta al terminar.',
      ],
      steps: [
        'Elige un color de sombra y otro de luz en el Panel de Paleta y ejecuta el Generador de degradados (HSV produce rampas más naturales).',
        'Activa el modo de sombreado Oscurecer en el pincel para pintar sombras sobre la rampa sin volver al cuentagotas en cada trazo.',
        'Cambia a diseño Anywhere para ordenar rampas por material (piel, armadura, vegetación) y activa Bloquear paleta.',
      ],
      tip: 'Desplaza ligeramente el matiz (hue-shifting) al crear luces y sombras en lugar de mezclar solo blanco o negro puros.',
    },
    {
      heading: 'Importar desde Lospec, extracción, ordenación y reducción',
      location: 'Menú del Panel de Paleta · Nuevo documento · Importar/Exportar',
      body: 'Descarga paletas populares por slug, extrae colores desde imágenes o selecciones y reduce la cantidad de tonos automáticamente.',
      items: [
        'Carga directa desde Lospec: Escribe cualquier slug de Lospec en el Panel de Paleta o en Nuevo documento para importar sus valores hexadecimales.',
        'Importación y extracción: Importa archivos .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, imágenes PNG/JPG, la obra completa o solo la selección activa.',
        'Ordenar, reducir y limpiar: Ordena por 8 atributos (Tono, Saturación, Brillo/Luminancia, Rojo, Verde, Azul, Alfa, Uso), usa el deslizador de Reducción, elimina colores no usados y exporta a .hex, .gpl, .pal o PNG de paleta.',
      ],
      steps: [
        'En el menú del Panel de Paleta elige Importar de Lospec y escribe un slug como «endesga-32» o «resurrect-64».',
        'O selecciona una zona de una referencia PNG, ejecuta Extraer → Desde selección, limpia colores sin uso y ordena por Tono + Luminancia.',
      ],
      tip: 'Combina Remapear color (en Herramientas adicionales) con una paleta Lospec para adaptar un sprite RGBA completo a una paleta retro.',
    },
  ],
  export: [
    {
      heading: 'Imágenes fijas y hojas de sprites (con metadatos para motores)',
      location: 'Barra superior → Estudio de exportación (pestañas Imagen y Hoja de sprites)',
      body: 'Exporta píxeles perfectos con escalado entero Nearest-Neighbor y hojas de sprites estructuradas para PXLB, Aseprite, Unity o Godot.',
      items: [
        'Pestaña Imagen: Exporta PNG, PNG indexado PLTE (en modo Indexed), BMP o JPEG de 1× a 16×; recorta bordes transparentes (Trim), exporta solo selección, solo capa activa en PNG, ZIP de todos los fotogramas o marca de agua.',
        'Pestaña Hoja de sprites: Tira horizontal, tira vertical, cuadrícula fija o atlas empaquetado (Packed) con margen exterior, espaciado interno, escala 1×–8× y JSON para PXLB, Aseprite, Unity o Godot.',
        'Cortador al importar hojas: Importa hojas de sprites PNG externas definiendo celdas de 4–256px para dividirlas en una animación nueva.',
      ],
      steps: [
        'En Exportar → Imagen, renderiza un PNG a 4× u 8× activando Trim para ajustar los márgenes.',
        'En Hoja de sprites, selecciona Packed o Cuadrícula con 1–2px de margen para evitar sangrado de texturas y descarga PNG + JSON para Unity o Godot.',
      ],
      tip: 'Usa Indexed PLTE PNG cuando necesites archivos mínimos o compatibilidad estricta con paletas de hardware retro.',
    },
    {
      heading: 'Animaciones, rangos de etiqueta y grabación Timelapse (.pxtl)',
      location: 'Estudio de exportación (Animación y Timelapse) · Ajustes → Almacenamiento y copias',
      body: 'Comparte animaciones en bucle o vídeos de tu proceso de dibujo grabados automáticamente trazo a trazo.',
      items: [
        'Pestaña Animación: Exporta GIF en bucle (GIF89a), APNG de 32 bits sin pérdida o vídeo MOV sin pérdida de 1× a 8×; filtra por rango o etiqueta de fotogramas y elige dirección (Adelante, Atrás, Ping-Pong).',
        'Grabación Timelapse (.pxtl): Graba continuamente tus pinceladas en segundo plano cuando está activa en Ajustes → Almacenamiento y copias.',
        'Exportación Timelapse: Convierte sesiones .pxtl a MOV, APNG o GIF a 24fps con multiplicador de velocidad y escala entera, o guarda/carga el archivo bruto .pxtl.',
      ],
      steps: [
        'En Exportar → Animación, elige GIF o APNG, selecciona una etiqueta (como «Run») y escala 4× para redes sociales nítidas.',
        'Al terminar una obra, abre Timelapse, ajusta la velocidad y exporta MOV/GIF junto al archivo .pxtl original.',
      ],
      tip: 'APNG conserva transparencia alfa completa de 8 bits sin bordes dentados de 1 bit ni el límite de 256 colores de GIF.',
    },
    {
      heading: 'ZIP Game-Ready, archivos de proyecto, intercambio y copia / Google Drive',
      location: 'Estudio de exportación → Copia / Proyecto · Guardar arriba · Galería · Ajustes → Almacenamiento y copias',
      body: 'Empaqueta recursos listos para motores de juego en ZIP, intercambia proyectos multicapa con editores de escritorio y protege tu obra con copias locales y Google Drive.',
      items: [
        'Paquete Game-Ready (.zip): Exportación en un clic con manifiesto export.json, hoja de sprites PNG + JSON, paleta .hex, hojas PNG de tileset + .tsx Tiled, mapas Tiled .tmj y modelos 3D .glb (si hay vóxeles volumétricos) en carpetas relativas ordenadas.',
        'Proyecto PXLB (.pxlb.json) y Galería: Guardar actualiza la Galería local (con carpetas, Estadísticas [i], Papelera de 3 días y enlaces directos); .pxlb.json conserva capas, celdas, etiquetas, tilemaps y datos 3D de Seis Caras.',
        'Interoperabilidad: Importa y exporta proyectos binarios .px, animaciones .aseprite / .ase (con capas, etiquetas, paleta y chunks tilemap) y archivos .psd por capas.',
        'Auto-Backup y Google Drive: Activa guardado automático y copias versionadas en IndexedDB con restauración en un clic, o conecta Google Drive para sincronización multi-dispositivo y resolución de conflictos.',
      ],
      steps: [
        'Pulsa Guardar en la barra superior con frecuencia para actualizar la Galería y crear puntos de respaldo.',
        'En Estudio de exportación → Copia / Proyecto, pulsa Descargar ZIP Game-Ready para reunir sprites, paletas, tilesets/tilemaps y modelos 3D .glb opcionales.',
        'Exporta .aseprite, .psd o .px junto a .pxlb.json para colaborar en otros editores, o activa Google Drive en Ajustes → Almacenamiento y copias.',
      ],
      tip: 'Las obras borradas permanecen en la Papelera de la Galería durante 3 días antes de eliminarse definitivamente.',
    },
  ],
  themes: [
    {
      heading: 'Temas incluidos, 12 tokens de color y recursos propios',
      location: 'Ajustes → Apariencia → Tema e Iconos y fuente personalizados',
      body: 'Personaliza cada panel, bisel, fondo del lienzo, iconos y tipografía de PXLB Studio en tiempo real.',
      items: [
        'Preajustes y editor de 12 tokens: Escoge PXLB Dark, PXLB Classic Gray, Dark Citrus o Personalizado para ajustar bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk y focus en vivo.',
        'Packs de iconos PNG: Cambia iconos individuales desde la cuadrícula buscable, sube paquetes PNG/ZIP o revisa los huecos sin reemplazar.',
        'Fuente UI personalizada (.ttf): Carga cualquier archivo TrueType (.ttf) directamente (admite carpetas Custom/font/ y rutas heredadas Pixquare/themes/Custom/).',
      ],
      steps: [
        'Abre Ajustes → Apariencia, parte de un preajuste como PXLB Dark y ajusta accent, viewport y bevelHi.',
        'Baja a Iconos y fuente personalizados para subir tu fuente pixelada .ttf o tus iconos PNG.',
      ],
      tip: 'Mantén suficiente contraste entre panel, border, text y muted para distinguir líneas finas de la línea de tiempo y marcos activos.',
    },
    {
      heading: 'Descarga de temas de la comunidad y Completo vs. Solo colores',
      location: 'Ajustes → Apariencia → Temas de la comunidad',
      body: 'Explora temas curados con o sin conexión, importa paquetes .zip externos y alterna estilos con seguridad.',
      items: [
        'Catálogo e importación .zip: Busca temas, revisa etiquetas de contenido (Colores, Iconos, Fuente) y modo claro/oscuro, o pulsa «Importar .zip...» para cargar archivos locales.',
        'Aplicar vs. Solo colores: Aplicar instala todo el paquete (colores + iconos + fuente); Solo colores aplica únicamente la paleta conservando tus iconos y fuente.',
        'Gestión de descargados: Cambia entre paquetes descargados o elimina los que ya no uses.',
      ],
      steps: [
        'En Ajustes → Apariencia → Temas de la comunidad, pulsa Descargar en cualquier paquete del catálogo.',
        'Pasa a Descargados y haz clic en Aplicar o en Solo colores según prefieras.',
      ],
      tip: '¿Pruebas un zip local? Pulsa «Importar .zip...»: si falta theme.json o colors.json, se rechazará sin afectar tu espacio de trabajo.',
    },
    {
      heading: 'Empaqueta y envía tu propio tema (archivo .zip)',
      location: 'Ajustes → Apariencia → Temas de la comunidad → Empaquetar y contribuir un tema',
      body: 'Empaqueta tus colores activos, iconos opcionales y fuente .ttf en un archivo validado <id>-theme.zip listo para compartir.',
      items: [
        'Formulario y validación en vivo: Completa nombre, slug ID en kebab-case, autor, versión SemVer (ej. 1.0.0) y descripción, y elige si incluir iconos y fuente cargados.',
        'Comprobación previa automática: Verifica campos obligatorios y que el archivo final no supere los 8 MiB.',
        'Exportación, prueba local y envío: Descarga <id>-theme.zip, guarda en Descargados para probar al instante, copia theme.json o envía mediante support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Define tus 12 tokens de color e iconos/fuente opcionales en Ajustes → Apariencia.',
        'Despliega «Empaquetar y contribuir un tema», rellena nombre, ID, autor y versión (p. ej. 1.0.0) y confirma el estado Listo.',
        'Guarda en Descargados para previsualizarlo y descarga finalmente <id>-theme.zip.',
      ],
      tip: 'Si el archivo supera los 8 MiB por iconos grandes o fuentes pesadas, desmarca activos opcionales u optimiza los iconos a PNG de 16×16 / 24×24.',
    },
  ],
  shortcuts: [
    {
      heading: 'Atajos predeterminados de herramientas, edición y navegación',
      location: 'Lienzo · Referencia de atajos (?) · Ajustes → Atajos',
      body: 'Las herramientas principales, edición, capas y reproducción mantienen enlaces coherentes entre sistemas (Mod = Ctrl en Windows/Linux o ⌘ en macOS).',
      items: [
        'Herramientas: B (Pincel), E (Borrador), L (Línea), R (Forma), S (Selección), G (Relleno), I (Cuentagotas), M o V (Mover), H (Mano / Desplazar). Mantén Space en el lienzo para desplazarte temporalmente.',
        'Edición y selección: Mod+Z (Deshacer), Mod+Y o Ctrl/⌘+Shift+Z (Rehacer), Mod+A (Seleccionar todo), Mod+C (Copiar), Mod+X (Cortar), Mod+V (Pegar), Mod+T (Transformar), Supr/Backspace (Limpiar selección).',
        'Pincel y vista: [ / ] (Reducir/Aumentar pincel), Q (Menú rápido), Tab (Modo sin interfaz), Mod+0 (Ajustar vista), ? (Abrir referencia de atajos).',
        'Modificadores de forma y superposición: Shift (1:1 / 45°), Alt (Rotar en Forma), Enter (Aplicar curva/polilínea/transformación), Escape (Cancelar superposición o ventana).',
      ],
      steps: [
        'Pulsa ? en cualquier momento sobre el lienzo (o el botón de atajos en esta guía) para consultar tus teclas activas.',
        'Usa Space + arrastrar para moverte ampliado y [ / ] para ajustar tamaño sin apartar el puntero.',
      ],
      tip: 'Space sirve para desplazar el lienzo mientras se mantiene pulsada; reproducir/pausar la animación está asignado a P, no a Space.',
    },
    {
      heading: 'Atajos de capas y reproducción de línea de tiempo',
      location: 'Línea de tiempo · Ajustes → Atajos (Capas y Línea de tiempo)',
      body: 'Muévete rápido por fotogramas y pilas de capas con teclas directas y combinaciones Shift/Alt.',
      items: [
        'Capas: Shift+N (Nueva capa), Shift+D (Duplicar capa), Shift+M (Combinar abajo), Shift+V (Visibilidad), Alt+↑ (Capa superior), Alt+↓ (Capa inferior).',
        'Navegación y reproducción: Coma , (Fotograma anterior), Punto . (Siguiente fotograma) y P (Reproducir / Pausar animación).',
      ],
      steps: [
        'Usa Alt+↑ / Alt+↓ para alternar entre trazado y sombras guiándote por el destello de capa activa.',
        'Avanza cuadro a cuadro con , y . para revisar arcos y pulsa P para validar la animación en tiempo real.',
      ],
      tip: 'Cuando haya una superposición activa (Transformación libre, Curva Bézier o Polilínea), Enter confirma y Escape cancela antes que los atajos de herramienta.',
    },
    {
      heading: 'Reasignación personalizada y manejo de conflictos',
      location: 'Ajustes → Atajos',
      body: 'Reasigna cualquiera de los 30 comandos configurables para adaptarlos a tu flujo o teclado auxiliar.',
      items: [
        'Captura interactiva: Haz clic en cualquier fila de Ajustes → Atajos y pulsa tu tecla o acorde Mod/Alt/Shift.',
        'Resolución automática: Asignar una tecla en uso limpia automáticamente la asignación anterior y resalta el cambio sin choques.',
        'Desasignar y restablecer: Limpia una tecla concreta o vuelve a los valores originales cuando quieras.',
      ],
      steps: [
        'Abre Ajustes → Atajos (o usa el botón de atajos superior y pasa a Ajustes → Atajos).',
        'Elige la acción que deseas cambiar y pulsa la nueva combinación.',
        'Pulsa ? en el lienzo para confirmar la nueva tecla en la hoja de referencia.',
      ],
      tip: 'Las teclas estructurales del lienzo (Space desplazamiento, Shift proporción, Enter confirmar, Escape cancelar, Supr limpiar) permanecen reservadas.',
    },
  ],
  workflows3d: [
    {
      heading: '2D Clásico principal y cambio 2D / 3D en barra superior',
      location: 'Selector superior (2D / 3D) · Subvistas (Caras 2D / Vista 3D) · Panel Lienzos',
      body: 'PXLB Studio conserva el editor 2D clásico de sprites, tilesets y tilemaps como flujo principal y añade un espacio volumétrico de Seis Caras Pixel-a-3D dentro del mismo ProjectDocument.',
      items: [
        'Bandera de entorno: El cambio 2D ↔ 3D y la exportación .glb se muestran cuando NEXT_PUBLIC_PXLB_3D_ENABLED está activo y permanecen ocultos en compilaciones 2D puras.',
        'Entrada 2D no destructiva: Al pasar a 3D puedes copiar tu vista frontal 2D clásica (hasta 256px por eje) en la cara Frontal (+Z) manteniendo tus capas 2D intactas.',
        'Dimensiones y minimapa en cruz: Ajusta Ancho × Alto × Profundidad hasta 256px y navega por las 6 caras (+Z, -Z, +X, -X, +Y, -Y) desde el Panel Lienzos.',
      ],
      steps: [
        'Dibuja tu sprite frontal base en la vista 2D clásica.',
        'Pulsa 3D en el selector superior y confirma copiar la cara Frontal (+Z) al modo Volumétrico de Seis Caras.',
        'Alterna entre Caras 2D (para pintar vistas ortográficas) y Vista 3D (para orbitar los vóxeles).',
      ],
      tip: 'Al volver a 2D tus datos volumétricos de seis caras siguen guardados en `.pxlb.json` sin afectar la composición 2D clásica.',
    },
    {
      heading: 'Seis caras ortográficas, procedencia, papel cebolla cruzado y espejo',
      location: 'Barra de 6 caras · Panel Lienzos volumétricos · Ventana Papel cebolla',
      body: 'Esculpe proporciones 3D exactas en seis ejes ortográficos con estado de procedencia, espejo de caras opuestas y guías exclusivas de edición.',
      items: [
        'Procedencia y control por cara: Cada cara indica Dibujada, Auto-espejada o Vacía; activa Visible, Espejo, Materializar (convertir a píxeles editables) o Limpiar.',
        'Papel cebolla cruzado y guías de alineación: Proyecta siluetas translúcidas de caras adyacentes u opuestas (Apagado, Adyacentes, Opuesta, Todas) con opacidad ajustable y guías de borde que nunca se exportan.',
        'Simetría y capa translúcida: Activa Espejar caras opuestas faltantes y Conservar translúcido para mantener vóxeles semitransparentes.',
      ],
      steps: [
        'Pinta el frente en Frontal (+Z) y selecciona Derecha (+X) o Arriba (+Y) en la barra de seis caras.',
        'Activa Papel cebolla con el ajuste Adyacentes o Todas para alinear alturas y profundidades con precisión.',
        'Pulsa Materializar sobre una cara auto-espejada cuando necesites detalles asimétricos.',
      ],
      tip: 'El papel cebolla cruzado y las guías de alineación son ayudas visuales exclusivas del editor y nunca entran en la reconstrucción ni en el archivo `.glb`.',
    },
    {
      heading: 'Algoritmos de reconstrucción, sincronización explícita y exportación GLB',
      location: 'Controles laterales 3D · Barra del visor 3D · Estudio de exportación → Modelo 3D (.glb)',
      body: 'Reconstruye mallas greedy-meshed con Visual Hull o Tallar y rellenar, controla la sincronización explícitamente, inspecciona en 360° y exporta .glb binario.',
      items: [
        'Algoritmos y relleno interior: Elige Visual Hull o Tallar y rellenar (Carve & Fill) junto con relleno Hueco, Sólido o Carcasa (grosor configurable).',
        'Prioridad de color: Resuelve cruces entre caras con Superficie más cercana, Promedio visible, Prioridad de eje o Prioridad frontal.',
        'Sincronización explícita Reconstruir 3D: Revisa el estado (Vacío, Sincronizado, 2D pendiente, 3D adelantado, Divergente) y pulsa Reconstruir 3D para regenerar los vóxeles desde las caras 2D.',
        'Inspección 360° y exportación .glb: Orbita, usa los ángulos Derecha/Izquierda/Abajo, Rotar 90°, alterna Ejes/Modelo y exporta .glb desde Exportar → Modelo 3D (.glb) o en el ZIP Game-Ready.',
      ],
      steps: [
        'Elige algoritmo, relleno interior y regla de prioridad de color en los controles 3D.',
        'Pulsa Reconstruir 3D cuando el indicador muestre «2D pendiente».',
        'Inspecciona en 360° y descarga el .glb para Godot, Unity o Blender desde Exportar o el ZIP Game-Ready.',
      ],
      tip: 'Pinta al menos una cara ortográfica con píxeles opacos y ejecuta Reconstruir 3D antes de exportar un archivo .glb.',
    },
  ],
}
