/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

import { Scissors, Upload, Download, Check, AlertCircle, FileText, CheckSquare, Square, RefreshCw, Archive } from 'lucide-react';
import { FileItem } from '../types';
import { getPdfPageCount, splitPdf, createZipArchive } from '../utils/pdfHelpers';

// Thumbnail renderer for PDFJS
function PageThumbnail({ pdfDoc, pageNumber }: { pdfDoc: pdfjsLib.PDFDocumentProxy; pageNumber: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    let renderTask: any = null;

    const render = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (!isMounted) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        // Retrieve original viewport and calculate scale for ~140px width
        const originalViewport = page.getViewport({ scale: 1.0 });
        const scale = 140 / originalViewport.width;
        const viewport = page.getViewport({ scale });

        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        renderTask = page.render({
          canvasContext: context,
          viewport: viewport,
          canvas: canvas,
        });

        await renderTask.promise;
        if (isMounted) setLoading(false);
      } catch (err) {
        console.error('Thumbnail render failed:', err);
      }
    };

    render();

    return () => {
      isMounted = false;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch (e) {}
      }
    };
  }, [pdfDoc, pageNumber]);

  return (
    <div className="relative w-full aspect-[3/4] bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center overflow-hidden">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50">
          <RefreshCw className="w-4 h-4 text-indigo-500 animate-spin" />
        </div>
      )}
      <canvas ref={canvasRef} className="max-w-full max-h-full object-contain" />
    </div>
  );
}

export default function SplitView() {
  const [fileItem, setFileItem] = useState<FileItem | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [rangeInput, setRangeInput] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [splitMode, setSplitMode] = useState<'single' | 'zip'>('single');
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parse custom range string helper (e.g. "1-3, 5")
  const parseRangeString = (input: string, maxPages: number): { start: number; end: number }[] => {
    const segments = input.split(',');
    const ranges: { start: number; end: number }[] = [];

    for (const seg of segments) {
      const trimmed = seg.trim();
      if (!trimmed) continue;

      if (trimmed.includes('-')) {
        const parts = trimmed.split('-');
        if (parts.length !== 2) throw new Error(`Invalid range format segment: "${trimmed}"`);
        const start = parseInt(parts[0], 10);
        const end = parseInt(parts[1], 10);

        if (isNaN(start) || isNaN(end)) throw new Error(`Non-numeric character in range: "${trimmed}"`);
        if (start < 1 || end > maxPages || start > end) {
          throw new Error(`Out of bounds range: "${trimmed}". Must be between 1 and ${maxPages}.`);
        }
        ranges.push({ start, end });
      } else {
        const pageNum = parseInt(trimmed, 10);
        if (isNaN(pageNum)) throw new Error(`Invalid page number segment: "${trimmed}"`);
        if (pageNum < 1 || pageNum > maxPages) {
          throw new Error(`Out of bounds page: ${pageNum}. Must be between 1 and ${maxPages}.`);
        }
        ranges.push({ start: pageNum, end: pageNum });
      }
    }

    return ranges;
  };

  const loadPdfDocument = async (file: File) => {
    setError(null);
    setPdfDoc(null);
    setFileItem(null);
    setSelectedPages([]);
    setRangeInput('');

    try {
      setIsProcessing(true);
      const arrayBuffer = await file.arrayBuffer();
      
      // Load standard PDFJS document proxy
      const loadedDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      setPdfDoc(loadedDoc);
      
      setFileItem({
        id: Math.random().toString(36).substring(2, 9),
        file,
        name: file.name,
        size: file.size,
        pageCount: loadedDoc.numPages,
      });

      // Default select all pages
      const allPages = Array.from({ length: loadedDoc.numPages }, (_, i) => i + 1);
      setSelectedPages(allPages);
      setRangeInput(`1-${loadedDoc.numPages}`);
    } catch (err: any) {
      console.error(err);
      setError('Unable to parse or read this PDF document. Ensure it is not password-protected.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const first = e.dataTransfer.files[0];
      if (first.type === 'application/pdf' || first.name.toLowerCase().endsWith('.pdf')) {
        loadPdfDocument(first);
      } else {
        setError('Please load valid PDF files only.');
      }
    }
  };

  const togglePageSelect = (pageNumber: number) => {
    setSelectedPages((prev) => {
      const updated = prev.includes(pageNumber)
        ? prev.filter((p) => p !== pageNumber)
        : [...prev, pageNumber].sort((a, b) => a - b);
      
      // Re-create simple range input representation
      if (updated.length === 0) {
        setRangeInput('');
      } else {
        setRangeInput(makeRangeString(updated));
      }
      return updated;
    });
  };

  // Convert array like [1,2,3,5] to string text "1-3, 5"
  const makeRangeString = (pages: number[]): string => {
    if (pages.length === 0) return '';
    const sorted = [...pages].sort((a, b) => a - b);
    const parts: string[] = [];
    let start = sorted[0];
    let prev = sorted[0];

    for (let i = 1; i <= sorted.length; i++) {
      const curr = sorted[i];
      if (curr === prev + 1) {
        prev = curr;
      } else {
        if (start === prev) {
          parts.push(`${start}`);
        } else {
          parts.push(`${start}-${prev}`);
        }
        start = curr;
        prev = curr;
      }
    }

    return parts.join(', ');
  };

  const handleRangeInputChange = (val: string) => {
    setRangeInput(val);
    setError(null);
    if (!fileItem?.pageCount) return;

    try {
      if (!val.trim()) {
        setSelectedPages([]);
        return;
      }
      const parsedRanges = parseRangeString(val, fileItem.pageCount);
      const uniquePages = new Set<number>();
      for (const range of parsedRanges) {
        for (let p = range.start; p <= range.end; p++) {
          uniquePages.add(p);
        }
      }
      setSelectedPages(Array.from(uniquePages).sort((a, b) => a - b));
    } catch (err: any) {
      // Just visually report coordinate boundaries lightly, don't break flow while typing
    }
  };

  const handleSplitExport = async () => {
    if (!fileItem || !pdfDoc) return;
    setError(null);

    // Re-verify range structure validity
    let ranges: { start: number; end: number }[] = [];
    try {
      ranges = parseRangeString(rangeInput, fileItem.pageCount || pdfDoc.numPages);
    } catch (err: any) {
      setError(err?.message || 'Invalid page range format. Example matches: 1-3, 5, 8-12');
      return;
    }

    if (ranges.length === 0) {
      setError('Please select at least one page range to extract.');
      return;
    }

    try {
      setIsProcessing(true);
      
      if (splitMode === 'zip') {
        // Individual files packaged within a ZIP archive
        const results = await splitPdf(fileItem.file, ranges, true);
        if (Array.isArray(results)) {
          const zipBlob = await createZipArchive(results);
          const url = URL.createObjectURL(zipBlob);
          const link = document.createElement('a');
          const outputZipName = fileItem.name.replace(/\.pdf$/i, '_extracted_pages.zip');
          link.href = url;
          link.download = outputZipName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        }
      } else {
        // Single file containing only selected pages concatenated
        const outputBytes = await splitPdf(fileItem.file, ranges, false);
        if (outputBytes instanceof Uint8Array) {
          const blob = new Blob([outputBytes], { type: 'application/pdf' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          const outputPdfName = fileItem.name.replace(/\.pdf$/i, '_extracted.pdf');
          link.href = url;
          link.download = outputPdfName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        }
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'Failed to split the PDF file.');
    } finally {
      setIsProcessing(false);
    }
  };

  const selectAll = () => {
    if (!fileItem?.pageCount) return;
    const all = Array.from({ length: fileItem.pageCount }, (_, i) => i + 1);
    setSelectedPages(all);
    setRangeInput(`1-${fileItem.pageCount}`);
    setError(null);
  };

  const clearSelection = () => {
    setSelectedPages([]);
    setRangeInput('');
    setError(null);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4">
      {/* Title */}
      <div className="text-center md:text-left">
        <h1 className="text-xl md:text-2xl font-bold text-slate-800 flex items-center md:justify-start justify-center gap-2">
          <Scissors className="w-6 h-6 text-indigo-500" />
          Split PDF Document
        </h1>
        <p className="text-xs md:text-sm text-slate-500 mt-1 font-medium">
          Pick pages, ranges, or separate individual segments to export as custom sub-PDF docs.
        </p>
      </div>

      <AnimatePresence mode="wait">
        {!fileItem ? (
          /* Drag & Drop zone */
          <motion.div
            key="upload"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-12 transition-all duration-200 cursor-pointer ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/20'
                : 'border-slate-200 hover:border-indigo-400 bg-white'
            }`}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => e.target.files && e.target.files[0] && loadPdfDocument(e.target.files[0])}
            />
            <div className="bg-indigo-50 p-4 rounded-xl text-indigo-600 mb-4">
              <Scissors className="w-8 h-8" />
            </div>
            <div className="text-center space-y-1">
              <p className="text-sm font-bold text-slate-700">
                Drag and drop your PDF file here, or <span className="text-indigo-600 font-bold underline">browse file</span>
              </p>
              <p className="text-xs text-slate-400">
                Process heavy document matrices safely on your own computer.
              </p>
            </div>
          </motion.div>
        ) : (
          /* Editing Workspace */
          <motion.div
            key="workspace"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start"
          >
            {/* Sidebar Controls */}
            <div className="lg:col-span-1 space-y-5 bg-white rounded-2xl border border-slate-200 p-5">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 block">Document Details</label>
                <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100 space-y-1.5">
                  <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                    <span>Filename:</span>
                    <span className="font-bold text-slate-750 max-w-[120px] truncate" title={fileItem.name}>{fileItem.name}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                    <span>Size:</span>
                    <span className="font-bold text-slate-750">{parseFloat((fileItem.size / 1024 / 1024).toFixed(2))} MB</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                    <span>Total pages:</span>
                    <span className="font-bold text-slate-750">{fileItem.pageCount} Pages</span>
                  </div>
                </div>
              </div>

              <hr className="border-slate-100" />

              {/* Range settings */}
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  Select Page Range
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={rangeInput}
                    onChange={(e) => handleRangeInputChange(e.target.value)}
                    placeholder="e.g. 1-3, 5, 8-12"
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 font-medium"
                  />
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed font-medium">
                  Select pages from the grid or enter custom page intervals (separated by commas).
                </p>
              </div>

              {/* Mode setting */}
              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-700 block">
                  Extraction Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setSplitMode('single')}
                    className={`p-2.5 text-xs font-medium rounded-lg text-center cursor-pointer transition-colors border ${
                      splitMode === 'single'
                        ? 'border-indigo-100 bg-indigo-50 text-indigo-600 font-semibold'
                        : 'border-slate-100 hover:border-indigo-200 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-1.5">
                      <FileText className="w-4 h-4" />
                      Merge Selected
                    </div>
                  </button>
                  <button
                    onClick={() => setSplitMode('zip')}
                    className={`p-2.5 text-xs font-medium rounded-lg text-center cursor-pointer transition-colors border ${
                      splitMode === 'zip'
                        ? 'border-indigo-100 bg-indigo-50 text-indigo-600 font-semibold'
                        : 'border-slate-100 hover:border-indigo-200 text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-1.5">
                      <Archive className="w-4 h-4" />
                      Separate PDFs (ZIP)
                    </div>
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-lg flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span className="text-[10px] font-semibold text-rose-750 leading-normal">
                    {error}
                  </span>
                </div>
              )}

              <div className="pt-2">
                <button
                  onClick={handleSplitExport}
                  disabled={isProcessing || selectedPages.length === 0}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Running Split...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Split & Download
                    </>
                  )}
                </button>
                
                <button
                  onClick={() => {
                    setFileItem(null);
                    setPdfDoc(null);
                  }}
                  className="w-full text-center mt-3 text-[10px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Upload different file
                </button>
              </div>
            </div>

            {/* Pages Grid Visualizer */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Document Blueprint
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    ({selectedPages.length} of {fileItem.pageCount} pages selected)
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={selectAll}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded text-[10px] font-bold text-slate-600 hover:text-slate-800 transition-colors cursor-pointer border border-slate-200/40"
                  >
                    Select All
                  </button>
                  <button
                    onClick={clearSelection}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded text-[10px] font-bold text-slate-600 hover:text-slate-800 transition-colors cursor-pointer border border-slate-200/40"
                  >
                    Deselect All
                  </button>
                </div>
              </div>

              {pdfDoc && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 p-5 border border-slate-200 bg-white rounded-2xl max-h-[60vh] overflow-y-auto shadow-xs">
                  {Array.from({ length: fileItem.pageCount || 0 }, (_, idx) => {
                    const pageNumber = idx + 1;
                    const isSelected = selectedPages.includes(pageNumber);

                    return (
                      <div
                        key={idx}
                        onClick={() => togglePageSelect(pageNumber)}
                        className={`relative group rounded-xl p-2 select-none border-2 transition-all duration-150 cursor-pointer ${
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50/10'
                            : 'border-transparent hover:border-slate-200'
                        }`}
                      >
                        {/* Selected overlay check */}
                        <div className="absolute top-3.5 right-3.5 z-10">
                          {isSelected ? (
                            <div className="bg-indigo-600 text-white rounded-full p-1 shadow-sm">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          ) : (
                            <div className="bg-white/80 border border-slate-200 rounded-full p-1 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity">
                              <div className="w-3 h-3" />
                            </div>
                          )}
                        </div>

                        {/* Page representation */}
                        <PageThumbnail pdfDoc={pdfDoc} pageNumber={pageNumber} />
                        
                        <div className="mt-2 text-center">
                          <span className="text-[10px] font-mono font-bold text-slate-500">
                            Page {pageNumber}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
