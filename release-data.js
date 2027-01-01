// 官网与同步脚本共用同一套版本解析和排序规则。
const ycideReleaseData = (() => {
  const numeric = new Intl.Collator("en", { numeric: true });
  const versionOf = (tag, name) => {
    const match = `${tag} ${name || ""}`.match(/v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?/);
    if (!match) return tag;
    return match[0].startsWith("v") ? match[0] : `v${match[0]}`;
  };

  const parts = (release) => /^v?(\d+\.\d+\.\d+)(?:-(.+))?$/.exec(release.version);
  const time = (release) => Date.parse(release.publishedAt || release.date) || 0;

  // GitHub 同日发版可能将 dev-v0.1.9 排在 dev-v0.1.10 前面。
  // 同版本优先正式版，其次是三段数字内测版，beta 序号也按数字比较。
  function compare(a, b) {
    const x = parts(a);
    const y = parts(b);
    if (!x || !y) {
      if (x) return -1;
      if (y) return 1;
      return time(b) - time(a);
    }
    return numeric.compare(y[1], x[1]) ||
      Number(!!a.prerelease) - Number(!!b.prerelease) ||
      Number(!!x[2]) - Number(!!y[2]) ||
      numeric.compare(y[2] || "", x[2] || "") ||
      time(b) - time(a);
  }

  const newestFirst = (list) => list.filter((r) => !r.draft).sort(compare);
  const fromGitHub = (list) => list.filter((r) => !r.draft).map((r) => ({
    tag: r.tag_name,
    name: r.name || r.tag_name,
    version: versionOf(r.tag_name, r.name),
    date: (r.published_at || r.created_at || "").slice(0, 10),
    publishedAt: r.published_at || r.created_at,
    prerelease: r.prerelease,
    url: r.html_url,
    body: (r.body || "").replace(/\r\n/g, "\n").trim(),
    assets: (r.assets || []).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url }))
  })).sort(compare);

  function releaseChannel(release) {
    if (/^v\d+\.\d+\.\d+-beta\.\d+$/.test(release.version)) return release.prerelease ? "beta" : null;
    if (!/^v\d+\.\d+\.\d+$/.test(release.version)) return null;
    if (!release.prerelease) return "stable";
    const tag = release.tag?.replace(/^archive-/, "");
    return tag === "dev-" + release.version ? "internal" : null;
  }

  // 独立 MCP 也带 Windows 字样，桌面版下载不能选中它。
  function desktopAsset(release, releasesUrl) {
    const packages = (release.assets || []).filter((asset) =>
      asset.url?.startsWith(`${releasesUrl}/download/`) &&
      /\.(exe|7z|zip|msi)$/i.test(asset.name) &&
      !/mcp|updater|linux|mac|darwin|osx|android|symbols|\.blockmap/i.test(asset.name)
    );
    return packages.find((asset) => /(?:^|[-_.])win(?:dows)?(?:[-_.]|\d)/i.test(asset.name)) ||
      packages.find((asset) => /^ycide.*\.(exe|msi)$/i.test(asset.name));
  }

  return { compare, newestFirst, fromGitHub, releaseChannel, desktopAsset };
})();

if (typeof module !== "undefined") module.exports = ycideReleaseData;
