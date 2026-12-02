/*
 * Search suggestions while visitors type, for every search field marked data-sw-suggest: the field on the search page
 * and Spillway's Search blocks (Spillway marks them when Site settings → Search has suggestions on). It asks this front
 * end's /api/search/suggest, which reads Spillway's published pages, and shows them as a list under the field: the arrow
 * keys move through it, Enter opens the highlighted page, Escape closes it. Without this script the field is a plain
 * search form. Text is set with textContent, never parsed as HTML.
 *
 * With static output there is no /api/search/suggest here: the script tag names Spillway's own public endpoint
 * (data-sw-endpoint), which the browser asks directly without cookies, and the base path the pages live under
 * (data-sw-base).
 */
(function () {
  var d = document;
  var count = 0;
  var tag = d.currentScript;
  var endpoint = (tag && tag.getAttribute('data-sw-endpoint')) || '/api/search/suggest';
  var base = (tag && tag.getAttribute('data-sw-base')) || '';
  function bind(input) {
    if (input.hasAttribute('data-sw-bound') || !input.form) return;
    input.setAttribute('data-sw-bound', '');
    var form = input.form;
    var id = 'sw-suggest-' + ++count;
    var locale = input.getAttribute('data-sw-locale') || '';
    var list = d.createElement('ul');
    var live = d.createElement('div');
    var timer = 0;
    var active = -1;
    var asked = '';
    list.id = id;
    list.className = 'sw-suggest';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Suggestions');
    list.hidden = true;
    live.className = 'sw-visually-hidden';
    live.setAttribute('aria-live', 'polite');
    form.classList.add('sw-suggest-host');
    form.appendChild(list);
    form.appendChild(live);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', id);
    input.setAttribute('autocomplete', 'off');

    function close() {
      list.hidden = true;
      active = -1;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    function mark(i) {
      var options = list.children;
      for (var k = 0; k < options.length; k++) options[k].setAttribute('aria-selected', k === i ? 'true' : 'false');
      active = i;
      if (i < 0) input.removeAttribute('aria-activedescendant');
      else input.setAttribute('aria-activedescendant', options[i].id);
    }
    function show(items) {
      list.textContent = '';
      active = -1;
      if (!items.length) {
        close();
        live.textContent = '';
        return;
      }
      items.forEach(function (item, i) {
        var li = d.createElement('li');
        var a = d.createElement('a');
        var title = d.createElement('span');
        var type = d.createElement('span');
        li.id = id + '-' + i;
        li.className = 'sw-suggest__item';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        a.href = base + item.path;
        a.tabIndex = -1;
        title.className = 'sw-suggest__title';
        title.textContent = item.title;
        type.className = 'sw-suggest__type';
        type.textContent = item.typeLabel;
        a.appendChild(title);
        a.appendChild(type);
        li.appendChild(a);
        li.addEventListener('mousedown', function (e) {
          e.preventDefault();
        });
        list.appendChild(li);
      });
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      live.textContent = items.length + (items.length === 1 ? ' suggestion' : ' suggestions') + ', use the up and down arrows to choose';
    }
    function ask() {
      var q = input.value.trim();
      if (q === asked) return;
      asked = q;
      if (q.length < 2) return show([]);
      var url = endpoint + '?q=' + encodeURIComponent(q) + (locale ? '&locale=' + encodeURIComponent(locale) : '');
      fetch(url, { headers: { accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (res) {
          return res.ok ? res.json() : { items: [] };
        })
        .then(function (body) {
          if (input.value.trim() === q) show((body && body.items) || []);
        })
        .catch(function () {
          show([]);
        });
    }
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(ask, 150);
    });
    input.addEventListener('keydown', function (e) {
      var n = list.children.length;
      if (e.key === 'ArrowDown' && n) {
        e.preventDefault();
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        mark((active + 1) % n);
      } else if (e.key === 'ArrowUp' && n) {
        e.preventDefault();
        mark(active <= 0 ? n - 1 : active - 1);
      } else if (e.key === 'Enter' && active >= 0 && !list.hidden) {
        e.preventDefault();
        location.href = list.children[active].querySelector('a').href;
      } else if (e.key === 'Escape' && !list.hidden) {
        e.preventDefault();
        close();
      }
    });
    input.addEventListener('blur', close);
  }
  function scan() {
    var fields = d.querySelectorAll('form [data-sw-suggest]');
    for (var i = 0; i < fields.length; i++) bind(fields[i]);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', scan);
  else scan();
})();
