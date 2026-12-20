# Family Giving Tracker

A static page that reads and writes a private Google Sheet. The repository holds no giving data: the page loads the sheet only after a Google sign-in, and the sheet's sharing settings decide who can read or edit.

## Screens

- **Decide**: proposed gifts for the year, with last year's total; approve, defer, or decline.
- **Execute**: approved gifts not yet sent, grouped by vehicle; mark sent, then confirm. Vehicles that pay by check get an **Envelope** button on each gift and a **Print check envelopes** button for every gift whose method is Check; they print 6.5" x 4" envelopes addressed from the organization's address fields.
- **Budget**: totals by location, vehicle, and who directs, against the soft targets; the giving pyramid.
- **History**: gifts by organization and year; click an organization for its full history.

## Files

- `config.js`: OAuth client ID, browser API key, project number and spreadsheet ID (public identifiers; the key is restricted to this site).

The page asks only for Google's per-file permission (`drive.file`). On first use each person selects the giving sheet once in Google's picker, which opens showing only that file.
- `app.js`: all logic. Rows are matched by Gift ID, so sorting the sheet by hand is safe.
- `index.html`, `style.css`: the page.

## Sheet layout expected

Tabs `Gifts`, `Organizations`, `Config`. Columns are found by header name, so they can be reordered but not renamed.

## Running locally

`python3 -m http.server 8000`, then open `http://localhost:8000/`. Add `?demo` to try it with invented data and no sign-in.

## Demo and starting a new tracker

`?demo` shows the tracker with invented data (`demo.js`): the Darcys and Bingleys of Pride and Prejudice giving in Derbyshire and Hertfordshire, with invented
organizations and amounts in dollars, about
$120K a year across some 55 gifts, with history back four years. Nothing is saved.

The demo's **Start your own tracker** button creates a Google Sheet in the visitor's own Drive, blank or filled with the
demo data, and opens the tracker on it at `?sheet=<sheet id>`. That address is the visitor's own tracker: the data lives
in their sheet, and this page (with the `drive.file` permission) can open only sheets it created or that the user picks.
Without `?sheet=`, the page opens the sheet named in `config.js`.

Sheets made this way carry two extra lists on the Config tab, "Vehicle methods" (`Vehicle: Method, Method`) and
"Switchable vehicles"; a sheet without them uses the `methods` and `switchable` settings in `config.js`. Soft targets for
a location are rows named `<Location>, maximum share of total`, `<Location>, minimum share of total`,
`<Location>, maximum number of gifts` and `<Location>, maximum gifts of $2,500 or less`.

Envelope return addresses come from an optional "Return addresses" column on the Config tab (anywhere in row 1), one cell per
location: `Cape Cod: Name | Street | City ST ZIP`. A line for `Other` covers every location without its own. They live in the
sheet so that home addresses stay out of this public repository.
