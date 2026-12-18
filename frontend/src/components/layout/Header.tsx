import React from 'react';
import { Sun, Moon, Loader2, LogOut, User as UserIcon, Upload } from 'lucide-react';
import { cn } from '../../utils/helpers';
import type { AuthUser } from '../../types';

interface HeaderProps {
  networkName?: string;
  isLoading?: boolean;
  connectionStatus: 'connected' | 'connecting' | 'disconnected';
  onThemeToggle: () => void;
  isDark: boolean;
  user?: AuthUser | null;
  onLogout?: () => void;
  onImport?: () => void;
}

export function Header({
  networkName,
  isLoading,
  connectionStatus,
  onThemeToggle,
  isDark,
  user,
  onLogout,
  onImport,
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
          {onImport && (
            <button
              onClick={onImport}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-accent transition-colors"
              title="Import a network from CSV or JSON"
            >
              <Upload size={16} />
              <span className="hidden sm:inline">Import network</span>
            </button>
          )}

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

          {/* User Info & Logout */}
          {user && (
            <div className="flex items-center gap-2 pl-2 border-l border-border">
              <div className="hidden md:flex items-center gap-2 text-sm">
                <UserIcon className="w-4 h-4 text-muted-foreground" />
                <div className="leading-tight">
                  <p className="font-medium truncate max-w-[150px]">{user.full_name || user.email}</p>
                  <p className="text-xs text-muted-foreground capitalize">{user.role}</p>
                </div>
              </div>
              {onLogout && (
                <button
                  onClick={onLogout}
                  className="p-2 rounded-lg hover:bg-accent transition-colors flex items-center gap-1.5 text-sm"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut size={18} />
                </button>
              )}
            </div>
          )}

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
