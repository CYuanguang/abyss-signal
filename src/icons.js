const paths = {
  leftPanel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  rightPanel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  ruler:'<path d="m3 15 12-12 6 6-12 12zM6 12l3 3m0-6 2 2m1-5 3 3"/>',
  eye:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  flight:'<path d="m3 11 18-8-8 18-2-8zM11 13 21 3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  orbit:
    '<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-34 12 12)"/><circle cx="12" cy="12" r="2.1"/><path d="M6 5l1-1 1 1-1 1z"/>',
  compare:
    '<rect x="3" y="5" width="7" height="14" rx="1.3"/><rect x="14" y="5" width="7" height="14" rx="1.3"/>',
  pulse: '<path d="M2 13h5l3-8 4 14 3-8 2 2h3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M7 3v5m10-5v5M3 10h18"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8l10-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.7"/><path d="m16 16 5 5"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  target:
    '<circle cx="12" cy="12" r="7"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1.5"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/>',
  sliders:
    '<path d="M3 6h8m4 0h6M3 12h3m4 0h11M3 18h11m4 0h3"/><circle cx="13" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  skipBack: '<path d="m15.5 6-7 6 7 6M5.5 6v12"/>',
  skipNext: '<path d="m8.5 6 7 6-7 6M18.5 6v12"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  pause: '<path d="M7 5h3v14H7zm7 0h3v14h-3z"/>',
  external:
    '<path d="M13 4h7v7m0-7L10 14m-1-9H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4"/>',
  share: '<path d="M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  back: '<path d="m9 5-7 7 7 7m-7-7h19"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  scan: '<path d="M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4"/><circle cx="12" cy="12" r="4"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
};
export function icon(name) {
  return (
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + (paths[name] || '') + '</svg>'
  );
}
export function fillIcons(scope = document) {
  scope.querySelectorAll('i[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
}
