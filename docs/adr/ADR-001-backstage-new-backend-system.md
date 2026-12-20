# ADR-001: Adopt Backstage New Backend System

- **Status:** Accepted
- **Date:** 2026-12-20
- **Decision Makers:** Platform Architecture Team

## Context

Backstage historically wired backend plugins via imperative Express router plumbing in `packages/backend/src/plugins/*.ts`, requiring boilerplate service wiring for databases, config, auth, HTTP routing, logging, and permissions in every plugin.

As `ai-dev-portal` hosts five custom domain plugins (`ai-assistant`, `autonomy`, `dora-metrics`, `pipeline-status`, `cost-card` proxy/integration) alongside core catalog, scaffolder, search, permission, and TechDocs modules, maintaining legacy `PluginEnvironment` dependency injection slows plugin isolation and makes integration testing cumbersome.

## Decision

Adopt the **Backstage New Backend System** (`@backstage/backend-defaults` / `@backstage/backend-plugin-api`) across `packages/backend` and all custom plugin backends:
- Every plugin backend registers via `createBackendPlugin({ pluginId, register(env) { ... } })`.
- Cross-cutting dependencies (`coreServices.logger`, `coreServices.httpRouter`, `coreServices.database`, `coreServices.permissions`, `coreServices.httpAuth`, `coreServices.rootConfig`) are injected declaratively.
- `packages/backend/src/index.ts` composes core features and custom plugins with `backend.add(...)`.

## Consequences

- **Positive:** Uniform lifecycle hooks, built-in OpenTelemetry/HTTP auth wiring, isolated module boundaries, and fast plugin tests using `@backstage/backend-test-utils` (`startTestBackend`).
- **Negative / Trade-offs:** Plugin authors must declare `coreServices` explicit dependency contracts rather than accessing globals directly; resolved via documented plugin skeletons and starter tests.
