# 22.23.3 or later: older ones show Moroccan time one hour late
FROM node:22.24.0-alpine3.25 AS build
WORKDIR /build
ENV NEXT_TELEMETRY_DISABLED=1
# Changes less often than the code, so node_modules is a layer of its own that is kept until these files change
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22.24.0-alpine3.25
# Security fixes that are newer than the image
RUN apk upgrade --no-cache
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0
# Milliseconds, longer than a proxy keeps an idle connection (2 minutes for Caddy). With the default of 5 seconds the website
# sometimes closes one just as the next request arrives, which is then lost
ENV KEEP_ALIVE_TIMEOUT=125000
# The server with the few packages it uses, see output: "standalone" in next.config.ts
COPY --from=build /build/.next/standalone ./
COPY --from=build /build/.next/static ./.next/static
# The user `node`, as a number: Kubernetes cannot tell from a name whether it is root
USER 1000:1000
EXPOSE 3000
CMD ["node", "server.js"]
