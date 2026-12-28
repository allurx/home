/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { Group, MathUtils, OrthographicCamera, PCFShadowMap, Scene, Vector2, WebGLRenderer } from "three";
import { createSkyReflection, lightModel } from "./lighting";
import { createClouds } from "./clouds";
import { createModelPass, updateModelSlot } from "./model-pass";
import { createProjectGallery } from "./projects";
import { createGulls } from "./gulls";
import { createHouse } from "./house";
import { createBalloons } from "./balloons";
import { createSceneSurfaces } from "./surface";
import { yieldToBrowser } from "./scheduling";

function createRotationControls(houseButton: HTMLButtonElement, requestFrame: () => void) {
    let angle = 0;
    let targetAngle = 0;
    let dragged = false;
    let drag: { id: number; x: number; y: number; start: number } | undefined;

    function cancelDrag() {
        drag = undefined;
        // 指针抬起时仍可能派发 click，不能把中断的手势当成新的一次点按。
        dragged = true;
    }

    houseButton.addEventListener("pointerdown", (event) => {
        if (houseButton.disabled || !event.isPrimary || event.button !== 0) return;
        houseButton.setPointerCapture(event.pointerId);
        dragged = false;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: angle };
    });
    houseButton.addEventListener("pointermove", (event) => {
        if (event.pointerId !== drag?.id) return;
        // 捕获指针后，切换到强制颜色或打印模式会隐藏按钮，但仍可能收到移动事件。
        const width = houseButton.clientWidth;
        if (!width) {
            cancelDrag();
            return;
        }

        const distance = event.clientX - drag.x;
        if (!dragged) {
            // 浏览器接管纵向滚动前仍可能派发几次带横向偏移的移动事件。
            const vertical = Math.abs(event.clientY - drag.y);
            if (event.pointerType !== "mouse" && vertical >= 5 && vertical >= Math.abs(distance)) {
                cancelDrag();
                return;
            }
            if (Math.abs(distance) < 5) return;
            drag.start = angle;
            dragged = true;
        }
        targetAngle = drag.start + (distance / width) * 2 * Math.PI;
        requestFrame();
    });
    houseButton.addEventListener("lostpointercapture", (event) => {
        if (event.pointerId === drag?.id) drag = undefined;
    });

    function rotate(step: number) {
        targetAngle += step;
        requestFrame();
    }
    houseButton.addEventListener("click", (event) => {
        if (!dragged || event.detail === 0) rotate(Math.PI / 3);
    });
    houseButton.addEventListener("keydown", (event) => {
        // 保留 Ctrl+Home 等浏览器快捷键。
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

        if (event.key === "ArrowLeft") rotate(-Math.PI / 12);
        else if (event.key === "ArrowRight") rotate(Math.PI / 12);
        else if (event.key === "Home") {
            // 连续点击后从当前画面走最短路径回正，不继续执行尚未转完的圈数。
            targetAngle = angle + Math.atan2(-Math.sin(angle), Math.cos(angle));
            requestFrame();
        } else return;
        event.preventDefault();
    });

    function update(elapsedSeconds: number, animate: boolean) {
        angle = animate && !(drag && dragged) ? MathUtils.damp(angle, targetAngle, 9, elapsedSeconds) : targetAngle;
        return angle;
    }
    return { update, cancelDrag };
}

// 画布改尺寸会清空缓冲区。只在即将绘制完整一帧时调整，避免先显示一帧空白。
function createLayer(context: WebGL2RenderingContext) {
    const renderer = new WebGLRenderer({ canvas: context.canvas, context });
    renderer.autoClear = false;
    const canvas = renderer.domElement;
    const size = new Vector2();

    function resize() {
        const { clientWidth: width, clientHeight: height } = canvas;
        // 纵向作品列表比视口高，限制单层像素总量，同时保留窄屏的精细度。
        const ratio = Math.min(devicePixelRatio, 2, 2048 / Math.sqrt(width * height), 4096 / Math.max(width, height));
        if (size.x === width && size.y === height && renderer.getPixelRatio() === ratio) return false;
        size.set(width, height);
        renderer.setDrawingBufferSize(width, height, ratio);
        return true;
    }
    return { canvas, renderer, resize };
}

export async function createScene(
    skyContext: WebGL2RenderingContext,
    modelContext: WebGL2RenderingContext,
    houseButton: HTMLButtonElement
) {
    const sky = createLayer(skyContext);
    const models = createLayer(modelContext);
    const { renderer } = models;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;

    // 材质加载回调可能晚于模型初始化失败，观察器启用前不提交帧。
    let visible = false;
    let frame = 0;

    const scene = new Scene();
    const camera = new OrthographicCamera(-4.6, 4.6, 4.18, -4.18, 0.1, 35);
    camera.position.set(5, 1.5, 13);
    camera.lookAt(0, 0, 0);

    const clouds = createClouds(sky.renderer, requestFrame);
    const surfaces = createSceneSurfaces(requestFrame);
    // 先让浏览器发出图片请求，网络传输和接下来的几何构建可以并行。
    await yieldToBrowser();
    const reflection = renderer.extensions.has("EXT_color_buffer_float") ? createSkyReflection() : null;
    const gaze = new Vector2();
    const pointer = new Vector2();

    const flight = new Group();
    const house = createHouse(surfaces);
    await yieldToBrowser();
    const balloons = createBalloons(house.anchor);
    flight.add(house.group, balloons.group);
    const gulls = createGulls(camera);
    scene.add(flight, gulls.group);
    const lightHouse = lightModel(scene, reflection, true);

    await yieldToBrowser();
    const prepareHouse = createModelPass(renderer, camera);
    const renderHouse = prepareHouse(scene);
    const gallery = await createProjectGallery(renderer, reflection, surfaces);

    let animationEnabled = false;
    let previousFrameTime = 0;
    let time = 0;
    let night = 0;
    let targetNight = 0;
    const rotation = createRotationControls(houseButton, requestFrame);

    // 只有自动动画和直接操作需要新帧，离屏后不累计时间差。
    function requestFrame() {
        if (!visible || frame || skyContext.isContextLost() || modelContext.isContextLost()) return;
        frame = requestAnimationFrame(draw);
    }

    function draw(now: number) {
        frame = 0;
        const height = sky.canvas.clientHeight;
        if (!height || !models.canvas.clientHeight) return;
        if (sky.resize()) clouds.resize(sky.canvas.clientWidth, height);
        models.resize();

        const elapsedSeconds = Math.min((now - previousFrameTime) / 1000, 0.05);
        previousFrameTime = now;
        if (animationEnabled) time += elapsedSeconds;

        // 阻尼渐变只会逼近终点。差值小于千分之一时结束混合，让天空停止计算另一套光照。
        night = animationEnabled ? MathUtils.damp(night, targetNight, 6, elapsedSeconds) : targetNight;
        if (Math.abs(night - targetNight) < 0.001) night = targetNight;

        if (animationEnabled) gaze.lerp(pointer, 1 - Math.exp(-elapsedSeconds * 0.603));
        clouds.drawBackground(time, night, gaze);

        // 首次加载或上下文恢复时，手动清屏早于 Three.js 同步透明背景。黑底会在暂停时一直遮住天空。
        renderer.setClearAlpha(0);
        renderer.clear();

        // 让浏览器随文档滚动模型层，文字和模型不必等下一帧才能重新对齐。
        const box = updateModelSlot(houseButton, height);
        if (box) {
            camera.right = (camera.top * box.width) / box.height;
            camera.left = -camera.right;
            camera.updateProjectionMatrix();

            flight.position.y = Math.sin(time * 1.05) * 0.065;
            flight.rotation.y = rotation.update(elapsedSeconds, animationEnabled);
            flight.rotation.z = 0.085 + Math.sin(time * 0.77) * 0.024;
            flight.rotation.x = -0.021 + Math.sin(time * 0.61) * 0.013;
            lightHouse(night);
            house.update(time, night);
            balloons.update(time, night);
            gulls.update(time, night);
            renderHouse(box);
            clouds.drawForeground(renderer, box);
        }
        gallery.draw(time, night, elapsedSeconds, animationEnabled, height);
        if (document.documentElement.dataset["scene"] !== "ready") {
            document.documentElement.dataset["scene"] = "ready";
            houseButton.disabled = false;
        }
        if (animationEnabled) requestFrame();
    }

    const resizeObserver = new ResizeObserver(requestFrame);
    resizeObserver.observe(houseButton);
    window.addEventListener("scroll", requestFrame);

    const visibilityObserver = new IntersectionObserver((entries) => {
        visible = entries.at(-1)?.isIntersecting ?? false;
        if (!visible) rotation.cancelDrag();
        requestFrame();
    });
    visibilityObserver.observe(sky.canvas);
    for (const { canvas } of [sky, models]) {
        resizeObserver.observe(canvas);
        canvas.addEventListener("webglcontextlost", () => {
            document.documentElement.removeAttribute("data-scene");
            houseButton.disabled = true;
            rotation.cancelDrag();
            cancelAnimationFrame(frame);
            frame = 0;
        });
        canvas.addEventListener("webglcontextrestored", requestFrame);
    }

    document.addEventListener("pointermove", (event) => {
        if (!animationEnabled || event.pointerType !== "mouse") return;
        pointer.set(event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5);
    });
    document.addEventListener("pointerleave", () => {
        pointer.set(0, 0);
    });

    function update(dark: boolean, animate: boolean) {
        targetNight = Number(dark);
        if (!previousFrameTime) night = targetNight;
        animationEnabled = animate;
        requestFrame();
    }
    return { update };
}
