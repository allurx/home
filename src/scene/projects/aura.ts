/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BoxGeometry,
    BufferGeometry,
    Color,
    Data3DTexture,
    DoubleSide,
    Float32BufferAttribute,
    Group,
    LinearFilter,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    RedFormat,
    RepeatWrapping,
    ShaderMaterial,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { createParts } from "../parts";
import { grain } from "../surface";

const gold = 0xf6b345;
const topWidth = 1.84;

function pageHeight(x: number, z: number, width: number, lift: number) {
    const u = Math.abs(x) / width;
    const arch = 0.18 * (1 - Math.exp(-9 * u)) * (1 - 0.81 * u);
    const curl = u + 0.19 * Math.sin(u * Math.PI * 2) - (x / width) * z * 0.14 + u * u * z * z * 0.12;
    return 0.31 * u + arch + lift * curl;
}

function createBook() {
    const cover = createParts();
    const brass = createParts();
    const { paint, assemble } = createParts();
    const leather = 0x383369;
    cover.drum(leather, 0.184, 2.34).rotateX(Math.PI / 2);
    for (const z of [-1.12, -0.86, 0.86, 1.12]) {
        brass
            .drum(gold, 0.196, 0.045)
            .rotateX(Math.PI / 2)
            .translate(0, 0, z);
    }

    const board = mergeVertices(new RoundedBoxGeometry(2.17, 0.15, 2.28, 2, 0.045));
    const corner = mergeVertices(new RoundedBoxGeometry(0.16, 0.172, 0.21, 1, 0.032));
    for (const side of [-1, 1]) {
        const angle = side * 0.145;
        cover
            .paint(new BufferGeometry().copy(board), leather)
            .translate(side * 1.08, 0, 0)
            .rotateZ(angle);
        cover
            .box(0x76659b, 2.13, 0.036, 2.24)
            .translate(side * 1.08, 0.091, 0)
            .rotateZ(angle);
        for (const z of [-1, 1]) {
            brass
                .paint(new BufferGeometry().copy(corner), gold)
                .translate(side * 2.1, 0.002, z * 1.047)
                .rotateZ(angle);
            brass
                .box(gold, 2.03, 0.015, 0.012)
                .translate(side * 1.076, 0.015, z * 1.143)
                .rotateZ(angle);
        }

        // 书脊压实，越往外纸页越松。每层用一块分段的薄长方体保留前缘厚度。
        function pages(width: number, height: number, thickness: number, lift: number, color: number) {
            const layers = thickness > 0.1 ? 12 : 1;
            const sheet = paint(new BoxGeometry(width, thickness, 2.04, 24, layers, 6), color);
            const vertices = sheet.getAttribute("position");
            const colors = sheet.getAttribute("color");
            const paper = new Color(color);
            const crease = new Color(0xa57454);
            const shade = new Color();
            for (let i = 0; i < vertices.count; i++) {
                const x = vertices.getX(i) + side * width * 0.5;
                const z = vertices.getZ(i);
                const y = height + pageHeight(x, z, width, lift);
                const row = Math.round((vertices.getY(i) / thickness + 0.5) * layers);
                const trim = layers > 1 ? 0.004 * Math.sin(row * 3.8) : 0;
                vertices.setXYZ(i, x, vertices.getY(i) + y, z * (1 + trim));

                // 折痕在书脊附近最深。厚纸叠的断面按纸层明暗交替。
                const edge = layers > 1 && row % 2 ? 0.46 + 0.12 * Math.cos(row * 7) : 0;
                shade.lerpColors(paper, crease, edge + 0.51 * Math.exp(-Math.abs(x) * 6));
                colors.setXYZ(i, shade.r, shade.g, shade.b);
            }
            sheet.computeVertexNormals();
        }
        pages(2.065, 0.225, 0.22, 0, 0xffedca);
        pages(2.035, 0.37, 0.077, 0, 0xffe2ad);
        pages(2.015, 0.426, 0.035, 0.084, 0xffebc6);
        pages(1.965, 0.45, 0.022, 0.232, 0xffe2c4);
        const lift = side > 0 ? 0.39 : 0.47;
        pages(topWidth, 0.469, 0.018, lift, 0xfff5de);

        // 章节装饰和墨线沿最上层纸面的弧度排布。
        function imprint(x: number, z: number, length: number, depth: number, tint: number, angle = 0) {
            const mark = paint(new PlaneGeometry(length, depth, Math.ceil(length * 10)), tint);
            mark.rotateX(-Math.PI / 2)
                .rotateY(angle)
                .translate(x, 0, z);
            const positions = mark.getAttribute("position");
            for (let i = 0; i < positions.count; i++) {
                positions.setY(i, 0.49 + pageHeight(positions.getX(i), positions.getZ(i), topWidth, lift));
            }
            mark.computeVertexNormals();
        }
        const center = side * 0.94;
        for (let line = 0; line < 6; line++) {
            const end = line === 5 ? 0.27 * side : 0.63;
            let x = line === 0 ? -0.47 : -0.63;
            while (x < end - 0.06) {
                const width = Math.min(end - x, 0.21 + 0.109 * Math.sin(line * 5 + x * 17 + side));
                imprint(center + x + width / 2, -0.15 + line * 0.165, width, 0.041, 0x947a64);
                x += width + 0.035;
            }
        }
        imprint(center, -0.55, 0.19, 0.19, 0xc08531, Math.PI / 4);
        for (const offset of [-0.41, 0.41]) imprint(center + offset, -0.55, 0.35, 0.036, 0xb3792d);
    }
    const book = new Group();
    book.add(
        cover.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.76,
                map: grain,
                bumpMap: grain,
                bumpScale: 0.025,
            })
        ),
        brass.assemble(new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.36 })),
        assemble(new MeshLambertMaterial({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: 0.009 }))
    );
    return book;
}

function createSky() {
    const { drum, paint, assemble } = createParts();
    const moon = paint(new BoxGeometry(1, 1, 0.11, 6, 24), gold);
    const points = moon.getAttribute("position");
    const colors = moon.getAttribute("color");
    for (let i = 0; i < points.count; i++) {
        const v = points.getY(i) * 2;
        const outer = Math.sqrt(1 - v * v);
        const inner = 0.48 * (1 - v * v);
        const u = points.getX(i) + 0.5;
        const bevel = Math.sin(u * Math.PI) * outer;
        points.setX(i, 0.2 - 0.44 * (outer + u * (inner - outer)));
        points.setZ(i, points.getZ(i) * (0.55 + bevel));
        colors.setXYZ(i, 1, 0.35 + 0.48 * u, 0.04 + 0.31 * u * u);
    }
    moon.computeVertexNormals();
    moon.rotateZ(0.5).rotateY(0.32).translate(2.21, 1.27, -1.05);

    function star(x: number, y: number, z: number, size: number) {
        for (let i = 0; i < 4; i++) {
            const length = size * (i % 2 ? 0.72 : 1);
            drum(0xffc728, size * 0.35, length, 0, 4)
                .translate(0, length * 0.5, 0)
                .rotateZ((i * Math.PI) / 2)
                .rotateY(0.36)
                .translate(x, y, z);
        }
    }
    star(-2.49, 0.87, 0.12, 0.27);
    star(-1.35, 1.67, 0.05, 0.13);
    star(-0.38, 1.54, -0.24, 0.27);
    star(0.38, 1.67, -0.3, 0.13);
    star(2.49, 0.75, 0.12, 0.2);
    const sky = assemble(
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.22, emissive: 0xffa523 })
    );
    sky.castShadow = false;
    return sky;
}

// 在书下的一小片区域采样云雾厚度。三维噪声在本地一次生成，首帧不依赖异步图片加载。
function createCloudBank() {
    let seed = 7351;
    const values = new Uint8Array(32 ** 3);
    for (let i = 0; i < values.length; i++) {
        seed = Math.imul(1664525, seed) + 1013904223;
        values[i] = seed >>> 24;
    }
    const noise = new Data3DTexture(values, 32, 32, 32);
    noise.format = RedFormat;
    noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping;
    noise.magFilter = noise.minFilter = LinearFilter;
    noise.needsUpdate = true;

    const night = { value: 0 };
    const material = new ShaderMaterial({
        uniforms: { noiseMap: { value: noise }, night },
        transparent: true,
        depthWrite: false,
        vertexShader: `
            varying vec2 plane;
            void main() {
                plane = position.xy;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            }`,
        fragmentShader: `
            uniform highp sampler3D noiseMap;
            uniform float night;
            varying vec2 plane;

            float density(vec3 p) {
                vec3 q = p * vec3(.35, 1.02, .92);
                vec3 uv = p * .081 + .27;
                float billow = texture(noiseMap, uv).r
                    + .5 * texture(noiseMap, uv * 2.25).r
                    + .26 * texture(noiseMap, uv * 5.).r
                    + .14 * texture(noiseMap, uv * 11.).r;
                return smoothstep(.04, .77, 1.04 - dot(q,q) + (billow - 1.) * .91);
            }

            void main() {
                float fade = 1. - smoothstep(.72,1., length(plane * vec2(.306,.823)));
                if (fade <= 0.) discard;
                vec4 mist = vec4(0.);
                vec3 shade = mix(vec3(.23,.18,.43), vec3(.048,.037,.17), night);
                vec3 light = mix(vec3(1.,.95,1.), vec3(.93,.61,.94), night);
                // 沿视线从近到远累积。向左上光源再采样一次，分出受光的薄边和背光的云团。
                for(int i = 0; i < 12; i++) {
                    vec3 p = vec3(plane, 1.1 - float(i) * .2);
                    float d = density(p);
                    if (d <= 0.) continue;
                    float lit = .38 + p.y * .38 + .84 * (d - density(p + vec3(-.14,.16,.08)));
                    float opacity = .58 * d;
                    mist += (1. - mist.a) * opacity * vec4(mix(shade, light, clamp(lit, 0., 1.)), 1.);
                    if (mist.a > .99) break;
                }
                mist.rgb += vec3(.28,.17,.045) * night * mist.a * exp(-dot(plane,plane) * 1.8);
                gl_FragColor = vec4(mist.rgb / max(.001,mist.a), mist.a * fade);
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new Mesh(new PlaneGeometry(6.56, 2.44), material);
    mesh.position.set(-0.06, -0.74, -0.16);
    mesh.rotation.y = 0.29;
    return { mesh, night };
}

export function createAura() {
    const group = new Group();
    const book = createBook();
    book.scale.setScalar(0.92);
    const sky = createSky();
    const mist = createCloudBank();
    const ribbon = new Mesh(
        new PlaneGeometry(0.19, 1.1, 6, 22),
        new MeshStandardMaterial({
            vertexColors: true,
            side: DoubleSide,
            roughness: 0.43,
            emissive: 0xff8516,
            map: grain,
        })
    );
    const cloth = ribbon.geometry.getAttribute("position");
    const uv = ribbon.geometry.getAttribute("uv");
    const silk = new Float32BufferAttribute(new Float32Array(cloth.count * 3), 3);
    for (let i = 0; i < silk.count; i++) {
        const edge = Math.abs(uv.getX(i) - 0.5);
        const color = new Color(edge === 0.5 ? 0xffd576 : 0xf69a24);
        silk.setXYZ(i, color.r, color.g, color.b);
    }
    ribbon.geometry.setAttribute("color", silk);
    book.add(ribbon);
    group.add(mist.mesh, book, sky);

    function update(time: number, night: number) {
        book.position.y = Math.sin(time * 1.5) * 0.064;
        book.rotation.set(0.125, 0.23, Math.cos(time) * 0.034, "YXZ");
        sky.position.y = Math.sin(time * 1.4 + 1) * 0.045;
        sky.material.emissiveIntensity = 0.18 + night * 0.79;
        mist.night.value = night;
        ribbon.material.emissiveIntensity = 0.06 + night * 0.23;

        // 书签夹在书脊上端，越靠近末梢，风对它的影响越大。
        for (let i = 0; i < cloth.count; i++) {
            const edge = uv.getX(i) - 0.5;
            const length = 1 - uv.getY(i);
            const u = length - (0.5 - Math.abs(edge)) * Math.max(0, length - 0.8) * 0.74;
            const wave = Math.sin(u * 7 - time * 2.5);
            const x = 0.19 * edge * Math.cos(u) + u * u * 0.89;
            const y = 0.47 - u * 1.2 + 0.19 * edge * Math.sin(u) + u * wave * 0.098;
            const twist = edge * Math.sin(u * Math.PI * 2) * 0.14;
            const z = 1.04 + Math.sin(u * Math.PI) * 0.18 + u * 0.44 + twist - 0.07 * edge * edge;
            cloth.setXYZ(i, x, y, z);
        }
        cloth.needsUpdate = true;
        ribbon.geometry.computeVertexNormals();
    }

    update(0, 0);
    return { group, update };
}
