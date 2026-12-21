import { useState, useEffect, useCallback } from 'react';
import { Layout } from './components/layout/Layout';
import LoginPage from './pages/LoginPage';
import LandingPage from './pages/LandingPage';
import GuidedTour from './components/GuidedTour';
import OverviewPage from './pages/OverviewPage';
import NetworkExplorerPage from './pages/NetworkExplorerPage';
import AttackPathExplorerPage from './pages/AttackPathExplorerPage';
import AttackPathSimulatorPage from './pages/AttackPathSimulatorPage';
import RiskAnalyticsPage from './pages/RiskAnalyticsPage';
import AIIntelligencePage from './pages/AIIntelligencePage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import ImportNetworkModal from './components/ImportNetworkModal';
import { AUTH_TOKEN_KEY, authApi, networkApi } from './api/client';
import type { AuthUser, Network } from './types';

function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [showLanding, setShowLanding] = useState<boolean>(() => !localStorage.getItem(AUTH_TOKEN_KEY));
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(localStorage.getItem(AUTH_TOKEN_KEY)));
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [network, setNetwork] = useState<Network | null>(null);
  const [networkId, setNetworkId] = useState<string>('demo');
  const [isLoading, setIsLoading] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'connecting' | 'disconnected'>('connecting');
  const [importOpen, setImportOpen] = useState(false);

  const handleLogout = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    setToken(null);
    setUser(null);
    setNetwork(null);
    setNetworkId('demo');
    setActiveTab('overview');
    setConnectionStatus('disconnected');
    setShowLanding(true);
  }, []);

  // Validate the stored token and load the current user.
  useEffect(() => {
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    let active = true;
    setAuthLoading(true);
    authApi.me()
      .then((response) => {
        if (active) setUser(response.data);
      })
      .catch(() => {
        if (active) handleLogout();
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, handleLogout]);

  useEffect(() => {
    const timer = window.setTimeout(() => setBooting(false), 450);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleExpired = () => {
      setToken(null);
      setUser(null);
      setNetwork(null);
      setShowLanding(true);
    };
    window.addEventListener('netrix:session-expired', handleExpired);
    return () => window.removeEventListener('netrix:session-expired', handleExpired);
  }, []);

  const loadNetwork = useCallback(async () => {
    if (!token || network) return;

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
  }, [token, network]);

  const handleNetworkImported = useCallback((imported: Network) => {
    setNetwork(imported);
    setNetworkId(imported.id);
    setActiveTab('explorer');
    setImportOpen(false);
  }, []);

  // Load network after login.
  useEffect(() => {
    if (user) {
      loadNetwork();
    }
  }, [user, loadNetwork]);

  // Check connection status periodically.
  useEffect(() => {
    if (!token) return;
    const interval = setInterval(async () => {
      try {
        await networkApi.getHealth();
        setConnectionStatus('connected');
      } catch {
        setConnectionStatus('disconnected');
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [token]);

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative h-12 w-12">
            <div className="absolute inset-0 rounded-full border-2 border-cyan-500/30" />
            <div className="absolute inset-0 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
          </div>
          <p className="text-sm text-cyan-200">Loading Netrix AI...</p>
        </div>
      </div>
    );
  }

  if (!token && showLanding) {
    return (
      <LandingPage
        onOpenDemo={async () => {
          setBooting(true);
          try {
            const response = await authApi.demo();
            localStorage.setItem(AUTH_TOKEN_KEY, response.data.access_token);
            setAuthMode('login');
            setShowLanding(false);
            setToken(response.data.access_token);
          } catch {
            setShowLanding(false);
            setAuthMode('login');
          } finally {
            setBooting(false);
          }
        }}
        onSignIn={() => {
          setShowLanding(false);
          setAuthMode('login');
        }}
        onCreateAccount={() => {
          setShowLanding(false);
          setAuthMode('register');
        }}
      />
    );
  }

  if (!token) {
    return (
      <LoginPage
        initialMode={authMode}
        onAuthenticated={(newToken) => {
          setToken(newToken);
          setShowLanding(false);
        }}
      />
    );
  }

  if (authLoading && !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin border-2 border-primary border-t-transparent rounded-full" />
          <p className="text-sm text-muted-foreground">Signing in...</p>
        </div>
      </div>
    );
  }

  const renderPage = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewPage networkId={networkId} onNetworkLoad={loadNetwork} onTabChange={setActiveTab} />;
      case 'explorer':
        return <NetworkExplorerPage networkId={networkId} network={network} onTabChange={setActiveTab} />;
      case 'attack-path':
        return <AttackPathExplorerPage networkId={networkId} network={network} />;
      case 'simulator':
        return <AttackPathSimulatorPage networkId={networkId} network={network} />;
      case 'analytics':
        return <RiskAnalyticsPage networkId={networkId} network={network} />;
      case 'ai':
        return <AIIntelligencePage key={window.location.search} networkId={networkId} network={network} />;
      case 'reports':
        return <ReportsPage networkId={networkId} network={network} />;
      case 'settings':
        return <SettingsPage networkId={networkId} />;
      default:
        return <OverviewPage networkId={networkId} onNetworkLoad={loadNetwork} onTabChange={setActiveTab} />;
    }
  };

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      networkName={network?.name}
      isLoading={isLoading}
      connectionStatus={connectionStatus}
      user={user}
      onLogout={handleLogout}
      onImport={() => setImportOpen(true)}
    >
      {renderPage()}
      <GuidedTour activeTab={activeTab} onTabChange={setActiveTab} />
      {importOpen && (
        <ImportNetworkModal onClose={() => setImportOpen(false)} onImported={handleNetworkImported} />
      )}
    </Layout>
  );
}

export default App;
