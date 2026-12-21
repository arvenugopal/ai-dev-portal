FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY packages ./packages
COPY plugins ./plugins
RUN npm ci
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
RUN groupadd -r portal && useradd -r -g portal portal
ENV NODE_ENV=production
ENV PORT=7007
ENV AI_PROVIDER_MODE=mock
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/plugins ./plugins
COPY --from=build /app/dist ./dist
COPY catalog ./catalog
COPY templates ./templates
COPY docs ./docs
COPY app-config.yaml app-config.local.yaml mkdocs.yml ./
USER portal
EXPOSE 7007
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:7007/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/packages/backend/src/index.js"]
