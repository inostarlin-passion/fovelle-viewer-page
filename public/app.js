(function () {
  "use strict";

  initDownload();
  initChangelog();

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
          '<h3 class="release-version" id="title-' + version + '"><a href="#' + version + '">' + version + '</a></h3>' +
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
