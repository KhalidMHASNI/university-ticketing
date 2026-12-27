# Lesson 2: Docker

In lesson 1 you installed Java and Node.js, and started four programs in three terminals. Now one command starts all of
them, on any PC that has Docker:

```bash
docker compose --profile app up -d --build --wait
```

## Image and container

An **image** is a package: a program with everything it needs to run, down to the right version of Java. It never
changes. A **container** is one running copy of an image. You can delete it and start another from the same image, and
that is how an app is updated: nobody repairs a container, one replaces it.

[api/Dockerfile](../../api/Dockerfile) is the recipe for the API's image, [web/Dockerfile](../../web/Dockerfile) the one
for the website.

## Layers

Each `COPY` and `RUN` of a recipe adds a layer on top of the previous one. Docker keeps the layers and starts again only
from the first one whose files have changed. So what rarely changes comes first:

```dockerfile
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
```

If you change a page, `npm ci` is not run again. With `COPY . .` at the top, every small change would download all
packages.

## Two stages

Building needs a compiler, Maven or hundreds of npm packages. Running does not. Each recipe therefore has two `FROM`: the
first stage builds, the second starts from a small image and takes over only the result, with `COPY --from=build`. What
is left out makes the image smaller, and an intruder does not find it either.

What does not go in at all:

- **Secrets.** Whoever has the image can read every layer. Passwords come from `.env` when the container starts.
- **Your local files.** `.dockerignore` says what Docker does not see, for example `node_modules` built for Windows.

## Networks

Compose puts the containers on a network of their own, where each one finds the others by name. The API connects to
`postgres:5432`. The port 5433 of lesson 1 is only for programs on your PC, and `127.0.0.1` in `ports` keeps other
computers out.

### One address for Keycloak

The token says `http://localhost:8081`, and the website's server has to use that address too, but in its container
`localhost` is the container itself. The small container `web-network` solves it: the website shares its network, and
there it passes port 8081 on to Keycloak, so one address is right for the browser and for the server.

The API needs less: it compares the address in the token as text, and fetches the public keys from `keycloak:8080`.

## Volumes

A container's files disappear with it. PostgreSQL keeps its data in the **volume** `postgres`, which stays when the
container is replaced. `docker compose down` leaves it alone, `docker compose down -v` deletes it with all your tickets.

The API and the website remember nothing, so they have no volume. Their files are even read-only (`read_only: true`),
except for the API's `/tmp`, which is in memory.

## Is it healthy?

A container that runs does not always work. A `healthcheck` asks the program every few seconds, and `--wait` returns
when all of them have answered. The API says yes when it reaches its database, the website as soon as it can answer
itself: restarting the website would not repair an API that is down.

## Exercise

1. Start the app with the command above and look at `docker compose ps` and `docker stats --no-stream`. Which container
   uses the most memory?
2. Change a word in `web/messages/en.json` and run the command again. **Before trying, write down** which steps you
   expect to see marked `CACHED`.
3. Try `docker compose exec api id` and `docker compose exec api touch /app/test`. What do the answers protect against?
4. Sign in and open a ticket. Then run `docker compose --profile app down`, start again and reload. Is the ticket still
   there? Are you still signed in? Why?

<details>
<summary>Answers</summary>

1. Usually Keycloak. Each one has a limit (`mem_limit`), so that one program cannot take the memory of the others.
2. Everything of the API. Of the website, all steps up to `npm ci`: `COPY . .` is the first one that sees your change.
   Change the word back afterwards.
3. The program is not root (`uid=10001`) and cannot change its own files. Somebody who breaks into it can do less.
4. Yes and yes. The ticket and Keycloak's session are in PostgreSQL, so in the volume, and your session with the website
   is in your browser's cookie. All containers were new, and nothing was lost.

</details>
