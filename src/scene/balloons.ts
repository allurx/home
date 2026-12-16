/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BufferAttribute,
    BufferGeometry,
    Color,
    DoubleSide,
    DynamicDrawUsage,
    Group,
    InstancedBufferAttribute,
    InstancedMesh,
    LineBasicMaterial,
    LineSegments,
    Matrix4,
    MeshStandardMaterial,
    PlaneGeometry,
    Quaternion,
    Vector3,
} from "three";
import { createParts, lathe } from "./parts";

const palette = [
    0xed2141, 0xec2a30, 0xff562a, 0xff7b22, 0xffa71e, 0xffce29, 0xffdc69, 0xa8ce32, 0x44b962, 0x19b587, 0x1bc7c1,
    0x16c2e6, 0x138edf, 0x3665dc, 0x9153d6, 0xd9448b, 0xfd426c, 0xff805d,
] as const;

// 顶部圆润，向下逐渐收窄到打结的充气口。所有气球共用这条母线。
function createEnvelope() {
    return lathe(
        [
            [0, -1.43],
            [0.12, -1.43],
            [0.046, -1.31],
            [0.1, -1.28],
            [0.115, -1.22],
            [0.08, -1.18],
            [0.17, -1.06],
            [0.46, -0.84],
            [0.73, -0.55],
            [0.91, -0.24],
            [1, 0.11],
            [0.97, 0.42],
            [0.84, 0.7],
            [0.63, 0.92],
            [0.33, 1.05],
            [0, 1.1],
        ],
        16
    );
}

function createLatex(center: Vector3) {
    const material = new MeshStandardMaterial({ roughness: 0.31 });
    const night = { value: 0 };
    material.onBeforeCompile = (shader) => {
        shader.uniforms["night"] = night;
        shader.uniforms["bundleCenter"] = { value: center };
        // 以球束外法线估算周围气球对天光的遮挡，内侧的反射和高光也一起减弱。
        shader.vertexShader = `
            uniform vec3 bundleCenter;
            varying float exposure;
            varying vec3 clusterNormal;
            attribute vec4 neighbor0, neighbor1, neighbor2, neighbor3;

            float obstruction(vec4 neighbor, vec3 p, vec3 n) {
                vec3 to = neighbor.xyz - p;
                float inverseDistance = inversesqrt(max(dot(to, to), 0.001));
                float radius = neighbor.w * inverseDistance;
                return max(dot(n, to) * inverseDistance, 0.0) * radius * radius;
            }
            ${shader.vertexShader}
        `.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            vec3 axis = instanceMatrix[3].xyz - bundleCenter;
            vec3 outward = normalize(axis * vec3(0.4, 1.0, 0.62));
            clusterNormal = normalMatrix * outward;
            vec3 p = mat3(instanceMatrix) * position;
            vec3 n = normalize(mat3(instanceMatrix) * normal);
            float shadow = obstruction(neighbor0,p,n) + obstruction(neighbor1,p,n)
                         + obstruction(neighbor2,p,n) + obstruction(neighbor3,p,n);
            exposure = (0.38 + 0.62 * smoothstep(-0.35, 0.82, dot(n, outward))) * exp(-0.98 * shadow);`
        );
        // 用薄膜透射给背光面染色。保留不透明的深度写入，重叠的气球无需逐帧排序。
        shader.fragmentShader = `
            uniform float night;
            varying float exposure;
            varying vec3 clusterNormal;
            ${shader.fragmentShader}
        `.replace(
            "#include <opaque_fragment>",
            `
            float facing = saturate(dot(normal, geometryViewDir));
            float edge = 1.0 - facing;
            vec3 sunlight = directionalLights[0].direction;
            float direct = smoothstep(-0.52, 0.73, dot(normalize(clusterNormal), sunlight));
            float through = 0.5 - 0.5 * dot(normal, sunlight);
            vec3 tint = mix(vec3(1.0,0.87,0.73), vec3(0.22,0.32,0.59), night);
            vec3 pigment = diffuseColor.rgb;

            // 斜穿橡胶膜的光程更长，轮廓处透光减少，来自天空的反射增强。
            vec3 membrane = pigment * mix(pigment, vec3(1.0), 0.25 + 0.75 * facing);
            vec3 transmitted = membrane * tint * (0.35 + 1.14 * direct) * (0.25 + 1.41 * through);
            vec3 sky = mix(vec3(0.57,0.80,1.0), vec3(0.13,0.19,0.46), night);
            vec3 reflection = reflect(-geometryViewDir, normal);
            float horizon = smoothstep(-0.14, 0.36, reflection.y);
            vec3 rim = mix(sky * (0.23 + 0.39 * horizon), tint * 0.91, direct);
            vec3 base = totalDiffuse * mix(vec3(0.49,0.55,0.70),vec3(0.86),direct);

            // 右上方的太阳与左侧云海分开反射，横向的云带在曲面上收成一弧。
            float band = reflection.y - 0.49 - 0.14 * reflection.x + 0.11 * clusterNormal.y;
            float cloud = exp(-38.0 * band * band) * smoothstep(0.24, 0.85, -reflection.x);
            float openSky = smoothstep(-0.49, 0.92, dot(clusterNormal, vec3(-0.77,0.59,0.25)));
            vec3 glint = sky * cloud * (0.045 + 0.34 * openSky) + rim * edge * edge;
            outgoingLight = (base + transmitted + totalSpecular) * exposure + glint * sqrt(exposure);
            #include <opaque_fragment>`
        );
    };
    return { material, night };
}

interface Balloon {
    center: Vector3;
    radius: number;
    phase: number;
    knot: Vector3 | undefined;
}

function arrange(balloons: Balloon[], geometry: BufferGeometry) {
    // 装配时找出可能接触的邻居。纵向稍长，细小的充气口不参与碰撞。
    const clusters = balloons.map((balloon) => {
        const neighbors = balloons.filter(
            (other) => other !== balloon && balloon.center.distanceToSquared(other.center) < 0.74 ** 2
        );
        return { balloon, neighbors };
    });
    const gap = new Vector3();
    for (let pass = 0; pass < 3; pass++) {
        for (const { balloon, neighbors } of clusters) {
            for (const other of neighbors) {
                gap.subVectors(balloon.center, other.center);
                const lengthSq = gap.lengthSq() - 0.12 * gap.y * gap.y;
                const distance = balloon.radius + other.radius;
                if (lengthSq >= distance * distance) continue;
                gap.multiplyScalar(0.48 * (distance / Math.sqrt(lengthSq) - 1));
                balloon.center.add(gap);
                other.center.sub(gap);
            }
        }
    }

    // 用最贴近的四个球估算局部遮光，记录相对坐标，随整束气球一起转动。
    const occluders = Array.from({ length: 4 }, (_, index) => {
        const attribute = new InstancedBufferAttribute(new Float32Array(balloons.length * 4), 4);
        geometry.setAttribute(`neighbor${index}`, attribute);
        return attribute;
    });
    clusters.forEach(({ balloon, neighbors }, i) => {
        const clearance = (other: Balloon) => other.center.distanceTo(balloon.center) - other.radius;
        neighbors.sort((a, b) => clearance(a) - clearance(b));
        occluders.forEach((attribute, j) => {
            const other = neighbors[j];
            if (!other) return;
            gap.subVectors(other.center, balloon.center);
            attribute.setXYZW(i, gap.x, gap.y, gap.z, other.radius);
        });
    });
}

// 彩带贴着外沿的球结垂下。风先吹过上段，带尾随后卷起。
function createRibbons(envelopes: InstancedMesh, balloons: Balloon[], chimney: Vector3) {
    const steps = 24;
    const strips = createParts();
    function attach(x: number, y: number, z: number, length: number, color: number) {
        const target = new Vector3(x, y, z).sub(chimney);
        let closest = Infinity;
        let index = 0;
        balloons.forEach(({ center }, i) => {
            const distance = target.distanceToSquared(center);
            if (distance < closest) {
                closest = distance;
                index = i;
            }
        });
        strips.paint(new PlaneGeometry(1, 1, 1, steps), color);
        return { index, length };
    }
    const ribbons = [attach(-1.98, 1.78, 0.56, 1.34, 0xff5d42), attach(1.99, 1.61, 0.44, 1.12, 0xffbd37)];
    const mesh = strips.assemble(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.38 }));
    mesh.castShadow = false;
    const points = mesh.geometry.getAttribute("position");
    const matrix = new Matrix4();
    const point = new Vector3();
    const tangent = new Vector3();
    const across = new Vector3();

    function update(time: number) {
        ribbons.forEach(({ index, length }, i) => {
            envelopes.getMatrixAt(index, matrix);
            point.set(0, -1.19, 0).applyMatrix4(matrix);

            // 逐段沿切线推进，卷动时保持带子的长度和宽度。
            for (let j = 0; j <= steps; j++) {
                const u = j / steps;
                const wave = 8.8 * u - 2.37 * time + i * 2.9;
                const turn = 4.2 * u + 0.57 * Math.sin(wave);
                tangent.set(0.32 + 0.89 * Math.sin(wave), -1, 0.41 * Math.cos(wave)).normalize();
                across.set(Math.cos(turn), 0, Math.sin(turn));
                across.addScaledVector(tangent, -tangent.dot(across)).setLength(0.031);
                const k = 2 * (i * (steps + 1) + j);
                points.setXYZ(k, point.x - across.x, point.y - across.y, point.z - across.z);
                points.setXYZ(k + 1, point.x + across.x, point.y + across.y, point.z + across.z);
                point.addScaledVector(tangent, length / steps);
            }
        });
        points.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
    }
    return { mesh, update };
}

export function createBalloons(chimney: Vector3) {
    const group = new Group();
    group.position.copy(chimney);
    let seed = 1042;
    function random() {
        seed = Math.imul(seed, 1664525) + 1013904223;
        return (seed >>> 0) / 4294967296;
    }

    const shell = 314;
    const inner = 126;
    const center = new Vector3(0.08, 2.2, 0).sub(chimney);
    const latex = createLatex(center);
    const envelopes = new InstancedMesh(createEnvelope(), latex.material, shell + inner);
    envelopes.castShadow = true;
    envelopes.receiveShadow = true;
    envelopes.instanceMatrix.setUsage(DynamicDrawUsage);

    const balloons: Balloon[] = [];
    // 内侧的细线汇入下沿的几束绳，以免手机上数百根像素线连成一整块。
    const strands = 64;
    const first = shell - strands;
    const threads = new BufferAttribute(new Float32Array(strands * 6), 3).setUsage(DynamicDrawUsage);
    const colors = new BufferAttribute(new Float32Array(strands * 6), 3);
    const matrix = new Matrix4();
    const up = new Vector3(0, 1, 0);
    const rotation = new Quaternion();
    const scale = new Vector3();
    const flax = new Color(0xffde99);

    // 两层交错排布，内层填满缝隙。纬度、径向深度和尺寸各自扰动，顶部饱满、下沿向绳束收拢。
    for (let i = 0; i < shell + inner; i++) {
        const outside = i < shell;
        const y = 1 - (2 * ((outside ? i : i - shell) + 0.5)) / (outside ? shell : inner);
        const angle = i * 2.39996 + 0.12 * (random() - 0.5);
        const depth = (outside ? 0.86 : 0.57) + 0.21 * random();
        const width = Math.sqrt(1 - y * y) * (1 + 0.26 * y) * depth;
        const position = new Vector3(
            0.22 * y + 2.34 * width * Math.cos(angle),
            1.23 * y * depth + 0.26 * (random() - 0.5) + 0.082 * Math.sin(3 * angle),
            1.8 * width * Math.sin(angle)
        ).add(center);
        const radius = (outside ? 0.126 : 0.168) + 0.12 * random();
        const tilt = position
            .clone()
            .normalize()
            .lerp(up, 0.48 + random() * 0.29)
            .normalize();
        rotation.setFromUnitVectors(up, tilt);
        scale.set(radius, radius * (0.93 + 0.23 * random()), radius);
        matrix.compose(position, rotation, scale);
        envelopes.setMatrixAt(i, matrix);

        const tint = new Color(palette[Math.floor(random() * palette.length)]);
        tint.multiplyScalar((outside ? 0.89 : 0.43) + 0.17 * random());
        envelopes.setColorAt(i, tint);

        const knot = outside && i >= first ? tilt.multiplyScalar(-1.19 * scale.y) : undefined;
        balloons.push({ center: position, radius, phase: 2 * Math.PI * random(), knot });
        const sheen = outside ? random() : 0;
        if (knot) {
            // 绳束下端压在烟囱的阴影里，向上展开后才显出各根纤维的颜色。
            const j = 2 * (i - first);
            tint.lerp(flax, 0.67).multiplyScalar(0.02 + 0.96 * sheen ** 3);
            threads.setXYZ(j, 0.036 * position.x, 0, 0.036 * position.z);
            colors.setXYZ(j, 0.33 * tint.r, 0.36 * tint.g, 0.44 * tint.b);
            colors.setXYZ(j + 1, tint.r, tint.g, tint.b);
        }
    }

    arrange(balloons, envelopes.geometry);
    const strings = new BufferGeometry();
    strings.setAttribute("position", threads);
    strings.setAttribute("color", colors);
    const fiber = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false });
    const ribbons = createRibbons(envelopes, balloons, chimney);
    group.add(envelopes, new LineSegments(strings, fiber), ribbons.mesh);

    function update(time: number, night: number) {
        latex.night.value = night;
        fiber.color.setRGB(1 - 0.65 * night, 1 - 0.52 * night, 1 - 0.2 * night);
        group.rotation.z = 0.022 * Math.sin(0.83 * time);
        group.rotation.x = 0.017 * Math.sin(1.04 * time + 0.6);

        // 阵风穿过球束时相邻的气球先后起伏，叠加小幅独立晃动。每根绳的末端跟随各自的气球。
        const matrices = envelopes.instanceMatrix;
        balloons.forEach(({ center, phase, knot }, i) => {
            const wind = 1.24 * time - 0.98 * center.x + 0.71 * center.z;
            const x = center.x + 0.033 * Math.sin(wind) + 0.014 * Math.sin(1.54 * time + phase);
            const y = center.y + 0.031 * Math.cos(wind) + 0.012 * Math.sin(1.85 * time + phase * 2.3);
            matrices.array[16 * i + 12] = x;
            matrices.array[16 * i + 13] = y;
            matrices.array[16 * i + 14] = center.z;
            if (knot) threads.setXYZ(2 * (i - first) + 1, x + knot.x, y + knot.y, center.z + knot.z);
        });
        matrices.needsUpdate = true;
        threads.needsUpdate = true;
        ribbons.update(time);
    }
    update(0, 0);
    return { group, update };
}
