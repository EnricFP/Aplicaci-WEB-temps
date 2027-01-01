# El tiempo

App web en español con el tiempo actual, la previsión por horas y la de 7 días.
Solo HTML, CSS y JavaScript. Datos de [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).

## Avisos de lluvia

GitHub consulta la previsión cada media hora y envía los avisos a la app gratuita
[ntfy](https://ntfy.sh/):

- **A las 8:00**, si se espera lluvia ese día en alguna favorita.
- **1 hora antes** de que empiece a llover, salvo entre las 23:00 y las 7:00.

Avisa a partir de un 50 % de probabilidad. Estos valores se cambian al principio de
`avisos/avisar.mjs`.

### Configuración

1. Instala ntfy, permite las notificaciones y suscríbete a un tema con un nombre difícil
   de adivinar: quien lo conozca puede leer los avisos.
2. En la app del tiempo, abre **Avisos de lluvia** y pulsa **Copiar favoritas**.
3. En GitHub, ve a *Settings → Secrets and variables → Actions → New repository secret*
   y crea dos secretos:
   - `NTFY_TEMA`: el nombre del tema.
   - `FAVORITAS`: lo que has copiado.
4. En *Actions → Avisos de lluvia*, pulsa **Run workflow** para recibir un aviso de prueba.

Si cambias las favoritas, repite el paso 2 y actualiza el secreto `FAVORITAS`.

GitHub desactiva las tareas programadas de los repositorios públicos tras 60 días sin
actividad. Se reactivan en *Actions → Avisos de lluvia → Enable workflow*.

## Otros

[`inversio/`](inversio/README.md) es un programa independiente de la app del tiempo:
aportaciones periódicas a Interactive Brokers, solo en cuentas de simulación.
