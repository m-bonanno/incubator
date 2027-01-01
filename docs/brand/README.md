# The logo

A monster comes out of the oven. The owner chose it on 31 December 2026 ([decision 46](../product/decisions.md)). It is not final until the logo and the name are searched among the registered trademarks ([issue 26](https://github.com/m-bonanno/monster-oven/issues/26)).

| File                                              | For                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| `logo.svg`                                        | The symbol, from 32 pixels up                                      |
| `logo-small.svg`                                  | The symbol, from 16 pixels to 31                                   |
| `logo-name-on-light.svg`, `logo-name-on-dark.svg` | With the name, from 32 pixels high                                 |
| `logo-black.svg`, `logo-white.svg`                | In one colour, from 32 pixels                                      |
| `logo-name-black.svg`, `logo-name-white.svg`      | With the name, in one colour, from 32 pixels high                  |
| `logo-animated.svg`                               | An issue goes in, a monster comes out. Still under "reduce motion" |

**The window's icon**, in `packages/shell/icons`, is made from `logo.svg` and `logo-small.svg`, never by hand: run `npm run icons` after either changes, then look at each size.

**Free space**: a quarter of its height, on every side.

## Colours

| Name  | Colour    | Where                              |
| ----- | --------- | ---------------------------------- |
| Night | `#12283f` | The inside, the name, dark grounds |
| Oven  | `#3f7ab5` | The oven                           |
| Ember | `#f2602f` | The monster. Never for text        |
| Light | `#ffd25e` | The knobs                          |
| Glass | `#dbe8f4` | Light grounds                      |
| White | `#ffffff` | The eye, the name on dark          |

## Typefaces

Bricolage Grotesque for the name, Geist for text. Both have the SIL Open Font License 1.1. In the files the name is drawn as shapes: no font is needed.

## Never

- **It never stands for a state.** Its orange is close to ViraUI's warning and error. It does not change colour, blink or go out with the work, and its colours are not used for parts of the app.
- It is not recoloured, stretched, turned or given a shadow.
- It does not go on orange, on a busy ground, or on a grey darker than the page's.
