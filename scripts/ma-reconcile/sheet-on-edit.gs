// Hides a row on the master sheet's Issues tab as soon as its Done box is ticked, because a filter
// view doesn't re-apply after an edit. Paste into the sheet's Extensions → Apps Script and save.
// Optional: without it, a ticked row stays in To do until the view is reopened.

function onEdit(e) {
    var sheet = e.range.getSheet()
    if (sheet.getName() !== 'Issues') return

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
