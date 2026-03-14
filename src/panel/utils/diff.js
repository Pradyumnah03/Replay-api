/**
 * utils/diff.js
 *
 * Generates a structured diff between two request (or JSON) objects.
 * Produces an array of DiffLine items used by the DiffViewer component.
 */

/** @typedef {'equal'|'added'|'removed'|'modified'} DiffType */

/**
 * @typedef {Object} DiffLine
 * @property {DiffType} type
 * @property {string}   key
 * @property {*}        oldValue
 * @property {*}        newValue
 */

// ---------------------------------------------------------------------------
// Deep-equality check
// ---------------------------------------------------------------------------
function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------------------------------------------------------------------------
// Flat-diff two plain objects (one level deep)
// ---------------------------------------------------------------------------
/**
 * @param {Object} oldObj
 * @param {Object} newObj
 * @param {string} [prefix]
 * @returns {DiffLine[]}
 */
export function diffObjects(oldObj = {}, newObj = {}, prefix = '') {
  const lines  = [];
  const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);

  allKeys.forEach((key) => {
    const displayKey = prefix ? `${prefix}.${key}` : key;
    const oldVal     = oldObj[key];
    const newVal     = newObj[key];

    if (!(key in oldObj)) {
      lines.push({ type: 'added',    key: displayKey, oldValue: undefined, newValue: newVal });
    } else if (!(key in newObj)) {
      lines.push({ type: 'removed',  key: displayKey, oldValue: oldVal,    newValue: undefined });
    } else if (!deepEqual(oldVal, newVal)) {
      lines.push({ type: 'modified', key: displayKey, oldValue: oldVal,    newValue: newVal });
    } else {
      lines.push({ type: 'equal',    key: displayKey, oldValue: oldVal,    newValue: newVal });
    }
  });

  return lines;
}

// ---------------------------------------------------------------------------
// Compare two full request objects
// ---------------------------------------------------------------------------
/**
 * @param {Object} original  - The original captured request
 * @param {Object} modified  - The user-edited request
 * @returns {{ url: DiffLine[], method: DiffLine[], headers: DiffLine[], params: DiffLine[], body: DiffLine[] }}
 */
export function diffRequests(original, modified) {
  return {
    url: diffScalar('url', original.url, modified.url),
    method: diffScalar('method', original.method, modified.method),
    headers: diffObjects(original.headers || {}, modified.headers || {}),
    params:  diffObjects(original.queryParams || {}, modified.queryParams || {}),
    body:    diffBody(original.body, modified.body),
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function diffScalar(key, oldVal, newVal) {
  if (oldVal === newVal) {
    return [{ type: 'equal',    key, oldValue: oldVal, newValue: newVal }];
  }
  return [{ type: 'modified', key, oldValue: oldVal, newValue: newVal }];
}

function diffBody(oldBody = '', newBody = '') {
  if (oldBody === newBody) {
    return [{ type: 'equal', key: 'body', oldValue: oldBody, newValue: newBody }];
  }

  // Try JSON-level diff
  try {
    const oldJson = JSON.parse(oldBody || '{}');
    const newJson = JSON.parse(newBody || '{}');
    return diffObjects(oldJson, newJson, 'body');
  } catch (_) {
    // Fall back to plain string diff
    return [{ type: 'modified', key: 'body', oldValue: oldBody, newValue: newBody }];
  }
}

// ---------------------------------------------------------------------------
// Compare two response objects (status, headers, body)
// ---------------------------------------------------------------------------
/**
 * @param {Object} original
 * @param {Object} replayed
 */
export function diffResponses(original, replayed) {
  return {
    status:  diffScalar('status', original?.status, replayed?.status),
    headers: diffObjects(original?.responseHeaders || {}, replayed?.responseHeaders || {}),
    body:    diffBody(original?.responseBody || '', replayed?.responseBody || ''),
  };
}
