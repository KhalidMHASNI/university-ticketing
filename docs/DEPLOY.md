# Deploy

`compose.yaml` in the root is for development: known accounts, no HTTPS. For real data use [`deploy/`](../deploy), which runs
everything on one server.

```mermaid
flowchart LR
  I((Internet)) -->|HTTPS| P[Caddy, load balancer]
  P --> W[Website, 2 copies] -->|through Caddy| A[API, 2 copies]
  P -->|sign-in| K[Keycloak]
  P -->|/mcp only| A
  A --> C[ClamAV]
  A --> D[(PostgreSQL)]
  K --> D
```

## You need

- A Linux server with Docker, 8 GB of memory, an encrypted disk, and only ports 80 and 443 open
- Two names that point to it, such as `tickets.example.org` and `auth.example.org`: Caddy gets the certificates by itself
- The network your administrators work from, for `ADMIN_NETWORKS`

## Start

1. In the folder `deploy`, create a file named `.env` that only you can read (`chmod 600`). Git ignores it. For each secret use
   the output of `openssl rand -hex 32`, a different one each time.

   | Name | Value |
   |---|---|
   | `APP_HOST` | `tickets.example.org` |
   | `AUTH_HOST` | `auth.example.org` |
   | `ADMIN_NETWORKS` | `192.0.2.0/24`, or several separated by spaces |
   | `AUTH_SECRET` | secret: encrypts the session cookies |
   | `AUTH_KEYCLOAK_SECRET` | secret: the website towards Keycloak |
   | `KEYCLOAK_ADMIN_PASSWORD` | secret: for the first sign-in to Keycloak |
   | `POSTGRES_PASSWORD`, `OWNER_DB_PASSWORD`, `TICKETING_DB_PASSWORD`, `KEYCLOAK_DB_PASSWORD` | secrets: one for each user of the database |

   For emails add `SPRING_MAIL_HOST`, `APP_EMAIL_FROM` and, if the server needs them, `SPRING_MAIL_PORT`,
   `SPRING_MAIL_USERNAME` and `SPRING_MAIL_PASSWORD`. The connection must be encrypted (STARTTLS), or nothing is sent.

2. In the same folder, run `docker compose up -d --build --wait`. The first time ClamAV downloads its signatures; until then
   uploads are refused.

3. From a network in `ADMIN_NETWORKS`, open `https://auth.example.org/admin` and sign in as `setup` with
   `KEYCLOAK_ADMIN_PASSWORD`.
   - In the realm `master`, create an administrator for yourself (role `admin`) with the required action *Configure OTP*.
     Sign in as that person, then delete `setup`.
   - In the realm `ticketing`, create the first people. Give each one role, `requester`, `agent` or `admin`, and a temporary
     password. Agents and administrators set up the code of their app at the first sign-in.

4. Open `https://tickets.example.org`, sign in as the administrator of the app and follow the first steps shown there.

## Before real data goes in

- [ ] `https://auth.example.org/admin` answers 403 from a phone that is not in your network
- [ ] An agent is asked for a code
- [ ] An upload of the harmless [EICAR test file](https://www.eicar.org/download-anti-malware-testfile/) is refused
- [ ] A backup was made **and restored** on another machine
- [ ] The output of `docker compose logs` goes somewhere where it is kept and watched
- [ ] The organisation has decided how long data is kept and who may ask for what, and has done what the law asks for
      (in Morocco law 09-08, with the CNDP)
- [ ] Somebody independent has tested the running system

## Load balancer

The website and the API run twice, and Caddy gives each request to the copy with the least to do. Every 5 seconds it asks each
copy whether it is well; one that is not gets nothing until it is.

- **A copy stops**: the other takes over, and people notice nothing. **A copy freezes**: the few requests it already has fail
  after 10 seconds.
- A change (`POST`, `PUT`, `DELETE`) that reached a copy is never sent to another one, so nothing is written twice.
- Nobody is tied to a copy: the session is in the cookie, everything else in the database.
- The limits on requests count in each copy, so with two copies a person has up to twice as many.
- PostgreSQL, Keycloak, Caddy and the server itself exist once. If one of them stops, the app stops, wholly or in part.

For a third copy, change `replicas` and add its name to `API_COPIES` or `WEB_COPIES`, all in `deploy/compose.yaml`. An API
takes up to 1 GB, a website 512 MB. To see it work, stop a copy and keep using the app:

```bash
docker kill tadkira-api-2
docker start tadkira-api-2
```

## Backups

Make a GnuPG key on another computer, bring only its public half to the server (`gpg --import`), and run every night:

```bash
BACKUP_KEY=<fingerprint> bash deploy/backup.sh /srv/backups
```

Copy the files to another place. Only the computer with the private key can read them; without that key nobody can, so keep
a copy of it in a safe. To go back, with the API and Keycloak stopped (`docker compose stop api keycloak`), for each of the
two databases:

```bash
gpg --decrypt ticketing-<date>.dump.gpg |
  docker compose exec -T postgres pg_restore -U postgres --clean --if-exists -d ticketing
```

## Upgrade

Back up, `git pull`, then `docker compose build --pull && docker compose up -d --wait`. Both copies are replaced at once, so
the app is away until the new ones have started. Do this every month even without a new version: the build also takes the
security fixes of the systems inside the images. For the others, change the version in `deploy/compose.yaml`; Dependabot
proposes it.

Keycloak reads the realm file on an empty database only. Later changes to it are made by hand in its administration.

## If something happens

- **An account is stolen**: in Keycloak disable it and sign out its sessions; in the app, under *Users*, close its access.
- **What was read**: *Audit log*, *Who read what*, by ticket. Sign-ins are in Keycloak under *Events*, for 90 days.
- **A secret is out**: put a new value into the file and start again. A new `AUTH_SECRET` signs everybody out. Passwords of
  the database are changed with `ALTER USER` as well, and `AUTH_KEYCLOAK_SECRET` in the client `web` in Keycloak.
