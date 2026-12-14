/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    Color,
    CylinderGeometry,
    DoubleSide,
    Group,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    ShaderMaterial,
    SphereGeometry,
    TorusGeometry,
} from "three";
import { createParts } from "../parts";
import { grain } from "../surface";

type Parts = ReturnType<typeof createParts>;

const seaLevel = -0.66;
const ivory = 0xf8e8c9;
const coral = 0xe85330;
const oak = 0x603827;
const brass = 0xe8aa52;
const vesselX = 0.32;
const vesselZ = 0.16;
const heading = 0.14;

function createLagoon() {
    const uniforms = { time: { value: 0 }, night: { value: 0 }, grain: { value: grain } };
    const water = new ShaderMaterial({
        uniforms,
        defines: { VESSEL_X: vesselX, VESSEL_Z: vesselZ, HEADING: heading },
        transparent: true,
        depthWrite: false,
        vertexShader: `
            uniform float time;
            varying vec3 surface;
            varying vec3 waveNormal;
            void main() {
                surface = position;
                vec2 offshore = vec2(4.3,2.4);
                vec2 across = vec2(-3.3,9.1);
                float swell = dot(position.xz,offshore) + 1.75*time;
                float chop = dot(position.xz,across) - 2.15*time + sin(swell);
                surface.y = 0.042*sin(swell) + 0.019*sin(chop);
                vec2 slope = 0.042*cos(swell)*offshore + 0.019*cos(chop)*(across+cos(swell)*offshore);
                waveNormal = normalMatrix * vec3(-slope.x,1.0,-slope.y);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(surface,1.0);
            }`,
        fragmentShader: `
            uniform float time, night;
            uniform sampler2D grain;
            varying vec3 surface;
            varying vec3 waveNormal;
            void main() {
                vec2 p = surface.xz;
                float radius = length(p / vec2(2.4,1.38));
                float coast = length((p + vec2(1.64,0.17)) / vec2(0.69,0.55));
                float rock = length((p - vec2(1.89,-0.35)) / vec2(0.27,0.33));
                float shore = min(coast,rock);
                float ripples = sin(16.0 * p.y + 2.0 * sin(3.0 * p.x + time) - 2.2 * time);
                float fleck = texture2D(grain,p * vec2(0.18,0.32) + vec2(time*0.08,0.0)).r;
                float rough = sin(7.3 * p.x + 2.2 * p.y) * 0.036 + (fleck-0.85)*0.51;
                float alpha = 1.0-smoothstep(0.83,1.08,radius+rough);
                if (alpha < 0.003) discard;

                // 浅滩处可以透见暖色沙底，远离海岸的水体吸收更多红光。
                float shallows = 1.0 - smoothstep(0.76,2.13,shore+0.09*ripples);
                vec3 sea = mix(vec3(0.004,0.30,0.36),vec3(0.024,0.71,0.63),shallows);
                sea += vec3(0.20,0.08,0.0) * shallows * shallows;
                sea *= 0.86 + 3.7*surface.y + 0.04*ripples;
                sea *= mix(vec3(1.0),vec3(0.12,0.36,0.59),night);

                // 掠射角度的反光更亮，背向观察者的波面保留海水本身的颜色。
                vec3 n = normalize(waveNormal + vec3(rough,0.05*ripples,rough*1.6));
                float fresnel = 0.02 + 0.98 * pow(1.0-clamp(n.z,0.0,1.0),5.0);
                vec3 sky = mix(vec3(0.52,0.82,1.0),vec3(0.33,0.28,0.68),night);
                sea = mix(sea,sky,fresnel*0.66);

                // 船头拨开的两道浪向船尾分散。船身下方的暗影和舷窗倒影随波纹断续变化。
                vec2 boat = p - vec2(VESSEL_X,VESSEL_Z);
                boat = mat2(cos(HEADING),sin(HEADING),-sin(HEADING),cos(HEADING))*boat;
                float hull = length(boat / vec2(1.07,0.405));
                float band = abs(boat.y) + 0.05*ripples + rough;
                float wake = band - 0.43 + 0.26*boat.x;
                float bow = exp(-abs(wake)*17.0) * (1.0-smoothstep(0.99,1.36,boat.x));
                float trail = exp(-abs(wake-0.16)*22.0) * (1.0-smoothstep(0.4,1.3,boat.x));
                float foam = max(bow+trail,exp(-abs(shore+rough-1.05)*11.0));
                foam *= smoothstep(0.80,0.882,fleck) * (0.76+0.24*sin(9.0*boat.x+4.2*time));
                sea *= 0.32 + 0.68 * smoothstep(0.74,1.44,hull+rough);
                float reflection = exp(-abs(boat.x-0.18+rough)*2.4-abs(boat.y-0.47)*4.7);
                sea += vec3(1.0,0.44,0.08) * reflection * (0.27+1.5*night) * smoothstep(0.05,0.95,ripples);

                float sparkle = pow(max(0.0,ripples),8.0) * smoothstep(0.83,0.905,fleck);
                vec3 froth = mix(vec3(0.79,0.99,1.0),vec3(0.24,0.65,1.0),night);
                gl_FragColor = vec4(mix(sea,froth,clamp(foam+sparkle,0.0,1.0)),alpha);
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new Mesh(new PlaneGeometry(5.45, 3.15, 64, 36).rotateX(-Math.PI / 2), water);
    mesh.position.y = seaLevel;
    return { mesh, uniforms };
}

function addBeach({ paint, drum }: Parts) {
    function rock(x: number, y: number, z: number, size: number, color: number) {
        const rounded = paint(size < 0.09 ? new SphereGeometry(1, 6, 4) : new SphereGeometry(1, 10, 7), color);
        const vertices = rounded.getAttribute("position");
        const colors = rounded.getAttribute("color");
        const tint = new Color();
        for (let i = 0; i < vertices.count; i++) {
            const u = vertices.getX(i);
            const v = vertices.getY(i);
            const ripple = 0.1 * Math.sin(u * 7 + v * 4 + z * 8);
            vertices.setXYZ(i, u * (1 + ripple), Math.min(0.75, v) + 0.16 * u + ripple, vertices.getZ(i));
            tint.setHex(color).multiplyScalar(0.81 + 0.29 * v + ripple);
            colors.setXYZ(i, tint.r, tint.g, tint.b);
        }
        rounded.scale(size, size * 0.76, size * 0.86).translate(x, y, z);
        rounded.computeVertexNormals();
    }

    const beachX = -1.64;
    paint(new SphereGeometry(1, 24, 10), 0xffcf83)
        .scale(0.69, 0.22, 0.55)
        .translate(beachX, 0, -0.17);
    rock(-2.07, 0.09, 0.03, 0.23, 0x80766d);
    rock(-1.85, 0.13, 0.14, 0.18, 0x699735);
    rock(-1.46, 0.15, -0.13, 0.26, 0x93bd41);
    rock(1.85, 0.08, -0.43, 0.31, 0x646678);
    rock(2.03, 0.056, -0.17, 0.18, 0xab947c);
    rock(1.68, 0.03, -0.23, 0.114, 0x907a65);
    for (let i = 0; i < 11; i++) {
        const a = i * 1.37;
        rock(
            beachX + 0.6 * Math.cos(a),
            0.08,
            0.47 * Math.sin(a) - 0.17,
            0.033 + 0.018 * Math.cos(i * 2),
            i % 2 ? 0xf8dab5 : 0x9a7250
        );
    }

    // 树干向外弯，叶片沿中脉拱起，再向叶尖垂下。
    for (let i = 0; i < 8; i++) {
        const tilt = 0.39 - 0.048 * i;
        drum(i % 2 ? 0xb66d32 : 0x995029, 0.118 - 0.006 * i, 0.168, 0.092 - 0.006 * i, 7)
            .rotateZ(tilt)
            .translate(beachX - 0.055 * i + 0.0034 * i * i, 0.22 + 0.144 * i, -0.16);
    }
    for (let i = 0; i < 12; i++) {
        const leaf = paint(new PlaneGeometry(1, 1, 2, 24), 0xffffff);
        const vertices = leaf.getAttribute("position");
        const colors = leaf.getAttribute("color");
        const green = new Color();
        const length = 0.72 + 0.14 * Math.sin(i * 8);
        const droop = 0.29 * Math.cos(5 * i) + 0.13;
        for (let j = 0; j < vertices.count; j++) {
            const u = vertices.getX(j);
            const t = vertices.getY(j) + 0.5;
            const arch = Math.sin(Math.PI * t);
            const fringe = Math.round(t * 24) % 2 ? 1 : 0.39 + 0.18 * Math.cos(j * 21);
            const y = 0.31 * arch - droop * t - 0.16 * Math.abs(u) * arch;
            vertices.setXYZ(j, u * (0.34 * arch + 0.018) * fringe, y, -length * t - 0.19 * Math.abs(u) * arch);
            green.setHex(i % 2 ? 0x3b8543 : 0x91b83b).multiplyScalar(0.47 + 0.73 * arch + 0.31 * u - droop * 0.6);
            colors.setXYZ(j, green.r, green.g, green.b);
        }
        leaf.computeVertexNormals();
        leaf.rotateY((i * Math.PI) / 6).translate(-1.86, 1.29, -0.16);
    }
    rock(-1.77, 1.21, -0.056, 0.108, 0xa45125);
    rock(-1.93, 1.17, -0.07, 0.09, 0x783d21);
}

function addHull({ paint }: Parts, lights: Parts, fittings: Parts) {
    const lift = (x: number) => 0.105 * x * x + 0.044 * x;

    // 相接的船板采用同一条上翘曲线，向船头逐渐收窄。
    function plank(y: number, height: number, keel: number, rail: number, color: number) {
        const band = paint(new CylinderGeometry(rail, keel, height, 32, 1, true), color);
        const vertices = band.getAttribute("position");
        const colors = band.getAttribute("color");
        const wood = new Color();
        for (let i = 0; i < vertices.count; i++) {
            const x = vertices.getX(i);
            const z = vertices.getZ(i);
            const variation = 0.9 + 0.1 * Math.cos(13 * x + 33 * y) + (vertices.getY(i) > 0 ? 0.14 : -0.14);
            wood.setHex(color).multiplyScalar(variation);
            colors.setXYZ(i, wood.r, wood.g, wood.b);
            vertices.setXYZ(i, 1.27 * x, y + height / 2 + vertices.getY(i) + lift(x), z * 0.47 * (1 - 0.45 * x));
        }
        band.computeVertexNormals();
    }

    plank(-0.18, 0.23, 0.61, 0.83, 0x74351f);
    plank(0.05, 0.073, 0.83, 0.876, 0xa9572c);
    plank(0.123, 0.07, 0.876, 0.915, 0xce8044);
    plank(0.193, 0.073, 0.915, 0.958, 0xb56534);
    plank(0.266, 0.058, 0.958, 0.98, ivory);
    plank(0.324, 0.07, 0.98, 1, oak);

    // 甲板沿船身铺开，压低每块板边形成接缝，船缘留出深色包边。
    const deck = paint(new PlaneGeometry(1, 1, 16, 32), 0xffffff);
    const points = deck.getAttribute("position");
    const grainColor = deck.getAttribute("color");
    const tint = new Color();
    for (let i = 0; i < points.count; i++) {
        const u = points.getX(i);
        const v = points.getY(i);
        const x = Math.sin(u * Math.PI);
        const joint = Math.round(v * 32) % 4 === 0;
        const shade = 0.87 + 0.09 * Math.cos(16 * u + 74 * v);
        tint.setHex(Math.abs(v) > 0.44 || Math.abs(u) > 0.42 ? oak : 0xe0a66a).multiplyScalar(joint ? 0.44 : shade);
        points.setXYZ(
            i,
            1.27 * x,
            0.394 + lift(x) + (joint ? 0 : 0.012),
            -v * 0.94 * Math.cos(u * Math.PI) * (1 - 0.45 * x)
        );
        grainColor.setXYZ(i, tint.r, tint.g, tint.b);
    }
    deck.computeVertexNormals();

    for (const x of [-0.18, 0.18, 0.54]) {
        const u = x / 1.27;
        const z = 0.47 * Math.sqrt(0.9 ** 2 - u * u) * (1 - 0.45 * u);
        const y = 0.166 + lift(u);
        fittings
            .drum(brass, 0.095, 0.074, 0.095, 16)
            .rotateX(Math.PI / 2)
            .translate(x, y, z + 0.008);
        fittings.paint(new TorusGeometry(0.073, 0.01, 5, 20), 0xffda85).translate(x, y, z + 0.048);
        lights
            .drum(0xffffff, 0.063, 0.048, 0.063, 12)
            .rotateX(Math.PI / 2)
            .translate(x, y, z + 0.04);
    }
    for (let i = 0; i < 8; i++) {
        paint(new TorusGeometry(0.139, 0.042, 6, 3, Math.PI / 4), i % 2 ? coral : ivory)
            .rotateZ((i * Math.PI) / 4)
            .rotateY(-0.17)
            .translate(-0.65, 0.265, 0.493);
    }
}

function addRig({ drum }: Parts, fittings: Parts) {
    drum(oak, 0.048, 2.14, 0.031, 9).translate(0, 1.46, 0);
    fittings.drum(brass, 0.065, 0.075, 0.052, 9).translate(0, 2.528, 0);
    for (const y of [0.59, 1.94, 2.19]) fittings.drum(brass, 0.056, 0.045, 0.056, 8).translate(0, y, 0);
    drum(oak, 0.034, 1.31, 0.026, 7).rotateZ(1.51).translate(-0.608, 0.63, 0);
    drum(oak, 0.011, 1.95, 0.011, 5).rotateZ(Math.atan2(1.17, 1.56)).translate(0.585, 1.29, 0);

    // 主帆脚到船尾的支索和收帆绳。
    drum(0xb18e5f, 0.008, 2.15, 0.008, 6).rotateZ(-0.533).translate(-0.55, 1.406, -0.035);
    for (const side of [-1, 1]) {
        drum(0xf4cf8d, 0.009, 0.53, 0.009, 6)
            .rotateZ(-0.78)
            .rotateY(side * 0.56)
            .translate(-1.02, 0.602, side * 0.134);
    }
}

function createSails() {
    const { paint, assemble } = createParts();
    // 每片帆按高度分色，拼缝和风吹出的弧度来自同一张曲面。
    function panel(side: number, bottom: number, top: number, color: number) {
        const cloth = paint(new PlaneGeometry(1, 1, 18, Math.ceil(22 * (top - bottom))), color);
        const vertices = cloth.getAttribute("position");
        const colors = cloth.getAttribute("color");
        const dye = new Color();
        const uv = cloth.getAttribute("uv");
        for (let i = 0; i < vertices.count; i++) {
            const u = 0.5 + side * vertices.getX(i);
            const v = bottom + (top - bottom) * (0.5 + vertices.getY(i));
            const width = (side < 0 ? 1.24 : 1.1) * (1 - v) + 0.025;
            const belly = Math.sin(Math.PI * u) * (1 - v);
            const bow = 0.075 * Math.sin(Math.PI * v);
            const x = side * (0.027 + width * u + bow * (side < 0 ? u : 1));
            const y = 0.61 + (side < 0 ? 1.58 : 1.33) * v + 0.08 * u * (1 - v) - 0.05 * belly;
            // 帆脚附近的褶皱较深，向顶部收束。布幅的拼缝比两侧略暗。
            const folds = 0.031 * Math.sin(15 * u + 2.5 * v) + 0.013 * Math.sin(42 * v + 5 * u);
            const seam = Math.round(18 * u) % 6 === 0;
            const light = 1.08 + 0.13 * Math.sin(9 * u + v) + 0.045 * Math.sin(57 * u + 12 * v);
            vertices.setXYZ(i, x, y, 0.014 + (0.31 + folds) * belly);
            dye.setHex(color).multiplyScalar(seam ? 0.64 * light : light);
            colors.setXYZ(i, dye.r, dye.g, dye.b);
            uv.setXY(i, u * (1 - v), v);
        }
        cloth.computeVertexNormals();
    }

    panel(-1, 0, 0.07, 0xffab3b);
    panel(-1, 0.07, 0.55, coral);
    panel(-1, 0.55, 0.66, ivory);
    panel(-1, 0.66, 1, coral);
    panel(1, 0, 0.14, 0xff7c26);
    panel(1, 0.14, 1, ivory);

    const canvas = new MeshStandardMaterial({
        side: DoubleSide,
        vertexColors: true,
        bumpMap: grain,
        bumpScale: 0.018,
        roughness: 0.96,
        emissive: 0xff6b1a,
    });
    return assemble(canvas);
}

export function createPlayground() {
    const group = new Group();
    const paint = new MeshStandardMaterial({
        vertexColors: true,
        side: DoubleSide,
        roughness: 0.91,
        bumpMap: grain,
        bumpScale: 0.009,
    });
    const beach = createParts();
    const water = createLagoon();
    addBeach(beach);
    const coast = beach.assemble(paint);
    coast.position.y = seaLevel;

    const vessel = new Group();
    const hull = createParts();
    const lights = createParts();
    const fittings = createParts();
    addHull(hull, lights, fittings);
    addRig(hull, fittings);
    const sails = createSails();
    const glass = new MeshLambertMaterial({ color: 0x183b5d, emissive: 0xffb438 });
    const flag = new Mesh(new PlaneGeometry(1, 1, 8), new MeshLambertMaterial({ color: coral, side: DoubleSide }));
    const fabric = flag.geometry.getAttribute("position");
    const brassTrim = new MeshStandardMaterial({ vertexColors: true, metalness: 0.48, roughness: 0.33 });
    vessel.add(hull.assemble(paint), fittings.assemble(brassTrim), lights.assemble(glass), sails, flag);

    group.add(coast, water.mesh, vessel);

    function update(time: number, night: number) {
        const phase = 4.3 * vesselX + 2.4 * vesselZ + 1.75 * time;
        vessel.position.set(vesselX, seaLevel + 0.042 * Math.sin(phase), vesselZ);
        vessel.rotation.set(0.046 * Math.sin(1.41 * time), heading, 0.058 * Math.cos(phase));
        glass.emissiveIntensity = 1.65 * night;
        water.uniforms.time.value = time;
        water.uniforms.night.value = night;

        // 沿垂直帆面的方向改变鼓起程度，让帆角始终连在桅杆和支索上。
        sails.scale.z = 1 + 0.115 * Math.sin(time * 1.4) + 0.048 * Math.sin(time * 3.7);
        sails.material.emissiveIntensity = 0.14 - 0.1 * night;
        for (let i = 0; i < fabric.count; i++) {
            const t = (i % 9) / 8;
            const ripple = Math.sin(6 * t - 4 * time) * t;
            const edge = (i < 9 ? 1 : -1) * (1 - 0.96 * t);
            fabric.setXYZ(i, -0.59 * t, 2.375 + 0.111 * edge + 0.047 * ripple, 0.09 * ripple);
        }
        fabric.needsUpdate = true;
        flag.geometry.computeVertexNormals();
    }
    update(0, 0);
    return { group, update };
}
