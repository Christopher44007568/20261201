export interface ColumnDef {
  key: string;
  title: string;
  width?: number;
}

export interface RowData {
  id: string;
  groupKey: string;
  cells: Record<string, string>;
}

export interface TableDataset {
  columns: ColumnDef[];
  rows: RowData[];
  groupLabels?: Record<string, string>;
}

export type PageSize = 'A4' | 'Letter' | 'Legal';

export interface PageSettings {
  pageSize: PageSize;
  orientation: 'portrait' | 'landscape';
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  fontSizePx: number;
  cellPaddingPx: number;
  lineHeight: number;
  repeatHeader: boolean;
}

export interface Block {
  id: string;
  kind: 'group' | 'solo' | 'pinned';
  groupKey: string | null;
  rowIds: string[];
  heightPx: number;
  pinned: boolean;
  overflow: boolean;
}

export interface PageRange {
  startRowId: string;
  endRowId: string;
}

export interface PaginationPage {
  index: number;
  blocks: Block[];
  rowCount: number;
  rowIds: string[];
  groups: string[];
  contentHeightPx: number;
  reservedHeaderPx: number;
  usableHeightPx: number;
  hasOverflowBlock: boolean;
  ranges: PageRange[];
}

export interface PaginationResult {
  pages: PaginationPage[];
  blocks: Block[];
  pageWidthPx: number;
  pageHeightPx: number;
  usableHeightPx: number;
  headerHeightPx: number;
}
