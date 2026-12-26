# Find duplicate rows in a CSV

> Part of a set of thirty-six small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Two exports pasted into one file, the same customer in twice with the email typed in capitals once, and no way to tell which copy the CRM actually uses.

This page finds the rows that repeat, shows you the groups before it touches anything, and gives you back a file with the copies removed.

https://mr-noor-aldeen.github.io/dupefinder/

Part of a set of thirty-six small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

## What it does

- Reads comma, semicolon or tab separated files.
- You choose which columns decide that two rows are the same. All columns means the whole row has to match; one column means anything sharing that value is a duplicate.
- Ignores upper and lower case by default, and can ignore extra spaces inside a value.
- Shows every group that repeats, with the row numbers, before you download anything.
- Three ways to resolve: keep the first copy, keep the last copy, or drop every copy of a repeated row.
- Rows whose key is completely empty are left alone and counted separately, because blank lines are usually not duplicates of each other.

## Why the preview comes first

Deleting rows is the one operation where being wrong is expensive and hard to notice. The groups are on screen with their row numbers, so a duplicate that should not have been merged (two different people sharing a company name) is visible before you download.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-one checks: one column and many column keys, case handling, empty keys left in the file in all three modes and treated as ordinary values when asked, each of the three ways to resolve, the header staying put, and two Arabic spellings of one name grouped only when that box is ticked.
