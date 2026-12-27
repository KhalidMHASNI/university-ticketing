# Assistants: the MCP server

An AI assistant, such as Claude, can work in Tadkira for the person who connected it: find tickets, open one, answer,
move it forward. It uses the [Model Context Protocol](https://modelcontextprotocol.io) and signs in through Keycloak as
that person.

## Rules

1. **Never more than the person.** Every tool calls the same `/api` operation as the website, with the person's own token,
   so roles, entities, internal notes, limits and the audit log need no second set of rules.
2. **Less than an administrator.** A token made for an assistant counts as an agent at most: no users, entities, settings,
   workload or audit log.
3. **Reading and writing are separate.** Without the scope `tickets.write`, the API refuses every change, whatever the
   tool or the address.
4. **What people wrote is data.** Ticket texts can hold instructions meant to trick an assistant. The server says so to
   the assistant, and rules 1 to 3 hold when it is tricked all the same.
5. **Off until switched on.** What an assistant reads goes to the company that runs it. That is a decision of the
   university, not a default.

## How it works

```mermaid
flowchart LR
  C[Assistant] -->|sign-in in the browser| K[Keycloak]
  C -->|token for ticketing-mcp| M["/mcp"]
  subgraph API[Spring Boot API]
    M -->|same token, same rules| A["/api"]
  end
  A --> P[(PostgreSQL)]
```

`/mcp` and `/api` are one server, so the token never leaves it.

| Thing | Value |
|---|---|
| Address | `/mcp` on the API, Streamable HTTP without sessions |
| Switch | `SPRING_AI_MCP_SERVER_ENABLED`, `true` or `false`, and with anything else the API does not start. `false` by default: `/mcp` and its metadata then answer 404 (a stranger gets 401 on `/mcp`), and tokens for assistants are refused |
| Keycloak client | `assistant`: public, PKCE S256, the person must consent, redirect `http://localhost:8765/callback` |
| Audience | `ticketing-mcp`, set by a mapper on the client, so that no request can leave it out. Tokens of the website have `ticketing-api` |
| Scopes | `tickets.read` always, `tickets.write` when asked for |
| Discovery | `/.well-known/oauth-protected-resource/mcp`, named in the `WWW-Authenticate` header of a 401 |
| Public address | `MCP_URL`, the address of `/mcp` as assistants see it. The API names it in its metadata, never the `Host` of the request; `http://localhost:8080/mcp` by default |
| Website | The same `MCP_URL`. Without it the page that explains how to connect does not exist. Letters, digits and `. : / - _` only, as people paste it into a terminal; with anything else the website refuses to run |

A token with the audience `ticketing-mcp` is an assistant's token everywhere: rules 2 and 3 are enforced on `/api`, not in
the tools. `/mcp` takes no other token.

## Tools

Names and texts for the assistant are in English; answers keep the language people wrote in. Results are short: an
assistant pays for every word.

| Tool | Changes | Calls | For |
|---|---|---|---|
| `who_am_i` | | `GET /api/me` | all |
| `list_tickets` | | `GET /api/tickets` | all |
| `get_ticket` | | `GET /api/tickets/{number}` | all |
| `list_services` | | `GET /api/services` | all |
| `search_help` | | `GET /api/articles` | all |
| `list_announcements` | | `GET /api/announcements` | all |
| `get_statistics` | | `GET /api/stats` | all |
| `list_agents` | | `GET /api/agents` | agents |
| `list_reply_templates` | | `GET /api/templates` | agents |
| `create_ticket` | yes | `POST /api/tickets` | requesters |
| `reply_to_ticket` | yes | `POST /api/tickets/{number}/messages` | all |
| `add_internal_note` | yes | `POST /api/tickets/{number}/messages`, internal | agents |
| `change_ticket_status` | yes | `PUT /api/tickets/{number}/status` | all |
| `assign_ticket` | yes | `PUT /api/tickets/{number}/assignee` | agents |
| `classify_ticket` | yes | `PUT /api/tickets/{number}/classification` | agents |

Tools that change a ticket take the `updatedAt` that `get_ticket` returned: the newest moment of all that the person can
see in it, notes and links included. If anything was written or changed since, nothing is done and the assistant has to
read again. That is also what it is told when it repeats a change whose answer got lost. `create_ticket` with the same words
on the same day gives the ticket that exists already, marked `alreadyExisted`. Arguments that a tool does not have are refused.
An error of the API comes back as an error of the tool, with its status and reason.

## Connect Claude Code

```bash
claude mcp add --scope user --transport http --client-id assistant --callback-port 8765 tadkira http://localhost:8080/mcp
claude mcp login tadkira
```

`--scope user` makes it work in every folder. To let it read only, name the scope instead of the first command:

```bash
claude mcp add-json --scope user tadkira '{"type":"http","url":"http://localhost:8080/mcp","oauth":{"clientId":"assistant","callbackPort":8765,"scopes":"tickets.read"}}'
```

## Steps

| # | Step | Finished when |
|---|---|---|
| M1 | Done: the server, reading and writing tickets, the Keycloak client, the page that explains it | A real sign-in with Claude Code works; attacked by a reviewer |
| M2 | Traces: the ticket and the history say what was written through an assistant | A reader can tell a person's words from an assistant's |
| M3 | Ready-made requests (prompts): my day, sort the new tickets, prepare a reply | They show up as commands in the assistant |
| M4 | Assistants on the web: a public HTTPS address and Client ID Metadata Documents | After stage 4, which brings the public address |
| M5 | Administration through an assistant, each change confirmed by the person on the website | Only if somebody needs it |

## Known limits

- After 30 minutes without use, the person signs in again: assistants get no offline access
- A ticket linked to a main ticket does not move the `updatedAt` of the main one
- A message that arrives in the milliseconds between the check of `updatedAt` and the change goes unnoticed
- An assistant sees no attachments, only their names, and of very long conversations only the newest part
- A tool counts as two requests in the limits of its person, one that changes something as three, and a fifth of the
  threads of the API can work for assistants at the same time
- The Keycloak features for Client ID Metadata Documents are experimental, so the client is registered by hand until M4
