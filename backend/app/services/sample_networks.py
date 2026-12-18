"""Realistic sample networks that can be loaded on demand."""
import uuid
from typing import Any, Dict, List, Tuple

from app.models.network import ConnectionType, Edge, Network, Node, NodeType, SecurityStatus


def _build_network(
    name: str,
    description: str,
    node_specs: List[Dict[str, Any]],
    edge_specs: List[Tuple[str, str, ConnectionType, int, List[str], float]],
) -> Network:
    nodes: List[Node] = []
    by_name: Dict[str, str] = {}
    for spec in node_specs:
        node = Node(
            id=str(uuid.uuid4()),
            name=spec["name"],
            node_type=spec["type"],
            ip_address=spec.get("ip") or None,
            criticality=spec.get("criticality", 50),
            vulnerability_severity=spec.get("vuln", 0),
            privilege_exposure=spec.get("priv", 0),
            impact=spec.get("impact", 50),
            security_status=SecurityStatus.SECURE,
            metadata={"sample": True, "description": spec.get("note", spec["type"].value)},
        )
        nodes.append(node)
        by_name[node.name] = node.id

    edges: List[Edge] = []
    for source, target, conn_type, trust, permissions, weight in edge_specs:
        if source in by_name and target in by_name:
            edges.append(
                Edge(
                    id=str(uuid.uuid4()),
                    source_id=by_name[source],
                    target_id=by_name[target],
                    connection_type=conn_type,
                    trust_level=trust,
                    access_permissions=permissions,
                    weight=weight,
                    metadata={"sample": True},
                )
            )
    return Network(
        id=str(uuid.uuid4()),
        name=name,
        description=description,
        nodes=nodes,
        edges=edges,
        is_demo=False,
    )


def create_small_office_network() -> Network:
    """A 9-asset small office with a flat network and one exposed file server."""
    nodes = [
        {"name": "ISP-Router", "type": NodeType.ROUTER, "ip": "192.168.1.1", "criticality": 80, "vuln": 25, "priv": 30, "impact": 85},
        {"name": "Office-Firewall", "type": NodeType.FIREWALL, "ip": "192.168.1.2", "criticality": 85, "vuln": 20, "priv": 25, "impact": 90},
        {"name": "Office-WiFi", "type": NodeType.ROUTER, "ip": "192.168.1.10", "criticality": 55, "vuln": 55, "priv": 35, "impact": 65, "note": "Guest and staff share one Wi-Fi network"},
        {"name": "WS-Reception", "type": NodeType.WORKSTATION, "ip": "192.168.1.21", "criticality": 35, "vuln": 40, "priv": 20, "impact": 40},
        {"name": "WS-Manager", "type": NodeType.WORKSTATION, "ip": "192.168.1.22", "criticality": 60, "vuln": 35, "priv": 45, "impact": 65},
        {"name": "SRV-Files", "type": NodeType.SERVER, "ip": "192.168.1.30", "criticality": 80, "vuln": 50, "priv": 45, "impact": 80, "note": "Exposed file shares for the whole office"},
        {"name": "DB-Accounting", "type": NodeType.DATABASE, "ip": "192.168.1.31", "criticality": 85, "vuln": 40, "priv": 55, "impact": 90},
        {"name": "Admin-Account", "type": NodeType.USER_ACCOUNT, "criticality": 90, "vuln": 45, "priv": 85, "impact": 95, "note": "Shared administrator login"},
        {"name": "NAS-Backup", "type": NodeType.SERVER, "ip": "192.168.1.40", "criticality": 70, "vuln": 35, "priv": 40, "impact": 75},
    ]
    edges = [
        ("ISP-Router", "Office-Firewall", ConnectionType.NETWORK, 75, ["allow"], 1.0),
        ("Office-Firewall", "Office-WiFi", ConnectionType.NETWORK, 55, ["wifi"], 1.8),
        ("Office-Firewall", "SRV-Files", ConnectionType.NETWORK, 55, ["smb"], 2.0),
        ("Office-WiFi", "WS-Reception", ConnectionType.NETWORK, 60, ["wifi"], 1.5),
        ("Office-WiFi", "WS-Manager", ConnectionType.NETWORK, 55, ["wifi"], 2.0),
        ("Office-WiFi", "SRV-Files", ConnectionType.NETWORK, 50, ["smb"], 2.2),
        ("WS-Manager", "DB-Accounting", ConnectionType.DATA, 55, ["sql"], 2.5),
        ("SRV-Files", "DB-Accounting", ConnectionType.DATA, 45, ["sql"], 2.8),
        ("SRV-Files", "NAS-Backup", ConnectionType.DATA, 50, ["backup"], 2.0),
        ("Admin-Account", "SRV-Files", ConnectionType.ADMIN, 25, ["full"], 4.0),
        ("Admin-Account", "DB-Accounting", ConnectionType.ADMIN, 25, ["full"], 4.0),
    ]
    return _build_network(
        "Small Office Sample",
        "Nine-asset small office network with shared Wi-Fi, file shares and a shared admin login.",
        nodes,
        edges,
    )


def create_cloud_startup_network() -> Network:
    """An 11-asset cloud startup with a public load balancer, CI runner and admin IAM role."""
    nodes = [
        {"name": "Public-LoadBalancer", "type": NodeType.CLOUD_SERVICE, "ip": "203.0.113.10", "criticality": 85, "vuln": 30, "priv": 35, "impact": 90},
        {"name": "Cloud-Web", "type": NodeType.SERVER, "ip": "10.20.1.10", "criticality": 70, "vuln": 45, "priv": 35, "impact": 75},
        {"name": "Cloud-API", "type": NodeType.SERVER, "ip": "10.20.1.20", "criticality": 85, "vuln": 50, "priv": 50, "impact": 90, "note": "Public API with broad database permissions"},
        {"name": "Cloud-DB", "type": NodeType.DATABASE, "ip": "10.20.2.10", "criticality": 95, "vuln": 40, "priv": 65, "impact": 95},
        {"name": "Object-Storage", "type": NodeType.CLOUD_SERVICE, "ip": "10.20.2.20", "criticality": 75, "vuln": 45, "priv": 55, "impact": 80, "note": "Customer uploads bucket"},
        {"name": "CI-Runner", "type": NodeType.SERVER, "ip": "10.20.3.10", "criticality": 80, "vuln": 60, "priv": 70, "impact": 85},
        {"name": "K8s-Cluster", "type": NodeType.CLOUD_SERVICE, "ip": "10.20.3.20", "criticality": 90, "vuln": 45, "priv": 60, "impact": 90},
        {"name": "IAM-AdminRole", "type": NodeType.USER_ACCOUNT, "criticality": 95, "vuln": 50, "priv": 95, "impact": 100, "note": "Over-privileged deployment role"},
        {"name": "Dev-Laptop", "type": NodeType.WORKSTATION, "ip": "198.51.100.24", "criticality": 45, "vuln": 55, "priv": 40, "impact": 55},
        {"name": "Vendor-VPN", "type": NodeType.VPN if hasattr(NodeType, "VPN") else NodeType.ROUTER, "ip": "198.51.100.80", "criticality": 65, "vuln": 50, "priv": 45, "impact": 70},
        {"name": "Log-Bucket", "type": NodeType.DATABASE, "ip": "10.20.2.30", "criticality": 55, "vuln": 30, "priv": 35, "impact": 60},
    ]
    edges = [
        ("Public-LoadBalancer", "Cloud-Web", ConnectionType.CLOUD, 65, ["https"], 1.5),
        ("Public-LoadBalancer", "Cloud-API", ConnectionType.CLOUD, 60, ["https", "api"], 1.8),
        ("Cloud-Web", "Cloud-API", ConnectionType.NETWORK, 60, ["api"], 1.8),
        ("Cloud-API", "Cloud-DB", ConnectionType.DATA, 45, ["sql"], 2.8),
        ("Cloud-API", "Object-Storage", ConnectionType.CLOUD, 50, ["read", "write"], 2.2),
        ("CI-Runner", "K8s-Cluster", ConnectionType.CLOUD, 50, ["deploy"], 2.5),
        ("CI-Runner", "IAM-AdminRole", ConnectionType.TRUST, 30, ["assume-role"], 4.0),
        ("Dev-Laptop", "CI-Runner", ConnectionType.VPN, 45, ["ssh", "git"], 3.0),
        ("Vendor-VPN", "Cloud-API", ConnectionType.VPN, 40, ["api"], 3.2),
        ("IAM-AdminRole", "Cloud-DB", ConnectionType.ADMIN, 25, ["full"], 4.5),
        ("IAM-AdminRole", "K8s-Cluster", ConnectionType.ADMIN, 25, ["full"], 4.0),
        ("Object-Storage", "Log-Bucket", ConnectionType.DATA, 55, ["logs"], 2.0),
    ]
    return _build_network(
        "Cloud Startup Sample",
        "Eleven-asset cloud setup with a public load balancer, API, database, CI runner and an over-privileged admin role.",
        nodes,
        edges,
    )


def create_retail_branch_network() -> Network:
    """A 10-asset retail store connected to HQ over a VPN."""
    nodes = [
        {"name": "Store-Router", "type": NodeType.ROUTER, "ip": "10.50.0.1", "criticality": 80, "vuln": 35, "priv": 35, "impact": 85},
        {"name": "Store-Firewall", "type": NodeType.FIREWALL, "ip": "10.50.0.2", "criticality": 85, "vuln": 25, "priv": 30, "impact": 90},
        {"name": "POS-Terminal-1", "type": NodeType.WORKSTATION, "ip": "10.50.1.11", "criticality": 75, "vuln": 50, "priv": 35, "impact": 80},
        {"name": "POS-Terminal-2", "type": NodeType.WORKSTATION, "ip": "10.50.1.12", "criticality": 75, "vuln": 45, "priv": 35, "impact": 80},
        {"name": "Store-Server", "type": NodeType.SERVER, "ip": "10.50.2.10", "criticality": 80, "vuln": 45, "priv": 50, "impact": 85, "note": "Runs point-of-sale and inventory services"},
        {"name": "Payment-Gateway", "type": NodeType.CLOUD_SERVICE, "ip": "203.0.113.50", "criticality": 95, "vuln": 30, "priv": 60, "impact": 100},
        {"name": "HQ-VPN", "type": NodeType.ROUTER, "ip": "10.50.0.5", "criticality": 75, "vuln": 40, "priv": 45, "impact": 80},
        {"name": "Store-WiFi", "type": NodeType.ROUTER, "ip": "10.50.3.1", "criticality": 45, "vuln": 55, "priv": 30, "impact": 55},
        {"name": "CCTV-NVR", "type": NodeType.SERVER, "ip": "10.50.3.20", "criticality": 50, "vuln": 45, "priv": 40, "impact": 55},
        {"name": "Backup-NAS", "type": NodeType.DATABASE, "ip": "10.50.2.20", "criticality": 65, "vuln": 35, "priv": 40, "impact": 70},
    ]
    edges = [
        ("Store-Router", "Store-Firewall", ConnectionType.NETWORK, 75, ["allow"], 1.0),
        ("Store-Firewall", "Store-Server", ConnectionType.NETWORK, 55, ["pos", "inventory"], 2.0),
        ("Store-Firewall", "POS-Terminal-1", ConnectionType.NETWORK, 60, ["pos"], 1.8),
        ("Store-Firewall", "POS-Terminal-2", ConnectionType.NETWORK, 60, ["pos"], 1.8),
        ("Store-Firewall", "Store-WiFi", ConnectionType.NETWORK, 55, ["wifi"], 2.0),
        ("Store-WiFi", "CCTV-NVR", ConnectionType.NETWORK, 60, ["rtsp"], 2.0),
        ("Store-Server", "Payment-Gateway", ConnectionType.CLOUD, 50, ["payments"], 2.8),
        ("Store-Server", "Backup-NAS", ConnectionType.DATA, 50, ["backup"], 2.2),
        ("Store-Server", "HQ-VPN", ConnectionType.VPN, 45, ["inventory-sync"], 2.8),
        ("POS-Terminal-1", "Store-Server", ConnectionType.NETWORK, 55, ["pos"], 2.0),
        ("POS-Terminal-2", "Store-Server", ConnectionType.NETWORK, 55, ["pos"], 2.0),
        ("HQ-VPN", "Backup-NAS", ConnectionType.DATA, 45, ["backup"], 2.6),
    ]
    return _build_network(
        "Retail Branch Sample",
        "Ten-asset retail store with point-of-sale terminals, a CCTV recorder and an HQ VPN link.",
        nodes,
        edges,
    )


SAMPLES = {
    "small-office": {
        "id": "small-office",
        "name": "Small Office",
        "description": "Nine assets: shared Wi-Fi, file server, accounting database and a shared admin login.",
        "builder": create_small_office_network,
    },
    "cloud-startup": {
        "id": "cloud-startup",
        "name": "Cloud Startup",
        "description": "Eleven assets: public load balancer, API, database, CI runner and an over-privileged admin role.",
        "builder": create_cloud_startup_network,
    },
    "retail-branch": {
        "id": "retail-branch",
        "name": "Retail Branch",
        "description": "Ten assets: point-of-sale terminals, store server, payment gateway and HQ VPN.",
        "builder": create_retail_branch_network,
    },
}


def list_samples() -> List[Dict[str, Any]]:
    result = []
    for sample in SAMPLES.values():
        network = sample["builder"]()
        result.append(
            {
                "id": sample["id"],
                "name": sample["name"],
                "description": sample["description"],
                "node_count": len(network.nodes),
                "edge_count": len(network.edges),
            }
        )
    return result


def build_sample(sample_id: str) -> Network | None:
    sample = SAMPLES.get(sample_id)
    if sample is None:
        return None
    return sample["builder"]()
