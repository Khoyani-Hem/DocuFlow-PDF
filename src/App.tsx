/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Layers, Scissors, Edit2, BookOpen, ShieldCheck, Github, HelpCircle } from 'lucide-react';
import MergeView from './components/MergeView';
import SplitView from './components/SplitView';
import EditView from './components/EditView';
import GuideView from './components/GuideView';

type TabId = 'merge' | 'split' | 'edit' | 'guide';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('edit'); // Edit is a cool default showcasing our drawing overlay math

  const renderActiveView = () => {
    switch (activeTab) {
      case 'merge':
        return <MergeView />;
      case 'split':
        return <SplitView />;
      case 'edit':
        return <EditView />;
      case 'guide':
        return <GuideView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col selection:bg-indigo-100 selection:text-indigo-900 transition-colors duration-200">
      
      {/* Top Banner Warning regarding Offline Security */}
      <div className="bg-slate-900 text-white border-b border-slate-950 select-none">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
            <p className="text-[10px] md:text-xs font-mono tracking-wide text-slate-350">
              <strong className="text-white">Zero-Server Security:</strong> All document decryption, merging, splitting, and annotation happens 100% client-side in sandbox memory. Your documents never upload to any remote servers.
            </p>
          </div>
          <span className="hidden leading-none md:inline bg-white/10 border border-white/5 text-[10px] font-mono text-slate-400 px-2 py-0.5 rounded-sm">
            v1.2.0 (Offline Native)
          </span>
        </div>
      </div>

      {/* Main Header / Navigation */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200 py-3.5 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 md:px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          
          {/* Logo / Title */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-indigo-600 rounded-lg flex items-center justify-center shadow-md shadow-indigo-100">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
              </svg>
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-850 tracking-tight leading-none">
                DocuFlow <span className="text-indigo-600">PDF</span>
              </h1>
              <p className="text-[9px] text-slate-400 uppercase font-semibold tracking-widest mt-1 leading-none">
                Professional Suite
              </p>
            </div>
          </div>

          {/* Navigation Bar / Tabs */}
          <nav className="flex p-1 bg-slate-100 rounded-xl max-w-full overflow-x-auto scrollbar-none shrink-0 border border-slate-200/50">
            {[
              { id: 'edit', label: 'Editor', icon: Edit2 },
              { id: 'merge', label: 'Merge PDF', icon: Layers },
              { id: 'split', label: 'Split PDF', icon: Scissors },
              { id: 'guide', label: 'Guide & Code', icon: BookOpen },
            ].map((tab) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TabId)}
                  className={`relative flex items-center justify-center gap-1.5 px-5 py-1.5 text-xs font-semibold rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap select-none ${
                    isActive
                      ? 'bg-white text-indigo-600 shadow-sm font-bold'
                      : 'text-slate-500 hover:text-slate-800 font-medium'
                  }`}
                >
                  <TabIcon className={`w-3.5 h-3.5 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Core Content Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className="w-full"
          >
            {renderActiveView()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer bar */}
      <footer className="border-t border-gray-150 bg-white py-6 mt-12 text-center text-xs text-gray-400 font-mono select-none">
        <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-[10px] md:text-left text-center">
            © 2026 Core PDF Processor. Secure client-side execution container. No server storage.
          </p>
          <div className="flex items-center justify-center gap-1.5 text-[10px]">
            <span>Supported:</span>
            <span className="bg-gray-55 px-1.5 py-0.5 rounded text-gray-500">pdf-lib</span>
            <span className="bg-gray-55 px-1.5 py-0.5 rounded text-gray-500">pdfjs-dist</span>
            <span className="bg-gray-55 px-1.5 py-0.5 rounded text-gray-500">jszip</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
