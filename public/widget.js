/**
 * VoxDesk Embeddable Public Voice Widget Loader
 * Usage:
 *   <script src="https://YOUR_APP_URL/widget.js" data-widget-id="wgt_demo" data-label="Talk to Support" data-color="#2563EB"></script>
 */
(function () {
  if (window.__VOXDESK_WIDGET_LOADED__) return;
  window.__VOXDESK_WIDGET_LOADED__ = true;

  var script = document.currentScript;
  if (!script) return;
  var widgetId = script.getAttribute('data-widget-id') || 'wgt_demo';
  var label = script.getAttribute('data-label') || 'Talk to Support';
  var color = script.getAttribute('data-color') || '#2563EB';
  var origin = new URL(script.src).origin;

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', label);
  btn.style.cssText = [
    'position:fixed',
    'bottom:20px',
    'right:20px',
    'z-index:2147483646',
    'height:52px',
    'padding:0 20px',
    'border-radius:9999px',
    'border:none',
    'background:' + color,
    'color:#ffffff',
    'font-family:system-ui,-apple-system,sans-serif',
    'font-size:14px',
    'font-weight:600',
    'box-shadow:0 12px 32px rgba(15,23,42,0.28)',
    'cursor:pointer',
    'display:flex',
    'align-items:center',
    'gap:8px',
  ].join(';');
  btn.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>' +
    '<span>' + label.replace(/[<>]/g, '') + '</span>';

  var frameWrap = document.createElement('div');
  frameWrap.style.cssText = [
    'position:fixed',
    'bottom:84px',
    'right:20px',
    'width:380px',
    'max-width:calc(100vw - 32px)',
    'height:540px',
    'max-height:calc(100vh - 110px)',
    'z-index:2147483647',
    'border-radius:16px',
    'overflow:hidden',
    'box-shadow:0 20px 50px rgba(15,23,42,0.42)',
    'border:1px solid rgba(148,163,184,0.25)',
    'display:none',
    'background:#0B0F19',
  ].join(';');

  var iframe = document.createElement('iframe');
  iframe.allow = 'microphone';
  iframe.title = 'VoxDesk Voice Support';
  iframe.style.cssText = 'width:100%;height:100%;border:0;';
  frameWrap.appendChild(iframe);

  var open = false;
  btn.addEventListener('click', function () {
    open = !open;
    if (open && !iframe.src) {
      iframe.src = origin + '/?widget=' + encodeURIComponent(widgetId);
    }
    frameWrap.style.display = open ? 'block' : 'none';
  });

  window.addEventListener('message', function (ev) {
    if (ev.origin === origin && ev.data && ev.data.type === 'voxdesk:close') {
      open = false;
      frameWrap.style.display = 'none';
    }
  });

  document.body.appendChild(frameWrap);
  document.body.appendChild(btn);
})();
