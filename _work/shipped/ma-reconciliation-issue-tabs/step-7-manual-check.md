# Step 7 manual check: `report` writes every tab

Run these from PowerShell at the repo root, against the real master sheet ("Movies Anywhere
reconciliation"). The worker that wrote Step 7 only read the sheet; it wrote nothing to it. Keep the
Step 6 copy until this has run cleanly: it is the recovery path.

What the worker read on 2026-12-21, before any `report`: the eight tabs are there in order (Summary,
the six issue tabs, Everything), no `Issues` tab, no row on the wrong tab. Rows per tab: Add to MA
145 (144 open), Quality changed 1 (1), Missing link 1186 (1186), Possibly removed 26 (22), Not in
collection 31 (31), Awaiting review 6 (0). Everything is empty.

## 1. Before the run (RED)

- [ ] Pick one open row on **Add to MA** and note its Title and Last found.
- [ ] Tick one row on **Missing link** and note its Title. Delete nothing.
- Before this step's change, `report` failed: it read and wrote the `Issues` tab, which Step 6
  deleted, and called functions that no longer exist.

## 2. Run the reconciliation

Use the `ma-reconcile` skill's flow: `match`, answer any review questions with `decide`, then:

```
npm run ma:reconcile -- report
```

Expected output, roughly:

```
Report for <export>, run <date>:
  Add to MA: N found, N open
  … (one line per issue tab)
  new rows N, marked fixed N, reopened N
  Everything: N rows
```

## 3. Check

- [ ] Each issue tab shows only its open rows (the ticked Missing link row is hidden).
- [ ] Summary: the open counts match the chat output and each tab; each Tab link opens its tab.
- [ ] Everything lists every row with its Issue (the tab name). The ticked Missing link row shows
      ticked there. Typing in a cell on Everything shows a warning; cancel it.
- [ ] Tick a row on Add to MA, then look at Everything without running: it shows ticked.
- [ ] Rename the Awaiting review tab (e.g. to "Awaiting review x") and run `report`: it stops with
      "The master sheet has no tab named Awaiting review …", and Summary's Last run is unchanged.
      Rename it back.
- [ ] Give one tab a color and fill one row with a color, run `match` and `report` again: both are
      kept, and `match` asks no new review questions.
