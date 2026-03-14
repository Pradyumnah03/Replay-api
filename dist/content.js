/******/ (() => { // webpackBootstrap
/*!************************************!*\
  !*** ./src/content/interceptor.js ***!
  \************************************/
/**
 * content/interceptor.js
 *
 * Injected into every page at document_start.
 * Overrides window.fetch and XMLHttpRequest so the extension can:
 *   1. Intercept outgoing requests that match an override rule
 *   2. Send the *modified* request instead of the original
 *   3. Return the *modified* response back to the page as if it was real
 *
 * The extension panel communicates override rules via chrome.runtime messages
 * which are relayed here through the background service worker.
 */

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // State — active override rules received from the extension
  // --------------------------------------------------------------------------
  /** @type {Array<OverrideRule>} */
  let activeRules = [];

  // --------------------------------------------------------------------------
  // Listen for rule updates from the background service worker
  // --------------------------------------------------------------------------
  chrome.runtime.onMessage.addListener(message => {
    if (message.type === 'OVERRIDE_RULES_UPDATED') {
      activeRules = message.rules || [];
    }
  });

  // --------------------------------------------------------------------------
  // Utility: find a matching rule for a given URL + method
  // --------------------------------------------------------------------------
  function findMatchingRule(url, method) {
    return activeRules.find(rule => {
      const methodMatch = !rule.method || rule.method.toUpperCase() === method.toUpperCase();
      const urlMatch = url.includes(rule.matchUrl) || url === rule.matchUrl;
      return methodMatch && urlMatch;
    }) || null;
  }

  // --------------------------------------------------------------------------
  // Utility: notify background that we consumed a rule (one-shot)
  // --------------------------------------------------------------------------
  function consumeRule(ruleId) {
    chrome.runtime.sendMessage({
      type: 'OVERRIDE_CONSUMED',
      tabId: null,
      // background resolves this from sender.tab.id
      ruleId
    }, () => {
      // Swallow errors when the background service worker is not available.
      if (chrome.runtime.lastError) {
        console.debug('[API Replay Debugger] OVERRIDE_CONSUMED sendMessage error:', chrome.runtime.lastError.message);
      }
    });
    activeRules = activeRules.filter(r => r.id !== ruleId);
  }

  // --------------------------------------------------------------------------
  // Utility: build override response headers
  // --------------------------------------------------------------------------
  function buildHeaders(headersObj) {
    return new Headers(headersObj || {});
  }

  // ==========================================================================
  // Override window.fetch
  // ==========================================================================
  const originalFetch = window.fetch.bind(window);
  window.fetch = async function patchedFetch(input, init = {}) {
    // Normalise the URL string
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init.method || typeof input === 'object' && input.method || 'GET').toUpperCase();
    const rule = findMatchingRule(url, method);
    if (!rule) {
      // No rule — pass through unchanged
      return originalFetch(input, init);
    }

    // Mark rule as consumed so it fires only once
    consumeRule(rule.id);

    // Build the modified request according to the rule
    const modifiedUrl = rule.overrideUrl || url;
    const modifiedMethod = rule.overrideMethod || method;
    const modifiedHeaders = Object.assign({}, init.headers || {}, rule.overrideHeaders || {});
    const modifiedBody = rule.overrideBody !== undefined ? rule.overrideBody : init.body;

    // If the rule also overrides the response (Replay & Override mode),
    // skip sending to the network and return synthetic response immediately.
    if (rule.overrideResponse) {
      const {
        status,
        statusText,
        headers: resHeaders,
        body: resBody
      } = rule.overrideResponse;
      return new Response(resBody, {
        status: status || 200,
        statusText: statusText || 'OK',
        headers: buildHeaders(resHeaders)
      });
    }

    // Otherwise send the modified request to the real server
    const modifiedInit = {
      ...init,
      method: modifiedMethod,
      headers: modifiedHeaders
    };
    if (modifiedBody && !['GET', 'HEAD'].includes(modifiedMethod)) {
      modifiedInit.body = modifiedBody;
    }
    return originalFetch(modifiedUrl, modifiedInit);
  };

  // ==========================================================================
  // Override XMLHttpRequest
  // ==========================================================================
  const OriginalXHR = window.XMLHttpRequest;
  window.XMLHttpRequest = function PatchedXHR() {
    const xhr = new OriginalXHR();
    let _method = 'GET';
    let _url = '';
    let _rule = null;
    let _requestHeaders = {};

    // Intercept open() to capture method + url and look up a rule
    const originalOpen = xhr.open.bind(xhr);
    xhr.open = function (method, url, ...rest) {
      _method = (method || 'GET').toUpperCase();
      _url = url;
      _rule = findMatchingRule(url, _method);
      if (_rule) {
        // Redirect to modified URL if specified
        originalOpen.call(this, _rule.overrideMethod || _method, _rule.overrideUrl || _url, ...rest);
      } else {
        originalOpen.call(this, method, url, ...rest);
      }
    };

    // Intercept setRequestHeader() to accumulate headers
    const originalSetHeader = xhr.setRequestHeader.bind(xhr);
    xhr.setRequestHeader = function (name, value) {
      _requestHeaders[name] = value;
      originalSetHeader.call(this, name, value);
    };

    // Intercept send() to apply body override or synthetic response
    const originalSend = xhr.send.bind(xhr);
    xhr.send = function (body) {
      if (!_rule) {
        return originalSend.call(this, body);
      }
      consumeRule(_rule.id);

      // If we have a full response override, mock it without hitting the network
      if (_rule.overrideResponse) {
        const {
          status,
          statusText,
          headers: resHeaders,
          body: resBody
        } = _rule.overrideResponse;

        // Use a synthetic timeout to simulate async behaviour
        setTimeout(() => {
          Object.defineProperty(xhr, 'status', {
            value: status || 200,
            writable: false
          });
          Object.defineProperty(xhr, 'statusText', {
            value: statusText || 'OK',
            writable: false
          });
          Object.defineProperty(xhr, 'responseText', {
            value: resBody || '',
            writable: false
          });
          Object.defineProperty(xhr, 'response', {
            value: resBody || '',
            writable: false
          });
          Object.defineProperty(xhr, 'readyState', {
            value: 4,
            writable: false
          });
          if (typeof xhr.onreadystatechange === 'function') xhr.onreadystatechange();
          if (typeof xhr.onload === 'function') xhr.onload();

          // Dispatch standard events
          xhr.dispatchEvent(new Event('readystatechange'));
          xhr.dispatchEvent(new ProgressEvent('load'));
          xhr.dispatchEvent(new ProgressEvent('loadend'));
        }, 0);
        return;
      }

      // Apply override headers
      if (_rule.overrideHeaders) {
        Object.entries(_rule.overrideHeaders).forEach(([name, value]) => {
          try {
            originalSetHeader.call(this, name, value);
          } catch (_) {}
        });
      }
      const finalBody = _rule.overrideBody !== undefined ? _rule.overrideBody : body;
      originalSend.call(this, finalBody);
    };
    return xhr;
  };

  // Copy static properties / prototype from OriginalXHR
  Object.assign(window.XMLHttpRequest, OriginalXHR);
  window.XMLHttpRequest.prototype = OriginalXHR.prototype;
  console.debug('[API Replay Debugger] fetch + XHR interceptors installed.');
})();
/******/ })()
;
//# sourceMappingURL=content.js.map