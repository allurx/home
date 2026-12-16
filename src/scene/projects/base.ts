/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { Group, MeshStandardMaterial } from "three";
import { createParts, lathe } from "../parts";

// 三个展台共用车木轮廓和材质。台面为椭圆，镶边沿外沿绕一周。
export const tabletop = { x: 2.76, z: 1.72, y: -1.02 };

export function createBase(wood: MeshStandardMaterial) {
    const body = createParts();
    const inlay = createParts();
    function turn(profile: [number, number][]) {
        return lathe(profile, 96)
            .scale(1, 1, tabletop.z / tabletop.x)
            .translate(0, tabletop.y, 0);
    }

    const walnut = body.paint(
        turn([
            [0, -0.36],
            [2.51, -0.36],
            [2.57, -0.35],
            [2.62, -0.31],
            [2.63, -0.28],
            [2.62, -0.26],
            [2.59, -0.24],
            [2.65, -0.2],
            [2.72, -0.17],
            [2.765, -0.11],
            [2.78, -0.06],
            [2.78, -0.027],
            [2.76, -0.003],
            [2.73, 0],
            [0, 0],
        ]),
        0x854226
    );
    // 横截面与侧面取自同一块料，侧边沿厚度展开，避免木纹在倒角处拉成细线。
    const position = walnut.getAttribute("position");
    const uv = walnut.getAttribute("uv");
    for (let i = 0; i < position.count; i++) {
        const depth = tabletop.y - position.getY(i);
        uv.setXY(i, position.getZ(i) * 0.21 + depth * 0.42, position.getX(i) * 0.15);
    }

    for (const [radius, y] of [
        [2.78, -0.056],
        [2.63, -0.285],
    ] as const) {
        inlay.paint(
            turn([
                [radius - 0.02, y - 0.026],
                [radius + 0.006, y - 0.016],
                [radius + 0.008, y + 0.009],
                [radius - 0.02, y + 0.026],
            ]),
            0xffc569
        );
    }
    const brass = new MeshStandardMaterial({ vertexColors: true, metalness: 0.8, roughness: 0.29 });
    const base = new Group();
    base.add(body.assemble(wood), inlay.assemble(brass));
    return base;
}
