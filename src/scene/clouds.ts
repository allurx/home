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
    varying float depth;
    varying vec2 screen;
    varying vec2 fromBase;

    uint seed;
    float randomUnit() {
        seed = seed * 747796405u + 2891336453u;
        uint n = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u;
        return float((n >> 22u) ^ n) / 4294967296.0;
    }

    void main() {
        cloudUV = uv;
        float layer = layerCount - float(gl_InstanceID);
        depth = layer - fract(travel);
        seed = uint(mod(layer + floor(travel), LOOP_LENGTH));
        float x = randomUnit() * 1000.0 - 500.0;
        float y = -15.0 - randomUnit() * randomUnit() * 200.0;
        float a = randomUnit() * 3.141593;
        float width = 64.0 * (0.5 + 1.5 * randomUnit() * randomUnit());
        vec2 corner = mat2(cos(a),sin(a),-sin(a),cos(a)) * position.xy;
        vec2 p = vec2(x,y) + width * corner - cameraOffset;
        gl_Position = projectionMatrix * vec4(p, -depth, 1.0);
        screen = gl_Position.xy / gl_Position.w * 0.5 + 0.5;

        // 保留整片天空的光照坐标，只把前景云投影到飞屋所在的视口。
        if (front) {
            fromBase = (screen - house.xy) / house.zw;
            gl_Position.xy = (2.0 * fromBase - vec2(0.0, 1.0)) * gl_Position.w;
        }
    }
`;

const fragmentShader = `
    uniform sampler2D cloud;
    uniform float night;
    uniform bool front;
    varying vec2 cloudUV;
    varying float depth;
    varying vec2 screen;
    varying vec2 fromBase;
    void main() {
        vec4 texel = texture2D(cloud,cloudUV);
        float fog = smoothstep(-100.0, VIEW_DISTANCE, depth);
        vec3 daylight = mix(texel.rgb, vec3(69.0,132.0,180.0)/255.0, fog);
        // 云底接收散射的蓝光，云顶附近保留暖色亮边。
        float shadow = (1.0-smoothstep(0.52,0.95,texel.r))*(1.-fog);
        daylight *= vec3(1.0) - vec3(0.123,0.066,0.018) * shadow;
        daylight += vec3(0.045,0.023,0.) * smoothstep(0.92,1.,texel.r) * screen.x;
        // 夜间保留纹理的亮度起伏，只给云顶受光的薄边加暖色。
        float lit = smoothstep(0.73, 1.0, texel.r);
        float crest = smoothstep(0.89,1.0,texel.r) * smoothstep(0.08,0.55,screen.y);
        vec3 moonlight = mix(vec3(0.12,0.13,0.31),vec3(0.40,0.41,0.67),lit);
        moonlight = mix(moonlight,vec3(1.0,0.75,0.76),0.57*crest);
        moonlight = mix(moonlight,vec3(0.63,0.47,0.78),fog);
        // 掠过镜头的近云不能遮住高空的日月和右上角控件。
        float altitude = 1.0 - smoothstep(0.51, 0.87, screen.y);
        float alpha = texel.a * pow(gl_FragCoord.z,20.0) * altitude * altitude;
        if(front) {
            // 近云只掠过房屋底部，屋底越过屏顶时前景完全移出画面。
            alpha *= (1.0-smoothstep(50.0,FOREGROUND_DISTANCE,depth))
                * (1.0-smoothstep(0.28,0.5,abs(fromBase.x)))
                * smoothstep(0.0,0.035,fromBase.y) * 0.6 * (1.0-smoothstep(0.035,0.13,fromBase.y));
        }
        gl_FragColor = vec4(mix(daylight,moonlight,night),alpha);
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
    const texture = new TextureLoader().load("/illustrations/cloud.png", () => {
        layer.visible = true;
        // 云纹理晚于模型抵达时，先保留静态天空，避免中途出现一片空白。
        renderer.domElement.setAttribute("data-clouds", "");
        requestFrame();
    });
    const uniforms = {
        cloud: { value: texture },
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

    function resize(width: number, height: number) {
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

        uniforms.travel.value = (time * 30) % loopLength;
        uniforms.cameraOffset.value.set(gaze.x * Math.min(260, size.x * 0.22), -gaze.y * Math.min(38, size.y * 0.06));
        uniforms.night.value = night;
        renderer.clear();
        atmosphere.update(time, night);
        renderer.render(atmosphere.sky, camera);
        render(renderer, false);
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
