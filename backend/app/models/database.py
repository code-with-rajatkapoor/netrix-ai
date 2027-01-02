import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    CHAR,
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    TypeDecorator,
)
from sqlalchemy import Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class GUID(TypeDecorator):
    """Platform-independent GUID type.
    Uses PostgreSQL's UUID type, otherwise uses CHAR(36) for other databases.
    """
    impl = CHAR
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == 'postgresql':
            return dialect.type_descriptor(PG_UUID())
        else:
            return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        elif dialect.name == 'postgresql':
            return str(value)
        else:
            if isinstance(value, uuid.UUID):
                return str(value)
            return value

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        else:
            if isinstance(value, uuid.UUID):
                return value
            return uuid.UUID(value)


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    ANALYST = "analyst"
    VIEWER = "viewer"


class NodeType(str, enum.Enum):
    WORKSTATION = "workstation"
    SERVER = "server"
    DATABASE = "database"
    FIREWALL = "firewall"
    ROUTER = "router"
    CLOUD_SERVICE = "cloud_service"
    USER_ACCOUNT = "user_account"
    CRITICAL_INFRASTRUCTURE = "critical_infrastructure"


class SecurityStatus(str, enum.Enum):
    SECURE = "secure"
    LOW_RISK = "low_risk"
    MEDIUM_RISK = "medium_risk"
    HIGH_RISK = "high_risk"
    CRITICAL_RISK = "critical_risk"
    COMPROMISED = "compromised"


class RiskCategory(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class ConnectionType(str, enum.Enum):
    NETWORK = "network"
    TRUST = "trust"
    ADMIN = "admin"
    DATA = "data"
    MANAGEMENT = "management"
    VPN = "vpn"
    CLOUD = "cloud"


class User(Base):
    __tablename__ = "users"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255))
    role = Column(SQLEnum(UserRole), default=UserRole.VIEWER, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    last_login = Column(DateTime, nullable=True)
    theme_preference = Column(String(20), default="system", nullable=False)

    networks = relationship("Network", back_populates="owner", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<User(id={self.id}, email={self.email}, role={self.role})>"


class Network(Base):
    __tablename__ = "networks"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    description = Column(Text)
    owner_id = Column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    is_demo = Column(Boolean, default=False)
    total_assets = Column(Integer, default=0)
    total_connections = Column(Integer, default=0)
    critical_risk_assets = Column(Integer, default=0)
    high_risk_assets = Column(Integer, default=0)
    overall_risk_score = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    owner = relationship("User", back_populates="networks")
    nodes = relationship("Node", back_populates="network", cascade="all, delete-orphan")
    edges = relationship("Edge", back_populates="network", cascade="all, delete-orphan")
    simulations = relationship("Simulation", back_populates="network", cascade="all, delete-orphan")
    risk_snapshots = relationship("RiskSnapshot", back_populates="network", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_networks_owner_id", "owner_id"),
        Index("ix_networks_created_at", "created_at"),
    )

    def __repr__(self):
        return f"<Network(id={self.id}, name={self.name}, assets={self.total_assets})>"


class Node(Base):
    __tablename__ = "nodes"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    network_id = Column(GUID(), ForeignKey("networks.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(255), nullable=False)
    node_type = Column(SQLEnum(NodeType), nullable=False)
    ip_address = Column(String(45), nullable=True)
    security_status = Column(SQLEnum(SecurityStatus), default=SecurityStatus.SECURE)
    criticality = Column(Integer, default=50)
    vulnerability_severity = Column(Integer, default=0)
    privilege_exposure = Column(Integer, default=0)
    impact = Column(Integer, default=50)
    risk_score = Column(Float, default=0.0)
    risk_category = Column(SQLEnum(RiskCategory), default=RiskCategory.LOW)
    centrality_scores = Column(JSON, default=dict)
    connected_node_ids = Column(JSON, default=list)
    node_metadata = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    network = relationship("Network", back_populates="nodes")
    source_edges = relationship("Edge", foreign_keys="Edge.source_id", back_populates="source_node", cascade="all, delete-orphan")
    target_edges = relationship("Edge", foreign_keys="Edge.target_id", back_populates="target_node", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_nodes_network_id", "network_id"),
        Index("ix_nodes_risk_category", "risk_category"),
    )

    def __repr__(self):
        return f"<Node(id={self.id}, name={self.name}, type={self.node_type})>"


class Edge(Base):
    __tablename__ = "edges"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    network_id = Column(GUID(), ForeignKey("networks.id", ondelete="CASCADE"), nullable=False)
    source_id = Column(GUID(), ForeignKey("nodes.id", ondelete="CASCADE"), nullable=False)
    target_id = Column(GUID(), ForeignKey("nodes.id", ondelete="CASCADE"), nullable=False)
    connection_type = Column(SQLEnum(ConnectionType), default=ConnectionType.NETWORK)
    trust_level = Column(Integer, default=50)
    access_permissions = Column(JSON, default=list)
    weight = Column(Float, default=1.0)
    edge_metadata = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    network = relationship("Network", back_populates="edges")
    source_node = relationship("Node", foreign_keys=[source_id], back_populates="source_edges")
    target_node = relationship("Node", foreign_keys=[target_id], back_populates="target_edges")

    __table_args__ = (
        Index("ix_edges_network_id", "network_id"),
        Index("ix_edges_source_target", "source_id", "target_id"),
    )

    def __repr__(self):
        return f"<Edge(id={self.id}, {self.source_id}->{self.target_id})>"


class Simulation(Base):
    __tablename__ = "simulations"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    network_id = Column(GUID(), ForeignKey("networks.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255))
    description = Column(Text)
    original_network_snapshot = Column(JSON, nullable=False)
    controls_applied = Column(JSON, default=list)
    before_metrics = Column(JSON, default=dict)
    after_metrics = Column(JSON, default=dict)
    improvement = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)

    network = relationship("Network", back_populates="simulations")

    def __repr__(self):
        return f"<Simulation(id={self.id}, network_id={self.network_id})>"


class RiskSnapshot(Base):
    """Point-in-time risk metrics captured from real dashboard calculations."""

    __tablename__ = "risk_snapshots"

    id = Column(GUID(), primary_key=True, default=uuid.uuid4)
    network_id = Column(GUID(), ForeignKey("networks.id", ondelete="CASCADE"), nullable=False, index=True)
    captured_at = Column(Float, nullable=False, default=0.0, index=True)
    overall_risk_score = Column(Float, nullable=False, default=0.0)
    network_security_health = Column(Float, nullable=False, default=0.0)
    critical_risk_assets = Column(Integer, nullable=False, default=0)
    high_risk_assets = Column(Integer, nullable=False, default=0)
    total_assets = Column(Integer, nullable=False, default=0)
    total_connections = Column(Integer, nullable=False, default=0)

    network = relationship("Network", back_populates="risk_snapshots")

    def __repr__(self):
        return f"<RiskSnapshot(id={self.id}, network_id={self.network_id}, risk={self.overall_risk_score})>"


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(100), primary_key=True)
    value = Column(JSON, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def __repr__(self):
        return f"<AppSetting(key={self.key})>"
