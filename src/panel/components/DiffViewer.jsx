/**
 * components/DiffViewer.jsx
 *
 * Side-by-side diff of original vs modified request,
 * and original captured response vs replayed response.
 */

import React, { useMemo, useState } from 'react';
import { diffRequests, diffResponses } from '../utils/diff';

// ============================================================================
// Component
// ============================================================================
export default function DiffViewer({
  original,
  modified,
  replayedResponse,
  onBack,
}) {
  const [section, setSection] = useState('request'); // 'request' | 'response'

  const reqDiff = useMemo(
    () => diffRequests(original, modified),
    [original, modified]
  );

  const resDiff = useMemo(
    () => (replayedResponse ? diffResponses(original, replayedResponse) : null),
    [original, replayedResponse]
  );

  const hasChanges = (diff) =>
    Object.values(diff)
      .flat()
      .some((l) => l.type !== 'equal');

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-3 py-2 border-b border-[#2a2b3d] bg-[#16161e] shrink-0">
        <button
          onClick={onBack}
          className="text-gray-500 hover:text-gray-300 text-xs mr-2"
        >
          ← Back
        </button>
        <span className="text-xs font-semibold text-gray-300">Request / Response Diff</span>

        <div className="flex ml-4 gap-1">
          {['request', 'response'].map((s) => (
            <button
              key={s}
              onClick={() => setSection(s)}
              disabled={s === 'response' && !resDiff}
              className={`px-3 py-1 rounded text-xs capitalize transition-colors ${
                section === s
                  ? 'bg-indigo-500/20 text-indigo-300'
                  : 'text-gray-500 hover:text-gray-300 disabled:opacity-30'
              }`}
            >
              {s}
              {s === 'response' && !resDiff && (
                <span className="ml-1 text-gray-600">(replay first)</span>
              )}
            </button>
          ))}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 ml-auto text-[10px]">
          <LegendBadge cls="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            Added
          </LegendBadge>
          <LegendBadge cls="bg-red-500/20 text-red-400 border border-red-500/30">
            Removed
          </LegendBadge>
          <LegendBadge cls="bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
            Modified
          </LegendBadge>
        </div>
      </div>

      {/* Diff content */}
      <div className="flex-1 overflow-auto p-4 space-y-6">
        {section === 'request' && (
          <>
            <DiffSection title="Method"  lines={reqDiff.method}  />
            <DiffSection title="URL"     lines={reqDiff.url}     />
            <DiffSection title="Query Params" lines={reqDiff.params} />
            <DiffSection title="Headers" lines={reqDiff.headers} />
            <DiffSection title="Body"    lines={reqDiff.body}    isBody />
          </>
        )}

        {section === 'response' && resDiff && (
          <>
            <DiffSection title="Status"          lines={resDiff.status}  />
            <DiffSection title="Response Headers" lines={resDiff.headers} />
            <DiffSection title="Response Body"    lines={resDiff.body}    isBody />
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// DiffSection
// ============================================================================
function DiffSection({ title, lines = [], isBody = false }) {
  const hasChanges = lines.some((l) => l.type !== 'equal');

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
          {title}
        </h3>
        {hasChanges ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
            Changed
          </span>
        ) : (
          <span className="text-[10px] text-gray-600">No changes</span>
        )}
      </div>

      <div className="rounded-md overflow-hidden border border-[#2a2b3d]">
        {/* Header row */}
        <div className="grid grid-cols-[1fr_1fr] text-[10px] text-gray-500 bg-[#16161e]
                        border-b border-[#2a2b3d] px-3 py-1.5">
          <span>Original</span>
          <span>Modified</span>
        </div>

        {/* Diff rows */}
        {lines.map((line, i) => (
          <DiffRow key={i} line={line} isBody={isBody} />
        ))}

        {lines.length === 0 && (
          <p className="text-xs text-gray-600 italic px-3 py-2">—</p>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// DiffRow
// ============================================================================
function DiffRow({ line, isBody }) {
  const { type, key, oldValue, newValue } = line;

  const rowBg = {
    added:    'bg-emerald-500/5',
    removed:  'bg-red-500/5',
    modified: 'bg-yellow-500/5',
    equal:    '',
  }[type] || '';

  const oldStr = formatValue(oldValue);
  const newStr = formatValue(newValue);

  return (
    <div
      className={`grid grid-cols-[1fr_1fr] text-xs border-b border-[#2a2b3d]/40 last:border-0 ${rowBg}`}
    >
      {/* Old value */}
      <div className={`px-3 py-2 border-r border-[#2a2b3d]/40 font-mono ${
        type === 'removed' || type === 'modified' ? 'text-red-300' : 'text-gray-400'
      }`}>
        {type !== 'added' && (
          <>
            <span className="text-gray-600 mr-1 select-none">{key}</span>
            {isBody && type === 'modified' ? (
              <pre className="whitespace-pre-wrap break-all mt-1 text-red-300 bg-red-500/5 rounded px-1">
                {oldStr}
              </pre>
            ) : (
              <span>{oldStr}</span>
            )}
          </>
        )}
      </div>

      {/* New value */}
      <div className={`px-3 py-2 font-mono ${
        type === 'added' || type === 'modified' ? 'text-emerald-300' : 'text-gray-400'
      }`}>
        {type !== 'removed' && (
          <>
            <span className="text-gray-600 mr-1 select-none">{key}</span>
            {isBody && type === 'modified' ? (
              <pre className="whitespace-pre-wrap break-all mt-1 text-emerald-300 bg-emerald-500/5 rounded px-1">
                {newStr}
              </pre>
            ) : (
              <span>{newStr}</span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Helpers
// ============================================================================
function formatValue(val) {
  if (val === undefined) return '';
  if (typeof val === 'object' && val !== null) {
    return JSON.stringify(val, null, 2);
  }
  return String(val);
}

function LegendBadge({ cls, children }) {
  return (
    <span className={`px-2 py-0.5 rounded ${cls}`}>{children}</span>
  );
}
