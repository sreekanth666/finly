# Finly — MVP Plan

**Status:** approved for build · **Date:** 2026-08-26 · **Owner:** Sreekanth K

A local-first expense and budget app for Android and iOS that replaces the
Google Sheet currently used for monthly expense tracking. All data lives in
SQLite on the device. There is no server, no account, and no network dependency
in the MVP.

---

## 1. Why this exists

The sheet works, but it costs effort in four specific ways:

| Friction in the sheet | What the app does instead |
| --- | --- |
| Every expense is typed by hand into a row on a phone browser | Purpose-built entry: amount first on the number pad, rules pre-fill the rest, four taps for a repeat expense |
| Cancelled expenses are edited to `0`, destroying what actually happened | The expense stays intact; a linked settlement records the money coming back |
| Carry-over of last month's overspend is computed by hand | Derived automatically and shown as part of what's available today |
| Card utilisation and per-card spend are guesswork | The payment source is a real entity, so cycle spend and utilisation are computed |

**Success looks like:** the sheet is abandoned within one month of daily use,
and at any moment the home screen answers "how much can I spend today?" without
arithmetic.

**Non-goals for the MVP:** bill/receipt attachments, income and account
balances, EMI plans, per-category budgets, card due-date reminders (the date
itself arrived in D23), notifications
beyond the one daily logging reminder (D16) and the transaction inbox's count (D17), multi-device sync, multi-currency.

---

## 2. Decisions

Settled during planning. Each entry records the choice and why, so a future
reader can tell a decision from an accident.

| # | Decision | Rationale |
| --- | --- | --- |
| D1 | Repayments are **linked settlement records**, not an edit to the expense | Supports partial repayment, repayment in a later month, and preserves history |
| D2 | Carry-over is **overspend only**, and it compounds | Matches current practice; underspend is not banked, so a frugal month can't license a blowout |
| D3 | The monthly flag means **counts toward the budget, or not** | A one-off laptop is real spending but not part of the routine ₹5,000 |
| D4 | **Expenses and settlements only** — no income ledger | Keeps the MVP to the job the sheet does |
| D5 | Expenses carry a **category** from a fixed list, plus free-text item and note | The one field that makes Insights possible |
| D6 | Utilisation = **current billing cycle spend ÷ credit limit** — for a card that is not tracked. D20 upgrades a tracked card to unpaid balance ÷ limit | Needs only statement day and limit |
| D7 | Rules **auto-fill during entry** | Directly serves entry speed, and grows into the full engine later |
| D8 | **CSV import + JSON/CSV export** | Existing history comes across; local-only data must have an escape route |
| D9 | **One overall monthly cap**, no per-category budgets | Category caps go stale; look at Insights first, add caps where they earn it |
| D10 | Budget months are **calendar months** | Matches current practice and keeps every total explainable |
| D11 | **expo-sqlite + Drizzle ORM** | Typed schema, compile-time column safety, disciplined migrations |
| D12 | **Move to dev builds**; keep victory-native + Skia | Expo Go can't load Skia; dev builds also unblock future native modules |
| D13 | Insights ships **all four** views: category, trend, card utilisation, top items. D24 redraws them as one scroll and adds pace, changes, paid from and likely to repeat | Each answers a question currently asked of the sheet |
| D14 | Cards store **statement day only**, no due dates or reminders. D23 adds the due day; there are still no reminders | Payments are recorded (D20), but a due date is a reminder, and D16 keeps reminders to the one |
| D15 | The app is named **Finly** | Matches the repo, package and slug; mockup wordmark gets re-set |
| D16 | One **opt-in local daily reminder** to log expenses, skipped on days something was already logged. Scheduled on the device, no server; no card due-date reminders (D14 stands) | Safe-to-spend is only as right as what was logged, and an entry missed on the day is easily never made. Local-only keeps the no-server promise |
| D17 | **Detected transactions go to a review inbox**, never straight to expenses. Sources: a user-granted Android notification listener (which also sees bank SMS through the SMS app's own notification) and a paste box. Parsing is on the device; nothing is uploaded. Low-confidence candidates are kept, not dropped. The original message is stored on the confirmed expense in `source_text`, not appended to the note. `READ_SMS`/`RECEIVE_SMS` are **not** requested | Typing every UPI payment is the chore that makes people abandon a tracker, but a misread amount written silently into the budget is worse than a missed one, so the user confirms. Play restricts SMS permissions to default SMS apps and rejects most budgeting declarations; notification access is a user grant outside that group. Keeping the raw text out of `note` keeps search and `note contains` rules from matching boilerplate like "call" and "block" on every detected expense |
| D18 | **Users teach message formats by example**: tap the amount, payee, reference or card digits in a misread alert, and Finly derives a template for that sender. Every template is bound to one sender, may overrule only the negative gate its own sample tripped, and changes nothing when it does not match. A template, or a masked misread, can be **emailed to the developer** from the user's own mail app; Finly still sends nothing itself | No parser keeps up with every issuer's wording, and the user is the one who notices. Tagging an example asks nothing technical of them. Binding and the gate rule keep a bad template's reach to one sender, and to the kind of message it was taught on. Email keeps the no-network promise while letting a fix made on one phone reach everyone in an update |
| D19 | **Contact the developer by email only**: Settings → About and "Report a detection problem" open the user's own mail app with the recipient, subject, message and a `finly-report.txt` filled in (expo-mail-composer, falling back to a mailto link, then Share). The report is built from counts and bank names — detection settings, listener health, corrections at confirm, a per-sender table — and, only if chosen, message skeletons with every name, amount and number replaced. Every section can be switched off and is shown before sending | Detection will go wrong on formats nobody has seen, and the phone knows things the user can't describe: which bank, whether the listener is running, what was corrected. Counts and skeletons carry that without carrying anything personal, and the user still presses send, so the no-network promise holds |
| D20 | **Card bill payments are their own records**, and a tracked card shows its **unpaid balance**: what the user said it owed at one moment, plus effective card spend since, minus payments since. Each card is anchored once, from its own app or statement, and can be re-anchored ("Adjust balance"). A card never anchored keeps D6's cycle spend. Payments come from the card screen, from card-bill alerts in the inbox (linked, not doubled, when a matching payment is already recorded), or by converting an expense that was really a bill payment | Paying the bill was the one money event with nowhere to go: logged as an expense it counted the card's purchases twice, and cycle spend could not fall when it was paid. The anchor exists because the app holds a card's purchases but never held the payments before them, so summing history would show a year of paid-off spending as owed |
| D21 | **The reader may doubt a payment, never invent or discard one.** The rules and their gates decide what a message is. Two kinds of doubt move a debit the rules called a transaction from Needs review to Maybe, where it still counts in the badge, can still be confirmed, and is never batch-added: a rule's (a promotional `-P` sender id; an SMS with no sender id, bank or card digits), always on; and a small on-device model's, behind a switch that is off by default. The model is a hashed character and word n-gram logistic regression over the message's skeleton (D19), trained offline by `pnpm train:detector` and shipped as about 88 KB of int8 weights in TypeScript, with no native code. It scores only what no gate filed and no taught format (D18) read. A user's own confirmations and "not a payment" marks, counted per sender on the phone, pull its score toward their record; a discard teaches nothing. It ships doubting nothing until training finds a threshold that, on senders it never saw, demotes no more than 2% of real spending; `pnpm check` refuses any model that does more, loses money that moved, or was trained on another corpus. Its data is the corpus in `data/detector/`: skeletons only, from fixtures, written examples and reports users chose to send with "Help improve detection". Reader 4 also files what shows no sign of money, and outside SMS datasets are run through the whole pipeline with `pnpm detector:bench` before a release, never committed | Users reported offers, loan pitches and notices in Needs review. The rules catch payments well but read a message one pattern at a time, and some false positives only show as many weak signals together. Doubting rather than filtering keeps D17's promise that nothing is lost: a wrong doubt costs one tap. Measuring against a corpus split by sender, and shipping a model only when it earns it, keeps a model from trading the misses users never report for the false positives they do. No network: the model's evidence reaches the developer only in an email the user sends |
| D22 | **The development build is a second app**, not a debug copy of the first: `APP_VARIANT=development` gives it the ID `com.thecstudio.finly.dev`, the name "Finly Dev" and the scheme `finly-dev`, from `app.config.ts` over `app.json`. Links the app builds for itself (the home-screen widget, the review notification) read the running build's scheme, never a literal `finly://` | A debug build cannot replace a release-signed install, and under the same ID it would share its storage and risk real data. Android keys an app by its ID, so a separate ID lets both sit on one phone. A scheme both apps answer to would send a widget tap or a notification to whichever the phone picked |
| D23 | **Carry-over can be switched off**, in Settings → Monthly budget. On by default; off gives every month its whole budget, past months included, and touches no expense. Wherever it is on and changes a figure, the app says so and can show the months behind it | A user with a ₹15,000 budget and ₹3,255 spent was told 82% was gone. The sum was right, but nothing on screen mentioned the four overspent months in it, and not everyone wants last month to count |
| D23 | **An account may hold a payment due day**, optional, 1–31, clamped in short months like the statement day. It is shown on Accounts and the card screen and orders the cards by whichever date comes next. It never reminds (D16) and never enters the budget or utilisation. The range is checked in the domain and the repository, not by a database `CHECK`, which would have meant rebuilding the table. Backups are version 5; a version 4 backup restores with the due day empty | "When do I pay this?" is the question a card screen is opened with, and the statement day alone does not answer it |
| D24 | **The app follows the phone's light or dark theme**, with no setting of its own, in one design language: Anek Latin, flat cards with no borders, amber for what needs a look, a docked tab bar. A sentence or section appears only when the data supports it: no month-end estimate in a month's first days, and nothing is "likely to repeat" until it has been paid at least twice at a regular gap | One look everywhere, and figures that can be trusted because they are left out when they would be a guess |

---

## 3. Field study: from sheet to model

Today's columns are `date`, `items`, `note`, `amount`, `from`. They are the right
instincts — the improvements below are about making each field *computable*
rather than adding ceremony to entry.

| Sheet column | Becomes | Why it changes |
| --- | --- | --- |
| `date` | `occurred_at` (epoch ms) + derived `budget_period` (`YYYY-MM`) | A stored period column makes every monthly total an indexed lookup instead of a scan with date maths |
| `items` | `item` (free text, required) | Unchanged in spirit; it is also what rules match against |
| `note` | `note` (free text, optional) | Unchanged |
| `amount` | `amount_minor` (integer paise) | Money must never be a float; ₹1,240.50 is stored as `124050` |
| `from` | `account_id` → `accounts` table | A real entity is what makes utilisation, per-card totals and filtering possible |
| — | `category_id` → `categories` | New. Without it, Insights can only ever be a flat list |
| — | `counts_to_budget` (bool, default true) | New. Encodes the monthly/not-monthly distinction (D3) |
| — | settlements (child table) | New. Replaces manually zeroing a cancelled expense (D1) |
| — | `created_at`, `updated_at`, `deleted_at` | Soft delete gives undo today and sync ordering later |

**Derived, never stored:** `settled_minor` (sum of settlements) and
`effective_minor` (`amount_minor − settled_minor`). Storing them would create two
sources of truth that drift.

### 3.1 Reserved for later, deliberately absent now

The schema is shaped so these arrive as additive migrations, never as a rewrite:
receipt attachments, merchant normalisation, `is_recurring` + recurrence rules,
EMI plans, split expenses, counterparties (who owes you), tags, per-category
budgets. Card payments were on this list and arrived as D20, additively. Section 9 maps each to its migration.

---

## 4. Domain rules

These are the rules the whole app is judged against. They are stated here so the
implementation can be checked against them, and they are implemented as **pure
functions** with unit tests (§8).

### 4.1 Money

- All amounts are integer **minor units** (paise). Currency is `INR`, stored per
  row so multi-currency remains possible without a migration.
- Display formatting is Indian grouping: `₹1,24,050` → `₹1,24,050.00`.
  Formatting lives in one module; no component formats money itself.

### 4.2 Periods

- A budget period is a calendar month in the **device's local timezone**,
  keyed `YYYY-MM`.
- `budget_period` is written at insert/update time from `occurred_at`. Editing
  the date rewrites it.
- Timestamps are stored as UTC epoch milliseconds; only period derivation is
  local. This is documented because it is the classic source of off-by-one-day
  bugs at month boundaries.

### 4.3 Spend

```
settled(e)    = Σ settlements.amount_minor where expense_id = e.id
effective(e)  = max(0, e.amount_minor − settled(e))
spent(P)      = Σ effective(e) for all e where
                  e.budget_period = P
                  and e.counts_to_budget = 1
                  and e.deleted_at is null
```

A settlement reduces the expense **in the expense's own period**, even when the
money comes back in a later month. Recharging a friend in February and being
repaid in March makes *February* ₹0.

*Consequence, accepted deliberately:* a past month's total — and therefore its
carry-over — can change after the fact. The alternative (counting the repayment
in March) keeps history immutable but leaves February permanently overstated,
which is exactly the distortion the sheet has today. Affected periods are
recomputed and the home screen surfaces "February updated" when it happens.

### 4.4 Budget and carry-over

```
budget(P)     = the amount set for P, defaulting to the configured monthly budget (₹5,000)
carryOver(P)  = max(0, spent(P−1) − available(P−1))     // overspend only
available(P)  = budget(P) − carryOver(P)
remaining(P)  = available(P) − spent(P)
```

Carry-over **compounds**: `available(P−1)` already carries its own deduction, so
two bad months in a row bite twice. The first period ever recorded has
`carryOver = 0`.

Worked example:

```
Jan   budget 5,000   spent 5,800   → over 800
Feb   available 5,000 − 800 = 4,200   spent 4,600   → over 400
Mar   available 5,000 − 400 = 4,600
```

**Showing it.** A figure shown as "of ₹X" is always `budget(P)`, the amount the
user set, never `available(P)`, which reads as a budget they did not choose. The
home-screen widget's percentage and the month list's bars are this month alone,
`spent(P) / budget(P)`, so they agree with the figures beside them. When something
was carried in, the widget adds `remaining(P)` as "left after carry-over", in place
of the bar when it is too short for both. The
month list says a month went over only by its own `spent(P) − budget(P)`.

**Explaining it.** When `carryOver(P) > 0` the Home card says how much was carried
over and from which month, and opens a sheet that adds it up: each month back to
the last one that started clear, as `spent − budget` (a month that made some up is
negative), below budget − carry-over − spent = remaining. The rows always sum to
`carryOver(P)`.

**Switching it off (D23).** With `carry_over_enabled` = '0', `carryOver(P) = 0` for
every P. Absent means on. The stored snapshots move with the switch, without the
notice of §4.3.

**Caching.** `carry_over_minor` is stored on the `budgets` row so the home screen
never walks the full history. It is invalidated and recomputed forward whenever
an expense, settlement or budget amount in period P or earlier changes.
Recomputation is a single pass over periods from the earliest dirty period to the
current one.

### 4.5 Cards and utilisation

- Card expenses count toward the budget in the **calendar month they occurred**,
  regardless of statement or payment date (D10). Budget and billing are separate
  concerns and never mix.
- Utilisation is a separate calculation over the **billing cycle**:

```
cycleStart(card, today) = the most recent occurrence of statement_day on or before today
cycleEnd                = the next occurrence of statement_day, minus one day
cycleSpend(card)        = Σ effective(e) for card expenses with occurred_at in [cycleStart, today]
utilisation(card)       = cycleSpend / credit_limit_minor
```

- **Short-month clamping:** a `statement_day` of 31 resolves to the 28th/29th/30th
  in months that lack it. One helper implements this; every cycle calculation
  uses it.
- `payment_due_day` (D23) resolves the same way and is only ever shown.
- `counts_to_budget` does **not** affect utilisation. A ₹45,000 laptop is
  excluded from the budget but absolutely is on the card.
- **Tracked cards (D20)** measure what they owe instead of what the cycle spent:

```
owed(card)        = opening_owed_minor
                  + Σ effective(e) for card expenses with occurred_at ≥ opening_owed_at
                  − Σ amount(p)    for card payments with paid_at ≥ opening_owed_at
utilisation(card) = max(0, owed) / credit_limit_minor     -- negative owed is credit
```

  A card payment never touches the budget: the purchases it pays for were
  counted in the months they happened.

### 4.6 Rules

- A rule is a set of **conditions** and a set of **actions**.
- MVP evaluates on the Add-Expense screen as the item text is typed: highest
  `priority` first, first match wins, actions pre-fill the form.
- Pre-filled fields are always visible and editable — a rule never silently
  decides anything the user can't see and override.
- MVP condition: `item` or `note` `contains` / `equals` / `starts_with` a value
  (case-insensitive). MVP actions: set category, set account, set
  `counts_to_budget`.
- Conditions and actions live in child tables from day one so amount conditions,
  date conditions, alerts and auto-tagging are additive (§9).

---

## 5. Data model

SQLite via `expo-sqlite`, schema and migrations via Drizzle. Every table carries
`id TEXT PRIMARY KEY` (UUID v4), `created_at`, `updated_at`, and — where user
data is destructible — `deleted_at`. UUIDs rather than autoincrement so a future
sync or a restored backup can never collide.

```sql
-- Payment sources: credit cards, bank accounts, cash, wallets
CREATE TABLE accounts (
  id                 TEXT PRIMARY KEY,
  name               TEXT    NOT NULL,              -- "HDFC Millennia"
  type               TEXT    NOT NULL,              -- credit_card | bank | cash | wallet
  issuer             TEXT,                          -- "HDFC Bank"
  last4              TEXT,
  credit_limit_minor INTEGER,                       -- credit_card only
  statement_day      INTEGER,                       -- credit_card only, 1..31
  color_token        TEXT    NOT NULL DEFAULT 'accent',  -- theme token name, never a hex
  sort_order         INTEGER NOT NULL DEFAULT 0,
  is_archived        INTEGER NOT NULL DEFAULT 0,
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  deleted_at         INTEGER,
  CHECK (type IN ('credit_card','bank','cash','wallet')),
  -- payment_due_day INTEGER, credit_card only, was added later (D23); 1..31 is checked in code
  CHECK (statement_day IS NULL OR (statement_day BETWEEN 1 AND 31)),
  CHECK (type <> 'credit_card' OR credit_limit_minor IS NOT NULL)
);

CREATE TABLE categories (
  id          TEXT PRIMARY KEY,
  name        TEXT    NOT NULL,
  icon        TEXT    NOT NULL,                     -- lucide icon name
  color_token TEXT    NOT NULL,                     -- theme token name
  is_system   INTEGER NOT NULL DEFAULT 0,           -- seeded, not user-deletable
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted_at  INTEGER
);

CREATE TABLE expenses (
  id               TEXT    PRIMARY KEY,
  occurred_at      INTEGER NOT NULL,                -- epoch ms, UTC
  budget_period    TEXT    NOT NULL,                -- 'YYYY-MM', local tz, derived
  amount_minor     INTEGER NOT NULL,
  currency         TEXT    NOT NULL DEFAULT 'INR',
  item             TEXT    NOT NULL,
  note             TEXT,
  category_id      TEXT    REFERENCES categories(id),
  account_id       TEXT    REFERENCES accounts(id),
  counts_to_budget INTEGER NOT NULL DEFAULT 1,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  deleted_at       INTEGER,
  CHECK (amount_minor > 0)
);

CREATE INDEX idx_expenses_period   ON expenses(budget_period, deleted_at);
CREATE INDEX idx_expenses_occurred ON expenses(occurred_at DESC);
CREATE INDEX idx_expenses_account  ON expenses(account_id, occurred_at DESC);
CREATE INDEX idx_expenses_category ON expenses(category_id, budget_period);

-- Money coming back against a specific expense
CREATE TABLE settlements (
  id           TEXT    PRIMARY KEY,
  expense_id   TEXT    NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  amount_minor INTEGER NOT NULL,
  settled_at   INTEGER NOT NULL,
  account_id   TEXT    REFERENCES accounts(id),     -- where the money landed
  note         TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  deleted_at   INTEGER,
  CHECK (amount_minor > 0)
);

CREATE INDEX idx_settlements_expense ON settlements(expense_id, deleted_at);

-- Money paid toward a credit card's bill (D20). Not spending.
CREATE TABLE card_payments (
  id              TEXT    PRIMARY KEY,
  account_id      TEXT    NOT NULL REFERENCES accounts(id),  -- the card paid
  amount_minor    INTEGER NOT NULL,
  paid_at         INTEGER NOT NULL,
  from_account_id TEXT    REFERENCES accounts(id),           -- where the money came from
  note            TEXT,
  source          TEXT    NOT NULL DEFAULT 'manual',          -- manual | detected | converted
  source_text     TEXT,
  expense_id      TEXT    REFERENCES expenses(id) ON DELETE SET NULL, -- converted from
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  deleted_at      INTEGER,
  CHECK (amount_minor > 0)
);

CREATE INDEX idx_card_payments_account ON card_payments(account_id, deleted_at, paid_at);
-- accounts gains opening_owed_minor and opening_owed_at (both null until anchored),
-- and detected_transactions gains card_payment_id.

-- One row per month, created lazily on first use of that period
CREATE TABLE budgets (
  id               TEXT    PRIMARY KEY,
  period           TEXT    NOT NULL UNIQUE,         -- 'YYYY-MM'
  amount_minor     INTEGER NOT NULL,
  carry_over_minor INTEGER NOT NULL DEFAULT 0,      -- cached; see §4.4
  carry_recomputed_at INTEGER,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);

CREATE TABLE rules (
  id            TEXT    PRIMARY KEY,
  name          TEXT    NOT NULL,
  priority      INTEGER NOT NULL DEFAULT 0,         -- higher wins
  is_enabled    INTEGER NOT NULL DEFAULT 1,
  match_mode    TEXT    NOT NULL DEFAULT 'all',     -- all | any (future: mixed)
  times_applied INTEGER NOT NULL DEFAULT 0,
  last_applied_at INTEGER,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  deleted_at    INTEGER
);

CREATE TABLE rule_conditions (
  id       TEXT PRIMARY KEY,
  rule_id  TEXT NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  field    TEXT NOT NULL,                           -- item | note (future: amount, account, weekday)
  operator TEXT NOT NULL,                           -- contains | equals | starts_with (future: gt, lt, regex)
  value    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE rule_actions (
  id       TEXT PRIMARY KEY,
  rule_id  TEXT NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  type     TEXT NOT NULL,                           -- set_category | set_account | set_counts_to_budget
  value    TEXT NOT NULL,                           -- id or '0'/'1'
  created_at INTEGER NOT NULL
);

-- Key/value app settings: monthly_budget_minor, currency, onboarding_done, schema_seeded
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

**Seed data** (first launch): categories — Food, Groceries, Transport, Bills,
Shopping, Health, Personal, Other; `monthly_budget_minor = 500000` (₹5,000); no
accounts (the user adds their own, prompted once).

**Integrity handled in the repository layer**, since SQLite can't express it:
total settlements for an expense may not exceed its amount; a card account
cannot be hard-deleted while expenses reference it (archive instead).

**Transaction detection (D17)**, added by migration `0001`, additive only:

- `captured_messages` — a payment alert as it reached the phone: `source`
  (notification | paste | share), `package_name`, `sender`, `title`, `body`,
  `posted_at`, `received_at`, and a unique `content_hash` that makes a
  re-delivered notification a no-op. The only table that is hard-deleted:
  retention removes a reviewed message's text for real.
- `detected_transactions` — what was read from one message and is waiting for
  the user: kind, direction, a **nullable** amount (an unreadable amount is kept,
  not dropped), date and how sure it is, payee, card or account tail, issuer,
  reference, rail, confidence and reasons, the suggested category and account,
  `status` (pending | confirmed | dismissed | duplicate | not_transaction |
  settled), `duplicate_of`, and the `expense_id` or `settlement_id` it became.
- `expenses.source` (manual | detected | import) and `expenses.source_text`, the
  original alert kept verbatim and never searched.

**The detector's model (D21)**, added by migration `0004`, additive only:

- `detected_transactions.model_score`, `model_key` and `model_version` — the
  model's probability that a candidate is not a payment, the sender key its
  user labels count under, and the model that scored it. A newer model re-reads
  pending, untouched candidates, as a newer parser does.
- `detector_labels` — per sender key, how many payments the user confirmed and
  how many messages they marked not a payment. Kept apart from candidates so a
  label outlives retention; soft-deleted by "Forget what Finly learned".

The detector itself is pure (`src/domain/txn-detect/`) and held to a masked
corpus of real and representative alerts. The Android listener is a local Expo
module (`modules/finly-capture`) that gates and queues natively and runs no
JavaScript in the background.

---

## 6. Architecture

Expo SDK 57, expo-router, HeroUI Native + uniwind, and the token layer in
`src/theme/`: a light and a dark palette with the same names (green accent, amber
for what needs a look, a deep green hero card, red only for danger and
overspending), Anek Latin on one type scale, and a contrast test over both
palettes. The shell is a docked bar of four tabs — Home, Activity, Insights,
Accounts — with **+** in the middle, which opens Add expense and is not a tab.
Settings opens from Home. The Activity tab keeps the route `transactions`.

```
src/
  db/
    client.ts            expo-sqlite connection, PRAGMA setup (WAL, foreign_keys ON)
    schema.ts            Drizzle table definitions — single source of truth
    migrations/          drizzle-kit generated SQL + journal
    seed.ts              first-run categories and settings
    repositories/        expenses.ts, settlements.ts, accounts.ts, budgets.ts, rules.ts
  domain/
    money.ts             minor-unit maths and ₹ formatting
    period.ts            period keys, month boundaries, statement-day clamping
    budget.ts            spent / carryOver / available / remaining  (pure)
    utilisation.ts       cycle window and utilisation               (pure)
    rules.ts             condition matching and action application  (pure)
  features/
    expenses/            add-edit form, list, detail, settlement sheet
    budget/              home summary, month switcher
    accounts/            account CRUD, card cards
    rules/               list and editor
    insights/            the Insights tab
    data-transfer/       CSV import, JSON/CSV export
  components/            shared UI (button, chip, sheet, group-card, settings-row, …)
  theme/                 existing token layer
```

**Layering rule:** screens never touch the database. Screens call feature hooks,
hooks call repositories, repositories are the only place SQL lives. Domain
functions are pure and take plain data — no database, no React. This is what
makes the budget maths testable.

**Reactivity:** Drizzle's `useLiveQuery` for `expo-sqlite` re-renders on table
change, so no additional state library. Derived values (`effective`, `spent`,
`utilisation`) are computed in domain functions from live query results.

**Migrations:** `drizzle-kit generate` produces versioned SQL, applied on startup
before the first render. Migration failure shows a recoverable error screen with
an export option, never a white screen.

**Dev workflow change (D12):** Expo Go is dropped. `expo prebuild` +
`expo run:android` for a dev client, since Skia and future native modules cannot
load in Expo Go.

---

## 7. Screens

### 7.1 Home

The month as a title that opens a list of every month with what each cost, and
Settings · a **hero card** with what is left (`remaining(P)`; "over" when
overspent), the per-day figure it implies, one bar for each day of the month, and,
when something was carried in, how much and from when, which opens the explanation (§4.4).
The share of the budget spent is turned into days: that many bars are white, the
days since then up to yesterday are amber (days saved), today is tall and the
rest are dim, so "6 days ahead of your budget" can be counted. When spending is
ahead of the calendar there are no amber bars and the text says by how many
days. The card opens Monthly budget · an amber card when detected expenses are
waiting, opening the inbox · **Everything in {month}**, budget and off budget
together (D3), opening Insights · the latest expenses. A notice appears above the
card when an edit or a settlement changed what was carried into a past month.

### 7.2 Add / Edit expense — the flow that has to be excellent

Ordered by what the user knows first:

1. **Amount** — the system number pad opens on a large amount field, no keyboard hunt.
2. **Item** — free text; rules match as you type and pre-fill below, with recent
   items as suggestions.
3. **Category** — the five most used as chips, the rest behind "All", where one
   can be searched for or created without leaving.
4. **Paid from** — a row that opens the accounts, defaulting to the last used.
5. **Date** — Today by default; Yesterday and a picker one tap away.
6. **Counts to budget** — a toggle, on by default.
7. **Note** — one line until it is more.

While the number pad is up, a bar above it holds **More details**, which puts the
pad away, and **Save**. Without it the bar holds **Save, add another**, which
keeps date and account, and **Save**. A rule-matched repeat expense should be
four taps: amount, item, confirm, save. Every rule-filled field is marked so it's
obvious what was decided for you.

### 7.3 Activity

Grouped by day with a total for each, text search over item and note, and
month, category and account chips that all open one filter sheet, which also
holds the budget scope (all / in budget / outside budget). While a filter is on,
a line says how many expenses match, with Clear. Settled expenses show the
original amount struck through beside the effective one. Swipe to delete with
undo (soft delete makes this free). Home, Insights, Accounts and a card open it
already filtered.

### 7.4 Expense detail

The full record. Category, account, budget flag and note are changed in place;
the amount, item and date open the form. Below it the bank message it came from,
its settlements, and **Someone paid me back** (amount, date, where the money
landed, note). Shows "₹500 of ₹500 returned — counts as ₹0". Where a credit card
exists, **This was a card bill payment** moves the expense to that card's
payments (D20), with undo; not offered once money has come back. **Delete** asks
nothing: it goes back a screen and can be undone there for six seconds.

### 7.4a Accounts and Card

**Accounts** is a tab: credit cards with what each owes or has spent this cycle
and its next date, soonest first; then bank accounts and cash, which open
Activity filtered to them. Edit leads to renaming, reordering and archiving.

**Card** shows what it owes (or has spent this cycle, until anchored) against its
limit, with the utilisation band and the next statement and payment due dates
(D23); **Record a bill payment** (amount, date, paid from, note); this cycle's
expenses and a way to all of them; **Enter balance** / **Adjust balance**; and its
payments, swipe to delete with undo.

### 7.5 Rules

Reached from **Settings → Auto-fill rules**, not a tab. Listed in the order they
run, paused ones apart, each as a sentence with an on/off switch and a "Used 34
times" stat. The editor is a sentence too: each word that can change is a pill
that opens its choices. It shows a live preview of how many existing expenses
would match, so a rule can be judged before it's saved. The name (suggested when
left empty) and priority are under **More options**.

### 7.6 Insights (D13, D24)

One scroll for one month: the total and how much of it was in the budget · this
month's running spend against last month's, with a month-end estimate · spend by
category, in or outside the budget · what changed since last month · the biggest
payments and the most frequent · which accounts paid · what is likely to repeat ·
the last four months · card utilisation. Comparisons count the budget only; the
headline shows both parts. Everything below the first screen is read after the
first paint.

### 7.7 Settings

A card asking for a backup, only when one is missing or old. Then monthly budget ·
daily reminder (D16) · payment detection (D17) · review inbox · categories ·
auto-fill rules (§7.5) · accounts · name · currency · backup and import · contact
the developer · app lock and encryption · version.

Payment detection holds **Move doubtful payments to Maybe** and **Forget what
Finly learned from your choices** (D21). The developer's report (D19) can include
**Help improve detection**: skeletons of reviewed messages and what the user did
with each.

### 7.8 Detected expenses, the review inbox (D17)

A pushed route, not a tab, reached from the amber card on Home and Activity and
from Settings. Sections: **Needs review** (debits), **Maybe** (low confidence, or
a payment the reader doubts — D21 — with a line on the review screen saying why),
**Money in** (credits, which can settle an expense under D1 and never become
income under D4), and **Ignored messages** (OTPs, offers, statements, reminders,
failed payments, card-bill and investment transfers, and messages that show no
sign of money — no money verb, card or account, and no amount or no bank behind
it), collapsed but always rescuable.

Each payment is a card whose button names the next step: **Add** when nothing is
missing, else **Choose account**, **Choose category**, **Keep both** for a
possible second copy, or **Check**. Opening one shows the message with what was
read picked out, above the ordinary expense form prefilled, so rules (D7) still
apply; the first time a card or account tail is seen it asks which account it is
and remembers it on that account's `last4`. A switch can save the category as a
rule for that payee, so what the app learns is visible in Settings → Auto-fill
rules rather than hidden. Afterwards the outcome is shown with Undo and the way
to the others. Undoing an add also takes back the card number and the rule it saved.

Batch actions: **Add N ready** takes exactly the payments whose button says Add;
**Discard all** covers the three visible sections and Ignored messages has its
own; **Mark several** (or a long press) offers **Add marked** and **Discard
marked**. Every batch asks for confirmation first, is all or nothing, and can be
undone from the toast. A batch add takes only what one tap could confirm (a sure
amount in the app's currency, from Needs review, not a possible second copy);
everything else stays for a look, and the confirmation says how many.

### 7.9 Message formats (D18)

"Read this wrong? Teach Finly this format" on any candidate opens a two-step
editor. First, what the message is (a payment, a transfer, or not a payment to
mute) and which way the money went. Second, the message as tappable pieces,
with Finly's own reading already tagged, a live preview of what the format
reads from this message and from recent messages from the same sender, and a
name. Save is refused until the format reads its own example back exactly.
Saving re-reads everything pending, then offers to email the format to the
developer. Settings → Payment detection → Formats you taught lists them with
a switch each, how many new alerts each has read, and the same send button.

---

## 8. Testing

Unit tests (`jest-expo`) over the pure domain layer, which is where the
correctness risk actually lives:

- `budget.ts` — spend with and without settlements; overspend carry;
  compounding across three months; first-ever period; `counts_to_budget`
  exclusion; a settlement landing in a later month recomputing an earlier one.
- `period.ts` — month boundaries in local time; statement-day clamping for 29,
  30 and 31 across February and 30-day months.
- `utilisation.ts` — cycle window either side of the statement day; excluded
  budget expenses still counting toward utilisation.
- `rules.ts` — priority ordering, first-match-wins, case-insensitive matching.
- `money.ts` — no float drift; Indian digit grouping.

Repository tests run against an in-memory SQLite database: soft delete respected
everywhere, settlements capped at the expense amount, cascade on expense delete.

The detector is also held to a labelled corpus (D21), split by sender so that a
bank's near-identical alerts never sit on both sides. `pnpm check` fails if
money that moved is read as anything else, or if the shipped model is stale,
demotes more real spending on unseen senders than its budget, adds to the
badge, or is too large or slow. `pnpm detector:eval` prints review precision,
false positives in the badge and demotions; `pnpm detector:import` adds a
report's reviewed messages; `pnpm train:detector` retrains, deterministically.
`pnpm detector:bench <file.csv>` runs an outside SMS dataset, kept in the
git-ignored `dataset/`, through the capture gate, the reader, the inbox and the
model, and writes what it got wrong to `dataset/.bench/` to become fixtures.

Manual acceptance per milestone, on an Android dev build.

---

## 9. Milestones

Each is independently shippable and leaves the app usable.

| # | Milestone | Contents | Done when |
| --- | --- | --- | --- |
| M0 | Foundation | Dev build, expo-sqlite + Drizzle, migrations, seed, repository skeleton | App boots on a migrated database with seeded categories |
| M1 | Expense CRUD | Add/edit/delete, Transactions list, filters, search | A full day's expenses can be entered and found; the sheet has a rival |
| M2 | Budget | Budget row, carry-over engine, home wired to real data | Home shows correct available/spent/remaining across three seeded months |
| M3 | Accounts | Account CRUD, card fields, cycle spend, utilisation on home | Each card shows correct cycle spend and utilisation % |
| M4 | Settlements | Settlement records, expense detail, effective amounts | The recharge case reads ₹0 and February's carry-over updates |
| M5 | Rules | Rules CRUD, evaluation during entry, match preview | A "swiggy" rule fills category and account while typing |
| M6 | Insights | The four views | Each chart matches hand-checked numbers for a seeded month |
| M7 | Data transfer | CSV import with mapping and preview, JSON + CSV export | The real Google Sheet imports cleanly, exports and re-imports identically |
| M8 | Hardening | Empty states, error boundaries, migration failure recovery, a11y pass, perf on 2,000+ expenses | Daily use for a week with no data loss and no janky screens |

---

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| **Device loss wipes everything** — no server | M7 export ships early enough to matter; a periodic export reminder; JSON backup restores fully |
| **Retroactive carry-over confuses** — a settlement changes a past month | Show what changed and why; never silently alter a past total |
| **Timezone drift at month boundaries** | One period module, UTC storage, local derivation, tests at the boundary |
| **Statement-day clamping** | One helper, tested against February and 30-day months |
| **Migration failure bricks the app** | Migrations run before first render behind a recovery screen offering export |
| **Scope creep from the future list (§3.1)** | Nothing from §3.1 enters the MVP; the schema already accommodates it |
| **Dev-build friction** (D12) | Documented rebuild step whenever native dependencies change |
| **Play policy on notification access** (D17) | Prominent disclosure before the system screen, an allowlist and a native gate so non-financial text is never stored (money words matched whole, and held to the corpus by a test that reads the gate's own pattern), no SMS permissions, Data Safety and privacy policy updated |
| **The listener is killed or never rebound** — OEM battery managers, force-stop on Android 14+, OTP redaction on 15+ (D17) | Rebind and backfill on every app open, diagnostics on the settings screen, the paste box as the fallback; the inbox is a convenience, never the only way to log |
| **The model doubts real spending, or learns from too little** (D21) | It only ever moves a payment to Maybe, where it still counts; it is off until the user switches it on; it ships doubting nothing until a threshold is earned on senders it never saw; `pnpm check` caps its demotions; reports show how its scores split between payments users confirmed and ones they rejected |

---

## 11. After the MVP

Ordered by expected value, each additive against the existing schema:

1. **Receipt attachments** — `attachments` table + `expenses.attachment_id`; the
   field the user already knows they want.
2. **Recurring expenses** — `expenses.is_recurring` + a `recurrences` table;
   forecasting the fixed monthly base.
3. ~~**Card payments and true utilisation**~~ — shipped as D20: a
   `card_payments` table upgrades D6 from cycle spend to unpaid balance.
4. **Income and balances** — a `transactions` supertype over expenses.
5. **People and lending** — `counterparties` + `settlements.counterparty_id`,
   turning settlements into a per-person ledger.
6. **EMI plans** — `emi_plans` + `expenses.emi_plan_id`.
7. **Per-category budgets** — `category_budgets` keyed by period.
8. **Rules v2** — amount and date conditions, alert actions, auto-tagging; the
   condition/action tables already allow it.
9. **Sync** — UUIDs, `updated_at` and `deleted_at` are already in place.
