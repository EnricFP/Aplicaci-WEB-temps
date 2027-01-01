import contextlib
import io
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D
from pathlib import Path
from types import SimpleNamespace as NS

from ib_async import ContractDetails, PriceIncrement, Stock

import aportacio as a

ARA = datetime(2027, 1, 4, 10, 0, tzinfo=timezone.utc)  # dilluns, 11:00 a Berlín


class IBFals:
    """Imita les crides d'IBKR. `final` és (estat, accions executades, preu)."""

    def __init__(self, compte="DU123", preu=60.0, final=("Filled", None, 60.1)):
        self.compte, self.preu, self.final = compte, preu, final
        self.ordres, self.cancelades = [], 0

    def managedAccounts(self):
        return [self.compte]

    def reqContractDetails(self, _):
        return [ContractDetails(
            contract=Stock("VWCE", "SMART", "EUR"), longName="Fons", timeZoneId="Europe/Berlin",
            liquidHours="20270104:0900-20270104:1730;20270105:CLOSED",
            validExchanges="SMART,IBIS2", marketRuleIds="7,8")]

    def reqMarketRule(self, _):
        return [PriceIncrement(0, 0.01), PriceIncrement(50, 0.02)]

    def reqMarketDataType(self, _):
        pass

    def reqTickers(self, _):
        return [NS(marketPrice=lambda: self.preu)]

    def placeOrder(self, _, ordre):
        self.ordres.append(ordre)
        estat, n, preu = self.final
        n = ordre.totalQuantity if n is None else n
        self.op = NS(orderStatus=NS(status=estat, filled=n, avgFillPrice=preu), filled=lambda: n)
        return self.op

    def cancelOrder(self, _):
        self.cancelades += 1
        if self.op.orderStatus.status == "Submitted":
            self.op.orderStatus.status = "Cancelled"

    def sleep(self, _):
        pass


class Proves(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.dir = Path(t.name)
        self.c = {"cada": "mes", "import": D(200), "simbol": "VWCE", "borsa_principal": "IBIS2",
                  "divisa": "EUR", "marge_limit_pct": D("0.5"), "espera_segons": 2}

    def corre(self, ib, executa=True, ara=ARA):
        with contextlib.redirect_stdout(io.StringIO()):
            a.aporta(ib, self.c, self.dir, executa, ara)

    def estat(self):
        return json.loads((self.dir / "estat.json").read_text())

    def test_compra_i_no_repeteix(self):
        ib = IBFals()
        self.corre(ib)
        self.corre(ib)
        self.assertEqual([(o.totalQuantity, o.lmtPrice) for o in ib.ordres], [(D(3), D("60.30"))])
        self.assertEqual(D(self.estat()["saldo"]), D("19.7"))

    def test_prova_no_envia_ni_desa(self):
        ib = IBFals()
        self.corre(ib, executa=False)
        self.assertEqual(ib.ordres, [])
        self.assertFalse((self.dir / "estat.json").exists())

    def test_rebutja_compte_real(self):
        ib = IBFals(compte="U123")
        with self.assertRaises(a.Atura):
            self.corre(ib)
        self.assertEqual(ib.ordres, [])

    def test_rebutja_port_real(self):
        cami = self.dir / "config.json"
        cami.write_text(json.dumps({"port": 4001}))
        with self.assertRaises(a.Atura):
            a.llegeix_config(cami)

    def test_exemple_valid(self):
        a.llegeix_config(a.CARPETA / "config.exemple.json")

    def test_acumula_si_no_arriba(self):
        ib = IBFals(preu=300.0, final=("Filled", None, 300.0))
        self.corre(ib)
        self.assertEqual(ib.ordres, [])
        self.c["import"] = D(250)
        ib.reqContractDetails = self.obert(ib.reqContractDetails)
        self.corre(ib, ara=ARA + timedelta(days=31))
        self.assertEqual(len(ib.ordres), 1)
        self.assertEqual(D(self.estat()["saldo"]), D(150))

    def obert(self, original):
        def f(x):
            d = original(x)
            d[0].liquidHours = "20270204:0900-20270204:1730"
            return d
        return f

    def test_borsa_tancada(self):
        ib = IBFals()
        self.corre(ib, ara=ARA + timedelta(days=1))
        self.assertEqual(ib.ordres, [])

    def test_execucio_parcial_cancela_la_resta(self):
        ib = IBFals(final=("Submitted", 1, 60.0))
        self.corre(ib)
        self.assertEqual(ib.cancelades, 1)
        self.assertEqual(D(self.estat()["saldo"]), D(140))
        self.assertIsNone(self.estat()["pendent"])

    def test_resultat_desconegut_bloqueja_fins_resoldre(self):
        ib = IBFals(final=("PendingCancel", 0, 0))
        for _ in range(2):
            with self.assertRaises(a.Atura):
                self.corre(ib)
        self.assertEqual(len(ib.ordres), 1)
        with contextlib.redirect_stdout(io.StringIO()):
            a.resol(self.dir, "3", "60")
        self.assertEqual(D(self.estat()["saldo"]), D(20))

    def test_sense_preu(self):
        for preu in (None, float("nan"), -1):
            with self.assertRaises(a.Atura):
                self.corre(IBFals(preu=preu))

    def test_setmana_iso(self):
        self.assertEqual(a.periode(datetime(2027, 1, 1), "setmana"), "2026-S53")


if __name__ == "__main__":
    unittest.main()
