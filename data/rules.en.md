# Akul Karkari Habibi — Rules

> Rules version 1.1. Every number here matches `cards.json` and `sim.py`. Arabic version: `rules.md`.

## 1. Overview
- 2–6 players in a private room, turn-based.
- Every player starts with a random hand. There is no deck building and no progression between matches.
- The last player standing wins. A player whose HP reaches 0 has **Ascended** and is out.

## 2. Starting Stats
| Stat | Start | Max | Notes |
|---|---|---|---|
| HP | 40 | 40 | Healing cannot go above 40 |
| MP | 10 | 20 | +1 at the start of each of your turns |
| Gold | 20 | none | |
| Hand size | 8 | 10 | Only buying or stealing takes you above 8 |

## 3. Turn Structure
- **The first-player banner rotates every round:** player 1 starts round 1, player 2 starts round 2, and so on, so no seat has an advantage.
1. **Start of turn:** if the Collapse has begun, take its damage first (section 10), then statuses trigger (Poison, Burn, Leech, Doom countdown), then your guardian acts, then you gain +1 MP.
2. **If Frozen:** your turn is skipped (you can still defend during other players' turns).
3. **Free actions (optional, once each per turn):**
   - **Buy from the merchant:** pay 8 Gold and draw a random card (only if you hold fewer than 10).
   - **Sell to the merchant:** discard a card and gain its gold price.
   - **Trade offer:** propose a deal to another player (card for gold, or card for card). Both sides must accept.
4. **Main action (exactly one):** an attack, spell, curse, gold card, special, guardian or legendary.
   - If you have nothing playable, sell one card to the merchant and pass.
5. **End of turn:** the durations of your statuses, your Dome and your guardian go down by 1.
- **Suggested timers:** 20 seconds for the main action, 10 seconds for the defender to choose blocks.

## 4. Attack+ Stacking
- You may attach **up to 2** Attack+ cards to one attack card (not to spells).
- Each one adds its value to the damage. If an Attack+ card has an element, **the weapon takes that element**. If you attach two elemental ones, **the last one decides**. Firstforge Whetstone and Basilisk Bile do not change the element.
- On double strikes (The Drowned Twins, Sirocco Fangs) the bonus applies to **each hit**.
- Worldsplitter cannot take Attack+ cards.

## 5. Defense Resolution (step by step)
1. The attacker declares the card, any Attack+ cards and the target. The game shows the final damage, the element and the kind (attack / magic / curse).
2. **Reactions before blocking** (single-target hits only):
   - **Mirror of Semiramis:** reflect the attack or spell back at its caster at full power (it cannot be blocked).
   - **Ghostwalk:** completely dodge one single-target attack.
   - **Gilded Pardon:** pay 10 Gold to cancel one single-target attack or spell.
   - **The Unmaking Seal:** cancel a spell, curse or legendary card. **Any player** may play it, even if they are not the target.
3. If no reaction is played, choose **up to 2 defense cards** whose block list matches the kind of hit (attack, magic or curse).
4. **Light & Dark rule:** a **Light** attack can only be blocked by cards that block Light (Nightshroud, Aegis of Sumer). A **Dark** attack can only be blocked by cards that block Dark (Halo of Shamash, Aegis of Sumer). This rule covers attacks only: Light or Dark spells can be blocked by any magic-blocking card.
5. **Each defense card's value** = its power × the element multiplier (section 6). Lamassu of the Gate adds +2 per card.
6. **Damage taken** = damage − total block (never below 0). Then Dome of Stars removes 3 from each hit.
7. On-hit effects (Burn, Poison, life-steal) apply **only if at least 1 damage gets through**.
8. Every card played, defense cards included, is **replaced at once** by a random card from the pool.
- **Area hits** (all enemies, or a chance per enemy): each target blocks separately with defense cards. Mirror, dodge and Pardon do not work against them. The Unmaking Seal does work against area spells and legendaries.
- **Piercing** (Wallsunder): ignores every defense card. Only Mirror and Ghostwalk stop it.

## 6. Element Wheel
Cycle: **Water → Fire → Wind → Earth → Water** (each beats the next), and **Light ⇄ Dark** beat each other.

| Defense \ Attack | Fire | Water | Earth | Wind | Light | Dark | Neutral |
|---|---|---|---|---|---|---|---|
| **Fire** | ×1 | ×½ | ×1 | **×2** | — | — | ×1 |
| **Water** | **×2** | ×1 | ×½ | ×1 | — | — | ×1 |
| **Earth** | ×1 | **×2** | ×1 | ×½ | — | — | ×1 |
| **Wind** | ×½ | ×1 | **×2** | ×1 | — | — | ×1 |
| **Light** | ×1 | ×1 | ×1 | ×1 | ×1* | **×2** | ×1 |
| **Dark** | ×1 | ×1 | ×1 | ×1 | **×2** | ×1* | ×1 |
| **Neutral** | ×1 | ×1 | ×1 | ×1 | — | — | ×1 |

- **×2** = the defense beats the attack. **×½** = the attack beats the defense (round down). **—** = cannot block at all.
- *Light vs Light or Dark vs Dark only blocks if the card explicitly blocks that element (for example, Aegis of Sumer).

## 7. Status Effects
Statuses trigger at the **start of the bearer's turn** and tick down at the **end of the bearer's turn**. The same status does not stack: if it is applied again, keep the higher duration and value.

| Status | Source | Effect | Duration |
|---|---|---|---|
| Poison | Blackasp Venom / Basilisk Bile | −2 HP per turn | 4 / 3 turns |
| Burn | Hellbrand / Cinderfang | −3 / −2 HP per turn | 2 turns |
| Fog | Haboob's Veil | Your hand is hidden; your main action is played at random | 2 turns |
| Freeze | Rimechains | Skip your next turn (you can still defend) | 1 turn |
| Wither (weakness) | Witherhex | Your attacks deal −3 | 3 turns |
| Mute (silence) | Mutebind | You cannot cast magic | 2 turns |
| Leech | Shadowleech | −2 HP per turn. It **jumps** to anyone who targets you with an attack card (even if blocked) and keeps its remaining duration | 6 turns |
| Doom | The Final Hourglass | At the start of your 5th turn you **Ascend**. Cleansed by Shamal Breath, Lantern of Mercy or Watcher of the Ziggurat, or passed on with Fateweaver's Bargain | 5 turns |

- **Curse protection:** The Warding Hand, Aegis of Sumer, The Unmaking Seal, and immunity from Watcher of the Ziggurat.

## 8. Gold & Trading
- **Merchant:** buy a random card for 8 Gold, or sell a card for its price (common 3, rare 6, epic 10, legendary 15). Each once per turn, both free actions.
- **Player trades:** a free-form offer (cards/gold for cards/gold), once per turn. Both players must accept. A bought card goes into your hand (max 10).
- **Gold cards (main action):** Caliph's Purse (+10), The Fortieth Thief (steal 8), Midnight Bazaar (pay 6, take a random card), Silk Road Pact (swap), Tribute to the Throne (each enemy pays 3).
- **Gilded Pardon** is a defensive reaction, not a main action.
- If your hand goes above 10, sell to the merchant until you are back to 10.

## 9. Guardians
- One guardian at a time. Summoning a new one replaces the old one.
- Every guardian has **8 HP** and lasts **4 of your turns**.
- Any **single-target** attack or spell may target the guardian instead of its owner. Guardians cannot block, and they break at 0 HP.
- Anqa the Ashborn: heal 3 each turn. Lamassu of the Gate: +2 to every defense card. Sarsar Wolf: +2 to every attack. Watcher of the Ziggurat: immunity to new curses, and clears your statuses when summoned.

## 10. Sudden Death: the Collapse
- It starts on a round that depends on the number of players (about 36 total turns in):

| Players | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|
| Collapse starts on round | 18 | 12 | 9 | 8 | 6 |

- At the start of **each of your turns** during the Collapse you take damage = (current round − start round + 1): 1, then 2, 3, 4… This damage **cannot be blocked**.
- During the Collapse, **all healing is halved** (round down).

## 11. Win Condition
- The last player alive wins.
- If the last players Ascend at the same moment (for example through Mirror or Answering Flame), the one with higher HP before the hit wins. If they were tied, the win is shared.

## 12. Card Draw, Replacement & Comeback
- The pool is shared and infinite. Each card is drawn by its weight (common 10, rare 5, guardians 4, epic 2, legendary 1).
- Every card played is replaced at once, back up to 8 cards.
- **Mercy of Fate:** if you have the lowest HP among living players (and not everyone is tied), your draws use boosted weights: rare ×1.5, epic ×2, legendary ×2.
- **Last Stand:** at 10 HP or less, all your attacks deal +2.
- **The Last Grudge** grows stronger as your HP drops, and the **Crown of Gilgamesh** sets your HP to the highest at the table.

---

## Balance Notes
**Damage model.** After tuning, a played attack or spell offers ~8.4 damage on average (base 6–11, plus Attack+). A typical 8-card hand holds ~1.5 defense cards (14 of 77 cards, ~19% of draw weight), and a common block is 5–7, doubled on an element counter. In the sim, 28% of hits are fully blocked and ~5.2 damage gets through per hit, i.e. **~4.8 HP per turn** (plus ~1 HP per turn from statuses), against ~1.5 HP per turn of healing. About 54% of main actions are attacks, 24% magic and 11% curses.

**Why 40 HP stays.** Each round, every player takes about one action's worth of damage (n players attack, spread over n targets), so the number of rounds per match barely depends on player count: ~11 rounds at 40 HP. Dropping to 36 HP saved only ~0.8 rounds, so 40 stays and leaves room for defensive play. Instead, base damage was raised ~25% (e.g. Emberwake 7→9), because in the first pass 92% of games were only decided by sudden death.

**Match length.** 4 players: ~10.8 rounds = ~43 turns. At ~15 s per turn including the defense window, that is **~11 minutes**. 6 players: ~9.6 rounds = ~58 turns = **~14 minutes**. 2 players: ~10 rounds = 20 turns, a ~5–6 minute duel. The Collapse start scales with player count (ceil(36 / players)), which caps the total turn count and so the real time. No simulated game went past 24 rounds.

**Counterplay over luck.** The element wheel turns a 6-point block into 12 (full block) or 3, so picking the right defense matters more than how many defense cards you hold. Light/Dark attacks bypass normal armor, so their base damage is low (6) to make up for it. Every game-swinging card (legendaries, Doom, big spells) has at least two answers (Unmaking Seal, curse wards, cleanse, reflect).

**Fairness & comebacks.** The rotating first player removed a seat bias (in the first pass, late seats won up to 2× as often in 5–6 player games). The mid-game HP leader now wins ~50% of 4-player games (fair baseline 25%): a lead matters but does not decide the game. Comeback draws, Last Stand, The Last Grudge and the Crown of Gilgamesh give catch-up tools. Last Stand alone changes little in the sim (~2 points), so most of its value is in how it feels at low HP.
