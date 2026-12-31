'use strict';

// Fitxes de les rutes. m: metres de pujada; h: hores totals [mín., màx.];
// cotxe: 'Fàcil', 'Regular' o 'Complicat'; webs: [nom, adreça, què hi trobaràs].
// Les dades surten de les webs enllaçades. Les hores amb calculat: true són
// una estimació a 300 m/h de pujada més la baixada i les parades.
const RUTES = {
  colis: {
    nom: 'Cambra d’Ase, itineraris balisats', m: 300, h: [1.5, 2.5], calculat: true, km: '3–4 km', nivell: 'Iniciació', esqui: 'Pendent de pista fàcil',
    cotxe: 'Fàcil', arribar: 'Estació de Cambre d’Aze, a Eina o a Sant Pere dels Forcats, amb aparcament a peu de pistes. S’hi va per l’N-116.',
    com: ['Dos itineraris d’iniciació: El Riu (290 m, 3,8 km) i Les Colis (300 m, 3 km).', 'Pugen per dins l’estació i es baixa per les pistes.', 'Repetiu-ne un per sumar metres.'],
    perill: 'Compte amb els esquiadors que baixen i amb les màquines trepitjaneu. Confirmeu a l’estació horaris i forfet de pujada.',
    webs: [['Montania Sport', 'https://www.montania-sport.com/blog/guide-des-itineraires-balises-de-ski-de-rando-en-stations-de-ski/', 'llista d’itineraris balisats, en francès']],
  },
  dyna: {
    nom: 'Font-Romeu, Dynatour', m: 430, h: [2.5, 3.5], km: '7,9 km', nivell: 'Iniciació', esqui: 'Pendent de pista',
    cotxe: 'Fàcil', arribar: 'Estació de Font-Romeu. S’hi puja per carretera ampla i neta gairebé sempre, amb aparcaments grans.',
    com: ['Itinerari balisat, unes 2 hores de pujada.', 'És més llarg que dret: bo per trobar un ritme constant.', 'Baixada per pista.'],
    perill: 'És el pla B quan el butlletí d’allaus és dolent. Confirmeu horaris, forfet i si està obert.',
    webs: [['Montania Sport', 'https://www.montania-sport.com/blog/guide-des-itineraires-balises-de-ski-de-rando-en-stations-de-ski/', 'metres, quilòmetres i temps, en francès'], ['Aventure Pyrénéenne', 'https://www.aventure-pyreneenne.com/index.php/ski-randonnee-font-romeu/', 'l’esquí de muntanya a Font-Romeu, en francès']],
  },
  calma: {
    nom: 'Roc de la Calma', m: 540, h: [3, 4], calculat: true, km: '9 km', nivell: 'Fàcil', esqui: 'Suau, bosc i pistes',
    cotxe: 'Fàcil', arribar: 'Font-Romeu, aparcaments de l’estació. Mireu al track quin fa servir.',
    com: ['Pujada pel bosc i vora les pistes fins al Roc (uns 2.210 m).', 'Molt bona vista del Carlit i les Bulloses.', 'Baixada curta i fàcil, en part per pista.'],
    perill: 'Poc pendent. Amb boira és fàcil perdre’s a l’altiplà.',
    webs: [['Wikiloc: Font-Romeu – Roc de la Calme', 'https://fr.wikiloc.com/itineraires-ski-de-rando/font-romeu-roc-de-la-calme-165410716', 'track amb esquís, 536 m'], ['Wikiloc: volta pel Plateau de la Calme', 'https://www.wikiloc.com/back-country-skiing-trails/plateau-de-la-calme-roc-de-la-calme-bouillouses-92588343', 'track amb esquís, 10 km']],
  },
  campcardos: {
    nom: 'Vall de Campcardós', m: 600, h: [4, 6], nivell: 'Fàcil', esqui: 'Fons de vall, molt poc pendent',
    cotxe: 'Regular', arribar: 'Porta, a l’N-20. Es passa el pont sota la via del tren fins a un aparcament petit vora el riu, on s’acaba el pas de cotxes. Arribeu-hi d’hora: s’omple.',
    com: ['Des de Porta (1.500 m) se segueix la vall cap a ponent.', 'El primer tram és estret; més amunt s’obre.', 'Podeu girar on vulgueu. La fitxa de Turisme Cerdanya arriba a 2.076 m.', 'La tornada és planera: caldrà remar una mica.'],
    perill: 'La vall és suau, però els vessants de sobre poden descarregar. No hi aneu després d’una nevada forta. Sovint falta neu fins a uns 2.000 m.',
    webs: [['Turisme Cerdanya', 'https://cerdanya.org/ruta/vall-de-campcardos/', 'accés i aparcament ben explicats, en català'], ['Pànxing', 'https://www.panxing.net/turisme-actiu/esqui-de-muntanya-vall-de-campcardos-per-a-petits-i-grans/', 'ressenya amb esquís, en català'], ['Wikiloc: fins a l’Estany Gros', 'https://www.wikiloc.com/hiking-trails/vall-de-campcardos-fins-lestany-gros-11133090', 'track a peu, serveix per seguir la vall']],
  },
  comador: {
    nom: 'Coma d’Or des del coll de Pimorent', m: 900, h: [5, 6.5], km: '15 km amb la volta llarga', nivell: 'Mitjà', esqui: 'F, esquí 1.2, menys de 25°',
    cotxe: 'Regular', arribar: 'Coll de Pimorent (1.920 m), per l’N-20 i l’N-320. És port de muntanya: amb nevada pot tancar o demanar cadenes. Mireu l’estat del coll al matí.',
    com: ['Del coll cap al nord-est, remuntant la Coma d’en Garcia.', 'S’arriba a la Portella, a uns 2.550 m, i després a un coll a uns 2.750 m.', 'Baixada pel mateix lloc, ampla i agraïda.', 'Al nostre pla n’hi ha prou d’arribar al coll de 2.750 m (+830 m).'],
    perill: 'L’últim tram fins al cim (2.826 m) és rocós i exposat: es fa sense esquís, amb grampons i mans. Si no ho veieu clar, gireu al coll. La cara sud es pela aviat pel vent.',
    webs: [['Skitour', 'https://skitour.fr/topos/2270', 'fitxa amb esquís, en francès'], ['VisuGPX', 'https://www.visugpx.com/1335470815', 'track pel vallon d’en Garcia'], ['Altituderando', 'https://www.altituderando.com/Le-Puig-de-Coma-d-Or-2826m-en-boucle', 'la volta sencera a peu, amb fotos, en francès'], ['Wikiloc: Puig del Coma d’Or', 'https://www.wikiloc.com/back-country-skiing-trails/puig-del-coma-dor-2-826m-272978', 'track amb esquís, 15 km']],
  },
  puigmal: {
    nom: 'Puigmal per Err', m: 950, h: [5, 6.5], calculat: true, km: '10–14 km', nivell: 'Mitjà', esqui: 'R, esquí 2.3, passos de 30°',
    cotxe: 'Fàcil', arribar: 'D’Err (N-116) a l’aparcament de Les Planes (uns 1.855 m), l’últim de l’antiga estació. Carretera asfaltada, però de muntanya: després de nevar pot no ser neta.',
    com: ['De Les Planes, uns 3,5 km suaus per la carretera nevada fins a uns 2.080 m.', 'Es remunta el fons del vallon fins a un coll a 2.750 m.', 'Per la carena, passant pel Petit Puigmal de Segre (2.810 m), fins al cim (2.910 m).', 'Baixada pel vallon o per la mateixa ruta.'],
    perill: 'Carena ventada i sovint gelada: ganivetes i grampons. El vallon acumula neu ventada. Segons la línia, la pujada va de 940 a 1.050 m.',
    webs: [['Skitour, versant nord-oest', 'https://skitour.fr/topos/1625', 'fitxa amb esquís, en francès'], ['Relleus', 'https://relleus.cat/esqui-de-muntanya-el-puigmal-per-err/', 'ressenya amb esquís, en català'], ['Wikiloc: des de l’estació', 'https://www.wikiloc.com/back-country-skiing-trails/puigmal-des-de-lestacio-desqui-4295439', 'track amb esquís des de Les Planes'], ['Wikiloc: Puigmal clàssic', 'https://www.wikiloc.com/back-country-skiing-trails/esqui-de-muntanya-puigmal-258206', 'track amb esquís, circular']],
  },
  puigmalllo: {
    nom: 'Puigmal de Llo', m: 935, h: [5, 6.5], calculat: true, nivell: 'Mitjà', esqui: 'R, esquí 2.2, fins a 35°',
    cotxe: 'Fàcil', arribar: 'El mateix aparcament que el Puigmal: Les Planes, sobre Err.',
    com: ['Mateixa aproximació que el Puigmal.', 'Cim de 2.767 m, amb molta menys gent.', 'Bona alternativa si voleu canviar de baixada.'],
    perill: 'Pendent una mica més dret, i la fitxa avisa d’acumulacions que poden fer allaus grans. Només amb neu estable.',
    webs: [['Skitour, Aiguaneix', 'https://skitour.fr/topos/3984', 'fitxa amb esquís, en francès']],
  },
  cambracim: {
    nom: 'Cim de la Cambra d’Ase', m: 1000, h: [5, 6.5], calculat: true, km: '10–11 km', nivell: 'Mitjà', esqui: 'Pistes i carena; els canals són difícils',
    cotxe: 'Fàcil', arribar: 'Aparcament de l’estació d’Eina, accessible per carretera neta.',
    com: ['Es puja per l’estació i després per l’espatlla fins al cim (2.750 m).', 'Baixada per la mateixa espatlla i les pistes.'],
    perill: 'No us equivoqueu de línia: el Vermicelle, el Gigoló i el Gran Canal són corredors drets, sovint gelats, i no són per a aquest pla.',
    webs: [['Pro Ski Rando', 'https://www.pro-ski-rando.com/sorties-initie/cambre-d-aze/', 'com és la sortida, d’un guia local, en francès'], ['Wikiloc: Eyne 2600 – Cambre d’Ase', 'https://www.wikiloc.com/back-country-skiing-trails/eyne-2600-cambre-dase-22365599', 'track amb esquís, 11 km']],
  },
  carlitpla: {
    nom: 'Pla del Carlit des del Pla dels Avellans', m: 1150, h: [7.5, 9], calculat: true, km: '22 km', nivell: 'Exigent', esqui: 'Esquí 3.1, fins a 35–40°',
    cotxe: 'Regular', arribar: 'De Montlluís per la D118 i la D60 fins al Pla dels Avellans. A l’hivern la D60 és tancada a partir d’aquí i cal seguir amb esquís.',
    com: ['Uns 4 km de carretera nevada fins a la presa de les Bulloses.', 'Travessa llarga entre estanys glaçats i bosc.', 'Pala final fins a l’altiplà, a uns 2.800 m.', 'Tornada llarga i plana: guardeu forces i llum de dia.'],
    perill: 'La part de dalt és dreta i només es fa amb neu segura. Si no ho és, quedeu-vos als estanys: ja és un gran dia. Amb boira, orientació difícil. No us refieu del gel dels estanys.',
    webs: [['Skitour, volta al Pla del Carlit', 'https://skitour.fr/topos/4100', 'fitxa amb esquís des de la presa, en francès'], ['Trails Viewer', 'https://fr-fr.trails-viewer.com/trail-5jnh/Pla-du-Carlit-depuis-le-Pla-des-Avallans/', 'track des dels Avellans, 22 km'], ['Wikiloc: Avellans – Bulloses', 'https://www.wikiloc.com/cross-country-skiing-trails/pla-dels-avellans-les-bulloses-2588893', 'només l’aproximació, amb esquí nòrdic']],
  },
  carlit: {
    nom: 'Cim del Carlit', m: 1200, h: [8, 10], calculat: true, km: '20 km', nivell: 'Molt exigent', esqui: 'Corredor final a 40° durant 150 m',
    cotxe: 'Regular', arribar: 'Com el Pla del Carlit: Pla dels Avellans, amb la D60 tancada a l’hivern.',
    com: ['Mateixa aproximació per les Bulloses i els estanys.', 'Corredor final amb grampons i piolet fins al cim (2.921 m).', 'Millor a la primavera, amb dies llargs i neu regelada.'],
    perill: 'És terreny d’alpinisme. Feu-lo només si domineu grampons i piolet, o amb guia. No forma part del pla.',
    webs: [['Skitour, via normal', 'https://skitour.fr/topos/2268', 'fitxa amb esquís, en francès'], ['Philrando', 'http://philrando.free.fr/Carlit.html', 'explicació de l’itinerari, en francès'], ['Wikiloc: Carlit hivernal', 'https://www.wikiloc.com/mountaineering-trails/carlit-desde-las-bulloses-hivernal-12363925', 'track d’alpinisme des dels Avellans']],
  },
  puigpedros: {
    nom: 'Puigpedrós per Campcardós', m: 1400, h: [6.5, 9], km: '17 km', nivell: 'Exigent', esqui: 'F, esquí 2.2, fins a 35°',
    cotxe: 'Regular', arribar: 'El mateix aparcament petit de Porta (N-20) que la vall de Campcardós.',
    com: ['Tota la vall de Campcardós.', 'S’envolta la Peiraforca per ponent fins a la Portella Blanca de Meranges.', 'Cap a llevant fins al cim, a uns 2.914 m.', 'Baixada pel mateix lloc. En un dia és dur; en dos, amb nit a la vall, es porta millor.'],
    perill: 'Llarg i solitari. La variant pel corredor del Roc Colom puja a dificultat 3.1 i no és per a aquest pla. Pot faltar neu a baix.',
    webs: [['Skitour', 'https://skitour.fr/topos/8040', 'fitxa amb esquís, en francès'], ['Whympr', 'https://whympr.com/en/route/29915-puigpedros-campcardos-per-la-vall-de-campcardos', 'itinerari i horari, en anglès'], ['Wikiloc: Puig de Campcardós', 'https://es.wikiloc.com/rutas-esqui-de-montana/puig-de-campcardos-2915m-16610813', 'track amb esquís, 17,5 km']],
  },
};

const WEBS_ANETO = [
  ['Aragón Aventura', 'https://aragonaventura.es/wp-content/uploads/2025/09/F.T.-Ascension-Aneto-con-esquis-de-montana-2025.pdf', 'fitxa tècnica amb esquís, en castellà'],
  ['Komando Kroketa', 'https://www.komandokroketa.org/Aneto_Renclusa/Aneto_Renclusa.html', 'ruta normal pas a pas, amb horaris'],
  ['Wikiloc: Llanos – La Renclusa', 'https://www.wikiloc.com/back-country-skiing-trails/aneto-1-2-llanos-del-hospital-renclusa-24746857', 'track del primer dia, 5,3 km'],
  ['Wikiloc: Aneto pel Portillón Inferior', 'https://www.wikiloc.com/back-country-skiing-trails/aneto-3-404-m-por-el-portillon-inferior-6786538', 'track amb esquís fet al maig'],
  ['Wikiloc: baixada per Aigualluts', 'https://www.wikiloc.com/back-country-skiing-trails/aneto-desde-la-renclusa-bajada-por-aigualluts-13542959', 'track amb esquís des de La Renclusa'],
];
