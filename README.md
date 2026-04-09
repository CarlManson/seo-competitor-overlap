# SEO Competitor Keyword Overlap

A client-side webapp that identifies overlapping keywords between a client site and their competitors, comparing SEO rankings side by side.

## Features

- **Any CSV source** — works with Moz, Ahrefs, SEMrush, or any keyword ranking CSV
- **Column mapping** — map your CSV columns to Keyword, Rank, Volume, Difficulty, and URL on upload
- **Auto-detection** — common column names are detected automatically
- **Optional fields** — toggle off Volume, Difficulty, or URL if your data doesn't have them (only Keyword and Rank are required)
- **Merged keyword table** — one row per keyword with rank columns for the client and each competitor
- **Custom naming** — rename the client and competitors for cleaner reports
- **Filters** — by competitor, rank comparison, minimum volume, keyword search
- **Sortable columns** — click any header to sort
- **CSV export** — download the current filtered view
- **Persistent state** — data is saved to localStorage so you can safely refresh the page
- **Dark mode** — Bootstrap 5 dark theme

## Usage

1. Open `index.html` in a browser (no server required)
2. Upload a keyword CSV for the client
3. Map the columns (auto-detected where possible, toggle off fields you don't need)
4. Upload one or more competitor CSVs (same format as the client)
5. Optionally name the client and competitors
6. Click **Analyze Overlap**
7. Filter, sort, and export as needed

## CSV Format

Any CSV with at minimum a **Keyword** column and a **Rank** column. Optional columns include Volume, Difficulty, and Ranking URL.

Example Moz exports are included in the `examples/` directory.
