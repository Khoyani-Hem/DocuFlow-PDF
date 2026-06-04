/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

import {
  Sparkles,
  Upload,
  Download,
  MousePointer,
  Type,
  Edit2,
  Highlighter,
  Square,
  Circle,
  Slash,
  Undo,
  Trash2,
  RefreshCw,
  AlertCircle,
  Minimize,
  Sliders,
  Type as FontIcon
} from 'lucide-react';
import { FileItem, Annotation, EditorTool, TextAnnotation } from '../types';
import { saveAnnotationsToPdf } from '../utils/pdfHelpers';

// Layout presets for visual editor toolbar
const COLORS = [
  '#000000', // Black
  '#DC2626', // Red
  '#2563EB', // Blue
  '#16A34A', // Green
  '#CA8A04', // Yellow highlighter style / Gold
  '#9333EA', // Purple
  '#EA580C', // Orange
];

interface EditablePageProps {
  key?: React.Key;
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageIndex: number;
  annotations: Annotation[];
  activeTool: EditorTool;
  activeColor: string;
  brushWidth: number;
  shapeFill: boolean;
  onAddAnnotation: (ann: Annotation) => void;
  onUpdateAnnotation: (ann: Annotation) => void;
  onRemoveAnnotation: (id: string) => void;
}

// Sub-component representing a single PDF page with interactivity
function EditablePage({
  pdfDoc,
  pageIndex,
  annotations,
  activeTool,
  activeColor,
  brushWidth,
  shapeFill,
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
}: EditablePageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(true);
  const [activeAnnotation, setActiveAnnotation] = useState<Annotation | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  // Load and render PDFJS viewport
  useEffect(() => {
    let isMounted = true;
    let renderTask: any = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageIndex + 1);
        if (!isMounted) return;

        const container = containerRef.current;
        if (!container) return;

        // Obtain dynamic scaling context
        const rootWidth = container.getBoundingClientRect().width || 600;
        const baseViewport = page.getViewport({ scale: 1.0 });
        const targetWidth = Math.min(rootWidth, baseViewport.width, 820);
        const scale = targetWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });

        if (!isMounted) return;
        setDimensions({ width: viewport.width, height: viewport.height });

        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        // Apply device pixel ratio to prevent high-DPI blurry rendering
        const dpr = window.devicePixelRatio || 1;
        canvas.width = viewport.width * dpr;
        canvas.height = viewport.height * dpr;
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        context.scale(dpr, dpr);

        renderTask = page.render({
          canvasContext: context,
          viewport: viewport,
          canvas: canvas,
        });

        await renderTask.promise;
        if (isMounted) setLoading(false);
      } catch (err) {
        console.error('Page render error:', err);
      }
    };

    // Delay render slightly to allow layouts to mount and expand
    const timeout = setTimeout(renderPage, 50);

    return () => {
      isMounted = false;
      clearTimeout(timeout);
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch (e) {}
      }
    };
  }, [pdfDoc, pageIndex]);

  // Handle responsive resizing using ResizeObserver
  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver(() => {
      // Re-trigger render logic when bounds expand or collapse
      setLoading(true);
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Map mouse coordinate to percentage values relative to the canvas sizing dimensions
  const getRelativeCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const overlay = overlayRef.current;
    if (!overlay) return { x: 0, y: 0 };
    const rect = overlay.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool === 'scroll') return;
    overlayRef.current?.setPointerCapture(e.pointerId);

    const coords = getRelativeCoords(e);
    const id = Math.random().toString(36).substring(2, 9);

    if (activeTool === 'draw' || activeTool === 'highlight') {
      const newAnn: Annotation = {
        id,
        pageIndex,
        type: activeTool,
        points: [coords],
        color: activeColor,
        width: brushWidth,
      };
      setActiveAnnotation(newAnn);
    } else if (activeTool === 'text') {
      // Add a text annotation anchor, editing begins instantly
      const newTextAnn: TextAnnotation = {
        id,
        pageIndex,
        type: 'text',
        text: '',
        x: coords.x,
        y: coords.y,
        color: activeColor,
        size: brushWidth * 2.5 + 10, // approximate size scale
      };
      onAddAnnotation(newTextAnn);
      setEditingTextId(id);
    } else if (['rect', 'circle', 'line'].includes(activeTool)) {
      const newAnn: Annotation = {
        id,
        pageIndex,
        type: activeTool as any,
        startX: coords.x,
        startY: coords.y,
        endX: coords.x,
        endY: coords.y,
        color: activeColor,
        width: brushWidth,
        fill: shapeFill,
      };
      setActiveAnnotation(newAnn);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeAnnotation || activeTool === 'scroll') return;
    const coords = getRelativeCoords(e);

    if (activeAnnotation.type === 'draw' || activeAnnotation.type === 'highlight') {
      const updatedPoints = [...activeAnnotation.points, coords];
      setActiveAnnotation({
        ...activeAnnotation,
        points: updatedPoints,
      });
    } else if (['rect', 'circle', 'line'].includes(activeAnnotation.type)) {
      setActiveAnnotation({
        ...activeAnnotation,
        endX: coords.x,
        endY: coords.y,
      } as any);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeAnnotation) {
      overlayRef.current?.releasePointerCapture(e.pointerId);
      onAddAnnotation(activeAnnotation);
      setActiveAnnotation(null);
    }
  };

  return (
    <div ref={containerRef} className="w-full relative flex flex-col items-center">
      {/* Page Header Bar */}
      <div className="w-full max-w-[820px] flex items-center justify-between mb-2 text-xs text-gray-500 dark:text-zinc-400 font-mono">
        <span>Page {pageIndex + 1}</span>
        {dimensions.width > 0 && (
          <span>
            {Math.round(dimensions.width)} x {Math.round(dimensions.height)} px
          </span>
        )}
      </div>

      <div
        style={{ width: dimensions.width || '100%', height: dimensions.height || 'auto' }}
        className="relative bg-white border border-gray-150 rounded-xl overflow-hidden shadow-xs dark:border-zinc-800"
      >
        <canvas ref={canvasRef} className="absolute inset-0 select-none pointer-events-none" />

        {/* Custom Interactive SVG Overlay for vector shapes */}
        {dimensions.width > 0 && (
          <div
            ref={overlayRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{ width: dimensions.width, height: dimensions.height }}
            className={`absolute inset-0 z-10 select-none touch-none ${
              activeTool === 'scroll' ? 'cursor-default' : 'cursor-crosshair'
            }`}
          >
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
            >
              {annotations.map((ann) => {
                if (ann.type === 'draw' || ann.type === 'highlight') {
                  if (ann.points.length < 2) return null;
                  const isHighlight = ann.type === 'highlight';
                  const pathData = ann.points
                    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
                    .join(' ');

                  // Width relative factor to keep size uniform when drawing scales
                  const scaledStroke = (ann.width / dimensions.width) * 1.5;

                  return (
                    <path
                      key={ann.id}
                      d={pathData}
                      stroke={ann.color}
                      strokeWidth={isHighlight ? scaledStroke * 5 : scaledStroke}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                      opacity={isHighlight ? 0.35 : 1}
                    />
                  );
                } else if (ann.type === 'rect') {
                  const x = Math.min(ann.startX, ann.endX);
                  const y = Math.min(ann.startY, ann.endY);
                  const w = Math.abs(ann.startX - ann.endX);
                  const h = Math.abs(ann.startY - ann.endY);
                  const sw = ann.width / dimensions.width;

                  return (
                    <rect
                      key={ann.id}
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      stroke={ann.color}
                      strokeWidth={sw}
                      fill={ann.fill ? ann.color : 'none'}
                      fillOpacity={ann.fill ? 0.25 : 0}
                    />
                  );
                } else if (ann.type === 'circle') {
                  const cx = (ann.startX + ann.endX) / 2;
                  const cy = (ann.startY + ann.endY) / 2;
                  const rx = Math.abs(ann.startX - ann.endX) / 2;
                  const ry = Math.abs(ann.startY - ann.endY) / 2;
                  const sw = ann.width / dimensions.width;

                  return (
                    <ellipse
                      key={ann.id}
                      cx={cx}
                      cy={cy}
                      rx={rx}
                      ry={ry}
                      stroke={ann.color}
                      strokeWidth={sw}
                      fill={ann.fill ? ann.color : 'none'}
                      fillOpacity={ann.fill ? 0.25 : 0}
                    />
                  );
                } else if (ann.type === 'line') {
                  const sw = ann.width / dimensions.width;
                  return (
                    <line
                      key={ann.id}
                      x1={ann.startX}
                      y1={ann.startY}
                      x2={ann.endX}
                      y2={ann.endY}
                      stroke={ann.color}
                      strokeWidth={sw}
                    />
                  );
                }
                return null;
              })}

              {/* Render dynamic live-drawn active annotation */}
              {activeAnnotation && (() => {
                const ann = activeAnnotation;
                if (ann.type === 'draw' || ann.type === 'highlight') {
                  if (ann.points.length < 2) return null;
                  const isHighlight = ann.type === 'highlight';
                  const pathData = ann.points
                    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
                    .join(' ');
                  const scaledStroke = (ann.width / dimensions.width) * 1.5;
                  return (
                    <path
                      key={ann.id}
                      d={pathData}
                      stroke={ann.color}
                      strokeWidth={isHighlight ? scaledStroke * 5 : scaledStroke}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                      opacity={isHighlight ? 0.35 : 1}
                    />
                  );
                } else if (ann.type === 'rect') {
                  const x = Math.min(ann.startX, ann.endX);
                  const y = Math.min(ann.startY, ann.endY);
                  const w = Math.abs(ann.startX - ann.endX);
                  const h = Math.abs(ann.startY - ann.endY);
                  const sw = ann.width / dimensions.width;
                  return (
                    <rect
                      key={ann.id}
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      stroke={ann.color}
                      strokeWidth={sw}
                      fill={ann.fill ? ann.color : 'none'}
                      fillOpacity={ann.fill ? 0.25 : 0}
                    />
                  );
                } else if (ann.type === 'circle') {
                  const cx = (ann.startX + ann.endX) / 2;
                  const cy = (ann.startY + ann.endY) / 2;
                  const rx = Math.abs(ann.startX - ann.endX) / 2;
                  const ry = Math.abs(ann.startY - ann.endY) / 2;
                  const sw = ann.width / dimensions.width;
                  return (
                    <ellipse
                      key={ann.id}
                      cx={cx}
                      cy={cy}
                      rx={rx}
                      ry={ry}
                      stroke={ann.color}
                      strokeWidth={sw}
                      fill={ann.fill ? ann.color : 'none'}
                      fillOpacity={ann.fill ? 0.25 : 0}
                    />
                  );
                } else if (ann.type === 'line') {
                  const sw = ann.width / dimensions.width;
                  return (
                    <line
                      key={ann.id}
                      x1={ann.startX}
                      y1={ann.startY}
                      x2={ann.endX}
                      y2={ann.endY}
                      stroke={ann.color}
                      strokeWidth={sw}
                    />
                  );
                }
                return null;
              })()}
            </svg>

            {/* Absolute positioning overlay HTML elements for editable texts */}
            {annotations
              .filter((a) => a.type === 'text')
              .map((ann: any) => (
                <div
                  key={ann.id}
                  style={{
                    left: `${ann.x * 100}%`,
                    top: `${ann.y * 100}%`,
                    transform: 'translateY(-50%)',
                    color: ann.color,
                    fontSize: `${(ann.size * dimensions.width) / 600}px`, // scaled font size
                  }}
                  className="absolute pointer-events-auto z-25 font-sans whitespace-nowrap leading-none select-text cursor-text"
                >
                  {editingTextId === ann.id ? (
                    <input
                      autoFocus
                      type="text"
                      value={ann.text}
                      onChange={(e) =>
                        onUpdateAnnotation({
                          ...ann,
                          text: e.target.value,
                        })
                      }
                      onBlur={() => {
                        setEditingTextId(null);
                        if (!ann.text.trim()) {
                          onRemoveAnnotation(ann.id);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          setEditingTextId(null);
                          if (!ann.text.trim()) {
                            onRemoveAnnotation(ann.id);
                          }
                        }
                      }}
                      style={{
                        color: ann.color,
                        fontSize: `inherit`,
                        background: 'transparent',
                        outline: 'none',
                        borderBottom: `1px dashed ${ann.color}`,
                        minWidth: '120px',
                      }}
                    />
                  ) : (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingTextId(ann.id);
                      }}
                      className="group cursor-text border border-transparent hover:border-dashed hover:border-gray-300 dark:hover:border-zinc-750 px-1 py-0.5 rounded"
                    >
                      {ann.text || 'Click to write text'}
                    </span>
                  )}
                </div>
              ))}
          </div>
        )}

        {/* Global Loading Spinner for the canvas context rendering */}
        {loading && (
          <div className="absolute inset-0 bg-white/70 dark:bg-zinc-950/70 z-30 flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-5 h-5 text-indigo-500 animate-spin" />
            <span className="text-[10px] font-mono font-medium text-gray-500">Rendering high-res page context</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function EditView() {
  const [fileItem, setFileItem] = useState<FileItem | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // States for toolbar editing properties
  const [activeTool, setActiveTool] = useState<EditorTool>('scroll');
  const [activeColor, setActiveColor] = useState('#DC2626'); // Red by default
  const [brushWidth, setBrushWidth] = useState(3);
  const [shapeFill, setShapeFill] = useState(false);

  // Active annotation set state
  const [annotations, setAnnotations] = useState<Annotation[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadPdf = async (file: File) => {
    setError(null);
    setPdfDoc(null);
    setFileItem(null);
    setAnnotations([]);
    setActiveTool('scroll');

    try {
      setIsProcessing(true);
      const arrayBuffer = await file.arrayBuffer();

      const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      setPdfDoc(doc);
      setFileItem({
        id: Math.random().toString(36).substring(2, 9),
        file,
        name: file.name,
        size: file.size,
        pageCount: doc.numPages,
      });
    } catch (err) {
      console.error(err);
      setError('Unable to parse or load this PDF. Ensure the file is not secured or broken.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAddAnnotation = (ann: Annotation) => {
    setAnnotations((prev) => [...prev, ann]);
  };

  const handleUpdateAnnotation = (updated: Annotation) => {
    setAnnotations((prev) => prev.map((ann) => (ann.id === updated.id ? updated : ann)));
  };

  const handleRemoveAnnotation = (id: string) => {
    setAnnotations((prev) => prev.filter((ann) => ann.id !== id));
  };

  const handleUndo = () => {
    if (annotations.length === 0) return;
    setAnnotations((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setAnnotations([]);
  };

  const handleDownload = async () => {
    if (!fileItem) return;

    try {
      setIsProcessing(true);
      setError(null);

      const modifiedBytes = await saveAnnotationsToPdf(fileItem.file, annotations);

      const blob = new Blob([modifiedBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileItem.name.replace(/\.pdf$/i, '_annotated.pdf');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error(err);
      setError('Failed to embed annotations into pdf document file bounds.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-4">
      {/* Title */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-800 flex items-center md:justify-start justify-center gap-2">
            <Edit2 className="w-6 h-6 text-indigo-500" />
            Edit & Annotate PDF
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1 font-medium">
            Draw, write, highlight, and embed vector geometry into target document pages completely client-side.
          </p>
        </div>

        {fileItem && (
          <button
            onClick={handleDownload}
            disabled={isProcessing}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-md shadow-indigo-100 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-45"
          >
            {isProcessing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Save & Export PDF
          </button>
        )}
      </div>

      {!fileItem ? (
        /* File Uploader Dropzone */
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              loadPdf(e.dataTransfer.files[0]);
            }
          }}
          className="border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-2xl flex flex-col items-center justify-center p-12 transition-all cursor-pointer bg-white"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => e.target.files && e.target.files[0] && loadPdf(e.target.files[0])}
          />
          <div className="bg-indigo-50 p-4 rounded-xl text-indigo-600 mb-4">
            <Edit2 className="w-8 h-8 animate-pulse" />
          </div>
          <div className="text-center space-y-1">
            <p className="text-sm font-bold text-slate-700">
              Drag and drop your PDF here, or <span className="text-indigo-600 font-bold underline">browse file</span>
            </p>
            <p className="text-xs text-slate-400">
              Full vectors and text rendering layers overlay. Secure sandbox workspace.
            </p>
          </div>
          {error && (
            <div className="mt-4 p-3 bg-rose-50 border border-rose-100 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span className="text-xs text-rose-750 font-medium">{error}</span>
            </div>
          )}
        </div>
      ) : (
        /* Workspace Editor */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Snap-on floating type Sidebar Controls toolbar */}
          <div className="lg:col-span-1 border border-slate-200 bg-white rounded-2xl p-5 space-y-5 lg:sticky lg:top-4 z-40 shadow-xs">
            {/* Header file details */}
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 block">Document Details</label>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[11px] text-slate-500 font-medium">Filename</span>
                  <span className="text-[11px] font-bold text-slate-700 max-w-[100px] truncate" title={fileItem.name}>{fileItem.name}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-slate-500 font-medium">Page Count</span>
                  <span className="text-[11px] font-bold text-slate-700">{fileItem.pageCount} Pages</span>
                </div>
                <div className="w-full bg-slate-200 h-1 rounded-full mt-3 overflow-hidden">
                  <div className="bg-indigo-500 h-full w-full"></div>
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Tool Selection */}
            <div className="space-y-2.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Drawing Tools</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'scroll', icon: MousePointer, label: 'Select' },
                  { id: 'text', icon: Type, label: 'Text' },
                  { id: 'draw', icon: Edit2, label: 'Pen' },
                  { id: 'highlight', icon: Highlighter, label: 'Marker' },
                  { id: 'rect', icon: Square, label: 'Box' },
                  { id: 'circle', icon: Circle, label: 'Circle' },
                  { id: 'line', icon: Slash, label: 'Line' },
                ].map((tool) => {
                  const isActive = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      onClick={() => setActiveTool(tool.id as any)}
                      className={`p-3 border rounded-xl flex flex-col items-center gap-1 transition-all select-none cursor-pointer ${
                        isActive
                          ? 'border-indigo-100 bg-indigo-50 text-indigo-600 font-semibold'
                          : 'border-slate-100 hover:border-indigo-200 text-slate-500 hover:text-slate-800'
                      }`}
                      title={tool.label}
                    >
                      <tool.icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-500'}`} />
                      <span className="text-[11px] font-semibold">{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Customizer modifiers */}
            {activeTool !== 'scroll' && (
              <div className="space-y-4 pt-1">
                {/* Color picking palette */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Color</label>
                  <div className="flex flex-wrap gap-2">
                    {COLORS.map((col) => (
                      <button
                        key={col}
                        onClick={() => setActiveColor(col)}
                        style={{ backgroundColor: col }}
                        className={`w-6 h-6 rounded-full cursor-pointer border-2 transition-all hover:scale-110 flex items-center justify-center ${
                          activeColor === col ? 'border-white ring-2 ring-indigo-500 shadow-md' : 'border-transparent'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Sizing slider */}
                <div className="space-y-2">
                  <div className="flex justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <span>
                      {activeTool === 'text' ? 'Font Size' : 'Brush Width'}
                    </span>
                    <span className="text-slate-700">{brushWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={activeTool === 'text' ? 10 : 1}
                    max={activeTool === 'text' ? 40 : 18}
                    value={brushWidth}
                    onChange={(e) => setBrushWidth(parseInt(e.target.value, 10))}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                {/* Fill Toggle for boxes */}
                {['rect', 'circle'].includes(activeTool) && (
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={shapeFill}
                      onChange={(e) => setShapeFill(e.target.checked)}
                      className="rounded border-slate-300 accent-indigo-600 text-indigo-600 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-xs text-slate-600 font-medium">Solid Shape Fill</span>
                  </label>
                )}
              </div>
            )}

            <hr className="border-slate-100" />

            {/* Actions panel */}
            <div className="space-y-2.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Workspace Tasks</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleUndo}
                  disabled={annotations.length === 0}
                  className="py-2.5 px-2 rounded-xl text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-35 transition-colors"
                >
                  <Undo className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  onClick={handleClear}
                  disabled={annotations.length === 0}
                  className="py-2.5 px-2 rounded-xl text-xs font-semibold border border-rose-100 text-rose-600 hover:bg-rose-50 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-35 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>

              <button
                onClick={() => {
                  setFileItem(null);
                  setPdfDoc(null);
                  setAnnotations([]);
                }}
                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-800 rounded-lg text-center text-[10px] font-bold transition-colors cursor-pointer"
              >
                Insert different file
              </button>
            </div>
          </div>

          {/* Large Vertical Preview of all Pages */}
          <div className="lg:col-span-3 space-y-8 flex flex-col items-center max-h-[80vh] overflow-y-auto scrollbar-thin p-5 border border-slate-200 bg-slate-100/40 rounded-2xl">
            {pdfDoc &&
              Array.from({ length: fileItem.pageCount || 0 }, (_, idx) => {
                const pageAnns = annotations.filter((a) => a.pageIndex === idx);

                return (
                  <EditablePage
                    key={idx}
                    pdfDoc={pdfDoc}
                    pageIndex={idx}
                    annotations={pageAnns}
                    activeTool={activeTool}
                    activeColor={activeColor}
                    brushWidth={brushWidth}
                    shapeFill={shapeFill}
                    onAddAnnotation={handleAddAnnotation}
                    onUpdateAnnotation={handleUpdateAnnotation}
                    onRemoveAnnotation={handleRemoveAnnotation}
                  />
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
