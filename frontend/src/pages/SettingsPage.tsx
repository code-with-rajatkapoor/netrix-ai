import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { cn } from '../utils/helpers';

interface SettingsProps {
  networkId: string;
}

export default function SettingsPage({ networkId }: SettingsProps) {
  const [isDark, setIsDark] = useState(true);
  const [aiProvider, setAiProvider] = useState<'mock' | 'gemini' | 'ollama'>('mock');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState('llama3.2:3b');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      setIsDark(savedTheme === 'dark');
    }
    const savedProvider = localStorage.getItem('aiProvider') as 'mock' | 'gemini' | 'ollama' | null;
    if (savedProvider) setAiProvider(savedProvider);
    const savedKey = localStorage.getItem('geminiApiKey');
    if (savedKey) setGeminiApiKey(savedKey);
    const savedOllamaUrl = localStorage.getItem('ollamaUrl');
    if (savedOllamaUrl) setOllamaUrl(savedOllamaUrl);
    const savedOllamaModel = localStorage.getItem('ollamaModel');
    if (savedOllamaModel) setOllamaModel(savedOllamaModel);
  }, []);

  const handleSave = () => {
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    localStorage.setItem('aiProvider', aiProvider);
    localStorage.setItem('geminiApiKey', geminiApiKey);
    localStorage.setItem('ollamaUrl', ollamaUrl);
    localStorage.setItem('ollamaModel', ollamaModel);
    document.documentElement.classList.toggle('dark', isDark);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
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
          {/* Theme Settings */}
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

          {/* AI Provider Settings */}
          <section>
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Zap className="w-5 h-5" />
              AI Provider
            </h3>
            <div className="bg-card border border-border rounded-xl p-5 space-y-6">
              <div>
                <label className="block text-sm font-medium mb-2">Provider</label>
                <div className="grid grid-cols-3 gap-3">
                  {(['mock', 'gemini', 'ollama'] as const).map(provider => (
                    <button
                      key={provider}
                      onClick={() => setAiProvider(provider)}
                      className={cn(
                        'p-4 rounded-lg border-2 text-left transition-all',
                        aiProvider === provider
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:border-primary/50'
                      )}
                    >
                      <p className="font-medium capitalize">{provider}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {provider === 'mock' && 'Built-in fallback (no API needed)'}
                        {provider === 'gemini' && 'Google Gemini API'}
                        {provider === 'ollama' && 'Local Ollama instance'}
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
                      onChange={e => setGeminiApiKey(e.target.value)}
                      placeholder="Enter your Google Gemini API key"
                      className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Get your API key from <a href="https://makersuite.google.com/app/apikey" target="_blank" rel="noopener" className="underline hover:text-primary">Google AI Studio</a>
                  </p>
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
                        onChange={e => setOllamaUrl(e.target.value)}
                        placeholder="http://localhost:11434"
                        className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Model</label>
                      <input
                        type="text"
                        value={ollamaModel}
                        onChange={e => setOllamaModel(e.target.value)}
                        placeholder="llama3.2:3b"
                        className="w-full px-4 py-2 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Make sure Ollama is running locally. Install from <a href="https://ollama.ai" target="_blank" rel="noopener" className="underline hover:text-primary">ollama.ai</a>
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Network Settings */}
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
                <input type="checkbox" defaultChecked className="w-5 h-5 text-primary border-border rounded focus:ring-primary" />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Highlight Critical Paths</p>
                  <p className="text-sm text-muted-foreground">Show attack paths in the network explorer</p>
                </div>
                <input type="checkbox" defaultChecked className="w-5 h-5 text-primary border-border rounded focus:ring-primary" />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Risk Score Weights</p>
                  <p className="text-sm text-muted-foreground">Customize risk scoring algorithm weights</p>
                </div>
                <button className="px-3 py-1.5 text-sm border border-border rounded hover:bg-accent transition-colors">Configure</button>
              </div>
            </div>
          </section>

          {/* About */}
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

          {/* Save Button */}
          <div className="flex justify-end pt-4 border-t border-border">
            <button
              onClick={handleSave}
              className="px-6 py-2.5 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saved ? 'Saved!' : 'Save Settings'}
              {saved && <Check className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}