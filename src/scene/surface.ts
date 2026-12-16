/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    CanvasTexture,
    Color,
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    MeshStandardMaterial,
    RepeatWrapping,
    SRGBColorSpace,
    TextureLoader,
    Vector2,
} from "three";

// 叠加不同尺度的颗粒，颜色和凹凸使用同一份高度场。生成 mipmap 以免远处的细纹闪烁。
function createGrain() {
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    let seed = 4381;
    function random() {
        seed = Math.imul(seed, 1664525) + 1013904223;
        return seed >>> 24;
    }

    const coarse = new Uint8Array(16 * 16).map(random);
    function sample(x: number, y: number) {
        return coarse[(x % 16) + (y % 16) * 16] ?? 0;
    }
    function blend(a: number, b: number, offset: number) {
        return a + (b - a) * ((offset % 8) / 8);
    }

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = Math.floor(x / 8);
            const v = Math.floor(y / 8);
            const first = blend(sample(u, v), sample(u + 1, v), x);
            const second = blend(sample(u, v + 1), sample(u + 1, v + 1), x);
            const brightness = 182 + 0.14 * blend(first, second, y) + 0.14 * random();
            const index = (y * size + x) * 4;
            data[index] = data[index + 1] = data[index + 2] = brightness;
            data[index + 3] = 255;
        }
    }
    const texture = new DataTexture(data, size, size);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
}

export const grain = createGrain();

export function createPrint(width: number, height: number) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法绘制作品模型的印刷纹理");
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { context, texture };
}

// 扫描材质的底色已包含采集对象的颜色。在线性空间校准亮度，保留每片瓦和每块石头的色差。
export function createIslandSurfaces(requestFrame: () => void) {
    const loader = new TextureLoader();
    function scanned(name: string, gain: Color, roughness: number, relief: number) {
        const solid = new MeshStandardMaterial({ roughness, normalScale: new Vector2(relief, relief) });
        const painted = solid.clone();
        painted.vertexColors = true;

        // 在两张贴图都到达后再启用，慢网下先用模型自己的顶点色，暂停时也刷新一次。
        const source = "/materials/" + name;
        void Promise.all([loader.loadAsync(source + ".webp"), loader.loadAsync(source + "-normal.webp")]).then(
            ([base, normal]) => {
                base.colorSpace = SRGBColorSpace;
                for (const map of [base, normal]) {
                    map.wrapS = map.wrapT = RepeatWrapping;
                    map.anisotropy = 4;
                }
                for (const material of [solid, painted]) {
                    material.color.copy(gain);
                    material.map = base;
                    material.normalMap = normal;
                    material.needsUpdate = true;
                }
                requestFrame();
            },
            (error: unknown) => {
                console.warn(`未能加载材质 ${name}，继续使用模型底色`, error);
            }
        );
        return { solid, painted };
    }
    const wood = scanned("timber", new Color(5.35, 5.63, 5.98), 0.78, 0.68);
    const stone = scanned("cliff", new Color(3.5, 4.56, 6.72), 0.94, 0.88);
    return {
        beams: wood.painted,
        fenceWood: wood.solid,
        cliff: stone.painted,
        pathStone: stone.solid,
        plaster: scanned("masonry", new Color(2.94, 3.77, 5.04), 0.92, 0.86).painted,
        meadow: scanned("meadow", new Color(2.76, 3.43, 4.52), 0.94, 0.64).painted,
    };
}

export type IslandSurfaces = ReturnType<typeof createIslandSurfaces>;
