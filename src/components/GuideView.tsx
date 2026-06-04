/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BookOpen, Layers, Zap, ToggleLeft, ShieldAlert, CheckCircle, Cpu } from 'lucide-react';

export default function GuideView() {
  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8">
        <div className="flex items-center gap-3 text-indigo-600 mb-2">
          <BookOpen className="w-6 h-6" />
          <span className="text-xs font-mono font-bold tracking-wider uppercase">Architect's Guide</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-sans font-extrabold text-slate-800 tracking-tight">
          Client-Side PDF Processor Architecture
        </h1>
        <p className="mt-2 text-sm md:text-base text-slate-500 leading-relaxed font-medium max-w-2xl">
          This comprehensive guide outlines the file structure, core design patterns, scaling mathematics, and performance optimization choices made to deliver a zero-server, high-security PDF workflow directly in the browser.
        </p>
      </div>

      {/* Grid of Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Project Folder Structure */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Layers className="w-5 h-5 text-indigo-500" />
            <h2 className="text-lg font-bold text-slate-800">1. Project Architecture</h2>
          </div>
          <p className="text-xs text-slate-500 mb-3 leading-relaxed font-medium">
            A clean modular hierarchy that isolates UI elements, shared types, and core processing helpers.
          </p>
          <pre className="text-xs font-mono bg-slate-50 text-slate-700 p-4 rounded-lg overflow-x-auto border border-slate-100">
{`/pdf-editor-workspace
├── /src
│   ├── /components
│   │   ├── MergeView.tsx   # Merging module UI
│   │   ├── SplitView.tsx   # Splitting & extraction
│   │   ├── EditView.tsx    # Layered Annotation Canvas
│   │   └── GuideView.tsx   # Interactive guide
│   ├── /utils
│   │   └── pdfHelpers.ts   # pdf-lib + JSZip operations
│   ├── types.ts            # Common TS definitions
│   ├── App.tsx             # Main view manager
│   ├── main.tsx            # React root mount
│   └── index.css           # Global Tailwind structure
├── package.json            # Client-side configuration
└── vite.config.ts          # ESM Module Bundling`}
          </pre>
        </div>

        {/* Math & Coordinate Translation */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-5 h-5 text-amber-500" />
            <h2 className="text-lg font-bold text-slate-800">2. Coordinate Translation</h2>
          </div>
          <p className="text-xs text-slate-500 mb-3 leading-relaxed font-medium">
            PDF document space and Canvas interactive layers employ divergent coordinates. Seamless conversion is crucial.
          </p>
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-amber-50/40 rounded-lg border border-amber-100 text-slate-600 font-medium">
              <strong className="block text-amber-800 mb-1">Normalized Percent State:</strong>
              To enable <strong>full responsiveness</strong>, all annotations are saved on screen as percentages <code className="bg-amber-100 px-1 rounded">(0.0 to 1.0)</code> relative to the canvas aspect ratio. This allows the PDF preview to scale up or down beautifully across mobile and desktop.
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-slate-600 font-medium whitespace-pre-wrap">
              <strong className="block mb-1 text-slate-700 font-bold">Transform Equations:</strong>
              Let <code className="text-indigo-600 font-semibold">cx, cy</code> be custom canvas pointer coordinates. Let <code className="text-indigo-600 font-semibold">W, H</code> be standard canvas size. Let <code className="text-indigo-600 font-semibold">pW, pH</code> be original PDF page points (bottom-left origin).
              <ul className="list-disc pl-4 mt-2 space-y-1">
                <li>Normalized relative: <code className="px-1 bg-slate-200 rounded font-semibold">rx = cx / W</code>, <code className="px-1 bg-slate-200 rounded font-semibold">ry = cy / H</code></li>
                <li>Write to PDF width dimension: <code className="px-1 bg-slate-200 rounded font-semibold">pdfX = rx * pW</code></li>
                <li>Write to PDF height dimension (y-flip): <code className="px-1 bg-slate-200 rounded font-semibold">pdfY = (1 - ry) * pH</code></li>
              </ul>
            </div>
          </div>
        </div>

        {/* Performance Pitfalls & Fixes */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Cpu className="w-5 h-5 text-emerald-500" />
            <h2 className="text-lg font-bold text-slate-800">3. Challenges & Optimizations</h2>
          </div>
          <div className="space-y-4 text-xs leading-relaxed text-slate-600 font-medium">
            <div>
              <strong className="flex items-center gap-1.5 text-slate-800 mb-1">
                <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                Challenge: Blocking UI with Heavy PDFs
              </strong>
              <p>
                Parsing huge megabyte-scale documents blocks the main event thread, causing scroll stutter or page crashes.
              </p>
              <p className="mt-1 font-mono text-emerald-600 font-bold">
                ✔️ Fix: This application utilizes CDN-loaded <strong>Web Worker scripts</strong> for PDFJS rendering. Demanding parse loops run in a secondary background thread, preserving 60 FPS input frames.
              </p>
            </div>
            <hr className="border-slate-100" />
            <div>
              <strong className="flex items-center gap-1.5 text-slate-800 mb-1">
                <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                Challenge: High-DPI Blur (Retina Screens)
              </strong>
              <p>
                Default canvases render blurry on Retina/High-DPI screens since pixel density multipliers exceed 1.0.
              </p>
              <p className="mt-1 font-mono text-emerald-600 font-bold">
                ✔️ Fix: Custom canvas context drawing matches the physical device scale: <code className="bg-emerald-50/50 px-1 rounded">window.devicePixelRatio</code>, while maintaining CSS styling limits.
              </p>
            </div>
          </div>
        </div>

        {/* Security & Offline-First Design */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <ShieldAlert className="w-5 h-5 text-rose-500" />
            <h2 className="text-lg font-bold text-slate-800">4. Secure Execution Architecture</h2>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium mb-4">
            Unlike online PDF editors that transmit files to remote Linux server nodes, this utility employs an <strong>uncompromising Offline-First, Zero-Server Design</strong>.
          </p>
          <div className="space-y-3 font-sans text-xs font-semibold">
            <div className="flex gap-2 p-2.5 bg-rose-50/40 rounded border border-rose-100 text-rose-800">
              <span className="font-mono shrink-0 font-extrabold text-[10px]">100% SECURITY:</span>
              Your business records, confidential financial reports, or personal identification files never depart your current local sandbox context. Zero data leak vectors.
            </div>
            <div className="flex gap-2 p-2.5 bg-indigo-50/40 rounded border border-indigo-100 text-indigo-800">
              <span className="font-mono shrink-0 font-extrabold text-[10px]">INSTANT SAVES:</span>
              Since there is no server upload and buffering latency bottleneck, multi-page saves take milliseconds, executing with full client capacity.
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
