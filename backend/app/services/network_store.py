"""Database-backed storage for networks and graph data."""
import logging
import secrets
import time
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy.orm import Session

from app.models.database import ConnectionType as DBConnectionType
from app.models.database import Edge as EdgeORM
from app.models.database import Network as NetworkORM
from app.models.database import Node as NodeORM
from app.models.database import NodeType as DBNodeType
from app.models.database import RiskCategory as DBRiskCategory
from app.models.database import RiskSnapshot as RiskSnapshotORM
from app.models.database import SecurityStatus as DBSecurityStatus
from app.models.database import User as UserORM
from app.models.database import UserRole as DBUserRole
from app.models.network import (
    ConnectionType,
    DashboardStats,
    Edge,
    Network,
    Node,
    NodeType,
    RiskCategory,
    RiskSnapshotPoint,
    SecurityStatus,
)
from app.services.graph_engine import GraphEngine, create_demo_network

logger = logging.getLogger(__name__)

DEMO_NETWORK_ID = str(uuid.uuid5(uuid.NAMESPACE_URL, "netrix-demo-network"))
SYSTEM_USER_ID = "00000000-0000-4000-8000-000000000001"
SYSTEM_USER_EMAIL = "system@netrix.local"

# Snapshot retention: record a new snapshot when risk values change or when the
# previous snapshot is older than this interval. Keep only the newest rows.
SNAPSHOT_MIN_INTERVAL_SECONDS = 60.0
SNAPSHOT_MAX_ROWS_PER_NETWORK = 200


def _to_uuid(value) -> uuid.UUID:
    if isinstance(value, uuid.UUID):
        return value
    return uuid.UUID(str(value))


def _orm_to_pydantic_node(node: NodeORM) -> Node:
    return Node(
        id=str(node.id),
        name=node.name,
        node_type=NodeType(node.node_type.value),
        ip_address=node.ip_address,
        security_status=SecurityStatus(
            (node.security_status or DBSecurityStatus.SECURE).value
        ),
        criticality=node.criticality if node.criticality is not None else 50,
        vulnerability_severity=node.vulnerability_severity or 0,
        privilege_exposure=node.privilege_exposure or 0,
        impact=node.impact if node.impact is not None else 50,
        metadata=dict(node.node_metadata or {}),
        risk_score=node.risk_score or 0.0,
        risk_category=RiskCategory(
            (node.risk_category or DBRiskCategory.LOW).value
        ),
        centrality_scores=dict(node.centrality_scores or {}),
        connected_node_ids=[str(nid) for nid in (node.connected_node_ids or [])],
    )


def _orm_to_pydantic_edge(edge: EdgeORM) -> Edge:
    return Edge(
        id=str(edge.id),
        source_id=str(edge.source_id),
        target_id=str(edge.target_id),
        connection_type=ConnectionType(
            (edge.connection_type or DBConnectionType.NETWORK).value
        ),
        trust_level=edge.trust_level if edge.trust_level is not None else 50,
        access_permissions=list(edge.access_permissions or []),
        weight=edge.weight if edge.weight is not None else 1.0,
        metadata=dict(edge.edge_metadata or {}),
    )


def _to_timestamp(value: Optional[datetime]) -> float:
    if value is None:
        return 0.0
    return value.timestamp()


def network_orm_to_pydantic(network: NetworkORM) -> Network:
    """Convert a SQLAlchemy Network row into the Pydantic API model."""
    return Network(
        id=str(network.id),
        name=network.name,
        description=network.description or "",
        nodes=[_orm_to_pydantic_node(n) for n in network.nodes],
        edges=[_orm_to_pydantic_edge(e) for e in network.edges],
        total_assets=network.total_assets if network.total_assets is not None else len(network.nodes),
        total_connections=(
            network.total_connections
            if network.total_connections is not None
            else len(network.edges)
        ),
        critical_risk_assets=network.critical_risk_assets or 0,
        high_risk_assets=network.high_risk_assets or 0,
        overall_risk_score=network.overall_risk_score or 0.0,
        is_demo=bool(network.is_demo),
        created_at=_to_timestamp(network.created_at),
        updated_at=_to_timestamp(network.updated_at),
    )


def _refresh_network_stats(network: Network) -> Network:
    critical = [n for n in network.nodes if n.risk_category == RiskCategory.CRITICAL]
    high = [n for n in network.nodes if n.risk_category == RiskCategory.HIGH]
    network.total_assets = len(network.nodes)
    network.total_connections = len(network.edges)
    network.critical_risk_assets = len(critical)
    network.high_risk_assets = len(high)
    if network.nodes:
        network.overall_risk_score = round(
            sum(n.risk_score for n in network.nodes) / len(network.nodes), 2
        )
        most_critical = max(network.nodes, key=lambda n: n.risk_score)
        network.most_critical_node_id = most_critical.id
    else:
        network.overall_risk_score = 0.0
        network.most_critical_node_id = None
    return network


def ensure_system_user(db: Session) -> UserORM:
    """Get or create the internal owner of the shared demo network."""
    user = db.query(UserORM).filter(UserORM.id == _to_uuid(SYSTEM_USER_ID)).first()
    if user is not None:
        return user
    user = db.query(UserORM).filter(UserORM.email == SYSTEM_USER_EMAIL).first()
    if user is not None:
        return user
    user = UserORM(
        id=_to_uuid(SYSTEM_USER_ID),
        email=SYSTEM_USER_EMAIL,
        hashed_password=f"!{secrets.token_urlsafe(32)}",
        full_name="Netrix System",
        role=DBUserRole.VIEWER,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def save_network(
    db: Session,
    network: Network,
    owner_id: Optional[str] = None,
    is_demo: Optional[bool] = None,
) -> Network:
    """Insert or update a network and its nodes/edges in the database."""
    _refresh_network_stats(network)
    net_uuid = _to_uuid(network.id)
    existing = db.query(NetworkORM).filter(NetworkORM.id == net_uuid).first()

    if existing is None:
        if owner_id is None:
            raise ValueError("owner_id is required when creating a network")
        existing = NetworkORM(
            id=net_uuid,
            owner_id=_to_uuid(owner_id),
            name=network.name,
            description=network.description,
            is_demo=bool(network.is_demo if is_demo is None else is_demo),
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        db.add(existing)
        db.flush()

    existing.name = network.name
    existing.description = network.description
    if is_demo is not None:
        existing.is_demo = is_demo
    existing.total_assets = network.total_assets
    existing.total_connections = network.total_connections
    existing.critical_risk_assets = network.critical_risk_assets
    existing.high_risk_assets = network.high_risk_assets
    existing.overall_risk_score = network.overall_risk_score
    existing.updated_at = datetime.now(timezone.utc)

    # Replace nodes and edges for this network.
    db.query(EdgeORM).filter(EdgeORM.network_id == net_uuid).delete(synchronize_session=False)
    db.query(NodeORM).filter(NodeORM.network_id == net_uuid).delete(synchronize_session=False)
    db.flush()

    for node in network.nodes:
        db.add(
            NodeORM(
                id=_to_uuid(node.id),
                network_id=net_uuid,
                name=node.name,
                node_type=DBNodeType(node.node_type.value),
                ip_address=node.ip_address,
                security_status=DBSecurityStatus(node.security_status.value),
                criticality=node.criticality,
                vulnerability_severity=node.vulnerability_severity,
                privilege_exposure=node.privilege_exposure,
                impact=node.impact,
                risk_score=node.risk_score,
                risk_category=DBRiskCategory(node.risk_category.value),
                centrality_scores=dict(node.centrality_scores or {}),
                connected_node_ids=list(node.connected_node_ids or []),
                node_metadata=dict(node.metadata or {}),
            )
        )
    db.flush()

    for edge in network.edges:
        db.add(
            EdgeORM(
                id=_to_uuid(edge.id),
                network_id=net_uuid,
                source_id=_to_uuid(edge.source_id),
                target_id=_to_uuid(edge.target_id),
                connection_type=DBConnectionType(edge.connection_type.value),
                trust_level=edge.trust_level,
                access_permissions=list(edge.access_permissions or []),
                weight=edge.weight,
                edge_metadata=dict(edge.metadata or {}),
            )
        )

    db.commit()
    return network


def ensure_demo_network(db: Session) -> Network:
    """Return the single stable demo network, creating it when missing."""
    demo_uuid = _to_uuid(DEMO_NETWORK_ID)
    existing = db.query(NetworkORM).filter(NetworkORM.id == demo_uuid).first()
    if existing is None:
        existing = db.query(NetworkORM).filter(NetworkORM.is_demo.is_(True)).first()
    if existing is not None:
        return network_orm_to_pydantic(existing)

    network = create_demo_network()

    # Give the demo network and its nodes/edges deterministic ids so the demo
    # stays stable across restarts and never creates duplicates.
    old_id_to_name = {n.id: n.name for n in network.nodes}
    old_to_new = {
        old_id: str(uuid.uuid5(uuid.NAMESPACE_URL, f"netrix-demo-node:{name}"))
        for old_id, name in old_id_to_name.items()
    }
    for node in network.nodes:
        node.id = old_to_new[node.id]
    for edge in network.edges:
        src_old, tgt_old = edge.source_id, edge.target_id
        edge.source_id = old_to_new.get(src_old, src_old)
        edge.target_id = old_to_new.get(tgt_old, tgt_old)
        edge.id = str(
            uuid.uuid5(
                uuid.NAMESPACE_URL,
                f"netrix-demo-edge:{old_id_to_name.get(src_old, src_old)}:{old_id_to_name.get(tgt_old, tgt_old)}",
            )
        )
    network.id = DEMO_NETWORK_ID

    engine = GraphEngine()
    engine.build_graph(network)
    centrality = engine.calculate_centrality()
    network = engine.update_all_risk_scores(network, centrality)
    network = engine.update_node_centrality(network, centrality)
    system_user = ensure_system_user(db)
    save_network(db, network, owner_id=str(system_user.id), is_demo=True)
    logger.info("Created demo network %s", network.id)
    return network


def resolve_network(db: Session, network_id: Optional[str] = None) -> Optional[Network]:
    """Resolve a network id (or the 'demo' alias) from the database."""
    if not network_id or network_id == "demo":
        return ensure_demo_network(db)

    try:
        net_uuid = _to_uuid(network_id)
    except (ValueError, AttributeError, TypeError):
        return None

    row = db.query(NetworkORM).filter(NetworkORM.id == net_uuid).first()
    if row is None:
        return None
    return network_orm_to_pydantic(row)


def record_risk_snapshot(db: Session, network: Network, stats: DashboardStats) -> RiskSnapshotPoint:
    """Store a risk snapshot calculated from real dashboard data.

    A snapshot is written when risk values changed or when the most recent
    snapshot is older than SNAPSHOT_MIN_INTERVAL_SECONDS. This keeps the
    history genuine and bounded without storing duplicate readings.
    """
    net_uuid = _to_uuid(network.id)
    latest = (
        db.query(RiskSnapshotORM)
        .filter(RiskSnapshotORM.network_id == net_uuid)
        .order_by(RiskSnapshotORM.captured_at.desc())
        .first()
    )
    now = time.time()
    values_changed = latest is None or any(
        (
            abs((latest.overall_risk_score or 0.0) - stats.overall_risk_score) > 1e-6,
            abs((latest.network_security_health or 0.0) - stats.network_security_health) > 1e-6,
            (latest.critical_risk_assets or 0) != stats.critical_risk_assets,
            (latest.high_risk_assets or 0) != stats.high_risk_assets,
            (latest.total_assets or 0) != stats.total_assets,
            (latest.total_connections or 0) != stats.total_connections,
        )
    )

    if latest is not None and not values_changed and (now - (latest.captured_at or 0.0)) < SNAPSHOT_MIN_INTERVAL_SECONDS:
        return RiskSnapshotPoint(
            timestamp=latest.captured_at,
            overall_risk_score=latest.overall_risk_score,
            network_security_health=latest.network_security_health,
            critical_risk_assets=latest.critical_risk_assets,
            high_risk_assets=latest.high_risk_assets,
            total_assets=latest.total_assets,
            total_connections=latest.total_connections,
        )

    # If the values did not change, refresh the timestamp of the latest row
    # instead of inserting a near-duplicate point.
    if latest is not None and not values_changed:
        latest.captured_at = now
        db.commit()
        return RiskSnapshotPoint(
            timestamp=now,
            overall_risk_score=latest.overall_risk_score,
            network_security_health=latest.network_security_health,
            critical_risk_assets=latest.critical_risk_assets,
            high_risk_assets=latest.high_risk_assets,
            total_assets=latest.total_assets,
            total_connections=latest.total_connections,
        )

    snapshot = RiskSnapshotORM(
        id=uuid.uuid4(),
        network_id=net_uuid,
        captured_at=now,
        overall_risk_score=stats.overall_risk_score,
        network_security_health=stats.network_security_health,
        critical_risk_assets=stats.critical_risk_assets,
        high_risk_assets=stats.high_risk_assets,
        total_assets=stats.total_assets,
        total_connections=stats.total_connections,
    )
    db.add(snapshot)
    db.flush()

    stale = (
        db.query(RiskSnapshotORM)
        .filter(RiskSnapshotORM.network_id == net_uuid)
        .order_by(RiskSnapshotORM.captured_at.desc())
        .offset(SNAPSHOT_MAX_ROWS_PER_NETWORK)
        .all()
    )
    for row in stale:
        db.delete(row)
    db.commit()

    return RiskSnapshotPoint(
        timestamp=snapshot.captured_at,
        overall_risk_score=snapshot.overall_risk_score,
        network_security_health=snapshot.network_security_health,
        critical_risk_assets=snapshot.critical_risk_assets,
        high_risk_assets=snapshot.high_risk_assets,
        total_assets=snapshot.total_assets,
        total_connections=snapshot.total_connections,
    )


def get_risk_history(db: Session, network_id: str, limit: int = 100) -> List[RiskSnapshotPoint]:
    """Return stored risk snapshots for a network, oldest first."""
    net_uuid = _to_uuid(network_id)
    rows = (
        db.query(RiskSnapshotORM)
        .filter(RiskSnapshotORM.network_id == net_uuid)
        .order_by(RiskSnapshotORM.captured_at.asc())
        .all()
    )
    clipped = rows[-limit:] if limit > 0 else rows
    return [
        RiskSnapshotPoint(
            timestamp=row.captured_at,
            overall_risk_score=row.overall_risk_score,
            network_security_health=row.network_security_health,
            critical_risk_assets=row.critical_risk_assets,
            high_risk_assets=row.high_risk_assets,
            total_assets=row.total_assets,
            total_connections=row.total_connections,
        )
        for row in clipped
    ]


def delete_network_row(db: Session, network_id: str) -> bool:
    if network_id == "demo":
        demo_uuid = _to_uuid(DEMO_NETWORK_ID)
        row = db.query(NetworkORM).filter(NetworkORM.id == demo_uuid).first()
        if row is None:
            row = db.query(NetworkORM).filter(NetworkORM.is_demo.is_(True)).first()
        if row is None:
            return False
        db.delete(row)
        db.commit()
        return True
    try:
        net_uuid = _to_uuid(network_id)
    except (ValueError, AttributeError, TypeError):
        return False
    row = db.query(NetworkORM).filter(NetworkORM.id == net_uuid).first()
    if row is None:
        return False
    db.delete(row)
    db.commit()
    return True
