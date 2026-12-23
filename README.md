# timm.stokke.me

One site, shown the way I built it in 1998, 2000, 2001, 2002, 2003, 2015, 2018, 2023, or now. Drag the red marker.

- `yarn dev` runs it, `yarn build` builds it, `yarn check` type-checks it.
- `yarn line` recounts the days behind the line (`src/data/line.json`).

#### Adding an era

Pages are written once and never know which era is showing. An era is:

1. an entry in `src/data/eras.ts`, with a date from the archive and its own words for the labels
2. a stylesheet, `src/styles/<year>.css`, scoped to `html[data-era='<year>']`
3. its original graphics in `src/assets/eras/<year>`
4. optionally a door, see below

The line gives every era the same room, so the others move over by themselves. A stylesheet can repaint the time strip but must leave its size alone: a year has to stay in the same place in every era.

Web fonts are declared in `astro.config.mjs`. A browser only fetches the ones the era on screen uses.

#### The doors

The pages stay true. Everything silly is behind one button on each of them, that says what it does. Escape, Back or the button leads out again. `/play` lists them all, with a picture and a few words about each.

- `src/doors/index.ts` lists them, with what opens each one. `src/doors/<year>.ts` is what happens, loaded on the click.
- `src/scripts/doors.ts` opens and closes them, and `/?era=2001&in` links straight inside.
- What the button says is `door` in `src/data/eras.ts`. The list is `src/pages/play.astro`, with its pictures in `src/assets/play`.

1998, 2000 and now open onto real levels: jungle1 for Quake 2, and The Desert Hit (cs_desert) for Counter-Strike. `src/world` draws them, and `src/world/looks/<year>.ts` is how each year would have. To compile a level again:

```
node scripts/world/compile.mjs path/to/jungle1.bsp path/to/cs_desert.bsp
node src/doors/2000/pack.mjs
```

The second line packs the desert to half its size.

Only my own geometry and light go in. No textures, sounds or art from either game are in here.

#### How true are they?

Layouts, colours and graphics come from the old sites themselves or their captures on archive.org. The logos are redrawn in their own style to say timm.stokke.me, and the name each site had then shows next to its year.

- **1998**: the original was a black page on a white one. Here the black goes to the edges.
- **2001**: only the intro page survives. The pages behind it are a guess in the same style.
- **2002, 2003, 2015**: some headings are hard to read in their original colours. Anyone whose system asks for more contrast gets darker or lighter ones.
- **2018**: the site was a portrait and "@todo all this". The rest uses the defaults of the kit it was made with.
