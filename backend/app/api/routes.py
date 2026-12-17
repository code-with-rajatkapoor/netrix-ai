from fastapi import APIRouter, HTTPException, Depends, status
from typing import Dict, List, Optional, Any
import logging
import time

from app.models.network import (
    Network, NetworkCreate, Node, NodeCreate, Edge, EdgeCreate,
    CentralityMetrics, AttackPathRequest, AttackPathResponse,
    RiskScoreRequest, RiskScoreResponse,
    SimulationControl, SimulationCompareRequest, SimulationCompareResponse,
    AIExplainRequest, AIExplainResponse,
    DashboardStats,
)
from app.services.graph_engine import GraphEngine, create_demo_network
from app.services.ai_engine import get_ai_provider
from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

router = APIRouter()

# In-memory storage for hackathon demo
networks_db: Dict[str, Network] = {}
graph_engines: Dict[str, GraphEngine] = {}


def get_graph_engine(network_id: str) -> GraphEngine:
    """Get or create graph engine for a network."""
    if network_id not in graph_engines:
        graph_engines[network_id] = GraphEngine(
            max_nodes=settings.max_nodes,
            max_edges=settings.max_edges,
        )
    return graph_engines[network_id]


@router.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "Netrix AI Backend",
        "version": settings.app_version,
        "networks_loaded": len(networks_db),
    }


@router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard(network_id: Optional[str] = None):
    """Get dashboard statistics for a network."""
    if not network_id:
        # Return demo network stats
        if "demo" not in networks_db:
            networks_db["demo"] = create_demo_network()
        network_id = "demo"

    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)
    networks_db[network_id] = network_with_risk

    stats = engine.calculate_dashboard_stats(network_with_risk, centrality)
    return stats


@router.get("/network")
async def get_network(network_id: Optional[str] = None):
    """Get full network data."""
    if not network_id:
        network_id = "demo"

    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    return network


@router.post("/network/load-demo", response_model=Network)
async def load_demo_network():
    """Load the synthetic demo network."""
    network = create_demo_network()
    networks_db[network.id] = network
    networks_db["demo"] = network  # Also store with "demo" key for convenience

    # Pre-calculate
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)
    networks_db[network.id] = network_with_risk
    networks_db["demo"] = network_with_risk

    return network_with_risk


@router.get("/network/{network_id}/metrics", response_model=CentralityMetrics)
async def get_network_metrics(network_id: str):
    """Get centrality metrics for a network."""
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    return centrality


@router.post("/analysis/centrality", response_model=CentralityMetrics)
async def calculate_centrality(network_id: str):
    """Calculate and return centrality metrics."""
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()

    # Update network with centrality
    updated_network = engine.update_node_centrality(network, centrality)
    networks_db[network_id] = updated_network

    return centrality


@router.post("/analysis/attack-path", response_model=AttackPathResponse)
async def analyze_attack_path(request: AttackPathRequest, network_id: str = "demo"):
    """Analyze potential attack paths between nodes."""
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)

    # Ensure risk scores are calculated
    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)
    networks_db[network_id] = network_with_risk

    response = engine.find_attack_paths(request)
    return response


@router.get("/analysis/resilience")
async def analyze_resilience(network_id: str = "demo"):
    """Analyze network resilience - bridges, articulation points, components."""
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)

    results = engine.analyze_resilience()
    
    # Convert node IDs to names for articulation points and SPOFs
    node_map = {n.id: n.name for n in network.nodes}
    
    if "articulation_points" in results:
        results["articulation_points"] = [
            {"node_id": nid, "name": node_map.get(nid, nid)} 
            for nid in results["articulation_points"]
        ]
    
    if "single_points_of_failure" in results:
        results["single_points_of_failure"] = [
            {"node_id": spof["node_id"], "name": node_map.get(spof["node_id"], spof["node_id"]), "components_created": spof["components_created"]}
            for spof in results["single_points_of_failure"]
        ]
    
    if "bridges" in results:
        results["bridges"] = [
            {"source_id": u, "target_id": v, "source_name": node_map.get(u, u), "target_name": node_map.get(v, v)}
            for u, v in results["bridges"]
        ]

    return results


@router.post("/analysis/risk", response_model=RiskScoreResponse)
async def calculate_risk(request: RiskScoreRequest, network_id: str = "demo"):
    """Calculate risk score for a specific node."""
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)

    centrality = engine.calculate_centrality()

    # Find the node
    node = next((n for n in network.nodes if n.id == request.node_id), None)
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")

    risk_score, risk_category, components = engine.calculate_risk_score(
        node, centrality, request.custom_weights
    )

    # Generate explanation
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
    control: SimulationControl, network_id: str = "demo"
):
    """Apply a simulated defensive control."""
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)

    modified_network = engine.simulate_control(network, control)

    # Recalculate metrics for modified network
    engine.build_graph(modified_network)
    centrality = engine.calculate_centrality()
    modified_with_risk = engine.update_all_risk_scores(modified_network, centrality)

    # Store as new network version
    new_id = f"{network_id}_sim_{int(time.time())}"
    networks_db[new_id] = modified_with_risk

    return modified_with_risk


@router.post("/simulation/compare", response_model=SimulationCompareResponse)
async def compare_simulation(request: SimulationCompareRequest):
    """Compare original network with simulated controls applied."""
    if request.original_network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Original network not found")

    original = networks_db[request.original_network_id]
    engine = get_graph_engine(request.original_network_id)
    engine.build_graph(original)

    # Apply controls sequentially
    modified = original
    for control in request.controls:
        modified = engine.simulate_control(modified, control)

    # Compare
    comparison = engine.compare_networks(original, modified)
    return comparison


@router.post("/ai/explain", response_model=AIExplainResponse)
async def ai_explain(request: AIExplainRequest):
    """Get AI explanation for analysis results."""
    provider = get_ai_provider()

    # Enrich context with network data if network_id provided
    if request.network_id and request.network_id in networks_db:
        network = networks_db[request.network_id]
        engine = get_graph_engine(request.network_id)
        engine.build_graph(network)
        centrality = engine.calculate_centrality()
        network_with_risk = engine.update_all_risk_scores(network, centrality)

        # Add network context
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
async def generate_report(network_id: str = "demo"):
    """Generate a professional security assessment report."""
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")

    network = networks_db[network_id]
    engine = get_graph_engine(network_id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    network_with_risk = engine.update_all_risk_scores(network, centrality)

    # Prepare analysis data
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

    provider = get_ai_provider()
    report = await provider.generate_report(network, analysis)

    return {"report": report, "network_id": network_id, "generated_at": time.time()}


# Network CRUD
@router.post("/network", response_model=Network, status_code=status.HTTP_201_CREATED)
async def create_network(network: NetworkCreate):
    new_network = Network(**network.model_dump())
    networks_db[new_network.id] = new_network
    return new_network


@router.get("/network/{network_id}", response_model=Network)
async def get_network_by_id(network_id: str):
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")
    return networks_db[network_id]


@router.delete("/network/{network_id}")
async def delete_network(network_id: str):
    if network_id not in networks_db:
        raise HTTPException(status_code=404, detail="Network not found")
    del networks_db[network_id]
    if network_id in graph_engines:
        del graph_engines[network_id]
    return {"message": "Network deleted"}