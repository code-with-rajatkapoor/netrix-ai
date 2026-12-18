import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import {
  Sun,
  Moon,
  Save,
  Check,
  AlertCircle,
  Key,
  Server,
  Database,
  Zap,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';
import { cn } from '../utils/helpers';
import { settingsApi } from '../api/client';
import type { AIProviderName, AISettings } from '../types';

interface SettingsProps {
  networkId: string;
}

function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === 'string') return detail;
    if (err.response?.status === 403) {
      return 'Administrator access is required to change AI settings.';
    }
    if (err.response?.status === 401) {
      return 'Please sign in again.';
    }
    if (!err.response) return 'Cannot reach the API server.';
  }
  return 'Failed to update settings.';
}

export default function SettingsPage({ networkId: _networkId }: SettingsProps) {
  const [isDark, setIsDark] = useState(true);
  const [aiProvider, setAiProvider] = useState<AIProviderName>('mock');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState('llama3.2:3b');
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoCalculate, setAutoCalculate] = useState(() => localStorage.getItem('netrix_auto_centrality') !== 'false');
  const [highlightPaths, setHighlightPaths] = useState(() => localStorage.getItem('netrix_highlight_paths') !== 'false');
  const [showWeights, setShowWeights] = useState(false);
  const [weights, setWeights] = useState<Record<string, number>>({
    vulnerability: 0.30,
    criticality: 0.25,
    accessibility: 0.20,
    privilege: 0.15,
    impact: 0.10,
  });
  const [weightsSaving, setWeightsSaving] = useState(false);
  const [weightsError, setWeightsError] = useState<string | null>(null);
  const [weightsSaved, setWeightsSaved] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const applySettings = useCallback((data: AISettings) => {
    setAiProvider(data.provider);
    setKeyConfigured(data.gemini_api_key_set);
    setGeminiModel(data.gemini_model);
    setOllamaUrl(data.ollama_base_url);
    setOllamaModel(data.ollama_model);
  }, []);

  useEffect(() => {
    localStorage.setItem('netrix_auto_centrality', String(autoCalculate));
  }, [autoCalculate]);

  useEffect(() => {
    localStorage.setItem('netrix_highlight_paths', String(highlightPaths));
  }, [highlightPaths]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      setIsDark(savedTheme === 'dark');
    }

    let active = true;
    setIsLoading(true);
    settingsApi.getAI()
      .then((response) => {
        if (active) {
          applySettings(response.data);
          setLoadError(null);
          settingsApi.getRiskWeights().then((r) => {
            if (active) setWeights(r.data);
          }).catch(() => {});
        }
      })
      .catch((err) => {
        if (active) {
          setLoadError(getErrorMessage(err));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applySettings]);

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    setSaved(false);

    try {
      const response = await settingsApi.updateAI({
        provider: aiProvider,
        gemini_api_key: geminiApiKey.trim() || undefined,
        gemini_model: geminiModel.trim() || undefined,
        ollama_base_url: ollamaUrl.trim() || undefined,
        ollama_model: ollamaModel.trim() || undefined,
      });
      applySettings(response.data);
      setGeminiApiKey('');
      localStorage.setItem('theme', isDark ? 'dark' : 'light');
      document.documentElement.classList.toggle('dark', isDark);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveWeights = async () => {
    setWeightsSaving(true);
    setWeightsError(null);
    setWeightsSaved(false);
    try {
      const response = await settingsApi.updateRiskWeights(weights);
      setWeights(response.data);
      setWeightsSaved(true);
      setTimeout(() => setWeightsSaved(false), 2500);
    } catch (err) {
      setWeightsError(getErrorMessage(err));
    } finally {
      setWeightsSaving(false);
    }
  };

  const handleResetWeights = async () => {
    setWeightsSaving(true);
    setWeightsError(null);
    try {
      const response = await settingsApi.resetRiskWeights();
      setWeights(response.data);
    } catch (err) {
      setWeightsError(getErrorMessage(err));
    } finally {
      setWeightsSaving(false);
    }
  };

  const handleTestAI = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const response = await settingsApi.testAI();
      setAiTestResult({ ok: response.data.ok, message: response.data.message });
    } catch (err) {
      setAiTestResult({ ok: false, message: getErrorMessage(err) });
    } finally {
      setTestingAi(false);
    }
  };

  const isProductionBuild = import.meta.env.PROD;
  const availableProviders: AIProviderName[] = isProductionBuild ? ['mock', 'gemini'] : ['mock', 'gemini', 'ollama'];

  const aiDisabled = isLoading || Boolean(loadError);

  return (
    <>
    <div className="h-[calc(100vh-10rem)] bg-card border border-border rounded-xl overflow-hidden">
      <div className="p-4 border-b border-border bg-muted/30">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <SlidersHorizontal className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold">Settings</h2>
            <p className="text-sm text-muted-foreground">Configure application preferences</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto space-y-8">
          <section>
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Sun className="w-5 h-5" />
              Appearance
            </h3>
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Dark Mode</p>
                  <p className="text-sm text-muted-foreground">Use dark color scheme</p>
                </div>
                <button
                  onClick={() => setIsDark(!isDark)}
                  className={cn(
                    'relative w-12 h-7 rounded-full transition-colors',
                    isDark ? 'bg-primary' : 'bg-muted'
                  )}
                  role="switch"
                  aria-checked={isDark}
                >
                  <span className={cn(
                    'absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform',
                    isDark ? 'translate-x-5' : 'translate-x-0.5'
                  )}>
                    {isDark ? <Moon className="w-4 h-4 mx-auto mt-1" /> : <Sun className="w-4 h-4 mx-auto mt-1" />}
                  </span>
                </button>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Zap className="w-5 h-5" />
              AI Provider
            </h3>
            <div className="bg-card border border-border rounded-xl p-5 space-y-6">
              {isLoading && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading AI settings...
                </div>
              )}

              {loadError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{loadError}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-2">Provider</label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {availableProviders.map(provider => (
                    <button
                      key={provider}
                      disabled={aiDisabled}
                      onClick={() => setAiProvider(provider)}
                      className={cn(
                        'p-4 rounded-lg border-2 text-left transition-all disabled:opacity-60 disabled:cursor-not-allowed',
                        aiProvider === provider
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:border-primary/50'
                      )}
                    >
                      <p className="font-medium capitalize">{provider}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {provider === 'mock' && 'Built-in fallback (no API needed)'}
                        {provider === 'gemini' && 'Google Gemini API'}
                        {provider === 'ollama' && 'Local Ollama instance (dev only)'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {aiProvider === 'gemini' && (
                <div className="space-y-3 pt-4 border-t border-border">
                  <label className="block text-sm font-medium mb-1">Gemini API Key</label>
                  <div className="relative">
                    <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="password"
                      value={geminiApiKey}
                      disabled={aiDisabled}
                      onChange={e => setGeminiApiKey(e.target.value)}
                      placeholder={keyConfigured ? 'API key saved - leave blank to keep it' : 'Enter your Google Gemini API key'}
                      className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent disabled:opacity-60"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {keyConfigured ? 'A key is stored on the server and is never sent back to this page. ' : ''}
                    Get your API key from <a href="https://makersuite.google.com/app/apikey" target="_blank" rel="noopener" className="underline hover:text-primary">Google AI Studio</a>
                  </p>
                  <div>
                    <label className="block text-sm font-medium mb-1">Gemini Model</label>
                    <input
                      type="text"
                      value={geminiModel}
                      disabled={aiDisabled}
                      onChange={e => setGeminiModel(e.target.value)}
                      placeholder="gemini-2.5-flash"
                      className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              {aiProvider === 'ollama' && (
                <div className="space-y-3 pt-4 border-t border-border">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">Ollama URL</label>
                      <input
                        type="text"
                        value={ollamaUrl}
                        disabled={aiDisabled}
                        onChange={e => setOllamaUrl(e.target.value)}
                        placeholder="http://localhost:11434"
                        className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Model</label>
                      <input
                        type="text"
                        value={ollamaModel}
                        disabled={aiDisabled}
                        onChange={e => setOllamaModel(e.target.value)}
                        placeholder="llama3.2:3b"
                        className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent disabled:opacity-60"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Make sure Ollama is running locally. Install from <a href="https://ollama.ai" target="_blank" rel="noopener" className="underline hover:text-primary">ollama.ai</a>
                  </p>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={handleTestAI}
                  disabled={testingAi || aiDisabled}
                  className="px-3 py-2 text-sm border border-border rounded-lg hover:bg-accent transition-colors disabled:opacity-50"
                >
                  {testingAi ? 'Testing...' : 'Test AI connection'}
                </button>
                {aiTestResult && (
                  <span className={cn('text-sm', aiTestResult.ok ? 'text-green-600' : 'text-red-500')}>
                    {aiTestResult.message}
                  </span>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 text-red-500 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Server className="w-5 h-5" />
              Network Analysis
            </h3>
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Auto-calculate Centrality</p>
                  <p className="text-sm text-muted-foreground">Automatically compute graph metrics on network load</p>
                </div>
                <input
                  type="checkbox"
                  checked={autoCalculate}
                  onChange={(e) => setAutoCalculate(e.target.checked)}
                  className="w-5 h-5 text-primary border-border rounded focus:ring-primary"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Highlight Critical Paths</p>
                  <p className="text-sm text-muted-foreground">Show attack paths in the network explorer</p>
                </div>
                <input
                  type="checkbox"
                  checked={highlightPaths}
                  onChange={(e) => setHighlightPaths(e.target.checked)}
                  className="w-5 h-5 text-primary border-border rounded focus:ring-primary"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Risk Score Weights</p>
                  <p className="text-sm text-muted-foreground">Customize how risk scores are calculated</p>
                </div>
                <button
                  onClick={() => setShowWeights(true)}
                  className="px-3 py-1.5 text-sm border border-border rounded hover:bg-accent transition-colors"
                >
                  Configure
                </button>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Database className="w-5 h-5" />
              About
            </h3>
            <div className="bg-card border border-border rounded-xl p-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center">
                  <Zap className="w-6 h-6 text-primary-foreground" />
                </div>
                <div>
                  <p className="font-bold text-lg">Netrix AI</p>
                  <p className="text-sm text-muted-foreground">v1.0.0</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Connecting Networks. Predicting Risks.<br/>
                AI-Powered Mathematical Cybersecurity & Attack Path Intelligence Platform
              </p>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Backend</p>
                  <p className="font-medium">FastAPI + NetworkX</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Frontend</p>
                  <p className="font-medium">React + TypeScript + Vite</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Graph Viz</p>
                  <p className="font-medium">React Flow</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Charts</p>
                  <p className="font-medium">Recharts</p>
                </div>
              </div>
            </div>
          </section>

          <div className="flex justify-end pt-4 border-t border-border">
            <button
              onClick={handleSave}
              disabled={isSaving || aiDisabled}
              className="px-6 py-2.5 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saved ? 'Saved!' : 'Save Settings'}
              {saved && <Check className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
    {showWeights && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-2xl">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold">Risk Score Weights</h3>
            <button onClick={() => setShowWeights(false)} className="text-sm text-muted-foreground hover:text-foreground">Close</button>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">Weights must add up to 1.0 (100%).</p>
          <div className="space-y-3">
            {Object.keys(weights).map((key) => (
              <div key={key} className="flex items-center gap-3">
                <label className="w-32 text-sm capitalize">{key}</label>
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={0.01}
                  value={weights[key]}
                  onChange={(e) => setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
            ))}
          </div>
          {weightsError && <p className="mt-3 text-sm text-red-500">{weightsError}</p>}
          {weightsSaved && <p className="mt-3 text-sm text-green-600">Weights saved.</p>}
          <div className="mt-5 flex justify-between">
            <button
              onClick={handleResetWeights}
              disabled={weightsSaving}
              className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-accent disabled:opacity-50"
            >
              Reset defaults
            </button>
            <button
              onClick={handleSaveWeights}
              disabled={weightsSaving}
              className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {weightsSaving ? 'Saving...' : 'Save weights'}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
  );
}
