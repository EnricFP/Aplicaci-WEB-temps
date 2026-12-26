'use strict';

const URL_LOCALIDADES = 'https://geocoding-api.open-meteo.com/v1/search';
const URL_PREVISION = 'https://api.open-meteo.com/v1/forecast';
const ESPERA_MAXIMA = 15000; // ms
const RESULTADOS_POR_TANDA = 10;

const $ = (id) => document.getElementById(id);

// Códigos meteorológicos de la OMM: [descripción, icono de día, icono de noche]
const ESTADOS = {
  0: ['Despejado', '☀️', '🌙'],
  1: ['Casi despejado', '🌤️', '🌙'],
  2: ['Parcialmente nublado', '⛅', '☁️'],
  3: ['Cubierto', '☁️'],
  45: ['Niebla', '🌫️'],
  48: ['Niebla con escarcha', '🌫️'],
  51: ['Llovizna débil', '🌦️', '🌧️'],
  53: ['Llovizna', '🌦️', '🌧️'],
  55: ['Llovizna intensa', '🌧️'],
  56: ['Llovizna helada débil', '🌧️'],
  57: ['Llovizna helada', '🌧️'],
  61: ['Lluvia débil', '🌧️'],
  63: ['Lluvia', '🌧️'],
  65: ['Lluvia fuerte', '🌧️'],
  66: ['Lluvia helada débil', '🌧️'],
  67: ['Lluvia helada', '🌧️'],
  71: ['Nieve débil', '🌨️'],
  73: ['Nieve', '🌨️'],
  75: ['Nieve intensa', '❄️'],
  77: ['Granos de nieve', '🌨️'],
  80: ['Chubascos débiles', '🌦️', '🌧️'],
  81: ['Chubascos', '🌦️', '🌧️'],
  82: ['Chubascos fuertes', '🌧️'],
  85: ['Chubascos de nieve', '🌨️'],
  86: ['Chubascos de nieve fuertes', '🌨️'],
  95: ['Tormenta', '⛈️'],
  96: ['Tormenta con granizo', '⛈️'],
  99: ['Tormenta con granizo fuerte', '⛈️'],
};

function estadoCielo(codigo, esDeDia = true) {
  const [texto, dia, noche = dia] = ESTADOS[codigo] ?? ['Sin datos del cielo', '❔'];
  return { texto, icono: esDeDia ? dia : noche };
}

const redondeado = (valor, unidad) => (valor == null ? '—' : `${Math.round(valor)}${unidad}`);
const grados = (valor) => redondeado(valor, '°');
const porcentaje = (valor) => redondeado(valor, ' %');

/* ---------- Peticiones ---------- */

class ErrorTiempo extends Error {}

let peticionEnCurso = null;

// Solo hay una petición viva: una nueva cancela la anterior. Si queda
// cancelada devuelve null, para que quien la pidió no pinte nada.
async function pedir(url, parametros) {
  peticionEnCurso?.abort();
  const control = new AbortController();
  peticionEnCurso = control;
  let caducada = false;
  const reloj = setTimeout(() => { caducada = true; control.abort(); }, ESPERA_MAXIMA);

  try {
    const respuesta = await fetch(`${url}?${new URLSearchParams(parametros)}`, { signal: control.signal });
    if (respuesta.status === 429) {
      throw new ErrorTiempo('Se ha alcanzado el límite de consultas de Open-Meteo. Prueba de nuevo más tarde.');
    }
    if (!respuesta.ok) {
      throw new ErrorTiempo('El servicio del tiempo no funciona en este momento. Inténtalo dentro de unos minutos.');
    }
    const datos = await respuesta.json();
    return peticionEnCurso === control ? datos : null;
  } catch (error) {
    if (peticionEnCurso !== control) return null;
    if (error instanceof ErrorTiempo) throw error;
    if (caducada) throw new ErrorTiempo('La respuesta tarda demasiado. Comprueba tu conexión e inténtalo de nuevo.');
    if (!navigator.onLine) throw new ErrorTiempo('No hay conexión a internet. Conéctate e inténtalo de nuevo.');
    throw new ErrorTiempo('No se ha podido conectar con el servicio del tiempo. Comprueba tu conexión e inténtalo de nuevo.');
  } finally {
    clearTimeout(reloj);
  }
}

/* ---------- Mensajes ---------- */

function mostrarMensaje(texto, { error = false, reintentar = null } = {}) {
  $('mensaje').hidden = false;
  $('mensaje').classList.toggle('error', error);
  $('mensaje-texto').textContent = texto;
  $('reintentar').hidden = !reintentar;
  $('reintentar').onclick = reintentar;
}

function ocultarMensaje() {
  $('mensaje').hidden = true;
}

function textoDeError(error) {
  if (error instanceof ErrorTiempo) return error.message;
  console.error(error);
  return 'Ha ocurrido un error inesperado. Inténtalo de nuevo.';
}

/* ---------- Búsqueda de localidades ---------- */

const normalizar = (texto) =>
  texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function describirRegion({ admin1, admin2 }) {
  const comunidad = admin1?.replace(/^Comunidad Autónoma del? /, '');
  if (!admin2) return comunidad ?? '';
  // «Provincia de Madrid, Madrid» repetiría el nombre.
  if (!comunidad || admin2.endsWith(comunidad)) return admin2;
  return `${admin2}, ${comunidad}`;
}

function crearLugar(resultado) {
  return {
    id: resultado.id,
    nombre: resultado.name,
    region: describirRegion(resultado),
    pais: resultado.country ?? '',
    latitud: resultado.latitude,
    longitud: resultado.longitude,
  };
}

const describirZona = (lugar) => [lugar.region, lugar.pais].filter(Boolean).join(' · ');

// Primero España, pero sin que un parecido lejano («Londoño») se adelante
// a una coincidencia exacta de otro país.
function prioridad(resultado, buscado) {
  const nombre = normalizar(resultado.name);
  const espanola = resultado.country_code === 'ES';
  const exacta = nombre === buscado;
  if (espanola && exacta) return 0;
  if (espanola && nombre.startsWith(`${buscado} `)) return 1;
  if (exacta) return 2;
  return espanola ? 3 : 4;
}

function ordenarResultados(resultados, texto) {
  const buscado = normalizar(texto.split(',')[0]);
  // El servicio también devuelve aeropuertos, montes… PPL* son poblaciones.
  const poblaciones = resultados.filter((r) => r.feature_code?.startsWith('PPL'));
  return (poblaciones.length ? poblaciones : resultados)
    .sort((a, b) => prioridad(a, buscado) - prioridad(b, buscado));
}

// Si dos localidades quedarían con el mismo texto, se añade el municipio.
function crearLugares(resultados) {
  const lugares = resultados.map(crearLugar);
  const clave = (lugar) => `${lugar.nombre}|${describirZona(lugar)}`;
  const veces = new Map();
  for (const lugar of lugares) veces.set(clave(lugar), (veces.get(clave(lugar)) ?? 0) + 1);
  return lugares.map((lugar, i) => {
    const municipio = resultados[i].admin3;
    if (veces.get(clave(lugar)) === 1 || !municipio) return lugar;
    return { ...lugar, region: [municipio, lugar.region].filter(Boolean).join(', ') };
  });
}

// Nombres en castellano que el servicio no reconoce.
const EQUIVALENCIAS = { gerona: 'Girona', lerida: 'Lleida', orense: 'Ourense', tarrasa: 'Terrassa' };

async function buscar(texto) {
  $('resultados').hidden = true;
  if (texto.length < 2) {
    mostrarMensaje('Escribe al menos dos letras del nombre de la localidad.', { error: true });
    return;
  }

  const nombre = EQUIVALENCIAS[normalizar(texto)] ?? texto;
  mostrarMensaje('Buscando…');
  try {
    const datos = await pedir(URL_LOCALIDADES, { name: nombre, count: 100, language: 'es', format: 'json' });
    if (!datos) return;
    const lugares = crearLugares(ordenarResultados(datos.results ?? [], nombre));
    if (!lugares.length) {
      mostrarMensaje(`No se ha encontrado ninguna localidad llamada «${texto}». Revisa cómo está escrita.`, { error: true });
    } else if (lugares.length === 1) {
      cargarTiempo(lugares[0]);
    } else {
      ocultarMensaje();
      mostrarResultados(lugares);
    }
  } catch (error) {
    mostrarMensaje(textoDeError(error), { error: true, reintentar: () => buscar(texto) });
  }
}

function mostrarResultados(lugares) {
  const lista = $('lista-resultados');
  lista.replaceChildren();
  $('tiempo').hidden = true;
  $('resultados').hidden = false;

  const mostrarTanda = () => {
    const desde = lista.children.length;
    for (const lugar of lugares.slice(desde, desde + RESULTADOS_POR_TANDA)) {
      const boton = crear('button', '', crear('span', 'nombre', lugar.nombre), crear('span', 'suave', describirZona(lugar)));
      boton.type = 'button';
      boton.onclick = () => cargarTiempo(lugar);
      lista.append(crear('li', '', boton));
    }
    $('mas-resultados').hidden = lista.children.length >= lugares.length;
    return lista.children[desde];
  };
  mostrarTanda();
  $('mas-resultados').onclick = () => mostrarTanda().firstChild.focus();
}

function crear(etiqueta, clase, ...contenido) {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  elemento.append(...contenido);
  return elemento;
}

/* ---------- Tiempo ---------- */

async function cargarTiempo(lugar) {
  $('resultados').hidden = true;
  $('tiempo').hidden = true;
  mostrarMensaje(`Cargando el tiempo de ${lugar.nombre}…`);
  try {
    const datos = await pedir(URL_PREVISION, {
      latitude: lugar.latitud,
      longitude: lugar.longitud,
      current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,is_day',
      hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      forecast_days: 7,
      wind_speed_unit: 'kmh',
      timezone: 'auto',
    });
    if (!datos) return;
    pintarActual(lugar, datos);
    pintarHoras(datos);
    pintarDias(datos.daily);
    ocultarMensaje();
    $('tiempo').hidden = false;
  } catch (error) {
    mostrarMensaje(textoDeError(error), { error: true, reintentar: () => cargarTiempo(lugar) });
  }
}

// Las horas llegan como texto en la hora local de la localidad
// («2026-12-26T14:00»); se comparan como texto para no depender del móvil.
const indiceHoraActual = (datos) =>
  datos.hourly.time.findIndex((hora) => hora.slice(0, 13) === datos.current.time.slice(0, 13));

// Open-Meteo da la probabilidad de la hora *anterior*: la de 14:00 a 15:00
// está en el dato de las 15:00.
const lluviaDesde = (datos, indice) => datos.hourly.precipitation_probability[indice + 1];

function pintarActual(lugar, datos) {
  const actual = datos.current;
  const cielo = estadoCielo(actual.weather_code, actual.is_day !== 0);

  $('lugar-nombre').textContent = lugar.nombre;
  $('lugar-region').textContent = describirZona(lugar);
  $('actual-icono').textContent = cielo.icono;
  $('actual-estado').textContent = cielo.texto;
  $('actual-temperatura').textContent = redondeado(actual.temperature_2m, ' °C');
  $('actual-sensacion').textContent = redondeado(actual.apparent_temperature, ' °C');
  $('actual-lluvia').textContent = porcentaje(lluviaDesde(datos, indiceHoraActual(datos)));
  $('actual-viento').textContent = redondeado(actual.wind_speed_10m, ' km/h');
  $('actual-humedad').textContent = porcentaje(actual.relative_humidity_2m);
  $('actual-hora').textContent = `Actualizado a las ${actual.time.slice(11, 16)} (hora local)`;
}

function pintarHoras(datos) {
  const { hourly: horas, current: actual } = datos;
  const hoy = actual.time.slice(0, 10);
  const primera = indiceHoraActual(datos);
  const elementos = [];

  for (let i = primera; i >= 0 && horas.time[i]?.startsWith(hoy); i++) {
    const esAhora = i === primera;
    // La primera columna repite el tiempo actual para no contradecir la tarjeta.
    const cielo = esAhora
      ? estadoCielo(actual.weather_code, actual.is_day !== 0)
      : estadoCielo(horas.weather_code[i], horas.is_day[i] !== 0);
    elementos.push(crear('li', '',
      crear('span', 'hora', esAhora ? 'Ahora' : horas.time[i].slice(11, 16)),
      crearIcono(cielo),
      crear('span', 'grados', grados(esAhora ? actual.temperature_2m : horas.temperature_2m[i])),
      crearLluvia(lluviaDesde(datos, i)),
    ));
  }
  $('lista-horas').replaceChildren(...elementos);
  $('lista-horas').scrollLeft = 0;
}

const formatoDia = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: 'UTC' });
const formatoFecha = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function pintarDias(dias) {
  $('lista-dias').replaceChildren(...dias.time.map((dia, i) => {
    const fecha = new Date(`${dia}T00:00Z`);
    return crear('li', '',
      crear('span', 'dia',
        crear('span', 'nombre', i === 0 ? 'Hoy' : formatoDia.format(fecha)),
        crear('span', 'suave', formatoFecha.format(fecha))),
      crearIcono(estadoCielo(dias.weather_code[i])),
      crearLluvia(dias.precipitation_probability_max[i]),
      crear('span', 'maxima', crear('span', 'solo-lector', 'Máxima: '), grados(dias.temperature_2m_max[i])),
      crear('span', 'minima suave', crear('span', 'solo-lector', 'Mínima: '), grados(dias.temperature_2m_min[i])),
    );
  }));
}

function crearIcono(cielo) {
  const icono = crear('span', 'icono', cielo.icono);
  icono.setAttribute('role', 'img');
  icono.setAttribute('aria-label', cielo.texto);
  icono.title = cielo.texto;
  return icono;
}

function crearLluvia(probabilidad) {
  return crear('span', 'lluvia', crear('span', 'solo-lector', 'Lluvia: '), porcentaje(probabilidad));
}

/* ---------- Arranque ---------- */

$('formulario').addEventListener('submit', (evento) => {
  evento.preventDefault();
  $('busqueda').blur(); // cierra el teclado del móvil
  buscar($('busqueda').value.trim());
});
