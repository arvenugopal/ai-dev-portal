from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_healthz() -> None:
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_info() -> None:
    response = client.get("/v1/info")
    assert response.status_code == 200
    assert response.json()["name"] == "{{ values.name }}"
