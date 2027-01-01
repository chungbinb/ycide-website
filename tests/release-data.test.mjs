import test from "node:test";
import assert from "node:assert/strict";
import releaseData from "../release-data.js";

const { fromGitHub, newestFirst, compare, releaseChannel, desktopAsset } = releaseData;
const base = "https://github.com/chungbinb/ycIDE-electron/releases";
const raw = (tag, opts = {}) => ({
  tag_name: tag, prerelease: true, published_at: "2027-01-01T10:00:00Z",
  html_url: `${base}/tag/${tag}`, ...opts
});

test("GitHub 和本地缓存都按版本号排序，过滤草稿后再截取前三项", () => {
  const entries = ["0.1.9", "0.1.8", "0.1.7", "0.1.10"].map((v) => raw("dev-v" + v));
  entries.unshift(raw("dev-v0.2.0", { draft: true }));
  const releases = fromGitHub(entries);
  const cached = [...releases].reverse();
  const expected = ["v0.1.10", "v0.1.9", "v0.1.8"];
  assert.deepEqual(releases.slice(0, 3).map((r) => r.version), expected);
  assert.deepEqual(newestFirst(cached).slice(0, 3).map((r) => r.version), expected);
  assert.equal(cached[0].version, "v0.1.7");
});

test("补发旧版或调整顺序不会回退首页，主版本和次版本也按数字比较", () => {
  const [older] = fromGitHub([raw("dev-v0.1.9", { published_at: "2027-01-02T10:00:00Z" })]);
  const [latest] = fromGitHub([raw("dev-v0.1.10")]);
  assert.ok(compare(older, latest) > 0);
  assert.ok(compare(latest, older) < 0);
  const list = ["unknown", "v9.9.99", "v10.0.0", "v9.10.0"].map((tag) => raw(tag));
  assert.deepEqual(fromGitHub(list).map((r) => r.tag), ["v10.0.0", "v9.10.0", "v9.9.99", "unknown"]);
});

test("同版本正式版优先，内测版和旧 beta 版保留各自通道", () => {
  const releases = fromGitHub([
    raw("dev-v0.1.10-beta.9"), raw("dev-v0.1.10"), raw("dev-v0.1.10-beta.10"),
    raw("v0.1.10", { prerelease: false })
  ]);
  assert.deepEqual(releases.map((r) => r.tag), [
    "v0.1.10", "dev-v0.1.10", "dev-v0.1.10-beta.10", "dev-v0.1.10-beta.9"
  ]);
  assert.deepEqual(releases.map(releaseChannel), ["stable", "internal", "beta", "beta"]);
  assert.equal(releaseChannel(fromGitHub([raw("preview-v0.1.10")])[0]), null);
  assert.equal(releaseChannel({ version: "v0.1.10", prerelease: true }), null);
});

test("归档内测版保留版本号和真实链接，桌面下载避开 MCP、清单和更新器", () => {
  const tag = "archive-dev-v0.1.9";
  const asset = (name) => ({ name, size: 1, browser_download_url: `${base}/download/${tag}/${name}` });
  const other = ["windows-package.json", "ycIDE-MCP-Windows.zip", "Updater.exe", "ycIDE-linux.zip"].map(asset);
  const main = asset("ycIDE-win-unpacked-v0.1.9.7z");
  const [archive] = fromGitHub([raw(tag, { assets: [...other, main] })]);
  assert.equal(archive.version, "v0.1.9");
  assert.equal(archive.url, `${base}/tag/${tag}`);
  assert.equal(releaseChannel(archive), "internal");
  assert.equal(desktopAsset(archive, base).url, main.browser_download_url);
  const [noInstaller] = fromGitHub([raw(tag, { assets: other })]);
  assert.equal(desktopAsset(noInstaller, base), undefined);
});
