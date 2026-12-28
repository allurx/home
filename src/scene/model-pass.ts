/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { DepthTexture, HalfFloatType, Mesh, PlaneGeometry, ShaderMaterial, Vector2, WebGLRenderTarget } from "three";
import type { OrthographicCamera, Scene, WebGLRenderer } from "three";

// 模型层每帧都会清空。离屏位置保留封面，快速滚回时不用等待下一帧。
export function updateModelSlot(slot: HTMLElement, viewportHeight: number) {
    const box = slot.getBoundingClientRect();
    const visible = box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < viewportHeight;
    slot.toggleAttribute("data-rendered", visible);
    return visible ? box : undefined;
}

// 只在模型占据的区域采样深度，避免把背景云层或其他作品误判成遮挡物。
export function createModelPass(renderer: WebGLRenderer, camera: OrthographicCamera) {
    // 保留灯光和反射中超过白点的亮度。部分移动 GPU 不支持浮点多重采样。
    const gl = renderer.getContext();
    const hdr = gl instanceof WebGL2RenderingContext && renderer.extensions.has("EXT_color_buffer_float");
    const target = new WebGLRenderTarget(1, 1, {
        depthTexture: new DepthTexture(1, 1),
        samples: hdr ? 0 : 4,
        ...(hdr && { type: HalfFloatType }),
    });

    // 分段建模时上下文可能已经丢失。恢复后按浮点格式的实际支持情况选择采样数。
    if (hdr) {
        const updateSamples = () => {
            const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null;
            target.samples = Math.min(4, samples?.[0] ?? 0);
        };
        if (!gl.isContextLost()) updateSamples();
        renderer.domElement.addEventListener("webglcontextrestored", updateSamples);
    }

    // 恢复后 Three.js 会重建上下文。先解除旧缓冲区的关联，避免下次调整大小时跨上下文释放。
    renderer.domElement.addEventListener("webglcontextlost", () => {
        target.dispose();
    });

    const uniforms = {
        image: { value: target.texture },
        depthMap: { value: target.depthTexture },
        pixel: { value: new Vector2() },
        depthRange: { value: 0 },
        pixelsPerUnit: { value: 0 },
    };
    const composite = new Mesh(
        new PlaneGeometry(2, 2),
        new ShaderMaterial({
            defines: { HDR_MODEL: hdr },
            uniforms,
            transparent: true,
            depthWrite: false,
            depthTest: false,
            vertexShader: `
            varying vec2 screen;
            void main() {
                screen = uv;
                gl_Position = vec4(position.xy,0.0,1.0);
            }`,
            fragmentShader: `
            uniform sampler2D image, depthMap;
            uniform vec2 pixel;
            uniform float depthRange, pixelsPerUnit;
            varying vec2 screen;

            float horizon(vec2 uv, float depth, float radius) {
                float dz = (depth - texture2D(depthMap,uv).r) * depthRange;
                return dz * inversesqrt(dz*dz + radius*radius)
                    * (1.0-smoothstep(0.17,0.55,abs(dz)));
            }

            // 只让超出显示白点的光源向相邻表面散射，避免白墙、纸张泛白。
            vec3 glow(vec2 uv) {
                vec3 excess = max(texture2D(image, uv).rgb - 1.0, 0.0);
                return excess / (1.0 + 0.32 * excess);
            }

            void main() {
                vec4 color = texture2D(image,screen);
                if (color.a < 0.001) discard;
                float depth = texture2D(depthMap,screen).r;
                float occlusion = 0.0;
                vec3 radiance = vec3(0.0);
                if(depth < 1.0) {
                    // 正交投影的深度与距离线性相关。成对采样，让倾斜平面的两侧坡度相消。
                    vec2 axis = vec2(1.0,0.0);
                    for(int i=0; i<12; i++) {
                        float r = 0.025 + float(i) * 0.012;
                        vec2 stepUV = axis * r * pixelsPerUnit * pixel;
                        float slope = horizon(screen+stepUV,depth,r) + horizon(screen-stepUV,depth,r);
                        occlusion += max(0.0,slope-0.09);
                        #ifdef HDR_MODEL
                            radiance += (glow(screen+stepUV) + glow(screen-stepUV)) * (0.04 - 0.16*r);
                        #endif
                        axis = mat2(0.36236,0.93204,-0.93204,0.36236)*axis;
                    }
                }
                vec3 surface = color.rgb / color.a;
                surface *= exp(-occlusion * vec3(0.129,0.117,0.099));
                #ifdef HDR_MODEL
                    surface += radiance;
                    vec3 excess = max(surface - 0.64, 0.0);
                    surface = min(surface, 0.64) + 0.36 * (1.0 - exp(-excess / 0.36));
                #endif
                gl_FragColor = vec4(surface,color.a);
                #include <colorspace_fragment>
            }`,
        })
    );
    composite.frustumCulled = false;

    return (scene: Scene) => {
        // 模型先在线性空间渲染，预编译时也要选择同一输出空间。
        if (!gl.isContextLost()) {
            renderer.setRenderTarget(target);
            try {
                renderer.compile(scene, camera);
            } finally {
                renderer.setRenderTarget(null);
            }
        }

        return (box: DOMRect) => {
            const scale = renderer.getPixelRatio();
            // CSS 网格分配小数像素，临界尺寸相邻两列可能相差一个像素。
            const width = Math.round(box.width * scale);
            const height = Math.round(box.height * scale);
            if (Math.abs(target.width - width) > 1 || Math.abs(target.height - height) > 1)
                target.setSize(width, height);
            uniforms.pixel.value.set(1 / target.width, 1 / target.height);
            uniforms.depthRange.value = camera.far - camera.near;
            uniforms.pixelsPerUnit.value = (target.height * camera.zoom) / (camera.top - camera.bottom);

            renderer.setRenderTarget(target);
            renderer.clear();
            renderer.render(scene, camera);
            renderer.setRenderTarget(null);
            const layer = renderer.domElement.getBoundingClientRect();
            renderer.setViewport(box.left - layer.left, layer.bottom - box.bottom, box.width, box.height);
            renderer.render(composite, camera);
        };
    };
}
