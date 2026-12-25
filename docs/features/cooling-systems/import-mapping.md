# Import mapping: `Deye fan frame.xlsx` → cooling-systems

Read-only survey of the workbook structure (sheet names, header cells, fill colours). No customer names, phone numbers, addresses or tracking numbers are copied here. The pure rules live in `src/modules/import/domain/` (`map-rows.ts`, `report.ts`); reading the file and writing to the database belong to T23.

## Sheets

| Sheet | Content | Used by the import |
|---|---|---|
| `Замовлення` | Component blocks side by side (rows 5–6 are headers) and the order list | Yes: batches and orders |
| `Аналіз` | Summary figures, e.g. a "sold in total" cell reading "61 комплект" | No; used only to compare totals (see Open questions) |
| `Черга` | A queue sheet with a few rows | No (open question) |

## `Замовлення`: component blocks (batches)

Header row 6, block titles in row 5. Every block has the same columns: `#`, `Назва`, `Магазин`, `Кількість`, `Ціна за шт`, `Ціна`, `Залишок`.

| Block title (row 5) | Columns | `BatchCategory` |
|---|---|---|
| Кулери | C–I | `cooler` |
| Плати керування | O–U | `controller` |
| Блоки живлення | AA–AG | `psu` |
| Додатки | AM–AS | `extra` |

| Sheet column | Field of `BatchSourceRow` | Note |
|---|---|---|
| `Назва` | `name` | |
| `Магазин` | `store` | store name as written; the import reuses or creates the store |
| `Кількість` | `quantity` | may be empty → initial quantity = remainder, flagged in the report |
| `Ціна за шт` | `unitPriceKop` | converted to integer kopecks, no floats |
| `Залишок` | `remaining` | |
| row colour | `color` | green `FF00FF00` = used up, yellow `FFFFFF00` = something left; a colour that contradicts the remainder, or any other colour, goes to `pending` |
| none | `purchaseDate` | the sheet has no date column; batches are ordered by row, oldest first (`position`) |

## `Замовлення`: order list

Block title `Замовлення` at `AY5`, header row 6.

| Sheet column | Header | Field of `OrderSourceRow` |
|---|---|---|
| AY | `#` | `orderNumber` (kept as written, never renumbered) |
| AZ | `Назва` | `title` (stored in `orders.title`, shown on the card of a transferred order) |
| BA | `Джерело` | `sourceName` |
| BC | `3д Друк` | part of cost, not stored separately for imported orders |
| BH | `Собівартість` | `costKop` as written |
| BI | `Продано` | `saleKop` |
| BJ | `Націнка` | **not read.** Decision of the owner (2026-12-25, review R4): the profit of a transferred order is priced once, at the transfer, by the order rule — sale × the order's own coefficient − cost (`CONTEXT.md`, ADR-0005) — and then stays as stored (AC-40, AC-51). The sheet's `Націнка` is sale − cost *before* the coefficient, so it would show a profit the system never computes |
| BK | `Націнка %` | not imported |
| BL | `Клієнт` | `customerName` (optional) |
| BO | `ТТН` | `trackingNumber` (optional, not unique) |
| row colour | | state of payment, delivery and payout, see below |

Not imported: phone (`BM`), postal operator (`BN`), address (`BP`) and the totals block (`BS`): the system keeps no phone or address (spec §6.1).

`AZ1`/`BA1` hold the print price per gram (0.6 UAH). It is used only as the current setting, never to recalculate transferred orders.

## Colours → states of orders

The workbook does not document what the order colours mean (palette used: `FF00FF00`, `FFFFFF00`, `FFFF0000`, `FF00FFFF`). Following AC-41 nothing is guessed:

- `mapRows` takes the rules as a parameter (`colorRules`: colour → payment, delivery, payout given). **The default is empty**, so every order row waits in `pending` until the owner supplies the rules or a per-row decision.
- The key `none` stands for a row without any colour.
- A decision for a single order row (`decisions[rowNo]`) overrides the rules and takes one of two forms: `{ "payment", "delivery", "payoutGiven", "values"? }` (the state, plus any missing values such as `sourceName` or `saleKop`) or `{ "skip": true }` (the row is left out on purpose and counted in the report as `skippedCount`). All rows are then transferred in one run with their order numbers.
- A batch row waits when its colour is unknown or contradicts the remainder, or when it has values but no name. `batchDecisions["<row>:<block>"]` (`cooler`, `controller`, `psu`, `extra`) takes `{ "accept": true }` (as written, whatever the colour) or `{ "skip": true }`.
- A decision may hold only `values` (no state): the colour rule still gives the state, and a row whose colour has no rule keeps waiting. A decision with a state needs all of `payment`, `delivery`, `payoutGiven`. The whole config is checked before anything is read: a typo (`"skip": false`, `"payment": "Paid"`, an unknown key, a block that does not exist) is refused by name (`import.invalid_config`).
- A row with values but no name or number is never skipped silently: it waits as `invalid_value` until the owner skips it or completes it. A batch row is completed with `batchDecisions["<row>:<block>"].values` (`name`, `store`, `quantity`, `remaining`, `unitPriceKop`).
- Every pending batch row names its block; every skipped row is named in the report (row, order number and amounts for an order, block for a batch), so the totals in `expect` can be adjusted for it.
- The payout stays "as transferred": `unpaid` → due 0; `paid` and given → due = given = payout; `paid` and not given → due = payout, given 0 (AC-51). The payout is read from the `payoutColumn` when the owner names it; otherwise it is derived from the priced profit (profit − 100 UAH, not below 0) and the dry run warns that it was derived, not read.

## Defaults accepted for the open questions (spec §8)

| Question | Accepted default |
|---|---|
| Initial quantity of each batch | Transferred as written; if the sheet has none, it equals the remainder and the report counts such batches (`assumedInitialQuantityCount`). Orders are never linked to batches (AC-52). |
| Colours → payment and delivery states, the "Тато" column, whether "− 100" always applied | Rows with an unclear state wait for the owner (AC-41). |
| Sheet `Черга` | Not imported. |
| Batches "б/в і нові" without a purchase date | Ordered by row, from older to newer (`position`). |
| "61 комплект" on `Аналіз` against ≈106 orders | The report shows its own totals; `reconcile` shows both values for every figure that differs. The write in T23 is blocked while they differ. |

## Report (AC-39)

`buildReport` returns: number of orders, total sale, total cost, the part of the transferred payouts still owed to the father, number of batches, number of batches with an assumed initial quantity, the skipped rows (named) and the pending rows. `expect` may also hold `batchesCount`; it is compared only when given. `assertResolved` throws `import.unresolved_rows` while any row is pending.

## Command (T23)

`npm run import -- <file.xlsx> [--config <config.json>] [--write]` (builds `dist/cli/import.mjs` first). Without `--write` it is a dry run: report only, nothing is written. Exit code 3 when rows are pending or the totals differ. The reader uses only Node's built-in `zlib`, so the import adds no dependency (the task asked to agree a library with the owner first; none was needed).

A write needs: an empty database (`import.not_empty`), no pending rows (`import.unresolved_rows`), the totals of the whole sheet in `expect` (`import.totals_required`) and a report that matches them (`import.totals_mismatch`). Everything goes in one transaction.

Config (JSON): `colorRules`, `decisions` per sheet row, `expect` totals, `layout` overrides. Two optional columns are not in the documented header row and must be named by the owner in `layout` once known: `payoutColumn` (stored payout, UAH) and `taxCoeffColumn` (stored coefficient in hundredths). Without `payoutColumn` the payout is derived from the profit; without `taxCoeffColumn` the coefficient defaults to 93 (the dry run prints a warning for each). A coefficient may be written as `91`, `93.0`, `0.91` or `0,93`; binary noise such as `0.93000000000000005` is absorbed, a real third decimal (`0.925`) waits for the owner.

Observed in a dry run on a copy of the real workbook: 53 batches map cleanly, 113 order rows wait for colour rules. Whole numbers are stored as `3.0`, money may have three decimals (rounded half up to kopecks), cost cells are formulas (cached values are read). Dates of sale and purchase are absent (TBD-3, TBD-1).
