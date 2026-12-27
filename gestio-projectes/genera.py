"""Genera Gestio_Projectes.xlsm. Ús: python genera.py   (requereix xlsxwriter)"""
import os
from datetime import date
import xlsxwriter
import vba_bin

DIR = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(DIR, 'Gestio_Projectes.xlsm')
F1, FN, R1, RN = 9, 208, 8, 207
BLAU, CLAR, GRIS, GROC, VORA = '#1F3864', '#D9E2F3', '#F2F2F2', '#FFFBE6', '#BFBFBF'
D = lambda m, d, y=2027: date(y, m, d)

wb = xlsxwriter.Workbook(OUT, {'default_date_format': 'dd/mm/yyyy'})
wb.set_calc_mode('auto')
_c = {}


def fmt(**k):
    key = tuple(sorted(k.items()))
    if key not in _c:
        _c[key] = wb.add_format({'font_name': 'Arial', 'font_size': 10, 'valign': 'vcenter', **k})
    return _c[key]


titol = fmt(bold=True, font_size=16, font_color='white', bg_color=BLAU)
cap = fmt(bold=True, font_color='white', bg_color=BLAU, border=1, border_color=VORA, align='center', text_wrap=True)
etiq = fmt(bold=True, bg_color=CLAR, border=1, border_color=VORA)
kcap = fmt(bold=True, bg_color=CLAR, border=1, border_color=VORA, align='center', text_wrap=True, font_size=9)
B = dict(border=1, border_color=VORA)
kval = lambda nf='0': fmt(bold=True, font_size=12, align='center', num_format=nf, **B)
DATA, NOZERO = 'dd/mm/yyyy', '0;-0;'

fulles = {}
for nom, codi in [('Resum', 'wsResum'), ('Instruccions', 'wsInstruccions'), ('Persones', 'wsPersones'), ('Plantilla', 'wsPlantilla'),
                  ('P001 Nova pàgina web', 'wsProjecte1'), ("P002 Trasllat d’oficina", 'wsProjecte2')]:
    ws = wb.add_worksheet(nom)
    ws.set_vba_name(codi)
    ws.hide_gridlines(2)
    fulles[nom] = ws
wb.set_vba_name('ThisWorkbook')
noms = list(fulles)
wb.define_name('LlistaPersones', '=Persones!$A$5:INDEX(Persones!$A$5:$A$104,MAX(1,COUNTA(Persones!$A$5:$A$104)))')

vermell = wb.add_format({'font_color': '#9C0006', 'bg_color': '#FFC7CE', 'bold': True})
verd = wb.add_format({'font_color': '#006100', 'bg_color': '#C6EFCE'})
ambre = wb.add_format({'font_color': '#7F6000', 'bg_color': '#FFEB9C'})
gris = wb.add_format({'font_color': '#404040', 'bg_color': '#E7E6E6'})
suau = wb.add_format({'font_color': '#595959', 'italic': True})
taronja = wb.add_format({'font_color': '#C00000', 'bold': True})


def boto(ws, cel, text, macro, w=130, dx=0):
    ws.insert_button(cel, {'macro': macro, 'caption': text, 'width': w, 'height': 26, 'x_offset': 4 + dx, 'y_offset': 4})


def estats(ws, rang, final):
    for t, f in (('Pendent', gris), ('En curs', ambre), (final, verd)):
        ws.conditional_format(rang, {'type': 'cell', 'criteria': '==', 'value': f'"{t}"', 'format': f})


def pagina(ws, fila):
    ws.set_landscape(); ws.set_paper(9); ws.fit_to_pages(1, 0); ws.repeat_rows(fila - 1)
    ws.set_footer('&L&F&C&A&RPàgina &P de &N')


def projecte(ws, codi='', nom='', resp='', client='', tasques=()):
    for c, w in enumerate([13, 38, 30, 12, 12, 10, 13, 12, 11, 16, 16, 36, 34]):
        ws.set_column(c, c, w)
    ws.set_row(0, 28); ws.set_row(1, 34)
    for c in range(13):
        ws.write_blank(0, c, None, titol)
    ws.write_formula('A1', '=IF(B3="","Projecte",B3&" · "&B4)', titol)
    boto(ws, 'A2', '← Resum', 'AnarAlResum', 85)
    boto(ws, 'B2', '+ Nova tasca', 'NovaTasca', 115)
    boto(ws, 'B2', 'Eliminar tasca', 'EliminarTasca', 115, 122)
    ent = fmt(font_color='#0000FF', bg_color=GROC, **B)
    for i, (t, v) in enumerate([('Codi', codi), ('Nom', nom), ('Responsable', resp), ('Client', client)]):
        ws.write(2 + i, 0, t, etiq); ws.write(2 + i, 1, v, ent)
    ws.data_validation('B5', {'validate': 'list', 'source': '=LlistaPersones', 'error_type': 'warning', 'show_error': False})
    r = lambda c: f'{c}${F1}:{c}${FN}'
    kp = [('Data inici', f'=IF(COUNT({r("D")})=0,"",MIN({r("D")}))', DATA),
          ('Data fi prevista', f'=IF(COUNT({r("E")})=0,"",MAX({r("E")}))', DATA),
          ('Total tasques', f'=COUNTA({r("B")})', '0'),
          ('Estat projecte', '=IF(F4=0,"Sense tasques",IF(J4=F4,"Finalitzat",IF(I4+J4>0,"En curs","Pendent")))', '0'),
          ('Pendents', '=F4-I4-J4', '0'),
          ('En curs', f'=COUNTIFS({r("B")},"<>",{r("G")},"En curs")', '0'),
          ('Finalitzades', f'=COUNTIFS({r("B")},"<>",{r("G")},"Finalitzada")', '0'),
          ('% Finalitzat', '=IF(F4=0,0,J4/F4)', '0%'),
          ('Tasques retardades (obertes)', f'=COUNTIFS({r("B")},"<>",{r("G")},"<>Finalitzada",{r("I")},">0")', '0'),
          ('Retard màxim (dies, obertes)', f'=SUMPRODUCT(MAX(({r("B")}<>"")*({r("G")}<>"Finalitzada")*{r("I")}))', '0')]
    ws.set_row(2, 28); ws.set_row(3, 22)
    for i, (t, f, nf) in enumerate(kp):
        ws.write(2, 3 + i, t, kcap); ws.write_formula(3, 3 + i, f, kval(nf))
    estats(ws, 'G4', 'Finalitzat')
    ws.conditional_format('L4:M4', {'type': 'cell', 'criteria': '>', 'value': 0, 'format': vermell})
    ws.write('D6', 'Groc = dades a omplir · Gris = càlcul automàtic. El retard es compta en dies naturals.', fmt(italic=True, font_size=9, font_color='#595959'))
    ws.set_row(7, 32)
    for c, t in enumerate(['ID', 'Tasca', 'Responsables', 'Data inici', 'Data fi prevista', 'Durada (dies)', 'Estat', 'Data fi real',
                           'Retard (dies)', 'Predecessores', 'Successores', 'Avisos', 'Observacions']):
        ws.write(7, c, t, cap)
    i_ = dict(bg_color=GROC, font_color='#0000FF', **B)
    a_ = dict(bg_color=GRIS, **B)
    tx, ce = dict(text_wrap=True), dict(align='center')
    fs = [fmt(**a_, **ce), fmt(**i_, **tx), fmt(**i_, **tx), fmt(**i_, **ce, num_format=DATA), fmt(**i_, **ce, num_format=DATA),
          fmt(**a_, **ce, num_format='0'), fmt(**i_, **ce), fmt(**i_, **ce, num_format=DATA), fmt(**a_, **ce, num_format=NOZERO),
          fmt(**i_, **ce, num_format='@'), fmt(**a_, **ce, num_format='@'), fmt(**a_, **tx), fmt(**i_, **tx)]
    for f in range(F1, FN + 1):
        t = tasques[f - F1] if f - F1 < len(tasques) else None
        vals = [None] * 13
        if t:
            tasca, rs, di, df, est, fr, pr, su, av, ob = t
            vals = [f'T{f - F1 + 1:02d}', tasca, rs, di, df, None, est, fr, None, pr, su, av, ob]
        for c, v in enumerate(vals):
            if c == 5:
                ws.write_formula(f - 1, c, f'=IF(OR(D{f}="",E{f}=""),"",E{f}-D{f}+1)', fs[c])
            elif c == 8:
                ws.write_formula(f - 1, c, f'=IF(E{f}="",0,IF(G{f}="Finalitzada",IF(H{f}="",0,MAX(0,H{f}-E{f})),MAX(0,TODAY()-E{f})))', fs[c])
            elif v in (None, ''):
                ws.write_blank(f - 1, c, None, fs[c])
            elif isinstance(v, date):
                ws.write_datetime(f - 1, c, v, fs[c])
            else:
                ws.write_string(f - 1, c, v, fs[c])
    ws.data_validation(f'C{F1}:C{FN}', {'validate': 'list', 'source': '=LlistaPersones', 'show_error': False,
                       'input_title': 'Responsables', 'input_message': "Tria una persona per afegir-la. Si ja hi és, es treu."})
    ws.data_validation(f'G{F1}:G{FN}', {'validate': 'list', 'source': ['Pendent', 'En curs', 'Finalitzada'],
                       'error_title': 'Estat', 'error_message': 'Tria Pendent, En curs o Finalitzada.'})
    for c in 'DEH':
        ws.data_validation(f'{c}{F1}:{c}{FN}', {'validate': 'date', 'criteria': '>=', 'value': date(2000, 1, 1),
                           'error_title': 'Data', 'error_message': 'Escriu una data vàlida (dd/mm/aaaa).'})
    ws.data_validation(f'J{F1}:J{FN}', {'validate': 'any', 'input_title': 'Predecessores',
                       'input_message': "IDs de les tasques que han d'acabar abans. Ex.: T01, T03 (o 1,3)"})
    estats(ws, f'G{F1}:G{FN}', 'Finalitzada')
    ws.conditional_format(f'I{F1}:I{FN}', {'type': 'cell', 'criteria': '>', 'value': 0, 'format': vermell})
    ws.conditional_format(f'L{F1}:L{FN}', {'type': 'text', 'criteria': 'begins with', 'value': 'En espera', 'format': suau, 'stop_if_true': True})
    ws.conditional_format(f'L{F1}:L{FN}', {'type': 'no_blanks', 'format': taronja})
    ws.autofilter(7, 0, FN - 1, 12)
    ws.freeze_panes(8, 2)
    pagina(ws, 8)


projecte(fulles['Plantilla'])
fulles['Plantilla'].hide()
projecte(fulles[noms[4]], 'P001', 'Nova pàgina web', 'Anna Puig', 'Client exemple SL', [
    ('Recollida de requisits', 'Anna Puig', D(11, 30, 2026), D(12, 9, 2026), 'Finalitzada', D(12, 11, 2026), '', 'T02, T03', '', 'Dades d\'exemple'),
    ('Disseny gràfic', 'Marc Serra', D(12, 14, 2026), D(12, 22, 2026), 'En curs', None, 'T01', 'T04', '', ''),
    ('Redacció de continguts', 'Laia Vidal; Anna Puig', D(12, 14, 2026), D(1, 15), 'En curs', None, 'T01', 'T04', '', ''),
    ('Programació', 'Marc Serra; Jordi Roca', D(1, 18), D(2, 12), 'Pendent', None, 'T02, T03', 'T05', 'En espera de T02, T03', ''),
    ('Proves i publicació', 'Jordi Roca', D(2, 15), D(2, 26), 'Pendent', None, 'T04', '', 'En espera de T04', ''),
])
projecte(fulles[noms[5]], 'P002', "Trasllat d'oficina", 'Laia Vidal', 'Intern', [
    ('Pressupostos de mudança', 'Laia Vidal', D(1, 11), D(1, 22), 'Pendent', None, '', 'T02', '', ''),
    ('Preparar el nou espai', 'Jordi Roca; Laia Vidal', D(1, 25), D(2, 19), 'Pendent', None, 'T01', 'T03', 'En espera de T01', ''),
    ('Mudança', 'Laia Vidal; Marc Serra', D(2, 22), D(2, 24), 'Pendent', None, 'T02', '', 'En espera de T02', ''),
])

# ---------- Resum ----------
ws = fulles['Resum']
for c, w in enumerate([10, 34, 20, 20, 12, 12, 14, 10, 10, 10, 12, 13, 12, 13]):
    ws.set_column(c, c, w)
ws.set_row(0, 28); ws.set_row(1, 34); ws.set_row(3, 28); ws.set_row(4, 24); ws.set_row(6, 32)
for c in range(14):
    ws.write_blank(0, c, None, titol)
ws.write('A1', 'Resum de projectes', titol)
boto(ws, 'A2', '+ Nou projecte', 'NouProjecte')
boto(ws, 'B2', 'Eliminar projecte', 'EliminarProjecte', 130, 70)
boto(ws, 'C2', 'Actualitzar tot', 'ActualitzarTot', 130, 10)
ws.write('M2', 'Avui', fmt(align='right', bold=True)); ws.write_formula('N2', '=TODAY()', fmt(align='center', num_format=DATA))
rr = lambda c: f'{c}{R1}:{c}{RN}'
for i, (t, f, nf) in enumerate([
        ('Projectes', f'=SUMPRODUCT(--({rr("A")}<>""))', '0'), ('Projectes en curs', f'=COUNTIF({rr("G")},"En curs")', '0'),
        ('Projectes finalitzats', f'=COUNTIF({rr("G")},"Finalitzat")', '0'),
        ('Total tasques', f'=SUM({rr("H")})', '0'), ('Pendents', f'=SUM({rr("I")})', '0'), ('En curs', f'=SUM({rr("J")})', '0'),
        ('Finalitzades', f'=SUM({rr("K")})', '0'), ('% Finalitzat', f'=IF(E5=0,0,H5/E5)', '0%'),
        ('Retardades', f'=SUM({rr("M")})', '0'), ('Retard màx. (dies)', f'=MAX({rr("N")},0)', '0')]):
    ws.write(3, 1 + i, t, kcap); ws.write_formula(4, 1 + i, f, kval(nf))
ws.conditional_format('J5:K5', {'type': 'cell', 'criteria': '>', 'value': 0, 'format': vermell})
for c, t in enumerate(['Codi', 'Projecte', 'Responsable', 'Client', 'Data inici', 'Data fi prevista', 'Estat', 'Total tasques', 'Pendents',
                       'En curs', 'Finalitzades', '% Finalitzat', 'Retardades (obertes)', 'Retard màxim (dies)']):
    ws.write(6, c, t, cap)
ce = dict(align='center')
rf = [fmt(bold=True, **ce), fmt(font_color='#0563C1', underline=1), fmt(), fmt(), fmt(num_format=DATA, **ce), fmt(num_format=DATA, **ce), fmt(**ce)] \
    + [fmt(num_format='0', **ce)] * 4 + [fmt(num_format='0%', **ce)] + [fmt(num_format='0', **ce)] * 2
for f in range(R1, RN + 1):
    k = f - R1
    for c in range(14):
        if k < 2:
            n = noms[4 + k]
            ref = ['$B$3&""', None, '$B$5&""', '$B$6&""'] + [x for x in ('$D$4', '$E$4', '$G$4', '$F$4', '$H$4', '$I$4', '$J$4', '$K$4', '$L$4', '$M$4')]
            s = f"=HYPERLINK(\"#'{n}'!A1\",'{n}'!$B$4&\"\")" if c == 1 else f"='{n}'!{ref[c]}"
            ws.write_formula(f - 1, c, s, rf[c])
        else:
            ws.write_blank(f - 1, c, None, rf[c])
zona = f'A{R1}:N{RN}'
estats(ws, rr('G'), 'Finalitzat')
ws.conditional_format(rr('L'), {'type': 'data_bar', 'bar_color': '#A9D18E', 'bar_solid': True, 'min_type': 'num', 'min_value': 0, 'max_type': 'num', 'max_value': 1})
ws.conditional_format(f'M{R1}:N{RN}', {'type': 'cell', 'criteria': '>', 'value': 0, 'format': vermell})
ws.conditional_format(zona, {'type': 'formula', 'criteria': f'=$A{R1}<>""', 'format': wb.add_format({'border': 1, 'border_color': VORA})})
ws.autofilter(6, 0, RN - 1, 13)
ws.freeze_panes(7, 2)
pagina(ws, 7)

# ---------- Persones ----------
ws = fulles['Persones']
ws.set_column(0, 1, 30); ws.set_column(2, 2, 36); ws.set_row(0, 28)
for c in range(3):
    ws.write_blank(0, c, None, titol)
ws.write('A1', 'Persones', titol)
ws.write('A2', "Aquesta llista alimenta els desplegables de responsables. Escriu-hi l'equip sense deixar files buides (màxim 100). Els noms actuals són d'exemple.",
         fmt(italic=True, font_color='#595959'))
for c, t in enumerate(['Nom', 'Càrrec', 'Correu']):
    ws.write(3, c, t, cap)
ent = fmt(font_color='#0000FF', bg_color=GROC, **B)
ex = [('Anna Puig', 'Cap de projecte'), ('Marc Serra', 'Disseny'), ('Laia Vidal', 'Administració'), ('Jordi Roca', 'Tècnic')]
for i in range(100):
    for c in range(3):
        v = ex[i][c] if i < len(ex) and c < 2 else ''
        ws.write(4 + i, c, v, ent)
ws.freeze_panes(4, 0)

# ---------- Instruccions ----------
ws = fulles['Instruccions']
ws.set_column(0, 0, 26); ws.set_column(1, 1, 105); ws.set_row(0, 28)
ws.write('A1', 'Instruccions', titol); ws.write_blank('B1', None, titol)
k, v = fmt(bold=True, valign='top'), fmt(text_wrap=True, valign='top')
for i, (a, b) in enumerate([
    ('Activar les macros', "Si el fitxer ve d'Internet o del correu: tanca'l, botó dret sobre el fitxer > Propietats > marca «Desbloqueja» > D'acord. En obrir-lo, prem «Habilita el contingut»."),
    ('Començar', "Omple la fulla Persones amb el teu equip. Els projectes P001 i P002 són exemples: elimina'ls amb «Eliminar projecte» quan ja no et calguin."),
    ('Crear un projecte', "Resum > «+ Nou projecte». Es crea una fulla nova amb codi propi i s'afegeix sola al resum."),
    ('Afegir una tasca', "«+ Nova tasca», o escriu directament el nom a la primera fila lliure. L'ID (T01, T02…) i l'estat Pendent es posen sols. Fins a 200 tasques per projecte."),
    ('Diversos responsables', "Tria les persones una per una al desplegable: s'hi van afegint. Si tornes a triar una persona que ja hi és, es treu. Per començar de nou, buida la cel·la."),
    ('Estat', "Pendent, En curs o Finalitzada. En finalitzar, la data fi real s'omple amb la data d'avui (la pots corregir). Si escrius una data fi real, l'estat passa a Finalitzada."),
    ('Retard', "En dies naturals. Tasca oberta: avui menys la data fi prevista. Tasca finalitzada: data fi real menys data fi prevista. Buit = sense retard."),
    ('Predecessores', "Tasques que han d'acabar abans que comenci aquesta. Pots escriure «1,3» o «T01, T03»."),
    ('Successores', "Tasques que depenen d'aquesta. S'omple sola a partir de les predecessores; no cal escriure-hi."),
    ('Avisos', "Indica si la tasca espera una predecessora, si s'ha iniciat o comença abans d'hora, si hi ha una dependència circular o una tasca que no existeix."),
    ('Resum', "«Retardades» i «Retard màxim» només compten tasques obertes. «% Finalitzat» és tasques finalitzades / total de tasques. Clica el nom del projecte per obrir-lo."),
    ('Colors', "Groc = cel·les a omplir. Gris = càlcul automàtic, no s'hi escriu."),
    ('Limitació', "Després d'un canvi fet per una macro, Excel no permet desfer (Ctrl+Z). Fes còpies del fitxer periòdicament."),
]):
    ws.write(2 + i, 0, a, k); ws.write(2 + i, 1, b, v); ws.set_row(2 + i, 32)

# ---------- VBA ----------
llegeix = lambda n: open(os.path.join(DIR, 'vba', n), encoding='utf-8').read()
mods = [('ThisWorkbook', 'workbook', llegeix('ThisWorkbook.cls'))]
mods += [(w.vba_codename, 'sheet', '') for w in fulles.values()]
mods += [(n, 'module', llegeix(n + '.bas')) for n in ('modProjectes', 'modTasques')]
binf = os.path.join(DIR, 'vbaProject.bin')
open(binf, 'wb').write(vba_bin.build(mods))
wb.add_vba_project(binf)
fulles['Resum'].activate()
wb.close()
os.remove(binf)
print(OUT)
