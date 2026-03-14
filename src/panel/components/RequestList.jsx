/**
 * components/RequestList.jsx
 *
 * Displays the list of captured network requests in a table layout
 * similar to the Chrome DevTools Network panel.
 */

import React, { useMemo } from 'react';

// ============================================================================
// Helper: derive status badge class
// ============================================================================
function statusClass(code) {
  if (!code) return 'status-0';
  if (code >= 500) return 'status-5xx';
  if (code >= 400) return 'status-4xx';
  if (code >= 300) return 'status-3xx';
  return 'status-2xx';
}

// ============================================================================
// Helper: shorten URL for display
// ============================================================================
function shortUrl(url) {
  try {
    const u = new URL(url);
    return u.pathname + (u.search || '');
  } catch {
    return url;
  }
}

// ============================================================================
// Helper: format time
// ============================================================================
function formatTime(ms) {
  if (!ms) return '–';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

// ============================================================================
// Component
// ============================================================================
export default function RequestList({ requests, filter, selected, onSelect }) {
  const filtered = useMemo(() => {
    if (!filter) return requests;
    const q = filter.toLowerCase();
    return requests.filter(
      (r) =>
        r.url.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        String(r.status).includes(q)
    );
  }, [requests, filter]);

  if (filtered.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-gray-600 gap-2">
        <span className="text-3xl">📡</span>
        <p className="text-sm">
          {requests.length === 0
            ? 'No requests captured yet. Browse the page to see API calls here.'
            : 'No requests match your filter.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto">
      {/* Table header */}
      <table className="w-full text-xs border-collapse">
        <thead className="sticky top-0 bg-[#16161e] z-10">
          <tr className="border-b border-[#2a2b3d] text-gray-500 uppercase tracking-wider">
            <Th w="w-12">Method</Th>
            <Th>URL</Th>
            <Th w="w-14">Status</Th>
            <Th w="w-12">Type</Th>
            <Th w="w-16">Time</Th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((req) => {
            const isSelected = selected?.id === req.id;
            return (
              <tr
                key={req.id}
                onClick={() => onSelect(req)}
                className={`border-b border-[#2a2b3d]/50 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-indigo-500/10 border-l-2 border-l-indigo-500'
                    : 'hover:bg-[#1e1f2e]'
                }`}
              >
                {/* Method */}
                <td className="px-2 py-1.5">
                  <span className={methodColor(req.method)}>{req.method}</span>
                </td>

                {/* URL */}
                <td className="px-2 py-1.5 max-w-0 w-full">
                  <div className="truncate font-mono text-gray-300" title={req.url}>
                    <span className="text-gray-500 mr-1">{hostOf(req.url)}</span>
                    <span>{pathOf(req.url)}</span>
                  </div>
                </td>

                {/* Status */}
                <td className="px-2 py-1.5 text-center">
                  <span
                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${statusClass(
                      req.status
                    )}`}
                  >
                    {req.status || '—'}
                  </span>
                </td>

                {/* Type */}
                <td className="px-2 py-1.5 text-gray-500 text-center uppercase">
                  {req.type}
                </td>

                {/* Time */}
                <td className="px-2 py-1.5 text-gray-500 text-right pr-3 font-mono">
                  {formatTime(req.time)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ============================================================================
// Sub-components
// ============================================================================
function Th({ children, w = '' }) {
  return (
    <th className={`px-2 py-2 text-left font-medium ${w}`}>{children}</th>
  );
}

function methodColor(method) {
  const colors = {
    GET:    'text-emerald-400',
    POST:   'text-blue-400',
    PUT:    'text-yellow-400',
    PATCH:  'text-orange-400',
    DELETE: 'text-red-400',
    HEAD:   'text-purple-400',
  };
  return colors[method?.toUpperCase()] || 'text-gray-400';
}

function hostOf(url) {
  try { return new URL(url).host; } catch { return ''; }
}

function pathOf(url) {
  try {
    const u = new URL(url);
    return u.pathname + (u.search || '');
  } catch { return url; }
}
