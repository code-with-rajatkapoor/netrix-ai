import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { AlertCircle, CheckCircle2, Download, FileJson, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import { networkApi } from '../api/client';
import type { Network } from '../types';

interface ImportNetworkModalProps {
  onClose: () => void;
  onImported: (network: Network) => void;
}

interface PreviewResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  summary?: { node_count: number; edge_count: number; overall_risk_score: number };
}

function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '');
  if (!raw) return '/api';
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === 'string') return detail;
    if (detail && typeof detail === 'object') {
      const d = detail as { message?: string; errors?: string[] };
      if (d.errors?.length) return d.errors.join(' ');
      if (d.message) return d.message;
    }
    if (!err.response) return 'Cannot reach the API server.';
  }
  return 'Something went wrong. Please try again.';
}

export default function ImportNetworkModal({ onClose, onImported }: ImportNetworkModalProps) {
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [jsonFile, setJsonFile] = useState<File | null>(null);
  const [nodesFile, setNodesFile] = useState<File | null>(null);
  const [edgesFile, setEdgesFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const templateUrl = useMemo(() => `${resolveApiBaseUrl()}/network/import/template/${format}`, [format]);

  const buildFormData = () => {
    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('description', description.trim());
    if (format === 'json' && jsonFile) {
      formData.append('file', jsonFile);
    }
    if (format === 'csv') {
      if (nodesFile) formData.append('nodes_file', nodesFile);
      if (edgesFile) formData.append('edges_file', edgesFile);
    }
    return formData;
  };

  const validateFiles = (): string | null => {
    if (format === 'json' && !jsonFile) return 'Choose a JSON network file first.';
    if (format === 'csv' && !nodesFile) return 'Choose a nodes CSV file first.';
    return null;
  };

  const handleFileChange = (setter: (file: File | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setter(e.target.files?.[0] ?? null);
    setPreview(null);
    setError(null);
  };

  const handleFormatChange = (next: 'json' | 'csv') => {
    setFormat(next);
    setPreview(null);
    setError(null);
  };

  const handlePreview = async () => {
    const validationError = validateFiles();
    if (validationError) {
      setError(validationError);
      return;
    }
    setIsPreviewing(true);
    setError(null);
    setPreview(null);
    try {
      const response = await networkApi.importPreview(buildFormData());
      setPreview(response.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleImport = async () => {
    const validationError = validateFiles();
    if (validationError) {
      setError(validationError);
      return;
    }
    setIsImporting(true);
    setError(null);
    try {
      const response = await networkApi.importNetwork(buildFormData());
      onImported(response.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Import network">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Import network</h3>
            <p className="text-sm text-muted-foreground">Upload your own network as JSON or CSV files.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-accent transition-colors" aria-label="Close import dialog">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => handleFormatChange('json')}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              format === 'json' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileJson className="w-4 h-4" /> JSON file
          </button>
          <button
            type="button"
            onClick={() => handleFormatChange('csv')}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              format === 'csv' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" /> CSV files
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="import-name" className="mb-1 block text-sm font-medium">Network name (optional)</label>
            <input
              id="import-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Leave blank to use the name inside the file"
              className="w-full rounded-lg border border-border bg-background px-4 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-primary"
            />
          </div>

          <div>
            <label htmlFor="import-description" className="mb-1 block text-sm font-medium">Description (optional)</label>
            <input
              id="import-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note about this network"
              className="w-full rounded-lg border border-border bg-background px-4 py-2 text-sm focus:border-transparent focus:ring-2 focus:ring-primary"
            />
          </div>

          {format === 'json' ? (
            <div>
              <label htmlFor="import-json" className="mb-1 block text-sm font-medium">Network JSON file</label>
              <input
                id="import-json"
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange(setJsonFile)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:text-primary-foreground"
              />
              <p className="mt-1 text-xs text-muted-foreground">One JSON file with a nodes list and a links or edges list.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="import-nodes" className="mb-1 block text-sm font-medium">Nodes CSV file (required)</label>
                <input
                  id="import-nodes"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange(setNodesFile)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:text-primary-foreground"
                />
              </div>
              <div>
                <label htmlFor="import-edges" className="mb-1 block text-sm font-medium">Edges CSV file (optional)</label>
                <input
                  id="import-edges"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange(setEdgesFile)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:text-primary-foreground"
                />
              </div>
            </div>
          )}

          <a href={templateUrl} className="inline-flex items-center gap-2 text-sm text-primary hover:underline" download>
            <Download className="w-4 h-4" /> Download {format.toUpperCase()} template
          </a>

          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-red-500/10 p-3 text-sm text-red-500">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <div className={`rounded-lg border p-3 text-sm ${preview.valid ? 'border-green-500/30 bg-green-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
              {preview.valid && preview.summary ? (
                <div>
                  <p className="flex items-center gap-2 font-medium text-green-600">
                    <CheckCircle2 className="h-4 w-4" /> Files look good
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {preview.summary.node_count} assets, {preview.summary.edge_count} connections, risk score {preview.summary.overall_risk_score.toFixed(1)}
                  </p>
                </div>
              ) : (
                <div>
                  <p className="font-medium text-red-500">Fix these problems before importing</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                    {preview.errors.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              )}
              {preview.warnings.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-600">
                  {preview.warnings.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-accent disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePreview}
            disabled={isPreviewing || isImporting}
            className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:bg-accent disabled:opacity-50"
          >
            {isPreviewing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Preview
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={isImporting || isPreviewing}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {isImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Import network
          </button>
        </div>
      </div>
    </div>
  );
}
