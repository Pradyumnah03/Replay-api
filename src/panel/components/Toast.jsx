/**
 * components/Toast.jsx
 *
 * Transient notification bar shown at the bottom of the panel.
 */

import React from 'react';

const VARIANTS = {
  info:    'bg-indigo-900/80 border-indigo-500/40 text-indigo-200',
  success: 'bg-emerald-900/80 border-emerald-500/40 text-emerald-200',
  error:   'bg-red-900/80 border-red-500/40 text-red-200',
  warning: 'bg-yellow-900/80 border-yellow-500/40 text-yellow-200',
};

const ICONS = {
  info:    'ℹ',
  success: '✓',
  error:   '✕',
  warning: '⚠',
};

export default function Toast({ message, variant = 'info', onDismiss }) {
  const cls = VARIANTS[variant] || VARIANTS.info;
  const icon = ICONS[variant] || ICONS.info;

  return (
    <div
      className={`
        fixed bottom-3 left-1/2 -translate-x-1/2 z-50
        flex items-center gap-2 px-4 py-2 rounded-lg border backdrop-blur-sm
        text-xs shadow-xl max-w-sm w-max
        ${cls}
      `}
      role="alert"
    >
      <span className="shrink-0 font-bold">{icon}</span>
      <span className="flex-1">{message}</span>
      <button
        onClick={onDismiss}
        className="ml-2 opacity-60 hover:opacity-100 transition-opacity leading-none"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}
