# Security

## Report a problem

Please do not open an issue. Use [a private report](https://github.com/KhalidMHASNI/university-ticketing/security/advisories/new)
and say how to reproduce it. Only the latest version on `main` gets fixes.

## What protects the data

| Against | What there is |
|---|---|
| Somebody without an account | Sign-in at Keycloak with PKCE, lockout after wrong passwords, no registration; every address of the API needs a token except the health checks and the description of the sign-in for assistants |
| A stolen password of staff | In production agents and administrators need a code from an app as well |
| A requester who is curious | Each request is checked in the API against the entity of the person; an unknown ticket and a forbidden one get the same answer, and internal notes and files are never mentioned |
| A member of staff who is curious | Who opened which ticket or file is recorded, and administrators see it; the database refuses to change the record |
| Attacks on the browser | Tokens stay on the server and in an encrypted cookie that scripts cannot read; pages run only their own scripts (CSP with a nonce); nothing of the app can be framed |
| Dangerous files | The content decides on the type, office files with macros are refused, ClamAV scans them in production, and downloads are never opened as a page |
| Somebody who takes over the API | Its database user reads and writes rows and nothing else; the API and the website run without root on a read-only system |
| Overload | Limits for each person and address, on requests at the same moment, on slow ones, and on sizes |
| Assistants (MCP) | Off by default, consent of the person, at most the rights of an agent, see [MCP.md](docs/MCP.md) |

## What it does not do

- Files and texts are not encrypted one by one in the database: encrypt the disk and the backups, see
  [DEPLOY.md](docs/DEPLOY.md).
- Lists and searches show subjects of tickets and are not recorded as reads. Exports are.
- After signing out, a copied session cookie works until its access token expires, 5 minutes at most.
- Refresh tokens are not replaced at each use. They end with the session, after 30 minutes without use or 10 hours.
- Nothing is deleted by itself: how long tickets and the record of reads are kept is a decision of the organisation.
- It was attacked by its own author, not by an independent tester.
