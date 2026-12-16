/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { DoubleSide, Group, MeshLambertMaterial, PlaneGeometry, SphereGeometry } from "three";
import type { OrthographicCamera } from "three";
import { createParts } from "./parts";

function createBody(feathers: MeshLambertMaterial) {
    const body = createParts();
    const white = 0xfff9ea;
    function oval(tint: number, width: number, height: number, length: number) {
        return body.paint(new SphereGeometry(1, 12, 8), tint).scale(width, height, length);
    }

    oval(white, 0.09, 0.092, 0.285).rotateX(0.13);
    oval(0x94b4ce, 0.081, 0.067, 0.237).translate(0, 0.035, -0.043);
    oval(white, 0.079, 0.081, 0.094).translate(0, 0.032, 0.254);
    body.drum(0xff961a, 0.036, 0.121, 0.004, 8)
        .rotateX(Math.PI / 2)
        .translate(0, 0.019, 0.38);
    for (const side of [-1, 1]) {
        oval(0x162439, 0.015, 0.016, 0.016).translate(0.067 * side, 0.051, 0.285);
        oval(0xd9e7f1, 0.065, 0.018, 0.157)
            .rotateY(-0.41 * side)
            .translate(side * 0.051, 0.017, -0.295);
    }
    const mesh = body.assemble(feathers);
    mesh.castShadow = mesh.receiveShadow = false;
    return mesh;
}

const sections = 24;
const rows = 6;

function createWings(material: MeshLambertMaterial) {
    const wings = createParts();
    for (const side of [-1, 1]) {
        const plane = wings.paint(new PlaneGeometry(1, 1, sections, rows), 0xffffff);
        const uv = plane.getAttribute("uv");
        const colors = plane.getAttribute("color");
        for (let i = 0; i < uv.count; i++) {
            const u = uv.getX(i);
            const back = 1 - uv.getY(i);
            // 翼尖的初级飞羽带深灰色斑，羽缘在逆光下仍可辨认。
            const shade = u > 0.88 - 0.21 * back ? 0.055 : 0.91 - 0.53 * back;
            colors.setXYZ(i, shade * 0.87, shade + 0.022, shade + 0.085);
            uv.setXY(i, side * u, back);
        }
    }
    const mesh = wings.assemble(material);
    mesh.castShadow = mesh.receiveShadow = false;
    const positions = mesh.geometry.getAttribute("position");
    const uv = mesh.geometry.getAttribute("uv");

    function bend(angle: number, lag: number) {
        for (let i = 0; i < positions.count; i++) {
            const side = i < (sections + 1) * (rows + 1) ? -1 : 1;
            const u = Math.abs(uv.getX(i));
            const v = uv.getY(i);
            // 肩部带动内翼，过腕后向后掠。外翼的行程滞后半拍。
            const hand = u < 0.32 ? 0 : u > 0.6 ? u - 0.46 : (u - 0.32) ** 2 / 0.56;
            const arm = u - hand;
            const x = 0.04 + arm * Math.cos(angle) + hand * Math.cos(lag);
            const y = arm * Math.sin(angle) + hand * Math.sin(lag);
            const edge = (i % 2) * 0.041 * Math.max(0, u - 0.49) * v;
            const chord = (0.329 + 0.057 * Math.sin(Math.PI * u)) * (1 - u ** 3);
            positions.setXYZ(
                i,
                side * x,
                y + 0.037 + 0.054 * Math.sin(v * Math.PI) * (1 - u),
                0.15 + 0.18 * arm - 0.73 * hand - (chord + edge) * v
            );
        }
        positions.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
    }
    return { mesh, bend };
}

// 海鸟与房屋各自运动。拖动房子时，鸟群继续沿相机前方的气流滑翔。
export function createGulls(camera: OrthographicCamera) {
    const group = new Group();
    group.quaternion.copy(camera.quaternion);
    const feathers = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, transparent: true });
    const body = createBody(feathers);
    const flock = [
        { x: 3.17, y: 0.94, size: 0.545, phase: 0.2 },
        { x: 4.05, y: 1.48, size: 0.418, phase: 1.67 },
        { x: 3.8, y: 0.35, size: 0.435, phase: 4.7 },
    ].map(({ x, y, size, phase }) => {
        const gull = new Group();
        const wings = createWings(feathers);
        gull.add(body.clone(), wings.mesh);
        gull.scale.setScalar(size);
        group.add(gull);
        return (time: number) => {
            const glide = time * 0.68 + phase;
            const beat = time * 11.7 + phase;
            const stroke = Math.max(0, Math.sin(glide)) ** 2;
            const lift = 0.31 + 0.12 * Math.sin(glide * 1.35);
            wings.bend(lift + 0.64 * stroke * Math.sin(beat), -0.11 + 0.83 * stroke * Math.sin(beat - 0.94));
            gull.position.set(
                x + 0.117 * Math.sin(0.51 * time + phase),
                y + 0.136 * Math.sin(glide) + 0.028 * stroke * Math.cos(beat),
                0
            );
            gull.rotation.set(
                -0.19 + 0.07 * Math.sin(glide),
                -0.704 + 0.187 * Math.cos(glide),
                0.24 * Math.cos(glide * 1.23),
                "YXZ"
            );
        };
    });

    function update(time: number, night: number) {
        group.visible = night < 0.99;
        feathers.opacity = 1 - night;
        if (group.visible) for (const soar of flock) soar(time);
    }
    return { group, update };
}
