const byId = (id) => document.getElementById(id);
const root = document.documentElement;

byId("year").textContent = new Date().getFullYear();

// 顶部菜单和页脚友链
const menu = byId("mainNav");
const menuButton = byId("menuToggle");
const friends = byId("plans");

function setMenu(open) {
  menu.classList.toggle("is-open", open);
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
}

menuButton.addEventListener("click", (event) => {
  const opening = !menu.classList.contains("is-open");
  setMenu(opening);
  if (opening && event.detail === 0) menu.querySelector("a").focus();
});
document.addEventListener("click", (event) => {
  if (!menuButton.contains(event.target)) setMenu(false);
  if (!friends.contains(event.target)) friends.open = false;
});
document.addEventListener("focusin", (event) => {
  if (menu.classList.contains("is-open") && !menu.contains(event.target) && !menuButton.contains(event.target)) {
    setMenu(false);
  }
  if (!friends.contains(event.target)) friends.open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (menu.classList.contains("is-open")) {
    setMenu(false);
    menuButton.focus();
  }
  if (friends.open) {
    friends.open = false;
    friends.querySelector("summary").focus();
  }
});
window.matchMedia("(max-width: 940px)").addEventListener("change", () => setMenu(false));

// 预览区的明暗可以单独切换，整站切换时再次跟随站点。
const preview = byId("preview");
const previewImage = byId("previewImage");
const viewButtons = [...preview.querySelectorAll("button[data-view]")];
const viewer = byId("viewer");
const viewerBody = viewer.querySelector(".viewer-body");
const viewerImage = byId("viewerImage");
const views = {
  code: { name: "表格编辑", title: "公共函数.eyc › 问候语", alt: "表格编辑器中的问候语子程序" },
  window: { name: "窗口设计", title: "_启动窗口.efw", alt: "可视化设计器中的示例窗口和控件工具箱" },
  assist: { name: "AI 助手", title: "AI 助手 › 编辑模式", alt: "AI 助手编辑模式，准备为问候语增加中午的分支" }
};

function labelButton(button, text) {
  button.setAttribute("aria-label", text);
  button.title = text;
}

function setZoom(enabled) {
  viewerBody.classList.toggle("is-zoomed", enabled);
  byId("zoomImage").setAttribute("aria-pressed", String(enabled));
  labelButton(byId("zoomImage"), enabled ? "适应窗口" : "放大");
  viewerBody.scrollLeft = (viewerBody.scrollWidth - viewerBody.clientWidth) / 2;
  viewerBody.scrollTop = 0;
}

function updateViewer() {
  const mode = preview.dataset.appearance === "dark" ? "深色" : "浅色";
  byId("viewerTitle").textContent = views[preview.dataset.view].name + " · " + mode;
  viewerImage.src = previewImage.src;
  viewerImage.alt = previewImage.alt;
  setZoom(false);
}

function showPreview(view, appearance = preview.dataset.appearance) {
  const item = views[view];
  const dark = appearance === "dark";
  preview.dataset.view = view;
  preview.dataset.appearance = appearance;
  previewImage.src = `assets/home/${view}-${appearance}.webp`;
  previewImage.alt = item.alt;
  byId("previewTitle").textContent = item.title;
  byId("previewIcon").src = "assets/home/" + (view === "window" ? "efw" : "eyc") + ".svg";
  byId("previewCaption").textContent = view === "assist" ? "AI 助手请在桌面版中配置模型后使用。" : "";
  byId("openPreview").setAttribute("aria-label", "放大查看" + item.name + "界面");
  byId("previewTheme").classList.toggle("is-dark", dark);
  labelButton(byId("previewTheme"), dark ? "预览浅色编辑器" : "预览深色编辑器");
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }
  if (viewer.open) updateViewer();
}

function setTheme(theme) {
  const dark = theme === "dark";
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0c1022" : "#fffaf7";
  byId("themeToggle").classList.toggle("is-dark", dark);
  labelButton(byId("themeToggle"), dark ? "切换到浅色主题" : "切换到深色主题");
  showPreview(preview.dataset.view, theme);
  for (const shot of document.querySelectorAll("[data-shot]")) {
    shot.src = `assets/home/${shot.dataset.shot}-${theme}.webp`;
  }
}

const opposite = (theme) => theme === "light" ? "dark" : "light";
setTheme(root.dataset.theme);
byId("themeToggle").addEventListener("click", () => {
  setTheme(opposite(root.dataset.theme));
  try { localStorage.setItem("ycide.site.theme", root.dataset.theme); } catch {}
});
byId("previewTheme").addEventListener("click", () => {
  showPreview(preview.dataset.view, opposite(preview.dataset.appearance));
});
for (const button of viewButtons) {
  button.addEventListener("click", () => showPreview(button.dataset.view));
}

// 大图使用原生对话框，支持 Esc 关闭、方向键翻页和原图滚动。
function browse(offset) {
  const index = viewButtons.findIndex((button) => button.dataset.view === preview.dataset.view);
  const next = (index + offset + viewButtons.length) % viewButtons.length;
  showPreview(viewButtons[next].dataset.view);
}

function toggleZoom() {
  setZoom(!viewerBody.classList.contains("is-zoomed"));
}

for (const button of [byId("openPreview"), byId("expandPreview")]) {
  button.addEventListener("click", () => {
    updateViewer();
    viewer.showModal();
  });
}
byId("previousImage").addEventListener("click", () => browse(-1));
byId("nextImage").addEventListener("click", () => browse(1));
byId("zoomImage").addEventListener("click", toggleZoom);
viewerImage.addEventListener("click", toggleZoom);
byId("closeViewer").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener("keydown", (event) => {
  if (viewerBody.classList.contains("is-zoomed")) return;
  if (event.key === "ArrowLeft") browse(-1);
  if (event.key === "ArrowRight") browse(1);
});

// 示例的时间分支与在线体验的「公共函数.eyc」保持一致。名字仅在页面内使用。
const steps = [...document.querySelectorAll("button[data-step]")];
const nextStep = byId("nextStep");
const greetingForm = byId("greetingForm");

function greet() {
  const name = byId("nameInput").value.trim();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "上午好" : hour < 18 ? "下午好" : "晚上好";
  byId("greetingResult").textContent = name ? `${name}，${greeting}！` : "请先输入名字";
}

function showStep(step) {
  for (const button of steps) {
    const selected = button.dataset.step === step;
    button.setAttribute("aria-expanded", String(selected));
    for (const id of button.getAttribute("aria-controls").split(" ")) {
      byId(id).hidden = !selected;
    }
  }
  const nextLabels = { design: "查看窗口代码", event: "试试按钮效果", run: "返回窗口设计" };
  nextStep.querySelector("span").textContent = nextLabels[step];
  if (step === "run") greet();
}

for (const button of steps) {
  button.addEventListener("click", () => showStep(button.dataset.step));
}
nextStep.addEventListener("click", () => {
  const active = steps.findIndex((button) => button.getAttribute("aria-expanded") === "true");
  showStep(steps[(active + 1) % steps.length].dataset.step);
});
byId("designExample").addEventListener("click", () => {
  showStep("event");
  byId("runExample").focus({ preventScroll: true });
});
byId("runExample").addEventListener("click", () => {
  showStep("run");
  byId("nameInput").focus({ preventScroll: true });
});
byId("resetExample").addEventListener("click", () => {
  showStep("design");
  byId("designExample").focus({ preventScroll: true });
});
greetingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  greet();
});
