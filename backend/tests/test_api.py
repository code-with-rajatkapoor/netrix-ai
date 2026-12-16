import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "Netrix AI Backend"


def test_auth_create_admin():
    response = client.post("/api/auth/create-admin", json={
        "email": "test@admin.com",
        "password": "admin123",
        "full_name": "Test Admin"
    })
    # Might fail if admin already exists, which is fine
    assert response.status_code in [201, 403]


def test_auth_login():
    # First create admin if not exists
    client.post("/api/auth/create-admin", json={
        "email": "test@admin.com",
        "password": "admin123",
        "full_name": "Test Admin"
    })
    
    response = client.post("/api/auth/login", data={
        "username": "test@admin.com",
        "password": "admin123"
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    return data["access_token"]


def test_auth_me():
    token = test_auth_login()
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "test@admin.com"
    assert data["role"] == "admin"


def test_dashboard():
    token = test_auth_login()
    response = client.get("/api/dashboard", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    data = response.json()
    assert "total_assets" in data
    assert "overall_risk_score" in data


def test_network():
    token = test_auth_login()
    response = client.get("/api/network", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    data = response.json()
    assert "nodes" in data
    assert "edges" in data
    assert len(data["nodes"]) > 0


def test_attack_path():
    token = test_auth_login()
    # First get network to find node IDs
    network = client.get("/api/network", headers={"Authorization": f"Bearer {token}"}).json()
    nodes = network["nodes"]
    if len(nodes) >= 2:
        entry = nodes[0]["id"]
        target = nodes[-1]["id"]
        response = client.post("/api/analysis/attack-path", 
            json={"entry_node_id": entry, "target_node_id": target, "max_paths": 3},
            headers={"Authorization": f"Bearer {token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert "paths" in data


def test_ai_explain():
    token = test_auth_login()
    response = client.post("/api/ai/explain",
        json={"query": "Why is the network at risk?", "network_id": "demo"},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    data = response.json()
    assert "explanation" in data
    assert len(data["explanation"]) > 0


def test_report_generation():
    token = test_auth_login()
    response = client.post("/api/reports/generate",
        json={"network_id": "demo"},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    data = response.json()
    assert "report" in data
    assert "Netrix AI Security Assessment Report" in data["report"]