/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, LatheGeometry, Mesh, Vector2, Vector3 } from "three";
import type { BufferGeometry, Material } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// 按运动和发光方式分批。带索引的几何体将颜色写入顶点，在同一批中共用一次绘制。
export function createParts() {
    const pieces: BufferGeometry[] = [];

    function paint(geometry: BufferGeometry, tint: number) {
        const color = new Color(tint);
        const count = geometry.getAttribute("position").count;
        const colors = new BufferAttribute(new Float32Array(count * 3), 3);
        for (let i = 0; i < count; i++) colors.setXYZ(i, color.r, color.g, color.b);
        geometry.setAttribute("color", colors);
        pieces.push(geometry);
        return geometry;
    }

    function box(tint: number, width: number, height: number, depth: number) {
        return paint(new BoxGeometry(width, height, depth), tint);
    }

    function drum(tint: number, radius: number, height: number, top = radius, sides = 16) {
        return paint(new CylinderGeometry(top, radius, height, sides), tint);
    }

    function assemble<T extends Material>(material: T) {
        const mesh = new Mesh(mergeGeometries(pieces), material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
    }

    return { paint, box, drum, assemble };
}

export function lathe(profile: [number, number][], sides = 40) {
    return new LatheGeometry(
        profile.map(([radius, y]) => new Vector2(radius, y)),
        sides
    );
}

// 保留方盒的索引，用中央一格铺平外壳，各边的细分顶点沿圆角法线展开。
export function roundedBox(width: number, height: number, depth: number, radius: number, steps: 3 | 5 = 5) {
    const mesh = new BoxGeometry(steps, steps, steps, steps, steps, steps);
    const positions = mesh.getAttribute("position");
    const normals = mesh.getAttribute("normal");
    const uv = mesh.getAttribute("uv");
    const core = new Vector3(width, height, depth).addScalar(-2 * radius);
    const p = new Vector3();
    const n = new Vector3();
    for (let i = 0; i < positions.count; i++) {
        n.fromBufferAttribute(positions, i);
        p.copy(n).clampScalar(-0.5, 0.5);
        n.sub(p).normalize();
        p.multiply(core).addScaledVector(n, radius);
        const u = normals.getX(i) ? p.z / depth : p.x / width;
        const v = normals.getY(i) ? p.z / depth : p.y / height;
        uv.setXY(i, u + 0.5, v + 0.5);
        positions.setXYZ(i, p.x, p.y, p.z);
        normals.setXYZ(i, n.x, n.y, n.z);
    }
    return mesh;
}
