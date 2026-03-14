/**
 * components/RequestEditor.jsx
 *
 * The main editing panel for a selected request.
 * Allows editing method, URL, query params, headers, and body.
 * Provides replay / replay-and-override actions.
 */

import React, { useState, useCallback } from 'react';
import ResponseViewer              from './ResponseViewer';
import { generateCurl, copyCurlToClipboard, openInPostman } from '../utils/curlGenerator';

// ============================================================================
// Helper: parse JSON safely for display
// ============================================================================
function tryFormatJson(str) {
  try {
    return JSON.stringify(JSON.parse(str), null, 2);
  } catch {
    return str;
  }
}

// ============================================================================
// HTTP method options
// ============================================================================
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

// ============================================================================
// Component
// ============================================================================
export default function RequestEditor({
  original,
  editing,
  replayResponse,
  loading,
  onUpdate,
  onReplay,
  onReplayAndOverride,
  onShowToast,
  onViewDiff,
  onBack,
}) {
  const [activeTab, setActiveTab] = useState('params'); // 'params' | 'headers' | 'body'
  const [curlCopied, setCurlCopied] = useState(false);

  // --------------------------------------------------------------------------
  // Header helpers
  // --------------------------------------------------------------------------
  const setHeader = useCallback(
    (key, value, oldKey) => {
      const headers = { ...editing.headers };
      if (oldKey && oldKey !== key) delete headers[oldKey];
      if (key) headers[key] = value;
      onUpdate({ headers });
    },
    [editing.headers, onUpdate]
  );

  const removeHeader = useCallback(
    (key) => {
      const headers = { ...editing.headers };
      delete headers[key];
      onUpdate({ headers });
    },
    [editing.headers, onUpdate]
  );

  const addHeader = useCallback(() => {
    onUpdate({ headers: { ...editing.headers, '': '' } });
  }, [editing.headers, onUpdate]);

  // --------------------------------------------------------------------------
  // Query param helpers
  // --------------------------------------------------------------------------
  const setParam = useCallback(
    (key, value, oldKey) => {
      const queryParams = { ...editing.queryParams };
      if (oldKey && oldKey !== key) delete queryParams[oldKey];
      if (key) queryParams[key] = value;
      onUpdate({ queryParams });
    },
    [editing.queryParams, onUpdate]
  );

  const removeParam = useCallback(
    (key) => {
      const queryParams = { ...editing.queryParams };
      delete queryParams[key];
      onUpdate({ queryParams });
    },
    [editing.queryParams, onUpdate]
  );

  const addParam = useCallback(() => {
    onUpdate({ queryParams: { ...editing.queryParams, '': '' } });
  }, [editing.queryParams, onUpdate]);

  // --------------------------------------------------------------------------
  // cURL / Postman
  // --------------------------------------------------------------------------
  const handleCopyCurl = useCallback(async () => {
    const curl = generateCurl(editing);
    await copyCurlToClipboard(curl);
    setCurlCopied(true);
    onShowToast('cURL command copied to clipboard!', 'success');
    setTimeout(() => setCurlCopied(false), 2000);
  }, [editing, onShowToast]);

  const handleOpenPostman = useCallback(async () => {
    const result = await openInPostman(editing);
    onShowToast(result.message, result.opened ? 'success' : 'info');
  }, [editing, onShowToast]);

  // --------------------------------------------------------------------------
  // Render
  // --------------------------------------------------------------------------
  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* ------------------------------------------------------------------ */}
      {/* Toolbar                                                              */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-[#2a2b3d] bg-[#16161e] shrink-0 flex-wrap">
        <button
          onClick={onBack}
          className="text-gray-500 hover:text-gray-300 text-xs mr-1"
        >
          ← Back
        </button>

        {/* Method selector */}
        <select
          value={editing.method}
          onChange={(e) => onUpdate({ method: e.target.value })}
          className="bg-[#1a1b26] border border-[#2a2b3d] rounded px-2 py-1 text-xs
                     font-mono text-indigo-300 focus:outline-none focus:border-indigo-500"
        >
          {METHODS.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        {/* URL input */}
        <input
          type="text"
          value={editing.url}
          onChange={(e) => onUpdate({ url: e.target.value })}
          className="flex-1 bg-[#1a1b26] border border-[#2a2b3d] rounded px-2 py-1 text-xs
                     font-mono text-gray-200 focus:outline-none focus:border-indigo-500 min-w-0"
          placeholder="https://api.example.com/endpoint"
        />

        {/* Replay button */}
        <button
          onClick={onReplay}
          disabled={loading}
          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                     rounded text-xs font-semibold transition-colors"
        >
          {loading ? 'Replaying…' : '▶ Replay'}
        </button>

        {/* Replay & Override button */}
        <button
          onClick={onReplayAndOverride}
          disabled={loading}
          className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50
                     rounded text-xs font-semibold transition-colors"
          title="Replay and inject response back into the page"
        >
          ⚡ Replay & Override Page
        </button>

        {/* cURL */}
        <button
          onClick={handleCopyCurl}
          className="px-2 py-1 border border-[#2a2b3d] hover:border-gray-500
                     rounded text-xs text-gray-400 hover:text-gray-200 transition-colors"
        >
          {curlCopied ? '✓ Copied!' : 'Copy cURL'}
        </button>

        {/* Postman */}
        <button
          onClick={handleOpenPostman}
          className="px-2 py-1 border border-[#2a2b3d] hover:border-orange-500
                     rounded text-xs text-gray-400 hover:text-orange-300 transition-colors"
        >
          Open in Postman
        </button>

        {/* View diff — only shown when there's a replay response */}
        {replayResponse && (
          <button
            onClick={onViewDiff}
            className="px-2 py-1 border border-purple-500/40 hover:border-purple-400
                       rounded text-xs text-purple-400 hover:text-purple-300 transition-colors"
          >
            View Diff
          </button>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Body — split: editor (left) + response (right)                      */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-1 min-h-0 overflow-hidden divide-x divide-[#2a2b3d]">
        {/* ---- Left: request editor ---- */}
        <div className="flex flex-col w-1/2 min-h-0 overflow-hidden">
          {/* Tab bar */}
          <div className="flex border-b border-[#2a2b3d] bg-[#16161e] shrink-0">
            {['params', 'headers', 'body'].map((tab) => (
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
                    ({Object.keys(editing.headers || {}).length})
                  </span>
                )}
                {tab === 'params' && (
                  <span className="ml-1 text-gray-600">
                    ({Object.keys(editing.queryParams || {}).length})
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-auto p-3">
            {activeTab === 'params' && (
              <KeyValueEditor
                data={editing.queryParams || {}}
                onSet={setParam}
                onRemove={removeParam}
                onAdd={addParam}
                placeholder={{ key: 'param', value: 'value' }}
              />
            )}

            {activeTab === 'headers' && (
              <KeyValueEditor
                data={editing.headers || {}}
                onSet={setHeader}
                onRemove={removeHeader}
                onAdd={addHeader}
                placeholder={{ key: 'Header-Name', value: 'value' }}
              />
            )}

            {activeTab === 'body' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">Request Body</span>
                  <button
                    onClick={() => onUpdate({ body: tryFormatJson(editing.body) })}
                    className="text-[10px] text-indigo-400 hover:text-indigo-300"
                  >
                    Format JSON
                  </button>
                </div>
                <textarea
                  className="code-editor w-full"
                  style={{ minHeight: '260px' }}
                  value={editing.body || ''}
                  onChange={(e) => onUpdate({ body: e.target.value })}
                  placeholder='{"key": "value"}'
                  spellCheck={false}
                />
              </div>
            )}
          </div>
        </div>

        {/* ---- Right: response viewer ---- */}
        <div className="flex flex-col w-1/2 min-h-0 overflow-hidden">
          <ResponseViewer
            response={replayResponse}
            originalResponse={original}
            loading={loading}
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// KeyValueEditor — reusable for headers / query params
// ============================================================================
function KeyValueEditor({ data, onSet, onRemove, onAdd, placeholder }) {
  const entries = Object.entries(data);

  return (
    <div className="flex flex-col gap-1">
      {entries.length === 0 && (
        <p className="text-xs text-gray-600 italic py-2">
          No {placeholder.key}s added. Click + to add one.
        </p>
      )}

      {entries.map(([key, value]) => (
        <div key={key} className="flex items-center gap-1.5">
          <input
            type="text"
            defaultValue={key}
            onBlur={(e) => onSet(e.target.value, value, key)}
            placeholder={placeholder.key}
            className="w-2/5 bg-[#16161e] border border-[#2a2b3d] rounded px-2 py-1
                       text-xs font-mono text-gray-300 focus:outline-none focus:border-indigo-500"
          />
          <span className="text-gray-600 text-xs">:</span>
          <input
            type="text"
            defaultValue={value}
            onBlur={(e) => onSet(key, e.target.value)}
            placeholder={placeholder.value}
            className="flex-1 bg-[#16161e] border border-[#2a2b3d] rounded px-2 py-1
                       text-xs font-mono text-gray-300 focus:outline-none focus:border-indigo-500"
          />
          <button
            onClick={() => onRemove(key)}
            className="text-gray-600 hover:text-red-400 text-xs px-1 transition-colors"
            title="Remove"
          >
            ✕
          </button>
        </div>
      ))}

      <button
        onClick={onAdd}
        className="mt-1 text-xs text-indigo-400 hover:text-indigo-300 text-left
                   flex items-center gap-1 transition-colors"
      >
        <span className="text-base leading-none">+</span> Add {placeholder.key}
      </button>
    </div>
  );
}
