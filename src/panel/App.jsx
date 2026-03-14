/**
 * App.jsx — Root component
 *
 * Manages:
 *  - DevTools port connection (receives NEW_REQUEST events)
 *  - Global request list state
 *  - Selected / editing request state
 *  - View routing (list → editor → diff)
 */

import React, { useEffect, useReducer, useRef, useCallback } from 'react';
import RequestList   from './components/RequestList';
import RequestEditor from './components/RequestEditor';
import DiffViewer    from './components/DiffViewer';
import ResponseViewer from './components/ResponseViewer';
import Toast          from './components/Toast';

// ============================================================================
// State reducer
// ============================================================================
const initialState = {
  requests:        [],  // Captured network requests
  selected:        null, // Original captured request
  editing:         null, // Mutable copy being edited
  replayResponse:  null, // Response from last replay
  view:            'list', // 'list' | 'editor' | 'diff'
  loading:         false,
  toast:           null,   // { message, variant }
  filter:          '',
};

function reducer(state, action) {
  switch (action.type) {
    case 'ADD_REQUEST':
      // Prepend new request, cap at 500
      return {
        ...state,
        requests: [action.request, ...state.requests].slice(0, 500),
      };

    case 'SELECT_REQUEST':
      return {
        ...state,
        selected:       action.request,
        editing:        deepClone(action.request),
        replayResponse: null,
        view:           'editor',
      };

    case 'UPDATE_EDITING':
      return { ...state, editing: { ...state.editing, ...action.patch } };

    case 'SET_LOADING':
      return { ...state, loading: action.loading };

    case 'SET_REPLAY_RESPONSE':
      return { ...state, replayResponse: action.response, loading: false };

    case 'SET_VIEW':
      return { ...state, view: action.view };

    case 'CLEAR_REQUESTS':
      return { ...state, requests: [], selected: null, editing: null, view: 'list' };

    case 'CLEAR_ALL':
      return { ...state, requests: [], selected: null, editing: null, replayResponse: null, view: 'list' };

    case 'SET_FILTER':
      return { ...state, filter: action.filter };

    case 'SHOW_TOAST':
      return { ...state, toast: { message: action.message, variant: action.variant || 'info' } };

    case 'HIDE_TOAST':
      return { ...state, toast: null };

    default:
      return state;
  }
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// ============================================================================
// Component
// ============================================================================
// Safe wrapper around chrome.runtime.sendMessage that consumes
// chrome.runtime.lastError so DevTools doesn't log it as an unchecked error.
function sendMessageSafe(payload) {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(payload, (response) => {
        if (chrome.runtime.lastError) {
          // Surface the error to callers but mark it as handled.
          return reject(new Error(chrome.runtime.lastError.message));
        }
        resolve(response);
      });
    } catch (err) {
      reject(err);
    }
  });
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const portRef = useRef(null);

  // --------------------------------------------------------------------------
  // Connect to devtools.js via chrome.runtime port
  // --------------------------------------------------------------------------
  useEffect(() => {
    let port;
    try {
      port = chrome.runtime.connect({ name: 'devtools-panel' });
    } catch (err) {
      console.warn('[API Replay Debugger] Failed to connect to background:', err);
      return () => {};
    }

    portRef.current = port;

    port.onMessage.addListener((msg) => {
      if (msg.type === 'NEW_REQUEST') {
        dispatch({ type: 'ADD_REQUEST', request: msg.request });
      } else if (msg.type === 'CLEAR_ALL') {
        dispatch({ type: 'CLEAR_ALL' });
      }
    });

    port.onDisconnect.addListener(() => {
      // Access runtime.lastError here so Chrome doesn't treat it as unchecked.
      if (chrome.runtime && chrome.runtime.lastError) {
        console.debug(
          '[API Replay Debugger] DevTools port disconnected:',
          chrome.runtime.lastError.message
        );
      }
      portRef.current = null;
    });

    return () => {
      try {
        port.disconnect();
      } catch {
        // Ignore disconnect errors when the context is already gone.
      }
    };
  }, []);

  // --------------------------------------------------------------------------
  // Auto-dismiss toast
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!state.toast) return;
    const t = setTimeout(() => dispatch({ type: 'HIDE_TOAST' }), 3000);
    return () => clearTimeout(t);
  }, [state.toast]);

  // --------------------------------------------------------------------------
  // Handlers
  // --------------------------------------------------------------------------
  const handleSelectRequest = useCallback((req) => {
    dispatch({ type: 'SELECT_REQUEST', request: req });
  }, []);

  const handleUpdateEditing = useCallback((patch) => {
    dispatch({ type: 'UPDATE_EDITING', patch });
  }, []);

  const handleReplay = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', loading: true });
    try {
      const response = await sendMessageSafe({
        type:    'REPLAY_REQUEST',
        request: state.editing,
      });
      dispatch({ type: 'SET_REPLAY_RESPONSE', response });
    } catch (err) {
      dispatch({ type: 'SHOW_TOAST', message: `Replay failed: ${err.message}`, variant: 'error' });
      dispatch({ type: 'SET_LOADING', loading: false });
    }
  }, [state.editing]);

  const handleReplayAndOverride = useCallback(async () => {
    dispatch({ type: 'SET_LOADING', loading: true });

    try {
      // 1. Send the modified request to get the response
      const response = await sendMessageSafe({
        type:    'REPLAY_REQUEST',
        request: state.editing,
      });
      dispatch({ type: 'SET_REPLAY_RESPONSE', response });

      // 2. Build an override rule that the content script will use
      const rule = {
        id:               `rule_${Date.now()}`,
        matchUrl:         state.selected.url,
        method:           state.editing.method,
        overrideUrl:      state.editing.url,
        overrideMethod:   state.editing.method,
        overrideHeaders:  state.editing.headers,
        overrideBody:     state.editing.body,
        overrideResponse: {
          status:     response.status,
          statusText: response.statusText,
          headers:    response.responseHeaders,
          body:       response.responseBody,
        },
      };

      // 3. Get the active tab and push the rule to the content script
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await sendMessageSafe({
        type:  'SET_OVERRIDE',
        tabId: tab.id,
        rule,
      });

      dispatch({
        type:    'SHOW_TOAST',
        message: 'Override rule set. Trigger the request in the page to inject the response.',
        variant: 'success',
      });
    } catch (err) {
      dispatch({ type: 'SHOW_TOAST', message: `Override failed: ${err.message}`, variant: 'error' });
      dispatch({ type: 'SET_LOADING', loading: false });
    }
  }, [state.editing, state.selected]);

  const showToast = useCallback((message, variant = 'info') => {
    dispatch({ type: 'SHOW_TOAST', message, variant });
  }, []);

  // --------------------------------------------------------------------------
  // Render
  // --------------------------------------------------------------------------
  return (
    <div className="h-screen bg-gradient-to-br from-[#050712] via-[#0b1020] to-[#111827] p-2">
      <div className="flex flex-col h-full bg-[#050712]/80 text-gray-200 text-sm select-none overflow-hidden rounded-xl border border-[#1f2233] shadow-[0_0_0_1px_rgba(15,23,42,0.9),0_18px_45px_rgba(0,0,0,0.9)] backdrop-blur-sm">
        {/* Top nav bar */}
        <header className="flex items-center justify-between px-3 py-2 border-b border-[#181a29] bg-[#050814] shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-indigo-400 font-semibold text-sm tracking-wide">
            ⚡ API Replay
          </span>

          {/* Breadcrumb / view tabs */}
          <nav className="flex items-center gap-1 ml-4">
            <TabBtn
              active={state.view === 'list'}
              onClick={() => dispatch({ type: 'SET_VIEW', view: 'list' })}
            >
              Requests
            </TabBtn>
            {state.selected && (
              <>
                <span className="text-gray-600">/</span>
                <TabBtn
                  active={state.view === 'editor'}
                  onClick={() => dispatch({ type: 'SET_VIEW', view: 'editor' })}
                >
                  Editor
                </TabBtn>
                {state.replayResponse && (
                  <>
                    <span className="text-gray-600">/</span>
                    <TabBtn
                      active={state.view === 'diff'}
                      onClick={() => dispatch({ type: 'SET_VIEW', view: 'diff' })}
                    >
                      Diff
                    </TabBtn>
                  </>
                )}
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {/* Request filter */}
          <input
            type="text"
            placeholder="Filter requests…"
            value={state.filter}
            onChange={(e) => dispatch({ type: 'SET_FILTER', filter: e.target.value })}
            className="bg-[#1a1b26] border border-[#2a2b3d] rounded px-2 py-1 text-xs
                       placeholder-gray-600 focus:outline-none focus:border-indigo-500 w-44"
          />
          <button
            onClick={() => dispatch({ type: 'CLEAR_REQUESTS' })}
            className="text-xs text-gray-500 hover:text-red-400 transition-colors px-2"
            title="Clear captured requests"
          >
            Clear
          </button>
        </div>
        </header>

        {/* Main content */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
        {state.view === 'list' && (
          <RequestList
            requests={state.requests}
            filter={state.filter}
            selected={state.selected}
            onSelect={handleSelectRequest}
          />
        )}

        {state.view === 'editor' && state.editing && (
          <RequestEditor
            original={state.selected}
            editing={state.editing}
            replayResponse={state.replayResponse}
            loading={state.loading}
            onUpdate={handleUpdateEditing}
            onReplay={handleReplay}
            onReplayAndOverride={handleReplayAndOverride}
            onShowToast={showToast}
            onViewDiff={() => dispatch({ type: 'SET_VIEW', view: 'diff' })}
            onBack={() => dispatch({ type: 'SET_VIEW', view: 'list' })}
          />
        )}

        {state.view === 'diff' && state.selected && (
          <DiffViewer
            original={state.selected}
            modified={state.editing}
            originalResponse={state.selected}
            replayedResponse={state.replayResponse}
            onBack={() => dispatch({ type: 'SET_VIEW', view: 'editor' })}
          />
        )}
        </div>

        {/* Toast notification */}
        {state.toast && (
          <Toast
            message={state.toast.message}
            variant={state.toast.variant}
            onDismiss={() => dispatch({ type: 'HIDE_TOAST' })}
          />
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Small tab button
// ============================================================================
function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`px-2 py-0.5 rounded text-xs transition-colors ${
        active
          ? 'bg-indigo-500/20 text-indigo-300'
          : 'text-gray-500 hover:text-gray-300'
      }`}
    >
      {children}
    </button>
  );
}
