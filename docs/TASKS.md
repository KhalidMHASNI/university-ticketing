# Tasks

One task, one reviewed commit. The rules are in [PLAN.md](PLAN.md#agent-loop).

## Stage 1: app

- [x] 1.0 Plan and API contract
- [x] 1.1 Platform: Keycloak realm, and `compose.yaml` with PostgreSQL and Keycloak for development
- [x] 1.2 API: project, token security, profile, entities, users
- [x] 1.3 Web: project, three languages, sign-in, layout
- [x] 1.4 API: tickets, messages, history
- [x] 1.5 Web: ticket pages for requesters and agents, admin pages
- [x] 1.6 Whole app checked in a browser with the three roles and three languages; lesson 1

## Stage 1b: app, version 2

API

- [ ] B1 Search, filters, sorting, CSV export, versions against conflicting changes
- [ ] B2 Attachments and ratings
- [x] B3 Due dates, classification, statistics
- [ ] B4 Notifications and overdue alerts
- [x] B5 Ready-made replies, announcements, help articles
- [ ] B6 Hardening: rate limits, outages, audit log, request ids, metrics, security testing

Web

- [ ] F1 Design system, light and dark theme, layout, landing page
- [ ] F2 Ticket list and board
- [ ] F3 Ticket page and new ticket
- [ ] F4 Home and statistics
- [ ] F5 Administration and help centre
- [ ] F6 Notifications, command palette, sign-in page theme, security headers, browser tests

- [ ] Everything merged, attacked by independent reviewers, and fixed

## Kept for later stages

- Stage 2: a Node.js image with time zone data 2026c or later (22.23.3 or later), and one Keycloak address for everybody
- Stage 4: when Keycloak is unreachable the API answers 500 instead of 503, and may wait 30 seconds for it
- Stage 4: header buffers of the ingress large enough for the session cookie (about 4.4 KB), and security headers
- Stage 5: when the API is down, web pages answer 200 with a message, so the smoke test must check the content

## Conventions between the parts

| Thing | Value |
|---|---|
| Ports on the host | web 3000, api 8080, keycloak 8081, postgres 5433 |
| Keycloak realm | `ticketing` |
| Web client | `web`, confidential, authorization code with PKCE, redirect `http://localhost:3000/api/auth/callback/keycloak` |
| Realm roles | `requester`, `agent`, `admin` |
| Token audience | `ticketing-api`, required by the API |
| Databases | `ticketing` (API) and `keycloak`, one user each |
| Development users | `requester`, `requester2`, `agent`, `admin`; password from `DEV_USER_PASSWORD` |

| Variable | Used by |
|---|---|
| `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` | api |
| `OIDC_ISSUER_URI` = `http://localhost:8081/realms/ticketing` | api |
| `API_URL`, `AUTH_URL`, `AUTH_SECRET`, `AUTH_KEYCLOAK_ID`, `AUTH_KEYCLOAK_SECRET`, `AUTH_KEYCLOAK_ISSUER` | web |

Secrets have no default in the code. The README lists what goes into `.env`.
