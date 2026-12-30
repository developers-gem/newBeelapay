# BeelaPay API. Build from the repository root:
#   docker build -f api/Dockerfile -t beelapay-api .

FROM node:22-alpine
WORKDIR /repo

COPY package.json package-lock.json ./
COPY api/package.json api/
COPY client/package.json client/
COPY packages/shared/package.json packages/shared/
COPY packages/api-contracts/package.json packages/api-contracts/
COPY packages/financial-core/package.json packages/financial-core/
RUN npm ci --omit=dev --workspace=api --workspace=packages/api-contracts --workspace=packages/financial-core

COPY packages/ packages/
COPY api/ api/

ENV NODE_ENV=production
# Identity documents. Mount a volume here, or they are lost when the container is replaced.
ENV DOCUMENT_STORAGE_ROOT=/data/documents
RUN mkdir -p /data/documents && chown -R node:node /data
USER node

WORKDIR /repo/api
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=4 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
