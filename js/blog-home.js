(function () {
  'use strict';

  var data = window.__BLOG_DATA__ || {};
  var posts = data.posts || {};

  function normalizePath (value) {
    var path = String(value || '').split(/[?#]/)[0];
    try {
      path = decodeURIComponent(path);
    } catch (err) {
      // 保留原始路径，按同样的规则继续匹配
    }
    return path.replace(/^\/+|\/+$/g, '').replace(/index\.html$/i, '');
  }

  function icon (className) {
    var el = document.createElement('i');
    el.className = className;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  function pill (iconClass, text, modifier) {
    var el = document.createElement('span');
    el.className = 'bmp-pill ' + modifier;
    el.appendChild(icon(iconClass));
    el.appendChild(document.createTextNode(text));
    return el;
  }

  function categoryPill (categories) {
    var names = categories.map(function (item) { return item.name; }).join('、');
    var first = categories[0];
    var el;
    if (first && first.url) {
      el = document.createElement('a');
      el.href = first.url;
      el.setAttribute('aria-label', '分类：' + names);
    } else {
      el = document.createElement('span');
    }
    el.className = 'bmp-pill bmp-pill--category';
    el.appendChild(icon('fas fa-folder-open'));
    el.appendChild(document.createTextNode(names));
    return el;
  }

  function enhanceCards () {
    var cards = document.querySelectorAll('#recent-posts .recent-post-item');

    Array.prototype.forEach.call(cards, function (card) {
      var metaWrap = card.querySelector('.article-meta-wrap');
      var titleLink = card.querySelector('a.article-title');
      if (!metaWrap || !titleLink || metaWrap.getAttribute('data-bmp-meta') === '1') return;

      var key;
      try {
        key = normalizePath(new URL(titleLink.getAttribute('href'), window.location.href).pathname);
      } catch (err) {
        return;
      }

      var meta = posts[key];
      if (!meta) return;

      var fragment = document.createDocumentFragment();
      if (meta.date) fragment.appendChild(pill('far fa-calendar-alt', meta.date, 'bmp-pill--date'));
      if (Array.isArray(meta.categories) && meta.categories.length) {
        fragment.appendChild(categoryPill(meta.categories));
      }
      if (meta.words) fragment.appendChild(pill('fas fa-file-alt', '约' + meta.words + '字', 'bmp-pill--words'));
      if (meta.minutes) fragment.appendChild(pill('far fa-clock', '预计需要' + meta.minutes + '分钟', 'bmp-pill--time'));

      if (!fragment.childNodes.length) return;

      metaWrap.setAttribute('data-bmp-meta', '1');
      metaWrap.classList.add('bmp-card-meta');
      metaWrap.replaceChildren(fragment);
    });
  }

  function run () {
    enhanceCards();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }

  document.addEventListener('pjax:complete', run);
})();
