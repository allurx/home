/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BufferGeometry,
    Float32BufferAttribute,
    Group,
    MathUtils,
    OrthographicCamera,
    PCFShadowMap,
    PointLight,
    Points,
    Scene,
    ShaderMaterial,
    Vector2,
    WebGLRenderer,
} from "three";
import { createSkyReflection, lightModel } from "./lighting";
import { createClouds } from "./clouds";
import { createModelPass } from "./model-pass";
import { createProjectGallery } from "./projects";
import { createWindmill } from "./windmill";
import { createGarden } from "./garden";
import { createTerrain } from "./terrain";
import { createIslandSurfaces } from "./surface";
import { yieldToBrowser } from "./scheduling";

// 让萤火虫在花丛和树冠之间飞舞。深度测试让屋顶和树木自然遮住背后的光点。
function createFireflies() {
    const positions: number[] = [];
    for (let i = 0; i < 58; i++) {
        const angle = i * 2.4;
        const r = 2.8 + 0.72 * Math.sin(i * 17);
        positions.push(Math.cos(angle) * r, 1.35 + Math.sin(i * 7), Math.sin(angle) * r);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));

    const uniforms = { time: { value: 0 }, size: { value: 0 }, night: { value: 0 } };
    const material = new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
            uniform float time, size;
            varying float pulse;
            void main() {
                float phase = position.x * 8.0 + position.z;
                vec3 p = position + vec3(0.32 * sin(phase + 0.6 * time),
                                         0.24 * cos(phase + time), 0.19 * sin(phase + time));
                gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                pulse = 0.5 + 0.5 * sin(phase + 1.7 * time);
                gl_PointSize = size * (0.43 + 0.57 * pulse);
            }`,
        fragmentShader: `
            uniform float night;
            varying float pulse;
            void main() {
                float r = length(gl_PointCoord - 0.5) * 2.0;
                float halo = pow(max(0.0, 1.0 - r), 3.0);
                float spark = 1.0 - smoothstep(0.06, 0.21, r);
                gl_FragColor = vec4(1.0, 0.85 + 0.15 * spark, 0.3 + 0.46 * spark,
                    night * pulse * min(spark + halo * 0.7, 1.0));
            }`,
    });
    const swarm = new Points(geometry, material);
    function update(time: number, night: number, height: number) {
        swarm.visible = night > 0.01;
        uniforms.time.value = time;
        uniforms.night.value = night;
        uniforms.size.value = height * 0.042;
    }
    return { swarm, update };
}

function createRotationControls(islandButton: HTMLButtonElement, requestFrame: () => void) {
    let angle = 0;
    let targetAngle = 0;
    let dragged = false;
    let drag: { id: number; x: number; y: number; start: number } | undefined;

    islandButton.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        islandButton.setPointerCapture(event.pointerId);
        dragged = false;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: angle };
    });
    islandButton.addEventListener("pointermove", (event) => {
        if (event.pointerId !== drag?.id) return;
        const distance = event.clientX - drag.x;
        if (!dragged) {
            // 浏览器接管纵向滚动前仍可能派发几次带横向偏移的移动事件。
            const vertical = Math.abs(event.clientY - drag.y);
            if (event.pointerType !== "mouse" && vertical >= 5 && vertical >= Math.abs(distance)) {
                drag = undefined;
                return;
            }
            if (Math.abs(distance) < 5) return;
            drag.start = angle;
            dragged = true;
        }
        targetAngle = drag.start + (distance / islandButton.clientWidth) * 2 * Math.PI;
        requestFrame();
    });
    islandButton.addEventListener("lostpointercapture", (event) => {
        if (event.pointerId === drag?.id) drag = undefined;
    });

    function rotate(step: number) {
        targetAngle += step;
        requestFrame();
    }
    islandButton.addEventListener("click", (event) => {
        if (!dragged || event.detail === 0) rotate(Math.PI / 3);
    });
    islandButton.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") rotate(-Math.PI / 12);
        else if (event.key === "ArrowRight") rotate(Math.PI / 12);
        else if (event.key === "Home") {
            // 连续点击后从当前画面走最短路径回正，不继续执行尚未转完的圈数。
            targetAngle = angle + Math.atan2(-Math.sin(angle), Math.cos(angle));
            requestFrame();
        } else return;
        event.preventDefault();
    });

    return (elapsedSeconds: number, animate: boolean) => {
        angle = animate && !(drag && dragged) ? MathUtils.damp(angle, targetAngle, 9, elapsedSeconds) : targetAngle;
        return angle;
    };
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
    islandButton: HTMLButtonElement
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
    const camera = new OrthographicCamera(-4.6, 4.6, 4, -4, 0.1, 35);
    camera.position.set(5, 5.6, 13);
    camera.lookAt(0, 0.4, 0);

    const clouds = createClouds(sky.renderer, requestFrame);
    const surfaces = createIslandSurfaces(requestFrame);
    // 先让浏览器发出图片请求，网络传输和接下来的几何构建可以并行。
    await yieldToBrowser();
    const reflection = renderer.extensions.has("EXT_color_buffer_float") ? createSkyReflection() : null;
    const gaze = new Vector2();
    const pointer = new Vector2();

    const island = new Group();
    const terrain = createTerrain(surfaces);
    const garden = createGarden(surfaces);
    await yieldToBrowser();

    const windmill = createWindmill(surfaces);
    island.add(terrain.group, garden.group, windmill.group);
    scene.add(island);
    const lightIsland = lightModel(scene, reflection, true);
    const porch = new PointLight(0xffa34b, 0, 3.6);
    porch.position.set(-0.52, 0.85, 0.91);
    const lantern = new PointLight(0xffce7a, 0, 2.1);
    lantern.position.set(1.14, 0.87, 0.61);
    const fireflies = createFireflies();
    island.add(porch, lantern, fireflies.swarm);

    await yieldToBrowser();
    const renderIsland = createModelPass(renderer, scene, camera);
    const gallery = await createProjectGallery(renderer, reflection, surfaces);

    let animationEnabled = false;
    let previousFrameTime = 0;
    let time = 0;
    let night = 0;
    let targetNight = 0;
    const updateRotation = createRotationControls(islandButton, requestFrame);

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
        night = animationEnabled ? MathUtils.damp(night, targetNight, 6, elapsedSeconds) : targetNight;

        if (animationEnabled) gaze.lerp(pointer, 1 - Math.exp(-elapsedSeconds * 0.603));
        clouds.drawBackground(time, night, gaze);

        // 让浏览器随文档滚动模型层，文字和模型不必等下一帧才能重新对齐。
        renderer.clear();
        const box = islandButton.getBoundingClientRect();
        if (box.width && box.height && box.bottom > 0 && box.top < height) {
            const halfHeight = Math.max(4.04, (3.96 * box.height) / box.width);
            camera.top = halfHeight;
            camera.bottom = -halfHeight;
            camera.right = (halfHeight * box.width) / box.height;
            camera.left = -camera.right;
            camera.updateProjectionMatrix();

            island.position.y = Math.sin(time * 1.1) * 0.065;
            island.rotation.y = updateRotation(elapsedSeconds, animationEnabled);
            lightIsland(night);
            porch.intensity = night * 2.95;
            lantern.intensity = night * 0.52;
            fireflies.update(time, night, box.height * renderer.getPixelRatio());
            windmill.update(time, night);
            garden.update(time);
            terrain.update(time, night);

            renderIsland(box);
            clouds.drawForeground(renderer, box);
        }
        gallery.draw(time, night, elapsedSeconds, animationEnabled, height);
        if (islandButton.disabled) {
            islandButton.disabled = false;
            document.documentElement.dataset["scene"] = "ready";
        }
        if (animationEnabled) requestFrame();
    }

    const resizeObserver = new ResizeObserver(requestFrame);
    resizeObserver.observe(islandButton);
    window.addEventListener("scroll", requestFrame);

    const visibilityObserver = new IntersectionObserver((entries) => {
        visible = entries.at(-1)?.isIntersecting ?? false;
        requestFrame();
    });
    visibilityObserver.observe(sky.canvas);
    for (const { canvas } of [sky, models]) {
        resizeObserver.observe(canvas);
        canvas.addEventListener("webglcontextlost", () => {
            document.documentElement.removeAttribute("data-scene");
            islandButton.disabled = true;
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
