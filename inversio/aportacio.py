"""Aportació periòdica a Interactive Brokers, NOMÉS en comptes de simulació.

Cada mes (o setmana) suma un import al saldo i compra les accions senceres que hi
càpiguen. El que sobra queda per a la vegada següent. Pensat per executar-se cada dia.

    python aportacio.py            mostra què faria, sense enviar res
    python aportacio.py --executa  envia l'ordre al compte de simulació
"""

import argparse
import csv
import json
import math
import os
import sys
from datetime import datetime, timezone
from decimal import ROUND_DOWN, Decimal
from pathlib import Path

from ib_async import IB, LimitOrder, Stock

CARPETA = Path(__file__).resolve().parent
PORTS_SIMULACIO = {4002, 7497}  # IB Gateway i TWS, en mode simulació
CLIENT_ID = 27  # fix: IBKR rebutja una segona execució simultània
ESTATS_FINALS = {"Filled", "Cancelled", "ApiCancelled"}


class Atura(Exception):
    """Cal que una persona ho miri abans de continuar."""


# --- Configuració i estat ---


def llegeix_config(cami):
    if not cami.exists():
        raise Atura(f"Falta {cami.name}. Copia config.exemple.json i adapta'l.")
    c = json.loads(cami.read_text(encoding="utf-8"))
    if c["port"] not in PORTS_SIMULACIO:
        raise Atura(f"El port {c['port']} no és de simulació (4002 o 7497).")
    if c["cada"] not in ("mes", "setmana"):
        raise Atura('"cada" ha de ser "mes" o "setmana".')
    c["import"] = Decimal(str(c["import"]))
    c["marge_limit_pct"] = Decimal(str(c["marge_limit_pct"]))
    if not (c["import"].is_finite() and c["import"] > 0):
        raise Atura('"import" ha de ser més gran que 0.')
    if not 0 <= c["marge_limit_pct"] <= 5:
        raise Atura('"marge_limit_pct" ha d\'estar entre 0 i 5.')
    return c


def llegeix_estat(cami):
    if not cami.exists():
        return {"saldo": "0", "ultim_periode": None, "pendent": None}
    return json.loads(cami.read_text(encoding="utf-8"))


def desa_estat(cami, estat):
    temporal = cami.with_name(cami.name + ".tmp")
    with open(temporal, "w", encoding="utf-8") as f:
        json.dump(estat, f, indent=2)
        f.flush()
        os.fsync(f.fileno())
    os.replace(temporal, cami)


# --- Càlculs ---


def periode(data, cada):
    if cada == "mes":
        return data.strftime("%Y-%m")
    any_iso, setmana, _ = data.isocalendar()
    return f"{any_iso}-S{setmana:02d}"


def preu_limit(preu, marge_pct, increments):
    """Preu màxim a pagar, arrodonit avall a un valor que la borsa accepti."""
    limit = preu * (1 + marge_pct / 100)
    pas = next(p for des_de, p in reversed(increments) if des_de <= limit)
    return (limit / pas).to_integral_value(ROUND_DOWN) * pas


# --- Interactive Brokers ---


def compte_simulacio(ib):
    comptes = ib.managedAccounts()
    if len(comptes) != 1 or not comptes[0].startswith("DU"):
        raise Atura("El compte connectat no és un únic compte de simulació (DU...).")
    return comptes[0]


def busca_valor(ib, c):
    valor = Stock(c["simbol"], "SMART", c["divisa"], primaryExchange=c["borsa_principal"])
    detalls = ib.reqContractDetails(valor)
    if len(detalls) != 1:
        raise Atura(f"IBKR ha trobat {len(detalls)} valors per a {c['simbol']}; n'hi ha d'haver 1.")
    return detalls[0]


def increments_preu(ib, detall):
    borses = detall.validExchanges.split(",")
    regles = detall.marketRuleIds.split(",")
    regla = dict(zip(borses, regles)).get("SMART")
    files = ib.reqMarketRule(int(regla)) if regla else None
    if files:
        return sorted((Decimal(str(f.lowEdge)), Decimal(str(f.increment))) for f in files)
    if not detall.minTick:
        raise Atura("IBKR no ha informat dels increments de preu.")
    return [(Decimal(0), Decimal(str(detall.minTick)))]


def preu_actual(ib, contracte):
    ib.reqMarketDataType(3)  # en temps real si hi ha subscripció; si no, endarrerit
    tickers = ib.reqTickers(contracte)
    preu = tickers[0].marketPrice() if tickers else None
    if preu is None or not math.isfinite(preu) or preu <= 0:
        raise Atura("No hi ha cap preu disponible ara mateix.")
    return Decimal(str(preu))


def compra(ib, c, contracte, compte, quantitat, limit, ref):
    """Envia l'ordre i retorna (accions comprades, preu mitjà)."""
    ordre = LimitOrder(
        "BUY", quantitat, limit,
        account=compte, tif="DAY", outsideRth=False, orderRef=ref,
    )
    operacio = ib.placeOrder(contracte, ordre)

    def espera(segons):
        for _ in range(segons):
            if operacio.orderStatus.status in ESTATS_FINALS:
                return True
            ib.sleep(1)
        return operacio.orderStatus.status in ESTATS_FINALS

    if not espera(c["espera_segons"]):
        ib.cancelOrder(ordre)
        if not espera(30):
            raise Atura("L'ordre no s'ha pogut tancar.")
    ib.sleep(1)  # deixa arribar les últimes execucions
    estat = operacio.orderStatus
    comprades = int(max(estat.filled or 0, operacio.filled() or 0))
    preu = Decimal(str(estat.avgFillPrice)) if estat.avgFillPrice else limit
    return comprades, preu


# --- Execució ---


def tanca_pendent(carpeta, estat, comprades, preu):
    """Descompta del saldo el que s'ha comprat i ho apunta al registre."""
    ordre = estat["pendent"]
    if comprades:
        estat["saldo"] = str(Decimal(estat["saldo"]) - comprades * preu)
    estat["pendent"] = None
    desa_estat(carpeta / "estat.json", estat)
    if comprades:
        registre = carpeta / "registre.csv"
        nou = not registre.exists()
        with open(registre, "a", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            if nou:
                w.writerow(["ordre", "valor", "accions", "preu", "saldo_restant"])
            w.writerow([ordre["ref"], ordre["simbol"], comprades, preu, estat["saldo"]])


def aporta(ib, c, carpeta, executa, ara):
    compte = compte_simulacio(ib)
    estat = llegeix_estat(carpeta / "estat.json")
    if estat["pendent"]:
        p = estat["pendent"]
        raise Atura(
            f"No se sap com va acabar l'ordre {p['ref']} ({p['quantitat']} accions).\n"
            "Mira-ho a TWS, cancel·la-la si encara és oberta i executa:\n"
            "  python aportacio.py --resol ACCIONS_COMPRADES PREU_MITJA   (0 0 si cap)"
        )

    actual = periode(ara.astimezone(), c["cada"])
    if estat["ultim_periode"] != actual:
        estat["saldo"] = str(Decimal(estat["saldo"]) + c["import"])
        estat["ultim_periode"] = actual
        if executa:
            desa_estat(carpeta / "estat.json", estat)
    saldo = Decimal(estat["saldo"])
    print(f"Període {actual}. Saldo per invertir: {saldo:.2f} {c['divisa']}")

    detall = busca_valor(ib, c)
    if not any(s.start <= ara < s.end for s in detall.liquidSessions()):
        print("La borsa és tancada. No es compra res.")
        return

    preu = preu_actual(ib, detall.contract)
    limit = preu_limit(preu, c["marge_limit_pct"], increments_preu(ib, detall))
    quantitat = int(saldo // limit)
    print(f"{c['simbol']} ({detall.longName}): preu {preu}, límit {limit}")
    if quantitat < 1:
        print("El saldo no arriba per a una acció. S'acumula per a la propera vegada.")
        return
    if not executa:
        print(f"PROVA: compraria {quantitat} accions. Afegeix --executa per enviar l'ordre.")
        return

    # Es desa abans d'enviar: si el programa cau a mig fer, no es compra dues vegades.
    ref = f"aportacio-{ara:%Y%m%dT%H%M%S}"
    estat["pendent"] = {"ref": ref, "simbol": c["simbol"], "quantitat": quantitat}
    desa_estat(carpeta / "estat.json", estat)
    comprades, mitjana = compra(ib, c, detall.contract, compte, quantitat, limit, ref)
    tanca_pendent(carpeta, estat, comprades, mitjana)
    print(f"Comprades {comprades} de {quantitat} accions. Saldo restant: {Decimal(estat['saldo']):.2f}")


def resol(carpeta, accions, preu):
    estat = llegeix_estat(carpeta / "estat.json")
    if not estat["pendent"]:
        raise Atura("No hi ha cap ordre pendent.")
    comprades, preu = int(accions), Decimal(preu)
    if not 0 <= comprades <= estat["pendent"]["quantitat"] or (comprades and not preu > 0):
        raise Atura("Les accions o el preu no quadren amb l'ordre pendent.")
    tanca_pendent(carpeta, estat, comprades, preu)
    print(f"Fet. Saldo restant: {Decimal(estat['saldo']):.2f}")


def main():
    parser = argparse.ArgumentParser(description="Aportació periòdica en simulació")
    parser.add_argument("--executa", action="store_true", help="envia l'ordre de simulació")
    parser.add_argument("--resol", nargs=2, metavar=("ACCIONS", "PREU"),
                        help="tanca a mà una ordre de resultat desconegut")
    args = parser.parse_args()
    ib = IB()
    try:
        if args.resol:
            resol(CARPETA, *args.resol)
            return 0
        c = llegeix_config(CARPETA / "config.json")
        ib.connect(c["host"], c["port"], clientId=CLIENT_ID, timeout=15, readonly=not args.executa)
        aporta(ib, c, CARPETA, args.executa, datetime.now(timezone.utc))
        return 0
    except Atura as e:
        print(f"ATURAT: {e}", file=sys.stderr)
    except (OSError, TimeoutError) as e:
        print(f"ATURAT: no hi ha connexió amb IBKR. És obert TWS o IB Gateway? ({e})", file=sys.stderr)
    finally:
        ib.disconnect()
    return 1


if __name__ == "__main__":
    sys.exit(main())
