/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { Group, PointLight } from "three";
import type { SceneSurfaces } from "../surface";
import { createGarden } from "./playground/garden";
import { createTerrain } from "./playground/terrain";
import { createWindmill } from "./playground/windmill";

export function createPlayground(surfaces: SceneSurfaces) {
    const group = new Group();
    const terrain = createTerrain(surfaces);
    const garden = createGarden(surfaces);
    const mill = createWindmill(surfaces);

    const porch = new PointLight(0xffa849, 0, 1.9);
    porch.position.set(-0.52, 0.76, 1.24);
    const lantern = new PointLight(0xffce7a, 0, 1.1);
    lantern.position.set(1.14, 0.87, 0.7);
    mill.group.add(porch, lantern);

    // 外层跟随作品链接旋转和抬升，内层保留浮岛本身的起伏。
    const island = new Group();
    island.scale.set(0.756, 0.53, 0.5);
    mill.group.scale.x = 0.84;
    island.add(mill.group, garden.group, terrain.group);
    group.add(island);

    function update(time: number, night: number) {
        island.position.y = -0.14 + 0.032 * Math.sin(1.07 * time);
        mill.update(time, night);
        garden.update(time);
        terrain.update(time, night);
        porch.intensity = night * 0.91;
        lantern.intensity = night * 0.18;
    }
    return { group, update };
}
