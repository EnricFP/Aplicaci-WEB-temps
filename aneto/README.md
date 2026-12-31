# Aneto amb esquís

App web en català amb el pla d'entrenament d'un grup per pujar i baixar l'Aneto amb esquís
de muntanya al maig del 2027. HTML, CSS i JavaScript, sense servidor ni comptes.

Un cop a la branca `main`: <https://enricfp.github.io/Aplicaci-WEB-temps/aneto/>

- Cada mòbil desa el seu progrés (`localStorage`). El grup es comparteix amb enllaços que
  porten el nom i els entrenaments fets; no hi ha sincronització automàtica.
- El pla, les fases i les dates són a la part de dalt d'`app.js`; les rutes, a `rutes.js`.
- `gpx.js` obre un GPX al navegador i en desa només el perfil reduït, al mateix mòbil.
- `URL_APP`, a `app.js`, és l'adreça que surt als enllaços compartits.

## Fonts

- Rutes: cada fitxa de `rutes.js` enllaça les seves ressenyes i tracks. Les dades s'han tret
  de resums de cerca d'aquestes pàgines, sense obrir-les: cal contrastar-les abans de sortir.
- Els tracks s'enllacen, no es copien: són dels seus autors.
- Alimentació: recomanacions generals de l'ACSM, enllaçades a la mateixa app.
- La Renclusa: [FAM](https://fam.es/refugios/listado-de-refugios/renclusa)
- Pista de La Besurta: [Red Natural de Aragón](https://www.rednaturaldearagon.com/avisos/cerrado-el-acceso-a-la-besurta-desde-los-llanos-del-hospital-por-temporada-invernal/)
- Portillón Superior i Salterillo: [Red Natural de Aragón](https://www.rednaturaldearagon.com/peligrosidad-en-el-paso-del-glaciar-en-el-ascenso-al-aneto-2/)
