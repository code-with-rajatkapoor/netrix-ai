import React from 'react';
import { 
  LayoutDashboard, 
  GitBranch, 
  Route, 
  BarChart2, 
  Bot, 
  FileText, 
  Settings,
  Target,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { cn } from '../../utils/helpers';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'explorer', label: 'Network Explorer', icon: GitBranch },
  { id: 'attack-path', label: 'Attack Path Explorer', icon: Target },
  { id: 'simulator', label: 'Attack Path Simulator', icon: Route },
  { id: 'analytics', label: 'Risk Analytics', icon: BarChart2 },
  { id: 'ai', label: 'AI Intelligence', icon: Bot },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ isOpen, onToggle, activeTab, onTabChange }: SidebarProps) {
  return (
    <>
      <button
        onClick={onToggle}
        className={cn(
          'fixed top-4 left-4 z-50 p-2 rounded-lg bg-card border border-border shadow-lg',
          'hover:bg-accent transition-colors',
          isOpen ? 'left-68' : 'left-4'
        )}
        aria-label={isOpen ? 'Close sidebar' : 'Open sidebar'}
      >
        {isOpen ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
      </button>

      <aside
        className={cn(
          'fixed top-0 left-0 z-40 h-full bg-card border-r border-border transition-all duration-300 ease-in-out',
          'flex flex-col',
          isOpen ? 'w-64' : 'w-0 overflow-hidden'
        )}
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-border">
          <div className={cn('flex items-center gap-2', isOpen ? 'opacity-100' : 'opacity-0')}>
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <GitBranch className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-semibold text-lg">Netrix AI</span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" role="navigation" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200',
                'hover:bg-accent hover:text-accent-foreground',
                activeTab === item.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground'
              )}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
              <span className={cn('truncate', isOpen ? 'block' : 'hidden')}>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-border">
          <div className={cn('text-xs text-muted-foreground text-center', isOpen ? 'block' : 'hidden')}>
            v1.0.0 · Connecting Networks. Predicting Risks.
          </div>
        </div>
      </aside>

      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={onToggle}
          aria-hidden="true"
        />
      )}
    </>
  );
}