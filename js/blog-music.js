(function () {
  'use strict';

  var data = window.__BLOG_DATA__ || {};
  var music = data.music || {};
  var defaultTrack = music.default;

  if (!music.enable || !defaultTrack || !defaultTrack.src) return;
  if (typeof window.APlayer !== 'function') {
    console.warn('APlayer is not loaded; background music is disabled.');
    return;
  }

  var root = null;
  var playerHost = null;
  var player = null;
  var currentSrc = null;
  var currentHasArtist = false;
  var resizeObserver = null;
  var expandTimer = null;
  var collapseTimer = null;

  function normalizePath (value) {
    var path = String(value || '').split(/[?#]/)[0];
    try {
      path = decodeURIComponent(path);
    } catch (err) {
      // 保留原始路径，按同样的规则继续匹配
    }
    return path.replace(/^\/+|\/+$/g, '').replace(/index\.html$/i, '');
  }

  function filename (src) {
    var clean = String(src || '').split(/[?#]/)[0];
    var base = clean.substring(clean.lastIndexOf('/') + 1);
    try {
      base = decodeURIComponent(base);
    } catch (err) {
      // 保留原始文件名
    }
    return base.replace(/\.[^.]+$/, '');
  }

  function titleFromSrc (src) {
    var base = filename(src);
    var index = base.indexOf(' - ');
    return index > 0 ? base.slice(0, index).trim() : base.trim();
  }

  function artistFromSrc (src) {
    var base = filename(src);
    var index = base.indexOf(' - ');
    return index > 0 ? base.slice(index + 3).trim() : '';
  }

  function trackForPage () {
    var key = normalizePath(window.location.pathname);
    var overrides = music.overrides || {};
    var hasOverride = Object.prototype.hasOwnProperty.call(overrides, key);

    if (hasOverride) {
      var entry = overrides[key];
      if (entry === false) return { enabled: false };
      if (entry && entry.src) {
        return {
          enabled: true,
          src: entry.src,
          title: entry.title || titleFromSrc(entry.src),
          artist: entry.artist || artistFromSrc(entry.src),
          cover: entry.cover || defaultTrack.cover || ''
        };
      }
    }

    return {
      enabled: true,
      src: defaultTrack.src,
      title: defaultTrack.title || titleFromSrc(defaultTrack.src),
      artist: defaultTrack.artist || artistFromSrc(defaultTrack.src),
      cover: defaultTrack.cover || ''
    };
  }

  function toAudio (track) {
    return {
      name: track.title || '音乐',
      artist: track.artist || '',
      url: track.src,
      cover: track.cover || ''
    };
  }

  function updateOffset () {
    if (!root || root.hidden) {
      document.documentElement.style.removeProperty('--blog-music-offset');
      return;
    }

    var style = window.getComputedStyle(root);
    var bottom = parseFloat(style.bottom) || 18;
    var height = root.getBoundingClientRect().height;
    document.documentElement.style.setProperty('--blog-music-offset', Math.ceil(height + bottom + 12) + 'px');
  }

  function setVisible (visible) {
    if (!root) return;
    root.hidden = !visible;
    document.body.classList.toggle('has-blog-music', Boolean(visible));
    if (!visible) {
      window.clearTimeout(expandTimer);
      window.clearTimeout(collapseTimer);
    }
    updateOffset();
    if (visible) window.requestAnimationFrame(updateOffset);
  }

  function setCollapsed (collapsed) {
    if (!root) return;
    root.classList.toggle('is-collapsed', Boolean(collapsed));
    updateOffset();
    window.requestAnimationFrame(updateOffset);
  }

  function scheduleCollapseAfterPlay () {
    if (!root || root.classList.contains('is-collapsed')) return;
    window.clearTimeout(collapseTimer);
    collapseTimer = window.setTimeout(function () {
      if (!player || player.paused || !root || root.hidden) return;
      setCollapsed(true);
    }, 1000);
  }

  function expandWhenPaused () {
    if (!root || root.hidden) return;
    window.clearTimeout(expandTimer);
    window.clearTimeout(collapseTimer);
    expandTimer = window.setTimeout(function () {
      if (!player || !player.paused || !root || root.hidden) return;
      setCollapsed(false);
    }, 150);
  }

  function setHintBlocked (blocked) {
    if (!root) return;
    root.classList.toggle('is-blocked', Boolean(blocked));
  }

  function hookAudio () {
    if (!player || !player.audio || player.audio.__bmpPlayHooked) return;
    var audio = player.audio;
    audio.__bmpPlayHooked = true;

    var nativePlay = audio.play.bind(audio);
    audio.play = function () {
      var result;
      try {
        result = nativePlay();
      } catch (err) {
        if (err && err.name === 'NotAllowedError') {
          setHintBlocked(true);
          setCollapsed(false);
        }
        throw err;
      }

      if (result && typeof result.catch === 'function') {
        result.catch(function (err) {
          if (err && err.name === 'NotAllowedError') {
            setHintBlocked(true);
            setCollapsed(false);
          }
        });
      }
      return result;
    };

    audio.addEventListener('play', function () {
      window.clearTimeout(expandTimer);
      setHintBlocked(false);
      scheduleCollapseAfterPlay();
    });

    audio.addEventListener('pause', expandWhenPaused);
  }

  function loadTrack (track) {
    if (!player) return;
    player.pause();
    player.list.clear();
    player.list.add([toAudio(track)]);
    player.pause();
    currentSrc = track.src;
    currentHasArtist = Boolean(track.artist);
    root.classList.toggle('bmp-no-artist', !currentHasArtist);
  }

  function applyPage () {
    if (!root || !player) return;

    var track = trackForPage();
    if (!track.enabled) {
      player.pause();
      setVisible(false);
      return;
    }

    setVisible(true);
    if (currentSrc !== track.src) loadTrack(track);

    if (player.paused) {
      player.play();
    }
  }

  function createPlayer () {
    root = document.createElement('div');
    root.id = 'blog-music';
    root.className = 'blog-music is-collapsed';
    root.hidden = true;
    root.innerHTML = [
      '<div class="blog-music__surface">',
      '  <div class="blog-music__panel">',
      '    <div class="blog-music__player"></div>',
      '    <button class="blog-music__collapse" type="button" title="收起播放器" aria-label="收起播放器">',
      '      <i class="fas fa-chevron-down" aria-hidden="true"></i>',
      '    </button>',
      '  </div>',
      '  <button class="blog-music__expand" type="button" title="展开播放器" aria-label="展开播放器">',
      '    <i class="fas fa-music" aria-hidden="true"></i>',
      '  </button>',
      '</div>',
      '<span class="blog-music__hint" role="status">自动播放被浏览器拦截，点击播放键播放</span>'
    ].join('');

    document.body.appendChild(root);

    playerHost = root.querySelector('.blog-music__player');
    player = new window.APlayer({
      container: playerHost,
      fixed: false,
      mini: false,
      autoplay: false,
      theme: '#49b1f5',
      loop: 'one',
      order: 'list',
      preload: 'metadata',
      volume: 0.7,
      mutex: true,
      lrcType: 0,
      listFolded: true,
      listMaxHeight: '0px',
      storageName: 'blog-music-player',
      audio: [toAudio({
        src: defaultTrack.src,
        title: defaultTrack.title || titleFromSrc(defaultTrack.src),
        artist: defaultTrack.artist || artistFromSrc(defaultTrack.src),
        cover: defaultTrack.cover || ''
      })]
    });

    hookAudio();
    currentSrc = defaultTrack.src;
    currentHasArtist = Boolean(defaultTrack.artist || artistFromSrc(defaultTrack.src));
    root.classList.toggle('bmp-no-artist', !currentHasArtist);

    player.on('play', function () { setHintBlocked(false); });

    root.querySelector('.blog-music__collapse').addEventListener('click', function () {
      window.clearTimeout(collapseTimer);
      window.clearTimeout(expandTimer);
      setCollapsed(true);
    });
    root.querySelector('.blog-music__expand').addEventListener('click', function () {
      window.clearTimeout(collapseTimer);
      window.clearTimeout(expandTimer);
      setCollapsed(false);
    });

    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(updateOffset);
      resizeObserver.observe(root);
    }
    window.addEventListener('resize', updateOffset);
    updateOffset();

    document.addEventListener('pjax:complete', applyPage);
    applyPage();
  }

  function start () {
    createPlayer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
