import os

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings, get_settings
from app.models.database import AppSetting
from app.models.database import Network as NetworkORM
from app.models.database import Node as NodeORM
from app.services.ai_engine import GeminiAIProvider, MockAIProvider, OllamaAIProvider, get_ai_provider
from app.services.settings_store import get_ai_config
from tests.conftest import create_admin_and_login, register_and_login


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def test_health_is_public(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "Netrix AI Backend"
    assert "networks_loaded" in data


PROTECTED_ENDPOINTS = [
    ("get", "/api/dashboard", {}),
    ("get", "/api/network", {}),
    ("post", "/api/network/load-demo", {}),
    ("post", "/api/analysis/centrality", {}),
    ("post", "/api/analysis/attack-path", {"json": {"entry_node_id": "a", "target_node_id": "b"}}),
    ("get", "/api/analysis/resilience", {}),
    ("post", "/api/analysis/risk", {"json": {"node_id": "a"}}),
    ("post", "/api/simulation/apply-control", {"json": {"control_type": "isolate_node"}}),
    ("post", "/api/simulation/compare", {"json": {"original_network_id": "demo", "controls": []}}),
    ("post", "/api/ai/explain", {"json": {"query": "hello"}}),
    ("post", "/api/reports/generate", {}),
    ("get", "/api/settings/ai", {}),
    ("put", "/api/settings/ai", {"json": {"provider": "mock"}}),
]


@pytest.mark.parametrize("method,path,kwargs", PROTECTED_ENDPOINTS)
def test_protected_routes_require_token(client, method, path, kwargs):
    response = getattr(client, method)(path, **kwargs)
    assert response.status_code == 401, f"{method.upper()} {path} returned {response.status_code}"


def test_invalid_token_is_rejected(client):
    response = client.get("/api/dashboard", headers=auth_headers("not-a-token"))
    assert response.status_code == 401


def test_register_first_user_is_admin_then_analyst(client):
    token, body = register_and_login(client, role="admin")
    assert body["role"] == "admin"

    me = client.get("/api/auth/me", headers=auth_headers(token))
    assert me.status_code == 200
    assert me.json()["role"] == "admin"

    second_token, second_body = register_and_login(client, email="second@example.com")
    assert second_body["role"] == "analyst"
    me = client.get("/api/auth/me", headers=auth_headers(second_token))
    assert me.status_code == 200
    assert me.json()["role"] == "analyst"


def test_create_admin_and_me(client):
    token = create_admin_and_login(client)
    response = client.get("/api/auth/me", headers=auth_headers(token))
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "admin@example.com"
    assert data["role"] == "admin"

    second = client.post(
        "/api/auth/create-admin",
        json={"email": "second@example.com", "password": "adminpass123"},
    )
    assert second.status_code == 403


def test_load_demo_is_stable_and_single_row(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    first = client.post("/api/network/load-demo", headers=headers)
    second = client.post("/api/network/load-demo", headers=headers)
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["id"] == second.json()["id"]
    assert len(first.json()["nodes"]) > 0

    demo_alias = client.get("/api/network", params={"network_id": "demo"}, headers=headers)
    assert demo_alias.status_code == 200
    assert demo_alias.json()["id"] == first.json()["id"]

    from app.core.database import SessionLocal

    db = SessionLocal()
    try:
        assert db.query(NetworkORM).filter(NetworkORM.is_demo.is_(True)).count() == 1
        assert db.query(NetworkORM).count() == 1
    finally:
        db.close()


def test_network_persistence_in_database(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    created = client.post(
        "/api/network",
        json={
            "name": "Persisted Network",
            "description": "Test persistence",
            "nodes": [
                {"name": "WS-1", "node_type": "workstation"},
                {"name": "SRV-1", "node_type": "server"},
            ],
            "edges": [],
        },
        headers=headers,
    )
    assert created.status_code == 201, created.text
    network_id = created.json()["id"]

    # Verify the row exists through a separate database connection.
    database_url = os.environ["DATABASE_URL"]
    independent_engine = create_engine(database_url)
    IndependentSession = sessionmaker(bind=independent_engine)
    db = IndependentSession()
    try:
        row = db.query(NetworkORM).filter(NetworkORM.id == network_id).first()
        assert row is not None
        assert row.name == "Persisted Network"
        assert db.query(NodeORM).filter(NodeORM.network_id == row.id).count() == 2
    finally:
        db.close()
        independent_engine.dispose()

    # Dispose the app engine to make sure the route reads from the database again.
    from app.core.database import engine

    engine.dispose()
    fetched = client.get(f"/api/network/{network_id}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["id"] == network_id
    assert len(fetched.json()["nodes"]) == 2

    deleted = client.delete(f"/api/network/{network_id}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/api/network/{network_id}", headers=headers).status_code == 404


def test_dashboard_network_and_analysis_flow(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    dashboard = client.get("/api/dashboard", headers=headers)
    assert dashboard.status_code == 200
    assert "total_assets" in dashboard.json()
    assert "overall_risk_score" in dashboard.json()

    network = client.get("/api/network", headers=headers).json()
    assert len(network["nodes"]) > 0
    assert len(network["edges"]) > 0

    metrics = client.get(f"/api/network/{network['id']}/metrics", headers=headers)
    assert metrics.status_code == 200
    assert "degree_centrality" in metrics.json()

    centrality = client.post("/api/analysis/centrality", params={"network_id": network["id"]}, headers=headers)
    assert centrality.status_code == 200

    nodes = network["nodes"]
    path = client.post(
        "/api/analysis/attack-path",
        params={"network_id": network["id"]},
        json={"entry_node_id": nodes[0]["id"], "target_node_id": nodes[-1]["id"], "max_paths": 3},
        headers=headers,
    )
    assert path.status_code == 200
    assert "paths" in path.json()

    risk = client.post(
        "/api/analysis/risk",
        params={"network_id": network["id"]},
        json={"node_id": nodes[0]["id"]},
        headers=headers,
    )
    assert risk.status_code == 200
    assert "risk_score" in risk.json()

    resilience = client.get("/api/analysis/resilience", params={"network_id": network["id"]}, headers=headers)
    assert resilience.status_code == 200
    assert "bridges" in resilience.json()

    simulation = client.post(
        "/api/simulation/apply-control",
        params={"network_id": network["id"]},
        json={"control_type": "strengthen_config", "target_node_id": nodes[0]["id"]},
        headers=headers,
    )
    assert simulation.status_code == 200
    simulated_id = simulation.json()["id"]
    assert simulated_id != network["id"]
    assert client.get(f"/api/network/{simulated_id}", headers=headers).status_code == 200

    compare = client.post(
        "/api/simulation/compare",
        json={
            "original_network_id": network["id"],
            "controls": [{"control_type": "strengthen_config", "target_node_id": nodes[0]["id"]}],
        },
        headers=headers,
    )
    assert compare.status_code == 200
    assert "before" in compare.json() and "after" in compare.json()


def test_risk_history_snapshots_are_genuine(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    history = client.get("/api/network/demo/history", headers=headers)
    assert history.status_code == 200
    assert history.json()["snapshots"] == []

    dashboard = client.get("/api/dashboard", headers=headers)
    assert dashboard.status_code == 200
    stats = dashboard.json()

    history = client.get("/api/network/demo/history", headers=headers)
    assert history.status_code == 200
    snapshots = history.json()["snapshots"]
    assert len(snapshots) == 1
    point = snapshots[0]
    assert point["overall_risk_score"] == pytest.approx(stats["overall_risk_score"])
    assert point["network_security_health"] == pytest.approx(stats["network_security_health"])
    assert point["critical_risk_assets"] == stats["critical_risk_assets"]
    assert point["high_risk_assets"] == stats["high_risk_assets"]
    assert point["total_assets"] == stats["total_assets"]
    assert point["total_connections"] == stats["total_connections"]
    assert point["timestamp"] > 0

    # A repeated dashboard read within the interval with unchanged values does
    # not create duplicate snapshots.
    again = client.get("/api/dashboard", headers=headers)
    assert again.status_code == 200
    history = client.get("/api/network/demo/history", headers=headers)
    assert len(history.json()["snapshots"]) == 1
    assert history.json()["snapshots"][0]["timestamp"] >= point["timestamp"]

    # Only snapshots for the requested network are returned.
    assert client.get("/api/network/unknown-id/history", headers=headers).status_code == 404


def test_simulation_compare_includes_per_node_changes(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    network = client.get("/api/network", headers=headers).json()
    target = max(network["nodes"], key=lambda n: n["risk_score"])
    compare = client.post(
        "/api/simulation/compare",
        headers=headers,
        json={
            "original_network_id": network["id"],
            "controls": [{"control_type": "isolate_node", "target_node_id": target["id"]}],
        },
    )
    assert compare.status_code == 200, compare.text
    body = compare.json()
    assert "node_changes" in body
    assert len(body["node_changes"]) == len(network["nodes"])
    change = next(item for item in body["node_changes"] if item["id"] == target["id"])
    assert change["before_risk_score"] == pytest.approx(target["risk_score"], abs=0.05)
    assert change["delta"] == pytest.approx(change["after_risk_score"] - change["before_risk_score"], abs=0.02)
    assert change["delta"] < 0
    assert body["improvement"]["edges_removed"] > 0


def test_ai_explain_and_report_generation(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    explain = client.post(
        "/api/ai/explain",
        json={"query": "Why is the network at risk?", "network_id": "demo"},
        headers=headers,
    )
    assert explain.status_code == 200
    assert len(explain.json()["explanation"]) > 0

    report = client.post(
        "/api/reports/generate",
        params={"network_id": "demo"},
        headers=headers,
    )
    assert report.status_code == 200
    assert "Netrix AI Security Assessment Report" in report.json()["report"]


def test_ai_settings_analyst_can_save_viewer_cannot(client):
    admin_token = create_admin_and_login(client)
    analyst_token, analyst = register_and_login(client, email="analyst@example.com")
    assert analyst["role"] == "analyst"

    # Analysts can read and save AI settings, including a Gemini key.
    analyst_get = client.get("/api/settings/ai", headers=auth_headers(analyst_token))
    assert analyst_get.status_code == 200
    analyst_put = client.put(
        "/api/settings/ai",
        json={"provider": "gemini", "gemini_api_key": "test-key", "gemini_model": "gemini-2.5-flash"},
        headers=auth_headers(analyst_token),
    )
    assert analyst_put.status_code == 200, analyst_put.text

    # An admin can demote the analyst to viewer. Viewers can read settings but cannot save.
    users = client.get("/api/auth/users", headers=auth_headers(admin_token)).json()
    analyst_id = next(u["id"] for u in users if u["email"] == "analyst@example.com")
    demote = client.patch(
        f"/api/auth/users/{analyst_id}/role",
        params={"role": "viewer"},
        headers=auth_headers(admin_token),
    )
    assert demote.status_code == 200, demote.text

    viewer_get = client.get("/api/settings/ai", headers=auth_headers(analyst_token))
    viewer_put = client.put(
        "/api/settings/ai",
        json={"provider": "mock"},
        headers=auth_headers(analyst_token),
    )
    assert viewer_get.status_code == 200
    assert viewer_put.status_code == 403

    admin_get = client.get("/api/settings/ai", headers=auth_headers(admin_token))
    assert admin_get.status_code == 200


def test_ai_settings_persist_and_drive_provider(client):
    token = create_admin_and_login(client)
    headers = auth_headers(token)
    secret_key = "gemini-secret-key-123456"

    response = client.put(
        "/api/settings/ai",
        json={
            "provider": "gemini",
            "gemini_api_key": secret_key,
            "gemini_model": "gemini-2.0-flash",
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["provider"] == "gemini"
    assert body["gemini_api_key_set"] is True
    assert "gemini_api_key" not in body
    assert secret_key not in response.text

    fetched = client.get("/api/settings/ai", headers=headers)
    assert fetched.status_code == 200
    assert "gemini_api_key" not in fetched.json()
    assert secret_key not in fetched.text
    assert fetched.json()["gemini_model"] == "gemini-2.0-flash"

    from app.core.database import SessionLocal

    db = SessionLocal()
    try:
        row = db.query(AppSetting).filter(AppSetting.key == "ai").first()
        assert row is not None
        assert row.value["provider"] == "gemini"
        assert row.value["gemini_api_key"] == secret_key

        config = get_ai_config(db)
        provider = get_ai_provider(config)
        assert isinstance(provider, GeminiAIProvider)
        assert provider.api_key == secret_key
        assert provider.model_name == "gemini-2.0-flash"
    finally:
        db.close()

    # Empty key keeps the stored key; switching provider really changes the provider.
    update = client.put(
        "/api/settings/ai",
        json={"provider": "ollama", "gemini_api_key": "", "ollama_model": "llama3.1"},
        headers=headers,
    )
    assert update.status_code == 200
    assert update.json()["provider"] == "ollama"
    assert update.json()["gemini_api_key_set"] is True

    db = SessionLocal()
    try:
        config = get_ai_config(db)
        provider = get_ai_provider(config)
        assert isinstance(provider, OllamaAIProvider)
        assert provider.model == "llama3.1"
    finally:
        db.close()

    back_to_mock = client.put("/api/settings/ai", json={"provider": "mock"}, headers=headers)
    assert back_to_mock.status_code == 200
    db = SessionLocal()
    try:
        assert isinstance(get_ai_provider(get_ai_config(db)), MockAIProvider)
    finally:
        db.close()

    # AI endpoint still works after settings changes.
    explain = client.post(
        "/api/ai/explain",
        json={"query": "Why is the network at risk?", "network_id": "demo"},
        headers=headers,
    )
    assert explain.status_code == 200


def test_production_requires_strong_secret_key():
    with pytest.raises(Exception):
        Settings(environment="production", secret_key="change-me-in-production-use-strong-random-key")
    with pytest.raises(Exception):
        Settings(environment="production", secret_key="too-short")
    ok = Settings(environment="production", secret_key="x" * 40)
    assert len(ok.secret_key) == 40
    assert get_settings() is not None


def _weighted_test_network():
    from app.models.network import Edge, Network, Node, NodeType

    nodes = [
        Node(id=name, name=name, node_type=NodeType.SERVER)
        for name in ("entry", "hop1", "hop2", "target", "island")
    ]
    edges = [
        Edge(id="e1", source_id="entry", target_id="hop1", weight=1.0),
        Edge(id="e2", source_id="hop1", target_id="hop2", weight=1.0),
        Edge(id="e3", source_id="hop2", target_id="target", weight=1.0),
        Edge(id="e4", source_id="entry", target_id="target", weight=8.0),
    ]
    return Network(id="weighted", name="Weighted", nodes=nodes, edges=edges)


def test_attack_paths_dijkstra_picks_cheaper_longer_path(monkeypatch):
    import networkx as nx

    from app.models.network import AttackPathRequest
    from app.services.graph_engine import GraphEngine

    dijkstra_calls = []
    original_dijkstra_path = nx.dijkstra_path

    def spy_dijkstra_path(*args, **kwargs):
        dijkstra_calls.append(kwargs)
        return original_dijkstra_path(*args, **kwargs)

    monkeypatch.setattr(nx, "dijkstra_path", spy_dijkstra_path)

    engine = GraphEngine()
    engine.build_graph(_weighted_test_network())
    response = engine.find_attack_paths(
        AttackPathRequest(entry_node_id="entry", target_node_id="target", max_paths=3)
    )

    assert dijkstra_calls, "dijkstra_path must run for attack path analysis"
    assert response.total_paths_found == len(response.paths) == 2

    shortest = response.paths[0]
    assert [node["id"] for node in shortest["nodes"]] == ["entry", "hop1", "hop2", "target"]
    assert shortest["length"] == 3
    assert shortest["cost"] == pytest.approx(3.0)
    assert shortest["path_type"] == "weighted_shortest"
    assert shortest["label"] == "Weighted shortest path"
    assert [edge["weight"] for edge in shortest["edges"]] == [1.0, 1.0, 1.0]
    assert [edge["cumulative_cost"] for edge in shortest["edges"]] == [1.0, 2.0, 3.0]

    direct = response.paths[1]
    assert [node["id"] for node in direct["nodes"]] == ["entry", "target"]
    assert direct["length"] == 1
    assert direct["cost"] == pytest.approx(8.0)
    assert direct["path_type"] == "alternative"
    assert direct["label"] == "Alternative path"
    assert direct["edges"][0]["weight"] == 8.0
    assert direct["edges"][0]["cumulative_cost"] == 8.0

    only_one = engine.find_attack_paths(
        AttackPathRequest(entry_node_id="entry", target_node_id="target", max_paths=1)
    )
    assert len(only_one.paths) == 1
    assert only_one.paths[0]["path_type"] == "weighted_shortest"


def test_attack_paths_missing_and_invalid_weights_default_to_one():
    from app.models.network import AttackPathRequest, Edge, Network, Node, NodeType
    from app.services.graph_engine import GraphEngine

    nodes = [Node(id=name, name=name, node_type=NodeType.SERVER) for name in ("a", "b", "c")]
    edges = [
        Edge(id="e1", source_id="a", target_id="b"),
        Edge(id="e2", source_id="b", target_id="c", weight=2.0),
    ]
    engine = GraphEngine()
    engine.build_graph(Network(id="defaults", name="Defaults", nodes=nodes, edges=edges))

    assert engine.graph["a"]["b"]["weight"] == 1.0
    response = engine.find_attack_paths(
        AttackPathRequest(entry_node_id="a", target_node_id="c", max_paths=2)
    )
    shortest = response.paths[0]
    assert shortest["cost"] == pytest.approx(3.0)
    assert [edge["weight"] for edge in shortest["edges"]] == [1.0, 2.0]
    assert [edge["cumulative_cost"] for edge in shortest["edges"]] == [1.0, 3.0]

    # Bad values on the graph are also treated as 1.0.
    engine.graph["a"]["b"]["weight"] = None
    engine.graph["b"]["c"]["weight"] = -5
    response = engine.find_attack_paths(
        AttackPathRequest(entry_node_id="a", target_node_id="c", max_paths=2)
    )
    assert response.paths[0]["cost"] == pytest.approx(2.0)
    assert [edge["weight"] for edge in response.paths[0]["edges"]] == [1.0, 1.0]


def test_attack_paths_disconnected_and_unknown_nodes():
    from app.models.network import AttackPathRequest
    from app.services.graph_engine import GraphEngine

    engine = GraphEngine()
    engine.build_graph(_weighted_test_network())

    disconnected = engine.find_attack_paths(
        AttackPathRequest(entry_node_id="entry", target_node_id="island", max_paths=3)
    )
    assert disconnected.paths == []
    assert disconnected.total_paths_found == 0
    assert disconnected.assumptions
    assert "No path exists" in disconnected.defensive_recommendations[0]

    missing = engine.find_attack_paths(
        AttackPathRequest(entry_node_id="entry", target_node_id="missing", max_paths=3)
    )
    assert missing.paths == []
    assert missing.total_paths_found == 0
    assert "not found" in missing.defensive_recommendations[0]


def test_rate_limiting_on_login(client):
    """Rate limiting: /api/auth/login returns 429 after exceeding attempts."""
    # First 5 login attempts should succeed (or fail with 401, not 429)
    for i in range(5):
        resp = client.post(
            "/api/auth/login",
            data={"username": "nonexistent@example.com", "password": "wrongpass"},
        )
        assert resp.status_code != 429, f"Attempt {i+1} should not be rate-limited yet"

    # 6th attempt should be rate-limited
    resp = client.post(
        "/api/auth/login",
        data={"username": "nonexistent@example.com", "password": "wrongpass"},
    )
    assert resp.status_code == 429, f"Expected 429, got {resp.status_code}"
    body = resp.json()
    assert "retry_after_seconds" in body
    assert resp.headers.get("retry-after") is not None


def test_rate_limiting_on_ai_explain(client):
    """Rate limiting: /api/ai/explain returns 429 after exceeding attempts."""
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    # First 30 requests should not be rate-limited
    for i in range(30):
        resp = client.post(
            "/api/ai/explain",
            json={"query": "hello", "network_id": "demo"},
            headers=headers,
        )
        assert resp.status_code != 429, f"Attempt {i+1} should not be rate-limited yet"

    # 31st should be rate-limited
    resp = client.post(
        "/api/ai/explain",
        json={"query": "hello", "network_id": "demo"},
        headers=headers,
    )
    assert resp.status_code == 429, f"Expected 429, got {resp.status_code}"


def test_rate_limiting_on_reports_generate(client):
    """Rate limiting: /api/reports/generate returns 429 after exceeding attempts."""
    token = create_admin_and_login(client)
    headers = auth_headers(token)

    # First 10 requests should not be rate-limited
    for i in range(10):
        resp = client.post(
            "/api/reports/generate",
            params={"network_id": "demo"},
            headers=headers,
        )
        assert resp.status_code != 429, f"Attempt {i+1} should not be rate-limited yet"

    # 11th should be rate-limited
    resp = client.post(
        "/api/reports/generate",
        params={"network_id": "demo"},
        headers=headers,
    )
    assert resp.status_code == 429, f"Expected 429, got {resp.status_code}"


def test_secret_key_production_requires_strong_key():
    """SECRET_KEY must be strong in production; weak defaults must be rejected."""
    from app.core.config import Settings

    # Production with weak key should raise
    with pytest.raises(ValueError):
        Settings(secret_key="change-me-in-production-use-strong-random-key", environment="production")

    # Production with missing key should raise
    with pytest.raises(ValueError):
        Settings(secret_key=None, environment="production")

    # Production with strong key should pass
    strong = Settings(secret_key="a" * 64, environment="production")
    assert strong.secret_key == "a" * 64

    # Development with missing key should auto-generate
    dev = Settings(secret_key=None, environment="development")
    assert dev.secret_key is not None
    assert len(dev.secret_key) >= 32
