/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { MathUtils, OrthographicCamera, Scene } from "three";
import type { DataTexture, WebGLRenderer } from "three";
import { lightModel } from "../lighting";
import { createModelPass } from "../model-pass";
import { yieldToBrowser } from "../scheduling";
import type { IslandSurfaces } from "../surface";
import { createAura } from "./aura";
import { createBase } from "./base";
import { createBlog } from "./blog";
import { createPlayground } from "./playground";

const models = { playground: createPlayground, aura: createAura, blog: createBlog };

// 所有作品共用主画布。链接在文档流中的位置就是模型的绘制区域。
export async function createProjectGallery(
    renderer: WebGLRenderer,
    reflection: DataTexture | null,
    surfaces: IslandSurfaces
) {
    const camera = new OrthographicCamera(-3.5, 3.5, 2.2, -2.2, 0.1, 35);
    camera.position.set(5, 5.6, 13);
    camera.lookAt(0, 0, 0);
    const base = createBase(surfaces.beams);
    const hover = matchMedia("(hover: hover)");

    const entries = await Promise.all(
        Object.entries(models).map(async ([id, createModel]) => {
            const slot = document.querySelector<HTMLElement>(`[data-model="${id}"]`);
            const link = slot?.closest("a");
            if (!slot || !link) return;

            // 首次滚动前备好三个模型，在每次建模之间让浏览器有机会响应输入。
            await yieldToBrowser();

            const scene = new Scene();
            const model = createModel(surfaces);
            model.group.add(base.clone());
            const updateLighting = lightModel(scene, reflection, false);
            scene.add(model.group);
            return { slot, link, model, updateLighting, emphasis: 0, render: createModelPass(renderer, scene, camera) };
        })
    );
    const scenes = entries.filter((item) => item !== undefined);

    function draw(time: number, night: number, elapsedSeconds: number, animate: boolean, viewportHeight: number) {
        for (const item of scenes) {
            const { slot, link, model, updateLighting } = item;
            const box = slot.getBoundingClientRect();
            // 只用已绘制的模型替换封面，快速跳转到尚未绘制的区域也有图可看。
            const visible = box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < viewportHeight;
            slot.toggleAttribute("data-rendered", visible);
            if (!visible) continue;

            const active = animate && (link.matches(":focus-visible") || (hover.matches && link.matches(":hover")));
            item.emphasis = animate ? MathUtils.damp(item.emphasis, Number(active), 8, elapsedSeconds) : 0;
            model.update(time, night);
            model.group.rotation.y = 0.19 * item.emphasis;
            model.group.position.y = 0.08 * item.emphasis;
            updateLighting(night);

            const halfHeight = Math.max(2.2, (3.5 * box.height) / box.width);
            camera.top = halfHeight;
            camera.bottom = -halfHeight;
            camera.right = (halfHeight * box.width) / box.height;
            camera.left = -camera.right;
            camera.zoom = 1 + item.emphasis * 0.05;
            camera.updateProjectionMatrix();
            item.render(box);
        }
    }
    return { draw };
}
