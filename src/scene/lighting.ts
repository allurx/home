/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    Color,
    DataTexture,
    DataUtils,
    DirectionalLight,
    EquirectangularReflectionMapping,
    HalfFloatType,
    HemisphereLight,
    RGBAFormat,
    Vector3,
} from "three";
import type { Scene } from "three";

// 与画面右上方的日月相呼应。从后上方照亮气球，云海向正面补光。
const keyDirection = new Vector3(5, 6, -3).normalize();
// 作品从右侧掠光，突出弧形纸面和金属倒角。
const galleryDirection = new Vector3(6, 5, -1).normalize();

// 天空和地平线投到玻璃、黄铜和杯釉上。四个场景共享这张线性反射图。
export function createSkyReflection() {
    const width = 256,
        height = 128;
    const pixels = new Uint16Array(width * height * 4);
    const direction = new Vector3();
    const zenith = new Color(0x80b3eb);
    const horizon = new Color(0xfff3da);
    const ground = new Color(0x5c6569);
    const radiance = new Color();
    const sunlight = new Color(0xffefd0);
    const cloud = new Color(0xc7e6ff);
    const rim = new Vector3(-0.88, 0.32, 0.32).normalize();
    for (let y = 0; y < height; y++) {
        const latitude = ((y + 0.5) / height - 0.5) * Math.PI;
        for (let x = 0; x < width; x++) {
            const longitude = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
            direction.set(
                Math.cos(latitude) * Math.cos(longitude),
                Math.sin(latitude),
                Math.cos(latitude) * Math.sin(longitude)
            );
            radiance.lerpColors(horizon, direction.y > 0 ? zenith : ground, Math.sqrt(Math.abs(direction.y)));
            // 云层间的亮带给玻璃、漆面与金属留一道有宽度的轮廓光。
            const band = Math.max(0, direction.dot(rim));
            const glint = 3.8 * band ** 26 * Math.exp(-74 * (direction.y - 0.32) ** 2);
            radiance.r += cloud.r * glint;
            radiance.g += cloud.g * glint;
            radiance.b += cloud.b * glint;
            const alignment = Math.max(0, direction.dot(keyDirection));
            const sun = 24 * alignment ** 210 + 1.2 * alignment ** 12;
            const index = (y * width + x) * 4;
            pixels[index] = DataUtils.toHalfFloat(radiance.r + sun * sunlight.r);
            pixels[index + 1] = DataUtils.toHalfFloat(radiance.g + sun * sunlight.g);
            pixels[index + 2] = DataUtils.toHalfFloat(radiance.b + sun * sunlight.b);
            pixels[index + 3] = DataUtils.toHalfFloat(1);
        }
    }
    const sky = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
    sky.mapping = EquirectangularReflectionMapping;
    sky.needsUpdate = true;
    return sky;
}

export function lightModel(scene: Scene, reflection: DataTexture | null, hero: boolean) {
    scene.environment = reflection;
    const ambient = new HemisphereLight(0xdceaff, 0xf3d2b4);
    const key = new DirectionalLight(0xffebc5);
    key.position.copy(hero ? keyDirection : galleryDirection).multiplyScalar(9);
    // 模型已加入场景。没有投影物体时，无需为主光分配和清空阴影贴图。
    key.castShadow = scene.getObjectByProperty("castShadow", true) !== undefined;
    key.shadow.mapSize.setScalar(hero ? 1024 : 512);
    key.shadow.normalBias = 0.012;
    key.shadow.bias = -0.00022;
    key.shadow.radius = hero ? 2.7 : 2.1;
    const extent = hero ? 4.6 : 3.2;
    Object.assign(key.shadow.camera, { left: -extent, right: extent, bottom: -extent, top: extent, near: 2, far: 16 });
    key.shadow.camera.updateProjectionMatrix();

    const fill = new DirectionalLight(0xfff3e4);
    fill.position.set(-4, 3, 5);
    scene.add(ambient, key, fill);

    const sun = key.color.clone();
    const moon = new Color(0xb5ccff);
    const sky = ambient.color.clone();
    const dusk = new Color(0x8896da);
    const bounce = ambient.groundColor.clone();
    const lavender = new Color(0x9a7fc0);
    const dayFill = fill.color.clone();
    const nightFill = new Color(0x96b2e0);

    return (night: number) => {
        const darkness = hero ? night : night * 0.66;
        scene.environmentIntensity = hero ? 0.39 - 0.23 * night : 0.56 - 0.23 * night;
        key.color.lerpColors(sun, moon, night);
        key.intensity = 3.83 - 1.56 * night;
        ambient.color.lerpColors(sky, dusk, darkness);
        ambient.groundColor.lerpColors(bounce, lavender, darkness);
        ambient.intensity = (hero ? 1.005 : 0.57) - 0.36 * darkness;
        fill.color.lerpColors(dayFill, nightFill, darkness);
        fill.intensity = 1.51 - 0.99 * darkness;
    };
}
