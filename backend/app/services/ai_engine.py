import json
import logging
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional

from app.core.config import get_settings
from app.models.network import (
    AIExplainRequest,
    AIExplainResponse,
    Network,
)

logger = logging.getLogger(__name__)
settings = get_settings()


class AIProvider(ABC):
    """Abstract base class for AI providers."""

    @abstractmethod
    async def explain(self, request: AIExplainRequest) -> AIExplainResponse:
        pass

    @abstractmethod
    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> str:
        pass


class MockAIProvider(AIProvider):
    """Mock AI provider for development and when API is unavailable."""

    def _find_node_in_context(self, context: Dict, query: str) -> Optional[Dict]:
        """Find relevant node from nodes_summary based on query."""
        nodes_summary = context.get("nodes_summary", [])
        query_lower = query.lower()
        
        # Try to find node by name mentioned in query
        for node in nodes_summary:
            if node["name"].lower() in query_lower:
                return node
        
        # If no match, return the highest risk node
        if nodes_summary:
            return max(nodes_summary, key=lambda n: n.get("risk_score", 0))
        return None

    async def explain(self, request: AIExplainRequest) -> AIExplainResponse:
        query = request.query.lower()
        context = request.context

        # Node explanation
        if "why is" in query and ("risky" in query or "critical" in query or "important" in query):
            node = self._find_node_in_context(context, query)
            if not node:
                node = {}

            node_name = node.get("name", "the selected node")
            node_type = node.get("type", "asset")
            risk_score = node.get("risk_score", 0)
            risk_category = node.get("risk_category", "unknown")
            degree = node.get("degree_centrality", 0)
            betweenness = node.get("betweenness_centrality", 0)
            closeness = node.get("closeness_centrality", 0)
            vuln = node.get("vulnerability_severity", 0)
            criticality = node.get("criticality", 0)
            connections = node.get("connections", 0)

            explanation = f"**{node_name}** ({node_type}) is classified as **{risk_category.upper()} RISK** (score: {risk_score:.1f}/100).\n\n"
            explanation += "**Mathematical Analysis:**\n"
            explanation += f"- **Degree Centrality**: {degree:.3f} — {connections} direct connections, indicating {'high' if degree > 0.3 else 'moderate' if degree > 0.1 else 'low'} connectivity\n"
            explanation += f"- **Betweenness Centrality**: {betweenness:.3f} — {'Frequently lies on critical paths between other nodes' if betweenness > 0.1 else 'Occasionally on paths' if betweenness > 0.01 else 'Rarely on critical paths'}\n"
            explanation += f"- **Closeness Centrality**: {closeness:.3f} — {'Can quickly reach other nodes' if closeness > 0.3 else 'Moderate reachability' if closeness > 0.1 else 'Limited reachability'}\n\n"
            explanation += "**Risk Factors:**\n"
            explanation += f"- Vulnerability Severity: {vuln}/100\n"
            explanation += f"- Asset Criticality: {criticality}/100\n"
            explanation += f"- Direct Connections: {connections}\n\n"
            explanation += "**Conclusion:** This node warrants priority attention due to its structural position and risk profile. Consider network segmentation, vulnerability patching, and enhanced monitoring."

            return AIExplainResponse(
                explanation=explanation,
                sources=["Graph centrality calculations", "Risk scoring model", "Network topology analysis"],
                confidence=0.9,
            )

        # Attack path explanation
        if "attack path" in query or "path" in query:
            paths = context.get("paths", [])
            entry = context.get("entry_node", "entry point")
            target = context.get("target_node", "critical asset")

            if not paths:
                explanation = f"No attack paths found between {entry} and {target}. The network appears well-segmented."
            else:
                explanation = f"Found **{len(paths)} potential attack path(s)** from **{entry}** to **{target}**.\n\n"
                for i, path in enumerate(paths[:3], 1):
                    node_names = " → ".join([n.get("name", n.get("id", "?")) for n in path.get("nodes", [])])
                    cost = path.get("cost", 0)
                    explanation += f"**Path {i}** (cost: {cost:.2f}): {node_names}\n"
                    # Highlight risky intermediates
                    for node in path.get("nodes", [])[1:-1]:
                        if node.get("risk_score", 0) > 50:
                            explanation += f"  ⚠️ **{node.get('name')}** — {node.get('risk_category', '').upper()} risk ({node.get('risk_score', 0):.1f})\n"
                explanation += "\n**Assumptions:** Paths represent theoretical connectivity based on topology and simulated edge weights. Real exploitability requires validated vulnerabilities."
                explanation += "\n\n**Recommendation:** Focus defensive controls on high-risk intermediate nodes and weak trust relationships."

            return AIExplainResponse(
                explanation=explanation,
                sources=["Attack path analysis (Yen's algorithm approximation)", "Weighted shortest path (Dijkstra)", "Risk scoring model"],
                confidence=0.85,
            )

        # Simulation comparison
        if "simulation" in query or "before" in query and "after" in query:
            before = context.get("before", {})
            after = context.get("after", {})
            improvement = context.get("improvement", {})

            explanation = "**Simulation Results: Before vs After**\n\n"
            explanation += f"**Risk Score**: {before.get('average_risk_score', 0):.1f} → {after.get('average_risk_score', 0):.1f} "
            explanation += f"(**{improvement.get('risk_reduction_percent', 0):.1f}% reduction**)\n\n"
            explanation += f"**Critical Nodes**: {before.get('critical_risk_nodes', 0)} → {after.get('critical_risk_nodes', 0)} "
            explanation += f"({improvement.get('critical_nodes_removed', 0)} removed)\n\n"
            explanation += f"**High-Risk Nodes**: {before.get('high_risk_nodes', 0)} → {after.get('high_risk_nodes', 0)} "
            explanation += f"({improvement.get('high_nodes_reduced', 0)} reduced)\n\n"
            explanation += f"**Edges Removed**: {improvement.get('edges_removed', 0)}\n\n"
            explanation += "**Interpretation:** The simulated defensive controls meaningfully reduce network risk exposure. "
            explanation += "However, residual risk remains — continuous monitoring and layered defenses are essential."

            return AIExplainResponse(
                explanation=explanation,
                sources=["Simulation comparison engine", "Risk scoring model", "Graph centrality recalculation"],
                confidence=0.9,
            )

        # General fallback
        explanation = "I can explain:\n"
        explanation += "• Why a specific node is considered risky (reference its centrality metrics and risk factors)\n"
        explanation += "• What attack paths mean and which intermediate nodes are most concerning\n"
        explanation += "• How simulated defensive controls change the risk landscape\n"
        explanation += "• Graph theory metrics in plain language\n\n"
        explanation += "Please select a node or ask a specific question about the analysis results."

        return AIExplainResponse(
            explanation=explanation,
            sources=["Netrix AI knowledge base"],
            confidence=0.7,
        )

    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> str:
        report = "# Netrix AI Security Assessment Report\n\n"
        report += f"**Network:** {network.name}\n"
        report += f"**Assets:** {len(network.nodes)} | **Connections:** {len(network.edges)}\n\n"
        report += "## Executive Summary\n"
        report += f"Overall Risk Score: {analysis.get('overall_risk_score', 0):.1f}/100\n\n"
        report += "## Key Findings\n"
        for finding in analysis.get("findings", []):
            report += f"- {finding}\n"
        report += "\n## Recommendations\n"
        for rec in analysis.get("recommendations", []):
            report += f"- {rec}\n"
        report += "\n---\n*Generated by Netrix AI — Mathematical analysis with AI explanation*"
        return report


class GeminiAIProvider(AIProvider):
    """Google Gemini AI provider."""

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.api_key = cfg.get("gemini_api_key") or settings.gemini_api_key
        self.model_name = cfg.get("gemini_model") or settings.gemini_model
        self._client = None

    async def _get_client(self):
        if self._client is None and self.api_key:
            try:
                import google.generativeai as genai
                genai.configure(api_key=self.api_key)
                self._client = genai.GenerativeModel(self.model_name)
            except Exception as e:
                logger.error(f"Failed to initialize Gemini client: {e}")
        return self._client

    def _build_context_prompt(self, request: AIExplainRequest) -> str:
        context = request.context
        prompt = "You are Netrix AI, a cybersecurity intelligence assistant. "
        prompt += "Explain security analysis results using ONLY the provided mathematical data. "
        prompt += "Never fabricate vulnerabilities or claim attacks occurred. "
        prompt += "Distinguish clearly between observed data and simulation assumptions.\n\n"
        prompt += f"User Question: {request.query}\n\n"
        prompt += "Analysis Context:\n"
        prompt += json.dumps(context, indent=2, default=str)
        prompt += "\n\nProvide a clear, professional explanation referencing specific metrics."
        return prompt

    async def explain(self, request: AIExplainRequest) -> AIExplainResponse:
        client = await self._get_client()
        if not client:
            # Fallback to mock
            mock = MockAIProvider()
            return await mock.explain(request)

        try:
            prompt = self._build_context_prompt(request)
            response = await client.generate_content_async(prompt)
            return AIExplainResponse(
                explanation=response.text,
                sources=["Gemini AI analysis", "Graph centrality calculations", "Risk scoring model"],
                confidence=0.85,
            )
        except Exception as e:
            logger.error(f"Gemini API error: {e}")
            mock = MockAIProvider()
            return await mock.explain(request)

    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> str:
        client = await self._get_client()
        if not client:
            mock = MockAIProvider()
            return await mock.generate_report(network, analysis)

        try:
            prompt = f"Generate a professional cybersecurity assessment report for network '{network.name}' "
            prompt += f"with {len(network.nodes)} assets and {len(network.edges)} connections. "
            prompt += f"Analysis data: {json.dumps(analysis, default=str)}. "
            prompt += "Include executive summary, key findings, risk assessment, and prioritized recommendations. "
            prompt += "Mark all findings as simulated/analysis-based, not confirmed breaches."
            response = await client.generate_content_async(prompt)
            return response.text
        except Exception as e:
            logger.error(f"Gemini report generation error: {e}")
            mock = MockAIProvider()
            return await mock.generate_report(network, analysis)


class OllamaAIProvider(AIProvider):
    """Local Ollama AI provider."""

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.base_url = cfg.get("ollama_base_url") or settings.ollama_base_url
        self.model = cfg.get("ollama_model") or settings.ollama_model

    async def explain(self, request: AIExplainRequest) -> AIExplainResponse:
        try:
            import httpx
            prompt = f"""You are Netrix AI, a cybersecurity analyst. Explain the following analysis results for a network security assessment.
User Question: {request.query}
Context: {json.dumps(request.context, default=str)}
Provide a clear explanation referencing specific metrics. Never fabricate vulnerabilities. Mark all findings as simulated."""

            async with httpx.AsyncClient(timeout=settings.ai_request_timeout) as client:
                response = await client.post(
                    f"{self.base_url}/api/generate",
                    json={"model": self.model, "prompt": prompt, "stream": False},
                )
                if response.status_code == 200:
                    data = response.json()
                    return AIExplainResponse(
                        explanation=data.get("response", "No response"),
                        sources=["Ollama local LLM", "Graph analysis"],
                        confidence=0.8,
                    )
        except Exception as e:
            logger.error(f"Ollama API error: {e}")

        mock = MockAIProvider()
        return await mock.explain(request)

    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> str:
        try:
            import httpx
            prompt = f"Generate a professional security report for {network.name} with analysis: {json.dumps(analysis, default=str)}"
            async with httpx.AsyncClient(timeout=settings.ai_request_timeout) as client:
                response = await client.post(
                    f"{self.base_url}/api/generate",
                    json={"model": self.model, "prompt": prompt, "stream": False},
                )
                if response.status_code == 200:
                    return response.json().get("response", "")
        except Exception as e:
            logger.error(f"Ollama report error: {e}")
        mock = MockAIProvider()
        return await mock.generate_report(network, analysis)


def get_ai_provider(config: Optional[Dict[str, Any]] = None) -> AIProvider:
    """Factory function to get the configured AI provider.

    `config` is the effective configuration (database settings merged with env),
    as returned by settings_store.get_ai_config.
    """
    cfg = config or {
        "provider": settings.ai_provider,
        "gemini_api_key": settings.gemini_api_key,
        "gemini_model": settings.gemini_model,
        "ollama_base_url": settings.ollama_base_url,
        "ollama_model": settings.ollama_model,
    }
    provider_name = str(cfg.get("provider") or settings.ai_provider or "mock").lower()

    if provider_name == "gemini" and cfg.get("gemini_api_key"):
        return GeminiAIProvider(cfg)
    elif provider_name == "ollama":
        return OllamaAIProvider(cfg)
    elif provider_name == "mock":
        return MockAIProvider()
    else:
        # Default to mock for safety
        logger.info(f"AI provider '{provider_name}' not configured or unavailable, using mock")
        return MockAIProvider()