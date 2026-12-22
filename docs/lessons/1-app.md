# Lesson 1: the app and its sign-in

Before putting an app in containers, you need to know which programs it is made of, who talks to whom, and what each one
needs to start. Those answers become the Docker and Kubernetes files of the next stages.

## Four programs

| Program | Remembers something? | Needs in order to start | Needs in order to work |
|---|---|---|---|
| PostgreSQL | Yes, everything | Its disk | |
| Keycloak | In PostgreSQL | PostgreSQL | |
| API | No, only PostgreSQL does | PostgreSQL | Keycloak's public keys |
| Web | No, the session is in the browser's cookie | Its settings | API and Keycloak |

- A program that remembers nothing can be stopped, replaced or run in several copies. That is why Kubernetes will be free
  to do so with the API and the web app, but not with PostgreSQL.
- "Needs to start" and "needs to work" are different. The API starts without Keycloak, so the order matters less.

## Signing in

Nobody types a password into our app. This is OpenID Connect, the authorization code flow:

1. You press "Se connecter". The web app sends your browser to Keycloak with a random `state` and a `code_challenge`.
2. You type your password on Keycloak's page.
3. Keycloak sends your browser back to `/api/auth/callback/keycloak` with a short-lived code.
4. The web **server** exchanges that code for tokens, directly with Keycloak. It proves itself with the client secret and
   with the secret behind the `code_challenge` (PKCE), so a stolen code is useless.
5. The tokens go into an encrypted cookie that scripts in the page cannot read.

For each page, the web server calls the API with the access token. The API checks the token's signature with Keycloak's
public key, who issued it, for whom, and until when. It does not have to ask Keycloak each time: it keeps the keys for a
few minutes.

An access token lives 5 minutes. After that the web server quietly gets a new one with the refresh token.

## One address for Keycloak

The token contains the address of its issuer: `http://localhost:8081/realms/ticketing`. The API compares it letter by
letter. On your PC everybody uses that address, so it works.

In a container, `localhost` means the container itself. The browser and the API will then reach Keycloak in different
ways while the token holds a single address. That is the main problem to solve in stage 2.

## Settings come from outside

No address or password is written in the code: both apps read them from environment variables. The same build can
therefore run on your PC, in the pipeline and in Kubernetes. `.env` holds your own values and is never committed.

## Exercise

1. Open the browser's developer tools, "Network" tab, and sign in. Find the request to Keycloak whose address contains
   `code_challenge`. Which other parameters from this lesson do you recognise?
2. Stay signed in and run `docker compose stop keycloak`. **Before trying, write down** what you expect when you
   open the ticket list now, and again after 7 minutes. Then check.
3. Run `docker compose start keycloak`, wait a moment and reload. Do you have to sign in again? Why?

<details>
<summary>Answers</summary>

1. `client_id=web`, `redirect_uri` (the callback), `response_type=code`, `state`, and `ui_locales` with your language.
2. Now: it works if the API fetched the public keys in the last few minutes, because it does not need Keycloak until it
   has to fetch them again. After 7 minutes: "service temporarily unavailable" or "session no longer valid". The access
   token has expired, the web server cannot get a new one, and the API cannot fetch the keys. The programs are all fine
   except one, and the app is still down: remember this when we define health checks in stage 4.
3. No. The web server kept your session, and Keycloak keeps its sessions in PostgreSQL, so the refresh token still works.

</details>
