# Faceoff design

Applies to `apps/faceoff` only; the portfolio has its own look.

## World

A character catalogue in saturated colour. Every game is a character; the lobby is the line-up.

## Colour (`css/skin.css`)

- Ground `--bg` #2b2bbd, wells `--deep` #1b1a80, text white, muted #cfd1ff.
- Primary action `--sun` #ffd22e with `--on-sun` #14104a text.
- Players: `--p0` #ff8a3d, `--p1` #2ee6c5. Each owns a solid name bar and a tinted half.
- Cast tones (`css/lobby.css`): #ff8a3d, #b6f23a, #2ee6c5, #ffd22e, #ff7ab8, #7ed3ff, #cfa8ff, always with dark text.

## Type

M PLUS Rounded 1c (500 / 700 / 800). JetBrains Mono for timers and counts only.

## Shape and components

Pill buttons and segmented switches, 20–24px tiles, no side stripes. One sun-yellow primary action per view.

## Character (`js/mascot.js`)

White body, dark face, game icon as a badge. Body, face and tone derive from the game id; a new game needs no artwork.

## Motion

A character hops and blinks on hover, focus or press. Off under reduced motion.
