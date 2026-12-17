import { useState, useEffect, useCallback } from 'react';
import { Layout } from './components/layout/Layout';
import OverviewPage from './pages/OverviewPage';
import NetworkExplorerPage from './pages/NetworkExplorerPage';
import AttackPathExplorerPage from './pages/AttackPathExplorerPage';
import AttackPathSimulatorPage from './pages/AttackPathSimulatorPage';
import RiskAnalyticsPage from './pages/RiskAnalyticsPage';
import AIIntelligencePage from './pages/AIIntelligencePage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import { networkApi } from './api/client';
import type { Network } from './types';

function App() {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [network, setNetwork] = useState<Network | null>(null);
  const [networkId, setNetworkId] = useState<string>('demo');
  const [isLoading, setIsLoading] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'connecting' | 'disconnected'>('connecting');

  const loadNetwork = useCallback(async () => {
    if (network) return;
    
    setIsLoading(true);
    setConnectionStatus('connecting');
    
    try {
      const response = await networkApi.loadDemo();
      setNetwork(response.data);
      setNetworkId(response.data.id);
      setConnectionStatus('connected');
    } catch (err) {
      console.error('Failed to load network:', err);
      setConnectionStatus('disconnected');
    } finally {
      setIsLoading(false);
    }
  }, [network]);

  // Load network on mount
  useEffect(() => {
    loadNetwork();
  }, [loadNetwork]);

  // Check connection status periodically
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        await networkApi.getHealth();
        setConnectionStatus('connected');
      } catch {
        setConnectionStatus('disconnected');
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const renderPage = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewPage networkId={networkId} onNetworkLoad={loadNetwork} />;
      case 'explorer':
        return <NetworkExplorerPage networkId={networkId} network={network} />;
      case 'attack-path':
        return <AttackPathExplorerPage networkId={networkId} network={network} />;
      case 'simulator':
        return <AttackPathSimulatorPage networkId={networkId} network={network} />;
      case 'analytics':
        return <RiskAnalyticsPage networkId={networkId} network={network} />;
      case 'ai':
        return <AIIntelligencePage networkId={networkId} network={network} />;
      case 'reports':
        return <ReportsPage networkId={networkId} network={network} />;
      case 'settings':
        return <SettingsPage networkId={networkId} />;
      default:
        return <OverviewPage networkId={networkId} onNetworkLoad={loadNetwork} />;
    }
  };

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      networkName={network?.name}
      isLoading={isLoading}
      connectionStatus={connectionStatus}
    >
      {renderPage()}
    </Layout>
  );
}

export default App;