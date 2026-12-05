(function (global) {
  'use strict';

  function resolveTargetOrigin(src) {
    try {
      return new URL(src, global.location.href).origin;
    } catch (_) {
      return '*';
    }
  }

  function mount(containerOrSelector, options) {
    var container =
      typeof containerOrSelector === 'string'
        ? document.querySelector(containerOrSelector)
        : containerOrSelector;
    if (!container) {
      throw new Error('TriadEmbed: target container element not found.');
    }

    var opts = options || {};
    if (!opts.configId && !opts.baseUrl) {
      throw new Error('TriadEmbed: configId or baseUrl is required.');
    }

    var base = (opts.baseUrl || global.location.origin).replace(/\/$/, '');
    var url = new URL(base + '/');
    if (opts.configId) url.searchParams.set('configId', opts.configId);
    url.searchParams.set('embed', 'true');
    if (opts.locale) url.searchParams.set('lang', opts.locale);
    if (opts.state) url.searchParams.set('state', opts.state);
    url.searchParams.set('parentOrigin', global.location.origin);

    var iframe = document.createElement('iframe');
    iframe.src = url.toString();
    iframe.title = opts.title || 'Triad 3D Product Configurator';
    iframe.style.width = opts.width || '100%';
    iframe.style.height = opts.height || '680px';
    iframe.style.border = '0';
    iframe.allow = 'xr-spatial-tracking; fullscreen';
    iframe.loading = 'lazy';

    container.innerHTML = '';
    container.appendChild(iframe);

    var targetOrigin = resolveTargetOrigin(iframe.src);

    function onMessage(event) {
      if (event.source !== iframe.contentWindow) return;
      if (targetOrigin !== '*' && event.origin !== targetOrigin) return;
      var msg = event.data;
      if (!msg || msg.source !== 'triad-configurator') return;

      if (msg.type === 'triad:resize' && opts.autoResize !== false && msg.height) {
        iframe.style.height = Math.max(360, Number(msg.height)) + 'px';
      } else if (msg.type === 'triad:ready' && typeof opts.onReady === 'function') {
        opts.onReady(msg);
      } else if (msg.type === 'triad:priceChange' && typeof opts.onPriceChange === 'function') {
        opts.onPriceChange(msg);
      } else if (msg.type === 'triad:addToCart' && typeof opts.onAddToCart === 'function') {
        opts.onAddToCart(msg);
      } else if (msg.type === 'triad:quoteCreated' && typeof opts.onQuoteCreated === 'function') {
        opts.onQuoteCreated(msg);
      } else if (msg.type === 'triad:state' && typeof opts.onState === 'function') {
        opts.onState(msg);
      }
    }

    global.addEventListener('message', onMessage);

    function postCommand(type, payload) {
      if (!iframe.contentWindow) return;
      var msg = Object.assign({ source: 'triad-host', type: type }, payload || {});
      iframe.contentWindow.postMessage(msg, targetOrigin);
    }

    return {
      iframe: iframe,
      setFields: function (fields) {
        postCommand('triad:setFields', { fields: fields });
      },
      setLocale: function (locale) {
        postCommand('triad:setLocale', { locale: locale });
      },
      reset: function () {
        postCommand('triad:reset');
      },
      getState: function () {
        postCommand('triad:getState');
      },
      destroy: function () {
        global.removeEventListener('message', onMessage);
        if (iframe.parentNode === container) {
          container.removeChild(iframe);
        }
      },
    };
  }

  global.TriadEmbed = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
