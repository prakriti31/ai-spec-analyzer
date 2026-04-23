import React from 'react';
import { BarChart3, Cpu, ChevronRight } from 'lucide-react';

export default function Navbar() {
  return (
    <nav className="sticky top-0 z-50 bg-[#0D1117] border-b border-white/5 shadow-2xl">
      <div className="max-w-screen-2xl mx-auto px-6 h-[56px] flex items-center justify-between gap-6">

        {/* Brand */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500 to-orange-600
            flex items-center justify-center shadow-lg shadow-orange-900/40">
            <BarChart3 className="w-4 h-4 text-white" strokeWidth={2.5} />
          </div>
          <div className="leading-none">
            <div className="flex items-baseline gap-2">
              <span className="text-white font-bold text-[15px] tracking-tight">
                AI Spec Analyzer
              </span>
              <span className="hidden sm:block text-[10px] font-bold px-1.5 py-0.5 rounded
                bg-orange-500/15 text-orange-400 border border-orange-500/25 leading-none">
                BETA
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
              Vendor Compliance Intelligence Platform
            </p>
          </div>
        </div>

        {/* Breadcrumb / workflow hint */}
        <div className="hidden lg:flex items-center gap-1.5 text-[12px] text-slate-600">
          <span>Upload Spec</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-700" />
          <span>Add Vendor Offers</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-700" />
          <span className="text-orange-400 font-medium">Generate Report</span>
        </div>

        {/* Right */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 text-[12px] text-slate-500">
            <Cpu className="w-3.5 h-3.5 text-slate-600" />
            <span>llama3.1:8b</span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full
            bg-emerald-950/60 border border-emerald-800/50">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[11px] font-semibold text-emerald-400">Online</span>
          </div>
        </div>

      </div>
    </nav>
  );
}
