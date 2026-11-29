(function () {
  "use strict";

  initImagePreview();
  initAppearanceCarousel();
  initDownload();
  initChangelog();

  function initImagePreview() {
    var dialog = document.querySelector("#image-dialog");
    if (!dialog || typeof dialog.showModal !== "function") return;

    var pendingImage;
    var trigger;

    async function loadImage(image, source) {
      image.src = source;
      try {
        await image.decode();
        return true;
      } catch {
        return false;
      }
    }

    document.querySelectorAll("[data-screenshot]").forEach(function (link) {
      link.setAttribute("aria-haspopup", "dialog");
      link.addEventListener("click", async function (event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        event.preventDefault();
        var thumbnail = link.querySelector("img");
        var width = Number(link.dataset.fullWidth || thumbnail.getAttribute("width"));
        var image = new Image(width);
        pendingImage = image;
        dialog.setAttribute("aria-busy", "true");
        image.alt = thumbnail.alt;
        var decoded = await loadImage(image, thumbnail.currentSrc || thumbnail.src);
        if (!decoded && pendingImage === image && image.src !== link.href) {
          decoded = await loadImage(image, link.href);
        }
        if (pendingImage !== image) return;

        pendingImage = null;
        dialog.removeAttribute("aria-busy");
        if (!decoded) {
          window.location.assign(link.href);
          return;
        }
        trigger = link;
        dialog.setAttribute("aria-label", link.dataset.screenshot);
        dialog.replaceChildren(image);
        dialog.showModal();

        if (image.src === link.href) return;
        var fullImage = new Image(width);
        fullImage.alt = image.alt;
        fullImage.fetchPriority = "high";
        var fullView = fullImage;
        var source;
        if (link.dataset.fullAvif) {
          source = document.createElement("source");
          source.type = "image/avif";
          source.srcset = link.dataset.fullAvif;
          fullView = document.createElement("picture");
          fullView.append(source, fullImage);
        }
        var fullDecoded = await loadImage(fullImage, link.href);
        if (!fullDecoded && source && fullImage.currentSrc !== link.href) {
          source.remove();
          fullDecoded = await loadImage(fullImage, link.href);
        }
        if (fullDecoded && dialog.open && dialog.firstElementChild === image) {
          image.replaceWith(fullView);
        }
      });
    });

    dialog.addEventListener("click", function () {
      dialog.close();
    });

    dialog.addEventListener("close", function () {
      if (dialog.open) return;
      dialog.replaceChildren();
      trigger.focus({ preventScroll: true });
    });
  }

  function initAppearanceCarousel() {
    var carousel = document.querySelector("[data-appearance-carousel]");
    if (!carousel) return;

    var dark = carousel.querySelector("#appearance-dark");
    var light = carousel.querySelector("#appearance-light");
    var stage = carousel.querySelector(".hero-stage");
    var darkView = stage.querySelector(".appearance-view--dark");
    var lightView = stage.querySelector(".appearance-view--light");
    var lightImage = lightView.querySelector("img");
    var toggle = carousel.querySelector("[data-appearance-toggle]");
    var preview = document.querySelector("#image-dialog");
    var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var playing = !motion.matches;
    var hovered = false;
    var timer;

    function canRotate() {
      return playing && !document.hidden && !hovered && !preview.open && !preview.hasAttribute("aria-busy") &&
        !carousel.querySelector(":focus-visible:not([data-appearance-toggle])");
    }

    function schedule() {
      window.clearTimeout(timer);
      if (canRotate()) timer = window.setTimeout(advance, 5000);
    }

    function advance() {
      if (!canRotate()) return;
      if (lightImage.naturalWidth || light.checked) {
        (dark.checked ? light : dark).checked = true;
        updateViews();
      }
      schedule();
    }

    function updateViews() {
      darkView.inert = !dark.checked;
      lightView.inert = !light.checked;
    }

    function setPlaying(nextPlaying) {
      playing = nextPlaying;
      var label = playing ? "Pause appearance slideshow" : "Play appearance slideshow";
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
      toggle.toggleAttribute("data-playing", playing);
      schedule();
    }

    function updateHover(event) {
      if (event.pointerType !== "mouse") return;
      hovered = event.type === "pointerenter";
      schedule();
    }

    toggle.hidden = false;
    toggle.addEventListener("click", function () {
      setPlaying(!playing);
    });
    stage.addEventListener("pointerenter", updateHover);
    stage.addEventListener("pointerleave", updateHover);
    carousel.addEventListener("focusin", schedule);
    carousel.addEventListener("focusout", function () {
      window.requestAnimationFrame(schedule);
    });
    carousel.addEventListener("change", function () {
      updateViews();
      schedule();
    });
    preview.addEventListener("close", schedule);
    document.addEventListener("visibilitychange", schedule);
    motion.addEventListener("change", function (event) {
      if (event.matches) setPlaying(false);
    });
    updateViews();
    setPlaying(playing);
  }

  function initDownload() {
    var button = document.querySelector("#download-button");
    if (!button) return;

    var version = button.querySelector("[data-download-version]");
    var status = document.querySelector("[data-download-status]");

    loadText("download_link.yaml")
      .then(function (source) {
        var config = parseKeyValueYaml(source);
        if (!isSafeDownloadUrl(config.download_url)) throw new Error("Invalid download URL");

        button.href = config.download_url;
        if (config.version) {
          version.textContent = "v" + config.version;
          version.hidden = false;
        }
      })
      .catch(function () {
        status.textContent = "The download button opens GitHub Releases.";
        status.hidden = false;
      });
  }

  function initChangelog() {
    var list = document.querySelector("#release-list");
    if (!list) return;

    var loading = document.querySelector("[data-release-loading]");
    var error = document.querySelector("[data-release-error]");
    var jump = document.querySelector("[data-release-jump]");
    var select = jump.querySelector("select");
    loading.hidden = false;

    loadText("changelog.yaml")
      .then(function (source) {
        var releases = parseChangelogYaml(source);
        if (!releases.length) throw new Error("No releases found");

        list.innerHTML = releases.map(renderRelease).join("");
        releases.forEach(function (release) {
          var version = "v" + release.version;
          select.add(new Option(version, version));
        });

        loading.hidden = true;
        list.hidden = false;
        jump.hidden = false;

        restoreReleaseLink();
        window.addEventListener("hashchange", restoreReleaseLink);
        select.addEventListener("change", function () {
          if (!select.value) return;
          var entry = document.getElementById(select.value);
          window.location.hash = entry.id;
          entry.focus({ preventScroll: true });
          entry.scrollIntoView();
        });
      })
      .catch(function () {
        loading.hidden = true;
        error.hidden = false;
      });

    function restoreReleaseLink() {
      var entry = document.getElementById(window.location.hash.slice(1));
      if (entry && list.contains(entry)) {
        select.value = entry.id;
        entry.scrollIntoView();
      } else {
        select.value = "";
      }
    }
  }

  function loadText(path) {
    return fetch(path, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("Could not load " + path);
      return response.text();
    });
  }

  function parseKeyValueYaml(source) {
    return source.split(/\r?\n/).reduce(function (result, line) {
      var match = line.match(/^\s*([a-zA-Z0-9_-]+):\s*(.*?)\s*$/);
      if (match) result[match[1]] = parseYamlScalar(match[2]);
      return result;
    }, {});
  }

  function parseChangelogYaml(source) {
    var releases = [];
    var current = null;
    var readingChanges = false;

    source.split(/\r?\n/).forEach(function (line) {
      var releaseMatch = line.match(/^\s*-\s+version:\s*(.+?)\s*$/);
      if (releaseMatch) {
        current = { version: parseYamlScalar(releaseMatch[1]), date: "", changes: [] };
        releases.push(current);
        readingChanges = false;
        return;
      }

      if (!current) return;
      var dateMatch = line.match(/^\s+date:\s*(.+?)\s*$/);
      if (dateMatch) {
        current.date = parseYamlScalar(dateMatch[1]);
        return;
      }

      if (/^\s+changes:\s*\[\]\s*$/.test(line)) {
        readingChanges = false;
        return;
      }

      if (/^\s+changes:\s*$/.test(line)) {
        readingChanges = true;
        return;
      }

      var changeMatch = line.match(/^\s+-\s+(.+?)\s*$/);
      if (readingChanges && changeMatch) current.changes.push(parseYamlScalar(changeMatch[1]));
    });

    return releases;
  }

  function parseYamlScalar(raw) {
    var value = String(raw || "").trim();
    if (value.length > 1 && value[0] === '"' && value[value.length - 1] === '"') {
      try {
        return JSON.parse(value);
      } catch {
        return value.slice(1, -1);
      }
    }
    if (value.length > 1 && value[0] === "'" && value[value.length - 1] === "'") return value.slice(1, -1);
    return value;
  }

  function renderRelease(release, index) {
    var version = "v" + escapeHtml(release.version);
    var date = escapeHtml(formatDate(release.date));
    var latest = index === 0;
    var changeMarkup = release.changes.length
      ? '<ul class="release-change-list">' + release.changes.map(function (change) {
          return "<li>" + escapeHtml(change) + "</li>";
        }).join("") + "</ul>"
      : '<p class="release-initial-note">The first public release of Fovelle.</p>';

    return (
      '<article class="release-entry' + (latest ? ' release-entry--latest' : '') + '" id="' + version + '" tabindex="-1" aria-labelledby="title-' + version + '">' +
        '<div class="release-meta">' +
          (latest ? '<p class="release-badge">Latest release</p>' : '') +
          '<h2 class="release-version" id="title-' + version + '"><a href="#' + version + '">' + version + '</a></h2>' +
          '<time class="release-date" datetime="' + escapeHtml(release.date) + '">' + date + '</time>' +
        '</div>' +
        '<div>' + changeMarkup + '</div>' +
      '</article>'
    );
  }

  function formatDate(value) {
    if (!value) return "";
    var date = new Date(value + "T12:00:00Z");
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(date);
  }

  function isSafeDownloadUrl(value) {
    if (!value) return false;
    try {
      var url = new URL(value, window.location.href);
      return url.protocol === "https:";
    } catch {
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character];
    });
  }
})();
