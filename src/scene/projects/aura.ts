/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BoxGeometry,
    CatmullRomCurve3,
    Color,
    CylinderGeometry,
    DoubleSide,
    Group,
    MeshStandardMaterial,
    PlaneGeometry,
    PointLight,
    Vector3,
} from "three";
import type { BufferGeometry, Mesh } from "three";
import { createParts, roundedBox } from "../parts";
import { createPrint, grain } from "../surface";

type Parts = ReturnType<typeof createParts>;

const gold = 0xffbf58;
const leather = 0x153d4f;
const pageWidth = 1.92;
const pageDepth = 2.32;

// 左页用层叠的山林剪影做扉页，右页保留真实排版，让缩小后的行距和段落仍清楚。
function printSpread() {
    const { context: ctx, texture } = createPrint(1536, 640);
    ctx.strokeStyle = "#ad7031";
    for (const x of [0, 512, 1024]) {
        const paper = ctx.createRadialGradient(x + 256, 320, 94, x + 256, 320, 418);
        paper.addColorStop(0, "#f4e3c3");
        paper.addColorStop(0.78, "#e8d4a9");
        paper.addColorStop(1, "#caab7a");
        ctx.fillStyle = paper;
        ctx.fillRect(x, 0, 512, 640);
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 30, 30, 452, 580);
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 37, 37, 438, 566);
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(62, 62, 388, 452, [194, 194, 0, 0]);
    ctx.strokeStyle = "#9e5e26";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.clip();
    const sky = ctx.createLinearGradient(0, 60, 0, 320);
    sky.addColorStop(0, "#08394d");
    sky.addColorStop(0.42, "#588893");
    sky.addColorStop(0.72, "#e98d4a");
    sky.addColorStop(1, "#fbe28f");
    ctx.fillStyle = sky;
    ctx.fillRect(62, 62, 388, 452);
    ctx.fillStyle = "#fff5bb";
    ctx.beginPath();
    ctx.arc(248, 258, 64, 0, 2 * Math.PI);
    ctx.fill();

    for (const [i, tint] of ["#a54f39", "#514457", "#113f4f"].entries()) {
        const haze = ctx.createLinearGradient(0, 220 + i * 58, 0, 382 + i * 58);
        haze.addColorStop(0, tint);
        haze.addColorStop(1, "#f6c776");
        ctx.fillStyle = haze;
        ctx.beginPath();
        ctx.moveTo(62, 514);
        for (let x = 62; x <= 450; x += 2) {
            const rise = 94 * Math.abs(Math.cos(x / 168 + 2.1 * i));
            const crest = 335 + i * 67 - rise + 6 * Math.sin(x / 15 + i) + 3 * Math.sin(x / 2.4);
            ctx.lineTo(x, crest);
        }
        ctx.lineTo(450, 514);
        ctx.fill();
    }

    ctx.fillStyle = "#0b3034";
    for (let i = 0; i < 16; i++) {
        const x = i % 2 ? 76 + i * 11 : 430 - i * 11;
        const height = 275 - i * 13 + 58 * Math.cos(i * 2.4);
        ctx.fillRect(x - 3, 514 - height, 6, height);
        for (let j = 0; j < 12; j++) {
            const y = 514 - height * (1 - j * 0.079);
            const width = height * (0.036 + j * 0.012);
            ctx.beginPath();
            ctx.moveTo(x, y - 6);
            ctx.lineTo(x - width, y + height * 0.15);
            ctx.lineTo(x, y + height * 0.088);
            ctx.lineTo(x + width, y + height * 0.16);
            ctx.fill();
        }
    }
    ctx.strokeStyle = "#172f3a";
    ctx.lineWidth = 4;
    for (const [x, y] of [
        [264, 173],
        [310, 143],
        [353, 183],
    ] as const) {
        ctx.beginPath();
        ctx.moveTo(x - 14, y - 8);
        ctx.quadraticCurveTo(x - 4, y - 8, x, y);
        ctx.quadraticCurveTo(x + 3, y - 10, x + 14, y - 11);
        ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = "#874420";
    ctx.textAlign = "center";
    ctx.font = "italic 34px Georgia, serif";
    ctx.fillText("The Amber Woods", 256, 574);
    ctx.font = "bold 42px Georgia, serif";
    ctx.fillText("Chapter One", 768, 124);

    ctx.textAlign = "left";
    ctx.fillStyle = "#2c1b15";
    ctx.font = "26px Georgia, serif";
    const lines = [
        "At dusk the last boat left the harbour.",
        "One by one the windows on the hill",
        "turned gold. From the top of the tower",
        "the sea seemed to go on forever.",
        "    In the woods below us, a narrow",
        "path led down to the shore. There",
        "was still time to catch the last light.",
        "    We took our coats and went out",
        "into the cool air. The pine trees were",
        "already black against the amber sky.",
    ];
    for (const [i, line] of lines.entries()) ctx.fillText(line, 574, 195 + i * 36, 389);

    // 风掀起这一页时，露出下一张纸的排印。
    const following = [
        "The day had begun to fade. A light",
        "swung from a post at the end of the",
        "pier, and the water carried its flame",
        "in a thousand little pieces to our feet.",
        "    I looked back towards the woods.",
        "In all the years since we had left,",
        "the old path had hardly changed.",
        "    There, under the pines, lay the",
        "fallen log where we had spent so many",
        "summer evenings, waiting for the first",
        "stars and the sound of a bell far out",
        "at sea. We sat and waited again.",
    ];
    for (const [i, line] of following.entries()) ctx.fillText(line, 1086, 118 + i * 39, 389);

    texture.anisotropy = 4;
    return texture;
}

// 凸起的书脊和烫金竹节朝向读者，书封的边缘略宽于内页。
function addVolumes(cover: Parts, fittings: Parts, paper: Parts) {
    const volumes = [
        { tint: 0x883031, width: 3.23, depth: 2.13, height: 0.36, angle: -0.17, base: 0 },
        { tint: 0x206258, width: 3.12, depth: 2.06, height: 0.31, angle: 0.11, base: 0.36 },
    ];
    for (const { tint, width, depth, height, angle, base } of volumes) {
        const mid = base + height / 2;
        const front = depth / 2 - 0.06;
        for (const y of [base + 0.025, base + height - 0.025]) {
            cover
                .paint(roundedBox(width, 0.05, depth, 0.022, 3), tint)
                .translate(0, y, 0)
                .rotateY(angle);
        }

        const block = paper
            .paint(new BoxGeometry(width - 0.11, height - 0.1, depth - 0.16, 1, 18, 1), 0xeac897)
            .translate(0, mid, 0)
            .rotateY(angle);
        const cuts = block.getAttribute("position");
        const edges = block.getAttribute("color");
        const edgeColor = new Color();
        for (let i = 0; i < cuts.count; i++) {
            const row = (cuts.getY(i) - mid) / (height - 0.1);
            edgeColor.setHex(0xfbe2b2).multiplyScalar(0.89 - 1.7 * row * row + 0.19 * Math.cos(row * 48));
            edges.setXYZ(i, edgeColor.r, edgeColor.g, edgeColor.b);
        }

        // 书脊的皮面在上下接缝处收暗，烫金饰带下面压出四条凸棱。
        const spine = cover
            .paint(new CylinderGeometry(height / 2, height / 2, width, 14, 50, false, -Math.PI / 2, Math.PI), tint)
            .scale(1, 1, 0.66)
            .rotateZ(Math.PI / 2)
            .translate(0, mid, front);
        const positions = spine.getAttribute("position");
        const colors = spine.getAttribute("color");
        const uv = spine.getAttribute("uv");
        const dye = new Color();
        for (let i = 0; i < positions.count; i++) {
            const x = Math.abs(positions.getX(i)) / width;
            const y = (positions.getY(i) - mid) / height;
            const ridge = Math.min(Math.abs(x - 0.44), Math.abs(x - 0.3));
            if (ridge < 0.01) positions.setZ(i, positions.getZ(i) + 0.016);
            dye.setHex(tint).multiplyScalar((1.27 - 3.7 * y * y) * (ridge < 0.03 ? 0.59 : 1));
            colors.setXYZ(i, dye.r, dye.g, dye.b);
            uv.setY(i, uv.getY(i) * 3);
        }
        spine.computeVertexNormals();
        spine.rotateY(angle);

        for (const x of [-0.44, -0.3, 0.3, 0.44]) {
            const radius = height / 2 + 0.024;
            fittings
                .paint(new CylinderGeometry(radius, radius, 0.036, 14, 1, true, -1.11, 2.22), gold)
                .scale(1, 1, 0.67)
                .rotateZ(Math.PI / 2)
                .translate(width * x, mid, front)
                .rotateY(angle);
        }
        for (const x of [-0.37, 0, 0.37]) {
            fittings
                .paint(roundedBox(0.084, 0.084, 0.023, 0.011, 3), gold)
                .rotateZ(Math.PI / 4)
                .translate(width * x, mid, front + height * 0.33)
                .rotateY(angle);
        }
        for (const side of [-1, 1]) {
            fittings
                .box(gold, width * 0.47, 0.012, 0.022)
                .translate(0, mid + side * height * 0.208, front + height * 0.3)
                .rotateY(angle);
        }
    }

    // 黄铜书托在后侧撑住两块书封，让书页朝向读者。
    for (const side of [-1, 1]) {
        fittings.paint(roundedBox(0.15, 0.366, 0.168, 0.032), gold).translate(side * 0.927, 0.851, -0.765);
    }
}

// 预计算风吹时的曲面。动画只需更新权重，顶点与法线由 GPU 插值。
function setWindPose(mesh: Mesh, raised: BufferGeometry) {
    raised.computeVertexNormals();
    mesh.geometry.morphAttributes.position = [raised.getAttribute("position")];
    mesh.geometry.morphAttributes.normal = [raised.getAttribute("normal")];
    mesh.updateMorphTargets();
}

function createBookStack() {
    const cover = createParts();
    const brass = createParts();
    const paper = createParts();
    const printed = createParts();
    const loose = createParts();

    cover.drum(leather, 0.112, 2.53, 0.112, 24).rotateX(Math.PI / 2);
    const board = roundedBox(2.19, 0.12, 2.51, 0.044);
    const corner = roundedBox(0.22, 0.144, 0.25, 0.028, 3);

    for (const side of [-1, 1]) {
        const tilt = side * 0.044;
        cover
            .paint(board.clone(), leather)
            .translate(side * 1.095, 0, 0)
            .rotateZ(tilt);
        cover
            .box(0x286276, 2.12, 0.025, 2.44)
            .translate(side * 1.08, 0.071, 0)
            .rotateZ(tilt);
        for (const end of [-1, 1]) {
            brass
                .paint(corner.clone(), gold)
                .translate(side * 2.095, 0, end * 1.143)
                .rotateZ(tilt);
            brass
                .box(gold, 2.05, 0.014, 0.013)
                .translate(side * 1.04, 0, end * 1.256)
                .rotateZ(tilt);
        }

        // 贴图从左至右依次是扉页、活动页和下一页。只有活动页需要单独绘制。
        function pages(
            width: number,
            bottom: number,
            thickness: number,
            lift: number,
            tint: number,
            plate?: 0 | 1 | 2
        ) {
            const layers = thickness > 0.1 ? 24 : 1;
            const batch = plate === undefined ? paper : plate === 1 ? loose : printed;
            const sheet = batch.paint(new BoxGeometry(width, thickness, pageDepth, 30, layers, 8), tint);
            const points = sheet.getAttribute("position");
            const colors = sheet.getAttribute("color");
            const uv = sheet.getAttribute("uv");
            const color = new Color();

            // 从书脊往外，纸叠逐渐蓬松，最上面的几张纸在靠近书角处卷起。
            for (let i = 0; i < points.count; i++) {
                const u = 0.5 + (side * points.getX(i)) / width;
                const z = points.getZ(i);
                const t = 0.5 + points.getY(i) / thickness;
                const row = Math.round(layers * t);
                const edge = layers > 1 ? 0.007 * Math.sin(4.9 * row) : 0;
                const arch = (1 - Math.exp(-8 * u)) * (1 - 0.88 * u);
                const curl = u * (0.68 + 0.32 * u - 0.17 * side * z) + 0.12 * Math.sin(2 * Math.PI * u);
                const h = bottom + t * thickness;
                points.setXYZ(
                    i,
                    side * u * (width + edge),
                    h + 0.097 * u + 0.53 * h * arch + lift * curl,
                    z * (1 + edge)
                );
                if (plate !== undefined) uv.setXY(i, (plate + (side < 0 ? 1 - u : u)) / 3, 0.5 - z / pageDepth);

                // 书口的阴影落在相邻纸张之间，靠近封面的纸叠也更暗。
                const layerShade =
                    layers > 1
                        ? (0.68 + 0.4 * t) * (row % 2 ? 0.59 + 0.18 * Math.sin(row * 8 + u * 3) : 1)
                        : 0.64 + 0.36 * t;
                const shade = 1 - 0.63 * Math.exp(-u * 7);
                color.setHex(tint).multiplyScalar(layerShade * shade);
                colors.setXYZ(i, color.r, color.g, color.b);
            }
            sheet.computeVertexNormals();
        }

        pages(2.09, 0.087, 0.28, 0, 0xeac593);
        pages(2.073, 0.367, 0.048, 0.014, 0xffe8b5);
        pages(2.047, 0.415, 0.026, 0.065, 0xf2d79d);
        pages(2.012, 0.441, 0.017, 0.128, 0xffedc9);
        if (side < 0) {
            pages(1.97, 0.458, 0.012, 0.204, 0xffdfaf);
            pages(pageWidth, 0.47, 0.012, 0.34, 0xffffff, 0);
        } else {
            pages(1.97, 0.458, 0.012, 0.204, 0xfff1d6, 2);
            pages(pageWidth, 0.47, 0.012, 0.3, 0xffffff, 1);
        }
    }

    const paperGrain = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, map: grain });
    const binding = new MeshStandardMaterial({
        vertexColors: true,
        map: grain,
        bumpMap: grain,
        bumpScale: 0.032,
        roughness: 0.46,
    });
    const metal = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.29,
        metalness: 0.69,
        roughnessMap: grain,
    });
    const print = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        map: printSpread(),
        bumpMap: grain,
        bumpScale: 0.009,
    });

    // 右页绕着书脊掀起，离书脊越远，纸角卷得越高。
    const leaf = loose.assemble(print);
    const raised = leaf.geometry.clone();
    const p = raised.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i) - 0.482;
        const angle = (0.21 + 0.14 * x) * (1 - 0.32 * p.getZ(i));
        p.setX(i, x * Math.cos(angle) - y * Math.sin(angle));
        p.setY(i, 0.482 + x * Math.sin(angle) + y * Math.cos(angle));
    }
    setWindPose(leaf, raised);

    const book = new Group();
    book.add(cover.assemble(binding), brass.assemble(metal), paper.assemble(paperGrain), printed.assemble(print), leaf);
    book.scale.set(0.837, 1, 0.89);
    book.position.y = 0.932;
    book.rotation.x = 0.155;

    const boards = createParts();
    const fittings = createParts();
    const edges = createParts();
    addVolumes(boards, fittings, edges);
    const stack = new Group();
    const ribbon = createRibbon();
    stack.add(boards.assemble(binding), fittings.assemble(metal), edges.assemble(paperGrain), book, ribbon);
    return { stack, leaf, ribbon };
}

function createRibbon() {
    // 织带沿着三本书的书脊自然垂下，末端留出燕尾缺口。
    const path = new CatmullRomCurve3([
        new Vector3(0, 1.22, 1.036),
        new Vector3(0.004, 1.21, 1.12),
        new Vector3(0.025, 1.108, 1.164),
        new Vector3(0.068, 0.68, 1.182),
        new Vector3(0.119, 0.47, 1.162),
        new Vector3(0.198, 0.241, 1.204),
        new Vector3(0.24, 0.115, 1.226),
        new Vector3(0.33, -0.217, 1.286),
    ]);
    const silk = createParts();
    const ribbon = silk.paint(new PlaneGeometry(1, 1, 12, 48), 0xb11821);
    const points = ribbon.getAttribute("position");
    const raised = ribbon.clone();
    const bent = raised.getAttribute("position");
    const colors = ribbon.getAttribute("color");
    const uv = ribbon.getAttribute("uv");
    const color = new Color();
    for (let i = 0; i < points.count; i++) {
        const edge = points.getX(i);
        const t = 0.5 - points.getY(i);
        const u = t - (0.5 - Math.abs(edge)) * Math.max(0, t - 0.83) * 0.72;
        const p = path.getPoint(u);
        const fold = 0.012 * Math.cos(edge * 8 + u * 6);
        const x = p.x + 0.202 * edge;
        const y = p.y + 0.016 * edge;
        const z = p.z - 0.03 * edge + fold;
        points.setXYZ(i, x, y, z);

        // 前段压在书页下，只有垂出书底的部分会在风中抬起。
        const swing = Math.max(0, (u - 0.62) / 0.38) ** 2;
        bent.setXYZ(i, x - 0.088 * swing, y + 0.031 * swing, z + 0.086 * swing);

        // 横向拉开凹凸纹理，让细密的纬线沿着金边排列。
        uv.setXY(i, 0.23 * edge, 1.93 * u);
        color
            .setHex(Math.abs(edge) > 0.4 && Math.abs(edge) < 0.48 ? gold : 0xbd101e)
            .multiplyScalar(1 + 18 * fold + 0.19 * Math.sin(11 * u));
        colors.setXYZ(i, color.r, color.g, color.b);
    }
    ribbon.computeVertexNormals();

    const mesh = silk.assemble(
        new MeshStandardMaterial({
            vertexColors: true,
            side: DoubleSide,
            roughness: 0.46,
            map: grain,
            bumpMap: grain,
            bumpScale: 0.009,
        })
    );
    setWindPose(mesh, raised);
    return mesh;
}

export function createAura() {
    const group = new Group();
    const { stack, leaf, ribbon } = createBookStack();
    stack.position.set(0, -1.02, 0.04);
    stack.rotation.y = 0.125;
    stack.scale.set(1.403, 1, 1.29);

    // 暖光从左上方照向书面，翻起的纸角保留天光的冷色。
    const light = new PointLight(0xffbc69, 0, 5);
    light.position.set(-1.75, 2.37, 1.068);
    group.add(stack, light);

    function update(time: number, night: number) {
        light.intensity = 0.19 + 7.1 * night;

        // 微风间歇掀起纸角，大部分时间纸页贴近书面。
        const breeze = 0.5 + 0.32 * Math.cos(time * 1.22 - 0.38) + 0.18 * Math.cos(time * 1.94 + 0.63);
        if (leaf.morphTargetInfluences) leaf.morphTargetInfluences[0] = 0.035 + 0.575 * breeze * breeze;
        if (ribbon.morphTargetInfluences) {
            ribbon.morphTargetInfluences[0] = breeze * (0.82 + 0.18 * Math.cos(3.12 * time));
        }
    }
    update(0, 0);
    return { group, update };
}
