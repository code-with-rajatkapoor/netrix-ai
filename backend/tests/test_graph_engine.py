"""Unit tests for Dijkstra-based shortest path calculation in GraphEngine.

These tests verify that the attack path analysis uses genuine Dijkstra-based
weighted shortest paths (NetworkX shortest_simple_paths), not the previous
all_simple_paths enumeration.
"""

import networkx as nx
import pytest

from app.services.graph_engine import GraphEngine
from app.models.network import Node, Edge, Network, NodeType, ConnectionType


def make_test_network() -> Network:
    """Build a known graph where shortest path is unambiguous.

    Graph structure:
        A --(1.0)--> B --(1.0)--> C
        A --(5.0)--> C

    Shortest path A->C should be A->B->C (cost 2.0), not A->C (cost 5.0).
    """
    nodes = [
        Node(id="n1", name="A", node_type=NodeType.WORKSTATION),
        Node(id="n2", name="B", node_type=NodeType.SERVER),
        Node(id="n3", name="C", node_type=NodeType.DATABASE),
    ]
    edges = [
        Edge(id="e1", source_id="n1", target_id="n2", connection_type=ConnectionType.NETWORK, weight=1.0),
        Edge(id="e2", source_id="n2", target_id="n3", connection_type=ConnectionType.NETWORK, weight=1.0),
        Edge(id="e3", source_id="n1", target_id="n3", connection_type=ConnectionType.NETWORK, weight=5.0),
    ]
    return Network(id="test-net", name="Test Network", nodes=nodes, edges=edges)


def test_dijkstra_selects_lowest_weight_path():
    """Dijkstra must select the lowest-weight path, not just any path."""
    network = make_test_network()
    engine = GraphEngine()
    engine.build_graph(network)

    # Find shortest path from n1 to n3
    undirected = engine.graph.to_undirected()
    paths = list(nx.shortest_simple_paths(undirected, "n1", "n3", weight="weight"))

    assert len(paths) >= 1
    # First path should be the shortest: n1->n2->n3 with cost 2.0
    shortest = paths[0]
    assert shortest == ["n1", "n2", "n3"], f"Expected [n1, n2, n3], got {shortest}"

    # Verify cost of shortest path
    cost = 0.0
    for i in range(len(shortest) - 1):
        u, v = shortest[i], shortest[i + 1]
        edge_data = engine.graph.get_edge_data(u, v) or engine.graph.get_edge_data(v, u)
        cost += edge_data.get("weight", 1.0)
    assert cost == 2.0, f"Expected cost 2.0, got {cost}"

    # Second path should be n1->n3 with cost 5.0
    assert len(paths) >= 2
    assert paths[1] == ["n1", "n3"], f"Expected [n1, n3], got {paths[1]}"


def test_find_attack_paths_uses_dijkstra():
    """GraphEngine.find_attack_paths must return paths ordered by Dijkstra cost."""
    network = make_test_network()
    engine = GraphEngine()
    engine.build_graph(network)

    from app.models.network import AttackPathRequest
    request = AttackPathRequest(entry_node_id="n1", target_node_id="n3", max_paths=5)
    response = engine.find_attack_paths(request)

    assert len(response.paths) >= 1
    # First path must be n1->n2->n3 (cost 2.0), not n1->n3 (cost 5.0)
    first_path = response.paths[0]
    path_names = [n["id"] for n in first_path["nodes"]]
    assert path_names == ["n1", "n2", "n3"], f"Expected [n1, n2, n3], got {path_names}"
    assert first_path["cost"] == 2.0, f"Expected cost 2.0, got {first_path['cost']}"

    # Second path must be n1->n3
    assert len(response.paths) >= 2
    second_path = response.paths[1]
    path_names_2 = [n["id"] for n in second_path["nodes"]]
    assert path_names_2 == ["n1", "n3"], f"Expected [n1, n3], got {path_names_2}"
    assert second_path["cost"] == 5.0, f"Expected cost 5.0, got {second_path['cost']}"


def test_dijkstra_handles_disconnected_nodes():
    """Dijkstra must return empty paths when no path exists."""
    network = Network(
        id="test-net-2",
        name="Disconnected Network",
        nodes=[
            Node(id="n1", name="A", node_type=NodeType.WORKSTATION),
            Node(id="n2", name="B", node_type=NodeType.SERVER),
        ],
        edges=[],
    )
    engine = GraphEngine()
    engine.build_graph(network)

    from app.models.network import AttackPathRequest
    request = AttackPathRequest(entry_node_id="n1", target_node_id="n2", max_paths=5)
    response = engine.find_attack_paths(request)

    assert response.paths == []
    assert response.total_paths_found == 0


def test_edge_weights_affect_path_selection():
    """Changing edge weights must change which path is selected as shortest."""
    network = make_test_network()
    engine = GraphEngine()
    engine.build_graph(network)

    # Change weight of n1->n2 from 1.0 to 10.0, making n1->n3 (cost 5.0) the shortest
    engine.graph["n1"]["n2"]["weight"] = 10.0

    from app.models.network import AttackPathRequest
    request = AttackPathRequest(entry_node_id="n1", target_node_id="n3", max_paths=5)
    response = engine.find_attack_paths(request)

    assert len(response.paths) >= 1
    # Now n1->n3 should be first (cost 5.0 < cost 11.0)
    first_path = response.paths[0]
    path_names = [n["id"] for n in first_path["nodes"]]
    assert path_names == ["n1", "n3"], f"Expected [n1, n3] after weight change, got {path_names}"
    assert first_path["cost"] == 5.0, f"Expected cost 5.0, got {first_path['cost']}"


def test_api_attack_path_returns_dijkstra_paths(client):
    """Integration test: API /api/analysis/attack-path returns Dijkstra-ordered paths."""
    from app.core.database import SessionLocal
    from app.models.database import User, UserRole
    from app.core.auth import get_password_hash

    # Create an admin user directly in the database
    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == "dijkstra-test@example.com").first()
        if not existing:
            admin = User(
                email="dijkstra-test@example.com",
                hashed_password=get_password_hash("adminpass123"),
                full_name="Dijkstra Test Admin",
                role=UserRole.ADMIN,
                is_active=True,
            )
            db.add(admin)
            db.commit()
    finally:
        db.close()

    # Login
    login = client.post(
        "/api/auth/login",
        data={"username": "dijkstra-test@example.com", "password": "adminpass123"},
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Load demo network
    resp = client.post("/api/network/load-demo", headers=headers)
    assert resp.status_code == 200
    network_id = resp.json()["id"]
    nodes = resp.json()["nodes"]

    entry_id = nodes[0]["id"]
    target_id = nodes[-1]["id"]

    resp = client.post(
        f"/api/analysis/attack-path?network_id={network_id}",
        json={"entry_node_id": entry_id, "target_node_id": target_id, "max_paths": 3},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "paths" in data
    assert data["total_paths_found"] >= 1

    # Verify paths are ordered by cost (ascending)
    costs = [p["cost"] for p in data["paths"]]
    assert costs == sorted(costs), f"Paths not sorted by cost: {costs}"

    # Verify each path's cost matches sum of edge weights
    for path in data["paths"]:
        computed_cost = sum(e["weight"] for e in path["edges"])
        assert abs(computed_cost - path["cost"]) < 0.001, (
            f"Path cost mismatch: {computed_cost} != {path['cost']}"
        )
