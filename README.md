# Dope Wars & Candy Wars

Two browser-based trading games — same mechanics, different themes.

| | Dope Wars | Candy Wars |
|---|---|---|
| **File** | `dopewars.html` | `candywars.html` |
| **Setting** | Gritty street trading | Kid-friendly candy entrepreneurship |
| **Debt** | Loan shark | Allowance advance from parents |
| **Busts** | Police raids | Principal inspections |
| **Muggers** | Street criminals | Bullies |
| **Upgrades** | Gun, Burner, Stolen Honda, Supplier Contact, Safe House | Hall Pass, Walkie-Talkie, Skateboard, Club Card, Secret Treehouse |

Both run entirely in the browser — no server, no install, no dependencies. Progress is saved automatically via `localStorage`.

---

## How to Play

You start with some cash, a debt, and 30 days (10, 15, 60 or 90 in Settings) to make your fortune. Your final score is **cash + bank − debt**.

### The Basics

- **Travel** between six locations to find different prices each day
- **Buy** cheap in one location and **sell** high in another
- Every trip costs one day and applies daily interest to your debt
- Run out of days with more debt than cash and you lose

### Managing Your Money

- **Cash** — what you carry; vulnerable to events
- **Bank / Piggy Bank** — safe storage; deposit here to protect it. Cash you carry is at risk: a mugging (bully) takes $300–1,500 or a fifth of the cash on you, whichever is more, and a loan shark (parents) visit takes 10–25% of your debt or of the cash on you, whichever is more
- **Debt** — compounds daily; ignore it and it will bury you

Click the **Cash** or **Debt** labels in the Finances panel to deposit, withdraw, borrow, or repay. From day 3 you can borrow more, up to $10,000 a day; it adds to your debt and earns interest. Under the debt figure you see what it grows to by the last day if you never pay it down, and the borrow and repay boxes show that figure for the amount you type.

### Upgrades

Upgrade names vary by theme, but every version has the same five. Each one costs its base price doubled once for every one of these five you already own (own two, and the next costs 4x its base). Coat (bag) upgrades do not count; the coat has its own doubling price. Every upgrade also has a downside:

| Role | Base cost | Benefit | Trade-off |
|---|---|---|---|
| Protection | $1,500 | Halves inspection/bust losses · 60% chance to scare off threats | Busts (inspections) are 1.5x as likely to be the random event while you own it |
| Info | $500 | Nearly full item selection every market visit · shows your price memory | 4% chance on each trip that uses up a day that it is lost (traced / goes missing); buy it again at the current price. Price memory is kept |
| Transport | $3,000 | 1 free trip/day — no day lost, no interest accrued | Each bust (inspection) has a 25% chance to impound it (take it away) |
| Supplier | $2,000 | Once per day, buy any item at 25% off (up to half available supply) | Each deal has a 10% chance to burn the contact (decline the card) for 3 days, as the late-game event does |
| Storage (Safe House / Secret Treehouse) | $4,000 | Store goods off your body, where busts and muggers never reach them | Costs $200 a day in rent (upkeep), charged only on trips that use up a day, and each such trip has a 5% chance of a break-in that takes 25–50% of one stored item |

Stored goods free up coat (bag) space, and taking them back keeps what you paid for them, so profit on a later sale is still measured against the original cost. Stored goods count for nothing at the end, the same as goods you carry: sell everything before the last day.

**Price memory.** The game remembers the last price you saw for every item in every location, and the day you saw it. With the Info upgrade each market row shows the best price you have seen for that item elsewhere (`best seen: $X in City, N days ago`), and PRICE BOOK (Candy Wars: PRICE NOTES) by the market title lists every remembered price, cheapest and dearest marked. Memory builds from day 1, so buying the upgrade later shows what you have already seen.

**Why prices moved (Candy Wars).** When something moved a price today, a `Why:` line under the market row says what: the treat's home spot (cheaper there), a craze (price spike), a news headline, a buying frenzy or a price crash. No line means ordinary ups and downs. Dope Wars keeps its prices unexplained.

### Location Specialties

Each location has a specialty item (shown as ★) that is always available, priced ~20% cheaper, and stocked in larger quantities.

### Random Events

Every time you travel there's a chance something happens — inspections, price surges, shortages, theft, found stashes, debt collector visits, and tips. The Protection upgrade mitigates inspections and theft. Paying off your debt stops collector visits.

**Dope Wars busts: pay or run.** When the cops catch you holding product you choose. **PAY** a fine of 20% of what you carry at today's prices (15% on Hard; at least $500, half again on a heat day) and keep everything; PAY is greyed out when your cash is short. Or **RUN**: a 25-75% chance that falls as your coat fills. Get away and you lose nothing; get caught and you lose a plain bust's share plus another 10% (half plus 10%, a quarter plus 10% with the gun), and the car may still be impounded. With the 9mm you can also **FIGHT**: a flat 65% chance however full your coat is; lose and the cops take the gun, then half your stash plus 10% (the gun no longer softens it). You cannot travel until you answer, and a saved game reopens the choice.

**Candy Wars: the hall monitor.** An inspection with candy in your bag works the same way, without FIGHT: a hall monitor stops you, and you **PAY** a fee (the same 20%, 15% on Hard, at least $500, half again on a heat day) or **RUN** (25-75%, slower as your bag fills; get caught and the principal takes half your bag plus 10%, a quarter plus 10% with the hall pass).

From day 3 (never in the last three days) a **Bulk Order / Party Order** can come in: a buyer in another location wants a large amount (60-80% of your carry) of one of the three cheapest items by a set day, 3-5 days out, at a fixed price well above market. Arrive in time holding the full amount and press FILL ORDER on the line above the market; fewer units pay nothing, and the order expires after its day. One order is open at a time.

Debt collector visits are blocked before day 6. After day 15 they become increasingly frequent. In a 10- or
15-day game the late game starts halfway instead: after day 5 or day 7.

In the late game, late-game events can also occur:

| Event | Effect |
|---|---|
| Fire Sale / Going-Home Sale | Bulk item dump at a steep discount — one-time buy opportunity |
| Market Cornered / Bought Out | A rival clears out an item for 2–3 days |
| Tip-Off / Inspection Warning | Warning that a sweep is planned for a specific location |
| Contact Burned / Club Card Declined | Supplier unavailable for 3 days |

### Bag / Carry Offers

Occasionally you'll be offered extra carry capacity for a price. More space means bigger buys.

### Final Day

On the last day you cannot travel. Sell your stash, settle your accounts, and hit **End Game**. Anything still in your stash when you end the game counts for nothing; End Game asks once before letting you end with unsold goods. A warning appears when 3 days are left. The bank, borrow and repay buttons refuse with a log line when there is nothing to move.

Your end title depends on final net worth (cash + bank - debt) and scales with the theme's priciest item, so every city or place is judged alike: over 500 times that item's base price for **KINGPIN!** (Candy Wars: **CANDY TYCOON!**), over 100 times for **MADE MAN** (**SUGAR BARON**), over 20 times for **STREET HUSTLER** (**SWEET SELLER**), and above $0 for **SURVIVOR** (**SMALL TIMER**). In New York that is $7.5M, $1.5M and $300k; the help screen shows the figures for your theme.

The game-over screen also shows a **report card**: profit or loss on each item (sale price minus your average buying price; goods you found count as pure profit), your best single sale, the interest your debt ran up, what busts, muggings and the loan shark cost you (Candy Wars: inspections, bullies, parents), and the bust fines (Candy Wars: hall monitor fees) you paid.

### Seeds

Every game runs on a numbered seed that decides its prices, events and offers. The game-over screen
shows it with two buttons: **Replay this seed** starts the same game again on the same settings, and
**Copy link** copies a link ending in `?seed=N` (if the browser blocks the clipboard, the link is
selected so you can copy it yourself). Opening that link and pressing START plays seed N on whatever
settings you pick there; a saved game in progress still resumes first, and the seed waits for your next
new game. Same seed, same settings and the same moves give the same game. A seed is a whole number from
1 to 4294967295; anything else after `?seed=` is ignored and you get a random seed.

### Daily Deal

**Daily Deal** in Settings starts the day's shared game. Its seed is today's UTC date (2026-11-25 is
seed 20261125) and it always plays on the Medium preset, 30 days, on the theme you have picked, so
everyone who plays it that day gets the same prices and events. Its game-over screen adds a short result
(date, title, net worth, place and length, with no names or links) and a **Copy result** button that
falls back to selecting the text when the clipboard is blocked. Nothing stops a second try: Replay this
seed plays it again as an ordinary game.

---

## Themes

### Dope Wars

| Theme | Setting | Locations | Items |
|---|---|---|---|
| **NYC Classic** | New York, 1984 | Bronx, Manhattan, Brooklyn, Queens, Harlem, Staten Is. | Cocaine, Heroin, Acid, Shrooms, PCP, Weed, Speed, Ludes |
| **Miami Vice** | Miami, 1986 | South Beach, Little Havana, Overtown, Coral Gables, Hialeah, Liberty City | Cocaine, Crack, Heroin, Hash, Weed, Quaaludes, Speed, Angel Dust |
| **London** | London, Now | Camden, Brixton, Hackney, Peckham, Lewisham, Shoreditch | Cocaine, MDMA, Heroin, Ketamine, Cannabis, Speed, Pills, Spice |
| **Wild West** | Frontier, 1881 | Tombstone, Dodge City, Deadwood, Abilene, El Paso, Santa Fe | Opium, Gold Dust, Laudanum, Dynamite, Stolen Guns, Whiskey, Tobacco, Snake Oil |

### Candy Wars

| Theme | Setting | Locations | Items |
|---|---|---|---|
| **The Neighborhood** | Summer break | Playground, The Mall, School Yard, Corner Store, The Park, Arcade | Chocolate Bar, Gummy Bears, Jawbreaker, Lollipop, Sour Worms, Bubble Gum, Chips, Candy Corn |
| **Summer Fair** | County fair | Main Gate, Ferris Wheel, Food Court, Midway Games, Prize Booth, Petting Zoo | Cotton Candy, Funnel Cake, Caramel Apple, Kettle Corn, Corn Dog, Mini Donuts, Lemonade, Snow Cone |
| **School Days** | Lunchtime | Cafeteria, Library, Gym, Art Room, Computer Lab, Playground | Chocolate Milk, Fruit Snacks, Pizza Slice, Granola Bar, Pudding Cup, Apple Juice, Pretzels, Animal Crackers |
| **Halloween Night** | Oct 31 | Spooky Street, Haunted House, Candy Lane, Pumpkin Patch, Gym Dance, Pine Avenue | Reeses Cup, Kit Kat, Full Size Bar, M&Ms, Skittles, Twizzlers, Nerds, Candy Corn |

---

## Difficulty

| | Easy | Medium | Hard |
|---|---|---|---|
| **Days** | 60 | 30 | 30 |
| **Starting Cash** | $5,000 | $2,000 | $1,000 |
| **Starting Debt** | $0 | $5,000 | $10,000 |
| **Daily Interest** | 5% | 10% | 15% |
| **Event Chance** | 20% | 38% | 50% |
| **Carry Capacity** | 200 | 100 | 50 |

Presets are available in Settings. Game Length also offers 10 days (Sprint) and 15 days (Quick); a short game
scores as Custom. Individual settings can be customised after selecting a preset.

---

## High Scores

Saved to `localStorage` in your browser. Dope Wars and Candy Wars maintain separate leaderboards.
Each theme and difficulty (Easy, Medium, Hard, or Custom when you change a setting) keeps its own top 10,
and each score shows the title you ended on. The game-over screen shows the list for the game you just
played; the SCORES button lets you pick any theme and difficulty, or all of them. Scores saved by older
versions have no theme, so they show under every theme.

**Backup and restore.** Browsers can clear saved data. Open SCORES, then BACKUP & RESTORE: EXPORT copies
your scores, achievements and any game in progress (with its settings and report-card stats) as one line of
text. Paste it back and press IMPORT to restore it, in the same game only (a Dope Wars backup does not load
into Candy Wars). Imported scores and achievements join the ones already there (an achievement keeps its
earlier date); a saved game in the backup replaces the game in progress after a second IMPORT press. A
backup is checked like a save, so a damaged one imports nothing.

## Achievements

Eight achievements, kept in your browser per game and listed under SCORES with the date you first earned
each (locked ones are greyed out): clear your debt by day 10, make $10,000 profit on one of the three
cheapest items, finish with no busts (Candy Wars: no bag inspections), finish without being mugged (Candy
Wars: no bully taking your coins), reach $1,000,000 net worth, fill a bulk order (Candy Wars: a party
order), finish a Daily Deal, and finish a Hard game with net worth above zero. The no-busts, no-muggings,
Daily Deal and Hard ones count only when you play to the last day, so an early END GAME cannot earn them.
Each theme has its own names for them. The game-over screen lists the ones that game earned and marks
first-time ones NEW!.

---

## License

Do whatever you want with it.
