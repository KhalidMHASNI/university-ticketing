#!/usr/bin/env bash
# Adds the client `assistant` of ticketing-realm.json to a Keycloak that was installed before it existed: Keycloak reads
# the realm file on an empty database only. Runs inside the container, see "Upgrade" in README.md
set -euo pipefail
export PATH="$PATH:/opt/keycloak/bin"
config=$(mktemp)
trap 'rm -f "$config"' EXIT
kc() { kcadm.sh "$@" --config "$config"; }

KC_CLI_PASSWORD=$KC_BOOTSTRAP_ADMIN_PASSWORD kc config credentials --server http://localhost:8080 --realm master \
  --user "$KC_BOOTSTRAP_ADMIN_USERNAME"

if kc get clients -r ticketing -q clientId=assistant --fields clientId | grep -q assistant; then
  echo "The client is already there"
  exit
fi

# Assistants ask for every scope that is announced, and this client may not have this one
offline=$(kc get client-scopes -r ticketing --fields id,name --format csv --noquotes | sed -n 's/,offline_access$//p')
kc update "client-scopes/$offline" -r ticketing -s 'attributes."include.in.openid.provider.metadata"=false'

# The names of the client and its scopes on the account page, where people take the access back
kc update realms/ticketing -s accountTheme=ticketing
# Whoever is created in the admin console has this role, the development users do not
for user in requester requester2 agent admin; do
  if kc get users -r ticketing -q username=$user -q exact=true --fields username | grep -q username; then
    kc add-roles -r ticketing --uusername $user --cclientid account --rolename manage-account
  fi
done

scope() { # name, order and text on the consent page, description
  kc create client-scopes -r ticketing -s name="$1" -s protocol=openid-connect -s description="$4" \
    -s 'attributes."include.in.token.scope"=true' -s 'attributes."display.on.consent.screen"=true' \
    -s "attributes.\"consent.screen.text\"=$3" -s "attributes.\"gui.order\"=$2"
}
scope tickets.read 1 '${ticketsReadConsentText}' 'Read what the person can read'
scope tickets.write 2 '${ticketsWriteConsentText}' 'Open and change tickets as the person'

client=$(kc create clients -r ticketing -i -f - <<'JSON'
{
  "clientId": "assistant",
  "name": "${assistantClient}",
  "protocol": "openid-connect",
  "publicClient": true,
  "consentRequired": true,
  "standardFlowEnabled": true,
  "directAccessGrantsEnabled": false,
  "fullScopeAllowed": false,
  "redirectUris": ["http://localhost:8765/callback"],
  "webOrigins": [],
  "attributes": { "pkce.code.challenge.method": "S256" },
  "defaultClientScopes": ["basic", "profile", "email", "roles", "tickets.read"],
  "optionalClientScopes": ["tickets.write"],
  "protocolMappers": [
    {
      "name": "ticketing-mcp audience",
      "protocol": "openid-connect",
      "protocolMapper": "oidc-audience-mapper",
      "config": { "included.custom.audience": "ticketing-mcp", "access.token.claim": "true", "id.token.claim": "false" }
    }
  ]
}
JSON
)
# The roles of the app and no others, so that the token opens nothing of Keycloak itself
{
  separator='['
  for role in requester agent admin; do
    printf '%s' "$separator"
    kc get "roles/$role" -r ticketing --fields id,name
    separator=,
  done
  printf ']'
} | kc create "clients/$client/scope-mappings/realm" -r ticketing -f -
echo "The client is added"
