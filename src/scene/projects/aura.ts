/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BoxGeometry,
    CatmullRomCurve3,
    Color,
    DoubleSide,
    Group,
    Mesh,
    MeshStandardMaterial,
    PlaneGeometry,
    PointLight,
    SphereGeometry,
    TorusGeometry,
    Vector3,
} from "three";
import { createParts, roundedBox } from "../parts";
import { createPrint, grain } from "../surface";
import { tabletop } from "./base";

const gold = 0xffbf58;
const leather = 0x153d4f;
const pageWidth = 1.92;
const pageDepth = 2.32;

// 同一张展开图印在左右两页，书口和书脊的阴影由纸面本身产生。
function printAtlas() {
    const { context: ctx, texture } = createPrint(1024, 640);
    ctx.fillStyle = "#ffefd0";
    ctx.fillRect(0, 0, 1024, 640);
    ctx.strokeStyle = "#ad7031";
    for (const x of [0, 512]) {
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 30, 30, 452, 580);
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 37, 37, 438, 566);
    }

    // 铜版星图的同心刻度、经线与星群。
    ctx.save();
    ctx.translate(256, 308);
    const circle = (radius: number) => {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, 2 * Math.PI);
        ctx.stroke();
    };
    ctx.lineWidth = 6;
    circle(183);
    ctx.fillStyle = "#193f59";
    ctx.fill();
    ctx.strokeStyle = "#e9b965";
    ctx.lineWidth = 1.4;
    for (const r of [60, 120, 160, 173]) circle(r);
    for (let i = 0; i < 120; i++) {
        ctx.rotate(Math.PI / 60);
        ctx.beginPath();
        ctx.moveTo(0, i % 10 === 0 ? 0 : 164);
        ctx.lineTo(0, 174);
        ctx.stroke();
    }
    ctx.fillStyle = "#ffedac";
    for (let i = 0; i < 94; i++) {
        const r = 155 * Math.sqrt(i / 94);
        ctx.beginPath();
        ctx.arc(r * Math.sin(i * 8.26), r * Math.cos(i * 8.26), i % 7 === 0 ? 5 : 2, 0, 2 * Math.PI);
        ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#844a22";
    ctx.textAlign = "center";
    ctx.font = "italic 34px Georgia, serif";
    ctx.fillText("The Night Sky", 256, 98);
    ctx.fillText("I   ·   The Observatory", 768, 110);
    ctx.font = "21px Georgia, serif";
    ctx.fillText("P L A T E    I", 256, 552);

    // 用实际的排印保留字间空隙和行末的参差，缩小时由 mipmap 过滤。
    ctx.textAlign = "left";
    ctx.fillStyle = "#423128";
    ctx.font = "22px Georgia, serif";
    const lines = [
        "At dusk the last boat left the harbour.",
        "One by one the windows on the hill",
        "turned gold. From the top of the tower",
        "the sea seemed to go on forever.",
        "     We opened the atlas on the old oak",
        "table and traced the narrow path of",
        "the moon between the islands of light.",
        "The brass wheels began to turn.",
        "     A small blue world rose from the",
        "fold in the paper. Round it sailed a",
        "fleet of little moons, each following",
        "a line as fine as a golden thread.",
    ];
    for (const [i, line] of lines.entries()) ctx.fillText(line, 574, 169 + i * 33, 389);

    texture.anisotropy = 4;
    return texture;
}

function createBook() {
    const cover = createParts();
    const brass = createParts();
    const paper = createParts();
    const print = createParts();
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

        // 从书脊往外，纸叠逐渐蓬松，最上面的几张纸在靠近书角处卷起。
        function pages(width: number, bottom: number, thickness: number, lift: number, tint: number, printed = false) {
            const layers = thickness > 0.1 ? 24 : 1;
            const sheet = (printed ? print : paper).paint(
                new BoxGeometry(width, thickness, pageDepth, 30, layers, 8),
                tint
            );
            const points = sheet.getAttribute("position");
            const colors = sheet.getAttribute("color");
            const uv = sheet.getAttribute("uv");
            const color = new Color();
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
                if (printed) uv.setXY(i, 0.5 + 0.5 * side * u, 0.5 - z / pageDepth);
                const layerShade = layers > 1 && row % 2 ? 0.67 + 0.08 * Math.sin(row * 8) : 1;
                color.setHex(tint).multiplyScalar(layerShade * (1 - 0.55 * Math.exp(-u * 8)));
                colors.setXYZ(i, color.r, color.g, color.b);
            }
            sheet.computeVertexNormals();
        }
        pages(2.09, 0.087, 0.28, 0, 0xeac593);
        pages(2.073, 0.367, 0.048, 0.014, 0xffe8b5);
        pages(2.047, 0.415, 0.026, 0.065, 0xf2d79d);
        pages(2.012, 0.441, 0.017, 0.128, 0xffedc9);
        pages(1.97, 0.458, 0.012, 0.204, 0xffdfaf);
        pages(pageWidth, 0.47, 0.012, side < 0 ? 0.34 : 0.3, 0xffffff, true);
    }
    const book = new Group();
    book.add(
        cover.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                map: grain,
                bumpMap: grain,
                bumpScale: 0.032,
                roughness: 0.58,
            })
        ),
        brass.assemble(new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.78 })),
        paper.assemble(new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, map: grain })),
        print.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.9,
                map: printAtlas(),
                bumpMap: grain,
                bumpScale: 0.009,
            })
        )
    );
    return book;
}

function createRibbon() {
    // 织带从书口滑到台面，再沿镶边垂下。末端的缺口随弧线一起弯曲。
    const path = new CatmullRomCurve3([
        new Vector3(0, -0.47, 1.14),
        new Vector3(0.03, -0.48, 1.27),
        new Vector3(0.1, -0.57, 1.33),
        new Vector3(0.16, -0.91, 1.36),
        new Vector3(0.22, -1.005, 1.45),
        new Vector3(0.36, -1.004, 1.75),
        new Vector3(0.43, -1.056, 1.831),
        new Vector3(0.52, -1.307, 1.854),
    ]);
    const silk = createParts();
    const ribbon = silk.paint(new PlaneGeometry(1, 1, 8, 30), 0xb11821);
    const points = ribbon.getAttribute("position");
    const colors = ribbon.getAttribute("color");
    const color = new Color();
    for (let i = 0; i < points.count; i++) {
        const edge = points.getX(i);
        const t = 0.5 - points.getY(i);
        const u = t - (0.5 - Math.abs(edge)) * Math.max(0, t - 0.83) * 0.72;
        const p = path.getPoint(u);
        points.setXYZ(i, p.x + 0.24 * edge, p.y + 0.008 * edge, p.z - 0.06 * edge);
        color.setHex(Math.abs(edge) === 0.375 ? gold : 0xc52126).multiplyScalar(1 + edge * 0.34);
        colors.setXYZ(i, color.r, color.g, color.b);
    }
    ribbon.computeVertexNormals();
    return silk.assemble(
        new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.48, map: grain })
    );
}

function createOrrery() {
    const frame = createParts();
    const brass = new MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.81 });
    const enamel = new MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.26, metalness: 0.15 });
    const axis = new Group();
    axis.position.set(-0.067, 0.825, -0.39);
    axis.rotation.y = 0.27;

    // 书缝里的转轴、带刻度的子午环和两道黄铜轨道。
    frame.drum(0xac6332, 0.064, 1.07, 0.05, 20).translate(0, -0.61, 0);
    for (const y of [-0.87, -0.79, -0.46]) frame.drum(gold, 0.102, 0.053, 0.099, 24).translate(0, y, 0);
    frame.paint(new TorusGeometry(0.84, 0.031, 8, 80), gold);
    for (let i = 0; i < 48; i++) {
        const h = i % 4 === 0 ? 0.106 : 0.055;
        frame
            .box(gold, 0.018, h, 0.028)
            .translate(0, 0.84 - h / 2, 0)
            .rotateZ((i * Math.PI) / 24);
    }
    frame.paint(new SphereGeometry(0.065, 14, 8), gold).translate(0, 0.9, 0);
    axis.add(frame.assemble(brass));

    function orbit(radius: number, inclination: number, size: number, tint: number, rings: boolean) {
        const path = createParts();
        const planet = createParts();
        path.paint(new TorusGeometry(radius, 0.017, 6, 88), gold).rotateX(Math.PI / 2);
        const globe = planet.paint(new SphereGeometry(size, 36, 24), tint);
        const points = globe.getAttribute("position");
        const colors = globe.getAttribute("color");
        const color = new Color();
        const cream = new Color(0xffe2af);
        for (let i = 0; i < points.count; i++) {
            const latitude = points.getY(i) / size;
            const wind = Math.sin((7 * points.getZ(i)) / size + latitude * 6);
            const band = 0.5 + 0.5 * Math.sin(17 * latitude + wind * 0.52);
            color.setHex(tint).lerp(cream, 0.34 * band ** 4);
            colors.setXYZ(i, color.r, color.g, color.b);
        }
        globe.rotateZ(-0.36).translate(radius, 0, 0);
        if (rings) {
            for (const r of [1.37, 1.61]) {
                path.paint(new TorusGeometry(r * size, 0.024, 7, 48), gold)
                    .rotateX(1.38)
                    .rotateZ(-0.36)
                    .translate(radius, 0, 0);
            }
        }
        const arm = new Group();
        arm.add(path.assemble(brass), planet.assemble(enamel));
        const plane = new Group();
        plane.rotation.z = inclination;
        plane.add(arm);
        axis.add(plane);
        return arm;
    }
    const inner = orbit(1.16, -0.235, 0.154, 0xda5427, false);
    const outer = orbit(1.81, 0.135, 0.26, 0x176186, true);
    const sun = new Mesh(
        new SphereGeometry(0.38, 40, 24),
        new MeshStandardMaterial({
            color: 0xffb126,
            roughness: 0.35,
            map: grain,
            bumpMap: grain,
            bumpScale: 0.027,
            emissive: 0xff901c,
            emissiveMap: grain,
        })
    );
    const light = new PointLight(0xffad48, 1, 3.2);
    axis.add(sun, light);

    function update(time: number, night: number) {
        inner.rotation.y = Math.PI + 0.34 + 0.22 * time;
        outer.rotation.y = -0.18 + 0.126 * time;
        sun.rotation.y = 0.12 * time;
        sun.material.emissiveIntensity = 0.46 + 1.45 * night;
        light.intensity = 0.42 + 1.55 * night;
    }
    return { axis, update };
}

export function createAura() {
    const group = new Group();
    const book = createBook();
    book.position.y = tabletop.y + 0.24;
    book.rotation.set(0.175, 0.17, 0, "YXZ");
    const ribbon = createRibbon();
    ribbon.rotation.y = book.rotation.y;
    const orrery = createOrrery();
    group.add(book, ribbon, orrery.axis);
    orrery.update(0, 0);
    return { group, update: orrery.update };
}
