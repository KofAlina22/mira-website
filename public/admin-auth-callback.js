// Blocking, first-party bootstrap: remove credentials before application/analytics scripts run.
(function () {
  function capture() {
  if (window.location.pathname.replace(/\/$/, '') !== '/admin/leads') return;
  var url = new URL(window.location.href);
  var fragment = new URLSearchParams(url.hash.slice(1));
  var sensitive = ['access_token','refresh_token','token_hash','token','type','code','error','error_code','error_description','expires_at','expires_in','token_type','provider_token','provider_refresh_token'];
  if (!sensitive.some(function (key) { return url.searchParams.has(key) || fragment.has(key); })) return;
  var callback = { invalid: true };
  var value = function (key) { return fragment.get(key) || url.searchParams.get(key); };
  var duplicate = sensitive.some(function (key) { return fragment.getAll(key).length + url.searchParams.getAll(key).length > 1; });
  var type = value('type');
  if (!duplicate && !value('error') && !value('error_code') && !value('code') && (type === 'invite' || type === 'recovery')) {
    var tokenHash = value('token_hash');
    var accessToken = value('access_token');
    if (tokenHash && !accessToken && tokenHash.length >= 16 && tokenHash.length <= 512) callback = { type: type, token_hash: tokenHash };
    else if (accessToken && !tokenHash && accessToken.length <= 2048) callback = { type: type, access_token: accessToken };
  }
  // Refresh/provider tokens, raw errors and PKCE codes are never retained or persisted.
  var lead = url.searchParams.get('lead');
  var clean = '/admin/leads';
  if (lead && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(lead)) clean += '?lead=' + encodeURIComponent(lead);
  window.history.replaceState(null, '', clean);
  Object.defineProperty(window, '__miraPasswordCallback', { value: callback, configurable: true });
  window.dispatchEvent(new Event('mira:password-callback'));
  }
  capture();
  window.addEventListener('hashchange', capture);
})();
