import { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { cn } from '../../utils/helpers';
import type { AuthUser } from '../../types';
import { useTheme } from '../../hooks/useTheme';

interface LayoutProps {
  children: React.ReactNode;
  networkName?: string;
  isLoading?: boolean;
  connectionStatus: 'connected' | 'connecting' | 'disconnected';
  activeTab: string;
  onTabChange: (tab: string) => void;
  user?: AuthUser | null;
  onLogout?: () => void;
  onImport?: () => void;
}

export function Layout({
  children,
  networkName,
  isLoading,
  connectionStatus,
  activeTab,
  onTabChange,
  user,
  onLogout,
  onImport,
}: LayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className={cn('min-h-screen bg-background', isDark ? 'dark' : '')}>
      <Sidebar
        isOpen={isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)}
        activeTab={activeTab}
        onTabChange={onTabChange}
      />

      <div className={cn('transition-all duration-300', isSidebarOpen ? 'lg:ml-64' : 'lg:ml-0')}>
        <Header
          networkName={networkName}
          isLoading={isLoading}
          connectionStatus={connectionStatus}
          onThemeToggle={toggleTheme}
          isDark={isDark}
          user={user}
          onLogout={onLogout}
          onImport={onImport}
        />

        <main className="p-4 lg:p-6" role="main">
          {children}
        </main>
      </div>
    </div>
  );
}
