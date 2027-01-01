# Aportació periòdica a Interactive Brokers (simulació)

Cada mes (o setmana) suma un import fix a un saldo i compra les accions senceres que hi
càpiguen del valor que triïs. El que sobra s'acumula. **Només compra, i només en comptes
de simulació**: es nega a operar si el port o el compte no ho són.

## Preparació

S'ha d'executar a l'ordinador o servidor on tinguis obert TWS o IB Gateway.

1. Obre IB Gateway o TWS i entra amb l'usuari de **simulació** (*paper trading*).
2. A la configuració de l'API, desactiva **Read-Only API**. A TWS, activa també
   **Enable ActiveX and Socket Clients**.
3. Amb Python 3.10 o posterior, des d'aquesta carpeta:

   ```
   python -m pip install -r requirements.txt
   ```

4. Copia `config.exemple.json` com a `config.json` i adapta'l. El valor que hi surt és un
   exemple, no una recomanació.

| Camp | Què és |
|---|---|
| `port` | 4002 per a IB Gateway, 7497 per a TWS |
| `cada` | `mes` o `setmana` |
| `import` | Quant s'aporta cada període, en la divisa del valor |
| `simbol`, `borsa_principal`, `divisa` | Com identifica IBKR el valor |
| `marge_limit_pct` | Quant per sobre del preu actual s'accepta pagar, com a màxim |
| `espera_segons` | Temps abans de cancel·lar el que no s'hagi comprat |

## Ús

```
python aportacio.py            # mostra què faria, sense enviar res
python aportacio.py --executa  # envia l'ordre al compte de simulació
```

Per automatitzar-ho, programa la segona ordre **cada dia feiner en horari de borsa**, amb
el Programador de tasques de Windows o `cron`. Cada període només suma l'import una vegada.
Si un dia no pot comprar, ho torna a provar l'endemà. Exemple de `cron`, a les 11:00:

```
0 11 * * 1-5 cd /camí/a/inversio && python3 aportacio.py --executa >> sortida.log 2>&1
```

Les compres queden a `registre.csv` i el saldo a `estat.json`. No es pugen a GitHub.

## A tenir en compte

- El saldo és un càlcul del programa: no comprova els diners del compte ni descompta les
  comissions. Amb imports petits, la comissió mínima pot pesar molt.
- Si no s'executa cap dia d'un període, aquella aportació no es recupera.
- Sense subscripció a dades de mercat, el preu pot anar endarrerit uns 15 minuts.
- Si el programa no sap com va acabar una ordre, s'atura i explica com resoldre-ho.

## Proves

```
python -m unittest
```
