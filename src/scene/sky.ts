/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from "three";

// 天空固定在视口中。日月保持圆形，星点随窗口扩展，不拉伸。
export function createSky() {
    const uniforms = {
        resolution: { value: new Vector2() },
        time: { value: 0 },
        night: { value: 0 },
        lightPosition: { value: new Vector2() },
    };
    const material = new ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: `
            varying vec2 screen;
            void main() {
                screen = uv;
                gl_Position = vec4(position.xy,0.0,1.0);
            }`,
        fragmentShader: `
            varying vec2 screen;
            uniform vec2 resolution, lightPosition;
            uniform float time, night;

            vec3 randomValues(vec2 cell) {
                vec3 p = fract(cell.xyx * vec3(0.1031,0.1030,0.0973));
                p += dot(p,p.yxz+33.33);
                return fract((p.xxy+p.yxx)*p.zyx);
            }

            float noise(vec2 p) {
                vec2 cell = floor(p);
                vec2 f = smoothstep(0.0,1.0,fract(p));
                return mix(mix(randomValues(cell).x, randomValues(cell+vec2(1,0)).x,f.x),
                           mix(randomValues(cell+vec2(0,1)).x, randomValues(cell+1.0).x,f.x), f.y);
            }

            // 不同尺度上独立采样星位、亮度与闪烁相位，少数亮星带有衍射光芒。
            vec3 starlight(vec2 pixel, float spacing, float size) {
                vec2 grid = pixel/spacing;
                vec3 random = randomValues(floor(grid));
                vec2 delta = (fract(grid) - 0.1 - random.xy * 0.8) * spacing;
                float d = length(delta);
                float radius = size * (0.4 + 0.85*random.z);
                float pulse = 0.76 + 0.24 * sin(time*(0.65+random.y) + random.x * 53.0);
                float star = 1.0 - smoothstep(0.0, radius + 0.55, d);
                if(random.z>0.9 && size>1.0) {
                    star += 0.48*exp(-d*0.28);
                    star += 0.35*exp(-2.4*min(abs(delta.x),abs(delta.y))-0.18*d);
                }
                return mix(vec3(0.53,0.8,1.0),vec3(1.0,0.92,0.8),random.x) *
                       star * pulse * smoothstep(0.28,0.96,random.z);
            }

            void main() {
                vec2 pixel = screen*resolution;
                vec2 delta = (screen-lightPosition)*resolution;
                float d = length(delta)/clamp(resolution.x*0.029,17.0,47.0);
                float disk = 1.0-smoothstep(0.97,1.03,d);

                float horizon = abs(screen.y - 0.49);
                vec3 day = vec3(0.);
                vec3 starrySky = vec3(0.016,0.033,0.112);
                if(night<1.0) {
                    day = mix(vec3(77,156,211),vec3(22,73,139),smoothstep(0.45,1.07,screen.y))/255.0;

                    // 高空的薄云被风拉成絮状。
                    vec2 drift = vec2(time * 0.024, 0.);
                    float mist = noise(pixel / 150.0 + drift);
                    vec2 veil = vec2(screen.x * 3., screen.y * 11. + 2.5 * screen.x) + drift;
                    float wisps = noise(veil + mist * 0.63) + 0.38 * noise(3.3 * veil);
                    float haze = smoothstep(0.67,1.32,wisps) * smoothstep(0.27,0.81,screen.y);
                    day = mix(day, vec3(0.92,0.96,1.), 0.14 * haze);

                    // 水汽提亮天际，脚下的云隙透出更深的蓝色。
                    day = mix(day, vec3(0.79,0.895,0.98), 0.57 * (1.0 - smoothstep(0.0,0.20,horizon)));
                    day *= 0.58 + 0.42 * smoothstep(0.0,0.45,screen.y);

                    // 亮白日心与暖色散射分开衰减，外圈随薄雾明暗变化。
                    float glow = exp(-d*0.51) * (0.66 + 0.21*mist);
                    float corona = 1.0 / (1.0 + 2.35*d*d);
                    day += vec3(1.0,0.66,0.22) * glow + vec3(0.70,0.55,0.29) * corona;
                    day = mix(day,vec3(1.0),1.0-smoothstep(0.42,0.95,d));
                }
                if(night>0.0) {
                    starrySky += vec3(0.157,0.112,0.206) * (1.0 - smoothstep(0.0,0.155,horizon));
                    starrySky += vec3(0.145,0.16,0.401)*pow(1.0-screen.y,1.4);

                    // 星光在云线附近消散，避免透过脚下的云隙看见星空。
                    float visibility = smoothstep(0.49,0.59,screen.y);
                    if (visibility > 0.) {
                        vec2 p = pixel / 340.0;
                        float dust = noise(p) + 0.42*noise(3.1*p) + 0.18*noise(8.0*p);
                        float arc = screen.y - 0.48 - 0.36*screen.x + 0.18*dust;
                        float band = exp(-14.0 * abs(arc));
                        vec3 stars = mix(vec3(0.08,0.22,0.35),vec3(0.39,0.12,0.43),noise(p*1.8))*band*dust;
                        stars += starlight(pixel,24.0,0.75) + starlight(pixel+21.0,66.0,1.6);
                        stars += starlight(pixel+39.0,10.0,0.5)*band*0.9;
                        starrySky += stars * visibility;
                    }

                    starrySky += vec3(0.84,0.69,1.0)*(0.42*exp(-0.85*d)+0.12*exp(-0.2*d));
                    if (disk > 0.) {
                        float lunar = noise(delta*0.08) + 0.4*noise(delta*0.28);
                        float edge = 1. - sqrt(max(0.,1. - d*d));
                        vec3 moon = vec3(1.,0.963,0.812) - 0.101*lunar - vec3(0.1,0.11,0.076)*edge;
                        starrySky = mix(starrySky, moon, disk);
                    }
                }
                gl_FragColor = vec4(mix(day,starrySky,night),1.0);
            }`,
    });
    const sky = new Mesh(new PlaneGeometry(2, 2), material);
    sky.frustumCulled = false;

    function resize(width: number, height: number) {
        uniforms.resolution.value.set(width, height);
        // 窄屏介绍居中时，把日月放在纸飞机的另一侧。
        const stacked = matchMedia("(width < 44rem)").matches;
        const fromTop = stacked ? 57 : Math.max(106, Math.min(width * 0.105, 175));
        uniforms.lightPosition.value.set(stacked ? 0.13 : 0.916, 1 - Math.min(0.3, fromTop / height));
    }
    function update(time: number, night: number) {
        uniforms.time.value = time;
        uniforms.night.value = night;
    }
    return { sky, lightPosition: uniforms.lightPosition.value, resize, update };
}
