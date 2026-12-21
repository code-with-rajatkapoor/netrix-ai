import asyncio
import json
import logging
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Dict, Optional

from app.core.config import get_settings
from app.models.network import (
    AIExplainRequest,
    AIExplainResponse,
    Network,
)

logger = logging.getLogger(__name__)
settings = get_settings()

# New Gemini Interactions API (google-genai SDK). The legacy
# google-generativeai SDK and models/gemini-2.5-flash are deprecated for new
# users; models/gemini-3.5-flash-lite is the current default.
from google import genai as _genai

MOCK_NOTICE = (
    "Built-in explanation. No AI model was called. Open Settings and add a Gemini API key for live AI output."
)
MOCK_REPORT_NOTICE = (
    "Built-in report template. No AI model was called. Open Settings and add a Gemini API key for an AI-written report."
)


class AIProviderError(RuntimeError):
    """Error that should be shown to the user instead of silently falling back."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


@dataclass
class AIReport:
    """Generated report plus the provider details shown in the UI."""

    report: str
    provider: str
    model: Optional[str] = None
    is_fallback: bool = False
    notice: str = ""


def _sanitize_error(exc: Exception, secret: Optional[str] = None) -> str:
    message = str(exc) or exc.__class__.__name__
    if secret:
        message = message.replace(secret, "[redacted]")
    message = " ".join(message.split())
    return message[:360]


class AIProvider(ABC):
    """Abstract base class for AI providers."""

    @abstractmethod
    async def explain(self, request: AIExplainRequest) -> AIExplainResponse:
        pass

    @abstractmethod
    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> AIReport:
        pass


class MockAIProvider(AIProvider):
    """Built-in rule-based provider. It is clearly labelled as non-AI output."""

    def _find_node_in_context(self, context: Dict, query: str) -> Optional[Dict]:
        """Find relevant node from nodes_summary based on query."""
        nodes_summary = context.get("nodes_summary", [])
        query_lower = query.lower()

        for node in nodes_summary:
            if node["name"].lower() in query_lower:
                return node

        if nodes_summary:
            return max(nodes_summary, key=lambda n: n.get("risk_score", 0))
        return None

    def _response(self, explanation: str, sources: list[str], confidence: float) -> AIExplainResponse:
        return AIExplainResponse(
            explanation=explanation,
            sources=sources,
            confidence=confidence,
            provider="mock",
            model="built-in",
            is_fallback=True,
            notice=MOCK_NOTICE,
        )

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

            return self._response(
                explanation,
                ["Graph centrality calculations", "Risk scoring model", "Network topology analysis"],
                0.9,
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
                    for node in path.get("nodes", [])[1:-1]:
                        if node.get("risk_score", 0) > 50:
                            explanation += f"  ⚠️ **{node.get('name')}** — {node.get('risk_category', '').upper()} risk ({node.get('risk_score', 0):.1f})\n"
                explanation += "\n**Assumptions:** Paths represent theoretical connectivity based on topology and simulated edge weights. Real exploitability requires validated vulnerabilities."
                explanation += "\n\n**Recommendation:** Focus defensive controls on high-risk intermediate nodes and weak trust relationships."

            return self._response(
                explanation,
                ["Attack path analysis (Yen's algorithm approximation)", "Weighted shortest path (Dijkstra)", "Risk scoring model"],
                0.85,
            )

        # Simulation comparison
        if "simulation" in query or ("before" in query and "after" in query):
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

            return self._response(
                explanation,
                ["Simulation comparison engine", "Risk scoring model", "Graph centrality recalculation"],
                0.9,
            )

        # General fallback
        explanation = "I can explain:\n"
        explanation += "• Why a specific node is considered risky (reference its centrality metrics and risk factors)\n"
        explanation += "• What attack paths mean and which intermediate nodes are most concerning\n"
        explanation += "• How simulated defensive controls change the risk landscape\n"
        explanation += "• Graph theory metrics in plain language\n\n"
        explanation += "Please select a node or ask a specific question about the analysis results."

        return self._response(explanation, ["Netrix AI knowledge base"], 0.7)

    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> AIReport:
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
        return AIReport(
            report=report,
            provider="mock",
            model="built-in",
            is_fallback=True,
            notice=MOCK_REPORT_NOTICE,
        )


class GeminiAIProvider(AIProvider):
    """Google Gemini AI provider using the Interactions API (google-genai SDK)."""

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.api_key = (cfg.get("gemini_api_key") or settings.gemini_api_key or "").strip()
        self.model_name = (
            cfg.get("gemini_model") or settings.gemini_model or "gemini-3.5-flash-lite"
        ).strip()
        self._client: Optional[_genai.Client] = None

    async def _get_client(self) -> _genai.Client:
        if not self.api_key:
            raise AIProviderError(
                "Gemini is selected, but no API key is set. Open Settings, paste a Google AI Studio key and save.",
                status_code=400,
            )
        if self._client is None:
            try:
                self._client = _genai.Client(api_key=self.api_key)
            except Exception as exc:
                detail = _sanitize_error(exc, self.api_key)
                logger.error("Failed to initialize Gemini client: %s", detail)
                raise AIProviderError(
                    f"Gemini client could not start: {detail}. Check the server logs and the google-genai package.",
                    status_code=502,
                ) from exc
        return self._client

    async def _generate(self, prompt: str) -> str:
        client = await self._get_client()
        try:
            # Interactions API is sync; run in a thread to avoid blocking the event loop.
            interaction = await asyncio.to_thread(
                client.interactions.create,
                model=self.model_name,
                input=prompt,
            )
        except Exception as exc:
            detail = _sanitize_error(exc, self.api_key)
            logger.error("Gemini API error (model=%s): %s", self.model_name, detail)
            raise AIProviderError(
                f"Gemini request failed for model '{self.model_name}': {detail}. "
                "Check that the API key is valid, the model name is available to your key, and the Generative Language API is enabled.",
                status_code=502,
            ) from exc
        try:
            text = (interaction.output_text or "").strip()
        except Exception:
            text = ""
        if not text:
            raise AIProviderError(
                f"Gemini returned an empty response for model '{self.model_name}'. "
                "The prompt may have been blocked by safety filters, or the model may not be available to your key.",
                status_code=502,
            )
        return text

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
        prompt = self._build_context_prompt(request)
        text = await self._generate(prompt)
        return AIExplainResponse(
            explanation=text,
            sources=["Gemini AI analysis", "Graph centrality calculations", "Risk scoring model"],
            confidence=0.85,
            provider="gemini",
            model=self.model_name,
            is_fallback=False,
            notice="",
        )

    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> AIReport:
        prompt = f"Generate a professional cybersecurity assessment report for network '{network.name}' "
        prompt += f"with {len(network.nodes)} assets and {len(network.edges)} connections. "
        prompt += f"Analysis data: {json.dumps(analysis, default=str)}. "
        prompt += "Include executive summary, key findings, risk assessment, and prioritized recommendations. "
        prompt += "Mark all findings as simulated/analysis-based, not confirmed breaches. "
        prompt += "Use clear markdown headings and plain English."
        text = await self._generate(prompt)
        return AIReport(
            report=text,
            provider="gemini",
            model=self.model_name,
            is_fallback=False,
            notice="",
        )


class OllamaAIProvider(AIProvider):
    """Local Ollama AI provider (development only)."""

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        cfg = config or {}
        self.base_url = (cfg.get("ollama_base_url") or settings.ollama_base_url).rstrip("/")
        self.model = cfg.get("ollama_model") or settings.ollama_model

    async def _generate(self, prompt: str) -> str:
        import httpx

        try:
            async with httpx.AsyncClient(timeout=settings.ai_request_timeout) as client:
                response = await client.post(
                    f"{self.base_url}/api/generate",
                    json={"model": self.model, "prompt": prompt, "stream": False},
                )
        except Exception as exc:
            raise AIProviderError(
                f"Ollama request failed at {self.base_url}: {_sanitize_error(exc)}. "
                "Ollama is available only when a local Ollama server is running.",
                status_code=502,
            ) from exc
        if response.status_code != 200:
            raise AIProviderError(
                f"Ollama returned HTTP {response.status_code}: {_sanitize_error(Exception(response.text))}",
                status_code=502,
            )
        text = (response.json().get("response") or "").strip()
        if not text:
            raise AIProviderError("Ollama returned an empty response.", status_code=502)
        return text

    async def explain(self, request: AIExplainRequest) -> AIExplainResponse:
        prompt = f"""You are Netrix AI, a cybersecurity analyst. Explain the following analysis results for a network security assessment.
User Question: {request.query}
Context: {json.dumps(request.context, default=str)}
Provide a clear explanation referencing specific metrics. Never fabricate vulnerabilities. Mark all findings as simulated."""
        text = await self._generate(prompt)
        return AIExplainResponse(
            explanation=text,
            sources=["Ollama local LLM", "Graph analysis"],
            confidence=0.8,
            provider="ollama",
            model=self.model,
            is_fallback=False,
            notice="",
        )

    async def generate_report(self, network: Network, analysis: Dict[str, Any]) -> AIReport:
        prompt = f"Generate a professional security report for {network.name} with analysis: {json.dumps(analysis, default=str)}"
        text = await self._generate(prompt)
        return AIReport(report=text, provider="ollama", model=self.model, is_fallback=False, notice="")


def get_ai_provider(config: Optional[Dict[str, Any]] = None) -> AIProvider:
    """Factory function to get the configured AI provider.

    A selected Gemini provider is returned even when the key is missing, so the
    API can return a clear configuration error instead of hiding it behind mock
    output.
    """
    cfg = config or {
        "provider": settings.ai_provider,
        "gemini_api_key": settings.gemini_api_key,
        "gemini_model": settings.gemini_model,
        "ollama_base_url": settings.ollama_base_url,
        "ollama_model": settings.ollama_model,
    }
    provider_name = str(cfg.get("provider") or settings.ai_provider or "mock").lower()

    if provider_name == "gemini":
        return GeminiAIProvider(cfg)
    if provider_name == "ollama":
        return OllamaAIProvider(cfg)
    return MockAIProvider()
