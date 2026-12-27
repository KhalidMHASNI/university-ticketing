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

- [x] B1 Search, filters, sorting, CSV export, versions against conflicting changes
- [x] B2 Attachments and ratings
- [x] B3 Due dates, classification, statistics
- [x] B4 Notifications and overdue alerts
- [x] B5 Ready-made replies, announcements, help articles
- [x] B6 Hardening: rate limits, outages, audit log, request ids, metrics, security testing

Web

- [x] F1 Design system, light and dark theme, layout, landing page
- [x] F2 Ticket list and board
- [x] F3 Ticket page and new ticket
- [x] F4 Home and statistics
- [x] F5 Administration and help centre
- [x] F6 Notifications, command palette, sign-in page theme, security headers, browser tests

Later additions

- [x] Moroccan design, abstract example data
- [x] Catalogue of services, chosen in a new ticket and kept by administrators
- [x] Working calendar, and due dates in working time
- [x] Linked tickets
- [x] Receipt and activity report on paper

- [x] Everything merged, attacked from outside, and tested in a browser

## Stage 2: Docker

- [x] 2.1 Images of the API and the website: small, without root, with health checks
- [x] 2.2 One `docker compose` command starts everything

## Stage 3: CI

- [x] 3.1 Every push is tested: the API, the website, and the whole app in a browser

## Assistants (MCP)

The rules and the contract are in [MCP.md](MCP.md).

- [x] M1.1 API: `/mcp`, the tools, and the limits on an assistant's token
- [x] M1.2 Platform: the Keycloak client and its scopes
- [x] M1.3 Web: the page that explains how to connect an assistant
- [x] M1.4 Attacked by a reviewer, and tried with a real sign-in

## Security round

- [x] Every library, image and setting checked, and the findings fixed
- [x] [Production on one server](DEPLOY.md): HTTPS, a code for staff, virus scan, encrypted backups; attacked from outside
- [x] Who opened which ticket or file is recorded; the API's database user cannot change tables or that record

## Load balancer

- [x] Two copies of the website and of the API in production, with health checks; copies killed and frozen while people worked

## Known limits

- More about security in [SECURITY.md](../SECURITY.md)

- After signing out, a copied session cookie works until its access token expires, 5 minutes at most
- In development uploaded files are not scanned for viruses
- The average time to resolve is in clock time, the due dates are in working time
- Reminders to requesters and notices before automatic closing appear in the app only, not by email
- Not tried: Firefox, Safari, a real phone, a screen reader

## Kept for later stages

- Stage 4: header buffers of the ingress large enough for the session cookie (about 4.4 KB), security headers, and `X-Forwarded-Host` always set by the ingress itself, because the web app trusts it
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
| `SPRING_MAIL_HOST`, `APP_EMAIL_FROM`, `APP_EMAIL_APP_URL`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`: optional, for emails | api |
| `APP_VIRUS_SCAN_HOST`: optional, the address of ClamAV; with it nothing is accepted that it did not check | api |
| `SPRING_FLYWAY_USER`, `SPRING_FLYWAY_PASSWORD`: optional, another database user for migrations, who owns the tables | api |
| `SPRING_AI_MCP_SERVER_ENABLED`: `true` lets [assistants](MCP.md) in, `false` by default | api |
| `MCP_URL`, the public address of `/mcp`: optional, `http://localhost:8080/mcp` for the API by default, and without it the website says nothing about assistants | api, web |
| `API_URL`, `AUTH_URL`, `AUTH_SECRET`, `AUTH_KEYCLOAK_ID`, `AUTH_KEYCLOAK_SECRET`, `AUTH_KEYCLOAK_ISSUER` | web |

Secrets have no default in the code. The README lists what goes into `.env`.
