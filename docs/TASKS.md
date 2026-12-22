# Tasks

One task, one reviewed commit. The rules are in [PLAN.md](PLAN.md#agent-loop).

## Stage 1: app

- [x] 1.0 Plan and API contract
- [ ] 1.1 Platform: Keycloak realm, and `compose.yaml` with PostgreSQL and Keycloak for development
- [x] 1.2 API: project, token security, profile, entities, users
- [x] 1.3 Web: project, three languages, sign-in, layout
- [x] 1.4 API: tickets, messages, history
- [ ] 1.5 Web: ticket pages for requesters and agents, admin pages
- [ ] 1.6 Whole app checked in a browser with the three roles and three languages; lesson 1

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

Secrets have no default in the code. `.env.example` holds development-only values.
