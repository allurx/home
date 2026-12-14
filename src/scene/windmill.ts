/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BoxGeometry,
    CylinderGeometry,
    DoubleSide,
    Group,
    Mesh,
    MeshStandardMaterial,
    PlaneGeometry,
    ShaderMaterial,
} from "three";
import type { BufferGeometry } from "three";
import { createParts } from "./parts";
import { grain, type IslandSurfaces } from "./surface";

const plaster = 0xffe8c3;
const timber = 0x643722;
const cedar = 0xa85933;
const slate = 0x53647a;
const gold = 0xffba42;
const teal = 0x168d8e;
const clay = 0xb54f2f;
const towerX = 1.12;
const towerZ = -0.3;
const axleY = 2.57;
const chimneyX = -1.04;
const chimneyZ = -0.94;

type Parts = ReturnType<typeof createParts>;
interface Finishes {
    glass: Parts;
    masonry: Parts;
    tiles: Parts;
    trim: Parts;
    brass: Parts;
}

function addCottage({ box, drum }: Parts, { glass, masonry, tiles, trim, brass }: Finishes) {
    const center = -0.55;
    const front = 0.25;
    const ridgeZ = -0.62;
    const back = 2 * ridgeZ - front;
    const gables = [
        { z: front, outward: 1 },
        { z: back, outward: -1 },
    ];

    masonry.box(slate, 1.6, 0.19, 1.79).translate(center, 0.095, ridgeZ);
    masonry.box(plaster, 1.54, 1, 1.74).translate(center, 0.65, ridgeZ);

    // 三棱柱封住屋脊下的山墙，旁边的小廊将房间和磨坊连起来。
    masonry
        .drum(plaster, 1, 1.74, 1, 3)
        .rotateX(-Math.PI / 2)
        .scale(1.54 / Math.sqrt(3), 0.77 / 1.5, 1)
        .translate(center, 1.15 + 0.77 / 3, ridgeZ);
    masonry.box(plaster, 0.48, 0.93, 1.12).translate(0.42, 0.465, -0.45);
    box(clay, 0.52, 0.11, 1.26).translate(0.42, 0.96, -0.45);
    box(timber, 1.62, 0.095, 1.82).translate(center, 1.13, ridgeZ);

    function casement(x: number, z: number, angle: number) {
        function mount(piece: BufferGeometry, height: number, depth: number) {
            piece.translate(0, height, depth).rotateY(angle).translate(x, 0, z);
        }
        mount(box(timber, 0.35, 0.48, 0.08), 0.69, 0);
        mount(glass.box(0xffffff, 0.27, 0.38, 0.026), 0.69, 0.042);
        for (const side of [-1, 1]) {
            mount(box(cedar, 0.039, 0.44, 0.055).translate(side * 0.155, 0, 0), 0.69, 0.053);
        }
        mount(box(timber, 0.39, 0.055, 0.13), 0.92, 0.044);
        mount(box(cedar, 0.032, 0.39, 0.04), 0.69, 0.07);
        mount(box(cedar, 0.29, 0.03, 0.04), 0.71, 0.07);
        mount(trim.box(teal, 0.39, 0.065, 0.16), 0.45, 0.045);
    }

    // 瓦背拱起，边缘压低成排水槽。两坡共用同一块瓦坯。
    const shingle = new BoxGeometry(0.248, 0.048, 0.246, 1, 1, 4);
    const vertices = shingle.getAttribute("position");
    for (let i = 0; i < vertices.count; i++) {
        const t = vertices.getZ(i) / 0.123;
        vertices.setY(i, vertices.getY(i) + 0.021 - 0.046 * t * t);
    }
    shingle.computeVertexNormals();
    for (const side of [-1, 1]) {
        const pitch = (-side * Math.PI) / 4;
        box(timber, 1.22, 0.1, 2)
            .rotateZ(pitch)
            .translate(center + side * 0.42, 1.55, ridgeZ);
        for (const { z, outward } of gables) {
            box(cedar, 1.23, 0.1, 0.065)
                .rotateZ(pitch)
                .translate(center + side * 0.42, 1.55, z + outward * 0.15);
            box(timber, 0.085, 1, 0.09).translate(center + side * 0.738, 0.65, z);
            box(timber, 0.055, 0.418, 0.075)
                .rotateZ(-side * 0.6)
                .translate(center + side * 0.352, 1.31, z);
        }

        for (let row = 0; row < 5; row++) {
            const offset = 0.081 + row * 0.161;
            for (let tile = 0; tile < 8; tile++) {
                const variation = Math.sin(tile * 17 + row * 5 + side);
                const tint = variation > 0.79 ? 0xce6b3b : variation < -0.78 ? 0x94351f : clay;
                tiles
                    .paint(shingle.clone(), tint)
                    .rotateZ(pitch + side * (0.12 + variation * 0.022))
                    .translate(center + side * (offset + 0.045), 2.02 - offset, ridgeZ + (tile - 3.5) * 0.25);
            }
        }

        casement(center + side * 0.51, front, 0);
        casement(center - 0.77, ridgeZ + side * 0.42, -Math.PI / 2);
        box(timber, 0.085, 1, 0.085).translate(center + side * 0.77, 0.65, ridgeZ);
    }
    casement(center + 0.77, back + 0.25, Math.PI / 2);
    for (let i = 0; i < 8; i++) {
        tiles
            .drum(0xd96634, 0.094, 0.28, 0.078, 10)
            .rotateX(Math.PI / 2)
            .translate(center, 2.035, ridgeZ + (i - 3.5) * 0.25);
    }

    // 阁楼两端各开一扇圆窗。
    for (const { z, outward } of gables) {
        drum(timber, 0.195, 0.11)
            .rotateX(Math.PI / 2)
            .translate(center, 1.48, z);
        glass
            .drum(0xffffff, 0.145, 0.06)
            .rotateX(Math.PI / 2)
            .translate(center, 1.48, z + outward * 0.04);
        box(cedar, 0.032, 0.3, 0.035).translate(center, 1.48, z + outward * 0.07);
        box(cedar, 0.3, 0.032, 0.035).translate(center, 1.48, z + outward * 0.07);
    }

    // 从背面看，世界坐标的 +X 在左，用深色窗棂拼出 </>。
    box(timber, 1.13, 0.66, 0.095).translate(center, 0.68, back);
    glass.box(0xffffff, 1, 0.54, 0.04).translate(center, 0.68, back - 0.048);
    trim.box(teal, 1.22, 0.075, 0.18).translate(center, 0.35, back - 0.06);
    const ink = 0x242031;
    for (const side of [-1, 1]) {
        for (const half of [-1, 1]) {
            box(ink, 0.245, 0.07, 0.038)
                .rotateZ(-side * half * 0.68)
                .translate(center + side * 0.306, 0.68 + half * 0.065, back - 0.079);
        }
    }
    box(ink, 0.46, 0.07, 0.038)
        .rotateZ(-1.21)
        .translate(center, 0.68, back - 0.079);

    // 前门和石阶。
    box(timber, 0.56, 0.68, 0.1).translate(center, 0.46, front);
    drum(timber, 0.28, 0.095)
        .rotateX(Math.PI / 2)
        .translate(center, 0.8, front);
    trim.box(teal, 0.43, 0.65, 0.05).translate(center, 0.48, 0.31);
    trim.drum(teal, 0.215, 0.045)
        .rotateX(Math.PI / 2)
        .translate(center, 0.8, 0.31);
    for (const i of [-1, 0, 1]) {
        box(0x0a666e, 0.012, 0.479, 0.015).translate(center + i * 0.11, 0.425, 0.332);
    }
    drum(0xe89837, 0.137, 0.03)
        .rotateX(Math.PI / 2)
        .translate(center, 0.796, 0.333);
    glass
        .drum(0xffffff, 0.112, 0.04)
        .rotateX(Math.PI / 2)
        .translate(center, 0.796, 0.335);
    brass
        .drum(gold, 0.04, 0.06)
        .rotateX(Math.PI / 2)
        .translate(center + 0.139, 0.5, 0.35);
    masonry.box(0xaab0ae, 0.76, 0.09, 0.42).translate(center, 0.045, 0.48);
    masonry.box(0xd9ccae, 0.65, 0.095, 0.27).translate(center, 0.13, 0.4);

    masonry.box(0xe7b483, 0.266, 0.89, 0.286).translate(chimneyX, 1.9, chimneyZ);
    for (let i = 0; i < 7; i++) {
        tiles.box(i % 2 ? cedar : 0xbc663e, 0.28, 0.098, 0.3).translate(chimneyX, 1.55 + i * 0.113, chimneyZ);
    }
    box(0xda854d, 0.35, 0.11, 0.37).translate(chimneyX, 2.32, chimneyZ);
    box(0x382936, 0.21, 0.012, 0.22).translate(chimneyX, 2.378, chimneyZ);
}

function addMill({ box, drum }: Parts, { glass, masonry, tiles, trim, brass }: Finishes) {
    masonry.drum(plaster, 0.74, 2.7, 0.465, 48).translate(towerX, 1.35, towerZ);
    masonry.drum(slate, 0.79, 0.23, 0.755).translate(towerX, 0.115, towerZ);
    drum(cedar, 0.755, 0.07).translate(towerX, 0.26, towerZ);
    drum(timber, 0.54, 0.12).translate(towerX, 2.65, towerZ);
    drum(cedar, 0.6, 0.062, 0.65).translate(towerX, 2.68, towerZ);

    // 瞭望台的前缘到 z=0.52，留出前方风帆转动的空间。
    drum(timber, 0.82, 0.115).translate(towerX, 1.135, towerZ);
    drum(cedar, 0.805, 0.05).translate(towerX, 1.21, towerZ);
    const step = Math.PI / 8;
    for (let i = 0; i < 16; i++) {
        const angle = step * i;
        box(timber, 0.043, 0.28, 0.043).translate(0, 1.36, 0.77).rotateY(angle).translate(towerX, 0, towerZ);
        box(cedar, 0.315, 0.05, 0.053)
            .translate(0, 1.5, 0.755)
            .rotateY(angle + step / 2)
            .translate(towerX, 0, towerZ);
    }

    for (const height of [0.68, 1.975]) {
        const radius = 0.74 - height * 0.102;
        // 底层西面连接小廊，少开一扇窗。
        const count = height < 1 ? 4 : 5;
        for (let i = 0; i < count; i++) {
            const angle = i * 1.15;
            const mount = (piece: BufferGeometry, depth: number) => {
                piece
                    .rotateX(-0.1)
                    .translate(0, height, radius + depth)
                    .rotateY(angle)
                    .translate(towerX, 0, towerZ);
            };
            mount(box(timber, 0.33, 0.52, 0.095), 0);
            mount(glass.box(0xffffff, 0.247, 0.416, 0.05), 0.045);
            mount(trim.box(teal, 0.034, 0.45, 0.042), 0.077);
            mount(trim.box(teal, 0.26, 0.033, 0.042), 0.077);
            mount(box(cedar, 0.385, 0.052, 0.13).translate(0, -0.25, 0), 0.058);
            mount(box(timber, 0.38, 0.047, 0.112).translate(0, 0.245, 0), 0.048);
            if (height > 1) {
                box(timber, 0.062, 0.405, 0.071)
                    .translate(0, 2.416, radius - 0.048)
                    .rotateY(angle)
                    .translate(towerX, 0, towerZ);
            }
        }
    }

    // 塔帽逐层收窄，错开扇形瓦缝，深色衬底露在檐下。
    for (let i = 0; i < 4; i++) {
        const radius = 0.675 - i * 0.148;
        const y = 2.803 + i * 0.16;
        const count = 24 - i * 5;
        const span = (Math.PI * 2) / count;
        drum(0x963820, radius - 0.008, 0.196, radius - 0.198, count).translate(towerX, y, towerZ);
        for (let j = 0; j < count; j++) {
            const tile = new CylinderGeometry(
                radius - 0.18,
                radius,
                0.204,
                2,
                1,
                true,
                (j + i / 2) * span,
                span * 0.955
            );
            const shade = Math.sin(29 * j + i);
            tiles.paint(tile, shade > 0.8 ? 0xcb6f3e : shade < -0.6 ? 0x91391e : clay).translate(towerX, y, towerZ);
        }
    }
    brass.drum(gold, 0.078, 0.132, 0.046).translate(towerX, 3.405, towerZ);
    drum(timber, 0.024, 0.458).translate(towerX, 3.655, towerZ);
    brass.drum(gold, 0.043, 0.077, 0.028).translate(towerX, 3.895, towerZ);
    drum(timber, 0.114, 0.61)
        .rotateX(Math.PI / 2)
        .translate(towerX, axleY, 0.34);
}

function createRotor(material: MeshStandardMaterial) {
    const rotor = createParts();
    // 帆布在横档处绷紧，迎风的一面微微鼓起。
    const sail = new BoxGeometry(0.258, 0.18, 0.019, 1, 3, 1);
    const points = sail.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
        const t = points.getY(i) / 0.09;
        points.setZ(i, points.getZ(i) + 0.031 * (1 - t * t));
    }
    sail.computeVertexNormals();
    for (let blade = 0; blade < 4; blade++) {
        const angle = (blade * Math.PI) / 2;
        rotor.box(timber, 0.072, 1.415, 0.081).translate(0, 0.71, 0).rotateZ(angle);
        rotor.box(cedar, 0.035, 1.076, 0.046).translate(0.35, 0.893, 0).rotateZ(angle);

        for (let i = 0; i < 6; i++) {
            const y = 0.365 + 0.175 * i;
            rotor
                .paint(sail.clone(), i === 5 ? 0xeb8634 : 0xffefc9)
                .translate(0.151, y + 0.0875, 0)
                .rotateZ(angle);
            rotor.box(cedar, 0.37, 0.027, 0.054).translate(0.174, y, 0).rotateZ(angle);
        }
        rotor.box(timber, 0.39, 0.048, 0.074).translate(0.165, 1.415, 0).rotateZ(angle);
    }
    rotor
        .drum(timber, 0.195, 0.12)
        .rotateX(Math.PI / 2)
        .translate(0, 0, 0.003);
    rotor
        .drum(0xb06b2b, 0.142, 0.035, 0.12)
        .rotateX(Math.PI / 2)
        .translate(0, 0, 0.061);
    rotor
        .drum(gold, 0.073, 0.023, 0.063, 6)
        .rotateX(Math.PI / 2)
        .translate(0, 0, 0.083);
    const mesh = rotor.assemble(material);
    mesh.position.set(towerX, axleY, 0.602);
    return mesh;
}

function createSmoke() {
    const uniforms = { time: { value: 0 }, night: { value: 0 } };
    const material = new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        // 烟柱随岛转动并向下风处弯曲，横截面始终朝向相机。
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                float h = uv.y;
                vec4 center = modelViewMatrix * vec4(0.57 * h * h, 1.46 * h, -0.12 * h, 1.0);
                center.x += position.x;
                gl_Position = projectionMatrix * center;
            }`,
        fragmentShader: `
            uniform float time, night;
            varying vec2 vUv;

            float noise(vec2 p) {
                vec2 cell = floor(p);
                vec2 f = smoothstep(0.0, 1.0, fract(p));
                float n = dot(cell, vec2(1.0, 57.0));
                vec4 corners = fract(sin(n + vec4(0.0, 1.0, 57.0, 58.0)) * 43758.5453);
                vec2 row = mix(corners.xz, corners.yw, f.x);
                return mix(row.x, row.y, f.y);
            }

            void main() {
                float h = vUv.y;
                vec2 p = vec2(vUv.x * 6.0, h * 5.0 - time * 1.45);
                float eddy = noise(p) - 0.5;
                float wisps = noise(2.3 * p + 1.8 * eddy);
                float x = vUv.x - 0.5 + h * (0.085 * sin(p.y * 1.7) + 0.24 * eddy);
                float width = 0.058 + h * (0.25 + 0.11 * wisps);
                float density = (1.0 - smoothstep(0.0, width, abs(x))) * (0.56 + 0.5 * eddy + 0.42 * wisps);
                float fade = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(0.16, 0.98, h));
                vec3 tint = mix(vec3(1.0, 0.96, 0.91), vec3(0.45, 0.55, 0.81), night);
                gl_FragColor = vec4(tint, density * fade * 0.68);
                #include <colorspace_fragment>
            }`,
    });
    const smoke = new Mesh(new PlaneGeometry(1.34, 1.46, 1, 12), material);
    smoke.position.set(chimneyX, 2.38, chimneyZ);
    return { smoke, uniforms };
}

export function createWindmill(surfaces: IslandSurfaces) {
    const group = new Group();
    const beams = createParts();
    const finishes = {
        glass: createParts(),
        masonry: createParts(),
        tiles: createParts(),
        trim: createParts(),
        brass: createParts(),
    };
    const windows = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.145,
        metalness: 0.26,
        emissive: 0xff9832,
    });
    addCottage(beams, finishes);
    addMill(beams, finishes);
    const rotor = createRotor(
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, bumpMap: grain, bumpScale: 0.012 })
    );
    // 窗玻璃上沿接住天光，夜晚由室内的暖光覆盖。
    const panes = finishes.glass.assemble(windows);
    const colors = panes.geometry.getAttribute("color");
    const uvMap = panes.geometry.getAttribute("uv");
    for (let i = 0; i < colors.count; i++) {
        const sky = uvMap.getY(i);
        colors.setXYZ(i, 0.045 + sky * 0.25, 0.17 + sky * 0.48, 0.22 + sky * 0.58);
    }
    group.add(
        beams.assemble(surfaces.beams),
        finishes.masonry.assemble(surfaces.plaster),
        finishes.tiles.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                map: grain,
                bumpMap: grain,
                bumpScale: 0.019,
                roughness: 0.86,
            })
        ),
        finishes.trim.assemble(
            new MeshStandardMaterial({ vertexColors: true, bumpMap: grain, bumpScale: 0.009, roughness: 0.58 })
        ),
        finishes.brass.assemble(new MeshStandardMaterial({ vertexColors: true, metalness: 0.72, roughness: 0.31 })),
        panes,
        rotor
    );

    const flag = new Mesh(
        new PlaneGeometry(0.59, 0.205, 10),
        new MeshStandardMaterial({ color: 0xce3724, side: DoubleSide, roughness: 0.95 })
    );
    flag.position.set(towerX + 0.295, 3.738, towerZ);
    const cloth = flag.geometry.getAttribute("position");
    const uv = flag.geometry.getAttribute("uv");

    const { smoke, uniforms } = createSmoke();
    group.add(flag, smoke);

    function update(time: number, night: number) {
        rotor.rotation.z = 0.65 - time * 0.48;
        windows.emissiveIntensity = night * 2.3;

        for (let i = 0; i < cloth.count; i++) {
            const u = uv.getX(i);
            const wave = Math.sin(u * 5 - time * 4);
            cloth.setY(i, (uv.getY(i) - 0.5) * 0.205 * (1 - u * 0.91) + wave * u * 0.044);
            cloth.setZ(i, wave * u * 0.115);
        }
        cloth.needsUpdate = true;
        flag.geometry.computeVertexNormals();

        uniforms.time.value = time;
        uniforms.night.value = night;
    }

    update(0, 0);
    return { group, update };
}
