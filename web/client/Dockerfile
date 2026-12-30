# BeelaPay website and web app: built once, served by one nginx, which also passes /api to the API.
# Build context must be the web folder:
#   docker build -f client/Dockerfile -t beelapay-web .

FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY client/package.json client/
COPY packages/shared/package.json packages/shared/
COPY packages/api-contracts/package.json packages/api-contracts/
COPY packages/financial-core/package.json packages/financial-core/
RUN npm ci --workspace=client --workspace=packages/shared --workspace=packages/api-contracts
COPY packages/ packages/
COPY client/ client/
WORKDIR /repo/client
# Written into the pages at build time. See .env.example.
ARG VITE_SITE_URL=http://localhost:5173
ARG VITE_LAUNCHED=false
ARG VITE_ANDROID_APP_URL=
ARG VITE_IPHONE_APP_URL=
ARG VITE_SUPPORT_EMAIL=
ARG VITE_SUPPORT_PHONE=
ARG VITE_DEMO=false
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/client/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q -O- http://127.0.0.1/ || exit 1
