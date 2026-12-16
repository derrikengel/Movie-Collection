# Issue tracker: Notion

Features, bugs, design and data tasks for this project live in the Notion database **Movie Site**
(Personal → Projects). Use the Notion MCP tools for all operations. Do not use GitHub Issues.

- **Database:** https://app.notion.com/p/cfc038572406838db498816180514a19
- **Data source:** `collection://b4b03857-2406-8202-8611-877484a7c254`
- **Page template:** "New task" (`3c903857-2406-80a8-a267-f63790f02a3d`)

## Properties

| Property | Type | Values |
|---|---|---|
| Task name | title | |
| Status | status | Not Started (default), In Progress, Done, Archived |
| Priority | select | Low, Medium, High |
| Type | select | 🎨 Design, 🗂️ Data, ✨ Feature, 🪲 Bug |
| Phase | select | Pre-launch, Post-launch |
| Assignee | person | |
| Due | date | |

## Conventions

- **Create a task**: `notion-create-pages` with the data source as parent. Set Task name, Type, Priority and
  Phase; put the description in the page body.
- **Read a task**: `notion-fetch` with the page URL or ID; use `notion-get-comments` for discussion.
- **List tasks**: `notion-query-data-sources` against the data source, filtering by Status, Type or Priority.
- **Comment on a task**: `notion-create-comment` on the page.
- **Change status or fields**: `notion-update-page` with the new property values.
- **Close**: set Status to Done (completed) or Archived (won't do).

## When a skill says "publish to the issue tracker"

Create a page in the Movie Site database.

## When a skill says "fetch the relevant ticket"

Fetch the Notion page with `notion-fetch`.
