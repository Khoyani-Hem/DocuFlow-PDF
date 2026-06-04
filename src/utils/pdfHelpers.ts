/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
// @ts-ignore
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Annotation } from '../types';

// Set up PDF.js worker locally using Vite resource copy to prevent cross-origin iframe security blocks
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * Utility to convert hex color to RGB object
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  // Expand shorthand form (e.g. "03F") to full form (e.g. "0033FF")
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  const fullHex = hex.replace(shorthandRegex, (_, r, g, b) => r + r + g + g + b + b);

  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(fullHex);
  return result
    ? {
        r: parseInt(result[1], 10),
        g: parseInt(result[2], 10),
        b: parseInt(result[3], 10),
      }
    : { r: 0, g: 0, b: 0 };
}

/**
 * Loads a file and counts its PDF pages
 */
export async function getPdfPageCount(file: File): Promise<number> {
  const arrayBuffer = await file.arrayBuffer();
  // We can load using pdf-lib which is lightweight
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  return pdfDoc.getPageCount();
}

/**
 * Merges multiple PDF files into a single pdf
 */
export async function mergePdfs(files: File[]): Promise<Uint8Array> {
  if (files.length === 0) {
    throw new Error('No files provided for merging');
  }

  const mergedPdf = await PDFDocument.create();

  for (const file of files) {
    const arrayBuffer = await file.arrayBuffer();
    const srcPdf = await PDFDocument.load(arrayBuffer);
    const copiedPages = await mergedPdf.copyPages(srcPdf, srcPdf.getPageIndices());
    for (const page of copiedPages) {
      mergedPdf.addPage(page);
    }
  }

  return await mergedPdf.save();
}

/**
 * Splits a PDF file into individual pages or page ranges
 */
export async function splitPdf(
  file: File,
  ranges: { start: number; end: number }[],
  isZipPack: boolean = false
): Promise<{ data: Uint8Array; fileName: string }[] | Uint8Array> {
  const arrayBuffer = await file.arrayBuffer();
  const srcPdf = await PDFDocument.load(arrayBuffer);
  const totalPages = srcPdf.getPageCount();

  // Validate ranges
  for (const range of ranges) {
    if (range.start < 1 || range.end > totalPages || range.start > range.end) {
      throw new Error(`Invalid range: ${range.start}-${range.end}. Document only has ${totalPages} pages.`);
    }
  }

  if (isZipPack) {
    // Return individual files, which we can ZIP later
    const result: { data: Uint8Array; fileName: string }[] = [];
    const baseName = file.name.replace(/\.pdf$/i, '');

    for (let idx = 0; idx < ranges.length; idx++) {
      const range = ranges[idx];
      const subPdf = await PDFDocument.create();
      
      // Page indices to copy (0-indexed)
      const pageIndices: number[] = [];
      for (let p = range.start; p <= range.end; p++) {
        pageIndices.push(p - 1);
      }

      const copiedPages = await subPdf.copyPages(srcPdf, pageIndices);
      for (const page of copiedPages) {
        subPdf.addPage(page);
      }

      const subPdfBytes = await subPdf.save();
      const rangeStr = range.start === range.end ? `page_${range.start}` : `pages_${range.start}-${range.end}`;
      result.push({
        data: subPdfBytes,
        fileName: `${baseName}_${rangeStr}.pdf`,
      });
    }

    return result;
  } else {
    // Single PDF containing only the requested pages (concatenated in order)
    const subPdf = await PDFDocument.create();
    for (const range of ranges) {
      const pageIndices: number[] = [];
      for (let p = range.start; p <= range.end; p++) {
        pageIndices.push(p - 1);
      }
      const copiedPages = await subPdf.copyPages(srcPdf, pageIndices);
      for (const page of copiedPages) {
        subPdf.addPage(page);
      }
    }
    return await subPdf.save();
  }
}

/**
 * Zip helper: packages multiple files into a zip download
 */
export async function createZipArchive(files: { data: Uint8Array; fileName: string }[]): Promise<Blob> {
  const zip = new JSZip();
  for (const item of files) {
    zip.file(item.fileName, item.data);
  }
  return await zip.generateAsync({ type: 'blob' });
}

/**
 * Saves annotations of different kinds directly into a PDF
 */
export async function saveAnnotationsToPdf(
  file: File,
  annotations: Annotation[]
): Promise<Uint8Array> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  const pages = pdfDoc.getPages();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Group annotations by page
  const pageAnnotationsMap: { [key: number]: Annotation[] } = {};
  for (const ann of annotations) {
    if (!pageAnnotationsMap[ann.pageIndex]) {
      pageAnnotationsMap[ann.pageIndex] = [];
    }
    pageAnnotationsMap[ann.pageIndex].push(ann);
  }

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
    const pageAnns = pageAnnotationsMap[pageIdx];
    if (!pageAnns || pageAnns.length === 0) continue;

    const page = pages[pageIdx];
    const { width, height } = page.getSize();

    for (const ann of pageAnns) {
      const rgbColor = hexToRgb(ann.color);
      const colorVal = rgb(rgbColor.r / 255, rgbColor.g / 255, rgbColor.b / 255);

      if (ann.type === 'text') {
        const drawX = ann.x * width;
        // Text starts from bottom-left in PDF coordinate systems
        // Offset Y slightly based on font size to align closer to canvas top-left placement
        const drawY = (1 - ann.y) * height - ann.size * 0.8;

        page.drawText(ann.text, {
          x: drawX,
          y: drawY,
          size: ann.size,
          font: font,
          color: colorVal,
        });
      } else if (ann.type === 'draw' || ann.type === 'highlight') {
        if (ann.points.length < 2) continue;
        
        const isHighlight = ann.type === 'highlight';
        const opacity = isHighlight ? 0.35 : 1.0;
        // Scale thickness relative to page size, standard canvas might draw 3px as medium
        const lineThickness = ann.width * (width / 600);

        for (let i = 0; i < ann.points.length - 1; i++) {
          const pt1 = ann.points[i];
          const pt2 = ann.points[i + 1];

          page.drawLine({
            start: { x: pt1.x * width, y: (1 - pt1.y) * height },
            end: { x: pt2.x * width, y: (1 - pt2.y) * height },
            thickness: lineThickness,
            color: colorVal,
            opacity: opacity,
          });
        }
      } else if (ann.type === 'rect') {
        const x = Math.min(ann.startX, ann.endX) * width;
        const y2 = Math.max(ann.startY, ann.endY);
        const y = (1 - y2) * height; // bottom-left origin
        const rWidth = Math.abs(ann.startX - ann.endX) * width;
        const rHeight = Math.abs(ann.startY - ann.endY) * height;
        const lineThickness = ann.width * (width / 600);

        if (ann.fill) {
          page.drawRectangle({
            x,
            y,
            width: rWidth,
            height: rHeight,
            color: colorVal,
            opacity: 0.25,
          });
        }

        page.drawRectangle({
          x,
          y,
          width: rWidth,
          height: rHeight,
          borderColor: colorVal,
          borderWidth: lineThickness,
          opacity: 1.0,
        });
      } else if (ann.type === 'circle') {
        const cX = ((ann.startX + ann.endX) / 2) * width;
        const cY = (1 - (ann.startY + ann.endY) / 2) * height;
        const rx = (Math.abs(ann.startX - ann.endX) / 2) * width;
        const ry = (Math.abs(ann.startY - ann.endY) / 2) * height;
        const lineThickness = ann.width * (width / 600);

        page.drawEllipse({
          x: cX,
          y: cY,
          xScale: rx,
          yScale: ry,
          color: ann.fill ? colorVal : undefined,
          borderColor: colorVal,
          borderWidth: lineThickness,
          opacity: ann.fill ? 0.25 : 1.0,
        });
      } else if (ann.type === 'line') {
        const lineThickness = ann.width * (width / 600);
        page.drawLine({
          start: { x: ann.startX * width, y: (1 - ann.startY) * height },
          end: { x: ann.endX * width, y: (1 - ann.endY) * height },
          thickness: lineThickness,
          color: colorVal,
          opacity: 1.0,
        });
      }
    }
  }

  return await pdfDoc.save();
}
