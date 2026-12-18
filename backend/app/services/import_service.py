"""Validation and parsing for user-imported networks (JSON and CSV)."""
from __future__ import annotations

import csv
import io
import json
import uuid
import zipfile
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from app.core.config import get_settings
from app.models.network import ConnectionType, Edge, Network, Node, NodeType, SecurityStatus

settings = get_settings()
MAX_FILE_BYTES = 5 * 1024 * 1024

NODE_TYPES = [item.value for item in NodeType]
CONNECTION_TYPES = [item.value for item in ConnectionType]
SECURITY_STATUSES = [item.value for item in SecurityStatus]

TEMPLATE_JSON = {
    "name": "Branch Office Example",
    "description": "Example network for the Netrix AI importer",
    "nodes": [
        {
            "id": "firewall-1",
            "name": "Office-Firewall",
            "node_type": "firewall",
            "ip_address": "10.0.0.1",
            "criticality": 85,
            "vulnerability_severity": 20,
            "privilege_exposure": 30,
            "impact": 90,
            "security_status": "secure",
        },
        {
            "id": "web-1",
            "name": "Web-Server",
            "node_type": "server",
            "ip_address": "10.0.1.10",
            "criticality": 75,
            "vulnerability_severity": 45,
            "privilege_exposure": 40,
            "impact": 80,
            "security_status": "secure",
        },
        {
            "id": "db-1",
            "name": "Customer-DB",
            "node_type": "database",
            "ip_address": "10.0.2.10",
            "criticality": 95,
            "vulnerability_severity": 35,
            "privilege_exposure": 60,
            "impact": 95,
            "security_status": "secure",
        },
        {
            "id": "admin-1",
            "name": "Admin-Account",
            "node_type": "user_account",
            "criticality": 90,
            "vulnerability_severity": 50,
            "privilege_exposure": 85,
            "impact": 95,
            "security_status": "secure",
        },
    ],
    "edges": [
        {
            "source": "firewall-1",
            "target": "web-1",
            "connection_type": "network",
            "trust_level": 60,
            "weight": 2.0,
            "access_permissions": ["https"],
        },
        {
            "source": "web-1",
            "target": "db-1",
            "connection_type": "data",
            "trust_level": 45,
            "weight": 2.5,
            "access_permissions": ["sql"],
        },
        {
            "source": "admin-1",
            "target": "db-1",
            "connection_type": "admin",
            "trust_level": 25,
            "weight": 4.0,
            "access_permissions": ["full"],
        },
    ],
}

TEMPLATE_NODES_CSV = (
    "id,name,node_type,ip_address,criticality,vulnerability_severity,privilege_exposure,impact,security_status\n"
    "firewall-1,Office-Firewall,firewall,10.0.0.1,85,20,30,90,secure\n"
    "web-1,Web-Server,server,10.0.1.10,75,45,40,80,secure\n"
    "db-1,Customer-DB,database,10.0.2.10,95,35,60,95,secure\n"
    "admin-1,Admin-Account,user_account,,90,50,85,95,secure\n"
)
TEMPLATE_EDGES_CSV = (
    "source,target,connection_type,trust_level,weight,access_permissions\n"
    "firewall-1,web-1,network,60,2.0,https\n"
    "web-1,db-1,data,45,2.5,sql\n"
    "admin-1,db-1,admin,25,4.0,full\n"
)


@dataclass
class ImportResult:
    network: Optional[Network] = None
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)

    @property
    def valid(self) -> bool:
        return self.network is not None and not self.errors


def _decode(content: bytes, filename: str) -> str:
    if len(content) > MAX_FILE_BYTES:
        raise ValueError(f"{filename} is too large. The maximum size is 5 MB.")
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError(f"{filename} is not valid UTF-8 text. Save it as CSV or JSON with UTF-8 encoding.") from exc


def _get(raw: Dict[str, Any], *keys: str) -> Any:
    for key in keys:
        if key in raw and raw[key] not in (None, ""):
            return raw[key]
    return None


def _parse_int(
    raw: Dict[str, Any],
    key: str,
    default: int,
    low: int,
    high: int,
    label: str,
    errors: List[str],
) -> int:
    value = _get(raw, key)
    if value is None:
        return default
    if isinstance(value, bool):
        errors.append(f"{label}: '{key}' must be a whole number between {low} and {high}.")
        return default
    try:
        if isinstance(value, float) and not value.is_integer():
            raise ValueError
        parsed = int(str(value).strip()) if not isinstance(value, (int, float)) else int(value)
    except (TypeError, ValueError):
        errors.append(f"{label}: '{key}' must be a whole number between {low} and {high} (got '{value}').")
        return default
    if parsed < low or parsed > high:
        errors.append(f"{label}: '{key}' must be between {low} and {high} (got {parsed}).")
        return default
    return parsed


def _parse_float(
    raw: Dict[str, Any],
    key: str,
    default: float,
    low: float,
    high: float,
    label: str,
    errors: List[str],
) -> float:
    value = _get(raw, key)
    if value is None:
        return default
    if isinstance(value, bool):
        errors.append(f"{label}: '{key}' must be a number between {low} and {high}.")
        return default
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        errors.append(f"{label}: '{key}' must be a number between {low} and {high} (got '{value}').")
        return default
    if parsed < low or parsed > high:
        errors.append(f"{label}: '{key}' must be between {low} and {high} (got {parsed}).")
        return default
    return parsed


def _build_network(
    name: str,
    description: str,
    raw_nodes: List[Dict[str, Any]],
    raw_edges: List[Dict[str, Any]],
    warnings: List[str],
) -> ImportResult:
    errors: List[str] = []
    network_name = (name or "").strip()[:120] or "Imported Network"
    network_description = (description or "").strip()[:500]

    if not raw_nodes:
        errors.append("No nodes found. Add at least one node with a name and node_type.")
        return ImportResult(errors=errors, warnings=warnings)
    if len(raw_nodes) > settings.max_nodes:
        errors.append(f"Too many nodes ({len(raw_nodes)}). The maximum is {settings.max_nodes}.")
    if len(raw_edges) > settings.max_edges:
        errors.append(f"Too many edges ({len(raw_edges)}). The maximum is {settings.max_edges}.")

    lookup: Dict[str, str] = {}
    lower_lookup: Dict[str, str] = {}
    normalized_nodes: List[Node] = []
    seen_names: set[str] = set()

    for index, raw in enumerate(raw_nodes):
        label = f"Row {raw.get('__row__')}" if raw.get("__row__") else f"nodes[{index}]"
        source_name = str(_get(raw, "name") or "").strip()
        if source_name:
            label = f"{label} ({source_name})"
        node_name = source_name
        node_type_raw = str(_get(raw, "node_type", "type") or "").strip().lower()
        if not node_name:
            errors.append(f"{label}: 'name' is required.")
            continue
        if len(node_name) > 255:
            errors.append(f"{label}: 'name' must be 255 characters or fewer.")
            continue
        if node_name.lower() in seen_names:
            errors.append(f"{label}: duplicate node name '{node_name}'. Every node needs a unique name.")
            continue
        if node_type_raw not in NODE_TYPES:
            errors.append(
                f"{label}: node_type '{node_type_raw or '(empty)'}' is not supported. Use one of: {', '.join(NODE_TYPES)}."
            )
            continue

        security_raw = str(_get(raw, "security_status") or "secure").strip().lower()
        if security_raw not in SECURITY_STATUSES:
            errors.append(
                f"{label}: security_status '{security_raw}' is not supported. Use one of: {', '.join(SECURITY_STATUSES)}."
            )
            security_raw = "secure"

        external_id = str(_get(raw, "id") or "").strip()
        if external_id and (external_id in lookup or external_id.lower() in lower_lookup):
            errors.append(f"{label}: duplicate node id '{external_id}'.")
            continue
        if len(external_id) > 120:
            errors.append(f"{label}: node id must be 120 characters or fewer.")
            continue

        ip_value = _get(raw, "ip_address", "ip")
        ip_address = str(ip_value).strip()[:45] if ip_value is not None else None
        metadata = raw.get("metadata")
        if not isinstance(metadata, dict):
            metadata = {}

        node_id = str(uuid.uuid4())
        seen_names.add(node_name.lower())
        normalized_nodes.append(
            Node(
                id=node_id,
                name=node_name,
                node_type=NodeType(node_type_raw),
                ip_address=ip_address or None,
                security_status=SecurityStatus(security_raw),
                criticality=_parse_int(raw, "criticality", 50, 0, 100, label, errors),
                vulnerability_severity=_parse_int(raw, "vulnerability_severity", 0, 0, 100, label, errors),
                privilege_exposure=_parse_int(raw, "privilege_exposure", 0, 0, 100, label, errors),
                impact=_parse_int(raw, "impact", 50, 0, 100, label, errors),
                metadata=metadata,
            )
        )
        if external_id:
            lookup[external_id] = node_id
            lower_lookup[external_id.lower()] = node_id
        lower_lookup[node_name.lower()] = node_id

    def resolve(reference: str) -> Optional[str]:
        if reference in lookup:
            return lookup[reference]
        if reference.lower() in lower_lookup:
            return lower_lookup[reference.lower()]
        return None

    normalized_edges: List[Edge] = []
    seen_edges: set[Tuple[str, str, str]] = set()
    for index, raw in enumerate(raw_edges):
        label = f"Row {raw.get('__row__')}" if raw.get("__row__") else f"edges[{index}]"
        source_ref = str(_get(raw, "source", "source_id", "from") or "").strip()
        target_ref = str(_get(raw, "target", "target_id", "to") or "").strip()
        if not source_ref or not target_ref:
            errors.append(f"{label}: both 'source' and 'target' are required.")
            continue
        source_id = resolve(source_ref)
        target_id = resolve(target_ref)
        if source_id is None:
            errors.append(
                f"{label}: source '{source_ref}' does not match any node id or name. "
                "Use a node's id or exact name."
            )
        if target_id is None:
            errors.append(
                f"{label}: target '{target_ref}' does not match any node id or name. "
                "Use a node's id or exact name."
            )
        if source_id is None or target_id is None:
            continue
        if source_id == target_id:
            errors.append(f"{label}: source and target must be different nodes ({source_ref} → {target_ref}).")
            continue

        connection_raw = str(_get(raw, "connection_type", "type") or "network").strip().lower()
        if connection_raw not in CONNECTION_TYPES:
            errors.append(
                f"{label}: connection_type '{connection_raw}' is not supported. Use one of: {', '.join(CONNECTION_TYPES)}."
            )
            connection_raw = "network"

        permissions_raw = _get(raw, "access_permissions", "permissions")
        if permissions_raw is None:
            permissions: List[str] = []
        elif isinstance(permissions_raw, list):
            permissions = [str(item).strip() for item in permissions_raw if str(item).strip()]
        else:
            text = str(permissions_raw).strip()
            permissions = [item.strip() for item in text.replace(";", "|").replace(",", "|").split("|") if item.strip()]

        duplicate_key = (source_id, target_id, connection_raw)
        if duplicate_key in seen_edges:
            warnings.append(f"{label}: duplicate connection {source_ref} → {target_ref} was skipped.")
            continue
        seen_edges.add(duplicate_key)

        normalized_edges.append(
            Edge(
                id=str(uuid.uuid4()),
                source_id=source_id,
                target_id=target_id,
                connection_type=ConnectionType(connection_raw),
                trust_level=_parse_int(raw, "trust_level", 50, 0, 100, label, errors),
                access_permissions=permissions,
                weight=_parse_float(raw, "weight", 1.0, 0.1, 10.0, label, errors),
                metadata={},
            )
        )

    if errors:
        return ImportResult(errors=errors, warnings=warnings)

    network = Network(
        id=str(uuid.uuid4()),
        name=network_name,
        description=network_description,
        nodes=normalized_nodes,
        edges=normalized_edges,
        is_demo=False,
    )
    return ImportResult(network=network, errors=[], warnings=warnings)


def parse_json_import(
    content: bytes,
    filename: str = "network.json",
    default_name: str = "",
    default_description: str = "",
) -> ImportResult:
    try:
        text = _decode(content, filename)
    except ValueError as exc:
        return ImportResult(errors=[str(exc)])
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        return ImportResult(errors=[f"{filename} is not valid JSON: {exc.msg} (line {exc.lineno}, column {exc.colno})."])
    if not isinstance(data, dict):
        return ImportResult(
            errors=["JSON root must be an object with 'nodes' and 'edges' arrays. See the downloadable template."]
        )
    raw_nodes = data.get("nodes")
    raw_edges = data.get("edges", [])
    if not isinstance(raw_nodes, list):
        return ImportResult(errors=["JSON must include a 'nodes' array. See the downloadable template."])
    if not isinstance(raw_edges, list):
        return ImportResult(errors=["JSON 'edges' must be an array. Use [] for a network with no connections."])
    if any(not isinstance(item, dict) for item in raw_nodes):
        return ImportResult(errors=["Every entry in 'nodes' must be an object."])
    if any(not isinstance(item, dict) for item in raw_edges):
        return ImportResult(errors=["Every entry in 'edges' must be an object."])

    name = default_name.strip() or str(data.get("name") or "").strip() or filename.rsplit(".", 1)[0] or "Imported Network"
    description = default_description.strip() or str(data.get("description") or "").strip()
    return _build_network(name, description, raw_nodes, raw_edges, [])


def _read_csv_rows(text: str, filename: str) -> Tuple[List[Dict[str, Any]], List[str], List[str]]:
    reader = csv.DictReader(io.StringIO(text))
    if reader.fieldnames is None:
        raise ValueError(f"{filename} is empty. The first row must contain column names.")
    headers = [(name or "").strip().lower() for name in reader.fieldnames]
    rows: List[Dict[str, Any]] = []
    for row_number, raw in enumerate(reader, start=2):
        normalized: Dict[str, Any] = {"__row__": row_number}
        has_value = False
        for key, value in raw.items():
            clean_key = (key or "").strip().lower()
            clean_value = value.strip() if isinstance(value, str) else value
            if clean_value not in (None, ""):
                has_value = True
            normalized[clean_key] = clean_value
        if has_value:
            rows.append(normalized)
    return rows, headers, []


def parse_csv_import(
    nodes_content: bytes,
    nodes_filename: str,
    edges_content: Optional[bytes],
    edges_filename: Optional[str],
    default_name: str = "",
    default_description: str = "",
) -> ImportResult:
    errors: List[str] = []
    warnings: List[str] = []
    try:
        nodes_text = _decode(nodes_content, nodes_filename)
        raw_nodes, node_headers, _ = _read_csv_rows(nodes_text, nodes_filename)
    except ValueError as exc:
        return ImportResult(errors=[str(exc)])

    missing_node_columns = [column for column in ("name", "node_type") if column not in node_headers]
    if missing_node_columns:
        return ImportResult(
            errors=[
                f"{nodes_filename}: missing required column(s): {', '.join(missing_node_columns)}. "
                "The nodes CSV needs at least: id, name, node_type (plus optional ip_address, criticality, "
                "vulnerability_severity, privilege_exposure, impact, security_status)."
            ]
        )

    raw_edges: List[Dict[str, Any]] = []
    if edges_content is not None and edges_content.strip():
        try:
            edges_text = _decode(edges_content, edges_filename or "edges.csv")
            raw_edges, edge_headers, _ = _read_csv_rows(edges_text, edges_filename or "edges.csv")
        except ValueError as exc:
            return ImportResult(errors=[str(exc)], warnings=warnings)
        missing_edge_columns = [column for column in ("source", "target") if column not in edge_headers]
        if missing_edge_columns:
            errors.append(
                f"{edges_filename or 'edges.csv'}: missing required column(s): {', '.join(missing_edge_columns)}. "
                "The edges CSV needs at least: source, target (plus optional connection_type, trust_level, weight, access_permissions)."
            )
    elif edges_filename:
        warnings.append("No edges file was provided, so the network will have nodes without connections.")

    if errors:
        return ImportResult(errors=errors, warnings=warnings)
    name = default_name.strip() or nodes_filename.rsplit(".", 1)[0] or "Imported Network"
    result = _build_network(name, default_description, raw_nodes, raw_edges, warnings)
    return result


def template_bytes(fmt: str) -> Tuple[bytes, str, str]:
    """Return (content, media_type, filename) for json or csv templates."""
    if fmt == "json":
        payload = json.dumps(TEMPLATE_JSON, indent=2).encode("utf-8")
        return payload, "application/json", "netrix-network-template.json"
    if fmt == "csv":
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("nodes.csv", TEMPLATE_NODES_CSV)
            archive.writestr("edges.csv", TEMPLATE_EDGES_CSV)
            archive.writestr(
                "README.txt",
                "Netrix AI CSV import template\n\n"
                "1. Fill nodes.csv. Required columns: name, node_type. id is optional and is used by edges as a reference.\n"
                "2. Fill edges.csv. Required columns: source, target. Reference a node id, or its exact name if id is blank.\n"
                "3. node_type values: " + ", ".join(NODE_TYPES) + ".\n"
                "4. connection_type values: " + ", ".join(CONNECTION_TYPES) + ".\n"
                "5. Separate multiple access_permissions with | (for example: sql|backup).\n"
                "6. Upload both files together in Networks & Import.\n",
            )
        return buffer.getvalue(), "application/zip", "netrix-csv-templates.zip"
    raise ValueError("Unsupported template format. Use 'json' or 'csv'.")
