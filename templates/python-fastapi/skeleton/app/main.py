from fastapi import FastAPI

app = FastAPI(title="{{ values.name }}", version="1.0.0")


@app.get("/healthz")
def healthz() -> dict[str, str]:
    return {"status": "ok", "service": "{{ values.name }}", "cloud": "{{ values.cloud }}"}


@app.get("/v1/info")
def service_info() -> dict[str, str]:
    return {
        "name": "{{ values.name }}",
        "owner": "{{ values.owner }}",
        "cost_center": "{{ values.costCenter }}",
    }
