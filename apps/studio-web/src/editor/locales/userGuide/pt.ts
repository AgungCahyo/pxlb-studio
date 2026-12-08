import type { UserGuideLocalizedContent } from './types'

export const USER_GUIDE_PT: UserGuideLocalizedContent = {
  tools: [
    {
      heading: 'Barra deslizante esquerda, Ferramenta rápida e Motor de pincel',
      location: 'Ferramentas da barra superior · Barra deslizante esquerda · Barra de ações contextuais (acima da tela)',
      body: 'Combine os controles diretos de Tamanho/Opacidade na barra esquerda com modos especializados na barra contextual para traços nítidos, dithering, mistura aquarela ou carimbos de pixel.',
      items: [
        'Controles de Tamanho e Opacidade: O tamanho do pincel varia de 1–32px (toque no indicador px para favoritos de tamanho ou deslize horizontalmente / clique no ícone de grade para o painel completo 1–32px). A opacidade vai de 0–100%; definir 0% transforma o Pincel em uma borracha não destrutiva.',
        'Ferramenta rápida dos controles: O botão circular entre Tamanho e Opacidade ativa sua ferramenta rápida configurada (Conta-gotas por padrão). Toque para alternar ou pressione e segure (>180 ms) para uma troca momentânea que retorna ao soltar.',
        '9 Modos de Pincel: Quadrado, Redondo, Dither (padrões Bayer 4×4, Diagonal, Listras H, Listras V, Ruído), Spray, Spray com Opacidade, Mistura aleatória (Jumble), Contorno (preenchimento livre estilo laço), Desfoque (radial 3×3, também compatível com a Borracha) e Personalizado (carimbo de pixels capturado de uma seleção com espaçamento Alinhado ou Contínuo).',
        'Refinamentos de traço: Ative Pixel-Perfect em pincéis de 1px para evitar cantos em L acidentais, ajuste o Estabilizador para curvas suaves ou ative o modo Aquarela para mesclar traços sobrepostos sem excessos.',
      ],
      steps: [
        'Selecione Pincel (B) na barra superior e escolha um tamanho base na barra deslizante esquerda ou no painel de tamanhos.',
        'Ative Pixel-Perfect na barra de ações contextuais ao desenhar line art nítida de 1px.',
        'Para sombrear rapidamente com texturas, mude o modo do pincel para Dither e escolha Bayer 4×4 ou Diagonal.',
        'Para carimbar um detalhe reutilizável de sprite, selecione os pixels com Seleção (S), salve um Pincel personalizado em Objetos/Pincéis predefinidos e pinte em Personalizado → Alinhado ou Contínuo.',
      ],
      tip: 'Segure por >180 ms a Ferramenta rápida entre os controles deslizantes para capturar uma cor com o Conta-gotas ou apagar um pixel fora do lugar, depois solte para voltar imediatamente à ferramenta anterior.',
    },
    {
      heading: 'Linhas, Curvas, Polilinhas, Formas e Balde de preenchimento',
      location: 'Barra superior (Linha, Forma, Preenchimento) · Barra contextual · Modificadores de forma na barra esquerda',
      body: 'Construa sprites geométricos, tiles isométricos e preenchimentos sombreados com precisão usando encaixe angular, alças de curva editáveis e baldes com gradiente.',
      items: [
        'Modos Linha e Curva: Linhas retas com encaixe isométrico Ângulo perfeito opcional (0°, 26.565° isométrico 2:1, 45°, 63.435° 1:2 e 90°), modo Curva de Bézier com 2 alças ao vivo (toque duplo com um ponto para fechar cedo uma reta ou curva simples) e Anti-Aliasing automático opcional.',
        'Encadeamento de Polilinha: Ative Segurar Forma rápida em Configurações → Entrada e ferramentas e faça uma breve pausa ao final de uma Linha para encadear segmentos; pressione Enter / Concluir para confirmar ou Escape para cancelar.',
        'Ferramenta Forma: Desenhe Retângulos preenchidos ou vazados, Retângulos arredondados (Raio do canto), Elipses/Círculos ou Polígonos (3+ lados). Segure Shift (ou ative 1:1) para quadrados/círculos perfeitos, alterne entre arrastar pelo Canto ou Centro e segure Alt ou use Mover/Girar na barra esquerda durante o arrasto.',
        'Balde de preenchimento e Gradientes: Alterne entre Sólido ou Gradiente Linear/Radial (arraste o vetor de direção com encaixe opcional de 45° e dithering Bayer 4×4 / Ruído / Listras H), Contíguo vs Global, conexão diagonal pelos cantos, Tolerância (0–64) e amostragem da camada Atual ou Visíveis.',
      ],
      steps: [
        'Escolha Linha (L) e ative Ângulo perfeito na barra de ações contextuais para traçar bordas isométricas 2:1 limpas.',
        'Mude para Forma (R), escolha Polígono com 6 lados no modo Preenchido, depois segure Alt (ou toque em Girar na barra esquerda) ao arrastar para alinhar o hexágono.',
        'Selecione Balde (G), mude para Gradiente linear com dither Bayer 4×4 e arraste na diagonal sobre um céu ou piso para criar uma transição instantânea.',
      ],
      tip: 'Você também pode arrastar a amostra de cor principal ou anterior diretamente da barra superior para qualquer área da tela para aplicar preenchimento imediato.',
    },
    {
      heading: 'Seleções, Transformação livre, RotSprite e Liquefazer',
      location: 'Barra superior (Seleção S, Mover M, Liquefazer) · Barra de opções da seleção · Atalho Mod+T',
      body: 'Isole regiões com máscaras booleanas, transforme pixels com rotação própria para pixel art, molde silhuetas ou transfira recortes entre projetos.',
      items: [
        '5 Tipos de Seleção e 5 Modos Booleanos: Escolha Caixa, Elipse, Laço livre, Polígono (clique nos vértices, clique duplo ou Aplicar para fechar) ou Varinha mágica (Contígua/Global, Tolerância 0–64, Camada atual/Todas). Combine com Substituir, Adicionar, Subtrair, Interseção ou XOR e ajuste a opacidade do contorno animado.',
        'Transformar (Mod+T): Arraste bordas/cantos para Mover, Redimensionar ou Inclinar; arraste cantos no modo Perspectiva de 4 cantos; ative a suavização pixel-art RotSprite; mova 1px com o D-pad na tela; Inverta H/V; ou alinhe.',
        'Área de transferência entre obras: Copie (Mod+C) ou Recorte (Mod+X) seleções e Cole (Mod+V) no mesmo documento ou entre obras da Galeria; ative "Colar nas coordenadas originais" em Configurações → Entrada e ferramentas ao alinhar quadros ou camadas.',
        'Ferramenta Liquefazer: Deforme silhuetas organicamente nos modos Empurrar, Expandir ou Encolher antes de refinar os pixels.',
      ],
      steps: [
        'Escolha Seleção (S), coloque a Varinha mágica no modo Substituir, toque no fundo vazio ou sólido e clique em Inverter na barra de opções para isolar o personagem.',
        'Pressione Mod+T para entrar em Transformação livre, ative RotSprite na barra de opções e arraste a alça de rotação para ângulos mais limpos do que nearest-neighbor puro.',
        'Pressione Enter para confirmar ou Escape para cancelar sem degradar os pixels.',
      ],
      tip: 'Ative "Colar nas coordenadas originais" em Configurações → Entrada e ferramentas ao copiar acessórios ou membros entre quadros ou camadas.',
    },
    {
      heading: 'Central Mais ferramentas, Ajustes, Efeitos e Guias visuais',
      location: 'Barra superior → Ferramentas adicionais (⋯) · Gerenciador de painéis do espaço de trabalho',
      body: 'Acesse efeitos em tempo real não destrutivos, ajustes de cor, grades, simetria, carimbo de texto e utilitários de cel organizados em quatro grupos dentro de Ferramentas adicionais.',
      items: [
        'Projeto e Tela: Propriedades do projeto (tamanho da tela + conversão Indexed8/RGBA8), Redimensionar tela (L/A, Origem X/Y, alinhamento de 9 âncoras, opção Reescalar, Bloquear proporção) e Guias e grades (limite de zoom da grade de pixels, grades Retangular, Isométrica e Perspectiva de até 3 pontos com prioridade de encaixe).',
        'Cor e Ajustes: Ajustar cor (matiz/saturação/luminosidade), Níveis (histograma RGB/R/G/B/A), Substituir cor, Assistente de cor (análise de sombra/luz com deslocamento de matiz) e Remapear cor.',
        'Efeitos e Acabamento: Contorno FX (4 ou 8 direções, Interno/Externo, Cores ignoradas), Ferramenta Texto (fontes pixel integradas ou importação personalizada com posicionamento sincronizado ao zoom e limite de AA), Anti-Aliasing automático, Pós-processamento não destrutivo (CRT, Vinheta, Bloom, Pixel redondo) e Modificadores (Multiplicador de velocidade + Bake).',
        'Predefinições, Espaços e Cel: Pincéis/Objetos personalizados, Tileset Workspace & Tilemap Workspace (pelo seletor de modo superior), Handy Joystick, Contorno rápido, Substituição rápida de cor (Anterior → Ativa), Inverter cel H/V, Girar cel 90°, Limpar cel, além de Painel de Simetria, modo Ladrilho 3×3, Painel de Referência e Prévia flutuante.',
      ],
      steps: [
        'Abra Ferramentas adicionais → Guias e grades, configure uma grade Isométrica 2:1 ou Perspectiva de 2 pontos e ative Ladrilho 3×3 nos Painéis do espaço de trabalho ao pintar texturas contínuas.',
        'Abra Ferramentas adicionais → Contorno FX, selecione Externo com cantos de 4 direções e confira a borda nítida antes de aplicar.',
        'Abra Pós-processamento para testar linhas CRT, Bloom ou Vinheta ao vivo sobre sua animação sem alterar os pixels dos cels.',
      ],
      tip: 'Redimensionar tela é permanente após confirmar — salve na Galeria ou exporte uma cópia .pxlb antes de reduzir o tamanho da tela.',
    },
  ],
  gestures: [
    {
      heading: 'Navegação por toque e atalhos multitoque',
      location: 'Configurações → Entrada e ferramentas → Gestos e caneta',
      body: 'Navegue com fluidez em telas ampliadas usando gestos multitoque e ajustando os limites ideais para tablet, trackpad ou telas sensíveis ao toque.',
      items: [
        'Mover, Pinça e Girar: Arrastar com dois dedos move a tela enquanto a pinça amplia entre 0.5× e 24×. Ative Ajuste rápido por pinça para enquadrar toda a tela e habilite Rotação com dois dedos ao esboçar em ângulo.',
        'Desfazer / Refazer multitoque: Toque com dois dedos para Desfazer e três dedos para Refazer; segurar após o toque percorre o histórico continuamente.',
        'Deslizar com três dedos e Navegação por quadros: Associe o deslize horizontal de três dedos a Tamanho e Opacidade, percorrer Quadros ou Desligado. Ative Navegação por deslize para mudar de quadro rapidamente.',
        'Modo Sem Interface com quatro dedos: Toque com quatro dedos (ou pressione Tab no teclado) para ocultar toda a interface; repita o gesto ou clique no aviso de restauração.',
      ],
      steps: [
        'Abra Configurações → Entrada e ferramentas → Gestos e caneta e ative Ajuste rápido por pinça e Desfazer com 2 dedos / Refazer com 3 dedos.',
        'Defina Deslizar com três dedos como "Tamanho e Opacidade" para ajustar o pincel sem alcançar a barra lateral esquerda.',
        'Ative o Modo Sem Interface com quatro dedos ao trabalhar em tela cheia em tablets menores.',
      ],
      tip: 'Se você apoia a palma perto da borda do tablet, ative os modos Somente caneta (ou desative Desenho por toque) para que os dedos apenas movam/ampliem enquanto a caneta pinta.',
    },
    {
      heading: 'Pressão da caneta, Aperto do lápis e Toque duplo',
      location: 'Configurações → Entrada e ferramentas → Pressão e área de transferência / Gestos e caneta',
      body: 'Configure a dinâmica de pressão da Apple Pencil / mesa digitalizadora e os comandos físicos no corpo da caneta para sombrear e trocar ferramentas rapidamente.',
      items: [
        'Mapeamento de pressão: Vincule a pressão da caneta separadamente ao Tamanho do pincel e à Densidade de dithering por pressão (variando dinamicamente a densidade do padrão Bayer conforme a força).',
        'Curvas de pressão: Escolha Linear, Suave, Firme ou Gama personalizada (0.30–3.00) com resposta em tempo real.',
        'Ações do corpo e Toque longo: Associe Pencil Squeeze à Personalização de ferramenta ou Paleta de cores, defina Toque duplo para Borracha, Conta-gotas, Grade ou Desfazer e habilite Conta-gotas por toque longo além de Seleção rápida de camada / Mover apenas com caneta.',
      ],
      steps: [
        'Abra Configurações → Entrada e ferramentas e ative Pressão → Tamanho ou Dithering por pressão de acordo com seu estilo de pintura.',
        'Defina a Curva de pressão como Firme (ou eleve a Gama personalizada acima de 1.2) para maior controle em traços finos de 1px–4px.',
        'Associe Toque duplo e Toque longo ao Conta-gotas para transições de cor ultrarrápidas durante o sombreamento.',
      ],
      tip: 'A Densidade de dithering por pressão rende melhor com o Pincel no modo Dither: pressão leve espalha pixels esparsos, enquanto pressão firme preenche padrões densos.',
    },
    {
      heading: 'Painel de gestos, Handy Joystick e ergonomia para canhotos',
      location: 'Gerenciador de painéis · Ferramentas adicionais → Handy Joystick · Configurações → Entrada e ferramentas / Espaço de trabalho',
      body: 'Mantenha modificadores frequentes, desfazer/refazer e 6 atalhos personalizados sempre sob sua mão não dominante.',
      items: [
        'Painel de gestos acoplável: Traz botões táteis práticos para Desfazer, Refazer, alternar ferramenta/cor e redefinir visualização no dock inferior.',
        'Handy Joystick (6 posições): Abra Ferramentas adicionais → Handy Joystick e configure 6 direções em Configurações → Entrada e ferramentas para acionamento rápido com o polegar; ative "Redefinir após ação" para retornar ao centro.',
        'Espaço de trabalho para canhotos: Ative o Modo canhoto em Configurações → Espaço de trabalho para espelhar as barras laterais do estúdio.',
      ],
      steps: [
        'Abra Configurações → Entrada e ferramentas e associe suas 6 ações mais usadas (por exemplo Conta-gotas, Grade de pixels, Inverter H, Próximo quadro, Simetria, Ajustar visualização) às posições do Handy Joystick.',
        'Ative o Handy Joystick em Ferramentas adicionais e arraste ou dê um toque rápido na direção desejada sempre que precisar da ação durante o traço.',
        'Em tablets sem teclado, exiba o Painel de gestos pelos Painéis do espaço de trabalho para manter Desfazer/Refazer ao alcance do polegar.',
      ],
      tip: 'Combine o Painel de gestos com o botão Ferramenta rápida da barra esquerda para que sua mão dominante nunca saia da tela durante os retoques.',
    },
  ],
  timeline: [
    {
      heading: '5 Tipos de camada, Máscaras, Modos de mesclagem e Camada FX',
      location: 'Painel Linha do tempo (coluna Camadas e menu Camada)',
      body: 'Estruture sprites complexos e cenários usando cinco tipos especializados de camada, efeitos não destrutivos e composição individual por camada.',
      items: [
        '5 Tipos de camada: Camadas de pixel Regulares, Grupos hierárquicos recolhíveis (com Máscara de grupo opcional), Camadas de Referência (importe imagem/GIF de apoio com escala/posição, Redefinir 1:1, Recortar e Rasterizar), Camadas Tilemap e camadas procedurais Magic.',
        'Propriedades e Máscaras: 16 Modos de mesclagem, Opacidade por camada, Bloqueio alfa (pinte somente sobre pixels opacos existentes), Máscaras de corte (Cropping), Máscaras de recorte (Clipping), Etiquetas de cor, Visibilidade/Bloqueio e Mesclar abaixo / Mesclar grupo.',
        'Efeitos de camada não destrutivos (FX): Empilhe Sobreposição de cor, Contorno, Anti-Aliasing e Sobreposição de padrão em tempo real por camada e só execute Rasterizar FX quando quiser fixar os pixels.',
        'Modos do espaço de trabalho: Acople a Linha do tempo embaixo, à esquerda ou à direita; ative Linha do tempo expandida para animações longas ou Modo somente camadas para miniaturas maiores em ilustrações estáticas; ative Piscar camada ativa para destacar rapidamente sua seleção.',
      ],
      steps: [
        'Adicione uma camada de Referência pelo menu da Linha do tempo para redesenhar um esboço ou GIF, ajuste escala/opacidade e desenhe em uma camada Regular acima dela.',
        'Agrupe suas camadas de sombra do personagem em um Grupo e aplique Camada FX → Contorno no grupo ou camada para manter uma borda intacta em cada ajuste.',
        'Ative o Bloqueio alfa na camada de cor base para pintar sombras apenas dentro dos pixels existentes sem borrar para fora.',
      ],
      tip: 'A camada base permanece sempre na base da pilha e não pode ser excluída, bloqueada por alfa nem mesclada abaixo — crie camadas acima dela para áreas transparentes.',
    },
    {
      heading: 'Camadas Magic (Animação e movimento procedural)',
      location: 'Painel Linha do tempo → Adicionar camada Magic · Configurações Magic',
      body: 'Anime ondas na água, bandeiras, fundos com paralaxe ou ciclos de cor de forma procedural sobre uma arte estática.',
      items: [
        'Efeitos procedurais: Configure rolagem Paralaxe, Inclinação senoidal, distorção de Onda e Tween de cor ou movimento entre quadros com 7 curvas de suavização (easing) integradas.',
        'Quadro de origem único: Pinte o desenho base no Quadro 1 da camada Magic — o PXLB calcula dinamicamente todos os quadros seguintes a partir dessa origem.',
        'Converter e Combinar: Mantenha camadas Magic ativas durante a reprodução e exportação ou rasterize para quadros comuns quando precisar editar pixels quadro a quadro.',
      ],
      steps: [
        'Adicione uma camada Magic na Linha do tempo e selecione o Quadro 1 para pintar uma capa, superfície de água ou tile em movimento.',
        'Abra as configurações da camada Magic, escolha um modo de efeito (como Onda ou Paralaxe) e uma das 7 opções de Easing.',
        'Pressione P para reproduzir e ajuste amplitude e velocidade ao vivo.',
      ],
      tip: 'Lembre-se de voltar para o Quadro 1 sempre que editar os pixels pintados de uma camada Magic; os quadros 2+ exibem o resultado procedural ao vivo.',
    },
    {
      heading: 'Quadros, Tags de quadros, Z-Index do cel e Onion Skinning',
      location: 'Painel Linha do tempo · Janela Onion Skin · Controle de velocidade da animação',
      body: 'Controle exatamente o ritmo de animações para jogos, segmentos em loop, partes vinculadas e referências translúcidas entre quadros.',
      items: [
        'Quadros e Tempo: Adicione, duplique, recorte/copie/cole, reordene ou exclua quadros; defina o FPS do projeto ou durações individuais em milissegundos; organize sequências em Tags coloridas com reprodução Avançar, Reverter ou Ping-Pong e número personalizado de repetições.',
        'Ferramentas de Cel: Vincule cels (e ative Auto-vincular ao duplicar quadro) para que cenários ou membros compartilhados atualizem juntos em vários quadros; Desvincule para variar; ajuste a Opacidade do cel; defina Z-Index personalizado do cel (emblema "z") para mudar a profundidade por quadro sem duplicar camadas; Desloque cels (Trocar ou Espaço) ou adicione Dados personalizados do cel.',
        'Onion Skinning: Abra o popover Onion Skin na Linha do tempo (ou Configurações → Espaço de trabalho) para ajustar quadros anteriores/seguintes, curva de opacidade, espaçamento, cores de antes/depois e visibilidade contínua no fechamento do loop.',
      ],
      steps: [
        'Crie 4–8 quadros para um ciclo de caminhada ou repouso e clique na barra de Tags de quadros para criar tags como "Idle" (Ping-Pong) e "Run" (Avançar).',
        'Abra o Onion Skin, ative 1–2 quadros anteriores com tonalidade azul/vermelha e ligue a quebra de loop para conectar suavemente o último quadro ao Quadro 1.',
        'Se o braço do personagem deve passar atrás do tronco no Quadro 3 e na frente no Quadro 6, altere o Z-Index personalizado daquele cel em vez de dividir a camada.',
      ],
      tip: 'Use Vírgula (,) e Ponto (.) para avançar e voltar um quadro por vez conferindo os arcos sob o Onion Skin, depois pressione P para ver a animação.',
    },
    {
      heading: 'Tileset Workspace e Tilemap Workspace',
      location: 'Seletor de modo da barra superior (2D → Tileset / Tilemap) · Painel Linha do tempo (camadas Tilemap)',
      body: 'Fatie ou pinte planilhas de tiles com colisões, tags, animações e regras de terreno de 4 bordas no Tileset Workspace, componha mapas em chunks multicamadas no Tilemap Workspace e exporte PNG, Tiled .tmj/.tsx ou pacotes Game-Ready ZIP.',
      items: [
        'Tileset Workspace: crie tilesets a partir de folhas PNG importadas, grades vazias ou arte 2D clássica; fatie com Tamanho do tile, Deslocamento X/Y, Espaçamento X/Y, Pular vazios e Cor-chave; edite nomes, caixas de colisão (Nenhuma/Completa/Personalizada), tags e propriedades personalizadas, regras de Terreno 4 bordas (máscaras N/L/S/O) e animações multi-quadro; reordene, duplique ou limpe tiles sem uso.',
        'Tilemap Workspace (9 ferramentas): pinte camadas em chunks 16×16 usando Pincel, Pincel Terreno 4 bordas, Borracha, Retângulo, Preencher, Conta-gotas, Selecionar, Mover e Pan; aplique Inverter H, Inverter V e Girar 90°; ative prévia animada e grade ao vivo; redimensione a grade do mapa.',
        'Migração legada e interoperabilidade: camadas Tilemap antigas da Linha do tempo continuam legíveis e migram automaticamente para o modelo unificado; exporte mapas PNG, PXLB JSON, Tiled .tmj/.tsx ou o Game-Ready Asset Package (.zip).',
      ],
      steps: [
        'Mude o seletor superior para Tileset para importar ou fatiar uma planilha (tamanho, deslocamento/espaçamento, cor-chave, colisões, regras de terreno e animações).',
        'Alterne para Tilemap para pintar tijolos, água e terreno automático de 4 bordas em camadas com chunks usando Inverter H/V e Girar 90°.',
        'Use Retângulo, Balde e Selecionar/Mover para editar áreas grandes e visualize os tiles animados ao vivo na tela.',
        'Abra Export Studio → Backup / Projeto (ou as ações de exportação Tilemap) para baixar PNG, Tiled .tmj/.tsx ou um pacote Game-Ready ZIP completo.',
      ],
      tip: 'Configure máscaras Norte/Leste/Sul/Oeste consistentes no Tileset Workspace para que o Pincel Terreno 4 bordas conecte bordas e cantos automaticamente.',
    },
  ],
  palette: [
    {
      heading: 'Modos de cor Indexed8 vs RGBA8 e Recoloração ao vivo',
      location: 'Janela Novo documento · Ferramentas adicionais → Propriedades do projeto',
      body: 'Escolha entre sprites autênticos indexados de 256 cores com troca instantânea de paleta e pintura livre em RGBA de 32 bits + alfa.',
      items: [
        'Modo Indexed8 (até 255 cores + Índice transparente 0): Armazena o índice da paleta em cada pixel. Editar uma amostra na paleta recolorirá na hora todos os pixels correspondentes em toda a obra.',
        'Modo RGBA8: Armazena cores completas de 32 bits RGBA por pixel sem limite de tons ou gradientes; ideal para ilustrações livres e pós-processamento.',
        'Conversão não destrutiva: Converta um projeto entre Indexed8 e RGBA8 a qualquer momento em Propriedades do projeto.',
      ],
      steps: [
        'Escolha Indexed8 ou RGBA8 na janela Novo documento (ou mude depois via Ferramentas adicionais → Propriedades do projeto).',
        'No modo Indexed8, selecione uma amostra, altere sua cor no Seletor de cores e veja todos os quadros atualizarem juntos — perfeito para skins alternativas ou cores de equipe.',
      ],
      tip: 'Se a paleta estiver cheia (máximo de 256 cores em Indexed8), converta para RGBA8 em Propriedades do projeto ou faça Redução de paleta antes de importar mais amostras.',
    },
    {
      heading: 'Seletores de cor, Preencher arrastando e Rampas de sombreamento',
      location: 'Amostras da barra superior (Seletor de cores) · Painel de Paleta acoplado',
      body: 'Amostre, misture e sombreie pixel art com eficiência usando vários modelos de cor, arraste de amostras para preencher e gerador automático de rampas.',
      items: [
        'Modos do Seletor de cores: Alterne entre Roda de cores, controles HSV, HSL, RGB, entrada Hex exata, Histórico recente e indicador da cor mais próxima na paleta.',
        'Arrastar amostra para preencher: Arraste a cor Ativa ou Anterior da barra superior (ou da paleta) diretamente sobre a tela para preencher a região alvo.',
        'Modos de sombreamento e Gerador de gradiente: Na seção Sombreamento do Painel de Paleta, defina o pincel como Desligado, Clarear ou Escurecer ao longo da rampa ativa, ou gere gradientes RGB/HSV (Interno/Externo) entre duas cores.',
        'Disposição Compacta vs Livre e Trava de paleta: Organize amostras bem juntas na grade Compacta ou separe grupos temáticos em uma grade fixa no modo Livre, e bloqueie a paleta para evitar edições acidentais.',
      ],
      steps: [
        'Escolha uma cor de sombra e outra de luz no Painel de Paleta e execute o Gerador de gradiente (o modo HSV cria rampas com deslocamento de matiz bem natural).',
        'Mude o Modo de sombreamento para Escurecer no Pincel para aplicar sombras seguindo sua rampa sem trocar de amostra manualmente.',
        'Mude o layout da paleta para Livre (Anywhere) para organizar grupos como Pele, Armadura e Folhagem e ative a Trava de paleta ao finalizar.',
      ],
      tip: 'No Seletor de cores ou em Ferramentas adicionais → Assistente de cor, gere luzes e sombras variando a matiz em vez de misturar apenas branco ou preto puros.',
    },
    {
      heading: 'Importação do Lospec, Extração de paleta, Ordenação e Redução',
      location: 'Menu do Painel de Paleta · Predefinições de Novo documento · Ações Exportar/Importar',
      body: 'Traga paletas da comunidade pelo slug, extraia cores de imagens ou camadas existentes e reduza o número de tons por agrupamento automático.',
      items: [
        'Busca direta no Lospec: Digite qualquer slug de paleta do Lospec no Painel de Paleta ou em Novo documento para baixar e aplicar a rampa exata.',
        'Importação e Extração: Importe paletas de .hex, .gpl (GIMP), .pal (JASC), .px, .aseprite, imagens PNG/JPG, da Obra atual ou apenas da Seleção ativa.',
        'Ordenar, Reduzir e Limpar: Ordene amostras por 8 atributos (Matiz, Saturação, Brilho/Luminância, Vermelho, Verde, Azul, Alfa, Uso), quantize paletas grandes com o controle Redução, execute Remover não usadas e exporte para .hex, .gpl, .pal ou PNG da Paleta.',
      ],
      steps: [
        'Abra o menu do Painel de Paleta, escolha Importar do Lospec e digite um slug como "endesga-32" ou "resurrect-64".',
        'Ou abra uma imagem PNG de referência, escolha Extrair → Da seleção, depois execute Remover não usadas e Ordenar por Matiz + Luminância.',
      ],
      tip: 'Combine Remapear cor (em Ferramentas adicionais) com uma paleta importada do Lospec para recolorir automaticamente um sprite RGBA inteiro para uma paleta retrô.',
    },
  ],
  export: [
    {
      heading: 'Imagens estáticas e Sprite Sheets (com metadados para Game Engines)',
      location: 'Barra superior → Export Studio (abas Imagem e Sprite Sheet)',
      body: 'Gere exportações nearest-neighbor perfeitas em escala inteira e sprite sheets estruturados prontos para PXLB, Aseprite, Unity ou Godot.',
      items: [
        'Aba Imagem: Exporte PNG, PNG indexado PLTE (PNG indexado real quando em modo Indexed), BMP ou JPEG na escala 1×–16×. Use Aparar bordas transparentes, Somente seleção, Exportar somente camada ativa PNG, Todos os quadros como ZIP ou Marca d’água personalizada.',
        'Aba Sprite Sheet: Escolha faixa Horizontal, Vertical, Grade fixa ou atlas Packed compacto com margem externa, espaçamento interno, escala 1×–8× e metadados JSON para PXLB, Aseprite, Unity ou Godot.',
        'Fatiador de importação de Sprite Sheet: Importe uma sprite sheet PNG externa configurando células de 4–256px para dividir os quadros direto em uma nova animação PXLB.',
      ],
      steps: [
        'Abra Export Studio → Imagem para salvar um PNG nítido em 4× ou 8×, ativando Aparar para remover folgas transparentes.',
        'Vá para a aba Sprite Sheet, escolha Packed ou Grade com 1–2px de margem para evitar sangramento de textura, selecione JSON do Unity ou Godot e baixe PNG + JSON.',
      ],
      tip: 'Use PNG indexado PLTE quando precisar seguir pipelines retrô rigorosos ou gerar arquivos menores mantendo os índices exatos da paleta.',
    },
    {
      heading: 'Animações, Intervalos de Tags e Gravação Timelapse (.pxtl)',
      location: 'Export Studio (abas Animação e Timelapse) · Configurações → Armazenamento e backups',
      body: 'Compartilhe sprites animados em loop ou vídeos de processo gravados automaticamente pincelada por pincelada.',
      items: [
        'Aba Animação: Exporte GIF em loop (GIF89a), APNG de 32 bits sem perda ou vídeo MOV sem perda em escala 1×–8×; limite a exportação a um intervalo ou Tag de quadros e substitua a direção (Avançar, Reverter, Ping-Pong).',
        'Gravação Timelapse (.pxtl): Grava seus traços continuamente em segundo plano quando ativada em Configurações → Armazenamento e backups.',
        'Exportação de Timelapse: Renderize sessões .pxtl para MOV, APNG ou GIF a 24fps com velocidade e escala inteira configuráveis, ou exporte/importe o arquivo bruto .pxtl.',
      ],
      steps: [
        'Abra Export Studio → Animação, escolha GIF ou APNG, selecione uma Tag de quadro (como "Run") e escala 4× para preservar pixels nítidos nas redes sociais.',
        'Abra a aba Timelapse ao concluir sua arte, ajuste o multiplicador de velocidade e exporte MOV/GIF junto do arquivo .pxtl.',
      ],
      tip: 'O formato APNG preserva semitransparência alfa completa de 8 bits sem o serrilhado de 1 bit nem o limite de 256 cores por quadro do GIF.',
    },
    {
      heading: 'Game-Ready ZIP, Arquivos de projeto, Intercâmbio e Auto-Backup / Google Drive',
      location: 'Export Studio → Backup / Projeto · Salvar na barra superior · Galeria · Configurações → Armazenamento e backups',
      body: 'Entregue pacotes ZIP prontos para motores de jogo, troque formatos em camadas com editores desktop e proteja sua produção com recuperação automática local e no Google Drive.',
      items: [
        'Game-Ready Asset Package (.zip): exportação em um clique reunindo manifesto export.json, spritesheet PNG + JSON, paleta .hex, folhas PNG de tilesets + Tiled .tsx, mapas Tiled .tmj e modelos 3D .glb (quando houver voxels) em pastas relativas organizadas.',
        'Projeto PXLB (.pxlb.json) e Galeria: todo Salvar grava na Galeria do navegador (Pastas, Estatísticas [i], Lixeira de 3 dias, links diretos). Exporte .pxlb.json para preservar camadas, cels, tags, tilemaps e dados 3D Six-Face.',
        'Intercâmbio Pixel Art: importe e exporte projetos binários .px, animações .aseprite / .ase (camadas, tags, paletas e chunks de tilemap) e arquivos .psd em camadas.',
        'Auto-Backup e Google Drive Sync: ative Salvamento automático e backups versionados em IndexedDB com restauração em um clique, ou conecte o Google Drive para sincronizar entre dispositivos com segurança contra conflitos.',
      ],
      steps: [
        'Clique regularmente em Salvar na barra superior para atualizar sua Galeria e registrar um ponto de backup automático.',
        'Abra Export Studio → Backup / Projeto e clique em Baixar Game-Ready ZIP para empacotar sprites, paletas, tilesets/tilemaps e modelos .glb opcionais.',
        'Para colaborar com outros editores pixel art, exporte .aseprite, .psd ou .px além de .pxlb.json, ou ative a sincronização com o Google Drive.',
      ],
      tip: 'Projetos apagados permanecem na Lixeira da Galeria por 3 dias antes da exclusão definitiva.',
    },
  ],
  themes: [
    {
      heading: 'Temas integrados, 12 Tokens de cor e Recursos personalizados',
      location: 'Configurações → Aparência → Tema e Ícones e fonte personalizados',
      body: 'Personalize em tempo real cada painel, realce chanfrado, fundo da tela, ícones e fonte de interface do PXLB Studio.',
      items: [
        'Predefinições e Editor ao vivo de 12 tokens: Escolha PXLB Dark, PXLB Classic Gray, Dark Citrus ou Personalizado para ajustar bg, viewport, panel, panelRaised, bevelHi, bevelLo, border, text, muted, accent, accentInk e focus com prévia imediata.',
        'Pacotes de ícones PNG personalizados: Substitua ícones individuais do HUD/ferramentas na grade pesquisável, envie pacotes PNG/ZIP ou verifique substituições ausentes sem sair das Configurações.',
        'Fonte de interface (.ttf): Carregue qualquer fonte TrueType (.ttf) diretamente (suporta Custom/font/ e diretórios legados Pixquare/themes/Custom/ em pacotes de tema).',
      ],
      steps: [
        'Abra Configurações → Aparência, selecione um tema base (como PXLB Dark) e ajuste accent, viewport e bevelHi até alcançar ótimo contraste.',
        'Role até Ícones e fonte personalizados para enviar uma fonte pixel .ttf ou trocar ícones PNG individuais da sua pasta local.',
      ],
      tip: 'Mantenha bom contraste entre panel, border, text e muted para que as linhas finas da Linha do tempo e contornos ativos fiquem bem visíveis.',
    },
    {
      heading: 'Baixador de Temas da comunidade e Completo vs Somente cores',
      location: 'Configurações → Aparência → Temas da comunidade',
      body: 'Navegue por temas selecionados pela comunidade online ou offline, importe pacotes .zip externos e troque o visual com segurança.',
      items: [
        'Catálogo e Importação .zip: Filtre Temas da comunidade por busca, veja os recursos incluídos (Cores, Ícones, Fonte) e o selo claro/escuro, ou clique em Importar .zip... para instalar arquivos locais.',
        'Aplicar vs Somente cores: Clique em Aplicar para instalar o pacote completo (cores + ícones + fonte da interface), ou escolha Somente cores para adotar a paleta mantendo seus ícones e fonte atuais.',
        'Gerenciar pacotes baixados: Alterne facilmente entre os temas Baixados ou Remova pacotes sem uso.',
      ],
      steps: [
        'Em Configurações → Aparência → Temas da comunidade, clique em Baixar em qualquer pacote da aba Catálogo.',
        'Mude para Baixados e clique em Aplicar (visual completo) ou Somente cores (para manter os ícones padrão do PXLB).',
      ],
      tip: 'Testando um pacote zip local? Clique direto em Importar .zip... — arquivos inválidos sem theme.json ou colors.json são recusados com segurança.',
    },
    {
      heading: 'Empacotar e enviar seu próprio tema (Pacote .zip)',
      location: 'Configurações → Aparência → Temas da comunidade → Empacotar e contribuir tema',
      body: 'Reúna suas cores ativas, ícones opcionais e fonte .ttf opcional em um arquivo <id>-theme.zip validado e pronto para compartilhar.',
      items: [
        'Formulário de manifesto e validação ao vivo: Preencha Nome do tema, Slug ID em kebab-case, Autor, Versão SemVer (ex.: 1.0.0) e Descrição, escolhendo se incluirá os Ícones e a Fonte carregados.',
        'Verificação automática de limite: O empacotador valida os metadados obrigatórios e garante que o arquivo fique dentro do limite de 8 MiB antes de exportar.',
        'Exportação, Salvamento local e Envio: Baixe <id>-theme.zip, Salve em Baixados para testar na hora, Copie o manifesto theme.json ou envie por support@pxlb.fun / https://pxlb.fun.',
      ],
      steps: [
        'Finalize os 12 tokens de cor e os ícones/fonte opcionais em Configurações → Aparência.',
        'Expanda "Empacotar e contribuir tema", preencha Nome do tema, slug ID válido, Autor e Versão (como 1.0.0) e confirme que o status indica Pronto.',
        'Clique em "Salvar em Baixados" para testar ao vivo e depois em "Baixar pacote .zip" para exportar <id>-theme.zip.',
      ],
      tip: 'Se o pacote passar de 8 MiB por PNGs pesados ou fontes grandes, desmarque recursos opcionais pesados ou otimize os ícones para PNGs 16×16 / 24×24.',
    },
  ],
  shortcuts: [
    {
      heading: 'Atalhos padrão de Ferramentas, Edição e Navegação',
      location: 'Tela · Referência de atalhos (?) · Configurações → Atalhos',
      body: 'Todas as ferramentas principais, comandos de edição, camadas e controles de reprodução seguem atalhos consistentes entre sistemas (Mod = Ctrl no Windows/Linux ou ⌘ no macOS).',
      items: [
        'Ferramentas: B (Pincel), E (Borracha), L (Linha), R (Forma), S (Seleção), G (Balde), I (Conta-gotas), M ou V (Mover), H (Mão / Panorâmica). Segure Space na tela para mover temporariamente a visualização.',
        'Edição e Seleção: Mod+Z (Desfazer), Mod+Y ou Ctrl/⌘+Shift+Z (Refazer), Mod+A (Selecionar tudo), Mod+C (Copiar), Mod+X (Recortar), Mod+V (Colar), Mod+T (Transformação livre), Delete/Backspace (Limpar seleção).',
        'Pincel e Visualização: [ / ] (Diminuir / Aumentar tamanho do pincel), Q (Menu de ação rápida), Tab (Modo Sem Interface), Mod+0 (Ajustar tela à janela), ? (Abrir referência de atalhos).',
        'Modificadores de Forma e Sobreposição: Shift (Restringir 1:1 / 45°), Alt (Girar na ferramenta Forma), Enter (Confirmar curva/polilinha/transformação), Escape (Cancelar sobreposição ou modal ativo).',
      ],
      steps: [
        'Pressione ? a qualquer momento na tela (ou clique em Atalhos de teclado neste guia) para abrir o resumo atualizado com suas teclas.',
        'Use Space + arrastar para deslizar pela arte ampliada e [ / ] para variar o tamanho do pincel sem sair do pixel.',
      ],
      tip: 'Space ativa a Panorâmica temporária — Reproduzir/Pausar a animação fica em P por padrão, não em Space.',
    },
    {
      heading: 'Atalhos de Camadas e Reprodução na Linha do tempo',
      location: 'Painel Linha do tempo · Configurações → Atalhos (categorias Camadas e Linha do tempo)',
      body: 'Percorra camadas e quadros rapidamente com teclas únicas da linha do tempo e modificadores Shift/Alt.',
      items: [
        'Camadas: Shift+N (Nova camada), Shift+D (Duplicar camada), Shift+M (Mesclar abaixo), Shift+V (Alternar visibilidade), Alt+↑ (Selecionar camada acima), Alt+↓ (Selecionar camada abaixo).',
        'Navegação e Reprodução: Vírgula , (Quadro anterior), Ponto . (Próximo quadro) e P (Reproduzir / Pausar animação).',
      ],
      steps: [
        'Segure Alt+Seta acima / Alt+Seta abaixo para alternar entre line art e sombreamento observando o piscar da camada ativa.',
        'Avance quadro a quadro com , e . para revisar os arcos de movimento e pressione P para conferir em tempo real.',
      ],
      tip: 'Quando houver uma sobreposição de ferramenta ativa (Transformação livre, Curva de Bézier ou Polilinha), Enter confirma e Escape cancela antes dos atalhos normais.',
    },
    {
      heading: 'Personalização de teclas e Resolução de conflitos',
      location: 'Configurações → Atalhos',
      body: 'Remapeie qualquer um dos 30 comandos personalizáveis para combinar com seus hábitos ou keypad externo.',
      items: [
        'Captura interativa: Clique em qualquer ação em Configurações → Atalhos e pressione a combinação desejada (tecla única ou combinações com Mod/Alt/Shift).',
        'Resolução automática de conflitos: Usar uma tecla já ocupada limpa o vínculo anterior e destaca a reatribuição para que duas ferramentas nunca disputem a mesma tecla.',
        'Limpar e Redefinir: Remova um atalho específico ou restaure o padrão do PXLB Studio quando quiser.',
      ],
      steps: [
        'Abra Configurações → Atalhos (ou clique em Atalhos de teclado no topo deste guia e entre em Configurações → Atalhos).',
        'Selecione a ação desejada (como Reproduzir/Pausar ou Conta-gotas) e pressione a nova combinação.',
        'Volte à tela e pressione ? para confirmar que o novo atalho aparece no resumo ao vivo.',
      ],
      tip: 'Teclas estruturais da tela (Space mover, Shift restringir, Enter confirmar, Escape cancelar, Delete limpar) permanecem reservadas para garantir navegação confiável.',
    },
  ],
  workflows3d: [
    {
      heading: '2D como fonte da verdade e Alternância 2D / Dividido / 3D',
      location: 'Seletor de visualização na barra superior (2D / Dividido / 3D) · Barra inferior 3D · Painel Inspetor 3D',
      body: 'O PXLB Studio sempre trata o documento 2D e sua linha do tempo como única fonte da verdade; o modo 3D opcional gera malhas volumétricas ao vivo sem alterar o 2D.',
      items: [
        'Flag de ambiente: A alternância 3D e a exportação .glb ficam disponíveis quando NEXT_PUBLIC_PXLB_3D_ENABLED está ativo e ocultas em builds puramente 2D.',
        'Vistas 2D, Dividido e 3D: Pinte pixels no modo Dividido para acompanhar geometria, chanfros e luz mudarem lado a lado, ou mude para 3D completo para girar 360° e reproduzir quadros.',
        'Perfis independentes de espaço de trabalho: Os modos 2D e 3D mantêm disposições próprias de painéis para que o Inspetor 3D nunca aperte sua área de desenho 2D.',
      ],
      steps: [
        'Desenhe seu sprite ou personagem sobre fundo transparente limpo (ou base sólida de papel) na vista 2D.',
        'Mude o seletor superior para Dividido, mantendo a edição 2D à esquerda e o modelo 3D iluminado à direita.',
        'Use a barra inferior 3D para alternar Wireframe, Redefinir câmera, Auto-rotação, Ocultar base (excluir fundo) ou Reproduzir quadros.',
      ],
      tip: 'A geração 3D nunca altera pixels 2D nem a composição `.pxlb` — é possível ligar e desligar o 3D mantendo total compatibilidade.',
    },
    {
      heading: 'Fluxo Objeto, 5 Geradores, Acabamentos e Chanfro Multi-Nível',
      location: 'Painel Inspetor 3D (Fluxo Objeto) · Geometria e bordas · Aparência',
      body: 'Converta objetos, ícones, insígnias e sprites arquitetônicos em modelos 3D com múltiplos níveis físicos de chanfro (Multi-Level Bevel) e acabamentos táteis.',
      items: [
        '5 Geradores de malha: Extrudado (profundidade 0.2–6.0×), Inflar (Esfera, Almofada ou Cúpula), Torno/Lathe (revolução pelo centro ou eixo espelhado para frascos, poções e colunas), Voxels (blocos cúbicos reais 1:1) e Em camadas (pilha Z explodida com espaçamento 0.1–3.0×).',
        'Sistema Multi-Level Bevel: Escolha Único, Duplo, Triplo ou Personalizado, ou aplique 5 predefinições rápidas. Combine bordas Pixel ou Suave, perfis Chanfro / Arredondado / Côncavo / Convexo ou editor de Curva Bézier personalizada, Formato de transição e Largura/Profundidade independentes por nível.',
        'Materiais e Modos de superfície: Alterne entre Vértice ("Pixels nítidos") e Textura ("Textura suave"), escolha acabamento Fosco, Acetinado, Brilhante ou Metálico e configure Papéis 3D das camadas (Herdar, Parte, Detalhe de superfície Frente/Ambos/Verso, Excluir).',
      ],
      steps: [
        'No fluxo Objeto, escolha o gerador adequado (por exemplo Extrudado para espadas/escudos, Torno para poções ou Voxels para itens em blocos).',
        'Expanda Geometria e bordas → Multi-Level Bevel, selecione Duplo ou Triplo nível e mude o Perfil para Arredondado ou Curva Bézier personalizada para destacar os reflexos nas bordas.',
        'Escolha acabamento Brilhante ou Metálico em Aparência e defina detalhes planos (como runas ou olhos) como Papel 3D da camada → Detalhe de superfície.',
      ],
      tip: 'Se um sprite extrudado parecer chapado, aumente um pouco a Profundidade de extrusão (ex.: 1.2–2.0×), use um chanfro Arredondado ou Chanfro de 2 níveis e gire levemente a câmera.',
    },
    {
      heading: 'Reconstrução volumétrica de personagem e Exportação 3D GLB',
      location: 'Painel Inspetor 3D (Fluxo Personagem) · Barra inferior (Ocultar base) · Export Studio → Modelo 3D (.glb)',
      body: 'Transforme personagens 2D frontais em miniaturas 3D giratórias de 360° com cabeça, tronco e membros modulares preservando detalhes internos da mesma cor do fundo.',
      items: [
        'Estilos de construção: Escolha proporções Toy Arredondado, Toy Bloco ou Voxel Hero com arredondamento ajustável, escala de profundidade e síntese limpa das laterais e costas.',
        'Exclusão espacial de fundo: "Ocultar base" usa flood-fill espacial a partir das bordas da tela em vez de simples igualdade de cor — assim sapatos creme, olhos brancos ou brilhos iguais ao fundo permanecem intactos dentro da silhueta.',
        'Inspetor de partes e Sobreposições de camada: Execute Detectar partes automaticamente, destaque zonas no mapa 2D, ajuste Tipo de parte, Limites, Deslocamento Z e Inclinação ou aplique sobreposições por camada.',
        'Exportação GLB (.glb): Exporte modelos estáticos ou Animados em Export Studio → Modelo 3D (.glb), herdando a cena 3D atual ou ativando Sobreposições 3D apenas na exportação.',
      ],
      steps: [
        'Troque o fluxo do Inspetor 3D de Objeto para Personagem e escolha o estilo Toy Arredondado ou Toy Bloco.',
        'Se o personagem estiver sobre fundo sólido de papel, clique em Ocultar base na barra inferior 3D — o flood-fill espacial isola a figura sem abrir buracos em detalhes claros equivalentes.',
        'Clique em Detectar partes automaticamente e refine cabeça, tronco, braços ou acessórios no Inspetor de partes girando em 360°.',
        'Abra Export Studio → Modelo 3D (.glb) para baixar um modelo .glb estático ou Animado para Godot, Unity, Blender ou visualizadores web.',
      ],
      tip: 'Evite deixar pixels soltos encostando na borda externa da tela sobre fundos sólidos para que o flood-fill espacial contorne a silhueta com perfeição.',
    },
  ],
}
