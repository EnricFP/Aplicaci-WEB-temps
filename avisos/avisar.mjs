// Consulta la previsión de las localidades favoritas y programa los avisos de
// lluvia en ntfy. Lo ejecuta GitHub cada media hora (.github/workflows/avisos.yml).
//
// El registro de ejecución es público si el repositorio lo es: no se debe
// escribir en él ni el tema de ntfy ni el nombre de las localidades.
import { pathToFileURL } from 'node:url';

const ZONA = 'Europe/Madrid'; // zona en la que se cuentan las 8:00 y la noche
const HORA_RESUMEN = 8;
const PROBABILIDAD_MINIMA = 50; // %
const HORA_SILENCIO = 23; // sin avisos de «1 hora antes» desde las 23:00…
const HORA_DESPERTAR = 7; // …hasta las 7:00

const HORA = 3600; // s
const NTFY = 'https://ntfy.sh';
const PREVISION = 'https://api.open-meteo.com/v1/forecast';

/* ---------- Cálculo de los avisos (los instantes son segundos Unix) ---------- */

function partesFecha(instante, zona) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(instante * 1000));
  const p = Object.fromEntries(partes.map(({ type, value }) => [type, value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}

const enHora = (instante, zona) =>
  new Intl.DateTimeFormat('es', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(new Date(instante * 1000));

// Agrupa las horas con lluvia probable en episodios. Una sola hora seca en
// medio no los separa. Open-Meteo da la probabilidad de la hora anterior: el
// dato de las 15:00 corresponde al tramo de 14:00 a 15:00.
export function episodios({ time, precipitation_probability: probabilidades }) {
  const lista = [];
  time.forEach((fin, i) => {
    const probabilidad = probabilidades[i];
    if (probabilidad == null || probabilidad < PROBABILIDAD_MINIMA) return;
    const inicio = fin - HORA;
    const ultimo = lista.at(-1);
    if (ultimo && inicio - ultimo.fin <= HORA) {
      ultimo.fin = fin;
      ultimo.maxima = Math.max(ultimo.maxima, probabilidad);
    } else {
      lista.push({ inicio, fin, maxima: probabilidad });
    }
  });
  return lista;
}

// `enviados` son las marcas de los avisos ya enviados o programados.
export function calcularAvisos(lugares, previsiones, ahora, enviados) {
  const avisos = [];
  const hoy = partesFecha(ahora, ZONA);
  const horaLocal = (instante, zona) => enHora(instante, zona) + (zona === ZONA ? '' : ' (hora local)');

  // Resumen de las 8:00. Se programa desde las 7:00; si GitHub se ha
  // retrasado, se envía tarde, pero no más allá de las 10:00.
  const marcaDia = `dia-${hoy.dia}`;
  if (hoy.hora >= HORA_RESUMEN - 1 && hoy.hora < HORA_RESUMEN + 2 && !enviados.includes(marcaDia)) {
    const enPunto = Math.floor(ahora / HORA) * HORA;
    const lasOcho = enPunto + (HORA_RESUMEN - hoy.hora) * HORA;
    const desde = Math.max(lasOcho, enPunto);
    const medianoche = lasOcho + (24 - HORA_RESUMEN) * HORA;
    const lineas = lugares.flatMap((lugar, i) => {
      const { hourly, timezone } = previsiones[i];
      const tramos = episodios(hourly).filter((e) => e.fin > desde && e.inicio < medianoche);
      if (!tramos.length) return [];
      const textos = tramos.map((e) =>
        `${enHora(Math.max(e.inicio, desde), timezone)}–${enHora(Math.min(e.fin, medianoche), timezone)} (${e.maxima} %)`);
      return `${lugar.nombre}: ${textos.join(', ')}${timezone === ZONA ? '' : ' (hora local)'}`;
    });
    if (lineas.length) {
      avisos.push({ marca: marcaDia, entrega: lasOcho, titulo: 'Hoy se espera lluvia', texto: lineas.join('\n') });
    }
  }

  // Aviso 1 hora antes. Se mira con 2 horas de margen para poder programarlo.
  lugares.forEach((lugar, i) => {
    const { hourly, timezone } = previsiones[i];
    for (const { inicio, maxima } of episodios(hourly)) {
      if (inicio <= ahora || inicio > ahora + 2 * HORA) continue;
      const entrega = inicio - HORA;
      const { hora } = partesFecha(Math.max(entrega, ahora), ZONA);
      if (hora >= HORA_SILENCIO || hora < HORA_DESPERTAR) continue;
      // Si la previsión se mueve una hora, sigue siendo el mismo episodio.
      const prefijo = `lluvia-${lugar.id}-`;
      const repetido = enviados.some((marca) =>
        marca.startsWith(prefijo) && Math.abs(Number(marca.slice(prefijo.length)) - inicio) < 2 * HORA);
      if (repetido) continue;
      avisos.push({
        marca: prefijo + inicio,
        entrega,
        titulo: `${lugar.nombre}: lluvia hacia las ${enHora(inicio, timezone)}`,
        texto: `Probabilidad de lluvia: ${maxima} %. Se espera que empiece hacia las ${horaLocal(inicio, timezone)}.`,
      });
    }
  });
  return avisos;
}

/* ---------- Servicios ---------- */

async function pedir(servicio, url, opciones) {
  for (let intento = 1; ; intento++) {
    let fallo;
    try {
      const respuesta = await fetch(url, { ...opciones, signal: AbortSignal.timeout(20000) });
      if (respuesta.ok) return respuesta;
      fallo = `HTTP ${respuesta.status}`;
    } catch (error) {
      fallo = error.name; // el mensaje podría incluir la dirección
    }
    if (intento === 3) throw new Error(`${servicio} no responde bien (${fallo})`);
    await new Promise((seguir) => setTimeout(seguir, intento * 5000));
  }
}

async function pedirPrevisiones(lugares) {
  const parametros = new URLSearchParams({
    latitude: lugares.map((l) => l.latitud).join(),
    longitude: lugares.map((l) => l.longitud).join(),
    hourly: 'precipitation_probability',
    past_days: 1,
    forecast_days: 3,
    timezone: 'auto',
    timeformat: 'unixtime',
  });
  const datos = await (await pedir('Open-Meteo', `${PREVISION}?${parametros}`)).json();
  return [datos].flat(); // con una sola localidad no llega una lista
}

// ntfy conserva los mensajes 12 horas: sirven para saber qué se ha enviado ya.
// La marca va en el enlace que abre el aviso.
async function leerEnviados(tema) {
  const texto = await (await pedir('ntfy', `${NTFY}/${tema}/json?poll=1&scheduled=1`)).text();
  return texto.split('\n').filter(Boolean)
    .map((linea) => JSON.parse(linea).click?.split('#')[1])
    .filter(Boolean);
}

function enviar(tema, { marca, entrega, titulo, texto }, ahora) {
  const [propietario, repositorio] = (process.env.GITHUB_REPOSITORY ?? '/').split('/');
  return pedir('ntfy', NTFY, {
    method: 'POST',
    body: JSON.stringify({
      topic: tema,
      title: titulo,
      message: texto,
      tags: ['umbrella'],
      click: `https://${propietario.toLowerCase()}.github.io/${repositorio}/#${marca}`,
      // ntfy exige al menos 10 segundos de antelación para programar.
      ...(entrega > ahora + 30 && { delay: String(entrega) }),
    }),
  });
}

/* ---------- Ejecución ---------- */

export function leerFavoritas(texto) {
  let lista;
  try {
    lista = JSON.parse(texto);
  } catch {
    lista = null;
  }
  const valida = Array.isArray(lista) && lista.length > 0 && lista.every((l) =>
    l?.id != null && typeof l.nombre === 'string' && Number.isFinite(l.latitud) && Number.isFinite(l.longitud));
  if (!valida) throw new Error('El secreto FAVORITAS no es válido: cópialo de nuevo desde la app.');
  return lista;
}

export async function ejecutar(ahora = Math.floor(Date.now() / 1000)) {
  const { FAVORITAS, NTFY_TEMA: tema, PRUEBA } = process.env;
  const manual = PRUEBA === 'true';
  if (!FAVORITAS || !tema) {
    const aviso = 'Faltan los secretos FAVORITAS o NTFY_TEMA. Mira el README.';
    if (manual) throw new Error(aviso);
    console.log(`::warning::${aviso}`);
    return;
  }

  try {
    if (!/^[\w-]{1,64}$/.test(tema)) throw new Error('NTFY_TEMA solo admite letras, números, guiones y guiones bajos.');
    const lugares = leerFavoritas(FAVORITAS);
    const previsiones = await pedirPrevisiones(lugares);
    if (manual) {
      await enviar(tema, {
        marca: 'prueba', entrega: 0, titulo: 'Los avisos funcionan',
        texto: `Localidades vigiladas: ${lugares.map((l) => l.nombre).join(', ')}.`,
      }, ahora);
    }
    const avisos = calcularAvisos(lugares, previsiones, ahora, await leerEnviados(tema));
    for (const aviso of avisos) await enviar(tema, aviso, ahora);
    console.log(`Localidades: ${lugares.length}. Avisos enviados o programados: ${avisos.length}.`);
  } catch (error) {
    // GitHub manda un correo por cada ejecución fallida. Para no llenar el
    // buzón, solo se marca como fallo en la última hora del resumen diario.
    if (manual || partesFecha(ahora, ZONA).hora === HORA_RESUMEN + 1) throw error;
    console.log(`::warning::${error.message}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  ejecutar().catch((error) => {
    console.log(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
