import logging
import time
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.models.database import Network as NetworkORM
from app.models.database import User
from app.models.network import (
    AIExplainRequest,
    AIExplainResponse,
    AttackPathRequest,
    AttackPathResponse,
    CentralityMetrics,
    DashboardStats,
    Edge,
    Network,
    NetworkCreate,
    Node,
    RiskHistoryResponse,
    RiskScoreRequest,
    RiskScoreResponse,
    SimulationCompareRequest,
    SimulationCompareResponse,
    SimulationControl,
)
from app.services.ai_engine import get_ai_provider
from app.services.graph_engine import GraphEngine
from app.services.network_store import (
    delete_network_row,
    ensure_demo_network,
    get_risk_history,
    record_risk_snapshot,
    resolve_network,
    save_network,
)
from app.services.settings_store import get_ai_config

logger = logging.getLogger(__name__)
settings = get_settings()

public_router = APIRouter()
router = APIRouter(dependencies=[Depends(get_current_user)])


def get_graph_engine(network_id: str) -> GraphEngine:
    """Create a graph engine for a network."""
    return GraphEngine(
        max_nodes=settings.max_nodes,
        max_edges=settings.max_edges,
    )


def _load_network(db: Session, network_id: Optional[str]) -> Network:
    network = resolve_network(db, network_id)
    if network is None:
        raise HTTPException(status_code=404, detail="Network not found")
    return network


@public_router.get("/health")
async def health_check(db: Session = Depends(get_db)):
    return {
        "status": "healthy",
        "service": "Netrix AI Backend",
        "version": settings.app_version,
        "networks_loaded": db.query(NetworkORM).count(),
    }


@router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard(network_id: Optional[str] = None, db: Session = Depends(get_db)):
    """Get dashboard statistics for a network."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)
    network_with_risk = engine.update_node_centrality(network_with_risk, centrality)
    save_network(db, network_with_risk)

    stats = engine.calculate_dashboard_stats(network_with_risk, centrality)
    record_risk_snapshot(db, network_with_risk, stats)
    return stats


@router.get("/network/{network_id}/history", response_model=RiskHistoryResponse)
async def get_network_history(network_id: str, limit: int = 100, db: Session = Depends(get_db)):
    """Get stored risk snapshots for a network, oldest first."""
    network = _load_network(db, network_id)
    snapshots = get_risk_history(db, network.id, limit=max(1, min(limit, 200)))
    return RiskHistoryResponse(network_id=network.id, snapshots=snapshots)


@router.get("/network")
async def get_network(network_id: Optional[str] = None, db: Session = Depends(get_db)):
    """Get full network data."""
    return _load_network(db, network_id)


@router.post("/network/load-demo", response_model=Network)
async def load_demo_network(db: Session = Depends(get_db)):
    """Load the stable synthetic demo network."""
    network = ensure_demo_network(db)

    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)
    network_with_risk = engine.update_node_centrality(network_with_risk, centrality)
    save_network(db, network_with_risk)
    return network_with_risk


@router.get("/network/{network_id}/metrics", response_model=CentralityMetrics)
async def get_network_metrics(network_id: str, db: Session = Depends(get_db)):
    """Get centrality metrics for a network."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    return engine.calculate_centrality()


@router.post("/analysis/centrality", response_model=CentralityMetrics)
async def calculate_centrality(network_id: str, db: Session = Depends(get_db)):
    """Calculate and return centrality metrics."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()

    updated_network = engine.update_node_centrality(network, centrality)
    save_network(db, updated_network)

    return centrality


@router.post("/analysis/attack-path", response_model=AttackPathResponse)
async def analyze_attack_path(
    request: AttackPathRequest,
    network_id: str = "demo",
    db: Session = Depends(get_db),
):
    """Analyze potential attack paths between nodes."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)

    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)
    save_network(db, network_with_risk)

    return engine.find_attack_paths(request)


@router.get("/analysis/resilience")
async def analyze_resilience(network_id: str = "demo", db: Session = Depends(get_db)):
    """Analyze network resilience - bridges, articulation points, components."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)

    results = engine.analyze_resilience()

    node_map = {n.id: n.name for n in network.nodes}

    if "articulation_points" in results:
        results["articulation_points"] = [
            {"node_id": nid, "name": node_map.get(nid, nid)}
            for nid in results["articulation_points"]
        ]

    if "single_points_of_failure" in results:
        results["single_points_of_failure"] = [
            {
                "node_id": spof["node_id"],
                "name": node_map.get(spof["node_id"], spof["node_id"]),
                "components_created": spof["components_created"],
            }
            for spof in results["single_points_of_failure"]
        ]

    if "bridges" in results:
        results["bridges"] = [
            {
                "source_id": u,
                "target_id": v,
                "source_name": node_map.get(u, u),
                "target_name": node_map.get(v, v),
            }
            for u, v in results["bridges"]
        ]

    return results


@router.post("/analysis/risk", response_model=RiskScoreResponse)
async def calculate_risk(
    request: RiskScoreRequest,
    network_id: str = "demo",
    db: Session = Depends(get_db),
):
    """Calculate risk score for a specific node."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)

    centrality = engine.calculate_centrality()

    node = next((n for n in network.nodes if n.id == request.node_id), None)
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")

    risk_score, risk_category, components = engine.calculate_risk_score(
        node, centrality, request.custom_weights
    )

    explanation = (
        f"Risk Score: {risk_score:.1f}/100 ({risk_category.value.upper()})\n\n"
        f"Components:\n"
        f"- Vulnerability: {components['vulnerability']:.1f} (weight: 30%)\n"
        f"- Criticality: {components['criticality']:.1f} (weight: 25%)\n"
        f"- Accessibility: {components['accessibility']:.1f} (weight: 20%)\n"
        f"- Privilege Exposure: {components['privilege']:.1f} (weight: 15%)\n"
        f"- Impact: {components['impact']:.1f} (weight: 10%)\n\n"
        f"Node: {node.name} ({node.node_type.value})\n"
        f"Centrality - Degree: {centrality.degree_centrality.get(node.id, 0):.3f}, "
        f"Betweenness: {centrality.betweenness_centrality.get(node.id, 0):.3f}, "
        f"Closeness: {centrality.closeness_centrality.get(node.id, 0):.3f}"
    )

    return RiskScoreResponse(
        node_id=request.node_id,
        risk_score=risk_score,
        risk_category=risk_category,
        components=components,
        explanation=explanation,
    )


@router.post("/simulation/apply-control", response_model=Network)
async def apply_simulation_control(
    control: SimulationControl,
    network_id: str = "demo",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Apply a simulated defensive control and store the result as a new version."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)

    modified_network = engine.simulate_control(network, control)

    engine.build_graph(modified_network)
    centrality = engine.calculate_centrality()
    modified_with_risk = engine.update_all_risk_scores(modified_network, centrality)
    modified_with_risk = engine.update_node_centrality(modified_with_risk, centrality)

    # Create a new independent version with fresh node/edge ids.
    version = modified_with_risk.model_copy(deep=True)
    id_map = {n.id: str(uuid.uuid4()) for n in version.nodes}
    for node in version.nodes:
        node.id = id_map[node.id]
        node.connected_node_ids = [
            id_map.get(cid, cid) for cid in node.connected_node_ids
        ]
    for edge in version.edges:
        edge.id = str(uuid.uuid4())
        edge.source_id = id_map.get(edge.source_id, edge.source_id)
        edge.target_id = id_map.get(edge.target_id, edge.target_id)

    version.id = str(uuid.uuid4())
    version.name = f"{version.name} (Simulated)"
    version.is_demo = False
    version.created_at = time.time()
    version.updated_at = time.time()

    save_network(db, version, owner_id=str(current_user.id))
    return version


@router.post("/simulation/compare", response_model=SimulationCompareResponse)
async def compare_simulation(
    request: SimulationCompareRequest,
    db: Session = Depends(get_db),
):
    """Compare original network with simulated controls applied."""
    original = resolve_network(db, request.original_network_id)
    if original is None:
        raise HTTPException(status_code=404, detail="Original network not found")

    engine = get_graph_engine(original.id)
    engine.build_graph(original)

    modified = original
    for control in request.controls:
        modified = engine.simulate_control(modified, control)

    return engine.compare_networks(original, modified)


@router.post("/ai/explain", response_model=AIExplainResponse)
async def ai_explain(request: AIExplainRequest, db: Session = Depends(get_db)):
    """Get AI explanation for analysis results."""
    provider = get_ai_provider(get_ai_config(db))

    if request.network_id:
        network = resolve_network(db, request.network_id)
        if network is not None:
            engine = get_graph_engine(network.id)
            engine.build_graph(network)
            centrality = engine.calculate_centrality()
            network_with_risk = engine.update_all_risk_scores(network, centrality)

            enriched_context = dict(request.context)
            enriched_context.update({
                "network_name": network.name,
                "total_nodes": len(network.nodes),
                "total_edges": len(network.edges),
                "nodes_summary": [
                    {
                        "id": n.id,
                        "name": n.name,
                        "type": n.node_type.value,
                        "risk_score": n.risk_score,
                        "risk_category": n.risk_category.value,
                        "degree_centrality": centrality.degree_centrality.get(n.id, 0),
                        "betweenness_centrality": centrality.betweenness_centrality.get(n.id, 0),
                        "closeness_centrality": centrality.closeness_centrality.get(n.id, 0),
                        "vulnerability_severity": n.vulnerability_severity,
                        "criticality": n.criticality,
                        "connections": len(n.connected_node_ids),
                    }
                    for n in network_with_risk.nodes
                ],
            })
            request.context = enriched_context

    response = await provider.explain(request)
    return response


@router.post("/reports/generate")
async def generate_report(network_id: str = "demo", db: Session = Depends(get_db)):
    """Generate a professional security assessment report."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)
    network_with_risk = engine.update_node_centrality(network_with_risk, centrality)
    save_network(db, network_with_risk)

    critical_nodes = [n for n in network_with_risk.nodes if n.risk_category.value == "critical"]
    high_nodes = [n for n in network_with_risk.nodes if n.risk_category.value == "high"]

    analysis = {
        "overall_risk_score": sum(n.risk_score for n in network_with_risk.nodes) / max(len(network_with_risk.nodes), 1),
        "critical_nodes": [{"name": n.name, "risk_score": n.risk_score, "type": n.node_type.value} for n in critical_nodes],
        "high_risk_nodes": [{"name": n.name, "risk_score": n.risk_score, "type": n.node_type.value} for n in high_nodes],
        "findings": [
            f"{len(critical_nodes)} critical-risk assets identified",
            f"{len(high_nodes)} high-risk assets identified",
            f"Network has {len(network.edges)} connections across {len(network.nodes)} assets",
        ],
        "recommendations": [
            "Prioritize patching critical-risk assets",
            "Implement network segmentation to reduce attack surface",
            "Apply principle of least privilege to service accounts",
            "Deploy continuous monitoring on high-value targets",
        ],
    }

    provider = get_ai_provider(get_ai_config(db))
    report = await provider.generate_report(network, analysis)

    return {"report": report, "network_id": network_id, "generated_at": time.time()}


# Network CRUD
@router.post("/network", response_model=Network, status_code=status.HTTP_201_CREATED)
async def create_network(
    network: NetworkCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nodes = [
        n if isinstance(n, Node) else Node(**n.model_dump())
        for n in network.nodes
    ]
    edges = [
        e if isinstance(e, Edge) else Edge(**e.model_dump())
        for e in network.edges
    ]
    now = time.time()
    new_network = Network(
        id=str(uuid.uuid4()),
        name=network.name,
        description=network.description,
        nodes=nodes,
        edges=edges,
        created_at=now,
        updated_at=now,
    )
    save_network(db, new_network, owner_id=str(current_user.id))
    return new_network


@router.get("/network/{network_id}", response_model=Network)
async def get_network_by_id(network_id: str, db: Session = Depends(get_db)):
    return _load_network(db, network_id)


@router.delete("/network/{network_id}")
async def delete_network(network_id: str, db: Session = Depends(get_db)):
    if not delete_network_row(db, network_id):
        raise HTTPException(status_code=404, detail="Network not found")
    return {"message": "Network deleted"}
