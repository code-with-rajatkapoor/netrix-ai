import React, { useEffect, useState } from 'react';
import { X, ChevronRight } from 'lucide-react';

const TOUR_KEY = 'netrix_guided_tour_done';

const steps = [
  { title: 'Overview', text: 'This page shows the overall network risk and the most important assets.' },
  { title: 'Network Explorer', text: 'Click any node to see why it is risky and how it connects to others.' },
  { title: 'Attack Path Explorer', text: 'This page shows how an attacker could move from an entry point to a critical asset.' },
  { title: 'Risk Analytics', text: 'Use this page for trends, recommendations and risk history.' },
];

export default function GuidedTour({ activeTab, onTabChange }: { activeTab: string; onTabChange: (tab: string) => void }) {
  const [open, setOpen] = useState(() => localStorage.getItem(TOUR_KEY) !== 'true');
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!open) return;
    const tabIds = ['overview', 'explorer', 'attack-path', 'analytics'];
    onTabChange(tabIds[step]);
  }, [step, open, onTabChange]);

  if (!open) return null;

  const current = steps[step];
  const isLast = step === steps.length - 1;

  const finish = () => {
    localStorage.setItem(TOUR_KEY, 'true');
    setOpen(false);
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-80 rounded-2xl border border-cyan-500/20 bg-slate-900/95 p-5 shadow-2xl text-slate-100">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-xs text-cyan-300 mb-1">Step {step + 1} of {steps.length}</p>
          <h3 className="font-semibold">{current.title}</h3>
        </div>
        <button onClick={finish} className="text-slate-400 hover:text-white" aria-label="Close tour">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-sm text-slate-300 mb-4">{current.text}</p>
      <div className="flex justify-between">
        <button onClick={finish} className="text-sm text-slate-400 hover:text-white">Skip</button>
        <button
          onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
          className="rounded-lg bg-cyan-500 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 flex items-center gap-1"
        >
          {isLast ? 'Done' : 'Next'} <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}