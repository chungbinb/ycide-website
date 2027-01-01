// 从 GitHub Releases 拉取 ycIDE 的版本与更新说明，写入 data/releases.json。
// 用法：node scripts/sync-releases.mjs   （可选环境变量 GITHUB_TOKEN 提高 API 限额）
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import releaseData from "../release-data.js";

const REPO = process.env.RELEASES_REPO || "chungbinb/ycIDE-electron";
const LIMIT = Number(process.env.RELEASES_LIMIT || 20);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = resolve(root, "data", "releases.json");

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "ycide-website-release-sync"
};
if (process.env.GITHUB_TOKEN) {
  headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
}

const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=${LIMIT}`, { headers });
if (!res.ok) {
  console.error(`GitHub API 请求失败：${res.status} ${await res.text()}`);
  process.exit(1);
}
const releases = releaseData.fromGitHub(await res.json());

const data = { repo: REPO, releasesUrl: `https://github.com/${REPO}/releases`, releases };
const json = `${JSON.stringify(data, null, 2)}\n`;

let previous = "";
try {
  previous = (await readFile(outFile, "utf8")).replace(/\r\n/g, "\n");
} catch {}

if (previous === json) {
  console.log("版本数据无变化。");
} else {
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, json, "utf8");
  console.log(`已更新 ${outFile}：共 ${releases.length} 个版本，最新 ${releases[0]?.version ?? "无"}`);
}
