import React from 'react';
import { Sun, Moon, Loader2, WifiOff, Wifi, AlertTriangle, CheckCircle } from 'lucide-react';
import { cn } from '../../utils/helpers';

interface HeaderProps {
  networkName?: string;
  isLoading?: boolean;
  connectionStatus: 'connected' | 'connecting' | 'disconnected';
  onThemeToggle: () => void;
  isDark: boolean;
}

export function Header({ 
  networkName, 
  isLoading, 
  connectionStatus, 
  onThemeToggle, 
  isDark 
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 h-16 bg-card/80 backdrop-blur-sm border-b border-border">
      <div className="flex h-full items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-4 lg:ml-4">
          {networkName && (
            <div className="hidden sm:block">
              <h1 className="text-lg font-semibold truncate max-w-xs">{networkName}</h1>
              <p className="text-xs text-muted-foreground">Enterprise Demo Network</p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Connection Status */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted text-sm">
            <span className={cn(
              'w-2 h-2 rounded-full',
              connectionStatus === 'connected' && 'bg-green-500',
              connectionStatus === 'connecting' && 'bg-amber-500 animate-pulse',
              connectionStatus === 'disconnected' && 'bg-red-500'
            )} />
            <span className="font-medium capitalize">{connectionStatus}</span>
          </div>

          {/* Theme Toggle */}
          <button
            onClick={onThemeToggle}
            className="p-2 rounded-lg hover:bg-accent transition-colors"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </button>

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading...</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}