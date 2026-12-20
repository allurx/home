/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import type { createScene } from "./scene";

const root = document.documentElement;
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const launchButton = document.querySelector<HTMLButtonElement>(".launch");
const motionButton = document.querySelector<HTMLButtonElement>(".motion-toggle");
let scene: Awaited<ReturnType<typeof createScene>> | undefined;
let paused = false;

function syncScene() {
    const theme = root.dataset["theme"];
    const dark = theme === "dark" || (!theme && darkScheme.matches);
    scene?.update(dark, root.hasAttribute("data-motion"));
}

// 保留封面拖动和触屏长按链接，从作品文字起拖时优先让鼠标选字。
for (const link of document.querySelectorAll<HTMLAnchorElement>(".project-card")) {
    link.addEventListener("pointerdown", (event) => {
        const text = event.target instanceof Element && event.target.closest("h3, p");
        link.draggable = event.pointerType !== "mouse" || !text;
    });
    link.addEventListener("click", (event) => {
        // 浏览器结束拖选时仍会派发 click。键盘激活和普通点击继续使用链接的默认行为。
        if (event.detail === 0 || link.draggable) return;
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed && link.contains(selection.anchorNode)) {
            event.preventDefault();
        }
    });
}

// 首次绘制由 theme.js 恢复；原生单选表达用户选择的偏好。
const appearanceButton = document.querySelector<HTMLButtonElement>(".appearance");
const preferences = appearanceButton?.popoverTargetElement;
const switcher = document.querySelector<HTMLFieldSetElement>(".theme-switcher");
const themeStatus = document.querySelector<HTMLElement>("#theme-status");
if (switcher && appearanceButton && preferences instanceof HTMLElement) {
    for (const option of switcher.querySelectorAll("input")) {
        option.checked = option.value === (root.dataset["theme"] ?? "system");
    }
    switcher.addEventListener("change", (event) => {
        if (!(event.target instanceof HTMLInputElement)) return;
        const theme = event.target.value;
        if (theme !== "system" && theme !== "light" && theme !== "dark") return;

        if (theme === "system") delete root.dataset["theme"];
        else root.dataset["theme"] = theme;
        syncScene();

        try {
            if (theme === "system") localStorage.removeItem("home-theme");
            else localStorage.setItem("home-theme", theme);
        } catch {
            // 浏览器禁止站点存储时，本次页面内的主题切换仍然可用。
        }
        const label = event.target.labels?.[0]?.textContent.trim();
        if (themeStatus && label) themeStatus.textContent = `外观已切换为${label}`;
    });

    // 原生弹层不会随 Tab 自动收起，窄屏上会挡住下一个获得焦点的按钮。
    document.addEventListener("focusin", ({ target }) => {
        if (target === appearanceButton || !(target instanceof Node) || preferences.contains(target)) return;
        if (preferences.matches(":popover-open")) preferences.hidePopover();
    });
    appearanceButton.hidden = false;
}

// 整页共用一个动画开关，直接拖动和键盘旋转在静止模式下仍然可用。
function updateMotion() {
    const playing = !paused && !reducedMotion.matches;
    root.toggleAttribute("data-motion", playing);
    if (motionButton) {
        motionButton.hidden = reducedMotion.matches;
        const label = motionButton.querySelector("span");
        if (label) label.textContent = playing ? "暂停动画" : "播放动画";
        motionButton.querySelector("use")?.setAttribute("href", playing ? "/icons/ui.svg#pause" : "/icons/ui.svg#play");
    }
    if (launchButton) {
        launchButton.disabled = !playing;
        if (!playing) launchButton.classList.remove("flying");
    }
    syncScene();
}

motionButton?.addEventListener("click", () => {
    paused = !paused;
    updateMotion();
});
reducedMotion.addEventListener("change", updateMotion);
updateMotion();

if (launchButton) {
    launchButton.addEventListener("click", () => {
        launchButton.classList.add("flying");
    });
    const finishFlight = () => {
        launchButton.classList.remove("flying");
    };
    launchButton.addEventListener("animationend", finishFlight);
    launchButton.addEventListener("animationcancel", finishFlight);
}

// 先启用导航和主题。无法创建 WebGL 2 上下文时，保留 CSS 天空和静态封面。
async function loadScene(houseButton: HTMLButtonElement) {
    // 两层最终都只合成平面，模型的深度和多重采样由离屏渲染目标提供。
    const getContext = (selector: string) =>
        document.querySelector<HTMLCanvasElement>(selector)?.getContext("webgl2", { alpha: true, depth: false });
    const skyContext = getContext(".world");
    const modelContext = skyContext && getContext(".models");
    if (!skyContext || !modelContext) return;

    // 快速加载时不闪现提示，首帧无需等待计时器。
    const loading = setTimeout(() => {
        root.dataset["scene"] = "loading";
    }, 600);

    // 脚本下载时 Three.js 还未接管上下文。允许浏览器恢复，等待期间只显示静态封面。
    const contexts = [skyContext, modelContext];
    function onContextLost(event: Event) {
        event.preventDefault();
        clearTimeout(loading);
        root.removeAttribute("data-scene");
    }
    for (const { canvas } of contexts) canvas.addEventListener("webglcontextlost", onContextLost);

    try {
        const { createScene } = await import("./scene");
        // 构造渲染器需要读取上下文属性。两层画布的恢复顺序不固定。
        for (;;) {
            const lost = contexts.find((context) => context.isContextLost());
            if (!lost) break;
            await new Promise<Event>((resolve) => {
                lost.canvas.addEventListener("webglcontextrestored", resolve, { once: true });
            });
        }

        scene = await createScene(skyContext, modelContext, houseButton);
        darkScheme.addEventListener("change", syncScene);
        syncScene();
    } catch (error) {
        root.removeAttribute("data-scene");
        console.error("云海场景未能加载", error);
    } finally {
        clearTimeout(loading);
        for (const { canvas } of contexts) canvas.removeEventListener("webglcontextlost", onContextLost);
    }
}

const houseButton = document.querySelector<HTMLButtonElement>(".flying-house");
if (houseButton) {
    // Firefox 普通刷新时可能恢复上次的按钮状态，本页首帧绘制前还不能旋转。
    houseButton.disabled = true;

    // 强制颜色和打印样式隐藏整个场景，首次显示时再下载脚本和贴图。
    const hidden = matchMedia("print, (forced-colors: active)");
    if (hidden.matches) hidden.addEventListener("change", () => void loadScene(houseButton), { once: true });
    else void loadScene(houseButton);
}
