import { useState, useEffect } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { cn } from '../../utils/helpers';

interface LayoutProps {
  children: React.ReactNode;
  networkName?: string;
  isLoading?: boolean;
  connectionStatus: 'connected' | 'connecting' | 'disconnected';
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function Layout({ children, networkName, isLoading, connectionStatus, activeTab, onTabChange }: LayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      setIsDark(savedTheme === 'dark');
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setIsDark(true);
    }
    document.documentElement.classList.toggle('dark', isDark);
  }, []);

  const toggleTheme = () => {
    setIsDark(!isDark);
    localStorage.setItem('theme', isDark ? 'light' : 'dark');
    document.documentElement.classList.toggle('dark', !isDark);
  };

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
        />
        
        <main className="p-4 lg:p-6" role="main">
          {children}
        </main>
      </div>
    </div>
  );
}