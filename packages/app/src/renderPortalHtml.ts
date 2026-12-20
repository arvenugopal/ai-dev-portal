export function renderPortalHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AI Developer Portal</title>
  <style>
    :root { --bg: #0f172a; --panel: #1e293b; --border: #334155; --text: #f8fafc; --muted: #94a3b8; --accent: #38bdf8; --ok: #22c55e; --warn: #f59e0b; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    header.topbar { display: flex; justify-content: space-between; align-items: center; padding: 14px 24px; background: #020617; border-bottom: 1px solid var(--border); }
    nav.tabs { display: flex; gap: 10px; }
    nav.tabs button { background: var(--panel); color: var(--text); border: 1px solid var(--border); padding: 8px 14px; border-radius: 6px; cursor: pointer; font-weight: 600; }
    nav.tabs button.active { background: var(--accent); color: #020617; border-color: var(--accent); }
    main { max-width: 1240px; margin: 24px auto; padding: 0 20px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; }
    .card { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 18px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--border); font-size: 14px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #0f172a; border: 1px solid var(--border); }
    .badge.ok { color: var(--ok); border-color: var(--ok); }
    .badge.warn { color: var(--warn); border-color: var(--warn); }
    .btn { background: var(--accent); color: #020617; border: 0; padding: 8px 12px; border-radius: 6px; cursor: pointer; font-weight: 600; margin-right: 6px; margin-top: 6px; }
    .btn.secondary { background: transparent; color: var(--text); border: 1px solid var(--border); }
    input, select { width: 100%; padding: 8px 10px; background: #0f172a; color: var(--text); border: 1px solid var(--border); border-radius: 6px; margin: 6px 0 12px; }
    pre { background: #020617; padding: 12px; border-radius: 6px; overflow-x: auto; font-size: 12px; border: 1px solid var(--border); }
    .hidden { display: none; }
  </style>
</head>
<body>
  <header class="topbar">
    <div>
      <strong>ai-dev-portal</strong>
      <span style="color: var(--muted); font-size: 13px; margin-left: 10px;">Multi-Cloud Backstage Control Plane</span>
    </div>
    <nav class="tabs">
      <button type="button" data-tab="catalog" class="active">Catalog</button>
      <button type="button" data-tab="create">Create Service</button>
      <button type="button" data-tab="dora">DORA &amp; AI Metrics</button>
      <button type="button" data-tab="docs">TechDocs</button>
    </nav>
  </header>

  <main>
    <section id="tab-catalog">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <h2 style="margin:0;">Software Catalog</h2>
          <select id="cloud-filter" style="width:auto;margin:0;">
            <option value="">All Clouds</option>
            <option value="aws">AWS</option>
            <option value="azure">Azure</option>
            <option value="gcp">GCP</option>
          </select>
        </div>
        <table>
          <thead>
            <tr><th>Service</th><th>Cloud</th><th>Pipeline Provider</th><th>SLO</th><th>Autonomy</th><th>Risk Tier</th><th>Inspect</th></tr>
          </thead>
          <tbody id="catalog-rows"></tbody>
        </table>
      </div>

      <div id="inspector" class="grid hidden" style="margin-top:16px;">
        <div class="card">
          <h3 id="ins-title" style="margin-top:0;">Component</h3>
          <p id="ins-desc" style="color:var(--muted);"></p>
          <div id="ins-autonomy"></div>
          <div style="margin-top:10px;">
            <button class="btn secondary" onclick="setAutonomy('CRAWL')">Set CRAWL</button>
            <button class="btn secondary" onclick="setAutonomy('WALK')">Set WALK</button>
            <button class="btn secondary" onclick="setAutonomy('RUN')">Set RUN</button>
          </div>
          <div id="ins-cost" style="margin-top:14px;"></div>
        </div>

        <div class="card">
          <h3 style="margin-top:0;">AI Engineering Assistant</h3>
          <div>
            <button class="btn" onclick="runAi('explain')">Explain Service</button>
            <button class="btn" onclick="runAi('write-tests')">Write Unit Tests</button>
            <button class="btn" onclick="runAi('review-pr')">Review PR</button>
            <button class="btn secondary" onclick="runAi('draft-runbook')">Draft Runbook</button>
            <button class="btn secondary" onclick="runAi('summarize-incident')">Summarize Incident</button>
          </div>
          <div id="ai-result" style="margin-top:12px;"></div>
        </div>

        <div class="card">
          <h3 style="margin-top:0;">Pipeline Status &amp; Security Gates</h3>
          <div id="ins-pipeline"></div>
        </div>
      </div>
    </section>

    <section id="tab-create" class="hidden">
      <div class="card">
        <h2 style="margin-top:0;">Create Service — Golden Paths</h2>
        <form id="create-service-form">
          <label>Service Name<input name="name" id="svc-name" required placeholder="billing-webhook-svc" /></label>
          <label>Description<input name="description" id="svc-desc" value="Multi-cloud microservice created from Backstage golden path" /></label>
          <label>Runtime Template
            <select name="template" id="svc-template">
              <option value="python-fastapi">python-fastapi</option>
              <option value="java-spring">java-spring</option>
              <option value="node-express">node-express</option>
            </select>
          </label>
          <label>Target Cloud
            <select name="cloud" id="svc-cloud">
              <option value="gcp">GCP (Cloud Build 2nd Gen + Cloud Deploy + GKE requireApproval)</option>
              <option value="aws">AWS (CodeConnections + CodePipeline V2 + CodeBuild Helm on EKS)</option>
              <option value="azure">Azure (Azure Pipelines WIF + Environments + AKS Helm)</option>
            </select>
          </label>
          <label>Owner Group<input name="owner" id="svc-owner" value="platform-team" /></label>
          <label>Cost Center<input name="costCenter" id="svc-cc" value="cc-retail-204" /></label>
          <button class="btn" type="submit">Scaffold Service &amp; Native Pipeline</button>
        </form>
        <div id="create-output" style="margin-top:16px;"></div>
      </div>
    </section>

    <section id="tab-dora" class="hidden">
      <div class="card">
        <h2 style="margin-top:0;">DORA &amp; AI Value Metrics</h2>
        <div id="dora-summary"></div>
      </div>
    </section>

    <section id="tab-docs" class="hidden">
      <div class="card">
        <h2 style="margin-top:0;">TechDocs &amp; Architecture</h2>
        <div id="docs-list"></div>
        <pre id="docs-content" style="margin-top:12px;"></pre>
      </div>
    </section>
  </main>

  <script>
    let selectedEntityRef = null;
    let selectedCostName = null;

    document.querySelectorAll('nav.tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('nav.tabs button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.getAttribute('data-tab');
        document.querySelectorAll('main > section').forEach((sec) => sec.classList.add('hidden'));
        document.getElementById('tab-' + tab).classList.remove('hidden');
        if (tab === 'dora') loadDora();
        if (tab === 'docs') loadDocs();
      });
    });

    document.getElementById('cloud-filter').addEventListener('change', loadCatalog);

    async function loadCatalog() {
      const cloud = document.getElementById('cloud-filter').value;
      const res = await fetch('/api/catalog/entities' + (cloud ? '?cloud=' + cloud : ''));
      const data = await res.json();
      const tbody = document.getElementById('catalog-rows');
      tbody.innerHTML = '';
      for (const item of data.items) {
        const tr = document.createElement('tr');
        tr.innerHTML = \`
          <td><strong>\${item.name}</strong></td>
          <td>\${item.cloud.toUpperCase()}</td>
          <td>\${item.pipeline_provider}</td>
          <td>\${item.slo_target}</td>
          <td><span class="badge">\${item.autonomy_mode}</span></td>
          <td>\${item.risk_tier}</td>
          <td><button class="btn secondary" data-inspect="\${item.entity_ref}">Inspect</button></td>
        \`;
        tr.querySelector('button').addEventListener('click', () => inspectEntity(item.entity_ref, item.name, item.description));
        tbody.appendChild(tr);
      }
      if (!selectedEntityRef && data.items.length > 0) {
        const first = data.items[0];
        inspectEntity(first.entity_ref, first.name, first.description);
      }
    }

    async function inspectEntity(entityRef, name, desc) {
      selectedEntityRef = entityRef;
      selectedCostName = name;
      document.getElementById('inspector').classList.remove('hidden');
      document.getElementById('ins-title').textContent = name + ' (' + entityRef + ')';
      document.getElementById('ins-desc').textContent = desc;
      const parts = entityRef.replace(':', '/').split('/');
      const [kind, ns, compName] = parts;

      const [autoRes, pipeRes, costRes] = await Promise.all([
        fetch(\`/api/autonomy/entities/\${kind}/\${ns}/\${compName}\`),
        fetch(\`/api/pipeline-status/entities/\${kind}/\${ns}/\${compName}\`),
        fetch(\`/api/cost-card/entities/\${compName}\`)
      ]);
      const auto = await autoRes.json();
      const pipe = await pipeRes.json();
      const cost = await costRes.json();

      document.getElementById('ins-autonomy').innerHTML =
        \`<strong>Autonomy:</strong> <span class="badge ok">\${auto.mode}</span> | <strong>Risk:</strong> \${auto.riskTier} | <strong>Daily Cap:</strong> $\${auto.maxDailyAiCostUsd}\`;
      document.getElementById('ins-cost').innerHTML =
        \`<strong>Cost (\${cost.source}):</strong> MTD $\${cost.mtdSpendUsd} | Forecast $\${cost.forecastMonthEndUsd} | Compliance \${cost.compliancePercent}%\`;

      const latestRun = pipe.runs[0];
      if (latestRun) {
        const stageHtml = latestRun.stages.map(s => \`<li>\${s.name}: <strong>\${s.status}</strong></li>\`).join('');
        document.getElementById('ins-pipeline').innerHTML = \`
          <p>\${latestRun.provider} &bull; \${latestRun.deployTarget} &bull; Run #\${latestRun.runNumber} (\${latestRun.status})</p>
          <ul>\${stageHtml}</ul>
          <p><span class="badge \${latestRun.security.gatePassed ? 'ok' : 'warn'}">Security Gate: \${latestRun.security.gatePassed ? 'PASSED' : 'FAILED'}</span>
          Semgrep: \${latestRun.security.sastFindings} | Checkov failed: \${latestRun.security.iacFailed} | Cosign: \${latestRun.security.cosignVerified ? 'verified' : 'unverified'}</p>
        \`;
      } else {
        document.getElementById('ins-pipeline').textContent = 'No pipeline runs recorded yet.';
      }
    }

    async function setAutonomy(mode) {
      if (!selectedEntityRef) return;
      const [kind, ns, compName] = selectedEntityRef.replace(':', '/').split('/');
      const current = await (await fetch(\`/api/autonomy/entities/\${kind}/\${ns}/\${compName}\`)).json();
      const res = await fetch(\`/api/autonomy/entities/\${kind}/\${ns}/\${compName}\`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, riskTier: current.riskTier, reason: 'Updated in Backstage UI' })
      });
      if (res.ok) {
        await inspectEntity(selectedEntityRef, selectedCostName, document.getElementById('ins-desc').textContent);
        await loadCatalog();
      }
    }

    async function runAi(actionType) {
      if (!selectedEntityRef) return;
      const res = await fetch('/api/ai-assistant/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityRef: selectedEntityRef, actionType })
      });
      const data = await res.json();
      if (!res.ok) {
        document.getElementById('ai-result').innerHTML = \`<p style="color:var(--warn)">\${data.error}</p>\`;
        return;
      }
      document.getElementById('ai-result').innerHTML = \`
        <p><strong>\${data.summary}</strong> (model: \${data.model}, cost: $\${data.costUsd})</p>
        <pre>\${data.generatedContent}</pre>
        <button class="btn secondary" onclick="sendFeedback('\${data.id}', true)">Accept Suggestion</button>
      \`;
    }

    async function sendFeedback(actionId, accepted) {
      await fetch(\`/api/ai-assistant/actions/\${actionId}/feedback\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accepted })
      });
      document.getElementById('ai-result').insertAdjacentHTML('beforeend', '<p class="badge ok">Feedback recorded</p>');
    }

    document.getElementById('create-service-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const payload = {
        name: document.getElementById('svc-name').value,
        description: document.getElementById('svc-desc').value,
        template: document.getElementById('svc-template').value,
        cloud: document.getElementById('svc-cloud').value,
        owner: document.getElementById('svc-owner').value,
        costCenter: document.getElementById('svc-cc').value
      };
      const res = await fetch('/api/scaffolder/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        document.getElementById('create-output').innerHTML = '<pre>' + JSON.stringify(data, null, 2) + '</pre>';
        return;
      }
      const files = data.renderedFiles.map(f => \`<li><code>\${f.path}</code></li>\`).join('');
      document.getElementById('create-output').innerHTML = \`
        <p><span class="badge ok">Scaffolded \${data.entityRef}</span> Target: \${data.deployTarget} | Provider: \${data.pipelineProvider}</p>
        <ul>\${files}</ul>
      \`;
      await loadCatalog();
    });

    async function loadDora() {
      const data = await (await fetch('/api/dora/summary?windowDays=30')).json();
      document.getElementById('dora-summary').innerHTML = \`
        <p><strong>Lead Time:</strong> \${data.leadTimeHours} hrs &bull;
           <strong>Deploy Freq:</strong> \${data.deploymentFrequencyPerWeek}/wk &bull;
           <strong>CFR:</strong> \${data.changeFailureRatePercent}% &bull;
           <strong>MTTR:</strong> \${data.mttrHours} hrs</p>
        <p><strong>AI Acceptance Rate:</strong> \${data.aiAcceptanceRatePercent}% &bull;
           <strong>Cost / Successful Change:</strong> $\${data.costPerSuccessfulChangeUsd}</p>
        <p>AWS deploys: \${data.byCloud.aws.count} | Azure deploys: \${data.byCloud.azure.count} | GCP deploys: \${data.byCloud.gcp.count}</p>
      \`;
    }

    async function loadDocs() {
      const list = await (await fetch('/api/techdocs/list')).json();
      const container = document.getElementById('docs-list');
      container.innerHTML = '';
      for (const d of list.items) {
        const b = document.createElement('button');
        b.className = 'btn secondary';
        b.textContent = d.title;
        b.addEventListener('click', async () => {
          const doc = await (await fetch('/api/techdocs/doc?path=' + encodeURIComponent(d.path))).json();
          document.getElementById('docs-content').textContent = doc.markdown;
        });
        container.appendChild(b);
      }
      if (list.items.length > 0) {
        const doc = await (await fetch('/api/techdocs/doc?path=' + encodeURIComponent(list.items[0].path))).json();
        document.getElementById('docs-content').textContent = doc.markdown;
      }
    }

    loadCatalog();
  </script>
</body>
</html>`;
}
