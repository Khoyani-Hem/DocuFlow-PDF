/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BaseAnnotation {
  id: string;
  pageIndex: number; // 0-based page index in the document
}

export interface DrawAnnotation extends BaseAnnotation {
  type: 'draw' | 'highlight';
  points: { x: number; y: number }[]; // Coordinates as percentage values (0 to 1) relative to page width/height
  color: string;
  width: number; // relative/pixel width
}

export interface TextAnnotation extends BaseAnnotation {
  type: 'text';
  text: string;
  x: number; // X-coordinate as percentage (0 to 1) of page width
  y: number; // Y-coordinate as percentage (0 to 1) of page height
  color: string;
  size: number; // font size in points equivalent
}

export interface ShapeAnnotation extends BaseAnnotation {
  type: 'rect' | 'circle' | 'line';
  startX: number; // percentage (0 to 1)
  startY: number; // percentage (0 to 1)
  endX: number; // percentage (0 to 1)
  endY: number; // percentage (0 to 1)
  color: string;
  width: number;
  fill?: boolean;
}

export type Annotation = DrawAnnotation | TextAnnotation | ShapeAnnotation;

export interface FileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount?: number;
}

export type EditorTool = 'scroll' | 'text' | 'draw' | 'highlight' | 'rect' | 'circle' | 'line';
