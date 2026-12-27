# University ticketing: plan

The institutions and central services of a university send requests to the
*pôle de digitalisation*, which handles and tracks them.
The project exists to learn Docker, CI/CD and Kubernetes, so the app stays small and the delivery is done properly.

All data is fictional. No code, names or data from any existing university system.

## Decisions

| Topic | Choice |
|---|---|
| Owner, license, commits | KhalidMHASNI, MIT, sole author on every commit |
| Stack | Java 21 and Spring Boot 4, Next.js 16, PostgreSQL, Keycloak |
| Interface | French (default), Arabic (right to left), English |
| Code and docs | English |
| Deployment | Throwaway kind cluster in GitHub Actions, images on GHCR |
| Pushing | Automatic after each reviewed commit |

## The app

| Role | Can do |
|---|---|
| Requester | Create tickets for their own entity, see that entity's tickets, reply, reopen |
| Agent (pôle) | See all tickets, take or assign them, change status, reply, write internal notes |
| Admin | Everything an agent can, plus manage entities and attach users to them |

A user who signs in for the first time has no entity and sees nothing until an admin attaches them to one.

Ticket: number, entity, category, priority, subject, description, status, assignee, messages, history.

    NEW -> IN_PROGRESS -> RESOLVED -> CLOSED
               |  ^           |
               v  |           +-> IN_PROGRESS (reopened)
            WAITING (for the requester)

Every change of status or assignee is kept in the ticket history. Requesters never receive internal notes.

Version 2 adds search and filters, a board, CSV export, attachments, due dates with overdue alerts, statistics,
notifications, satisfaction ratings, ready-made replies, announcements, help articles, an audit log and rate limiting,
with a new design in a light and a dark theme.

Left out: email, public sign-up, several organisations in one installation.

## Architecture

    Browser -> Next.js -> Spring Boot API -> PostgreSQL
       |                       |
       +-----> Keycloak <------+   (sign-in; the API verifies its tokens)

One API and one web app, not microservices.
Main risk: Keycloak must have the same address for the browser and for the API, in Compose and in Kubernetes.
Settled for Compose in [stage 2](lessons/2-docker.md#one-address-for-keycloak); Kubernetes adds to it in stage 4.

## Stages

| # | Stage | What you learn | Finished when |
|---|---|---|---|
| 1 | App | How the parts fit, OpenID Connect sign-in | Tests pass; the three roles work in three languages |
| 1b | App, version 2 | Working from one contract with many people at once | Features reviewed and merged, security tested, browser tests pass |
| 2 | Docker | Images, layers, multi-stage builds, networks, volumes | One `docker compose up` starts everything |
| 3 | CI | Workflows, jobs, caching, required checks | Every push is tested; a broken test turns the run red |
| 4 | Kubernetes | Pods, Deployments, Services, Secrets, probes, Kustomize | The app runs on a local kind cluster and survives a deleted pod |
| 5 | CD | Registries, image tags, smoke tests | The pipeline deploys to kind, tests it, then publishes images |
| 6 | Operations | Rolling updates, rollback, backups, image scanning | A deliberately broken release is rolled back with no downtime |

Beside the stages, [an MCP server](MCP.md) lets an AI assistant work in the app for the person who connected it.

Each stage ends with a short lesson in `docs/lessons/`, one exercise for you, and a pause until you say go.

## Agent loop

Each stage is split into small tasks listed in `docs/TASKS.md`. For each task:

1. **Build**: a builder agent writes the code and its tests, only in the folder it owns.
2. **Review**: a different agent reads the diff and runs the tests. It cannot change files.
3. **Fix**: problems go back to the builder, at most 3 rounds, then the loop stops and asks you.
4. **Commit**: only the lead session commits, after a check for secrets. One task, one commit.
5. **Push**: automatic. From stage 3, a red pipeline is fixed before the next task starts.

| Agent | Owns |
|---|---|
| API builder | `api/` |
| Web builder | `web/` |
| Platform builder | `keycloak/`, `compose.yaml`, Dockerfiles, `k8s/`, `.github/` |
| Reviewer | nothing, read only |

Builders work in parallel when their folders do not overlap. The API contract, `docs/openapi.yaml`, is written first
so that the API and web builders can start together.
