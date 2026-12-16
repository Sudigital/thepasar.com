export const VERDICT_STYLE = {
  looks_ok: { background: 'green-200', border: 'green-700', label: 'Looks OK', text: 'green-900' },
  caution: { background: 'yellow-200', border: 'yellow-700', label: 'Caution', text: 'yellow-900' },
  avoid: { background: 'red-200', border: 'red-700', label: 'Avoid', text: 'red-900' },
  unknown: { background: 'gray-200', border: 'gray-700', label: 'Unknown', text: 'gray-900' },
} as const
