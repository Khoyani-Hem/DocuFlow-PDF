/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, FileCode, ArrowUp, ArrowDown, Trash2, Layers, AlertCircle, FileText, CheckCircle, RefreshCw } from 'lucide-react';
import { FileItem } from '../types';
import { getPdfPageCount, mergePdfs } from '../utils/pdfHelpers';

export default function MergeView() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Helper to format bytes
  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleFiles = async (newFileList: FileList | null) => {
    if (!newFileList) return;
    setError(null);
    setSuccess(false);

    const validFiles: File[] = [];
    for (let i = 0; i < newFileList.length; i++) {
      const f = newFileList[i];
      if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
        validFiles.push(f);
      }
    }

    if (validFiles.length === 0) {
      setError('Please upload valid PDF files only.');
      return;
    }

    setIsProcessing(true);
    const loadedItems: FileItem[] = [];

    for (const file of validFiles) {
      try {
        const pages = await getPdfPageCount(file);
        loadedItems.push({
          id: Math.random().toString(36).substring(2, 9),
          file,
          name: file.name,
          size: file.size,
          pageCount: pages,
        });
      } catch (err) {
        console.error(err);
        setError(`Failed to read page count for some PDF files. Adding anyway.`);
        loadedItems.push({
          id: Math.random().toString(36).substring(2, 9),
          file,
          name: file.name,
          size: file.size,
          pageCount: undefined,
        });
      }
    }

    setFiles((prev) => [...prev, ...loadedItems]);
    setIsProcessing(false);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((item) => item.id !== id));
    setSuccess(false);
  };

  const moveItem = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= files.length) return;

    const newFiles = [...files];
    const temp = newFiles[index];
    newFiles[index] = newFiles[targetIdx];
    newFiles[targetIdx] = temp;
    setFiles(newFiles);
    setSuccess(false);
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      setError('Please add at least 2 PDF files to merge.');
      return;
    }

    setIsProcessing(true);
    setError(null);
    setSuccess(false);

    try {
      const mergedBytes = await mergePdfs(files.map((f) => f.file));
      
      // Trigger browser download
      const blob = new Blob([mergedBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'merged_document.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSuccess(true);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'An error occurred while merging your PDF files.');
    } finally {
      setIsProcessing(false);
    }
  };

  const clearAll = () => {
    setFiles([]);
    setSuccess(false);
    setError(null);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 py-4">
      <div className="text-center md:text-left">
        <h1 className="text-xl md:text-2xl font-bold text-slate-800 flex items-center md:justify-start justify-center gap-2">
          <Layers className="w-6 h-6 text-indigo-500" />
          Merge PDF Documents
        </h1>
        <p className="text-xs md:text-sm text-slate-500 mt-1 font-medium">
          Upload and easily rearrange pages/files to compile them into a single, high-fidelity PDF.
        </p>
      </div>

      {/* Drag & Drop Card */}
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`relative border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-8 md:p-12 transition-all duration-200 cursor-pointer ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/20'
            : 'border-slate-200 hover:border-indigo-400 bg-white'
        }`}
        onClick={() => document.getElementById('merge-file-picker')?.click()}
      >
        <input
          id="merge-file-picker"
          type="file"
          multiple
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="bg-indigo-50 p-4 rounded-xl text-indigo-600 mb-4 transition-transform group-hover:scale-105">
          <Upload className="w-8 h-8" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-sm font-bold text-slate-700">
            Drag and drop your PDF files here, or <span className="text-indigo-600 font-bold underline">browse files</span>
          </p>
          <p className="text-xs text-slate-400">
            Combine any number of PDF files safely in your browser.
          </p>
        </div>
      </div>

      {/* Status Indicators */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-100 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          <p className="text-xs text-rose-750 font-medium">{error}</p>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100 flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold text-emerald-800">PDF Merged Successfully!</p>
            <p className="text-xs text-emerald-600 mt-0.5">Your downloaded PDF contains all compiled pages.</p>
          </div>
        </div>
      )}

      {/* Files List Workspace */}
      {files.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Compilation Queue ({files.length} {files.length === 1 ? 'file' : 'files'})
            </span>
            <button
              onClick={clearAll}
              className="text-xs font-medium text-slate-500 hover:text-rose-500 transition-colors cursor-pointer"
            >
              Clear Workspace
            </button>
          </div>

          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {files.map((item, index) => (
                <motion.li
                  key={item.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-100 rounded-xl hover:border-indigo-100 transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="bg-white border select-none border-slate-200 p-2.5 rounded-lg flex items-center justify-center text-indigo-500 shrink-0 font-mono text-xs font-bold shadow-2xs">
                      {index + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate pr-2 max-w-[200px] md:max-w-[350px]">
                        {item.name}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-slate-400">
                        <span>{formatBytes(item.size)}</span>
                        <span>•</span>
                        <span>
                          {item.pageCount !== undefined ? `${item.pageCount} ${item.pageCount === 1 ? 'page' : 'pages'}` : 'loading...'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Ordering Controls & Delete */}
                  <div className="flex items-center gap-1.5 opacity-90 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => moveItem(index, 'up')}
                      disabled={index === 0}
                      className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => moveItem(index, 'down')}
                      disabled={index === files.length - 1}
                      className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <div className="w-px h-5 bg-slate-200 mx-0.5"></div>
                    <button
                      onClick={() => removeFile(item.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-55 hover:text-rose-600 text-slate-400 transition-colors cursor-pointer"
                      title="Remove file"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <div className="pt-4 flex border-t border-slate-100 justify-end items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-[10px] font-mono text-slate-400 uppercase">Estimated Output Size</p>
              <p className="text-xs font-semibold text-slate-750">
                {formatBytes(files.reduce((acc, f) => acc + f.size, 0))}
              </p>
            </div>
            
            <button
              onClick={handleMerge}
              disabled={isProcessing || files.length < 2}
              className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-indigo-500/10"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Merging Files...
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4" />
                  Merge PDFs
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
