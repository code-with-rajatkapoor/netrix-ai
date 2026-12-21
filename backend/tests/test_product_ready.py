import io
import json
import zipfile

import pytest

from tests.conftest import create_admin_and_login, register_and_login


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_demo_login_and_role_permissions(client):
    admin_token = create_admin_and_login(client)
    analyst_token, _ = register_and_login(client, email="analyst@example.com")
    users = client.get("/api/auth/users", headers=auth_headers(admin_token)).json()
    analyst_id = next(u["id"] for u in users if u["email"] == "analyst@example.com")

    demote = client.patch(
        f"/api/auth/users/{analyst_id}/role",
        params={"role": "viewer"},
        headers=auth_headers(admin_token),
    )
    assert demote.status_code == 200

    # Viewers cannot save settings, import networks or delete networks.
    assert client.put("/api/settings/ai", json={"provider": "mock"}, headers=auth_headers(analyst_token)).status_code == 403
    assert client.post("/api/network/import/preview", headers=auth_headers(analyst_token)).status_code == 403
    assert client.delete("/api/network/demo", headers=auth_headers(analyst_token)).status_code == 403

    # Viewers can still read public settings and run analysis.
    assert client.get("/api/settings/ai", headers=auth_headers(analyst_token)).status_code == 200
    assert client.get("/api/settings/risk-weights", headers=auth_headers(analyst_token)).status_code == 200
    assert client.get("/api/dashboard", headers=auth_headers(analyst_token)).status_code == 200

    # One-click demo login is public and returns an analyst account.
    demo = client.post("/api/auth/demo")
    assert demo.status_code == 200, demo.text
    me = client.get("/api/auth/me", headers=auth_headers(demo.json()["access_token"]))
    assert me.status_code == 200
    assert me.json()["email"] == "demo@netrix.local"
    assert me.json()["role"] == "analyst"

    # The demo and system accounts never appear in the admin user list.
    users_after = client.get("/api/auth/users", headers=auth_headers(admin_token)).json()
    emails = {u["email"] for u in users_after}
    assert "demo@netrix.local" not in emails
    assert "system@netrix.local" not in emails

    # Demo account cannot manage users.
    assert client.get("/api/auth/users", headers=auth_headers(demo.json()["access_token"])).status_code == 403


def test_first_signup_becomes_admin_after_demo_login(client):
    # Using the demo first must not stop the first real signup from becoming admin.
    assert client.post("/api/auth/demo").status_code == 200
    response = client.post(
        "/api/auth/register",
        json={"email": "Owner@Example.com", "password": "ownerpass123", "full_name": "Owner"},
    )
    assert response.status_code == 201, response.text
    assert response.json()["role"] == "admin"
    assert response.json()["email"] == "owner@example.com"


def test_risk_weights_validation_persistence_and_real_scoring(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    defaults = client.get("/api/settings/risk-weights", headers=headers)
    assert defaults.status_code == 200
    assert defaults.json() == {
        "vulnerability": 0.30,
        "criticality": 0.25,
        "accessibility": 0.20,
        "privilege": 0.15,
        "impact": 0.10,
    }

    bad_sum = client.put(
        "/api/settings/risk-weights",
        json={"vulnerability": 0.5, "criticality": 0.2, "accessibility": 0.2, "privilege": 0.1, "impact": 0.1},
        headers=headers,
    )
    assert bad_sum.status_code == 400
    assert "add up to 1.0" in bad_sum.json()["detail"]

    out_of_range = client.put(
        "/api/settings/risk-weights",
        json={"vulnerability": 2, "criticality": 0, "accessibility": 0, "privilege": -1, "impact": 0},
        headers=headers,
    )
    assert out_of_range.status_code == 422

    # Give all weight to vulnerability and confirm the backend really uses it.
    updated = client.put(
        "/api/settings/risk-weights",
        json={"vulnerability": 1.0, "criticality": 0.0, "accessibility": 0.0, "privilege": 0.0, "impact": 0.0},
        headers=headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["vulnerability"] == 1.0

    network = client.get("/api/network", headers=headers).json()
    for node in network["nodes"]:
        assert node["risk_score"] == pytest.approx(node["vulnerability_severity"], abs=0.05)

    dashboard = client.get("/api/dashboard", headers=headers).json()
    expected_average = sum(n["vulnerability_severity"] for n in network["nodes"]) / len(network["nodes"])
    assert dashboard["overall_risk_score"] == pytest.approx(expected_average, abs=0.05)
    assert dashboard["network_security_health"] == pytest.approx(100 - expected_average, abs=0.1)

    one_node = network["nodes"][0]
    risk = client.post(
        "/api/analysis/risk",
        json={"node_id": one_node["id"]},
        headers=headers,
    )
    assert risk.status_code == 200
    assert risk.json()["risk_score"] == pytest.approx(one_node["vulnerability_severity"], abs=0.05)
    assert "weight: 100.0%" in risk.json()["explanation"]

    reset = client.post("/api/settings/risk-weights/reset", headers=headers)
    assert reset.status_code == 200
    assert reset.json()["vulnerability"] == 0.30


def test_mock_ai_and_gemini_errors_are_visible(client, monkeypatch):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    # Default mock output is clearly marked as built-in.
    explain = client.post("/api/ai/explain", json={"query": "Why is the network at risk?", "network_id": "demo"}, headers=headers)
    assert explain.status_code == 200
    assert explain.json()["provider"] == "mock"
    assert explain.json()["is_fallback"] is True
    assert "No AI model was called" in explain.json()["notice"]

    report = client.post("/api/reports/generate", params={"network_id": "demo"}, headers=headers)
    assert report.status_code == 200
    assert report.json()["provider"] == "mock"
    assert report.json()["is_fallback"] is True
    assert "No AI model was called" in report.json()["notice"]

    # Gemini selected with no key must return a clear 400 error, not mock output.
    clear = client.put(
        "/api/settings/ai",
        json={"provider": "gemini", "clear_gemini_api_key": True, "gemini_model": "gemini-2.5-flash"},
        headers=headers,
    )
    assert clear.status_code == 200
    assert clear.json()["gemini_api_key_set"] is False
    no_key = client.post("/api/ai/explain", json={"query": "hello", "network_id": "demo"}, headers=headers)
    assert no_key.status_code == 400
    assert "no API key is set" in no_key.json()["detail"]

    # Legacy model names are upgraded to the current default.
    legacy = client.put(
        "/api/settings/ai",
        json={"provider": "gemini", "gemini_api_key": "fake-key-1234567890", "gemini_model": "gemini-1.5-flash"},
        headers=headers,
    )
    assert legacy.status_code == 200
    assert legacy.json()["gemini_model"] == "gemini-3.5-flash-lite"
    assert "fake-key-1234567890" not in legacy.text

    # A failed provider call returns a 502 with a useful message and redacts the key.
    class FailingInteraction:
        def create(self, **kwargs):
            raise RuntimeError("API key not valid: fake-key-1234567890")

    class FailingClient:
        interactions = FailingInteraction()

    async def fake_get_client(self):
        return FailingClient()

    monkeypatch.setattr("app.services.ai_engine.GeminiAIProvider._get_client", fake_get_client)
    failed = client.post("/api/ai/explain", json={"query": "hello", "network_id": "demo"}, headers=headers)
    assert failed.status_code == 502
    detail = failed.json()["detail"]
    assert "Gemini request failed" in detail
    assert "fake-key-1234567890" not in detail
    assert "[redacted]" in detail

    failed_report = client.post("/api/reports/generate", params={"network_id": "demo"}, headers=headers)
    assert failed_report.status_code == 502
    assert "Gemini request failed" in failed_report.json()["detail"]

    # The test endpoint reports failure as data so the Settings page can show it.
    tested = client.post("/api/settings/ai/test", headers=headers)
    assert tested.status_code == 200
    assert tested.json()["ok"] is False
    assert "Gemini request failed" in tested.json()["message"]


def test_ollama_is_blocked_in_production(client, monkeypatch):
    from app.services import settings_store

    token = create_admin_and_login(client)
    headers = auth_headers(token)
    monkeypatch.setattr(settings_store.settings, "environment", "production")

    blocked = client.put("/api/settings/ai", json={"provider": "ollama"}, headers=headers)
    assert blocked.status_code == 400
    assert "local development" in blocked.json()["detail"]

    # A stored Ollama provider falls back to mock in production.
    from app.core.database import SessionLocal
    from app.models.database import AppSetting

    monkeypatch.setattr(settings_store.settings, "environment", "development")
    assert client.put("/api/settings/ai", json={"provider": "ollama"}, headers=headers).status_code == 200
    monkeypatch.setattr(settings_store.settings, "environment", "production")
    db = SessionLocal()
    try:
        assert settings_store.get_ai_config(db)["provider"] == "mock"
        row = db.query(AppSetting).filter(AppSetting.key == "ai").first()
        assert row is not None
    finally:
        db.close()


def test_templates_are_downloadable(client):
    json_template = client.get("/api/network/import/template/json")
    assert json_template.status_code == 200
    parsed = json_template.json()
    assert len(parsed["nodes"]) == 4
    assert len(parsed["edges"]) == 3

    csv_template = client.get("/api/network/import/template/csv")
    assert csv_template.status_code == 200
    archive = zipfile.ZipFile(io.BytesIO(csv_template.content))
    names = set(archive.namelist())
    assert {"nodes.csv", "edges.csv", "README.txt"} <= names

    assert client.get("/api/network/import/template/xml").status_code == 400


def test_json_import_preview_import_list_and_delete(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    payload = {
        "name": "Imported Branch",
        "description": "Uploaded by test",
        "nodes": [
            {"id": "fw", "name": "Edge-FW", "node_type": "firewall", "criticality": 80},
            {"id": "web", "name": "Web-01", "node_type": "server", "ip_address": "10.1.0.10", "vulnerability_severity": 60},
            {"id": "db", "name": "DB-01", "node_type": "database", "criticality": 90, "vulnerability_severity": 40},
        ],
        "edges": [
            {"source": "fw", "target": "web", "connection_type": "network", "trust_level": 70, "weight": 1.5, "access_permissions": ["https"]},
            {"source": "web", "target": "db", "connection_type": "data", "trust_level": 40, "weight": 2.5, "access_permissions": ["sql"]},
        ],
    }
    files = {"file": ("branch.json", json.dumps(payload).encode("utf-8"), "application/json")}
    preview = client.post("/api/network/import/preview", files=files, headers=headers)
    assert preview.status_code == 200, preview.text
    body = preview.json()
    assert body["valid"] is True
    assert body["errors"] == []
    assert body["summary"]["node_count"] == 3
    assert body["summary"]["edge_count"] == 2
    assert body["summary"]["overall_risk_score"] > 0
    assert body["network"]["name"] == "Imported Branch"
    assert all(len(node["id"]) == 36 for node in body["network"]["nodes"])

    files = {"file": ("branch.json", json.dumps(payload).encode("utf-8"), "application/json")}
    imported = client.post("/api/network/import", files=files, headers=headers)
    assert imported.status_code == 201, imported.text
    network = imported.json()
    assert len(network["nodes"]) == 3
    assert len(network["edges"]) == 2
    assert network["overall_risk_score"] > 0
    network_id = network["id"]

    fetched = client.get(f"/api/network/{network_id}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "Imported Branch"

    listed = client.get("/api/networks", headers=headers)
    assert listed.status_code == 200
    assert any(item["id"] == network_id and item["name"] == "Imported Branch" for item in listed.json())

    deleted = client.delete(f"/api/network/{network_id}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/api/network/{network_id}", headers=headers).status_code == 404

    # The demo network is protected.
    assert client.delete("/api/network/demo", headers=headers).status_code == 400


def test_csv_import_preview_and_validation_errors(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    nodes_csv = (
        "id,name,node_type,ip_address,criticality,vulnerability_severity,privilege_exposure,impact,security_status\n"
        "fw,Edge-FW,firewall,10.2.0.1,85,20,30,90,secure\n"
        "app,App-Server,server,10.2.0.10,80,55,45,85,high_risk\n"
        "db,Main-DB,database,10.2.0.20,95,40,70,95,secure\n"
    )
    edges_csv = (
        "source,target,connection_type,trust_level,weight,access_permissions\n"
        "fw,app,network,65,1.8,https|api\n"
        "app,db,data,45,2.5,sql\n"
    )
    files = {
        "nodes_file": ("nodes.csv", nodes_csv.encode("utf-8"), "text/csv"),
        "edges_file": ("edges.csv", edges_csv.encode("utf-8"), "text/csv"),
    }
    preview = client.post(
        "/api/network/import/preview",
        data={"name": "CSV Branch", "description": "CSV upload"},
        files=files,
        headers=headers,
    )
    assert preview.status_code == 200, preview.text
    assert preview.json()["valid"] is True
    assert preview.json()["network"]["name"] == "CSV Branch"
    assert preview.json()["summary"]["node_count"] == 3
    assert preview.json()["summary"]["edge_count"] == 2
    imported = client.post(
        "/api/network/import",
        data={"name": "CSV Branch", "description": "CSV upload"},
        files=files,
        headers=headers,
    )
    assert imported.status_code == 201, imported.text
    edge = imported.json()["edges"][0]
    assert edge["access_permissions"] == ["https", "api"]

    bad_nodes = "name,node_type\nOnly-Node,not_a_type\n"
    broken = client.post(
        "/api/network/import/preview",
        data={"name": "Broken"},
        files={"nodes_file": ("nodes.csv", bad_nodes.encode("utf-8"), "text/csv")},
        headers=headers,
    )
    assert broken.status_code == 200
    assert broken.json()["valid"] is False
    assert any("node_type" in err for err in broken.json()["errors"])
    assert client.post(
        "/api/network/import",
        data={"name": "Broken"},
        files={"nodes_file": ("nodes.csv", bad_nodes.encode("utf-8"), "text/csv")},
        headers=headers,
    ).status_code == 400

    # Unknown edge endpoints and bad JSON get clear errors.
    bad_json = {"name": "Bad edges", "nodes": [{"name": "A", "node_type": "server"}], "edges": [{"source": "A", "target": "Missing"}]}
    response = client.post(
        "/api/network/import/preview",
        files={"file": ("bad.json", json.dumps(bad_json).encode("utf-8"), "application/json")},
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()["valid"] is False
    assert any("Missing" in err for err in response.json()["errors"])

    invalid_json = client.post(
        "/api/network/import/preview",
        files={"file": ("bad.json", b"{not json", "application/json")},
        headers=headers,
    )
    assert invalid_json.status_code == 200
    assert invalid_json.json()["valid"] is False
    assert "not valid JSON" in invalid_json.json()["errors"][0]

    # Missing files are explained.
    empty = client.post("/api/network/import/preview", headers=headers)
    assert empty.status_code == 200
    assert empty.json()["valid"] is False


def test_sample_networks_load_and_persist(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    samples = client.get("/api/network/samples", headers=headers)
    assert samples.status_code == 200
    ids = {item["id"] for item in samples.json()}
    assert {"small-office", "cloud-startup", "retail-branch"} <= ids

    first = client.post("/api/network/samples/small-office", headers=headers)
    assert first.status_code == 201, first.text
    network = first.json()
    assert len(network["nodes"]) == 9
    assert len(network["edges"]) == 11
    assert network["overall_risk_score"] > 0

    again = client.post("/api/network/samples/small-office", headers=headers)
    assert again.status_code == 201
    assert again.json()["id"] == network["id"]

    dashboard = client.get("/api/dashboard", params={"network_id": network["id"]}, headers=headers)
    assert dashboard.status_code == 200
    assert dashboard.json()["total_assets"] == 9

    listed = client.get("/api/networks", headers=headers).json()
    assert any(item["id"] == network["id"] for item in listed)
    assert client.post("/api/network/samples/unknown", headers=headers).status_code == 404


def test_export_report_uses_real_analysis(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)
    assert client.get("/api/dashboard", headers=headers).status_code == 200

    export = client.get("/api/reports/export", params={"network_id": "demo"}, headers=headers)
    assert export.status_code == 200, export.text
    data = export.json()
    assert data["network"]["name"] == "Demo Enterprise Network" or data["network"]["is_demo"] is True
    assert data["stats"]["total_assets"] == len(client.get("/api/network", headers=headers).json()["nodes"])
    assert len(data["critical_assets"]) > 0
    scores = [asset["risk_score"] for asset in data["critical_assets"]]
    assert scores == sorted(scores, reverse=True)
    assert len(data["attack_paths"]) > 0
    assert data["path_entry"] and data["path_target"]
    assert data["attack_paths"][0]["nodes"][0]["name"] == data["path_entry"]["name"]
    assert data["attack_paths"][0]["nodes"][-1]["name"] == data["path_target"]["name"]
    assert len(data["risk_history"]) >= 1
    assert len(data["recommendations"]) >= 2
    assert data["risk_weights"]["vulnerability"] == 0.30
    assert data["generated_at"] > 0
