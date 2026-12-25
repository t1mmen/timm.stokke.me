# timm.stokke.me

One site, shown the way I built it in 1998, 2000, 2001, 2002, 2003, 2015, 2018, 2023, or now. Drag the red marker.

- `yarn dev` runs it, `yarn build` builds it, `yarn run check` type-checks it, `yarn format` tidies it.
- `yarn test` builds it and tries it in Chrome, Firefox and Safari's engine. See [Tests](#tests).
- `yarn line` recounts the days behind the line (`src/data/line.json`), up to the last whole month.
- `resolutions` in `package.json` keeps three packages that others bring along at versions without known holes. Each can go once `yarn audit` is quiet without it.

#### Adding an era

Pages are written once and never know which era is showing. An era is:

1. an entry in `src/data/eras.ts`, with a date from the archive and its own words for the labels
2. a stylesheet, `src/styles/<year>.css`, scoped to `html[data-era='<year>']`
3. its original graphics in `src/assets/eras/<year>`
4. optionally a door, see below

The line gives every era the same room, so the others move over by themselves. A stylesheet can repaint the time strip but must leave its size alone: a year has to stay in the same place in every era.

Web fonts are declared in `astro.config.mjs`. A browser only fetches the ones the era on screen uses.

#### The doors

Every year has something to play, behind a button that says what it does. Escape, Back or the button leads out again. `/play` lists them all, with a picture and a few words about each.

- `src/doors/index.ts` lists them, with what opens each one. `src/doors/<year>.ts` is what happens, loaded on the click.
- `src/scripts/doors.ts` opens and closes them, and `/?era=2001&in` links straight inside.
- What the button says is `door` in `src/data/eras.ts`. The list is `src/pages/play.astro`, with its pictures in `src/assets/play`.

1998 and 2000 open onto real levels: jungle1 for Quake 2, and The Desert Hit (cs_desert) for Counter-Strike. `src/world` draws them, and `src/world/looks/<year>.ts` is how each year would have. To compile a level again:

```
node scripts/world/compile.mjs path/to/jungle1.bsp path/to/cs_desert.bsp
node scripts/world/pack.mjs
```

The desert is the map from Beta 1.1. The second line packs it to half its size.

Only my own geometry and light go in. No textures, sounds or art from either game are in here.

#### The crew

On the 2026 page someone small hides behind one of the lines. Touch him, or the line, and a crew of tiny Timms acts out what it says. There is one of them for every day I made something in the past year.

- What has `data-act="<name>"` in `src/pages/index.astro` can be touched. The scene with that name is in `src/crew/life.ts`, `skills.ts` or `album.ts`.
- `src/crew/index.ts` runs them, `stage.ts` moves and draws them, and `cue.ts` is what the scenes have in common.
- `hide.ts` picks where he hides, and `portrait.ts` takes the group photo once the nine main scenes are found.
- A scene may move and hide words, but never changes the text. What it draws and the words it lifts are put back for it. Anything else it does to the page goes through `cue.undo`, so the page is itself again when the scene ends or is interrupted.
- With reduced motion there is no crew, only a homepage.

#### Tests

`tests` holds what has to stay true: everything there is to play opens and leaves the page as it was, every scene ends and does the same, and the marker, the keyboard and Back get you where they say. It uses the Chrome you have. The other two are downloaded once, with `npx playwright install firefox webkit`.

```
yarn test                       everything, a few minutes
yarn test --project=chrome      one browser
yarn test -g hats               what has "hats" in its name
SITE=https://… yarn test        a site that is deployed already
```

#### How true are they?

Layouts, colours and graphics come from the old sites themselves or their captures on archive.org. The logos are redrawn in their own style to say timm.stokke.me, and the name each site had then shows next to its year.

- **1998**: the original was a black page on a white one. Here the black goes to the edges.
- **2001**: the intro page and the header of the pages behind it survive. The rest of those pages is a guess in the same style.
- **2002, 2003, 2015**: some headings are hard to read in their original colours. Anyone whose system asks for more contrast gets darker or lighter ones.
- **2018**: the site was a portrait and "@todo all this". The rest uses the defaults of the kit it was made with.
