// 读取 data/releases.json（由 GitHub Actions 定时同步），渲染最新版本与更新日志。
// 若本地数据不可用，或 GitHub 上已有更新的版本，则直接使用 GitHub API 的数据。
(() => {
  const REPO = "chungbinb/ycIDE-electron";
  const LOCAL_URL = "data/releases.json";
  const API_URL = `https://api.github.com/repos/${REPO}/releases?per_page=20`;
  const SHOW_COUNT = 3;
  const RELEASES_URL = `https://github.com/${REPO}/releases`;

  const listEl = document.getElementById("changelogList");
  if (!listEl) return;
  const versionEl = document.getElementById("versionNumber");
  const channelEl = document.getElementById("versionChannel");
  const downloadMenu = document.getElementById("downloadMenu");
  const githubDownload = document.getElementById("githubDownload");
  const forumDownload = document.getElementById("forumDownload");
  const domesticDownload = document.getElementById("domesticDownload");
  const domesticPending = document.getElementById("domesticPending");
  const domesticFormat = document.getElementById("domesticFormat");
  const otherSystems = downloadMenu.querySelector(".download-systems");
  const historyLink = document.getElementById("downloadHistory");
  const packageSize = document.getElementById("packageSize");

  const escapeHtml = (s) =>
    s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // 行内：`代码`、**粗体**、[文字](链接)
  const inline = (text) => {
    const codes = [];
    let s = escapeHtml(text).replace(/`([^`]+)`/g, (_, c) => {
      codes.push(c);
      return `\u0000${codes.length - 1}\u0000`;
    });
    s = s
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\[(新增|优化|修复|变更|移除)\]/g, (_, t) => `<span class="tag tag-${t}">${t}</span>`);
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  };

  // 精简 Markdown 渲染：标题、分隔线、引用、嵌套列表、段落
  const renderMarkdown = (md) => {
    const lines = md.split("\n");
    let html = "";
    const stack = []; // 列表缩进栈
    let para = [];

    const flushPara = () => {
      if (para.length) html += `<p>${inline(para.join(" "))}</p>`;
      para = [];
    };
    const closeLists = (depth = 0) => {
      while (stack.length > depth) {
        stack.pop();
        html += "</li></ul>";
      }
    };

    for (const raw of lines) {
      const line = raw.replace(/\s+$/, "");
      const item = line.match(/^(\s*)[-*+]\s+(.*)$/);
      if (item) {
        flushPara();
        const indent = item[1].length;
        if (!stack.length || indent > stack[stack.length - 1]) {
          stack.push(indent);
          html += "<ul><li>";
        } else {
          while (stack.length > 1 && indent < stack[stack.length - 1]) {
            stack.pop();
            html += "</li></ul>";
          }
          html += "</li><li>";
        }
        html += inline(item[2]);
        continue;
      }
      if (!line.trim()) {
        flushPara();
        continue;
      }
      if (stack.length && /^\s+\S/.test(line)) {
        html += ` ${inline(line.trim())}`; // 列表项续行
        continue;
      }
      closeLists();
      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flushPara();
        const level = Math.min(heading[1].length + 1, 6);
        html += `<h${level}>${inline(heading[2])}</h${level}>`;
      } else if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
        flushPara();
        html += "<hr />";
      } else if (line.startsWith(">")) {
        flushPara();
        html += `<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`;
      } else {
        para.push(line.trim());
      }
    }
    flushPara();
    closeLists();
    return html;
  };

  // 去掉正文开头与卡片标题重复的「## ycIDE - xxx」和分隔线
  const cleanBody = (body) => body.replace(/^\s*#{1,3}\s+ycIDE[^\n]*\n+(\s*-{3,}\s*\n+)?/, "");

  const versionOf = (tag, name) => {
    const m = `${tag} ${name || ""}`.match(/v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?/);
    return m ? (m[0].startsWith("v") ? m[0] : `v${m[0]}`) : tag;
  };

  const fromApi = (list) =>
    list
      .filter((r) => !r.draft)
      .map((r) => ({
        tag: r.tag_name,
        name: r.name || r.tag_name,
        version: versionOf(r.tag_name, r.name),
        date: (r.published_at || r.created_at || "").slice(0, 10),
        publishedAt: r.published_at || r.created_at,
        prerelease: r.prerelease,
        url: r.html_url,
        body: (r.body || "").replace(/\r\n/g, "\n").trim(),
        assets: (r.assets || []).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url }))
      }));

  const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);

  // 版本可能只有清单或更新程序，不能把它们当成 Windows 完整包。
  const mainAsset = (release) => {
    const packages = (release.assets || []).filter((asset) =>
      asset.url?.startsWith(`${RELEASES_URL}/download/`) &&
      /\.(exe|7z|zip|msi)$/i.test(asset.name) &&
      !/updater|linux|mac|darwin|osx|android|symbols|\.blockmap/i.test(asset.name)
    );
    return packages.find((asset) => /(?:^|[-_.])win(?:dows)?(?:[-_.]|\d)/i.test(asset.name)) ||
      packages.find((asset) => /^ycide.*\.(exe|msi)$/i.test(asset.name));
  };

  const releaseUrl = (release) =>
    release.url?.startsWith(`${RELEASES_URL}/tag/`) ? release.url : RELEASES_URL;

  // 0.1.0 起内测和正式版均为三段数字，结合 GitHub 的预发布标记和标签识别。
  const releaseChannel = (release) => {
    if (/^v\d+\.\d+\.\d+-beta\.\d+$/.test(release.version)) return release.prerelease ? "beta" : null;
    if (!/^v\d+\.\d+\.\d+$/.test(release.version)) return null;
    if (!release.prerelease) return "stable";
    return release.tag === "dev-" + release.version ? "internal" : null;
  };
  const channelLabel = (release) =>
    ({ internal: "内测版", beta: "开发测试版", stable: "正式版" })[releaseChannel(release)] || "预发布版";

  // 首页只展示正文的首句。展开后仍保留 Markdown 详情、包大小和下载地址。
  const summaryOf = (body, release) => {
    const first = body.split("\n").map((line) => line.trim())
      .find((line) => line && !/^(?:#|>|---)/.test(line));
    if (!first) return channelLabel(release);
    return first.replace(/^[-*+]\s+/, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[`*]/g, "")
      .split(/[。！？]/)[0];
  };

  const renderRelease = (r, index) => {
    const asset = mainAsset(r);
    const body = cleanBody(r.body || "");
    const size = asset ? `<span>${formatSize(asset.size)}</span>` : "";
    return `<details class="release-card">
      <summary>
        <strong>${escapeHtml(r.version)}</strong>
        <span class="release-summary">${escapeHtml(summaryOf(body, r))}</span>
        <time datetime="${escapeHtml(r.publishedAt || r.date)}">${escapeHtml(r.date)}</time>
      </summary>
      <div class="release-body">
        ${renderMarkdown(body) || "<p>暂无更新说明。</p>"}
        <div class="release-actions">
          <button type="button" class="release-download" data-download="${index}" aria-controls="downloadMenu" aria-expanded="false">下载 ${escapeHtml(r.version)}${size}</button>
          <a class="release-link" href="${escapeHtml(releaseUrl(r))}" target="_blank" rel="noopener noreferrer">在 GitHub 查看</a>
        </div>
      </div>
    </details>`;
  };

  let releases = [];
  let trigger;
  let domesticProbe;

  const closeDownload = (restoreFocus = false) => {
    if (!trigger) return;
    trigger.setAttribute("aria-expanded", "false");
    domesticProbe = null;
    downloadMenu.hidden = true;
    if (restoreFocus) trigger.focus({ preventScroll: true });
    trigger = null;
  };

  // 优先在按钮下方展开。靠近视口底部时改为向上展开，窄屏上保留两侧间距。
  const placeDownload = () => {
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const inHeader = trigger.classList.contains("nav-download");
    const top = document.querySelector(".site-header").getBoundingClientRect().bottom;
    if (!rect.width || rect.top >= innerHeight || (!inHeader && rect.bottom <= top)) {
      closeDownload();
      return;
    }
    const gap = 9;
    const below = innerHeight - rect.bottom - gap - 12;
    const above = rect.top - gap - top - 6;
    const upwards = below < downloadMenu.scrollHeight + 2 && above > below;
    const width = downloadMenu.offsetWidth;
    const left = inHeader ? rect.right - width : rect.left + (rect.width - width) / 2;
    downloadMenu.style.maxHeight = `${Math.max(above, below)}px`;
    downloadMenu.style.left = `${Math.max(12, Math.min(left, document.documentElement.clientWidth - width - 12))}px`;
    downloadMenu.style.top = `${upwards ? rect.top - gap - downloadMenu.offsetHeight : rect.bottom + gap}px`;
  };

  // 服务器校验完整包后才发布对应版本的图片。只在打开最新版菜单时检查，无需跨域读取清单。
  const updateDomestic = (index, release) => {
    domesticProbe = null;
    domesticDownload.hidden = true;
    domesticDownload.removeAttribute("href");
    domesticPending.hidden = index !== 0;
    if (index !== 0 || !release) return;
    const channel = releaseChannel(release);
    if (!channel) return;
    const version = release.version.slice(1);
    const base = `https://update.ycide.dev:65510/downloads/${channel}`;
    const probe = (ext) => {
      const image = new Image();
      domesticProbe = image;
      image.onload = () => {
        // 期间可能已经关闭菜单、切换到历史版本，或从 GitHub 读到了新版本。
        if (image !== domesticProbe) return;
        domesticDownload.href = `${base}/ycIDE-win-x64-latest.${ext}?v=${version}`;
        domesticFormat.textContent = `Windows x64 · .${ext}`;
        domesticPending.hidden = true;
        domesticDownload.hidden = false;
        placeDownload();
      };
      image.onerror = () => {
        if (image === domesticProbe && ext === "7z") probe("zip");
      };
      image.src = `${base}/ready-${version}.${ext}.png?check=${Math.random()}`;
    };
    probe("7z");
  };

  const updateDownload = () => {
    // 导航和首屏使用最新版本，更新日志使用所选的历史版本。
    const index = Number(trigger.dataset.download || 0);
    const release = releases[index];
    const asset = release && mainAsset(release);
    // 国内更新服务器只保留最新版完整包。历史版本的网盘地址由论坛发布帖维护。
    updateDomestic(index, release);
    otherSystems.hidden = index !== 0;
    forumDownload.hidden = index === 0;
    historyLink.hidden = listEl.contains(trigger);
    document.getElementById("downloadVersion").textContent = release?.version || "";
    githubDownload.href = asset?.url || (release ? releaseUrl(release) : RELEASES_URL);
    document.getElementById("githubLabel").textContent = asset ? "从 GitHub 下载" : "查看 GitHub 发布页";
    packageSize.hidden = !asset;
    if (asset) {
      const type = asset.name.split(".").pop().toLowerCase();
      packageSize.textContent = `.${type} · ${formatSize(asset.size)}`;
    }
    placeDownload();
  };

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-download]");
    if (!button) {
      if (downloadMenu.contains(event.target) && event.target.closest("a")) closeDownload(true);
      else if (!downloadMenu.contains(event.target)) closeDownload();
      return;
    }
    if (button === trigger) return closeDownload(true);
    closeDownload();
    trigger = button;
    // 插在按钮之后，让 Tab 键按页面顺序进入、离开下载列表。
    trigger.after(downloadMenu);
    trigger.setAttribute("aria-expanded", "true");
    downloadMenu.hidden = false;
    downloadMenu.scrollTop = 0;
    updateDownload();
    if (event.detail === 0) githubDownload.focus({ preventScroll: true });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDownload(true);
    if (event.key === "ArrowDown" && event.target.matches("[data-download]")) {
      event.preventDefault();
      if (event.target === trigger) githubDownload.focus();
      else event.target.click();
    } else if (trigger && downloadMenu.contains(event.target) && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      const links = [trigger, ...downloadMenu.querySelectorAll("a:not([hidden])")];
      const offset = event.key === "ArrowDown" ? 1 : -1;
      links[links.indexOf(event.target) + offset]?.focus();
    }
  });
  document.addEventListener("focusin", (event) => {
    if (trigger && event.target !== trigger && !downloadMenu.contains(event.target)) closeDownload();
  });
  window.addEventListener("resize", placeDownload);
  window.addEventListener("scroll", placeDownload, { passive: true });

  const render = (list) => {
    if (!list.length) return;
    if (trigger && listEl.contains(trigger)) closeDownload();
    if (listEl.contains(downloadMenu)) document.body.append(downloadMenu);
    releases = list.slice(0, SHOW_COUNT);
    const latest = releases[0];
    listEl.innerHTML = releases.map(renderRelease).join("");
    // 在线编辑器的「下载桌面版」直接链接到 /#changelog。
    if (location.hash === "#changelog") listEl.querySelector("details").open = true;
    versionEl.textContent = latest.version;
    channelEl.hidden = false;
    channelEl.textContent = channelLabel(latest);
    if (trigger) updateDownload();
  };

  document.getElementById("versionNote").addEventListener("click", () => {
    const first = listEl.querySelector("details");
    if (first) first.open = true;
  });

  const fetchJson = async (url, timeoutMs) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { cache: "no-cache", signal: ctrl.signal });
      if (!res.ok) throw new Error(`${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  };

  (async () => {
    try {
      const data = await fetchJson(LOCAL_URL, 8000);
      if (data.releases?.length) render(data.releases);
    } catch {}

    // 再向 GitHub 确认一次是否有更新的版本（国内网络可能较慢，失败则保持本地数据）
    try {
      const live = fromApi(await fetchJson(API_URL, 6000));
      const currentRelease = releases[0];
      if (live.length && (!currentRelease ||
          Date.parse(live[0].publishedAt) > Date.parse(currentRelease.publishedAt) ||
          (live[0].tag === currentRelease.tag && !mainAsset(currentRelease) && mainAsset(live[0])))) {
        render(live);
      }
    } catch {
      if (!releases.length) {
        listEl.innerHTML = `<p class="changelog-empty">暂时无法获取版本信息，请前往 <a href="${RELEASES_URL}" target="_blank" rel="noopener noreferrer">GitHub Releases</a> 查看。</p>`;
      }
    }
  })();
})();
