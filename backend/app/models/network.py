from enum import Enum
from typing import Dict, List, Optional, Any, Union
from pydantic import BaseModel, Field
from uuid import uuid4


class NodeType(str, Enum):
    WORKSTATION = "workstation"
    SERVER = "server"
    DATABASE = "database"
    FIREWALL = "firewall"
    ROUTER = "router"
    CLOUD_SERVICE = "cloud_service"
    USER_ACCOUNT = "user_account"
    CRITICAL_INFRASTRUCTURE = "critical_infrastructure"


class SecurityStatus(str, Enum):
    SECURE = "secure"
    LOW_RISK = "low_risk"
    MEDIUM_RISK = "medium_risk"
    HIGH_RISK = "high_risk"
    CRITICAL_RISK = "critical_risk"
    COMPROMISED = "compromised"


class RiskCategory(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class ConnectionType(str, Enum):
    NETWORK = "network"
    TRUST = "trust"
    ADMIN = "admin"
    DATA = "data"
    MANAGEMENT = "management"
    VPN = "vpn"
    CLOUD = "cloud"


class NodeBase(BaseModel):
    name: str
    node_type: NodeType
    ip_address: Optional[str] = None
    security_status: SecurityStatus = SecurityStatus.SECURE
    criticality: int = Field(default=50, ge=0, le=100)
    vulnerability_severity: int = Field(default=0, ge=0, le=100)
    privilege_exposure: int = Field(default=0, ge=0, le=100)
    impact: int = Field(default=50, ge=0, le=100)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class NodeCreate(NodeBase):
    pass


class Node(NodeBase):
    id: str = Field(default_factory=lambda: str(uuid4()))
    risk_score: float = 0.0
    risk_category: RiskCategory = RiskCategory.LOW
    centrality_scores: Dict[str, float] = Field(default_factory=dict)
    connected_node_ids: List[str] = Field(default_factory=list)

    class Config:
        from_attributes = True


class EdgeBase(BaseModel):
    source_id: str
    target_id: str
    connection_type: ConnectionType = ConnectionType.NETWORK
    trust_level: int = Field(default=50, ge=0, le=100)
    access_permissions: List[str] = Field(default_factory=list)
    weight: float = Field(default=1.0, ge=0.1, le=10.0)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class EdgeCreate(EdgeBase):
    pass


class Edge(EdgeBase):
    id: str = Field(default_factory=lambda: str(uuid4()))

    class Config:
        from_attributes = True


class NetworkBase(BaseModel):
    name: str
    description: str = ""
    nodes: List[Union[NodeCreate, Node]] = Field(default_factory=list)
    edges: List[Union[EdgeCreate, Edge]] = Field(default_factory=list)


class NetworkCreate(NetworkBase):
    pass


class Network(NetworkBase):
    id: str = Field(default_factory=lambda: str(uuid4()))
    total_assets: int = 0
    total_connections: int = 0
    critical_risk_assets: int = 0
    high_risk_assets: int = 0
    overall_risk_score: float = 0.0
    most_critical_node_id: Optional[str] = None
    is_demo: bool = False
    created_at: float = 0.0
    updated_at: float = 0.0

    class Config:
        from_attributes = True


class CentralityMetrics(BaseModel):
    degree_centrality: Dict[str, float] = Field(default_factory=dict)
    betweenness_centrality: Dict[str, float] = Field(default_factory=dict)
    closeness_centrality: Dict[str, float] = Field(default_factory=dict)
    eigenvector_centrality: Dict[str, float] = Field(default_factory=dict)


class AttackPathRequest(BaseModel):
    entry_node_id: str
    target_node_id: str
    max_paths: int = Field(default=5, ge=1, le=20)


class AttackPathResponse(BaseModel):
    paths: List[Dict[str, Any]] = Field(default_factory=list)
    entry_node_id: str
    target_node_id: str
    total_paths_found: int = 0
    assumptions: List[str] = Field(default_factory=list)
    defensive_recommendations: List[str] = Field(default_factory=list)


class RiskScoreRequest(BaseModel):
    node_id: str
    custom_weights: Optional[Dict[str, float]] = None


class RiskScoreResponse(BaseModel):
    node_id: str
    risk_score: float
    risk_category: RiskCategory
    components: Dict[str, float]
    explanation: str = ""


class SimulationControl(BaseModel):
    control_type: str
    target_node_id: Optional[str] = None
    target_edge_id: Optional[str] = None
    parameters: Dict[str, Any] = Field(default_factory=dict)


class SimulationCompareRequest(BaseModel):
    original_network_id: str
    controls: List[SimulationControl]


class SimulationCompareResponse(BaseModel):
    before: Dict[str, Any]
    after: Dict[str, Any]
    improvement: Dict[str, Any]
    node_changes: List[Dict[str, Any]] = Field(default_factory=list)


class AIExplainRequest(BaseModel):
    query: str
    context: Dict[str, Any] = Field(default_factory=dict)
    network_id: Optional[str] = None


class AIExplainResponse(BaseModel):
    explanation: str
    sources: List[str] = Field(default_factory=list)
    confidence: float = 0.0
    provider: str = "mock"
    model: Optional[str] = None
    is_fallback: bool = False
    notice: str = ""


class RiskSnapshotPoint(BaseModel):
    timestamp: float
    overall_risk_score: float
    network_security_health: float
    critical_risk_assets: int
    high_risk_assets: int
    total_assets: int = 0
    total_connections: int = 0


class RiskHistoryResponse(BaseModel):
    network_id: str
    snapshots: List[RiskSnapshotPoint] = Field(default_factory=list)


class DashboardStats(BaseModel):
    total_assets: int
    total_connections: int
    critical_risk_assets: int
    high_risk_assets: int
    overall_risk_score: float
    potential_attack_paths: int
    most_critical_node: Optional[Dict[str, Any]] = None
    risk_distribution: Dict[str, int] = Field(default_factory=dict)
    node_category_distribution: Dict[str, int] = Field(default_factory=dict)
    network_security_health: float = 0.0