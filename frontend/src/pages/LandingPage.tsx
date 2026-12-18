import React from 'react';
import { GitBranch, Shield, Route, BarChart3, Bot, FileText, ArrowRight, CheckCircle2 } from 'lucide-react';

interface LandingPageProps {
  onOpenDemo: () => void;
  onSignIn: () => void;
  onCreateAccount: () => void;
}

export default function LandingPage({ onOpenDemo, onSignIn, onCreateAccount }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-cyan-500/10 bg-slate-950/80 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto max-w-6xl px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500 flex items-center justify-center">
              <GitBranch className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <p className="font-bold text-lg">Netrix AI</p>
              <p className="text-xs text-slate-400">Connecting Networks. Predicting Risks.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={onSignIn} className="text-sm text-slate-300 hover:text-white">Sign in</button>
            <button onClick={onOpenDemo} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400">
              Open Demo
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16">
        <section className="text-center mb-16">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-5">
            See your network risk before attackers do
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-slate-300 mb-8">
            Netrix AI turns a network map into clear, simple answers: which assets are most at risk, how an attacker could move, and what to fix first.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button onClick={onOpenDemo} className="rounded-xl bg-cyan-500 px-6 py-3 font-semibold text-slate-950 hover:bg-cyan-400 flex items-center gap-2">
              Open Demo <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={onCreateAccount} className="rounded-xl border border-slate-700 px-6 py-3 font-semibold text-slate-100 hover:bg-slate-900">
              Create an account
            </button>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3 mb-16">
          {[
            { icon: Shield, title: 'Risk scoring', text: 'Each asset gets a clear risk score from its importance, weaknesses and connections.' },
            { icon: Route, title: 'Attack paths', text: 'Find the routes an attacker could take from an entry point to your most valuable data.' },
            { icon: Bot, title: 'Plain-language AI', text: 'Ask questions in normal words and get explanations backed by real numbers.' },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <item.icon className="w-8 h-8 text-cyan-400 mb-4" />
              <h3 className="text-xl font-semibold mb-2">{item.title}</h3>
              <p className="text-slate-300">{item.text}</p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 mb-16">
          <h2 className="text-2xl font-bold mb-6">How it works in 3 steps</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              'Load the built-in demo network or pick a sample network.',
              'Netrix AI calculates risk scores, critical paths and weak points.',
              'Review the report, test fixes in the simulator and export a summary.',
            ].map((text, index) => (
              <div key={text} className="flex gap-4">
                <div className="w-9 h-9 rounded-full bg-cyan-500 text-slate-950 font-bold flex items-center justify-center flex-shrink-0">
                  {index + 1}
                </div>
                <p className="text-slate-300">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            'No fake numbers: every score comes from the real network data.',
            'Works on desktop and mobile.',
            'Export a printable report for stakeholders and management.',
            'One-click demo for instant exploration.',
          ].map((text) => (
            <div key={text} className="flex items-start gap-2 text-sm text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-cyan-400 mt-0.5 flex-shrink-0" />
              <span>{text}</span>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}