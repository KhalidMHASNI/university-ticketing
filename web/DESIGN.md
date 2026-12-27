# Design

Tadkira: "De la demande à la solution." A request is a tile that finds its place. Bold where one arrives, quiet where one works.

## Principles

1. **One idea.** Four tiles make a star, one for each station of a ticket. It is the logo, the status, the journey and the landing
   page. Do not add a second motif.
2. **The stage is rare.** Dark cobalt with a field of tiles: the landing page, the sign-in page and the first panel on the home of
   the staff. Everything else is white panels on a pale ground, with a thin line around them, and a shadow only under what floats.
3. **Cobalt is what can be used**, and where one is. Saffron (`spark`) is the tile that arrives and the one thing to do first, once
   on a screen. Red is late or gone wrong, amber is soon or waiting.
4. **The colour never comes alone.** A status is `StatusIcon` with its name: one tile, two, three, all four.
5. **Sizes say what matters.** A page for staff starts with what is late, in the largest figure, then a list by urgency.
6. **Plum is internal.** `internal-note` and `tone="internal"` are for what requesters must not see, and for nothing else.
7. **Abstract.** No flag, monument, emblem or name of a real place. Examples say "Agent A" and "Institution A".

## Name and logo

Tadkira (تذكرة) is Arabic for ticket. The slogan is "De la demande à la solution.", "من الطلب إلى الحل.", "From request to solution."
In Arabic the app also calls every ticket تذكرة. So the name stands only beside the mark and in the title of a page, never in a
sentence: write "la plateforme", "المنصة", "the platform".

The mark is an eight-pointed star of four tiles. The last one, in saffron, is just moving into its place: that is the solution. It
works at 16 px and in one colour. The same drawing is in `components/ui/star.tsx`, `app/icon.svg` and
`keycloak/themes/ticketing/login/resources/img/mark.svg`. `app/tiles.svg`, the still picture of the stage, is also in that theme.

## Motion

- Only `opacity`, `translate` and `scale`. 120 to 250 ms in the app; longer only on the landing page, for a figure that counts up
  and for the pieces of a resolved ticket.
- Nothing waits for it, nothing moves that is being read, nothing repeats at every visit: `Arrival` plays the entrance of the home
  page and of the list once in a session. After that things move because something happened.
- The subject of a row becomes the title of the ticket (`ViewTransition`, the name is `ticket-<number>`).
- `prefers-reduced-motion` gets the end state at once, and the stage as a still picture. What repeats has a pause button.
- The field of the landing page is a shader in `components/landing/tiles.ts`. Without WebGL or JavaScript, `tiles.svg` is there.

## Tokens (`app/globals.css`)

Tailwind's own colours, shadows and radii are switched off: only these exist.

| Use | Classes |
|---|---|
| Surfaces | `bg-canvas` page, `bg-surface` panel, `bg-raised` menu, `bg-sunken` well, `bg-hover` |
| Text | `text-ink`, `text-muted`, `text-accent` |
| Brand | `bg-brand` with `text-on-brand`, `bg-accent-soft`, `stage`, `bg-spark` with `text-on-spark` |
| Lines | `border-line` separates, `border-control` outlines a control |
| Outcome | `text-danger`, `bg-danger-soft`, with `new` (info), `resolved` (success), `waiting` (warning) in the same way |
| Status | `new`, `progress`, `waiting`, `resolved`, `closed`: `text-…` on `bg-…-soft`, `fill-…` in charts |
| Depth | `shadow-panel`, `shadow-raised`, `shadow-overlay`; `lift` for a tile or card one can take |
| Radius | `rounded-xs` 3 px, `-sm` 5 badge, `-md` 8 control, `-lg` 14 panel |
| Text size | `text-xs` 12, `-sm` 13, `-base` 15, `-lg` 17, `-xl` 20, `-2xl` 24, `-3xl` 30 page title, `-4xl` 40 to `-8xl` 104 px figures and landing titles (Arabic 6 % larger by itself) |
| Space | 2 inside a group, 4 between controls, 6 between panels; `p-5` in a panel |
| Motion | `transition-colors` (140 ms by default), `animate-rise` for what appears, `ease-click` for a tile that finds its place |

- A theme is the CSS property `color-scheme`; colours are `light-dark()` pairs. Do not write `dark:`. A new colour goes in
  `globals.css` as a hex pair and in `test/contrast.test.ts` with what it is put on.
- Kufam (`font-display`, Latin and Arabic) for titles, figures and the name; Fustat, with Readex Pro for Arabic, for everything
  else. All under the SIL Open Font License and served by the app itself. Write `<h1>` to `<h3>` and only set the size.
- `low:` applies when a window is very low, as at a zoom of 400 %.
- In high contrast the system takes backgrounds and shadows away. A new choice or surface needs its line at the end of
  `globals.css`, where paper is dealt with too.

## Components (`components/ui/`)

All work in server components.

```tsx
<PageHeader title={t("tickets.title")} description="…" trail={[{ href: "/tickets", label: "…" }]} actions={…} />
<Panel title="…" description="…" actions={…}>…</Panel>      {/* flush for a table; level={3} in a section */}

<ButtonLink href="/tickets/new" variant="primary" icon="plus">…</ButtonLink>   {/* secondary (default), quiet, danger */}
<Button icon="download" onClick={…}>…</Button>  <IconButton icon="close" label="Close" onClick={…} />
<SubmitButton className="button-danger">…</SubmitButton>      {/* components/form.tsx; the classes also fit any link */}

<StatusBadge status="WAITING" />  <PriorityBadge priority="HIGH" />  <Badge tone="warning">…</Badge>
<StatusIcon status="NEW" />  <Due ticket={ticket} />  <Progress value={0.4} className="fill-accent" />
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
- In Arabic time runs from right to left. The line of a ticket and the browser's slider already do, and a
  chart that went the other way would put the newest day where reading starts.

## Addresses

`/home`, `/tickets`, `/tickets/new`, `/board`, `/stats`, `/help`, `/notifications`, `/assistant` (only with `MCP_URL`), and under `/admin/`: `entities`, `users`,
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
- No stage behind work, no purple gradient, glass, glow, emoji, text in capitals, or icon package.
- No animation library. No motion that repeats, except while something loads and on the landing page.
