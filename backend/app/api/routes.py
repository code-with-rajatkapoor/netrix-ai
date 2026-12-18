import logging
import time
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.auth import get_current_user, require_analyst
from app.core.config import get_settings
from app.core.database import get_db
from app.models.database import Network as NetworkORM
from app.models.database import User, UserRole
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
    RiskCategory,
    RiskHistoryResponse,
    RiskScoreRequest,
    RiskScoreResponse,
    SimulationCompareRequest,
    SimulationCompareResponse,
    SimulationControl,
)
from app.services.ai_engine import AIProviderError, get_ai_provider
from app.services.graph_engine import GraphEngine
from app.services.import_service import (
    ImportResult,
    parse_csv_import,
    parse_json_import,
    template_bytes,
)
from app.services.network_store import (
    delete_network_row,
    ensure_demo_network,
    get_risk_history,
    network_orm_to_pydantic,
    record_risk_snapshot,
    resolve_network,
    save_network,
)
from app.services.sample_networks import build_sample, list_samples
from app.services.settings_store import get_ai_config, get_risk_weights

logger = logging.getLogger(__name__)
settings = get_settings()

public_router = APIRouter()
router = APIRouter(dependencies=[Depends(get_current_user)])

DEFAULT_WEIGHT_LABELS = {
    "vulnerability": "Vulnerability",
    "criticality": "Criticality",
    "accessibility": "Accessibility",
    "privilege": "Privilege Exposure",
    "impact": "Impact",
}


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


def _run_engine(
    db: Session,
    network: Network,
    save: bool = True,
    weights: Optional[Dict[str, float]] = None,
):
    """Build the graph, calculate centrality and risk with the saved weights."""
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    effective_weights = weights or get_risk_weights(db)
    analyzed = engine.update_all_risk_scores(network, centrality, effective_weights)
    analyzed = engine.update_node_centrality(analyzed, centrality)
    if save:
        save_network(db, analyzed)
    return engine, analyzed, centrality, effective_weights


def _normalize_for_display(weights: Dict[str, float]) -> Dict[str, float]:
    cleaned = {}
    for key in DEFAULT_WEIGHT_LABELS:
        try:
            value = max(0.0, float(weights.get(key, 0.0)))
        except (TypeError, ValueError):
            value = 0.0
        cleaned[key] = value
    total = sum(cleaned.values())
    if total <= 0:
        return {"vulnerability": 0.30, "criticality": 0.25, "accessibility": 0.20, "privilege": 0.15, "impact": 0.10}
    return {key: value / total for key, value in cleaned.items()}


@public_router.get("/health")
async def health_check(db: Session = Depends(get_db)):
    return {
        "status": "healthy",
        "service": "Netrix AI Backend",
        "version": settings.app_version,
        "networks_loaded": db.query(NetworkORM).count(),
    }


@public_router.get("/network/import/template/{fmt}")
async def download_import_template(fmt: str):
    """Download a JSON or CSV (zip) import template. Contains sample data only."""
    try:
        content, media_type, filename = template_bytes(fmt.lower())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard(network_id: Optional[str] = None, db: Session = Depends(get_db)):
    """Get dashboard statistics for a network."""
    network = _load_network(db, network_id)
    engine, network_with_risk, centrality, _weights = _run_engine(db, network)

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
    """Get full network data, scored with the current saved risk weights."""
    network = _load_network(db, network_id)
    _engine, analyzed, _centrality, _weights = _run_engine(db, network)
    return analyzed


@router.post("/network/load-demo", response_model=Network)
async def load_demo_network(db: Session = Depends(get_db)):
    """Load the stable synthetic demo network and score it with saved weights."""
    network = ensure_demo_network(db)
    _engine, network_with_risk, _centrality, _weights = _run_engine(db, network)
    return network_with_risk


@router.get("/networks")
async def list_networks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the shared demo plus networks owned by the current user."""
    ensure_demo_network(db)
    rows = (
        db.query(NetworkORM)
        .filter(or_(NetworkORM.is_demo.is_(True), NetworkORM.owner_id == current_user.id))
        .all()
    )
    items = []
    for row in rows:
        items.append(
            {
                "id": str(row.id),
                "name": row.name,
                "description": row.description or "",
                "is_demo": bool(row.is_demo),
                "total_assets": row.total_assets or 0,
                "total_connections": row.total_connections or 0,
                "critical_risk_assets": row.critical_risk_assets or 0,
                "high_risk_assets": row.high_risk_assets or 0,
                "overall_risk_score": row.overall_risk_score or 0.0,
                "created_at": row.created_at.timestamp() if row.created_at else 0.0,
                "updated_at": row.updated_at.timestamp() if row.updated_at else 0.0,
            }
        )
    items.sort(key=lambda item: (not item["is_demo"], -item["updated_at"]))
    return items


@router.get("/network/samples")
async def get_sample_networks(current_user: User = Depends(get_current_user)):
    """List the built-in realistic sample networks."""
    return list_samples()


@router.post("/network/samples/{sample_id}", response_model=Network, status_code=status.HTTP_201_CREATED)
async def load_sample_network(
    sample_id: str,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Create (or reopen) a sample network owned by the current user."""
    sample = build_sample(sample_id)
    if sample is None:
        raise HTTPException(status_code=404, detail="Sample network not found")

    deterministic_id = str(
        uuid.uuid5(uuid.NAMESPACE_URL, f"netrix-sample:{current_user.id}:{sample_id}")
    )
    existing = db.query(NetworkORM).filter(NetworkORM.id == _as_uuid(deterministic_id)).first()
    if existing is not None:
        return network_orm_to_pydantic(existing)

    sample.id = deterministic_id
    sample.is_demo = False
    _engine, analyzed, _centrality, _weights = _run_engine(db, sample, save=False)
    save_network(db, analyzed, owner_id=str(current_user.id), is_demo=False)
    return analyzed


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
    engine, network_with_risk, _centrality, _weights = _run_engine(db, network)
    engine.build_graph(network_with_risk)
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
    """Calculate risk score for a specific node using saved or custom weights."""
    network = _load_network(db, network_id)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    centrality = engine.calculate_centrality()

    node = next((n for n in network.nodes if n.id == request.node_id), None)
    if not node:
        raise HTTPException(status_code=404, detail="Node not found")

    weights = request.custom_weights or get_risk_weights(db)
    display_weights = _normalize_for_display(weights)
    risk_score, risk_category, components = engine.calculate_risk_score(node, centrality, weights)

    weight_lines = "\n".join(
        f"- {DEFAULT_WEIGHT_LABELS[key]}: {components[key]:.1f} points "
        f"(weight: {display_weights[key] * 100:.1f}%)"
        for key in DEFAULT_WEIGHT_LABELS
    )
    explanation = (
        f"Risk Score: {risk_score:.1f}/100 ({risk_category.value.upper()})\n\n"
        f"Weighted components:\n{weight_lines}\n\n"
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
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Apply a simulated defensive control and store the result as a new version."""
    network = _load_network(db, network_id)
    weights = get_risk_weights(db)
    engine = get_graph_engine(network.id)
    engine.build_graph(network)
    modified_network = engine.simulate_control(network, control)

    engine.build_graph(modified_network)
    centrality = engine.calculate_centrality()
    modified_with_risk = engine.update_all_risk_scores(modified_network, centrality, weights)
    modified_with_risk = engine.update_node_centrality(modified_with_risk, centrality)

    version = modified_with_risk.model_copy(deep=True)
    id_map = {n.id: str(uuid.uuid4()) for n in version.nodes}
    for node in version.nodes:
        node.id = id_map[node.id]
        node.connected_node_ids = [id_map.get(cid, cid) for cid in node.connected_node_ids]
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

    return engine.compare_networks(original, modified, get_risk_weights(db))


@router.post("/ai/explain", response_model=AIExplainResponse)
async def ai_explain(request: AIExplainRequest, db: Session = Depends(get_db)):
    """Get an AI explanation for analysis results."""
    provider = get_ai_provider(get_ai_config(db))

    if request.network_id:
        network = resolve_network(db, request.network_id)
        if network is not None:
            engine, network_with_risk, centrality, _weights = _run_engine(db, network)
            enriched_context = dict(request.context)
            enriched_context.update(
                {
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
                }
            )
            request.context = enriched_context

    try:
        return await provider.explain(request)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))


@router.post("/reports/generate")
async def generate_report(network_id: str = "demo", db: Session = Depends(get_db)):
    """Generate a professional security assessment report."""
    network = _load_network(db, network_id)
    _engine, network_with_risk, _centrality, _weights = _run_engine(db, network)

    critical_nodes = [n for n in network_with_risk.nodes if n.risk_category == RiskCategory.CRITICAL]
    high_nodes = [n for n in network_with_risk.nodes if n.risk_category == RiskCategory.HIGH]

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
    try:
        result = await provider.generate_report(network_with_risk, analysis)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))

    return {
        "report": result.report,
        "network_id": network_with_risk.id,
        "generated_at": time.time(),
        "provider": result.provider,
        "model": result.model,
        "is_fallback": result.is_fallback,
        "notice": result.notice,
    }


def _build_recommendations(
    network: Network,
    centrality: CentralityMetrics,
    resilience: Dict[str, Any],
    paths: List[Dict[str, Any]],
    entry_name: Optional[str],
    target_name: Optional[str],
) -> List[Dict[str, str]]:
    recs: List[Dict[str, str]] = []
    nodes = network.nodes
    critical = sorted(
        [n for n in nodes if n.risk_category == RiskCategory.CRITICAL],
        key=lambda n: n.risk_score,
        reverse=True,
    )
    if critical:
        top = critical[0]
        recs.append(
            {
                "title": f"Fix {len(critical)} critical-risk asset{'s' if len(critical) != 1 else ''} first",
                "detail": (
                    f"Start with {top.name} (risk {top.risk_score:.1f}/100, vulnerability {top.vulnerability_severity}/100). "
                    "Patch it and reduce its exposure before lower-risk work."
                ),
                "priority": "critical",
            }
        )

    high = sorted(
        [n for n in nodes if n.risk_category == RiskCategory.HIGH],
        key=lambda n: n.risk_score,
        reverse=True,
    )
    if high:
        top = high[0]
        recs.append(
            {
                "title": f"Reduce exposure on {len(high)} high-risk asset{'s' if len(high) != 1 else ''}",
                "detail": (
                    f"Start with {top.name} (risk {top.risk_score:.1f}/100, privilege exposure {top.privilege_exposure}/100). "
                    "Apply least privilege and close unused access."
                ),
                "priority": "high",
            }
        )

    if nodes:
        top_between = max(nodes, key=lambda n: centrality.betweenness_centrality.get(n.id, 0.0))
        score = centrality.betweenness_centrality.get(top_between.id, 0.0)
        if score > 0:
            recs.append(
                {
                    "title": f"Segment and monitor {top_between.name}",
                    "detail": (
                        f"It has the highest betweenness centrality ({score:.3f}), so many routes pass through it. "
                        "Restricting its reach limits lateral movement."
                    ),
                    "priority": "high" if top_between.risk_category in (RiskCategory.CRITICAL, RiskCategory.HIGH) else "medium",
                }
            )

    spofs = resilience.get("single_points_of_failure", [])
    if spofs:
        names = ", ".join(item["name"] for item in spofs[:3])
        recs.append(
            {
                "title": f"Add redundancy for {len(spofs)} single point{'s' if len(spofs) != 1 else ''} of failure",
                "detail": f"Removing {names} splits the network. Add alternate paths or failover for these assets.",
                "priority": "high",
            }
        )

    if paths:
        cheapest = paths[0]
        chain = " → ".join(node["name"] for node in cheapest.get("nodes", []))
        recs.append(
            {
                "title": "Break the easiest route to a critical asset",
                "detail": (
                    f"The lowest-cost route from {entry_name or 'an entry point'} to {target_name or 'a critical asset'} "
                    f"costs {cheapest.get('cost', 0):.1f} and follows: {chain}. Harden or isolate the highest-risk step on this route."
                ),
                "priority": "high",
            }
        )

    if not recs:
        recs.append(
            {
                "title": "Maintain current controls",
                "detail": "No critical or high risk assets, risky routes or single points of failure were detected in this analysis.",
                "priority": "low",
            }
        )
    return recs


@router.get("/reports/export")
async def export_report(network_id: str = "demo", db: Session = Depends(get_db)):
    """Return structured, real analysis data for the printable report."""
    network = _load_network(db, network_id)
    engine, network_with_risk, centrality, weights = _run_engine(db, network)
    stats = engine.calculate_dashboard_stats(network_with_risk, centrality)
    record_risk_snapshot(db, network_with_risk, stats)

    sorted_nodes = sorted(network_with_risk.nodes, key=lambda n: n.risk_score, reverse=True)
    critical_assets = [
        {
            "id": n.id,
            "name": n.name,
            "node_type": n.node_type.value,
            "risk_score": round(n.risk_score, 2),
            "risk_category": n.risk_category.value,
            "criticality": n.criticality,
            "vulnerability_severity": n.vulnerability_severity,
            "privilege_exposure": n.privilege_exposure,
            "impact": n.impact,
            "connections": len(n.connected_node_ids),
        }
        for n in sorted_nodes[:10]
    ]

    engine.build_graph(network_with_risk)
    centrality = engine.calculate_centrality()
    resilience = engine.analyze_resilience()

    target = sorted_nodes[0] if sorted_nodes else None
    candidates = [
        n for n in sorted_nodes
        if n.id != (target.id if target else None) and n.node_type.value == "workstation"
    ]
    if not candidates:
        candidates = [n for n in sorted_nodes if n.id != (target.id if target else None)]
    entry = max(candidates, key=lambda n: n.vulnerability_severity) if candidates else None

    paths: List[Dict[str, Any]] = []
    if entry is not None and target is not None:
        path_response = engine.find_attack_paths(
            AttackPathRequest(entry_node_id=entry.id, target_node_id=target.id, max_paths=5)
        )
        paths = path_response.paths

    recommendations = _build_recommendations(
        network_with_risk,
        centrality,
        resilience,
        paths,
        entry.name if entry else None,
        target.name if target else None,
    )
    history = get_risk_history(db, network_with_risk.id, limit=100)
    ai_config = get_ai_config(db)

    return {
        "generated_at": time.time(),
        "network": {
            "id": network_with_risk.id,
            "name": network_with_risk.name,
            "description": network_with_risk.description,
            "is_demo": network_with_risk.is_demo,
        },
        "stats": stats.model_dump(),
        "risk_weights": weights,
        "critical_assets": critical_assets,
        "attack_paths": paths,
        "path_entry": {"id": entry.id, "name": entry.name} if entry else None,
        "path_target": {"id": target.id, "name": target.name} if target else None,
        "risk_history": [point.model_dump() for point in history],
        "recommendations": recommendations,
        "resilience": {
            "components": resilience.get("components", 0),
            "bridges": len(resilience.get("bridges", [])),
            "single_points_of_failure": len(resilience.get("single_points_of_failure", [])),
        },
        "ai_provider": ai_config.get("provider", "mock"),
    }


# Network CRUD and import
@router.post("/network", response_model=Network, status_code=status.HTTP_201_CREATED)
async def create_network(
    network: NetworkCreate,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    nodes = [n if isinstance(n, Node) else Node(**n.model_dump()) for n in network.nodes]
    edges = [e if isinstance(e, Edge) else Edge(**e.model_dump()) for e in network.edges]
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
    _engine, analyzed, _centrality, _weights = _run_engine(db, new_network, save=False)
    save_network(db, analyzed, owner_id=str(current_user.id))
    return analyzed


async def _read_import(
    name: str,
    description: str,
    json_file: Optional[UploadFile],
    nodes_file: Optional[UploadFile],
    edges_file: Optional[UploadFile],
) -> ImportResult:
    if json_file is not None:
        content = await json_file.read()
        return parse_json_import(content, json_file.filename or "network.json", name, description)
    if nodes_file is not None:
        nodes_content = await nodes_file.read()
        edges_content = await edges_file.read() if edges_file is not None else None
        return parse_csv_import(
            nodes_content,
            nodes_file.filename or "nodes.csv",
            edges_content,
            edges_file.filename if edges_file is not None else None,
            name,
            description,
        )
    return ImportResult(
        errors=["Choose a JSON file, or a nodes CSV file with an optional edges CSV file."]
    )


@router.post("/network/import/preview")
async def preview_import(
    name: str = Form(default=""),
    description: str = Form(default=""),
    file: Optional[UploadFile] = File(default=None),
    nodes_file: Optional[UploadFile] = File(default=None),
    edges_file: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Validate uploaded files and return a calculated preview without saving."""
    result = await _read_import(name, description, file, nodes_file, edges_file)
    if not result.valid:
        return {
            "valid": False,
            "errors": result.errors,
            "warnings": result.warnings,
            "summary": None,
            "network": None,
        }

    network = result.network
    engine, analyzed, _centrality, weights = _run_engine(db, network, save=False)
    engine.build_graph(analyzed)
    centrality = engine.calculate_centrality()
    stats = engine.calculate_dashboard_stats(analyzed, centrality)
    return {
        "valid": True,
        "errors": [],
        "warnings": result.warnings,
        "weights": weights,
        "summary": {
            "node_count": len(analyzed.nodes),
            "edge_count": len(analyzed.edges),
            "overall_risk_score": stats.overall_risk_score,
            "network_security_health": stats.network_security_health,
            "critical_risk_assets": stats.critical_risk_assets,
            "high_risk_assets": stats.high_risk_assets,
            "risk_distribution": stats.risk_distribution,
        },
        "network": analyzed.model_dump(mode="json"),
    }


@router.post("/network/import", response_model=Network, status_code=status.HTTP_201_CREATED)
async def import_network(
    name: str = Form(default=""),
    description: str = Form(default=""),
    file: Optional[UploadFile] = File(default=None),
    nodes_file: Optional[UploadFile] = File(default=None),
    edges_file: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    """Validate and store a network uploaded as JSON or CSV files."""
    result = await _read_import(name, description, file, nodes_file, edges_file)
    if not result.valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"message": "Import failed. Fix these errors and try again.", "errors": result.errors},
        )
    network = result.network
    network.created_at = time.time()
    network.updated_at = time.time()
    _engine, analyzed, _centrality, _weights = _run_engine(db, network, save=False)
    save_network(db, analyzed, owner_id=str(current_user.id), is_demo=False)
    return analyzed


@router.get("/network/{network_id}", response_model=Network)
async def get_network_by_id(network_id: str, db: Session = Depends(get_db)):
    network = _load_network(db, network_id)
    _engine, analyzed, _centrality, _weights = _run_engine(db, network)
    return analyzed


@router.delete("/network/{network_id}")
async def delete_network(
    network_id: str,
    current_user: User = Depends(require_analyst),
    db: Session = Depends(get_db),
):
    network = _load_network(db, network_id)
    if network.is_demo:
        raise HTTPException(status_code=400, detail="The shared demo network cannot be deleted.")
    row = db.query(NetworkORM).filter(NetworkORM.id == _as_uuid(network.id)).first()
    if row is not None and current_user.role != UserRole.ADMIN and row.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only delete networks that you own.")
    if not delete_network_row(db, network.id):
        raise HTTPException(status_code=404, detail="Network not found")
    return {"message": "Network deleted"}


def _as_uuid(value: str) -> uuid.UUID:
    try:
        return uuid.UUID(str(value))
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(status_code=404, detail="Network not found")
