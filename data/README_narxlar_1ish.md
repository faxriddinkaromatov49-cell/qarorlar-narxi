# narxlar_1ish.csv: car prices for the "price in years of income" measure

One row per country, model, trim and year (2018-2026), as of 17 December 2026.

## What is in the file
- `measure`: which measure the row is for.
  - B: the cheapest new locally made car (Uzbekistan, Malaysia).
  - A1: the Chevrolet Cobalt in Uzbekistan and Kazakhstan.
- `price`, `currency`: the list price with taxes, as announced. An empty price means no value was found that meets the rules. Nothing is estimated or filled in.
- `price_date`, `days_from_1_july`: the date the price applies, and its distance from 1 July of that year.
  - The rule takes the price in effect on 1 July.
  - Failing that, it takes the nearest dated price within 6 months.
- `source_type`: the kind of source.
  - 1 = official distributor price list, or a public archive copy of one.
  - 2 = a news report that names the distributor and the date the price applies.
  - 3 = a company representative's statement.
- `source_url`, `access_date`: where the price was read, and when.
- `flags`: notes on how the rules were applied (for example, trim not fully confirmed).

## Income and exchange rates
Income and exchange rates come from the World Bank's World Development Indicators:
- NY.GDP.PCAP.CN: GDP per person in local currency.
- PA.NUS.FCRF: official exchange rate, yearly average.

The version used is the one updated on 16 December 2026. There are no values for 2026 yet.

## Who did what
AI agents collected and checked the prices. The author also opened the sources and checked the car prices in the calculator and in the five-year table. The author chose the questions and the measurement rules, and decided every question about how to apply them.

## Licence
CC BY 4.0. Credit: "Qarorlar narxi" and the site address.

## Correction, 18 December 2026
- Malaysia 2018 (Perodua Axia E MT, RM22,622) was blanked by mistake on 17 December when the Uzbek 2018 value was removed. It is restored. The Uzbekistan-Malaysia ratio (RB) is unchanged, because Uzbekistan 2018 still has no value.
- The years when the cheapest Uzbek model changes are flagged in the flags column: 2019 (Matiz to Spark) and 2023 (Spark to Cobalt).
- Extra-check prices (other cars) are in `sezgirlik_1ish.csv`; the World Bank's older version (last updated 11 November 2026) is in `wdi_2026-11-11.csv`. See `kod/README.md`.
