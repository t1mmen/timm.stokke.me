# timm.stokke.me

One site, shown the way I built it in 1998, 2000, 2001, 2002, 2003, 2015, 2018, 2023, or now. Drag the red marker.

- `yarn dev` runs it, `yarn build` builds it, `yarn check` type-checks it.
- `yarn line` recounts the days behind the line (`src/data/line.json`).

#### Adding an era

Pages are written once and never know which era is showing. An era is:

1. an entry in `src/data/eras.ts`, with a date from the archive and its own words for the labels
2. a stylesheet, `src/styles/<year>.css`, scoped to `html[data-era='<year>']`
3. its original graphics in `src/assets/eras/<year>`
4. a spot to look at through the letters on the 2026 homepage, in `src/scripts/windows.ts`

The line gives every era the same room, so the others move over by themselves. A stylesheet can repaint the time strip but must leave its size alone: a year has to stay in the same place in every era.

Web fonts are declared in `astro.config.mjs`. A browser only fetches the ones the era on screen uses.

#### How true are they?

Layouts, colours and graphics come from the old sites themselves or their captures on archive.org. The logos are redrawn in their own style to say timm.stokke.me, and the name each site had then shows next to its year.

- **2001**: only the intro page survives. The pages behind it are a guess in the same style.
- **2002, 2003, 2015**: some headings are hard to read in their original colours. Anyone whose system asks for more contrast gets darker or lighter ones.
- **2018**: the site was a portrait and "@todo all this". The rest uses the defaults of the kit it was made with.
