/******/ (() => { // webpackBootstrap
/*!******************************************!*\
  !*** ./src/background/service-worker.js ***!
  \******************************************/
/**
 * background/service-worker.js
 *
 * Handles:
 *  - Replaying modified requests (fetch from background avoids CORS issues
 *    that would block a panel-page fetch for cross-origin APIs)
 *  - Storing and distributing response-override rules to content scripts
 */

// ============================================================================
// State
// ============================================================================
/** @type {Map<number, Array<OverrideRule>>} tabId → list of active rules */
const overrideRules = new Map();

// ============================================================================
// Message handler
// ============================================================================
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    // -------------------------------------------------------------------------
    // Replay a request and return the response to the panel
    // -------------------------------------------------------------------------
    case 'REPLAY_REQUEST':
      handleReplay(message.request).then(sendResponse).catch(err => {
        sendResponse({
          error: err.message
        });
      });
      return true;
    // keep the message channel open for async response

    // -------------------------------------------------------------------------
    // Set a one-shot response-override rule for the inspected tab
    // -------------------------------------------------------------------------
    case 'SET_OVERRIDE':
      {
        const {
          tabId,
          rule
        } = message;
        if (!overrideRules.has(tabId)) overrideRules.set(tabId, []);
        overrideRules.get(tabId).push(rule);

        // Push the rule to the content script running in that tab. If there is
        // no content script (e.g. for chrome:// pages), consume the error so it
        // doesn't appear as an unchecked runtime error.
        chrome.tabs.sendMessage(tabId, {
          type: 'OVERRIDE_RULES_UPDATED',
          rules: overrideRules.get(tabId)
        }, () => {
          if (chrome.runtime.lastError) {
            console.debug('[API Replay Debugger] No content script to receive OVERRIDE_RULES_UPDATED:', chrome.runtime.lastError.message);
          }
        });
        sendResponse({
          ok: true
        });
        return true;
      }

    // -------------------------------------------------------------------------
    // Clear all override rules for a tab
    // -------------------------------------------------------------------------
    case 'CLEAR_OVERRIDES':
      {
        const {
          tabId
        } = message;
        overrideRules.delete(tabId);
        chrome.tabs.sendMessage(tabId, {
          type: 'OVERRIDE_RULES_UPDATED',
          rules: []
        }, () => {
          if (chrome.runtime.lastError) {
            console.debug('[API Replay Debugger] No content script to receive CLEAR_OVERRIDES:', chrome.runtime.lastError.message);
          }
        });
        sendResponse({
          ok: true
        });
        return true;
      }

    // -------------------------------------------------------------------------
    // Content script consumed an override rule — remove it (one-shot)
    // -------------------------------------------------------------------------
    case 'OVERRIDE_CONSUMED':
      {
        const {
          tabId,
          ruleId
        } = message;
        if (overrideRules.has(tabId)) {
          const filtered = overrideRules.get(tabId).filter(r => r.id !== ruleId);
          overrideRules.set(tabId, filtered);
        }
        sendResponse({
          ok: true
        });
        return true;
      }
    default:
      break;
  }
});

// ============================================================================
// Replay helper
// ============================================================================
/**
 * Makes the modified request and returns a normalised response object.
 * Running in the background avoids CORS restrictions on the panel page.
 *
 * @param {Object} req - The request descriptor built in the panel editor
 * @returns {Promise<ReplayResponse>}
 */
function buildSafeHeaders(rawHeaders = {}) {
  const result = {};

  // Disallowed / problematic headers for fetch in a service worker.
  const forbidden = ['accept-charset', 'accept-encoding', 'access-control-request-headers', 'access-control-request-method', 'connection', 'content-length', 'cookie', 'cookie2', 'date', 'dnt', 'expect', 'host', 'keep-alive', 'origin', 'referer', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'via'];
  Object.entries(rawHeaders).forEach(([name, value]) => {
    if (!name) return;
    const lower = String(name).toLowerCase();

    // Skip pseudo headers (e.g. ":authority") and sec-/proxy- headers
    if (lower.startsWith(':')) return;
    if (lower.startsWith('sec-')) return;
    if (lower.startsWith('proxy-')) return;
    if (forbidden.includes(lower)) return;
    if (typeof value === 'undefined' || value === null) return;
    result[name] = String(value);
  });
  return result;
}
async function handleReplay(req) {
  const {
    method,
    url,
    headers,
    body,
    queryParams
  } = req;

  // Build the final URL with query parameters
  let finalUrl = url;
  try {
    const u = new URL(url);
    Object.entries(queryParams || {}).forEach(([k, v]) => {
      if (!k) return;
      let value = v;
      if (typeof value === 'string') {
        try {
          value = decodeURIComponent(value);
        } catch {
          // If it's not URI-encoded, keep as-is.
        }
      }
      u.searchParams.set(k, value);
    });
    finalUrl = u.toString();
  } catch (_) {
    // If URL is malformed just use as-is
  }

  // Build fetch options
  const fetchOptions = {
    method: method || 'GET',
    headers: buildSafeHeaders(headers),
    // Ensure cookies / auth are sent consistently with the original
    // request. Background service workers are allowed to send cookies
    // for any origin covered by host_permissions.
    credentials: 'include'
  };
  if (body && !['GET', 'HEAD'].includes(method?.toUpperCase())) {
    fetchOptions.body = body;
  }
  const startTime = Date.now();
  try {
    const response = await fetch(finalUrl, fetchOptions);
    const elapsed = Date.now() - startTime;

    // Capture response headers
    const responseHeaders = {};
    response.headers.forEach((value, name) => {
      responseHeaders[name] = value;
    });
    const responseBody = await response.text();
    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      responseHeaders,
      responseBody,
      time: elapsed,
      url: finalUrl
    };
  } catch (networkError) {
    return {
      ok: false,
      status: 0,
      statusText: 'Network Error',
      responseHeaders: {},
      responseBody: networkError.message,
      time: Date.now() - startTime,
      url: finalUrl,
      error: true
    };
  }
}
/******/ })()
;
//# sourceMappingURL=background.js.map