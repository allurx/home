/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BoxGeometry,
    CircleGeometry,
    Color,
    Group,
    MeshStandardMaterial,
    MeshBasicMaterial,
    TubeGeometry,
    CatmullRomCurve3,
    PlaneGeometry,
    PointLight,
    SphereGeometry,
    TorusGeometry,
    Vector3,
} from "three";
import type { BufferGeometry } from "three";
import { createParts, lathe } from "./parts";
import { grain } from "./surface";
import { createWindows } from "./windows";
import type { SceneSurfaces } from "./surface";

const cream = 0xffedc9;
const coral = 0xd65f44;
const grape = 0x664466;
const mint = 0x65b399;
const butter = 0xffc956;
const oak = 0x834537;
const copper = 0xe6ac62;
const quarterTurn = Math.PI / 2;

function createFinishes() {
    return {
        siding: createParts(),
        shingles: createParts(),
        trim: createParts(),
        glass: createParts(),
        brick: createParts(),
        metal: createParts(),
        bulbs: createParts(),
    };
}

type Finishes = ReturnType<typeof createFinishes>;

// 以每面外墙的水平中点为原点，局部 Z 轴指向室外。凸窗的斜面也沿自己的法线安装窗框。
function facade(parts: Finishes, x: number, z: number, angle = 0) {
    function place(piece: BufferGeometry, offset: number, y: number, depth: number) {
        piece.translate(offset, y, depth).rotateY(angle).translate(x, 0, z);
    }
    function trim(color: number, w: number, h: number, d: number, u: number, y: number, v: number) {
        place(parts.trim.box(color, w, h, d), u, y, v);
    }

    function boards(width: number, base: number, top: number, tint: number, gable = false) {
        const rows = Math.ceil((top - base) / 0.092);
        const step = (top - base) / rows;
        const paint = new Color(tint);
        for (let row = 0; row < rows; row++) {
            const span = gable ? width * (1 - row / rows) : width;
            const wood = parts.siding.box(tint, span, step + 0.009, 0.052);
            const uv = wood.getAttribute("uv");
            const colors = wood.getAttribute("color");
            const age = 0.99 + 0.045 * Math.sin(row * 7.84 + x * 23);
            for (let i = 0; i < uv.count; i++) {
                const gain = age * (uv.getY(i) > 0.5 ? 0.73 : 1.13);
                colors.setXYZ(i, paint.r * gain, paint.g * gain, paint.b * gain);
                uv.setXY(i, uv.getX(i) * span * 0.44, row * 0.171 + uv.getY(i) * 0.06);
            }
            place(wood.rotateX(-0.13), 0, base + (row + 0.5) * step, -0.023);
        }
    }

    function sash(u: number, y: number, w: number, h: number, color = grape) {
        trim(color, w + 0.101, h + 0.1, 0.064, u, y, 0.029);
        place(parts.glass.paint(new PlaneGeometry(w, h), 0xffffff), u, y, 0.066);
        for (const sign of [-1, 1]) {
            trim(cream, 0.029, h + 0.035, 0.034, u + sign * (w / 2 + 0.008), y, 0.072);
            trim(cream, w + 0.025, 0.027, 0.024, u, y + (sign * h) / 2, 0.076);
        }
        trim(cream, 0.017, h * 0.46, 0.019, u, y + h * 0.27, 0.076);
        trim(cream, w, 0.031, 0.034, u, y + h * 0.04, 0.08);
        trim(color, w + 0.14, 0.056, 0.116, u, y + h / 2 + 0.053, 0.049);
        trim(cream, w + 0.153, 0.033, 0.134, u, y + h / 2 + 0.096, 0.047);
        trim(cream, w + 0.135, 0.048, 0.147, u, y - h / 2 - 0.055, 0.061);
    }
    function roundWindow(y: number, radius: number) {
        place(parts.trim.drum(0x5d3341, radius + 0.088, 0.088, radius + 0.073, 40).rotateX(quarterTurn), 0, y, 0.042);
        place(parts.glass.paint(new CircleGeometry(radius, 40), 0xffffff), 0, y, 0.09);
        place(parts.trim.paint(new TorusGeometry(radius + 0.037, 0.034, 8, 40), cream), 0, y, 0.117);
        place(parts.metal.paint(new TorusGeometry(radius, 0.015, 8, 40), copper), 0, y, 0.12);
        trim(oak, 2 * radius, 0.037, 0.027, 0, y, 0.111);
        trim(oak, 0.037, 2 * radius, 0.027, 0, y, 0.112);
        for (const side of [-1, 1]) {
            place(
                parts.trim.box(0xffdf9b, 0.228, 0.052, 0.078).rotateZ(side * 0.86),
                side * (radius + 0.111),
                y - 0.15,
                0.062
            );
        }
    }
    return { boards, sash, roundWindow, trim, place };
}

// 屋脊沿局部 Z 轴延伸，瓦片从檐口逐排铺向屋脊。相邻排错开半片，边缘裁齐。
function roof(parts: Finishes, x: number, z: number, eaves: number, run: number, rise: number, depth: number, yaw = 0) {
    const slope = Math.hypot(run, rise);
    const rows = Math.ceil(slope / 0.122);
    const count = Math.ceil(depth / 0.193);
    const pitch = slope / rows;
    const width = depth / count;
    // 屋瓦的下缘弯成鳞片状，用同一块原型变换出整坡不同深浅的瓦。
    const tile = new BoxGeometry(1, 1, 1, 1, 1, 5);
    const points = tile.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
        const z = points.getZ(i);
        if (points.getX(i) > 0) points.setX(i, 0.66 - 1.12 * z * z);
        points.setY(i, points.getY(i) - 0.58 * z * z);
    }
    tile.computeVertexNormals();

    for (const side of [-1, 1]) {
        const angle = -side * Math.atan2(rise, run);
        function mount(piece: BufferGeometry, t: number, offset: number, along: number) {
            piece
                .translate(side * t, offset, along)
                .rotateZ(angle)
                .translate(0, rise, 0);
            // 两个前山墙在屋谷处收口，防止檐板从侧窗上方伸出。
            if (!yaw) {
                const positions = piece.getAttribute("position");
                for (let i = 0; i < positions.count; i++) {
                    const valley = 2.34 - eaves - positions.getY(i);
                    positions.setZ(i, Math.max(valley - z, positions.getZ(i)));
                }
            }
            piece.rotateY(yaw).translate(x, eaves, z);
        }
        mount(parts.trim.box(0x383044, slope, 0.09, depth), slope / 2, -0.04, 0);
        for (let row = 0; row < rows; row++) {
            const shift = (row % 2) / 2;
            for (let i = 0; i < count + shift; i++) {
                const start = Math.max(0, i - shift);
                const end = Math.min(count, i + 1 - shift);
                const seed = Math.sin(43 * i + 17.6 * row + z * 15 + side);
                const tint = seed > 0.66 ? 0x4d6c83 : seed < -0.66 ? 0x324361 : 0x385778;
                const shingle = parts.shingles
                    .paint(tile.clone(), tint)
                    .scale(pitch + 0.019, 0.036, (end - start) * width - 0.004);
                if (side < 0) shingle.rotateY(Math.PI);
                mount(
                    shingle.rotateZ(side * 0.164),
                    (row + 0.5) * pitch,
                    0.029 + 0.004 * seed,
                    ((end + start) * width - depth) / 2
                );
            }
        }
        for (const end of yaw ? [-1, 1] : [1]) {
            mount(parts.siding.box(0x784130, slope + 0.102, 0.161, 0.113), slope / 2, -0.022, (end * depth) / 2);
            mount(parts.trim.box(cream, slope + 0.05, 0.046, 0.024), slope / 2, -0.028, end * (depth / 2 + 0.061));
            for (let stud = 0; stud < 5; stud++) {
                mount(
                    parts.metal.paint(new SphereGeometry(0.023, 8, 5), copper),
                    slope * (0.13 + 0.2 * stud),
                    -0.026,
                    end * (depth / 2 + 0.075)
                );
            }
        }
        mount(parts.trim.box(grape, 0.054, 0.11, depth), slope, -0.049, 0);
    }
    for (let i = 0; i < count; i++) {
        const cap = parts.shingles.drum(i % 3 === 0 ? 0x557993 : 0x3d5879, 0.086, width + 0.028, 0.073, 14);
        cap.rotateX(quarterTurn)
            .translate(0, 0, (i + 0.5) * width - depth / 2)
            .rotateY(yaw)
            .translate(x, eaves + rise + 0.012, z);
    }
    for (const end of yaw ? [-1, 1] : [1]) {
        const finial = parts.metal.drum(copper, 0.088, 0.108, 0.068);
        finial
            .rotateX(quarterTurn)
            .translate(0, 0, end * (depth / 2 + 0.037))
            .rotateY(yaw)
            .translate(x, eaves + rise + 0.014, z);
    }
}

function addShell(parts: Finishes) {
    const { trim, siding } = parts;
    // 楼板从下方也可见，外圈收边盖住搁栅的两端。
    siding.box(0x603837, 2.96, 0.23, 2.07).translate(0, 0.158, -0.244);
    for (let i = -6; i <= 6; i++) siding.box(0x44242a, 0.092, 0.074, 2.04).translate(i * 0.223, 0.037, -0.244);
    trim.box(grape, 3.015, 0.12, 2.124).translate(0, 0.149, -0.244);
    trim.box(cream, 3.041, 0.069, 2.15).translate(0, 0.273, -0.244);
    const front = facade(parts, 0, 0.785);
    front.boards(2.96, 0.29, 1.62, mint);
    const back = facade(parts, 0, -1.273, Math.PI);
    back.boards(2.96, 0.29, 1.62, mint);
    for (const x of [-0.93, 0.93]) back.sash(x, 0.973, 0.42, 0.68);
    back.sash(0, 1.131, 0.49, 0.37, coral);

    for (const side of [-1, 1]) {
        const wall = facade(parts, side * 1.48, -0.244, side * quarterTurn);
        wall.boards(2.06, 0.29, 1.62, 0x74bfc0);
        wall.boards(1.98, 1.62, 2.55, 0xe48d85, true);
        wall.trim(cream, 2.16, 0.074, 0.078, 0, 1.589, 0.025);
        wall.roundWindow(1.922, 0.169);
        for (const offset of [-1, 1]) {
            wall.sash(offset * 0.502, 0.975, 0.387, 0.695);
            wall.trim(cream, 0.097, 1.297, 0.11, offset * 1.002, 0.941, -0.006);
        }
    }
    roof(parts, 0, -0.244, 1.505, 1.166, 1.153, 3.205, quarterTurn);
}

function addBay(parts: Finishes) {
    const center = 0.694;
    const front = facade(parts, center, 1.294);
    const halfWidth = 0.773;
    // 三面凸窗。两侧的斜墙衔接门廊与正面窗台。
    for (const side of [-1, 0, 1]) {
        const face = facade(parts, center + side * 0.551, side ? 1.064 : 1.294, side * 0.769);
        const width = side ? 0.653 : 0.676;
        face.boards(width, 0.247, 1.555, butter);
        face.trim(oak, width, 0.192, 0.085, 0, 0.136, -0.032);
        face.trim(grape, width + 0.012, 0.067, 0.079, 0, 0.086, 0.019);
        face.trim(cream, width + 0.049, 0.072, 0.114, 0, 0.252, 0.016);
        face.trim(coral, width + 0.031, 0.038, 0.048, 0, 0.519, 0.016);
        face.sash(0, 1.052, side ? 0.389 : 0.448, 0.62, coral);
        face.trim(cream, 0.062, 1.22, 0.081, -width / 2 + 0.019, 0.893, 0.026);
    }
    for (const side of [-1, 1]) {
        const cheek = facade(parts, center + side * halfWidth, 0.515, side * quarterTurn);
        cheek.boards(1.55, 1.51, 1.706, 0xb4ce63);
        cheek.trim(cream, 0.078, 0.213, 0.065, -side * 0.73, 1.602, 0.012);
    }
    for (const y of [0.145, 1.502]) {
        const floor = parts.siding.box(oak, 1.55, 0.154, 0.552);
        const positions = floor.getAttribute("position");
        for (let i = 0; i < positions.count; i++) {
            if (positions.getZ(i) > 0) positions.setX(i, positions.getX(i) * 0.429);
        }
        floor.translate(center, y, 1.007);
    }
    const rear = facade(parts, center, -0.352, Math.PI);
    rear.boards(0.836, 2.254, 2.997, 0xb6cf5b, true);
    for (const side of [-1, 1]) {
        rear.place(parts.trim.box(grape, 0.056, 0.566, 0.067).rotateZ(side * 0.5), side * 0.137, 2.79, 0.025);
    }
    rear.trim(grape, 0.642, 0.083, 0.084, 0, 2.576, 0.01);
    front.trim(grape, 1.616, 0.1, 0.126, 0, 1.514, -0.012);
    front.trim(cream, 1.633, 0.057, 0.149, 0, 1.594, -0.01);
    front.boards(halfWidth * 2, 1.61, 2.988, 0xaaca76, true);
    front.roundWindow(2.124, 0.277);
    front.trim(oak, 0.072, 0.31, 0.104, 0, 2.61, 0.023);
    front.place(parts.metal.paint(new SphereGeometry(0.061, 12, 8), copper), 0, 2.644, 0.093);
    roof(parts, center, 0.523, 1.544, 0.878, 1.499, 1.786);

    // 门廊上的小老虎窗。
    const dormer = facade(parts, -0.837, 0.816);
    dormer.boards(0.795, 1.596, 2.139, 0xe57f7c);
    dormer.boards(0.795, 2.139, 2.575, 0xe9998e, true);
    for (const side of [-1, 1]) {
        const cheek = facade(parts, -0.837 + 0.391 * side, 0.523, side * quarterTurn);
        cheek.boards(0.584, 1.601, 2.145, 0xe57f7c);
    }
    dormer.sash(0, 1.967, 0.402, 0.491);
    roof(parts, -0.837, 0.463, 2.058, 0.513, 0.555, 0.925);
}

function addPorch(parts: Finishes) {
    const { trim, metal, siding } = parts;
    const door = facade(parts, -0.583, 0.792);
    door.trim(cream, 0.562, 1.09, 0.088, 0, 0.832, 0.048);
    door.trim(oak, 0.47, 1.028, 0.059, 0, 0.811, 0.093);
    door.trim(0xb45636, 0.389, 0.426, 0.042, 0, 1.045, 0.131);
    door.place(parts.glass.paint(new PlaneGeometry(0.323, 0.371), 0xffffff), 0, 1.045, 0.155);
    door.trim(oak, 0.022, 0.371, 0.018, 0, 1.045, 0.169);
    for (const side of [-1, 1]) {
        door.trim(0xa75841, 0.144, 0.322, 0.035, 0.092 * side, 0.557, 0.123);
        door.trim(oak, 0.103, 0.275, 0.025, 0.092 * side, 0.557, 0.132);
    }
    door.place(metal.paint(new SphereGeometry(0.037, 12, 8), copper), 0.172, 0.755, 0.155);
    door.sash(-0.556, 0.964, 0.286, 0.611, coral);

    siding.box(0x693831, 1.472, 0.202, 0.64).translate(-0.795, 0.176, 1.076);
    trim.box(cream, 1.495, 0.055, 0.667).translate(-0.795, 0.282, 1.089);
    trim.box(grape, 1.511, 0.127, 0.71).translate(-0.795, 1.454, 1.095);
    for (let i = 0; i < 5; i++) {
        parts.shingles
            .box(0x40616f, 1.548, 0.048, 0.176)
            .rotateX(0.245)
            .translate(-0.795, 1.613 - i * 0.034, 0.826 + i * 0.144);
    }
    trim.box(cream, 1.528, 0.056, 0.084).translate(-0.795, 1.439, 1.441);

    // 车木廊柱和栏杆。门前留出台阶开口。
    const post = lathe(
        [
            [0.065, 0],
            [0.065, 0.18],
            [0.045, 0.22],
            [0.045, 0.34],
            [0.062, 0.36],
            [0.037, 0.42],
            [0.033, 0.88],
            [0.054, 0.932],
            [0.048, 0.975],
            [0.074, 1.037],
            [0.074, 1.103],
        ],
        12
    );
    for (const x of [-1.46, -0.943, -0.181]) {
        trim.paint(post.clone(), cream).translate(x, 0.295, 1.339);
        trim.box(mint, 0.144, 0.222, 0.134).translate(x, 0.393, 1.339);
        for (const y of [0.532, 1.228]) trim.drum(coral, 0.056, 0.034).translate(x, y, 1.339);
    }
    for (const side of [-1, 1]) {
        const brace = trim.box(oak, 0.35, 0.056, 0.059);
        brace.rotateZ(side * 0.79).translate(-0.82 - side * 0.523, 1.279, 1.334);
        const rail = trim.box(0xad6344, 0.066, 0.068, 0.517);
        rail.rotateX(0.532).translate(-0.56 + side * 0.397, 0.467, 1.545);
        trim.box(cream, 0.075, 0.334, 0.074).translate(-0.56 + side * 0.397, 0.219, 1.714);
        trim.paint(new SphereGeometry(0.055, 10, 7), copper).translate(-0.56 + side * 0.397, 0.39, 1.714);
    }
    for (const side of [false, true]) {
        const rail = side ? facade(parts, -1.46, 1.063, -quarterTurn) : facade(parts, -1.198, 1.339);
        rail.trim(cream, 0.49, 0.041, 0.054, 0, 0.363, 0);
        rail.trim(coral, 0.497, 0.048, 0.072, 0, 0.695, 0);
        for (let i = -2; i <= 2; i++) rail.trim(cream, 0.034, 0.295, 0.037, 0.082 * i, 0.525, 0);
    }
    for (let step = 0; step < 3; step++) {
        const y = 0.231 - step * 0.088;
        const z = 1.466 + step * 0.114;
        siding.box(oak, 0.79, y, 0.124).translate(-0.565, y / 2, z);
        trim.box(0xefd3a7, 0.823, 0.026, 0.142).translate(-0.565, y, z);
    }
    // 门边的黄铜灯罩和门铃。
    metal.drum(copper, 0.093, 0.068, 0.031).translate(-0.212, 1.231, 0.934);
    metal.drum(0x613932, 0.057, 0.023).translate(-0.212, 1.062, 0.934);
    parts.bulbs.drum(0xffbe6a, 0.046, 0.13, 0.061).translate(-0.212, 1.133, 0.934);
    metal.box(copper, 0.049, 0.086, 0.035).translate(-0.253, 0.774, 0.812);
}

function addStringLights(parts: Finishes) {
    // 相邻廊柱之间的细线自然下垂，灯泡和灯座沿同一条曲线分布。
    function string(from: Vector3, to: Vector3, drop: number, count: number) {
        const mid = from.clone().lerp(to, 0.5);
        mid.y -= drop;
        const line = new CatmullRomCurve3([from, mid, to]);
        parts.metal.paint(new TubeGeometry(line, 16, 0.007, 5, false), 0x5a3924);
        for (let i = 0; i < count; i++) {
            const { x, y, z } = line.getPoint((i + 0.5) / count);
            parts.metal.drum(copper, 0.016, 0.03).translate(x, y - 0.012, z);
            parts.bulbs
                .paint(new SphereGeometry(0.026, 8, 6), i % 2 ? 0xffbe6b : 0xffdd98)
                .scale(1, 1.22, 1)
                .translate(x, y - 0.049, z);
        }
    }
    string(new Vector3(-1.5, 1.446, 1.49), new Vector3(-0.13, 1.446, 1.49), 0.155, 9);
    string(new Vector3(-1.54, 1.422, 0.8), new Vector3(-1.54, 1.422, 1.447), 0.115, 5);
    for (const side of [-1, 1]) {
        string(new Vector3(1.58 * side, 1.584, -1.305), new Vector3(1.58 * side, 1.584, 0.793), 0.124, 12);
    }
}

// 窗下木花箱。叶丛向室外垂落，花瓣围绕不同朝向的花芯展开。
function addPlanters(parts: Finishes) {
    const leaf = new SphereGeometry(1, 5, 3);
    const petal = new SphereGeometry(1, 6, 4);
    function planter(wall: ReturnType<typeof facade>, center: number, y: number, width: number) {
        wall.trim(0x803c2b, width, 0.117, 0.15, center, y, 0.12);
        wall.trim(0xb7673d, width + 0.032, 0.035, 0.179, center, y + 0.043, 0.12);
        for (let i = 0; i < 28; i++) {
            const angle = 2.4 * i;
            const x = center + (i / 27 - 0.5) * width;
            const color = i % 3 === 0 ? 0x4a8829 : i % 3 === 1 ? 0x84ab24 : 0x1e6944;
            wall.place(
                parts.trim
                    .paint(leaf.clone().scale(0.039, 0.092, 0.033), color)
                    .rotateX(angle * 0.73)
                    .rotateZ(angle),
                x,
                y + 0.092 + 0.045 * Math.sin(angle),
                0.192 + 0.036 * Math.cos(angle)
            );
        }
        for (let i = 0; i < 6; i++) {
            const x = center + (i - 2.5) * width * 0.164;
            const h = y + 0.132 + 0.04 * Math.cos(i * 3.74);
            for (let j = 0; j < 5; j++) {
                const bloom = petal
                    .clone()
                    .scale(0.019, 0.028, 0.012)
                    .translate(0, 0.023, 0)
                    .rotateZ(j * 1.257)
                    .rotateX(-0.2);
                wall.place(
                    parts.trim.paint(bloom, i % 3 === 0 ? cream : i % 3 === 1 ? 0xf73540 : 0xff8795),
                    x,
                    h,
                    0.243
                );
            }
            wall.place(parts.trim.paint(petal.clone().scale(0.017, 0.017, 0.017), butter), x, h, 0.251);
        }
    }
    planter(facade(parts, 0.694, 1.294), 0, 1.609, 0.68);
    planter(facade(parts, 0.694, 1.294), 0, 0.55, 0.741);
    planter(facade(parts, -1.204, 1.358), 0, 0.632, 0.522);
    planter(facade(parts, -0.837, 0.816), 0, 1.587, 0.548);
    for (const side of [-1, 1]) {
        const flank = facade(parts, side * 1.48, -0.244, side * quarterTurn);
        planter(flank, side * 0.502, 0.478, 0.61);
        planter(facade(parts, 0, -1.273, Math.PI), side * 0.93, 0.483, 0.65);
    }
}

// 垂藤在窗台附近固定，越过楼板的部分随风弯曲。两种姿态共享顶点，在 GPU 上插值。
function createVines() {
    const leaves = createParts();
    const leaf = new SphereGeometry(1, 6, 4);
    const points = leaf.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
        const u = points.getX(i),
            v = points.getY(i);
        points.setXYZ(i, u * (1 + 0.49 * v), v, 0.17 * points.getZ(i) + 0.36 * Math.abs(u) + 0.4 * v * v);
    }
    leaf.computeVertexNormals();
    function trail(x: number, y: number, z: number, length: number, direction: number, phase: number) {
        const count = Math.ceil(length * 27);
        const stem: Vector3[] = [];
        for (let i = 0; i <= count; i++) {
            const t = i / count;
            const a = phase + i * 2.4;
            const branch = new Vector3(
                x + 0.038 * Math.sin(phase + 6 * t) + direction * t,
                y - length * t,
                z + 0.03 * Math.cos(phase + 4 * t) + 0.052 * t
            );
            stem.push(branch);
            const size = (1.23 - 0.68 * t) * (1 + 0.25 * Math.sin(a));
            const color = i % 3 === 0 ? 0x95bc35 : i % 3 === 1 ? 0x296b35 : 0x59962c;
            const sprig = leaves.paint(leaf.clone(), color);
            sprig
                .scale(0.047 * size, 0.073 * size, 0.061 * size)
                .translate(0, -0.048 * size, 0)
                .rotateZ((i % 2 ? 1 : -1) * (0.74 + 0.3 * Math.sin(1.7 * a)))
                .rotateX(-0.46 + 0.32 * Math.sin(a))
                .rotateY(0.79 * Math.sin(a))
                .translate(branch.x, branch.y, branch.z);
        }
        leaves.paint(new TubeGeometry(new CatmullRomCurve3(stem), count, 0.009, 4, false), 0x496626);
    }
    trail(-1.404, 0.741, 1.521, 0.761, -0.105, 0.25);
    trail(-1.273, 0.69, 1.544, 0.393, 0.036, 3.51);
    trail(0.407, 0.617, 1.486, 0.342, -0.084, 1.72);
    trail(0.924, 0.6, 1.508, 0.763, 0.087, 0.84);
    trail(1.016, 0.619, 1.488, 0.38, 0.123, 4.729);
    for (const side of [-1, 1]) {
        trail(1.651 * side, 0.578, -0.691, 0.674, 0.108 * side, 2.59);
        trail(1.636 * side, 0.545, -0.87, 0.348, 0.101 * side, 0.18);
        trail(0.975 * side, 0.567, -1.508, 0.486, 0.026 * side, 0.59);
    }
    const mesh = leaves.assemble(new MeshStandardMaterial({ vertexColors: true, roughness: 0.67, map: grain }));
    const wind = mesh.geometry.getAttribute("position").clone();
    for (let i = 0; i < wind.count; i++) {
        const t = Math.max(0, 0.6 - wind.getY(i));
        wind.setX(i, wind.getX(i) - 0.246 * t * t);
    }
    mesh.geometry.morphAttributes.position = [wind];
    mesh.updateMorphTargets();
    return mesh;
}

function addChimney(parts: Finishes) {
    const x = -0.36;
    const z = -0.18;
    parts.trim.box(0xb99075, 0.322, 0.944, 0.315).translate(x, 2.778, z);
    for (let row = 0; row < 10; row++) {
        const y = 2.339 + 0.086 * row;
        for (const side of [-1, 1]) {
            const brick = parts.brick.box(row % 3 === 0 ? 0xa95134 : 0xb8543b, 0.169, 0.079, 0.353);
            brick
                .translate(side * 0.089, 0, 0)
                .rotateY((row % 2) * quarterTurn)
                .translate(x, y, z);
        }
    }
    parts.brick.box(0x9e4938, 0.408, 0.091, 0.408).translate(x, 3.191, z);
    parts.trim.box(0xe6b386, 0.434, 0.039, 0.434).translate(x, 3.25, z);
    parts.metal.box(0x48292c, 0.271, 0.022, 0.271).translate(x, 3.272, z);
    for (const r of [0.102, 0.135]) {
        parts.metal
            .paint(new TorusGeometry(r, 0.016, 6, 24), copper)
            .rotateX(quarterTurn)
            .translate(x, 3.28, z);
    }
    return new Vector3(x, 3.28, z);
}

export function createHouse(surfaces: SceneSurfaces) {
    const group = new Group();
    group.position.y = -3.4;
    const parts = createFinishes();
    addShell(parts);
    addBay(parts);
    addPorch(parts);
    const anchor = addChimney(parts).add(group.position);
    addPlanters(parts);
    addStringLights(parts);

    const vines = createVines();
    const windows = createWindows();
    const bulbs = new MeshBasicMaterial({ vertexColors: true });
    const porch = new PointLight(0xffaa4c, 0, 1.73);
    porch.position.set(-0.228, 1.112, 1.052);
    const glow = new PointLight(0xffb453, 0, 1.676);
    glow.position.set(0.68, 1.136, 1.809);
    group.add(
        parts.siding.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.79,
                map: grain,
                bumpMap: grain,
                bumpScale: 0.015,
            })
        ),
        parts.brick.assemble(surfaces.plaster),
        parts.shingles.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                map: grain,
                bumpMap: grain,
                bumpScale: 0.012,
                roughness: 0.81,
            })
        ),
        parts.metal.assemble(new MeshStandardMaterial({ vertexColors: true, metalness: 0.83, roughness: 0.3 })),
        parts.trim.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.58,
                roughnessMap: grain,
                bumpMap: grain,
                bumpScale: 0.006,
            })
        ),
        vines,
        parts.glass.assemble(windows),
        parts.bulbs.assemble(bulbs),
        porch,
        glow
    );

    function update(time: number, night: number) {
        if (vines.morphTargetInfluences)
            vines.morphTargetInfluences[0] = 0.5 + 0.39 * Math.sin(time * 1.63) + 0.11 * Math.cos(time * 3.8);
        windows.emissiveIntensity = 0.048 + night * 1.63;
        bulbs.color.setScalar(0.86 + night * 1.79);
        porch.intensity = night * 0.126;
        glow.intensity = night * 0.093;
    }
    return { group, anchor, update };
}
