# Njoya navigation studies

Open [Navigation studies.html](Navigation%20studies.html) from a local checkout
to try all six menus offline. Choose **Desktop** or **Phone**, then select a
section in any menu to compare the same state across all six.

![Six navigation designs for Work, Lab, Objects and About](Overview.png)

| Key | Study | ID | Visual cue |
| --- | --- | --- | --- |
| 1 | The cast | `cast` | Studio characters and a hand of cards |
| 2 | Proof marks | `proof` | Numbered labels and a drawn circle |
| 3 | Swatch book | `swatches` | Coloured paper samples |
| 4 | Light board | `lights` | Amber dot-matrix lettering |
| 5 | Contact sheet | `film` | Film frames with paired photographs |
| 6 | The guide | `guide` | The Observer walks between stops |

## Compare on the portfolio

The local preview uses the Pages export at `njoya-studio/out`. To create it
from the repository root, run the following with Node.js 22. Skip `npm ci`
if the app dependencies are already installed.

```sh
cd njoya-studio
npm ci
NEXT_PUBLIC_BASE_PATH="" npm run build:pages
cd ..
node design-plans/navigation/serve.cjs
```

Open [the comparison](http://127.0.0.1:4176/study/) or jump to
[Swatch book on Work](http://127.0.0.1:4176/study/#swatches/work/).
Press **1–6** to switch designs on the same page. **Esc** returns to the
overview. The preview hides the site's own menu and disables checkout and
form submissions. Stop it with **Ctrl+C**.

## Change the site later

The studio chose **06 The guide** in commit `1a7e6eb`. The selectors above
only affect the preview. The standalone HTML and PNG capture the original
studies and work independently of future portfolio changes.

To adopt another design, find its ID in [menus.js](menus.js) and
[menus.css](menus.css). Adapt that menu's markup and motion in
[StudioNavigation](../../njoya-studio/components/studio-navigation.tsx)
and [its styles](../../njoya-studio/components/studio-navigation.module.css).
Keep the existing section links, active route, keyboard support, reduced
motion and space for the phone menu. [serve.cjs](serve.cjs) lists the artwork
used by the studies. Test the chosen version in the app before releasing it.
