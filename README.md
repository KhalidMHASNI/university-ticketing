# <img src="web/app/icon.svg" width="32" alt=""> Tadkira

**De la demande à la solution.** From request to solution. من الطلب إلى الحل.

Tadkira is the ticketing app of a university: its institutions and central services send
requests to the digital services unit (*pôle de digitalisation*),
which handles and tracks them. In French, Arabic (right to left) and English.

![The film, without sound: a ticket from the request to the solution, the features, the assistants and the architecture](docs/film/tadkira.webp)

**[Download the film with sound](https://github.com/KhalidMHASNI/university-ticketing/raw/main/docs/film/tadkira.mp4)**
(48 seconds, 9 MB): one ticket from the request to the solution, what the unit
gets, assistants, and what happens when a copy of the API stops. The screens are those of the app.

![Landing page in French: a ticket on its way beside the slogan](docs/images/landing-fr.png)

![Ticket list of an agent, in French](docs/images/tickets-fr.png)

A learning project by [KhalidMHASNI](https://github.com/KhalidMHASNI): the app is small on purpose, and the focus is on
delivering it with Docker, GitHub Actions and Kubernetes. All data is fictional.

| Stage | Status |
|---|---|
| 1. App | Done, with [version 2](#new-in-version-2) |
| 2. Docker images | Done |
| 3. Continuous integration | Next |
| 4. Kubernetes | Planned |
| 5. Continuous delivery | Planned |
| 6. Operations | Planned |

## New in version 2

![Statistics of the last 30 days, in French](docs/images/stats-fr.png)

| Feature | What it does |
|---|---|
| Announcements | Outages, warnings and news for everybody, in three languages, shown only during their period |
| Help articles | Searchable in French, Arabic and English, with a question as people type it; drafts are visible to admins only |
| Replies that move the ticket | An agent answers and, in the same step, waits for the requester or resolves the ticket. Answering a ticket that nobody has takes it. The requester gets one notification |
| Ask once | An agent ticks what is missing from what the service wants to know; the requester reads the question in their own language, and the ticket waits for the answer |
| I have the same problem | One click on an announcement opens a ticket that is already linked to the main ticket of that problem, only one for each person |
| Agenda | The list of tickets by the day they are needed, for six weeks, with days off and special periods; the day of one ticket as an `.ics` file for one's own calendar |
| Reminders and automatic closing | Off at first. After the working days set by an administrator, a requester who has not answered is reminded once, and a resolved ticket closes, never without a notice two working days before |
| One ticket after the other | A ticket remembers the list it was opened from, leads back to it, and to the next ticket in it |
| A ticket for a caller | An agent opens a ticket in the name of somebody on the phone and sees that person's open tickets first. The person is told, and the ticket says who typed it |
| Workload | Admins see the open, waiting and late tickets of each agent and of nobody, and hand several over at once before leave or a departure |
| From answer to article | An agent proposes a public answer of a resolved ticket as a help article, without the names and numbers of who asked; an admin reviews, translates and publishes it. Readers say whether an article helped, and admins see which ones do not and which searches found nothing, without who searched |
| Ready-made replies | Agents answer common requests faster |
| Due dates | Set by priority, paused while the requester is awaited, new after a reopening |
| For which day | A ticket can say when it is needed, for example the day of an exam: it is then due the last working evening before. A day never brings the due date forward, so nobody jumps the queue; agents see what is needed sooner and decide on the priority |
| Classification | Agents correct the category and the priority; the history shows it |
| Linked tickets | Many reports of one outage hang on a main ticket and are resolved with it; a requester only learns that others have the same problem |
| Statistics | Open, overdue, resolved in time, per day, service and entity, for a calendar month or the last days, each figure beside the period before; requesters see only their own entity |
| On paper | A receipt of a ticket in French and Arabic for the paper file, with a QR code that leads to the ticket after sign-in, and an activity report of a month on one page, with room for a few words that are printed and never stored; the browser prints them or saves them as PDF |
| Attachments | PDF, images, text and office files, recognised by their content; internal ones stay hidden from requesters |
| Ratings | The person who opened a resolved ticket rates it from 1 to 5; the statistics show the average |
| Catalogue of services | Ten things a university asks its digital unit for, each with what to tell the agents; chosen when opening a ticket, and a filter in the list; administrators change them |
| Working calendar | Due dates count Moroccan working time: opening hours, national days off, other hours in Ramadan or summer, all kept by administrators with the year at a glance |
| Notifications | New tickets, assignments, replies, status changes and overdue tickets, with an unread count |
| Search and filters | By words in any order, in subjects, descriptions, messages and the names of the requester and the entity, however accents, hyphens or a final ة are typed; requesters never find a ticket through an internal note |
| CSV export | The filtered list for a spreadsheet, with formulas disarmed |
| Conflicting changes | A change based on an outdated view of the ticket is refused instead of overwriting someone's work |
| First steps | A new administrator sees what is left to do, ticked only when somebody did it; an entity without people and tickets can be deleted |
| Audit log | Who changed what through admin-only operations, and who opened which ticket or file; the database refuses to alter it |
| Protection | A code from an app for staff and a virus scan of every file in [production](docs/DEPLOY.md), limits per user and address, clear answers while Keycloak or the database is down, request ids, metrics |

![Board of an agent in the dark theme, in English](docs/images/board-en-dark.png)

## How it works

```mermaid
flowchart LR
  B[Browser] --> W[Next.js :3000]
  B -->|sign-in| K[Keycloak :8081]
  W -->|code and refresh token| K
  W -->|access token| A[Spring Boot API :8080]
  A -->|public keys| K
  A --> P[(PostgreSQL)]
  K --> P
```

- **Requesters** open tickets for their entity and see only that entity's tickets.
- **Agents** assign tickets, move them forward, reply, open tickets for people who call, and write internal notes that
  requesters never see.
- **Admins** also manage entities, users, services, the working calendar, time limits, announcements and help articles.

Two rules get the most attention in the code and the tests: a requester never sees another entity's tickets or an internal
note, and when several people change one ticket at once, each change is checked against the latest state.

## Run it

You need Docker. To work on the code you also need Java 21 and Node.js 22.23.3 or later (older versions show Moroccan
time one hour late, because the country moved to permanent UTC+0 in September 2026). On Windows, use Git Bash.

1. Create a file named `.env` in the root of the repository, and replace each `change-me` with a value of your own
   (letters and digits are safest). Git ignores this file.

   ```bash
   # PostgreSQL and Keycloak
   POSTGRES_PASSWORD=change-me
   KEYCLOAK_DB_PASSWORD=change-me
   KEYCLOAK_ADMIN_PASSWORD=change-me
   DEV_USER_PASSWORD=change-me
   # API
   SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5433/ticketing
   SPRING_DATASOURCE_USERNAME=ticketing
   SPRING_DATASOURCE_PASSWORD=change-me
   OIDC_ISSUER_URI=http://localhost:8081/realms/ticketing
   # Web (for AUTH_SECRET, use the output of: openssl rand -hex 32)
   API_URL=http://localhost:8080
   AUTH_URL=http://localhost:3000
   AUTH_SECRET=change-me
   AUTH_KEYCLOAK_ID=web
   AUTH_KEYCLOAK_SECRET=change-me
   AUTH_KEYCLOAK_ISSUER=http://localhost:8081/realms/ticketing
   ```

   Emails are off. To send them (a question was asked, a ticket was resolved, an account was attached), add
   `SPRING_MAIL_HOST` (it must offer STARTTLS), `APP_EMAIL_FROM` (the sender) and `APP_EMAIL_APP_URL` (where people open the app), and if your mail
   server needs them `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME` and `SPRING_MAIL_PASSWORD`.

   [Assistants](docs/MCP.md) are off. To let them in, add `SPRING_AI_MCP_SERVER_ENABLED=true` (the API) and
   `MCP_URL=http://localhost:8080/mcp` (where assistants reach it; with it the website explains how to connect one).

2. Start everything, and open the app as described below:

   ```bash
   docker compose --profile app up -d --build --wait
   ```

   The first time takes several minutes. Stop it with `docker compose --profile app down`; the data stays.

To work on the code, run only PostgreSQL and Keycloak in Docker:

1. Start them. If the whole app is running, first stop its other half with
   `docker compose --profile app stop api web web-network`, which uses the same ports.

   ```bash
   docker compose up -d --wait
   ```

2. Start the API and the web app, each in its own terminal, from the root of the repository:

   ```bash
   set -a; . ./.env; set +a; cd api && ./mvnw spring-boot:run
   ```

   ```bash
   set -a; . ./.env; set +a; cd web && npm ci && npm run dev
   ```

Open http://localhost:3000 and sign in as `requester`, `requester2`, `agent` or `admin`, with the password
you chose for `DEV_USER_PASSWORD`. A requester must sign in once, and then be attached to an entity by `admin`,
before opening a ticket.

![Landing page in Arabic, laid out from right to left](docs/images/landing-ar.png)

## Deploy it

The setup above is for development, with known accounts and without HTTPS. For real data there is another one, with HTTPS, a
code at sign-in for staff, a virus scanner and encrypted backups: [DEPLOY.md](docs/DEPLOY.md). What protects the data, and
what does not: [SECURITY.md](SECURITY.md).

## Upgrade

The API updates the database by itself when it starts. Back it up first: there is no way back but the backup.

- `V17`, the search that finds words in any order, rewrites every ticket and message, and nobody can read or write tickets
  meanwhile. It took 37 seconds for 100,000 tickets with 180,000 messages on a laptop, so upgrade outside working hours.

Keycloak reads `keycloak/ticketing-realm.json` only when its database is empty. If yours is older than the client for
[assistants](docs/MCP.md), add it once, while Keycloak runs (`MSYS_NO_PATHCONV=1` is for Git Bash on Windows):

```bash
MSYS_NO_PATHCONV=1 docker compose exec keycloak bash /opt/keycloak/data/import/add-assistant.sh
```

## Test it

```bash
(cd api && ./mvnw verify)         # needs Docker: the tests use a real PostgreSQL
(cd web && npm ci && npm run lint && npm run typecheck && npm test)
```

The browser tests need the whole app running, with a production build of the web app, and Chrome. They create tickets, and
leave them there:

```bash
set -a; . ./.env; set +a; cd web && npm run e2e
```

## Read more

- [Plan and decisions](docs/PLAN.md), [API contract](docs/openapi.yaml), [tasks](docs/TASKS.md)
- Lessons: [1. The app and its sign-in](docs/lessons/1-app.md), [2. Docker](docs/lessons/2-docker.md)

[MIT](LICENSE) © Khalid MHASNI
