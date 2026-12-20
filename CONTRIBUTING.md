# Contributing to `ai-dev-portal`

Thank you for contributing to `ai-dev-portal`.

## Ground Rules

1. **Open-source and cloud-native only:** Do not introduce proprietary commercial vendor SDKs where standard open-source tooling or native AWS/Azure/GCP services belong.
2. **Sample data only:** Never commit real credentials, client identifiers, personal data, or live environment URLs.
3. **Tests required:** Every pull request must pass TypeScript type checks, ESLint, Jest unit/integration tests, template dry-run tests, and infrastructure validation (`terraform validate`, `tflint`, `checkov`) where applicable.

## Local Development Setup

```bash
npm install
npm run lint
npm run tsc
npm test
```

Run the full offline portal demo (mock LiteLLM mode, sample catalog, local DORA fixtures):

```bash
docker compose -f deploy/docker-compose.yml up --build
```

## Adding a Golden-Path Template

1. Add a new folder under `templates/<runtime>/` following `templates/python-fastapi/`.
2. Supply `skeleton/aws/`, `skeleton/azure/`, and `skeleton/gcp/` pipeline skeletons with Semgrep, dependency scan, Checkov, container scan, SBOM, and `cosign` steps.
3. Add a `docs/index.md` TechDocs file and register the template in `tests/templates/`.

## Pull Request Checklist

- [ ] Code formatted and linted (`npm run lint`)
- [ ] Type checks pass (`npm run tsc`)
- [ ] Unit, backend, and template dry-run tests pass (`npm test`)
- [ ] Terraform checks pass (`terraform fmt -check`, `terraform validate`, `tflint`, `checkov`) if `infra/` or `pipelines/` changed
- [ ] Documentation and TechDocs updated
