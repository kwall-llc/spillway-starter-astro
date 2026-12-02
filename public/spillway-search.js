/*
 * The search results with static output (README.md, Static output): the page is a file, so the browser reads the results
 * itself from the Spillway site's public search (GET /api/search, published pages only, no cookies sent) for the words in
 * the address (?q=, &page=), and shows them as the server-rendered search page does: the count, each page with the
 * passage that matched (the matched words marked), and a pager. Text is set with textContent, never parsed as HTML.
 */
(function () {
  var d = document;
  function run() {
    var box = d.querySelector('[data-sw-search-results]');
    if (!box) return;
    var endpoint = box.getAttribute('data-sw-endpoint') || '';
    var locale = box.getAttribute('data-sw-locale') || '';
    var base = box.getAttribute('data-sw-base') || '';
    var params = new URLSearchParams(location.search);
    var q = (params.get('q') || '').trim().slice(0, 200);
    var page = Math.max(1, Math.min(100, parseInt(params.get('page') || '1', 10) || 1));
    var field = box.parentNode && box.parentNode.querySelector('input[name="q"]');
    if (field && q) field.value = q;
    if (!q || !endpoint) return;
    var url = endpoint + '?q=' + encodeURIComponent(q) + '&page=' + page + '&limit=10' + (locale ? '&locale=' + encodeURIComponent(locale) : '');
    fetch(url, { headers: { accept: 'application/json' }, credentials: 'omit' })
      .then(function (res) {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then(function (body) {
        show(box, q, page, base, body || {});
      })
      .catch(function () {
        box.textContent = '';
        var p = d.createElement('p');
        p.setAttribute('role', 'alert');
        p.textContent = 'Search is not available right now. Please try again later.';
        box.appendChild(p);
      });
  }
  function el(tag, attrs, text) {
    var node = d.createElement(tag);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function show(box, q, page, base, body) {
    var items = (body.items || []).filter(function (r) {
      return typeof r.path === 'string' && r.path.charAt(0) === '/';
    });
    var total = body.total || 0;
    var pages = Math.ceil(total / (body.limit || 10));
    box.textContent = '';
    box.appendChild(el('p', { role: 'status' }, (total === 1 ? '1 result' : total + ' results') + ' for “' + q + '”'));
    if (items.length) {
      var list = el('ol', { class: 'search-results' });
      items.forEach(function (r) {
        var li = d.createElement('li');
        var h = d.createElement('h2');
        h.appendChild(el('a', { href: base + r.path }, r.title));
        li.appendChild(h);
        // Spillway marks the matched words in a snippet «like this».
        var parts = String(r.snippet || '').split(/[«»]/);
        if (parts.join('')) {
          var p = d.createElement('p');
          parts.forEach(function (text, i) {
            if (text) p.appendChild(i % 2 === 1 ? el('mark', {}, text) : d.createTextNode(text));
          });
          li.appendChild(p);
        }
        list.appendChild(li);
      });
      box.appendChild(list);
    }
    if (pages > 1) {
      var nav = el('nav', { class: 'search-pager', 'aria-label': 'Result pages' });
      var link = function (n) {
        return location.pathname + '?q=' + encodeURIComponent(q) + (n > 1 ? '&page=' + n : '');
      };
      if (page > 1) nav.appendChild(el('a', { href: link(page - 1), rel: 'prev' }, 'Previous'));
      nav.appendChild(el('span', {}, 'Page ' + page + ' of ' + pages));
      if (page < pages) nav.appendChild(el('a', { href: link(page + 1), rel: 'next' }, 'Next'));
      box.appendChild(nav);
    }
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', run);
  else run();
})();
