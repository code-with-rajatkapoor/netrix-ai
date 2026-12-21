import networkx as nx
import numpy as np
import math
from typing import Dict, List, Optional, Any, Tuple
from copy import deepcopy
import logging

from app.models.network import (
    Node, Edge, Network, NodeType, ConnectionType, SecurityStatus,
    CentralityMetrics, AttackPathRequest, AttackPathResponse,
    RiskScoreRequest, RiskScoreResponse, RiskCategory,
    SimulationControl, SimulationCompareRequest, SimulationCompareResponse,
    DashboardStats
)

logger = logging.getLogger(__name__)

DEFAULT_RISK_WEIGHTS: Dict[str, float] = {
    "vulnerability": 0.30,
    "criticality": 0.25,
    "accessibility": 0.20,
    "privilege": 0.15,
    "impact": 0.10,
}

DEFAULT_EDGE_WEIGHT = 1.0
MIN_EDGE_WEIGHT = 0.1
MAX_EDGE_WEIGHT = 10.0
MAX_ALTERNATIVE_PATH_HOPS = 10


def _safe_edge_weight(value: Any) -> float:
    """Return a positive edge weight for Dijkstra. Bad values fall back to 1.0."""
    try:
        weight = float(value)
    except (TypeError, ValueError):
        return DEFAULT_EDGE_WEIGHT
    if not math.isfinite(weight) or weight <= 0:
        return DEFAULT_EDGE_WEIGHT
    return min(MAX_EDGE_WEIGHT, max(MIN_EDGE_WEIGHT, weight))


class GraphEngine:
    """Core mathematical engine for network graph analysis using NetworkX."""

    def __init__(self, max_nodes: int = 500, max_edges: int = 2000):
        self.max_nodes = max_nodes
        self.max_edges = max_edges
        self.graph: Optional[nx.DiGraph] = None
        self.node_map: Dict[str, Node] = {}
        self.edge_map: Dict[str, Edge] = {}

    def build_graph(self, network: Network) -> nx.DiGraph:
        """Build NetworkX DiGraph from Network model."""
        self.graph = nx.DiGraph()
        self.node_map = {node.id: node for node in network.nodes}
        self.edge_map = {edge.id: edge for edge in network.edges}

        # Add nodes with attributes
        for node in network.nodes:
            self.graph.add_node(
                node.id,
                name=node.name,
                node_type=node.node_type.value,
                ip_address=node.ip_address,
                security_status=node.security_status.value,
                criticality=node.criticality,
                vulnerability_severity=node.vulnerability_severity,
                privilege_exposure=node.privilege_exposure,
                impact=node.impact,
                metadata=node.metadata,
            )

        # Add edges with attributes
        for edge in network.edges:
            if edge.source_id in self.node_map and edge.target_id in self.node_map:
                self.graph.add_edge(
                    edge.source_id,
                    edge.target_id,
                    id=edge.id,
                    connection_type=edge.connection_type.value,
                    trust_level=edge.trust_level,
                    access_permissions=edge.access_permissions,
                    weight=_safe_edge_weight(edge.weight),
                    metadata=edge.metadata,
                )

        return self.graph

    def calculate_centrality(self) -> CentralityMetrics:
        """Calculate all centrality metrics for the graph.

        Weight semantics:

        - Degree centrality: unweighted (topology only).
        - Betweenness centrality: weight treated as *distance* (lower weight = shorter path = higher centrality).
        - Closeness centrality: weight treated as *distance* (lower weight = closer = higher centrality).
        - Eigenvector centrality: weight treated as *connection strength* (higher weight = stronger link = higher centrality).

        Note: betweenness and closeness invert the attack-path weight model (where lower weight = more
        concerning), while eigenvector treats weight as strength directly. Eigenvector values are
        informational only — they are stored in ``centrality_scores`` but are NOT used in the risk
        scoring formula (which uses only degree, betweenness, and closeness for accessibility).
        """
        if not self.graph or self.graph.number_of_nodes() == 0:
            return CentralityMetrics()

        metrics = CentralityMetrics()

        try:
            # Degree Centrality
            metrics.degree_centrality = nx.degree_centrality(self.graph)
        except Exception as e:
            logger.warning(f"Degree centrality calculation failed: {e}")

        try:
            # Betweenness Centrality
            metrics.betweenness_centrality = nx.betweenness_centrality(
                self.graph, weight="weight", normalized=True
            )
        except Exception as e:
            logger.warning(f"Betweenness centrality calculation failed: {e}")

        try:
            # Closeness Centrality
            metrics.closeness_centrality = nx.closeness_centrality(
                self.graph, distance="weight"
            )
        except Exception as e:
            logger.warning(f"Closeness centrality calculation failed: {e}")

        try:
            # Eigenvector Centrality (may fail for disconnected graphs)
            metrics.eigenvector_centrality = nx.eigenvector_centrality(
                self.graph, weight="weight", max_iter=1000, tol=1e-6
            )
        except Exception as e:
            logger.warning(f"Eigenvector centrality calculation failed: {e}")
            metrics.eigenvector_centrality = {}

        return metrics

    def update_node_centrality(self, network: Network, metrics: CentralityMetrics) -> Network:
        """Update network nodes with calculated centrality scores."""
        updated_network = deepcopy(network)
        for node in updated_network.nodes:
            node.centrality_scores = {
                "degree": metrics.degree_centrality.get(node.id, 0.0),
                "betweenness": metrics.betweenness_centrality.get(node.id, 0.0),
                "closeness": metrics.closeness_centrality.get(node.id, 0.0),
                "eigenvector": metrics.eigenvector_centrality.get(node.id, 0.0),
            }
            node.connected_node_ids = list(self.graph.successors(node.id)) + list(self.graph.predecessors(node.id))
        return updated_network

    def calculate_risk_score(
        self,
        node: Node,
        centrality: CentralityMetrics,
        custom_weights: Optional[Dict[str, float]] = None,
    ) -> Tuple[float, RiskCategory, Dict[str, float]]:
        """Calculate explainable risk score for a node."""
        # Default weights (configurable through Settings). Normalize to a sum
        # of 1 so scores always stay on the 0-100 scale.
        weights = dict(DEFAULT_RISK_WEIGHTS)
        if custom_weights:
            for key in DEFAULT_RISK_WEIGHTS:
                if key in custom_weights:
                    try:
                        value = float(custom_weights[key])
                    except (TypeError, ValueError):
                        continue
                    if value >= 0:
                        weights[key] = value
        weight_sum = sum(weights.values())
        if weight_sum > 0:
            weights = {key: value / weight_sum for key, value in weights.items()}
        else:
            weights = dict(DEFAULT_RISK_WEIGHTS)

        # Normalize centrality to 0-100 scale
        degree_norm = centrality.degree_centrality.get(node.id, 0.0) * 100
        betweenness_norm = centrality.betweenness_centrality.get(node.id, 0.0) * 100
        closeness_norm = centrality.closeness_centrality.get(node.id, 0.0) * 100

        # Accessibility = average of normalized centralities
        accessibility = (degree_norm + betweenness_norm + closeness_norm) / 3

        components = {
            "vulnerability": node.vulnerability_severity * weights["vulnerability"],
            "criticality": node.criticality * weights["criticality"],
            "accessibility": accessibility * weights["accessibility"],
            "privilege": node.privilege_exposure * weights["privilege"],
            "impact": node.impact * weights["impact"],
        }

        risk_score = sum(components.values())

        # Determine risk category
        if risk_score >= 75:
            risk_category = RiskCategory.CRITICAL
        elif risk_score >= 50:
            risk_category = RiskCategory.HIGH
        elif risk_score >= 25:
            risk_category = RiskCategory.MEDIUM
        else:
            risk_category = RiskCategory.LOW

        return risk_score, risk_category, components

    def update_all_risk_scores(
        self, network: Network, centrality: CentralityMetrics, custom_weights: Optional[Dict[str, float]] = None
    ) -> Network:
        """Update risk scores for all nodes in the network."""
        updated_network = deepcopy(network)
        for node in updated_network.nodes:
            risk_score, risk_category, components = self.calculate_risk_score(
                node, centrality, custom_weights
            )
            node.risk_score = risk_score
            node.risk_category = risk_category
        return updated_network

    def find_attack_paths(
        self, request: AttackPathRequest
    ) -> AttackPathResponse:
        """Find weighted attack paths between entry and target nodes."""
        assumptions = [
            "Paths represent theoretical connectivity based on network topology",
            "Edge weights represent simulated security assumptions (lower = more concerning)",
            "The first path is the weighted shortest path found with Dijkstra's algorithm",
            "Other paths are alternative routes, ordered by weighted cost",
            "Actual exploitability requires vulnerability validation",
            "Paths do not guarantee real-world attack success",
        ]

        def empty_response(recommendation: str) -> AttackPathResponse:
            return AttackPathResponse(
                paths=[],
                entry_node_id=request.entry_node_id,
                target_node_id=request.target_node_id,
                total_paths_found=0,
                assumptions=assumptions,
                defensive_recommendations=[recommendation],
            )

        if not self.graph:
            return empty_response("No network graph is available for analysis")

        if request.entry_node_id not in self.graph or request.target_node_id not in self.graph:
            return empty_response("Entry or target node was not found in this network")

        if request.entry_node_id == request.target_node_id:
            return empty_response("Entry and target nodes must be different")

        try:
            # Lateral movement can go both ways, so treat the graph as undirected.
            undirected_graph = self.graph.to_undirected()
            for _u, _v, edge_data in undirected_graph.edges(data=True):
                edge_data["weight"] = _safe_edge_weight(edge_data.get("weight", DEFAULT_EDGE_WEIGHT))

            if not nx.has_path(undirected_graph, request.entry_node_id, request.target_node_id):
                return empty_response("No path exists between entry and target nodes")

            # Dijkstra gives the lowest total weighted cost.
            shortest_path = nx.dijkstra_path(
                undirected_graph,
                source=request.entry_node_id,
                target=request.target_node_id,
                weight="weight",
            )
            shortest_cost = nx.dijkstra_path_length(
                undirected_graph,
                source=request.entry_node_id,
                target=request.target_node_id,
                weight="weight",
            )

            selected_paths: List[Tuple[List[str], str, str]] = [
                (shortest_path, "weighted_shortest", "Weighted shortest path")
            ]
            seen_paths = {tuple(shortest_path)}

            if request.max_paths > 1:
                # Yen's algorithm yields simple paths from cheapest to most expensive.
                candidates = nx.shortest_simple_paths(
                    undirected_graph,
                    source=request.entry_node_id,
                    target=request.target_node_id,
                    weight="weight",
                )
                examined = 0
                for candidate in candidates:
                    examined += 1
                    if (
                        tuple(candidate) not in seen_paths
                        and len(candidate) - 1 <= MAX_ALTERNATIVE_PATH_HOPS
                    ):
                        seen_paths.add(tuple(candidate))
                        selected_paths.append((candidate, "alternative", "Alternative path"))
                    if len(selected_paths) >= request.max_paths or examined >= request.max_paths * 3:
                        break

            path_data = []
            for index, (path, path_type, label) in enumerate(selected_paths):
                data = self._build_path_data(path, undirected_graph, path_type, label)
                if index == 0:
                    data["cost"] = round(shortest_cost, 4)
                path_data.append(data)

            paths = path_data[:request.max_paths]
            defensive_recommendations = self._generate_defensive_recommendations(paths)

            return AttackPathResponse(
                paths=paths,
                entry_node_id=request.entry_node_id,
                target_node_id=request.target_node_id,
                total_paths_found=len(paths),
                assumptions=assumptions,
                defensive_recommendations=defensive_recommendations,
            )

        except nx.NetworkXNoPath:
            return empty_response("No path exists between entry and target nodes")
        except nx.NodeNotFound:
            return empty_response("Entry or target node was not found in this network")
        except Exception as e:
            logger.error(f"Attack path calculation failed: {e}")
            return empty_response(f"Analysis error: {str(e)}")

    def _build_path_data(
        self,
        path: List[str],
        graph: nx.Graph,
        path_type: str,
        label: str,
    ) -> Dict[str, Any]:
        """Build one path result with edge weights and running cost."""
        path_nodes = []
        path_edges = []
        total_cost = 0.0

        for i in range(len(path) - 1):
            u, v = path[i], path[i + 1]
            edge_info = graph.get_edge_data(u, v) or {}
            weight = _safe_edge_weight(edge_info.get("weight", DEFAULT_EDGE_WEIGHT))
            total_cost += weight
            path_edges.append({
                "source": u,
                "target": v,
                "connection_type": edge_info.get("connection_type", "network"),
                "trust_level": edge_info.get("trust_level", 50),
                "weight": weight,
                "cumulative_cost": round(total_cost, 4),
            })

        for node_id in path:
            node = self.node_map.get(node_id)
            if node:
                path_nodes.append({
                    "id": node.id,
                    "name": node.name,
                    "type": node.node_type.value,
                    "risk_score": node.risk_score,
                    "risk_category": node.risk_category.value,
                })

        return {
            "nodes": path_nodes,
            "edges": path_edges,
            "length": len(path) - 1,
            "cost": round(total_cost, 4),
            "risk_score": sum(n.get("risk_score", 0) for n in path_nodes) / max(len(path_nodes), 1),
            "path_type": path_type,
            "label": label,
        }

    def _generate_defensive_recommendations(self, paths: List[Dict]) -> List[str]:
        """Generate defensive recommendations based on attack paths."""
        recommendations = []

        if not paths:
            return ["No attack paths found - network appears segmented"]

        # Find high-risk intermediate nodes
        intermediate_nodes = {}
        for path in paths:
            for node in path["nodes"][1:-1]:  # Exclude entry and target
                nid = node["id"]
                if nid not in intermediate_nodes:
                    intermediate_nodes[nid] = {"count": 0, "max_risk": 0, "name": node["name"]}
                intermediate_nodes[nid]["count"] += 1
                intermediate_nodes[nid]["max_risk"] = max(
                    intermediate_nodes[nid]["max_risk"], node["risk_score"]
                )

        # Sort by frequency and risk
        sorted_intermediates = sorted(
            intermediate_nodes.items(),
            key=lambda x: (x[1]["count"], x[1]["max_risk"]),
            reverse=True,
        )

        for nid, info in sorted_intermediates[:3]:
            recommendations.append(
                f"Consider isolating or hardening '{info['name']}' - appears in {info['count']} attack paths with risk {info['max_risk']:.1f}"
            )

        # Find weak edges
        edge_risk = {}
        for path in paths:
            for edge in path["edges"]:
                eid = f"{edge['source']}->{edge['target']}"
                if eid not in edge_risk:
                    edge_risk[eid] = {"count": 0, "min_trust": 100, "type": edge["connection_type"]}
                edge_risk[eid]["count"] += 1
                edge_risk[eid]["min_trust"] = min(edge_risk[eid]["min_trust"], edge["trust_level"])

        sorted_edges = sorted(edge_risk.items(), key=lambda x: (x[1]["count"], x[1]["min_trust"]))
        for eid, info in sorted_edges[:2]:
            recommendations.append(
                f"Review connection {eid} ({info['type']}) - used in {info['count']} paths, trust level {info['min_trust']}"
            )

        recommendations.append("Implement network segmentation to reduce attack surface")
        recommendations.append("Apply principle of least privilege to high-risk nodes")
        recommendations.append("Deploy monitoring on identified critical paths")

        return recommendations

    def simulate_control(
        self, network: Network, control: SimulationControl
    ) -> Network:
        """Apply a simulated defensive control to a copy of the network."""
        updated_network = deepcopy(network)

        if control.control_type == "isolate_node" and control.target_node_id:
            # Remove all edges to/from this node
            updated_network.edges = [
                e for e in updated_network.edges
                if e.source_id != control.target_node_id and e.target_id != control.target_node_id
            ]
            # Update node status
            for node in updated_network.nodes:
                if node.id == control.target_node_id:
                    node.security_status = SecurityStatus.SECURE
                    node.metadata["isolated"] = True

        elif control.control_type == "restrict_connection" and control.target_edge_id:
            # Remove specific edge
            updated_network.edges = [
                e for e in updated_network.edges if e.id != control.target_edge_id
            ]

        elif control.control_type == "reduce_permissions" and control.target_node_id:
            # Reduce privilege exposure and trust levels on connected edges
            for node in updated_network.nodes:
                if node.id == control.target_node_id:
                    node.privilege_exposure = max(0, node.privilege_exposure - 30)
                    node.metadata["permissions_reduced"] = True
            for edge in updated_network.edges:
                if edge.source_id == control.target_node_id or edge.target_id == control.target_node_id:
                    edge.trust_level = max(10, edge.trust_level - 20)
                    edge.weight = min(10.0, edge.weight * 1.5)  # Increase cost

        elif control.control_type == "add_firewall" and control.target_edge_id:
            # Add firewall node in the middle of an edge
            for edge in updated_network.edges:
                if edge.id == control.target_edge_id:
                    # This is a simplified version - in reality would split the edge
                    edge.trust_level = max(5, edge.trust_level - 40)
                    edge.weight = min(10.0, edge.weight * 2.0)
                    edge.metadata["firewall_added"] = True

        elif control.control_type == "strengthen_config" and control.target_node_id:
            # Improve node security
            for node in updated_network.nodes:
                if node.id == control.target_node_id:
                    node.vulnerability_severity = max(0, node.vulnerability_severity - 40)
                    node.security_status = SecurityStatus.LOW_RISK
                    node.metadata["hardened"] = True

        return updated_network

    def compare_networks(
        self, original: Network, modified: Network, custom_weights: Optional[Dict[str, float]] = None
    ) -> SimulationCompareResponse:
        """Compare two network states before and after simulation."""
        # Rebuild graphs for both
        self.build_graph(original)
        orig_centrality = self.calculate_centrality()
        orig_with_risk = self.update_all_risk_scores(original, orig_centrality, custom_weights)

        self.build_graph(modified)
        mod_centrality = self.calculate_centrality()
        mod_with_risk = self.update_all_risk_scores(modified, mod_centrality, custom_weights)

        # Calculate attack paths for both (using a default entry/target if available)
        orig_paths = 0
        mod_paths = 0

        # Find critical nodes
        orig_critical = [n for n in orig_with_risk.nodes if n.risk_category == RiskCategory.CRITICAL]
        mod_critical = [n for n in mod_with_risk.nodes if n.risk_category == RiskCategory.CRITICAL]

        orig_high = [n for n in orig_with_risk.nodes if n.risk_category == RiskCategory.HIGH]
        mod_high = [n for n in mod_with_risk.nodes if n.risk_category == RiskCategory.HIGH]

        # Overall risk score (average of all nodes)
        orig_avg_risk = sum(n.risk_score for n in orig_with_risk.nodes) / max(len(orig_with_risk.nodes), 1)
        mod_avg_risk = sum(n.risk_score for n in mod_with_risk.nodes) / max(len(mod_with_risk.nodes), 1)

        # Per-node risk values before and after, keyed by node id.
        orig_risk_by_id = {n.id: n for n in orig_with_risk.nodes}
        mod_risk_by_id = {n.id: n for n in mod_with_risk.nodes}
        node_changes = []
        for node_id, before_node in orig_risk_by_id.items():
            after_node = mod_risk_by_id.get(node_id)
            after_score = after_node.risk_score if after_node else 0.0
            node_changes.append({
                "id": node_id,
                "name": before_node.name,
                "type": before_node.node_type.value,
                "before_risk_score": round(before_node.risk_score, 2),
                "after_risk_score": round(after_score, 2),
                "before_risk_category": before_node.risk_category.value,
                "after_risk_category": (
                    after_node.risk_category.value if after_node else "low"
                ),
                "delta": round(after_score - before_node.risk_score, 2),
            })
        node_changes.sort(key=lambda item: item["delta"])

        return SimulationCompareResponse(
            before={
                "total_nodes": len(original.nodes),
                "total_edges": len(original.edges),
                "critical_risk_nodes": len(orig_critical),
                "high_risk_nodes": len(orig_high),
                "average_risk_score": round(orig_avg_risk, 2),
                "overall_risk_score": round(orig_avg_risk, 2),
            },
            after={
                "total_nodes": len(modified.nodes),
                "total_edges": len(modified.edges),
                "critical_risk_nodes": len(mod_critical),
                "high_risk_nodes": len(mod_high),
                "average_risk_score": round(mod_avg_risk, 2),
                "overall_risk_score": round(mod_avg_risk, 2),
            },
            node_changes=node_changes,
            improvement={
                "risk_reduction": round(orig_avg_risk - mod_avg_risk, 2),
                "critical_nodes_removed": len(orig_critical) - len(mod_critical),
                "high_nodes_reduced": len(orig_high) - len(mod_high),
                "edges_removed": len(original.edges) - len(modified.edges),
                "risk_reduction_percent": round(
                    ((orig_avg_risk - mod_avg_risk) / max(orig_avg_risk, 0.01)) * 100, 1
                ),
            },
        )

    def analyze_resilience(self) -> Dict[str, Any]:
        """Analyze network resilience - bridges, articulation points, components."""
        if not self.graph or self.graph.number_of_nodes() == 0:
            return {"components": 0, "bridges": [], "articulation_points": []}

        # Convert to undirected for connectivity analysis
        undirected = self.graph.to_undirected()

        results = {
            "components": nx.number_connected_components(undirected),
            "bridges": list(nx.bridges(undirected)) if undirected.number_of_edges() > 0 else [],
            "articulation_points": list(nx.articulation_points(undirected)) if undirected.number_of_nodes() > 0 else [],
        }

        # Single points of failure (nodes whose removal increases components)
        spof = []
        original_components = results["components"]
        for node in undirected.nodes():
            temp_graph = undirected.copy()
            temp_graph.remove_node(node)
            new_components = nx.number_connected_components(temp_graph)
            if new_components > original_components:
                node_data = self.node_map.get(node, {})
                spof.append({
                    "node_id": node,
                    "name": node_data.get("name", node) if hasattr(node_data, 'get') else node,
                    "components_created": new_components,
                })

        results["single_points_of_failure"] = spof

        return results

    def calculate_dashboard_stats(self, network: Network, centrality: CentralityMetrics) -> DashboardStats:
        """Calculate dashboard statistics from network and centrality."""
        critical_nodes = [n for n in network.nodes if n.risk_category == RiskCategory.CRITICAL]
        high_nodes = [n for n in network.nodes if n.risk_category == RiskCategory.HIGH]

        # Risk distribution
        risk_dist = {}
        for cat in RiskCategory:
            risk_dist[cat.value] = len([n for n in network.nodes if n.risk_category == cat])

        # Node category distribution
        cat_dist = {}
        for nt in NodeType:
            cat_dist[nt.value] = len([n for n in network.nodes if n.node_type == nt])

        # Most critical node (highest risk score)
        most_critical = None
        if network.nodes:
            top_node = max(network.nodes, key=lambda n: n.risk_score)
            most_critical = {
                "id": top_node.id,
                "name": top_node.name,
                "type": top_node.node_type.value,
                "risk_score": top_node.risk_score,
                "risk_category": top_node.risk_category.value,
            }

        # Overall network risk score (weighted average)
        total_risk = sum(n.risk_score for n in network.nodes)
        overall_risk = total_risk / max(len(network.nodes), 1)

        # Network security health (inverse of risk, 0-100)
        health = max(0, 100 - overall_risk)

        return DashboardStats(
            total_assets=len(network.nodes),
            total_connections=len(network.edges),
            critical_risk_assets=len(critical_nodes),
            high_risk_assets=len(high_nodes),
            overall_risk_score=round(overall_risk, 2),
            potential_attack_paths=0,  # Calculated on demand
            most_critical_node=most_critical,
            risk_distribution=risk_dist,
            node_category_distribution=cat_dist,
            network_security_health=round(health, 1),
        )


def create_demo_network() -> Network:
    """Create a realistic synthetic enterprise network for demo."""
    from uuid import uuid4
    import random

    nodes = []
    edges = []

    # Define node templates
    node_templates = [
        # Workstations
        {"name": "WS-Finance-01", "type": NodeType.WORKSTATION, "ip": "10.0.1.10", "criticality": 30, "vuln": 40, "priv": 20, "impact": 40},
        {"name": "WS-HR-01", "type": NodeType.WORKSTATION, "ip": "10.0.1.11", "criticality": 25, "vuln": 35, "priv": 15, "impact": 35},
        {"name": "WS-Eng-01", "type": NodeType.WORKSTATION, "ip": "10.0.1.12", "criticality": 40, "vuln": 50, "priv": 30, "impact": 50},  # Overly connected
        {"name": "WS-Eng-02", "type": NodeType.WORKSTATION, "ip": "10.0.1.13", "criticality": 35, "vuln": 30, "priv": 20, "impact": 40},
        {"name": "WS-Mktg-01", "type": NodeType.WORKSTATION, "ip": "10.0.1.14", "criticality": 20, "vuln": 25, "priv": 10, "impact": 30},

        # Servers
        {"name": "SRV-Web-01", "type": NodeType.SERVER, "ip": "10.0.2.10", "criticality": 70, "vuln": 45, "priv": 40, "impact": 75},
        {"name": "SRV-App-01", "type": NodeType.SERVER, "ip": "10.0.2.11", "criticality": 80, "vuln": 40, "priv": 50, "impact": 85},  # Insufficiently segmented
        {"name": "SRV-App-02", "type": NodeType.SERVER, "ip": "10.0.2.12", "criticality": 75, "vuln": 35, "priv": 45, "impact": 80},
        {"name": "SRV-DC-01", "type": NodeType.SERVER, "ip": "10.0.2.13", "criticality": 95, "vuln": 30, "priv": 60, "impact": 95},  # Domain controller

        # Databases
        {"name": "DB-Prod-01", "type": NodeType.DATABASE, "ip": "10.0.3.10", "criticality": 90, "vuln": 55, "priv": 70, "impact": 95},  # Unnecessarily exposed
        {"name": "DB-Dev-01", "type": NodeType.DATABASE, "ip": "10.0.3.11", "criticality": 40, "vuln": 30, "priv": 25, "impact": 50},

        # Firewalls
        {"name": "FW-Perimeter", "type": NodeType.FIREWALL, "ip": "10.0.0.1", "criticality": 85, "vuln": 20, "priv": 30, "impact": 90},
        {"name": "FW-Internal", "type": NodeType.FIREWALL, "ip": "10.0.0.2", "criticality": 80, "vuln": 15, "priv": 25, "impact": 85},

        # Routers
        {"name": "RT-Core-01", "type": NodeType.ROUTER, "ip": "10.0.0.10", "criticality": 90, "vuln": 25, "priv": 35, "impact": 95},
        {"name": "RT-DMZ-01", "type": NodeType.ROUTER, "ip": "10.0.0.11", "criticality": 70, "vuln": 30, "priv": 30, "impact": 75},

        # Cloud Services
        {"name": "Cloud-AWS-Prod", "type": NodeType.CLOUD_SERVICE, "ip": "54.200.1.1", "criticality": 85, "vuln": 40, "priv": 50, "impact": 90},
        {"name": "Cloud-Azure-Backup", "type": NodeType.CLOUD_SERVICE, "ip": "40.120.1.1", "criticality": 60, "vuln": 35, "priv": 40, "impact": 70},

        # User Accounts
        {"name": "Admin-Root", "type": NodeType.USER_ACCOUNT, "ip": "", "criticality": 95, "vuln": 60, "priv": 90, "impact": 100},  # Excessive permissions
        {"name": "SVC-Account-01", "type": NodeType.USER_ACCOUNT, "ip": "", "criticality": 70, "vuln": 45, "priv": 65, "impact": 80},
        {"name": "User-JohnD", "type": NodeType.USER_ACCOUNT, "ip": "", "criticality": 30, "vuln": 20, "priv": 15, "impact": 40},

        # Critical Infrastructure
        {"name": "SCADA-Main", "type": NodeType.CRITICAL_INFRASTRUCTURE, "ip": "10.0.4.10", "criticality": 100, "vuln": 50, "priv": 55, "impact": 100},  # Weakly protected
    ]

    for i, tmpl in enumerate(node_templates):
        node = Node(
            id=str(uuid4()),
            name=tmpl["name"],
            node_type=tmpl["type"],
            ip_address=tmpl["ip"],
            criticality=tmpl["criticality"],
            vulnerability_severity=tmpl["vuln"],
            privilege_exposure=tmpl["priv"],
            impact=tmpl["impact"],
            security_status=SecurityStatus.SECURE,
            metadata={"demo": True, "description": f"Demo {tmpl['type'].value}"},
        )
        nodes.append(node)

    # Create edges with intentional weak configurations
    node_ids = [n.id for n in nodes]
    node_names = {n.name: n.id for n in nodes}

    edge_templates = [
        # Perimeter
        ("FW-Perimeter", "RT-Core-01", ConnectionType.NETWORK, 80, ["allow"], 1.0),
        ("RT-Core-01", "FW-Internal", ConnectionType.NETWORK, 75, ["allow"], 1.0),

        # DMZ
        ("FW-Perimeter", "SRV-Web-01", ConnectionType.NETWORK, 60, ["http", "https"], 2.0),  # Exposed web server
        ("FW-Perimeter", "RT-DMZ-01", ConnectionType.NETWORK, 70, ["allow"], 1.5),

        # Internal network
        ("FW-Internal", "SRV-App-01", ConnectionType.NETWORK, 50, ["app", "api"], 2.5),  # Insufficiently segmented
        ("FW-Internal", "SRV-App-02", ConnectionType.NETWORK, 55, ["app", "api"], 2.0),
        ("FW-Internal", "SRV-DC-01", ConnectionType.TRUST, 40, ["ldap", "kerberos", "dns"], 3.0),
        ("FW-Internal", "DB-Prod-01", ConnectionType.DATA, 30, ["sql", "admin"], 4.0),  # Unnecessarily exposed DB
        ("FW-Internal", "DB-Dev-01", ConnectionType.DATA, 60, ["sql"], 2.0),
        ("FW-Internal", "WS-Finance-01", ConnectionType.NETWORK, 70, ["rdp", "smb"], 1.5),
        ("FW-Internal", "WS-HR-01", ConnectionType.NETWORK, 70, ["rdp", "smb"], 1.5),
        ("FW-Internal", "WS-Eng-01", ConnectionType.NETWORK, 40, ["rdp", "smb", "ssh", "admin"], 3.5),  # Overly connected
        ("FW-Internal", "WS-Eng-02", ConnectionType.NETWORK, 65, ["rdp", "smb"], 1.5),
        ("FW-Internal", "WS-Mktg-01", ConnectionType.NETWORK, 70, ["rdp", "smb"], 1.5),
        ("FW-Internal", "SCADA-Main", ConnectionType.NETWORK, 45, ["modbus", "opc"], 3.0),  # Weakly protected

        # Server interconnections
        ("SRV-Web-01", "SRV-App-01", ConnectionType.DATA, 55, ["api"], 2.0),
        ("SRV-App-01", "DB-Prod-01", ConnectionType.DATA, 40, ["sql"], 3.0),  # App to exposed DB
        ("SRV-App-01", "DB-Dev-01", ConnectionType.DATA, 60, ["sql"], 2.0),
        ("SRV-App-01", "SRV-DC-01", ConnectionType.TRUST, 50, ["ldap"], 2.5),
        ("SRV-App-02", "DB-Prod-01", ConnectionType.DATA, 45, ["sql"], 2.5),
        ("SRV-App-02", "SRV-DC-01", ConnectionType.TRUST, 50, ["ldap"], 2.5),

        # Cloud connections
        ("FW-Perimeter", "Cloud-AWS-Prod", ConnectionType.CLOUD, 50, ["api", "vpn"], 2.5),
        ("Cloud-AWS-Prod", "DB-Prod-01", ConnectionType.DATA, 55, ["sql", "replication"], 3.0),
        ("Cloud-Azure-Backup", "DB-Prod-01", ConnectionType.DATA, 60, ["backup"], 2.0),

        # User account connections (trust relationships)
        ("Admin-Root", "SRV-DC-01", ConnectionType.ADMIN, 20, ["full"], 5.0),  # Excessive permissions
        ("Admin-Root", "SRV-App-01", ConnectionType.ADMIN, 25, ["full"], 4.5),
        ("Admin-Root", "DB-Prod-01", ConnectionType.ADMIN, 30, ["full"], 4.0),
        ("Admin-Root", "SCADA-Main", ConnectionType.ADMIN, 35, ["full"], 4.0),
        ("SVC-Account-01", "SRV-App-01", ConnectionType.TRUST, 40, ["service"], 3.0),
        ("SVC-Account-01", "DB-Prod-01", ConnectionType.DATA, 45, ["service"], 3.0),
        ("User-JohnD", "WS-Eng-01", ConnectionType.TRUST, 60, ["user"], 2.0),

        # Router connections
        ("RT-Core-01", "RT-DMZ-01", ConnectionType.NETWORK, 65, ["bgp", "ospf"], 1.5),
    ]

    for src_name, tgt_name, conn_type, trust, perms, weight in edge_templates:
        if src_name in node_names and tgt_name in node_names:
            edge = Edge(
                id=str(uuid4()),
                source_id=node_names[src_name],
                target_id=node_names[tgt_name],
                connection_type=conn_type,
                trust_level=trust,
                access_permissions=perms,
                weight=weight,
                metadata={"demo": True},
            )
            edges.append(edge)

    network = Network(
        id=str(uuid4()),
        name="Enterprise Demo Network",
        description="Synthetic enterprise network with intentional security weaknesses for demonstration",
        nodes=nodes,
        edges=edges,
        is_demo=True,
    )

    return network