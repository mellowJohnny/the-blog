# Set review images: which reviews still use old (non-`/v2`) images

Sweep date: 2026-12-15. Covers all 64 live card sets: every image in each set's header, footer and review text, read from `getCardSetsByYear`.

| Result | Sets |
|---|---|
| No `/v2` images at all | 11 |
| Mixed: one or more old images in the review text | 21 |
| All `/v2` | 32 |

Old images live in `img/cards/` (not `img/cards/v2/`), so they have no `-sm` phone copy. Phones get the full-size file.

## No `/v2` images (11 sets)

| Set | Review | Header | Footer | Review text |
|---|---|---|---|---|
| 1983-84 O-Pee-Chee | [/reviews/1983-84-o-pee-chee/](https://www.junkwaxhockey.com/reviews/1983-84-o-pee-chee/) | `1983_hero.webp` | `83_84_Footer.webp` | `83_84+Rack.webp` |
| 1990-91 Bowman | [/reviews/1990-91-bowman/](https://www.junkwaxhockey.com/reviews/1990-91-bowman/) | `90_91_Bowman_Header.webp` | `90_91_Bowman_Footer.webp` | `90_91_Bowman_Middle.webp` |
| 2021-22 Upper Deck Tim Hortons | [/reviews/2021-22-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2021-22-upper-deck-tim-hortons/) | `2021_hero.webp` | `21_22_TimsFooter.webp` | `timmies_retro.webp`, `21_22_Tims_Middle.webp` |
| 2021-22 Upper Deck Tim Hortons Team Canada | [/reviews/2021-22-upper-deck-tim-hortons-team-canada/](https://www.junkwaxhockey.com/reviews/2021-22-upper-deck-tim-hortons-team-canada/) | `21_22_Timmies_TC_Header.webp` | `21_22_Timmies_TC_Footer.webp` | `Hockey_Canada.svg`, `21_22_Timmies_TC_Middle.webp` |
| 2022-23 Upper Deck Tim Hortons | [/reviews/2022-23-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2022-23-upper-deck-tim-hortons/) | `2022_hero.webp` | `22_23_Timmies_Footer.webp` | `timmies_retro.webp`, `22_23_Timmies_Middle.webp` |
| 2023 Upper Deck Tim Hortons Legends | [/reviews/2023-upper-deck-tim-hortons-legends/](https://www.junkwaxhockey.com/reviews/2023-upper-deck-tim-hortons-legends/) | `2023_hero_legend.webp` | `23_timmies_Legends_footer.webp` | `timmies_retro.webp`, `23_timmies_Legends_middle.webp` |
| 2023-24 Upper Deck Tim Hortons | [/reviews/2023-24-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2023-24-upper-deck-tim-hortons/) | `2023_hero.webp` | `23_24_Timmies_Footer.webp` | `timmies_retro.webp`, `23_24_Timmies_Middle.webp` |
| 2023-24 Upper Deck Tim Hortons Greatest Duos | [/reviews/2023-24-upper-deck-tim-hortons-greatest-duos/](https://www.junkwaxhockey.com/reviews/2023-24-upper-deck-tim-hortons-greatest-duos/) | `2023_hero_duo.webp` | `23_timmies_duo_footer.webp` | `timmies_retro.webp`, `23_timmies_duo_middle.webp` |
| 2024-25 Upper Deck Tim Hortons | [/reviews/2024-25-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2024-25-upper-deck-tim-hortons/) | `2024_hero.webp` | `24_25_Timmies_Footer.webp` | `timmies_retro.webp` |
| 2025-26 Upper Deck Tim Hortons | [/reviews/2025-26-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2025-26-upper-deck-tim-hortons/) | `2025_hero.webp` | `25_25_Timmies_Bottom.webp` | `timmies_retro.webp`, `25_26_Tims_Middle.webp` |
| 2026-27 Upper Deck Tim Hortons | [/reviews/2026-27-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2026-27-upper-deck-tim-hortons/) | `26_27_Timmies_Header.webp` | `26_27_Timmies_Footer.webp` | `timmies_retro.webp`, `26_27_Timmies_Middle.webp` |

## Mixed: header and footer in `/v2`, one old image in the review text (21 sets)

| Set | Review | Old image |
|---|---|---|
| 1982-83 O-Pee-Chee | [/reviews/1982-83-o-pee-chee/](https://www.junkwaxhockey.com/reviews/1982-83-o-pee-chee/) | `82_83_OPC_Middle.webp` |
| 1991-92 McDonald's All Stars | [/reviews/1991-92-mcdonalds-all-stars/](https://www.junkwaxhockey.com/reviews/1991-92-mcdonalds-all-stars/) | `42nd_1991_All-Star_Game.gif` |
| 1991-92 Stadium Club | [/reviews/1991-92-stadium-club/](https://www.junkwaxhockey.com/reviews/1991-92-stadium-club/) | `91_92_Stadium_Middle.webp` |
| 1992-93 McDonald's All-Stars | [/reviews/1992-93-mcdonalds-all-stars/](https://www.junkwaxhockey.com/reviews/1992-93-mcdonalds-all-stars/) | `43rd_1992_All-Star_Game.gif` |
| 1993-94 McDonald's NHL All Stars | [/reviews/1993-94-mcdonalds-nhl-all-stars/](https://www.junkwaxhockey.com/reviews/1993-94-mcdonalds-nhl-all-stars/) | `44th_1993_All-Star_Game.gif` |
| 1994-95 McDonald's Three Star Collection | [/reviews/1994-95-mcdonalds-three-star-collection/](https://www.junkwaxhockey.com/reviews/1994-95-mcdonalds-three-star-collection/) | `45th_1994_All-Star_Game.gif` |
| 1995-96 McDonald's Pinnacle 3D Game Breakers | [/reviews/1995-96-mcdonalds-pinnacle-3d-game-breakers/](https://www.junkwaxhockey.com/reviews/1995-96-mcdonalds-pinnacle-3d-game-breakers/) | `mcHockey.webp` |
| 1996-97 McDonald's Pinnacle 3D Ice Breakers | [/reviews/1996-97-mcdonalds-pinnacle-3d-ice-breakers/](https://www.junkwaxhockey.com/reviews/1996-97-mcdonalds-pinnacle-3d-ice-breakers/) | `mcHockey.webp` |
| 1997-98 McDonald's Upper Deck ice | [/reviews/1997-98-mcdonalds-upper-deck-ice/](https://www.junkwaxhockey.com/reviews/1997-98-mcdonalds-upper-deck-ice/) | `mcHockey.webp` |
| 1998-99 McDonald's Upper Deck ice | [/reviews/1998-99-mcdonalds-upper-deck-ice/](https://www.junkwaxhockey.com/reviews/1998-99-mcdonalds-upper-deck-ice/) | `mcHockey.webp` |
| 1999-00 McDonald's Upper Deck Gretzky Performance For The Record | [/reviews/1999-00-mcdonalds-upper-deck-gretzky-performance-for-the-record/](https://www.junkwaxhockey.com/reviews/1999-00-mcdonalds-upper-deck-gretzky-performance-for-the-record/) | `Logo_Edmonton_Oilers.webp` |
| 1999-00 McDonald's Upper Deck Retro | [/reviews/1999-00-mcdonalds-upper-deck-retro/](https://www.junkwaxhockey.com/reviews/1999-00-mcdonalds-upper-deck-retro/) | `mcHockey.webp` |
| 2000-01 McDonald's Pacific Prism | [/reviews/2000-01-mcdonalds-pacific-prism/](https://www.junkwaxhockey.com/reviews/2000-01-mcdonalds-pacific-prism/) | `mcHockey.webp` |
| 2001-02 McDonald's Pacific Prism Gold | [/reviews/2001-02-mcdonalds-pacific-prism-gold/](https://www.junkwaxhockey.com/reviews/2001-02-mcdonalds-pacific-prism-gold/) | `mcHockey.webp` |
| 2002-03 McDonald's Pacific Prism | [/reviews/2002-03-mcdonalds-pacific-prism/](https://www.junkwaxhockey.com/reviews/2002-03-mcdonalds-pacific-prism/) | `mcHockey.webp` |
| 2003-04 McDonald's Pacific Atomic | [/reviews/2003-04-mcdonalds-pacific-atomic-hockey/](https://www.junkwaxhockey.com/reviews/2003-04-mcdonalds-pacific-atomic-hockey/) | `mcHockey.webp` |
| 2005-06 Upper Deck McDonald's Ice Heroes | [/reviews/2005-06-upper-deck-mcdonalds-ice-heroes/](https://www.junkwaxhockey.com/reviews/2005-06-upper-deck-mcdonalds-ice-heroes/) | `mcHockey.webp` |
| 2006-07 McDonald's Upper Deck Ice Heroes | [/reviews/2006-07-mcdonalds-upper-deck-ice-heroes/](https://www.junkwaxhockey.com/reviews/2006-07-mcdonalds-upper-deck-ice-heroes/) | `mcHockey.webp` |
| 2007-08 McDonald's Upper Deck Ice Heroes | [/reviews/2007-08-mcdonalds-upper-deck-ice-heroes/](https://www.junkwaxhockey.com/reviews/2007-08-mcdonalds-upper-deck-ice-heroes/) | `mcHockey.webp` |
| 2019-20 Upper Deck Tim Hortons | [/reviews/2019-20-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2019-20-upper-deck-tim-hortons/) | `timmies_retro.webp` |
| 2020-21 Upper Deck Tim Hortons | [/reviews/2020-21-upper-deck-tim-hortons/](https://www.junkwaxhockey.com/reviews/2020-21-upper-deck-tim-hortons/) | `timmies_retro.webp` |

## Shared logos: one upload fixes many sets

- `mcHockey.webp`: 12 McDonald's sets (all mixed). Upload once to `/v2` and swap it in each review.
- `timmies_retro.webp`: 10 Tim Hortons sets (2 mixed, 8 with no `/v2` images).

Replacing these two clears 12 of the 21 mixed sets outright.

## All `/v2` (32 sets)

1981-82, 1984-85, 1985-86, 1986-87, 1987-88, 1988-89, 1989-90, 1990-91 and 1991-92 O-Pee-Chee; 1989-90 Topps;
1990-91, 1991-92 and 1992-93 O-Pee-Chee Premier; 1990-91, 1991-92 and 1992-93 Pro Set; 1991-92 Pro Set Platinum;
1990-91 and 1991-92 Score Canadian; 1990-91, 1991-92 and 1992-93 Upper Deck; 1991-92 and 1992-93 Parkhurst;
1991-92 and 1992-93 Pinnacle; 1991-92 Ultimate Original 6; 1992-93 Fleer Ultra; 1992-93 O-Pee-Chee 25th Anniversary;
1992-93 Topps; 1993-94 Leaf; 1993-94 O-Pee-Chee Premier.
