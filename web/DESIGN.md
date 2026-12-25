# Design

Cut tiles on lime plaster, for the digital services of a Moroccan university: a geometry that comes from the craft, calm
surfaces to work on, every state readable at a glance.

## Principles

1. **One geometry.** The eight-pointed star of zellige and the tiles between four stars, in `lib/zellige.ts`. Every entity has
   its place around one star, and a ticket goes from tile to tile. It is the mark, the landing page, the stops of a ticket, the
   track in a status badge, the bar of a due date, the empty pages. A tile always says something: how far, how much, or
   that something is missing. Only the foot of the navigation and the head of the home page are there to be looked at.
2. **Colour means state.** Zellige green is where you are and what you can use. The other colours belong to a status, a priority or
   an outcome. Avatars and icons stay neutral.
3. **Never by colour alone.** A word is always there, and a shape: use `StatusBadge` and `PriorityBadge`.
4. **Depth is light.** A panel is cut like plaster: a bright upper edge, a warm shade below. No heavy borders, no panel in a
   panel.
5. **Dense, not cramped.** 15 px text, 13 px for what comes second, 36 px controls (44 px under a finger).
6. **Plum is internal.** `internal-note` and `tone="internal"` are for what requesters must not see, and for nothing else.

7. **The arch is rare.** It frames the way in (the landing page, and the sign-in page of Keycloak) and pages with nothing in
   them, and nothing else.
8. **Craft, not postcard.** No lantern, carpet, camel, flag, minaret, or name of a real place. Examples say "Agent A" and
   "Institution A".

## Tokens (`app/globals.css`)

Tailwind's own colours, shadows and radii are switched off: only these exist.

| Use | Classes |
|---|---|
| Surfaces | `bg-canvas` page, `bg-surface` panel, `bg-raised` menu, `bg-sunken` well, `bg-hover` |
| Text | `text-ink`, `text-muted`, `text-accent` |
| Lines | `border-line` separates, `border-control` outlines a control |
| Outcome | `text-danger`, `bg-danger-soft`, with `new` (info), `resolved` (success), `waiting` (warning) in the same way |
| Status | `new`, `progress`, `waiting`, `resolved`, `closed`: `text-…` on `bg-…-soft`, `fill-…` in charts |
| Glazes | `fill-tile-blue`, `-green`, `-saffron`, `-clay`, `-lime`: drawings on `console` only, never text or a state |
| Depth | `shadow-panel`, `shadow-raised`, `shadow-overlay` |
| Radius | `rounded-xs` mark, `-sm` badge, `-md` control, `-lg` panel |
| Text size | `text-xs` 12, `-sm` 13, `-base` 15, `-lg` 17, `-xl` 20, `-2xl` 24, `-3xl` 30, `-4xl` 40 px (Arabic 6 % larger by itself) |
| Space | 2 inside a group, 4 between controls, 6 between panels; `p-5` in a panel |
| Motion | `transition-colors` (140 ms by default), `animate-rise` for what appears |

- A theme is the CSS property `color-scheme`; colours are `light-dark()` pairs. Do not write `dark:`. A new colour goes in
  `globals.css` as a hex pair and in `test/contrast.test.ts` with what it is put on.
- Headings are the same typeface, wider, and the title of the landing page in Arabic is Reem Kufi (`font-display`, never smaller), whose straight cuts fit the tiles (SIL Open Font License,
  served by the app itself). Write `<h1>` to `<h3>` and only set the size.
- `tile-row` cuts a box into tiles that touch, `tile-column` does it from the top down: give a height, a width and a `bg-…`.
- `collapsed:` applies when the side navigation is folded.

## Components (`components/ui/`)

All work in server components.

```tsx
<PageHeader title={t("tickets.title")} description="…" trail={[{ href: "/tickets", label: "…" }]} actions={…} />
<Panel title="…" description="…" actions={…}>…</Panel>      {/* flush for a table; level={3} in a section */}

<ButtonLink href="/tickets/new" variant="primary" icon="plus">…</ButtonLink>   {/* secondary (default), quiet, danger */}
<Button icon="download" onClick={…}>…</Button>  <IconButton icon="close" label="Close" onClick={…} />
<SubmitButton className="button-danger">…</SubmitButton>      {/* components/form.tsx; the classes also fit any link */}

<StatusBadge status="WAITING" />  <PriorityBadge priority="HIGH" />  <Badge tone="warning">…</Badge>
<Due ticket={ticket} />  <Progress value={0.4} className="fill-accent" />
<Time value={iso} />  <Time value={iso} exact />  <Avatar name="Agent A" />

<Panel flush>
  <Table columns={[{ label: "…", className: "w-36" }]}>
    <Row><Cell label="…">…</Cell><Cell wide>…</Cell></Row>    {/* label: shown when the cells are stacked */}
  </Table>
</Panel>
<Pagination page={1} totalPages={3} href={(page) => `/tickets?page=${page}`} />

<Tabs label="…" items={[{ href: "/tickets", label: "…", count: "12", current: true }]} />
<Segmented name="days" legend="…" value="30" options={[{ value: "30", label: "…" }]} />
<Input name="q" label="…" labelHidden icon="search" type="search" />  <Select name="status" label="…">…</Select>

<Menu label="…" icon="more"><Link className="menu-item" href="…">…</Link></Menu>
<Dialog trigger="…" icon="plus" title="…">…</Dialog>
<Notice tone="warning" title="…">…</Notice>  <Toast tone="danger" onClose={clear}>…</Toast>
<EmptyState icon="search" title="…" text="…">…</EmptyState>  <Skeleton className="h-4 w-32" />
<Icon name="clip" />
```

`components/zellige.tsx`: `Star` for a stop or a place, `Niche` for the arch of an empty page, `Threshold` for the head of the home page, `Courtyard` for the landing page.

`ActionForm`, `TextField`, `SelectField`, `FormDetails` and `SubmitButton` in `components/form.tsx` are for forms that save:
they keep the text after a problem, move the focus, lock the button and work without JavaScript. Several of them about one
thing go in `OneFormAtATime`, or two quick clicks end in a conflict with oneself. `components/ui/field.tsx` is for forms that
only change the address.

A table has a fixed layout: the widths of its columns must leave about 16 rem for the free one in a container of 60 rem, which is
what a 1280 px screen has. Below 48 rem the cells stack.

## Figures and charts

`components/figures.tsx` is for three to five figures, each with its meaning in words; `components/part.tsx` for a part of a page
whose data can fail alone. `components/stats/`: `FlowChart` for two counts per day, `BarList` for shares.

- Drawn by the server as SVG. Only the reading of a value needs JavaScript, and the table below gives the same without it.
- What cannot be measured is "–" with the reason, never 0. A scale starts at 0 and has whole steps.
- In Arabic time runs from right to left. The status track, the bar of a due date and the browser's slider already do, and a
  chart that went the other way would put the newest day where reading starts.

## Addresses

`/home`, `/tickets`, `/tickets/new`, `/board`, `/stats`, `/help`, `/notifications`, and under `/admin/`: `entities`, `users`,
`templates`, `announcements`, `articles`, `sla`, `audit`. They are in `lib/navigation.ts`, their names in `messages/*.json` under
`nav`. The command palette (Ctrl+K, Command+K on a Mac) offers the same pages by role, and Ctrl+/ lists the shortcuts. No
shortcut is a single letter: screen readers use those.

## Do

- One `PageHeader` and at most one primary button per page.
- Put `<LinkPending />` in a link to a slow page: the loading line and the skeleton follow.
- Logical directions only: `ms-`, `pe-`, `start-`, `text-start`. Names and subjects in `<bdi>`, longer texts in `user-text`.
- Say in an empty page what to do next. Give every icon alone a name.
- Try the page at 360 px, in Arabic, in both themes, with the keyboard, and without JavaScript.

## Don't

- No `loading.tsx`, and no `<Suspense>` around something needed: without JavaScript people would only see the skeleton.
- No `style` attribute, inline script, or anything from another site: the browser refuses them (`lib/csp.ts`). Drawings use SVG attributes.
- No tiles behind text or data, and no gradient outside `Courtyard`. No glass, emoji, text in capitals, or icon package.
- No motion that repeats, except while something loads. The one that is made to be watched is the light coming in on the
  landing page: once, under three seconds, and with reduced motion it is simply there.
