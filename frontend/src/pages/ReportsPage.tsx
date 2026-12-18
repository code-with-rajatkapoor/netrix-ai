import { useState } from 'react';
import { 
  FileText, 
  Download, 
  Loader2, 
  AlertCircle,
  Clock,
  Shield,
  TrendingUp,
  Target,
  Copy,
} from 'lucide-react';
import { networkApi } from '../api/client';
import { formatRiskScore } from '../utils/helpers';
import type { Network } from '../types';

interface ReportsProps {
  networkId: string;
  network: Network | null;
}

export default function ReportsPage({ networkId, network }: ReportsProps) {
  const [report, setReport] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<Date | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const generateReport = async () => {
    if (!network) return;
    
    setIsGenerating(true);
    setError(null);
    
    try {
      const response = await networkApi.generateReport(networkId);
      setReport(response.data.report);
      setGeneratedAt(new Date(response.data.generated_at * 1000));
    } catch (err) {
      console.error('Report generation failed:', err);
      setError('Failed to generate report. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadReport = () => {
    if (!report) return;
    const blob = new Blob([report], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `netrix-ai-report-${network?.name?.replace(/\s+/g, '-') || 'network'}-${new Date().toISOString().split('T')[0]}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportPrintableReport = async () => {
    if (!network) return;
    setIsExporting(true);
    try {
      const response = await networkApi.exportReport(networkId);
      const data = response.data;
      const critical = (data.critical_assets || []).slice(0, 8);
      const paths = (data.attack_paths || []).slice(0, 5);
      const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Netrix AI Security Report</title>
<style>
body { font-family: Arial, sans-serif; margin: 32px; color: #0f172a; }
h1 { color: #0891b2; }
table { width: 100%; border-collapse: collapse; margin: 12px 0; }
th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; font-size: 12px; }
th { background: #f1f5f9; }
.card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin: 12px 0; }
</style>
</head>
<body>
<h1>Netrix AI Security Assessment Report</h1>
<p><strong>Network:</strong> ${data.network?.name || ''}</p>
<p><strong>Generated:</strong> ${new Date(data.generated_at * 1000).toLocaleString()}</p>
<div class="card"><strong>Total assets:</strong> ${data.stats?.total_assets || 0} &nbsp; <strong>Connections:</strong> ${data.stats?.total_connections || 0} &nbsp; <strong>Overall risk:</strong> ${(data.stats?.overall_risk_score || 0).toFixed(1)}/100</div>
<h2>Most critical assets</h2>
<table><thead><tr><th>Name</th><th>Type</th><th>Risk score</th></tr></thead><tbody>
${critical.map((a: any) => `<tr><td>${a.name}</td><td>${a.type || a.node_type || ''}</td><td>${Number(a.risk_score).toFixed(1)}</td></tr>`).join('')}
</tbody></table>
<h2>Top attack paths</h2>
${paths.map((p: any, i: number) => `<div class="card"><strong>Path ${i + 1}</strong> (cost ${Number(p.cost).toFixed(2)})<br/>${(p.nodes || []).map((n: any) => n.name).join(' → ')}</div>`).join('')}
<h2>Risk history</h2>
<p>${(data.risk_history || []).length} stored snapshots. Latest score: ${Number((data.risk_history || []).slice(-1)[0]?.overall_risk_score || 0).toFixed(1)}.</p>
<h2>Recommendations</h2>
<ul>${(data.recommendations || []).map((r: string) => `<li>${r}</li>`).join('')}</ul>
<p style="font-size:11px;color:#64748b;margin-top:24px">All findings are based on simulated mathematical analysis. Not a substitute for professional penetration testing.</p>
</body>
</html>`;
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        win.print();
      }
    } catch (err) {
      console.error('Export failed:', err);
      setError('Failed to export report.');
    } finally {
      setIsExporting(false);
    }
  };

  const copyReport = () => {
    if (!report) return;
    navigator.clipboard.writeText(report);
  };

  const criticalNodes = network?.nodes?.filter((n: any) => n.risk_category === 'critical').length || 0;
  const highNodes = network?.nodes?.filter((n: any) => n.risk_category === 'high').length || 0;
  const overallRisk = (network?.nodes?.reduce((acc: number, n: any) => acc + n.risk_score, 0) || 0) / ((network?.nodes?.length || 1)) || 0;

  return (
    <div className="h-[calc(100vh-10rem)] bg-card border border-border rounded-xl overflow-hidden flex flex-col">
      <div className="p-4 border-b border-border bg-muted/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <FileText className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Security Reports</h2>
              <p className="text-sm text-muted-foreground">Generate professional security assessment reports</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={generateReport}
              disabled={isGenerating || !network}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  Generate Report
                </>
              )}
            </button>
            <button
              onClick={exportPrintableReport}
              disabled={isExporting || !network}
              className="px-3 py-2 border border-border rounded-lg text-sm hover:bg-accent transition-colors flex items-center gap-1"
            >
              {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Export PDF
            </button>
            {report && (
              <div className="flex gap-2">
                <button
                  onClick={copyReport}
                  className="px-3 py-2 border border-border rounded-lg text-sm hover:bg-accent transition-colors flex items-center gap-1"
                >
                  <Copy className="w-4 h-4" />
                  Copy
                </button>
                <button
                  onClick={downloadReport}
                  className="px-3 py-2 border border-border rounded-lg text-sm hover:bg-accent transition-colors flex items-center gap-1"
                >
                  <Download className="w-4 h-4" />
                  Download
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {network && (
        <div className="px-4 py-3 border-b border-border grid grid-cols-2 md:grid-cols-4 gap-3 bg-muted/30">
          <div className="p-3 bg-card border border-border rounded-lg">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded bg-red-500/10">
                <Target className="w-4 h-4 text-red-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Critical Risk</p>
                <p className="font-bold text-red-600">{criticalNodes}</p>
              </div>
            </div>
          </div>
          <div className="p-3 bg-card border border-border rounded-lg">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded bg-amber-500/10">
                <AlertCircle className="w-4 h-4 text-amber-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">High Risk</p>
                <p className="font-bold text-amber-600">{highNodes}</p>
              </div>
            </div>
          </div>
          <div className="p-3 bg-card border border-border rounded-lg">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded bg-blue-500/10">
                <Shield className="w-4 h-4 text-blue-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Overall Risk</p>
                <p className="font-bold">{formatRiskScore(overallRisk)}</p>
              </div>
            </div>
          </div>
          <div className="p-3 bg-card border border-border rounded-lg">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded bg-green-500/10">
                <TrendingUp className="w-4 h-4 text-green-500" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Network Health</p>
                <p className="font-bold text-green-600">{(100 - overallRisk).toFixed(1)}%</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-6">
        {error && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-3 text-red-700 dark:text-red-300">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {report ? (
          <div className="max-w-4xl mx-auto">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">Generated Report</h3>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                {generatedAt && (
                  <>
                    <Clock className="w-4 h-4" />
                    Generated: {generatedAt.toLocaleString()}
                  </>
                )}
              </div>
            </div>
            
            <div className="bg-background border border-border rounded-lg p-6 prose prose-sm dark:prose-invert max-w-none">
              {report.split('\n').map((line, i) => (
                <div key={i} className="whitespace-pre-wrap">{line}</div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <FileText className="w-16 h-16 mb-4 opacity-30" />
            <p className="text-lg font-medium mb-2">No Report Generated</p>
            <p className="text-sm mb-6">Click "Generate Report" to create a professional security assessment</p>
            <div className="text-left max-w-md space-y-3 text-sm">
              <p className="font-medium">Report includes:</p>
              <ul className="space-y-1 list-disc list-inside">
                <li>Executive summary with overall risk score</li>
                <li>Key findings from mathematical analysis</li>
                <li>Critical and high-risk asset identification</li>
                <li>Prioritized defensive recommendations</li>
                <li>Attack path analysis results</li>
                <li>Simulation comparison (if available)</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-border bg-muted/30 text-center text-sm text-muted-foreground">
        <p>Netrix AI Security Assessment Report Generator</p>
        <p className="mt-1">All findings are based on simulated mathematical analysis. Not a substitute for professional penetration testing.</p>
      </div>
    </div>
  );
}