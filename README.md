# SEO Competitor Keyword Overlap

A client-side webapp that identifies overlapping keywords between a client site and their competitors, comparing SEO rankings side by side.

## Features

- **Upload Moz CSV exports** for a client and multiple competitors
- **Merged keyword table** — one row per keyword with rank columns for the client and each competitor
- **Custom naming** — rename the client and competitors for cleaner reports
- **Filters** — by competitor, rank comparison, minimum volume, keyword search
- **Sortable columns** — click any header to sort
- **CSV export** — download the current filtered view
- **Persistent state** — data is saved to localStorage so you can safely refresh the page
- **Dark mode** — Bootstrap 5 dark theme

## Usage

1. Open `index.html` in a browser (no server required)
2. Upload a Moz "Keywords by Site" CSV for the client
3. Upload one or more competitor CSVs
4. Optionally name the client and competitors
5. Click **Analyze Overlap**
6. Filter, sort, and export as needed

## CSV Format

Expects Moz keyword exports with these columns:

```
Keyword, Min Monthly Volume, Max Monthly Volume, Specific Monthly Volume, Difficulty, [site] Top Rank, [site] Top Ranking URL
```

Example files are included in the `examples/` directory.
