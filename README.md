# ⚡ API Replay Debugger — Chrome DevTools Extension

A production-ready Chrome DevTools extension that lets you **capture, edit, replay, and inject API responses** without leaving the browser.

---

## Features

| Feature | Details |
|---|---|
| **Request capture** | Auto-captures XHR & Fetch requests via `chrome.devtools.network` |
| **Request editor** | Edit method, URL, query params, headers, body |
| **Replay** | Send the modified request and inspect the response |
| **Replay & Override Page** | Inject the replayed response back into the live page |
| **Copy as cURL** | One-click Chrome-style cURL generation |
| **Open in Postman** | Deep-link or clipboard fallback |
| **Diff viewer** | Side-by-side diff of original vs modified request & response |
| **JSON viewer** | Syntax-highlighted collapsible JSON tree |

---

## Project Structure

```
api-replay-debugger/
├── manifest.json                   # MV3 manifest
├── package.json
├── webpack.config.js               # Multi-entry build
├── tailwind.config.js
├── postcss.config.js
├── .babelrc
│
└── src/
    ├── background/
    │   └── service-worker.js       # Handles replay fetches + override rules
    │
    ├── content/
    │   └── interceptor.js          # Overrides fetch() + XHR in the page
    │
    ├── devtools/
    │   ├── devtools.html           # DevTools entry point (invisible)
    │   └── devtools.js             # Registers panel, captures network events
    │
    ├── icons/
    │   ├── icon16.png
    │   ├── icon48.png
    │   └── icon128.png
    │
    └── panel/                      # React app rendered inside DevTools panel
        ├── index.html
        ├── index.jsx               # React root
        ├── App.jsx                 # Root component + state management
        ├── styles.css              # Tailwind entry
        │
        ├── components/
        │   ├── RequestList.jsx     # Captured request table
        │   ├── RequestEditor.jsx   # Edit + replay UI
        │   ├── ResponseViewer.jsx  # Status / headers / JSON body viewer
        │   ├── DiffViewer.jsx      # Side-by-side request+response diff
        │   └── Toast.jsx           # Notification bar
        │
        └── utils/
            ├── curlGenerator.js    # cURL generation + Postman deep-link
            └── diff.js             # Request/response diff algorithm
```

---

## How to Build & Load Locally

### Prerequisites

- Node.js ≥ 18
- Chrome ≥ 116

### 1 · Install dependencies

```bash
cd api-replay-debugger
npm install
```

### 2 · Build the extension

```bash
# Production build
npm run build

# Development build with file watching
npm run dev
```

The build outputs to the `dist/` folder. Static assets (manifest, devtools page, icons) are copied to the project root automatically by webpack.

### 3 · Load in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the **`api-replay-debugger/`** folder (the root, not `dist/`)
5. Open any webpage and open Chrome DevTools (`F12`)
6. Click the **"API Replay"** tab

---

## How to Use

### Capturing Requests

Browse any page. All XHR and Fetch requests appear automatically in the **Requests** panel as they complete. Use the filter bar to narrow by URL, method, or status.

### Editing & Replaying

Click any request to open the **Editor**:

- **Method** — dropdown selector
- **URL** — editable text field
- **Query Params** — key/value rows with add/remove controls
- **Headers** — key/value rows
- **Body** — raw textarea with "Format JSON" helper

Then click:

- **▶ Replay** — sends the modified request from the background service worker and shows the response in the right panel.
- **⚡ Replay & Override Page** — same as Replay, but also installs a one-shot intercept rule so the *next time the page triggers that URL* the response is replaced with your replayed response, causing the UI to update as if the request naturally returned that data.

### Copy as cURL

The toolbar button generates a cURL command in Chrome DevTools format and copies it to your clipboard:

```bash
curl 'https://api.example.com/users' \
  -X POST \
  -H 'Authorization: Bearer eyJ...' \
  -H 'Content-Type: application/json' \
  --data '{"name":"Alice"}'
```

### Open in Postman

Attempts to open the request using the `postman://` deep-link scheme. If Postman is not installed, falls back to copying the cURL command to the clipboard.

### Diff Viewer

After replaying, click **View Diff** to compare:

- **Request diff** — URL, method, params, headers, body changes (green = added, red = removed, yellow = modified)
- **Response diff** — status, response headers, body

---

## Architecture Notes

### Data Flow

```
Page Network Activity
       │
       ▼
chrome.devtools.network.onRequestFinished   (devtools.js)
       │  port message
       ▼
React Panel State (App.jsx reducer)
       │
       ├─ User edits request
       │
       └─ "Replay" clicked
              │  chrome.runtime.sendMessage
              ▼
       Background Service Worker          (service-worker.js)
              │  fetch()
              ▼
       Real API Server
              │  Response
              ▼
       Panel ← response displayed

   "Replay & Override Page":
       Service Worker also sends SET_OVERRIDE message
              │  chrome.tabs.sendMessage
              ▼
       Content Script                     (interceptor.js)
              │  stores rule
              ▼
       Page triggers fetch/XHR
              │  interceptor matches rule
              ▼
       Synthetic Response returned to page → UI updates
```

### Why fetch runs in the background

Replaying requests from the panel page would be blocked by CORS for cross-origin APIs. The background service worker is exempt from CORS restrictions and can fetch any URL the extension has `host_permissions` for.

### One-shot override rules

Override rules are stored in the background service worker keyed by `tabId`. When the content script consumes a rule (i.e., a matching request fires), it notifies the background to remove it. This prevents stale rules from interfering with subsequent natural requests.

---

## Permissions Explained

| Permission | Reason |
|---|---|
| `devtools` | Access to `chrome.devtools.*` APIs |
| `activeTab` | Get the current tab ID for override targeting |
| `scripting` | Future: programmatic script injection |
| `tabs` | Send messages to content scripts by tab ID |
| `storage` | (Available for persisting rules/settings) |
| `webRequest` | Declared for future blocking rules |
| `declarativeNetRequest` | MV3-compatible network rule engine |
| `<all_urls>` | Required for the content script interceptor and background fetches |

---

## Development Tips

- Run `npm run dev` and Chrome will pick up rebuilt files on extension reload.
- After any change to background/content scripts, click **🔄** on `chrome://extensions` to reload.
- The DevTools panel reloads when you close and reopen DevTools.
- Use `console.debug('[API Replay Debugger] ...')` in the content script — these appear in the *page's* DevTools console, not the extension console.
