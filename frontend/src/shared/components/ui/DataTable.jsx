/**
 * @fileoverview Data table component.
 * Supports sorting, column visibility toggle, pagination, search filtering, and exports.
 */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search, ChevronDown, ChevronUp, SlidersHorizontal, Download, Printer,
  Check, FileSpreadsheet, Info, ChevronLeft, ChevronRight
} from 'lucide-react';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Divider } from '@astryxdesign/core/Divider';
import Button from './Button';

export default function DataTable({
  tableId,
  columns = [],
  data = [],
  searchPlaceholder = 'Search records...',
  emptyMessage = 'No matching records found',
  onRowClick,
  actions,
  extraExportOptions,
  selectable = false,
  selectedRows = [],
  onSelectionChange,
}) {
  // Saved preferences in local storage
  const getStoredPref = (key, fallback) => {
    try {
      const item = localStorage.getItem(`table_pref_${tableId}_${key}`);
      return item ? JSON.parse(item) : fallback;
    } catch {
      return fallback;
    }
  };

  const setStoredPref = (key, value) => {
    try {
      localStorage.setItem(`table_pref_${tableId}_${key}`, JSON.stringify(value));
    } catch (e) {
      console.warn('Failed to store table preferences', e);
    }
  };

  // State
  const [filterQuery, setFilterQuery] = useState('');
  const [density, setDensity] = useState(() => getStoredPref('density', 'comfortable'));
  const [sortState, setSortState] = useState(() => getStoredPref('sort', { columnId: null, direction: null }));
  const [columnWidths, setColumnWidths] = useState(() => getStoredPref('widths', {}));
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const list = columns.map((c) => c.id);
    return getStoredPref('visible', list);
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Column and Export menus
  const [showVisibilityMenu, setShowVisibilityMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const menuRef = useRef(null);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowVisibilityMenu(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setShowExportMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setStoredPref('density', density);
    // setStoredPref is a stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [density]);

  useEffect(() => {
    setStoredPref('sort', sortState);
    // setStoredPref is a stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortState]);

  useEffect(() => {
    setStoredPref('visible', visibleColumns);
    // setStoredPref is a stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleColumns]);

  // New filter results always reset pagination to page 1 (intentional).
  useEffect(() => {
    setCurrentPage(1);
  }, [filterQuery, data.length]);

  // Column resizing
  const handleResizeStart = (e, colId) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startWidth = columnWidths[colId] || columns.find((c) => c.id === colId)?.width || 120;

    const handleMouseMove = (moveEvent) => {
      const deltaX = moveEvent.clientX - startX;
      const targetWidth = Math.max(60, startWidth + deltaX);
      setColumnWidths((prev) => {
        const next = { ...prev, [colId]: targetWidth };
        setStoredPref('widths', next);
        return next;
      });
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const toggleColumnVisibility = (colId) => {
    setVisibleColumns((prev) => {
      if (prev.includes(colId)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== colId);
      }
      return [...prev, colId];
    });
  };

  // Filter and sort data
  const processedData = useMemo(() => {
    let result = [...data];
    if (filterQuery.trim()) {
      const q = filterQuery.toLowerCase();
      result = result.filter((row) => {
        return columns.some((col) => {
          if (!visibleColumns.includes(col.id)) return false;
          const val = col.accessor ? (typeof col.accessor === 'function' ? col.accessor(row) : row[col.accessor]) : row[col.id];
          if (val == null) return false;
          return String(val).toLowerCase().includes(q);
        });
      });
    }

    if (sortState.columnId && sortState.direction) {
      const colId = sortState.columnId;
      const dir = sortState.direction === 'asc' ? 1 : -1;
      const col = columns.find((c) => c.id === colId);

      result.sort((a, b) => {
        const valA = col?.accessor ? (typeof col.accessor === 'function' ? col.accessor(a) : a[col.accessor]) : a[colId];
        const valB = col?.accessor ? (typeof col.accessor === 'function' ? col.accessor(b) : b[col.accessor]) : b[colId];

        if (valA == null && valB == null) return 0;
        if (valA == null) return 1;
        if (valB == null) return -1;

        if (typeof valA === 'number' && typeof valB === 'number') {
          return (valA - valB) * dir;
        }
        return String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' }) * dir;
      });
    }

    return result;
  }, [data, filterQuery, sortState, visibleColumns, columns]);

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return processedData.slice(start, start + pageSize);
  }, [processedData, currentPage, pageSize]);

  const totalPages = Math.max(1, Math.ceil(processedData.length / pageSize));

  const handleSortToggle = (colId) => {
    setSortState((prev) => {
      if (prev.columnId === colId) {
        if (prev.direction === 'asc') return { columnId: colId, direction: 'desc' };
        return { columnId: null, direction: null };
      }
      return { columnId: colId, direction: 'asc' };
    });
  };

  const isRowSelected = (row) => {
    const rawId = row.patient_id || row.id || row.key;
    return selectedRows.includes(rawId);
  };

  const handleSelectRow = (row, e) => {
    e.stopPropagation();
    const rawId = row.patient_id || row.id || row.key;
    let nextSelected = [];
    if (selectedRows.includes(rawId)) {
      nextSelected = selectedRows.filter((id) => id !== rawId);
    } else {
      nextSelected = [...selectedRows, rawId];
    }
    onSelectionChange?.(nextSelected);
  };

  const handleSelectAll = () => {
    if (selectedRows.length === processedData.length) {
      onSelectionChange?.([]);
    } else {
      const ids = processedData.map((row) => row.patient_id || row.id || row.key);
      onSelectionChange?.(ids);
    }
  };

  // Export options
  const exportToCSV = () => {
    const headers = columns.filter((c) => visibleColumns.includes(c.id)).map((c) => `"${c.label}"`).join(',');
    const rows = processedData.map((row) => {
      return columns
        .filter((c) => visibleColumns.includes(c.id))
        .map((c) => {
          const val = c.accessor ? (typeof c.accessor === 'function' ? c.accessor(row) : row[c.accessor]) : row[c.id];
          const cleanText = val != null ? String(val).replace(/"/g, '""') : '';
          return `"${cleanText}"`;
        })
        .join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `table_export_${tableId || 'report'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportToExcel = () => {
    const headers = columns.filter((c) => visibleColumns.includes(c.id)).map((c) => c.label).join('\t');
    const rows = processedData.map((row) => {
      return columns
        .filter((c) => visibleColumns.includes(c.id))
        .map((c) => {
          const val = c.accessor ? (typeof c.accessor === 'function' ? c.accessor(row) : row[c.accessor]) : row[c.id];
          return val != null ? String(val).replace(/\t/g, ' ').replace(/\n/g, ' ') : '';
        })
        .join('\t');
    });

    const tsvContent = 'data:text/tab-separated-values;charset=utf-8,' + encodeURIComponent([headers, ...rows].join('\n'));
    const link = document.createElement('a');
    link.setAttribute('href', tsvContent);
    link.setAttribute('download', `table_export_${tableId || 'export'}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  const activeColumns = useMemo(() => {
    return columns.filter((c) => visibleColumns.includes(c.id));
  }, [columns, visibleColumns]);

  return (
    <VStack gap={3} className="w-full">
      {/* Search and actions bar */}
      <HStack
        gap={3}
        wrap="wrap"
        hAlign="between"
        vAlign="center"
        padding={4}
        className="rounded-2xl border border-border bg-card shadow-2xs"
      >
        <HStack gap={0} className="relative w-full max-w-sm shrink-0">
          <HStack
            as="span"
            gap={0}
            vAlign="center"
            aria-hidden="true"
            className="absolute inset-y-0 left-0 pl-3.5 text-foreground-muted"
          >
            <Search size={18} />
          </HStack>
          <input
            type="text"
            className="w-full min-h-11 rounded-xl border border-border bg-surface-secondary px-4 pl-10 py-2 text-sm text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/30 sm:text-base"
            placeholder={searchPlaceholder}
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
          />
        </HStack>

        <HStack gap={2} wrap="wrap" vAlign="center">
          {actions}

          {/* Density toggle */}
          <HStack
            gap={0}
            padding={0.5}
            role="group"
            aria-label="Density selector"
            className="rounded-lg border border-border bg-surface-secondary"
          >
            <button
              type="button"
              onClick={() => setDensity('comfortable')}
              className={`tactile-control rounded-md px-2.5 py-1 text-xs font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${density === 'comfortable' ? 'bg-card text-accent shadow-2xs' : 'text-muted hover:text-foreground'}`}
            >
              <Text as="span" color="inherit" className="text-xs font-bold">Comfortable</Text>
            </button>
            <button
              type="button"
              onClick={() => setDensity('compact')}
              className={`tactile-control rounded-md px-2.5 py-1 text-xs font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${density === 'compact' ? 'bg-card text-accent shadow-2xs' : 'text-muted hover:text-foreground'}`}
            >
              <Text as="span" color="inherit" className="text-xs font-bold">Compact</Text>
            </button>
          </HStack>

          {/* Column menu */}
          <HStack gap={0} className="relative" ref={menuRef}>
            <Button
              variant="outline"
              size="sm"
              icon={SlidersHorizontal}
              onClick={() => setShowVisibilityMenu(!showVisibilityMenu)}
            >
              Columns
            </Button>
            {showVisibilityMenu && (
              <VStack
                gap={1.5}
                className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-border bg-card p-2.5 shadow-xl focus:outline-none"
              >
                <Heading level={4} className="px-1 text-xs font-bold uppercase tracking-wider text-muted">
                  Toggle Columns
                </Heading>
                <VStack gap={1} className="max-h-56 overflow-y-auto">
                  {columns.map((col) => {
                    const isVisible = visibleColumns.includes(col.id);
                    return (
                      <HStack
                        as="button"
                        type="button"
                        key={col.id}
                        gap={2}
                        hAlign="between"
                        vAlign="center"
                        onClick={() => toggleColumnVisibility(col.id)}
                        className="tactile-control w-full rounded-lg px-2 py-1.5 text-xs font-medium text-foreground hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <Text as="span" color="inherit" className="text-xs font-medium">{col.label}</Text>
                        {isVisible ? (
                          <Check size={14} className="text-accent" aria-hidden="true" />
                        ) : (
                          <VStack gap={0} className="h-3.5 w-3.5 rounded border border-border" aria-hidden="true" />
                        )}
                      </HStack>
                    );
                  })}
                </VStack>
              </VStack>
            )}
          </HStack>

          {/* Consolidated Download / Export Dropdown */}
          <HStack gap={0} className="relative" ref={exportMenuRef}>
            <Button
              className="min-h-9 gap-1.5 text-xs font-semibold"
              variant="outline"
              size="sm"
              icon={Download}
              onClick={() => setShowExportMenu(!showExportMenu)}
            >
              <Text as="span" color="inherit" className="text-xs font-semibold">Download / Export</Text>
              <ChevronDown size={13} className="text-foreground-muted" aria-hidden="true" />
            </Button>
            {showExportMenu && (
              <VStack
                gap={1}
                padding={1.5}
                className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-border bg-card text-xs shadow-xl focus:outline-none"
              >
                <HStack
                  as="button"
                  type="button"
                  vAlign="center"
                  onClick={() => { setShowExportMenu(false); exportToCSV(); }}
                  className="tactile-control w-full gap-2.5 rounded-lg px-3 py-2 text-left text-foreground hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Download size={14} className="shrink-0 text-success" aria-hidden="true" />
                  <Text as="span" color="inherit" className="text-xs font-medium">Export CSV Data (.csv)</Text>
                </HStack>
                <HStack
                  as="button"
                  type="button"
                  vAlign="center"
                  onClick={() => { setShowExportMenu(false); exportToExcel(); }}
                  className="tactile-control w-full gap-2.5 rounded-lg px-3 py-2 text-left text-foreground hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <FileSpreadsheet size={14} className="shrink-0 text-info" aria-hidden="true" />
                  <Text as="span" color="inherit" className="text-xs font-medium">Export Excel (.xls)</Text>
                </HStack>
                {extraExportOptions}
                <Divider className="my-1" />
                <HStack
                  as="button"
                  type="button"
                  vAlign="center"
                  onClick={() => { setShowExportMenu(false); handlePrint(); }}
                  className="tactile-control w-full gap-2.5 rounded-lg px-3 py-2 text-left text-foreground hover:bg-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Printer size={14} className="shrink-0 text-foreground-muted" aria-hidden="true" />
                  <Text as="span" color="inherit" className="text-xs font-medium">Print View</Text>
                </HStack>
              </VStack>
            )}
          </HStack>
        </HStack>
      </HStack>

      {/* Main table */}
      <VStack gap={0} className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
        <VStack
          gap={0}
          className="w-full overflow-x-auto"
          // Keeps the original scroll cap; no tokenized height utility maps to it.
          style={{ maxHeight: 520 }}
        >
          <table className="w-full table-fixed border-collapse select-text text-left">
            <thead className="sticky top-0 z-10 border-b border-border bg-surface-secondary">
              <tr>
                {selectable && (
                  <th className="w-10 bg-surface-secondary px-3 py-2.5 text-center">
                    <input
                      type="checkbox"
                      className="shrink-0 rounded border-border text-accent focus:ring-accent"
                      checked={processedData.length > 0 && selectedRows.length === processedData.length}
                      onChange={handleSelectAll}
                    />
                  </th>
                )}

                {activeColumns.map((col, index) => {
                  const width = columnWidths[col.id] || col.width || 120;
                  const isSorted = sortState.columnId === col.id;
                  const isStickyLeft = col.sticky === 'left' && index === 0;

                  return (
                    <th
                      key={col.id}
                      // Dynamic widths and sticky offsets come from saved prefs and column config.
                      style={{
                        width,
                        left: isStickyLeft ? 0 : undefined,
                        zIndex: isStickyLeft ? 12 : undefined,
                      }}
                      className={`relative bg-surface-secondary px-4 text-sm font-bold uppercase tracking-wider text-foreground-muted select-none sm:text-base ${isStickyLeft ? 'sticky left-0 border-r border-border shadow-sm' : ''} ${col.sortable !== false ? 'cursor-pointer hover:text-foreground' : ''} ${density === 'compact' ? 'py-2.5' : 'py-3.5'}`}
                      onClick={() => col.sortable !== false && handleSortToggle(col.id)}
                    >
                      <HStack as="span" gap={1.5} vAlign="center">
                        <Text as="span" color="inherit" className="text-sm font-bold uppercase tracking-wider sm:text-base">{col.label}</Text>
                        {col.sortable !== false && isSorted && (
                          sortState.direction === 'asc'
                            ? <ChevronUp size={14} className="text-accent" aria-hidden="true" />
                            : <ChevronDown size={14} className="text-accent" aria-hidden="true" />
                        )}
                      </HStack>

                      <HStack
                        as="span"
                        gap={0}
                        className="absolute bottom-0 right-0 top-0 z-10 w-1.5 cursor-col-resize hover:bg-accent/50"
                        onMouseDown={(e) => handleResizeStart(e, col.id)}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-border">
              {paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={activeColumns.length + (selectable ? 1 : 0)} className="py-12 text-center">
                    <VStack gap={1.5} hAlign="center">
                      <Info size={20} className="text-muted" aria-hidden="true" />
                      <Text as="p" type="supporting" color="secondary" weight="medium">{emptyMessage}</Text>
                    </VStack>
                  </td>
                </tr>
              ) : (
                paginatedData.map((row) => {
                  const isSelected = isRowSelected(row);
                  return (
                    <tr
                      key={row.patient_id || row.id || row.key}
                      onClick={() => onRowClick?.(row)}
                      data-interactive={onRowClick ? 'true' : undefined}
                      data-selected={isSelected ? 'true' : undefined}
                      className={`data-table-row ${isSelected ? 'bg-primary-soft' : 'hover:bg-hover'} ${onRowClick ? 'cursor-pointer' : ''}`}
                    >
                      {selectable && (
                        <td
                          className="px-3 text-center"
                          onClick={(e) => handleSelectRow(row, e)}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            className="shrink-0 rounded border-border text-accent focus:ring-accent"
                            onChange={(e) => handleSelectRow(row, e)}
                          />
                        </td>
                      )}

                      {activeColumns.map((col, index) => {
                        const isStickyLeft = col.sticky === 'left' && index === 0;
                        const cellVal = col.accessor ? (typeof col.accessor === 'function' ? col.accessor(row) : row[col.accessor]) : row[col.id];
                        const rendered = col.render ? col.render(cellVal, row) : cellVal;

                        return (
                          <td
                            key={col.id}
                            // Sticky cell offset is dynamic geometry from the column config.
                            style={{
                              left: isStickyLeft ? 0 : undefined,
                              zIndex: isStickyLeft ? 5 : undefined,
                            }}
                            className={`overflow-hidden text-ellipsis whitespace-nowrap px-4 text-sm font-medium text-foreground sm:text-base ${isStickyLeft ? 'sticky left-0 border-r border-border bg-card shadow-sm' : ''} ${isStickyLeft ? 'font-bold' : ''} ${density === 'compact' ? 'py-2.5' : 'py-3.5'}`}
                          >
                            {rendered}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </VStack>

        {/* Pagination controls */}
        {processedData.length > 0 && (
          <HStack
            gap={3}
            wrap="wrap"
            hAlign="between"
            vAlign="center"
            className="border-t border-border bg-surface-secondary px-4 py-3.5 text-sm font-medium"
          >
            <Text type="supporting" color="secondary" className="font-medium">
              Showing{' '}
              <Text as="span" color="primary" weight="bold">{(currentPage - 1) * pageSize + 1}</Text>{' '}
              to{' '}
              <Text as="span" color="primary" weight="bold">{Math.min(currentPage * pageSize, processedData.length)}</Text>{' '}
              of{' '}
              <Text as="span" color="primary" weight="bold">{processedData.length}</Text>{' '}
              records
            </Text>

            <HStack gap={3} wrap="wrap" vAlign="center" className="font-medium">
              <HStack gap={2} vAlign="center" className="font-medium">
                <Text type="supporting" color="secondary" weight="semibold" className="text-sm uppercase">
                  Rows per page
                </Text>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="tactile-control h-9 cursor-pointer rounded-lg border border-border bg-card px-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </HStack>

              <HStack gap={1.5} vAlign="center" className="font-semibold">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(1)}
                  className="tactile-control min-h-9 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-bold text-foreground hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Go to first page"
                >
                  <Text as="span" color="inherit" className="text-sm font-bold">First</Text>
                </button>
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                  className="tactile-control flex h-9 w-9 min-h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Go to previous page"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <Text type="supporting" weight="bold" className="px-2">{currentPage} / {totalPages}</Text>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                  className="tactile-control flex h-9 w-9 min-h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Go to next page"
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(totalPages)}
                  className="tactile-control min-h-9 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-bold text-foreground hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Go to last page"
                >
                  <Text as="span" color="inherit" className="text-sm font-bold">Last</Text>
                </button>
              </HStack>
            </HStack>
          </HStack>
        )}
      </VStack>
    </VStack>
  );
}

// Alias export for backwards compatibility
export { DataTable as EnterpriseTable };
