from fastapi.testclient import TestClient

from nanocitation.api import create_app
from nanocitation.presets import GOLDEN_IDS, GOLDEN_VIEWPOINT


def test_http_workflow(corpus, monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "mock")
    with TestClient(create_app(corpus)) as client:
        assert client.get("/api/health").json()["papers_count"] == 2477
        results = client.get("/api/papers", params={"q": "ss_435", "page_size": 1}).json()
        assert results["items"][0]["paper_id"] == "ss_435"
        assert client.get("/api/papers/ss_435").json()["sentences"]
        assert len(client.get("/api/presets").json()["presets"]) >= 2
        response = client.post("/api/analyze", json={
            "paper_ids": GOLDEN_IDS, "viewpoint": GOLDEN_VIEWPOINT, "use_mock": True,
        })
        assert response.status_code == 200
        run = response.json()
        assert client.get("/api/runs/" + run["run_id"]).json() == run
        assert any(r["run_id"] == run["run_id"] for r in client.get("/api/runs").json()["runs"])
        assert client.post("/api/analyze", json={"paper_ids": ["bad"], "viewpoint": "Q"}).status_code == 404
