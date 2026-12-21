// Hides a row on one of the master sheet's issue tabs as soon as its Done box is ticked, so the tab
// keeps showing only its to-do rows. Paste into the sheet's Extensions → Apps Script and save.
// Optional: without it, a ticked row stays in view until the next report run hides it.

// The issue tabs, named as in ISSUE_TABS in sheet.js. Summary and Everything are left alone.
var ISSUE_TAB_NAMES = [
    'Add to MA',
    'Quality changed',
    'Missing link',
    'Possibly removed',
    'Not in collection',
    'Awaiting review',
]

function onEdit(e) {
    var sheet = e.range.getSheet()
    if (ISSUE_TAB_NAMES.indexOf(sheet.getName()) === -1) return

    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    var doneColumn = header.indexOf('Done') + 1
    if (doneColumn === 0) return

    // One edit can cover several cells, e.g. a paste or ticking a selection with the space bar.
    var first = e.range.getRow()
    var last = e.range.getLastRow()
    if (doneColumn < e.range.getColumn() || doneColumn > e.range.getLastColumn()) return

    for (var row = Math.max(first, 2); row <= last; row++) {
        if (sheet.getRange(row, doneColumn).getValue() === true) sheet.hideRows(row)
    }
}
