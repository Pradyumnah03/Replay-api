/**
 * utils/curlGenerator.js
 *
 * Converts a request descriptor into a cURL command string
 * that matches Chrome DevTools "Copy as cURL" formatting.
 */

/**
 * @param {Object} req
 * @param {string} req.method
 * @param {string} req.url
 * @param {Object} req.headers        - { [name]: value }
 * @param {Object} [req.queryParams]  - { [name]: value }
 * @param {string} [req.body]
 * @returns {string} cURL command
 */
export function generateCurl(req) {
  const { method, headers = {}, body } = req;

  // Build URL with query params. We normalise each param value by
  // decoding once before letting URLSearchParams encode it. This
  // avoids double-encoding sequences like `%2F` → `%252F`.
  let url = req.url;
  if (req.queryParams && Object.keys(req.queryParams).length > 0) {
    try {
      const u = new URL(req.url);
      Object.entries(req.queryParams).forEach(([k, v]) => {
        if (!k) return;
        let value = v;
        if (typeof value === 'string') {
          try {
            value = decodeURIComponent(value);
          } catch {
            // If it's not URI-encoded, use as-is.
          }
        }
        u.searchParams.set(k, value);
      });
      url = u.toString();
    } catch {
      // If URL construction fails, fall back to the original string.
      url = req.url;
    }
  }

  const parts = [`curl '${url}'`];

  // Method flag (omit -X GET as curl defaults to it)
  if (method && method.toUpperCase() !== 'GET') {
    parts.push(`  -X ${method.toUpperCase()}`);
  }

  // Headers
  Object.entries(headers).forEach(([name, value]) => {
    // Skip headers that curl adds automatically
    if (['content-length', 'host'].includes(name.toLowerCase())) return;
    parts.push(`  -H '${name}: ${value}'`);
  });

  // Request body
  if (body && !['GET', 'HEAD'].includes(method?.toUpperCase())) {
    // Escape single quotes inside the body
    const escapedBody = body.replace(/'/g, "'\\''");
    parts.push(`  --data '${escapedBody}'`);
  }

  return parts.join(' \\\n');
}

/**
 * Copies the cURL command to the clipboard.
 * Returns true on success, false on failure.
 *
 * @param {string} curlStr
 * @returns {Promise<boolean>}
 */
export async function copyCurlToClipboard(curlStr) {
  try {
    await navigator.clipboard.writeText(curlStr);
    return true;
  } catch (_) {
    // Fallback for environments without clipboard API
    const el = document.createElement('textarea');
    el.value = curlStr;
    el.style.position = 'fixed';
    el.style.opacity  = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  }
}

/**
 * Attempts to open the request in Postman using the postman:// deep-link.
 * Falls back to copying the cURL command to clipboard.
 *
 * @param {Object} req
 * @returns {Promise<{ opened: boolean, message: string }>}
 */
export async function openInPostman(req) {
  const curlStr = generateCurl(req);

  // Always put the cURL command on the clipboard so it's ready to paste
  // in Postman's import UI, even if the deep-link fails.
  await copyCurlToClipboard(curlStr);

  // Attempt Postman deep-link. Exact handling depends on the user's
  // Postman installation, so we treat this as best-effort.
  const encodedCurl = encodeURIComponent(curlStr);
  const deepLink    = `postman://import/curl?data=${encodedCurl}`;

  try {
    window.location.href = deepLink;
    return {
      opened:  true,
      message: 'Opening in Postman. cURL is also copied to your clipboard.',
    };
  } catch (_) {
    return {
      opened:  false,
      message: 'Could not open Postman directly. cURL command is copied to your clipboard.',
    };
  }
}
