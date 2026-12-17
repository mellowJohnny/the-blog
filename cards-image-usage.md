# `img/cards/` images: what's still used

Sweep date: 2026-12-16 (fourth run: the old `img/cards/` images are deleted). Checked against:
- all 64 live card sets (header, footer and every image in the review text);
- every wax pack, figure and Money Wax item (with set intros);
- the public blog posts (types 1, 3, 4, 5, 98, 99);
- every HTML, JS, CSS and JSON file in the repo.

**Not checked:** draft card sets and draft blog posts. Their list endpoints need a CMS login. An image used only by a draft shows as unused below. The Images page's Delete button does check drafts, so it will still block those.

| Folder | Images | Used | Unused |
|---|---|---|---|
| `img/cards/` (old folder) | 0 | 0 | 0 |
| `img/cards/v2/` | 390 | 378 | 12 |

Phone copies (`-sm.webp`) count as used when their full-size image is used: the pages pick them at 600px and below.

## Unused in `img/cards/v2/` (12)

Copies of old images that the 1983-84 O-Pee-Chee and 1990-91 Bowman reviews don't use (they use new `..._header_`/`..._footer_` uploads instead):

```
img/cards/v2/1983_hero.webp
img/cards/v2/83_84_Footer.webp
img/cards/v2/90_91_Bowman_Header.webp
img/cards/v2/90_91_Bowman_Footer.webp
```

Earlier uploads that were replaced:

```
img/cards/v2/1984-85_O-Pee-Chee_footer_283e21.webp
img/cards/v2/1984-85_O-Pee-Chee_footer_283e21-sm.webp
img/cards/v2/1990-91_Pro_Set_footer_1a0676.webp
img/cards/v2/1990-91_Pro_Set_footer_1a0676-sm.webp
img/cards/v2/1990-91_Pro_Set_header_edf20e.webp
img/cards/v2/1990-91_Pro_Set_header_edf20e-sm.webp
img/cards/v2/1990-91_Pro_Set_middle_bad16d.webp
img/cards/v2/1991-92_Pinnacle_middle_fa0bbf.webp
```
