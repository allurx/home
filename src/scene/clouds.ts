/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    InstancedBufferGeometry,
    Mesh,
    PerspectiveCamera,
    PlaneGeometry,
    ShaderMaterial,
    TextureLoader,
    Vector2,
    Vector4,
} from "three";
import type { WebGLRenderer } from "three";
import { createSky } from "./sky";

const viewDistance = 3000;
const foregroundDistance = 170;
const loopLength = 8000;

// 只绘制视锥内的云层，始终从远到近混合。
// 由世界位置决定每朵云的形状，跨过整数深度时不需要重排顶点或重建场景。
const vertexShader = `
    uniform float travel;
    uniform vec2 cameraOffset;
    uniform float layerCount;
    uniform bool front;
    uniform vec4 house;
    varying vec2 cloudUV;
    varying float side, haze, opacity, lower;
    varying vec2 screen;
    varying vec2 fromBase;

    uint seed;
    float randomUnit() {
        seed = seed * 747796405u + 2891336453u;
        uint n = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u;
        return float((n >> 22u) ^ n) / 4294967296.0;
    }

    void main() {
        float layer = layerCount - float(gl_InstanceID);
        float depth = layer - fract(travel);
        float index = mod(layer + floor(travel), LOOP_LENGTH);
        seed = uint(index);
        float x = randomUnit() * 1000.0 - 500.0;
        float y = -12.0 - randomUnit() * randomUnit() * 180.0;
        float a = (randomUnit() - 0.5) * 0.29;
        float width = 64.0 * (0.6 + 1.2 * randomUnit() * randomUnit());

        // 四种积云保持云顶朝上，镜像时同步交换左右入射光。
        vec2 tile = floor(vec2(randomUnit(), randomUnit()) * 2.0);
        side = randomUnit() > 0.5 ? 1.0 : -1.0;
        cloudUV = (tile + vec2(0.5 + side * position.x, uv.y)) * 0.5;

        // 航线内取整数个周期，循环时云隙的位置保持连续。
        lower = smoothstep(27.0, 66.0, -y);
        float phase = index * (6.2831853 * 23.0 / LOOP_LENGTH) + x * 0.017;
        float opening = smoothstep(0.14, 1.0, cos(phase));
        y -= 68.0 * lower + 11.0 * opening;

        // 低处用更大、更透的云团连成一片，近处的云顶随风轻轻偏转。
        width *= 1.0 + 0.85 * lower;
        float thickness = 0.49 + 0.30 * randomUnit();
        vec2 shape = position.xy * vec2(1.0, thickness);
        shape.x += 0.046 * sin(phase - depth * 0.011) * position.y;
        vec2 corner = mat2(cos(a),sin(a),-sin(a),cos(a)) * shape;
        vec2 p = vec2(x,y) + width * corner - cameraOffset;
        gl_Position = projectionMatrix * vec4(p, -depth, 1.0);
        screen = gl_Position.xy / gl_Position.w * 0.5 + 0.5;

        // 在近云放大至铺满画面前淡出，云海的远端逐渐融入天际。
        float projected = width * projectionMatrix[1][1] / (2.0 * depth);
        opacity = (1.0 - smoothstep(1.2, 3.3, projected)) * smoothstep(10.0, 54.0, depth)
            * (1.0 - smoothstep(0.78 * VIEW_DISTANCE, VIEW_DISTANCE, depth));
        opacity *= mix(0.96 - 0.78 * opening, 0.067, lower);
        haze = 1.0 - exp(-0.00117 * max(0.0, depth - 85.0));

        // 保留整片天空的光照坐标，只把前景云投影到飞屋所在的视口。
        if (front) {
            opacity *= 1.0 - smoothstep(50.0, FOREGROUND_DISTANCE, depth);
            fromBase = (screen - house.xy) / house.zw;
            gl_Position.xy = (2.0 * fromBase - vec2(0.0, 1.0)) * gl_Position.w;
        }
    }
`;

const fragmentShader = `
    uniform sampler2D cloud;
    uniform vec2 lightPosition;
    uniform float night;
    uniform bool front;
    varying vec2 cloudUV;
    varying float side, haze, opacity, lower;
    varying vec2 screen;
    varying vec2 fromBase;
    void main() {
        vec4 texel = texture2D(cloud, cloudUV);
        // 图集中约一半区域完全透明，重叠时跳过这些像素的光照和混合。
        if (texel.a == 0.0) discard;

        // 图集的 R、G、B 分别是右上、左上和正上方的体积透光量，A 是视线上的不透明度。
        float direction = smoothstep(-0.34, 0.34, side * (lightPosition.x - screen.x));
        float direct = mix(texel.g, texel.r, direction);
        float lit = sqrt(0.76 * direct + 0.24 * texel.b);
        float crest = smoothstep(0.55, 0.9, lit);
        float towardsLight = 1.0 - smoothstep(0.03, 0.65, abs(screen.x - lightPosition.x));
        vec3 daylight = mix(vec3(0.47,0.614,0.78), vec3(1.1,1.079,1.046), lit);
        daylight += crest * vec3(0.097,0.037,-0.048) * towardsLight;
        daylight = mix(daylight, vec3(0.67,0.835,0.975), haze);

        vec3 moonlight = mix(vec3(0.061,0.097,0.238), vec3(0.365,0.44,0.708), lit);
        moonlight += crest * mix(vec3(0.16,0.11,0.12), vec3(0.46,0.39,0.27), towardsLight);
        moonlight = mix(moonlight, vec3(0.45,0.391,0.685), haze);

        vec3 color = mix(daylight, moonlight, night);
        color *= 1.0 - lower * mix(vec3(0.18,0.115,0.05), vec3(0.56,0.53,0.42), night);

        // 掠过镜头的近云不能遮住高空的日月和右上角控件。
        float altitude = 1.0 - smoothstep(0.51, 0.87, screen.y);
        float alpha = texel.a * opacity * altitude * altitude;
        if(front) {
            // 近云只掠过房屋底部，屋底越过屏顶时前景完全移出画面。
            alpha *= (1.0-smoothstep(0.28,0.5,abs(fromBase.x)))
                * smoothstep(0.0,0.035,fromBase.y) * 0.6 * (1.0-smoothstep(0.035,0.13,fromBase.y));
        }
        gl_FragColor = vec4(color, alpha);
    }
`;

export function createClouds(renderer: WebGLRenderer, requestFrame: () => void) {
    const plane = new PlaneGeometry();
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.attributes = plane.attributes;

    const camera = new PerspectiveCamera(30, 1, 1, viewDistance);
    const size = new Vector2();
    const atmosphere = createSky();
    const texture = new TextureLoader().load("/illustrations/cumulus.webp", () => {
        layer.visible = true;
        // 云纹理晚于模型抵达时，先保留静态天空，避免中途出现一片空白。
        renderer.domElement.setAttribute("data-clouds", "");
        requestFrame();
    });
    const uniforms = {
        cloud: { value: texture },
        lightPosition: { value: atmosphere.lightPosition },
        layerCount: { value: viewDistance },
        travel: { value: 0 },
        cameraOffset: { value: new Vector2() },
        night: { value: 0 },
        front: { value: false },
        house: { value: new Vector4() },
    };
    const layer = new Mesh(
        geometry,
        new ShaderMaterial({
            uniforms,
            defines: {
                LOOP_LENGTH: loopLength.toFixed(1),
                VIEW_DISTANCE: viewDistance.toFixed(1),
                FOREGROUND_DISTANCE: foregroundDistance.toFixed(1),
            },
            vertexShader,
            fragmentShader,
            transparent: true,
            depthTest: false,
            depthWrite: false,
        })
    );
    layer.visible = false;
    layer.frustumCulled = false;

    // 固定背景可以沿用上一帧的画面，但调整缓冲区大小和恢复上下文都会清空画布。
    let lastBackgroundTime: number | undefined;
    renderer.domElement.addEventListener("webglcontextrestored", () => {
        lastBackgroundTime = undefined;
    });

    function resize(width: number, height: number) {
        lastBackgroundTime = undefined;
        // Three.js 对缓冲区尺寸向下取整，对视口四舍五入。按实际像素设置视口，避免多出一行或一列。
        const ratio = renderer.getPixelRatio();
        renderer.setViewport(0, 0, renderer.domElement.width / ratio, renderer.domElement.height / ratio);

        size.set(width, height);
        atmosphere.resize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
    }

    function render(target: WebGLRenderer, front: boolean) {
        geometry.instanceCount = front ? foregroundDistance : viewDistance;
        uniforms.layerCount.value = geometry.instanceCount;
        uniforms.front.value = front;
        target.render(layer, camera);
    }

    function drawBackground(time: number, night: number, gaze: Vector2) {
        // 纹理就绪前页面显示静态天空，加载成功会主动请求一帧。
        if (!layer.visible) return;

        // 暂停后，滚动和旋转飞屋仍需重绘前景云，固定的天空只在输入变化时重绘。
        const x = gaze.x * Math.min(260, size.x * 0.22);
        const y = -gaze.y * Math.min(20, size.y * 0.06);
        const offset = uniforms.cameraOffset.value;
        if (time === lastBackgroundTime && night === uniforms.night.value && x === offset.x && y === offset.y) return;

        uniforms.travel.value = (time * 30) % loopLength;
        offset.set(x, y);
        uniforms.night.value = night;
        renderer.clear();
        atmosphere.update(time, night);
        renderer.render(atmosphere.sky, camera);
        render(renderer, false);
        lastBackgroundTime = time;
    }

    function drawForeground(models: WebGLRenderer, house: DOMRect) {
        if (!layer.visible) return;

        // 紧接飞屋合成，沿用它的视口。模型画布随正文滚动，高度可能小于天空。
        uniforms.house.value.set(
            (house.left + house.width / 2) / size.x,
            1 - house.bottom / size.y,
            house.width / size.x,
            house.height / size.y
        );
        render(models, true);
    }
    return { resize, drawBackground, drawForeground };
}
