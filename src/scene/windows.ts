/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { MeshStandardMaterial } from "three";
import { createPrint } from "./surface";

// 布帘过滤室内光。边缘保留织物的褶皱，中央只留下磨砂玻璃透出的柔光。
export function createWindows() {
    const { context, texture } = createPrint(256, 256);
    const glow = context.createRadialGradient(130, 138, 16, 130, 138, 176);
    glow.addColorStop(0, "#fff5d5");
    glow.addColorStop(0.57, "#ffdea5");
    glow.addColorStop(1, "#e3a475");
    context.fillStyle = glow;
    context.fillRect(0, 0, 256, 256);
    for (const side of [-1, 1]) {
        for (let i = 0; i < 94; i++) {
            const shade = 0.157 + 0.079 * Math.sin(i * 0.31);
            context.strokeStyle = `rgba(177, 110, 62, ${shade})`;
            context.lineWidth = 2;
            context.beginPath();
            context.moveTo(128 + side * (48 + i), 0);
            context.bezierCurveTo(
                128 + side * (54 + i),
                112,
                128 + side * (116 + i * 0.45),
                131,
                128 + side * (88 + i * 0.64),
                256
            );
            context.stroke();
        }
    }

    const glass = new MeshStandardMaterial({
        color: 0x5a9fbc,
        metalness: 0.12,
        roughness: 0.36,
        emissive: 0xffda98,
        emissiveMap: texture,
    });
    // 朝向不同的窗格接收不同角度的天光。
    glass.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            `
            #include <emissivemap_fragment>
            vec2 st = vEmissiveMapUv;
            float sky = smoothstep(0.22,0.97,st.y+0.13*st.x+normal.x*0.13);
            diffuseColor.rgb *= 0.29 + 0.83*sky;
            totalEmissiveRadiance *= 0.8+0.2*max(0.,normal.z);
        `
        );
    };
    return glass;
}
