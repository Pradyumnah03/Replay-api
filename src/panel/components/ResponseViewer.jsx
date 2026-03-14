/**
 * components/ResponseViewer.jsx
 *
 * Displays the response from a replay or the original captured response.
 * Shows status, headers, and body (with formatted JSON if applicable).
 */

import React, { useState, useMemo } from 'react';

// ============================================================================
// Helper: status badge class
// ============================================================================
function statusBadge(code) {
  if (!code) return 'status-0';
  if (code >= 500) return 'status-5xx';
  if (code >= 400) return 'status-4xx';
  if (code >= 300) return 'status-3xx';
  return 'status-2xx';
}

// ============================================================================
// Component
// ============================================================================
export default function ResponseViewer({ response, loading }) {
  const [activeTab, setActiveTab] = useState('body'); // 'body' | 'headers'

  // ---- Loading state
  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-600">
        <div className="flex items-center gap-2">
          <Spinner />
          <span className="text-xs">Sending request…</span>
        </div>
      </div>
    );
  }

  // ---- Empty state (no replay yet)
  if (!response) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-gray-600 gap-1 p-4">
        <span className="text-2xl">📬</span>
        <p className="text-xs text-center">
          Click <strong className="text-indigo-400">Replay</strong> to send the
          request and see the response here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Status bar */}
      <div className="flex items-center gap-3 px-3 py-2 border-b border-[#2a2b3d] bg-[#16161e] shrink-0">
        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${statusBadge(response.status)}`}>
          {response.status}
        </span>
        <span className="text-gray-500 text-xs">{response.statusText}</span>
        {response.time != null && (
          <span className="text-gray-600 text-xs ml-auto font-mono">{response.time} ms</span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#2a2b3d] bg-[#16161e] shrink-0">
        {['body', 'headers'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-xs capitalize transition-colors border-b-2 ${
              activeTab === tab
                ? 'border-indigo-500 text-indigo-300'
                : 'border-transparent text-gray-500 hover:text-gray-300'
            }`}
          >
            {tab}
            {tab === 'headers' && (
              <span className="ml-1 text-gray-600">
                ({Object.keys(response.responseHeaders || {}).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-3">
        {activeTab === 'body' && (
          <BodyViewer body={response.responseBody} />
        )}
        {activeTab === 'headers' && (
          <HeadersTable headers={response.responseHeaders || {}} />
        )}
      </div>
    </div>
  );
}

// ============================================================================
// BodyViewer — renders JSON nicely, falls back to raw text
// ============================================================================
function BodyViewer({ body }) {
  const { isJson, formatted } = useMemo(() => {
    if (!body) return { isJson: false, formatted: '' };
    try {
      const parsed = JSON.parse(body);
      return { isJson: true, formatted: JSON.stringify(parsed, null, 2) };
    } catch {
      return { isJson: false, formatted: body };
    }
  }, [body]);

  if (!body) {
    return <p className="text-xs text-gray-600 italic">Empty response body.</p>;
  }

  return (
    <div className="relative">
      {isJson && (
        <span className="absolute top-0 right-0 text-[10px] text-emerald-500 opacity-70">
          JSON
        </span>
      )}
      <pre
        className="font-mono text-xs text-gray-300 whitespace-pre-wrap break-all
                   bg-[#16161e] rounded p-3 border border-[#2a2b3d]"
      >
        {isJson ? <JsonTree data={JSON.parse(body)} /> : formatted}
      </pre>
    </div>
  );
}

// ============================================================================
// Simple recursive JSON tree renderer with syntax highlighting
// ============================================================================
function JsonTree({ data, indent = 0 }) {
  if (data === null) return <span className="text-gray-500">null</span>;
  if (typeof data === 'boolean') return <span className="text-purple-400">{String(data)}</span>;
  if (typeof data === 'number')  return <span className="text-blue-400">{data}</span>;
  if (typeof data === 'string')  return <span className="text-emerald-300">"{data}"</span>;

  const pad = '  '.repeat(indent);
  const padIn = '  '.repeat(indent + 1);

  if (Array.isArray(data)) {
    if (data.length === 0) return <span className="text-gray-400">[]</span>;
    return (
      <>
        {'[\n'}
        {data.map((item, i) => (
          <React.Fragment key={i}>
            {padIn}
            <JsonTree data={item} indent={indent + 1} />
            {i < data.length - 1 ? ',' : ''}
            {'\n'}
          </React.Fragment>
        ))}
        {pad}{']'}
      </>
    );
  }

  // Object
  const entries = Object.entries(data);
  if (entries.length === 0) return <span className="text-gray-400">{'{}'}</span>;

  return (
    <>
      {'{\n'}
      {entries.map(([key, val], i) => (
        <React.Fragment key={key}>
          {padIn}
          <span className="text-yellow-300">"{key}"</span>
          {': '}
          <JsonTree data={val} indent={indent + 1} />
          {i < entries.length - 1 ? ',' : ''}
          {'\n'}
        </React.Fragment>
      ))}
      {pad}{'}'}
    </>
  );
}

// ============================================================================
// HeadersTable
// ============================================================================
function HeadersTable({ headers }) {
  const entries = Object.entries(headers);
  if (entries.length === 0) {
    return <p className="text-xs text-gray-600 italic">No response headers.</p>;
  }
  return (
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="text-gray-500 border-b border-[#2a2b3d]">
          <th className="text-left px-2 py-1 font-medium w-1/3">Name</th>
          <th className="text-left px-2 py-1 font-medium">Value</th>
        </tr>
      </thead>
      <tbody>
        {entries.map(([name, value]) => (
          <tr key={name} className="border-b border-[#2a2b3d]/40 hover:bg-[#1e1f2e]">
            <td className="px-2 py-1 font-mono text-indigo-300">{name}</td>
            <td className="px-2 py-1 font-mono text-gray-300 break-all">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ============================================================================
// Spinner
// ============================================================================
function Spinner() {
  return (
    <svg
      className="animate-spin h-4 w-4 text-indigo-400"
      fill="none" viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}
