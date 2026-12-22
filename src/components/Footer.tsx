import React from 'react';
import { Leaf } from 'lucide-react';
import { CAMPUS_BRANDING } from '../config/adminAuth';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white/70 dark:bg-slate-950/70 backdrop-blur-sm py-4 px-4 mt-auto">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="inline-flex items-center gap-1.5 font-medium">
          <Leaf className="w-3.5 h-3.5 text-emerald-500" />
          <span>{CAMPUS_BRANDING.appTitle}</span>
        </div>
        <span className="text-[11px]">{CAMPUS_BRANDING.tagline}</span>
      </div>
    </footer>
  );
};
