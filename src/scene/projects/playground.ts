/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    Color,
    CylinderGeometry,
    DoubleSide,
    Group,
    IcosahedronGeometry,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    RingGeometry,
    ShaderMaterial,
    SphereGeometry,
    TorusGeometry,
} from "three";
import type { BufferGeometry } from "three";
import { createParts } from "../parts";
import { grain, type IslandSurfaces } from "../surface";
import { tabletop } from "./base";

type Parts = ReturnType<typeof createParts>;

const seaLevel = tabletop.y + 0.07;
const ivory = 0xfff0cd;
const coral = 0xd93620;
const oak = 0x5b3221;
const brass = 0xf0b75b;
const iron = 0x1d3340;
const towerX = -1.25;
const towerZ = -0.28;
const vesselX = 1.31;
const vesselZ = 0.29;
const vesselScale = 0.7;
const heading = 0.065;

function createLagoon() {
    const uniforms = { time: { value: 0 }, night: { value: 0 }, beacon: { value: 0 }, grain: { value: grain } };
    const water = new ShaderMaterial({
        uniforms,
        defines: {
            TOWER_X: towerX,
            TOWER_Z: towerZ,
            VESSEL_X: vesselX,
            VESSEL_Z: vesselZ,
            VESSEL_SCALE: vesselScale,
            HEADING: heading,
        },
        vertexShader: `
            uniform float time;
            varying vec3 surface;
            varying vec3 waveNormal;
            varying vec2 view;
            void main() {
                surface = position;
                vec2 offshore = vec2(4.3,2.4);
                vec2 across = vec2(-3.3,9.1);
                float swell = dot(position.xz,offshore) + 1.75*time;
                float chop = dot(position.xz,across) - 2.15*time + sin(swell);
                // 水面在外围收束至木座的上缘。
                float rim = smoothstep(.92,1.,length(2.*uv-1.));
                surface.y = mix(.024*sin(swell) + .013*sin(chop), -.066, rim);
                vec2 slope = .024*cos(swell)*offshore + .013*cos(chop)*(across+cos(swell)*offshore);
                waveNormal = normalMatrix * vec3(-slope.x,1.,-slope.y);
                view = normalize(vec2(modelViewMatrix[0].z,modelViewMatrix[2].z));
                gl_Position = projectionMatrix * modelViewMatrix * vec4(surface,1.);
            }`,
        fragmentShader: `
            uniform float time, night, beacon;
            uniform sampler2D grain;
            varying vec3 surface;
            varying vec3 waveNormal;
            varying vec2 view;
            void main() {
                vec2 p = surface.xz;
                vec2 coast = p - vec2(-1.08,-.22);
                float shore = length(coast / vec2(1.28,.95));
                float ripples = sin(21.*p.y + 2.*sin(3.*p.x + time) - 2.2*time);
                float fleck = texture2D(grain, p*vec2(.24,.51) + vec2(.033*time,0.)).r;
                float ripple = .06*ripples + (fleck-.85)*.91;
                float rough = ripple + .034*sin(9.*p.x + 3.*p.y);
                float shallow = 1. - smoothstep(.92,2.5,shore+rough);
                vec3 sea = mix(vec3(.002,.115,.24),vec3(.006,.55,.44),shallow);
                sea *= (.79 + 5.*surface.y + ripple)*mix(vec3(1.),vec3(.12,.28,.48),night);
                vec3 n = normalize(waveNormal + vec3(rough,ripple,ripple*1.5));
                float fresnel = .02 + .98*pow(1.-clamp(n.z,0.,1.),5.);
                vec3 sky = mix(vec3(.59,.89,1.),vec3(.14,.17,.48),night);
                sea = mix(sea,sky,fresnel*.87);

                // 栈桥下方留出阴影，沿观察方向把灯光和帆影分割成断续的亮斑。
                vec2 right = vec2(view.y,-view.x);
                vec2 tower = p - vec2(TOWER_X,TOWER_Z);
                float pier = length((tower-vec2(.122,1.37)) / vec2(.31,.39));
                sea *= .23 + .77*smoothstep(.63,1.42,pier+rough);
                float lightPath = dot(tower,right) + rough*2.;
                float glint = exp(-13.*lightPath*lightPath) * smoothstep(.8,1.2,dot(tower,view));
                sea += vec3(1.,.41,.046) * glint * smoothstep(-.048,.102,rough) * beacon*.37;
                vec2 offset = p - vec2(VESSEL_X,VESSEL_Z);
                float sails = dot(offset,right) + 1.4*rough;
                sea += mix(vec3(.53,.43,.26),vec3(.099,.13,.27),night)
                    * exp(-3.*sails*sails) * smoothstep(.18,.57,dot(offset,view)) * smoothstep(-.03,.11,ripple);

                vec2 boat = mat2(cos(HEADING),sin(HEADING),-sin(HEADING),cos(HEADING))*offset/VESSEL_SCALE;
                float hull = length(boat / vec2(1.,.366*(1.-.355*boat.x)));
                sea *= (.23 + .77*smoothstep(.74,1.49,hull+rough)) * smoothstep(.68,1.22,shore+rough*.4);
                float portholes = exp(-2.*abs(boat.x-.18)-5.*abs(boat.y-.57));
                sea += vec3(1.,.44,.06)*portholes*night*smoothstep(.02,.149,rough);
                float wake = abs(boat.y) + rough*.63 - .49 + .31*boat.x;
                float bow = exp(-abs(wake)*18.) * (1.-smoothstep(1.,1.41,boat.x));
                float trail = exp(-abs(wake-.17)*24.) * (1.-smoothstep(.4,1.3,boat.x));
                float crest = 1.-smoothstep(.01,.28,abs(hull+rough-1.046));
                float foam = max(bow+trail,exp(-abs(shore+rough-1.08)*11.));
                foam *= smoothstep(.785,.87,fleck) * (.88+.19*sin(9.*boat.x+4.2*time));
                foam += crest*(.28+smoothstep(.795,.909,fleck));
                float sparkle = smoothstep(.125,.195,ripple) * smoothstep(.62,1.,ripples);
                vec3 froth = mix(vec3(.79,.99,1.),vec3(.24,.56,.85),night);
                gl_FragColor = vec4(mix(sea,froth,clamp(foam+sparkle,0.,1.)),1.);
                #include <colorspace_fragment>
            }`,
    });
    const geometry = new RingGeometry(0, 1, 96, 20).rotateX(-Math.PI / 2).scale(tabletop.x, 1, tabletop.z);
    const mesh = new Mesh(geometry, water);
    mesh.position.y = seaLevel;
    return { mesh, uniforms };
}

function createHeadland(surfaces: IslandSurfaces) {
    const stone = createParts();
    const ground = createParts();
    const tint = new Color();

    // 棱角沿同一组岩层倾斜，水线附近的湿石颜色更深。
    function rock(x: number, y: number, z: number, radius: number, height: number, color: number) {
        const slab = stone.paint(new IcosahedronGeometry(1, 1), color);
        const p = slab.getAttribute("position");
        const colors = slab.getAttribute("color");
        const uv = slab.getAttribute("uv");
        for (let i = 0; i < p.count; i++) {
            const u = p.getX(i);
            const v = p.getZ(i);
            const noise = 0.16 * Math.sin(5 * u + 7 * v + 11 * x);
            const px = x + radius * (u + noise);
            const py = Math.max(tabletop.y, y + height * (Math.min(0.76, p.getY(i)) + 0.19 * u + noise));
            const pz = z + radius * (0.76 * v - noise);
            p.setXYZ(i, px, py, pz);
            uv.setXY(i, px + py * 0.36, pz - py);
            tint.setHex(color).multiplyScalar(Math.min(1.14, Math.max(0.18, 2.5 * (py - seaLevel) + 0.24)));
            colors.setXYZ(i, tint.r, tint.g, tint.b);
        }
        slab.computeVertexNormals();
    }

    function shrub(x: number, y: number, z: number, size: number, color: number) {
        const crown = ground.paint(new SphereGeometry(1, 12, 7), color);
        const p = crown.getAttribute("position");
        const colors = crown.getAttribute("color");
        for (let i = 0; i < p.count; i++) {
            const px = p.getX(i),
                py = p.getY(i),
                pz = p.getZ(i);
            const leaf = Math.sin(21 * x + 7 * px + 4 * py) * Math.cos(9 * pz + 2 * py);
            const r = size * (1 + 0.32 * leaf);
            p.setXYZ(i, x + px * r, y + (0.45 * py + 0.24 * leaf) * r, z + pz * 0.71 * r);
            tint.setHex(color).multiplyScalar(0.81 + 0.38 * py + 0.24 * leaf);
            colors.setXYZ(i, tint.r, tint.g, tint.b);
        }
        crown.computeVertexNormals();
    }

    rock(-1.08, -0.81, -0.22, 1.09, 0.44, 0xa99686);
    ground
        .paint(new SphereGeometry(1, 24, 12), 0xb8ce60)
        .scale(1.1, 0.26, 0.75)
        .translate(-1.08, -0.635, -0.22);
    for (let i = 0; i < 22; i++) {
        const a = (i * Math.PI) / 11;
        const size = 0.235 + 0.105 * Math.sin(i * 5);
        const x = -1.08 + 1.035 * Math.cos(a);
        const z = -0.22 + 0.71 * Math.sin(a);
        rock(x, -0.84, z, size + 0.061, size * 1.55, i % 2 ? 0x948c85 : 0xb8a693);
        rock(x + 0.14 * Math.cos(a), -0.927, z + 0.16 * Math.sin(a), size * 0.69, size * 0.66, 0xb4a295);
        if (i % 4) {
            shrub(
                x - 0.11 * Math.cos(a),
                -0.79 + size * 1.12,
                z - 0.08 * Math.sin(a),
                size,
                i % 2 ? 0xa4b938 : 0x65923d
            );
            shrub(x + 0.08, -0.78 + size * 1.07, z, size * 0.52, i % 2 ? 0x679738 : 0x94b747);
        }
    }

    // 靠海的松树由多层错开的枝条构成，枝梢自然下垂。
    function pine(x: number, z: number, height: number) {
        ground.drum(oak, 0.039, height, 0.014, 7).translate(x, -0.63 + height / 2, z);
        for (let i = 0; i < 7; i++) {
            const radius = height * (0.23 - i * 0.024);
            const crown = ground.paint(
                new CylinderGeometry(0, radius, height * 0.25, 28, 2),
                i % 2 ? 0x508e48 : 0x286549
            );
            const p = crown.getAttribute("position");
            for (let j = 0; j < p.count; j++) {
                const a = Math.atan2(p.getX(j), p.getZ(j));
                const fringe = Math.cos(14 * a) + 0.66 * Math.sin(5 * a + i);
                const gain = 1 + 0.34 * fringe;
                p.setXYZ(
                    j,
                    p.getX(j) * gain,
                    p.getY(j) - 0.17 * fringe * Math.hypot(p.getX(j), p.getZ(j)),
                    p.getZ(j) * gain
                );
            }
            crown.computeVertexNormals();
            crown.rotateY(i * 0.94).translate(x, -0.63 + height * (0.36 + i * 0.095), z);
        }
    }
    pine(-1.89, -0.43, 1.05);
    pine(-2.08, -0.16, 0.84);
    pine(-1.86, 0.03, 0.67);
    pine(-0.66, -0.67, 0.79);
    return [stone.assemble(surfaces.cliff), ground.assemble(surfaces.meadow)];
}

function addTower(walls: Parts, metal: Parts, glass: Parts) {
    function tier(parts: Parts, color: number, bottom: number, top: number, radius: number, end = radius) {
        const layer = parts.drum(color, radius, top - bottom, end, 40).translate(towerX, (bottom + top) / 2, towerZ);
        const uv = layer.getAttribute("uv");
        const p = layer.getAttribute("position");
        for (let i = 0; i < uv.count; i++) uv.setXY(i, 3 * uv.getX(i), 1.5 * p.getY(i));
    }

    tier(walls, 0x857973, -0.59, -0.31, 0.471, 0.448);
    tier(walls, ivory, -0.31, 0.06, 0.421, 0.387);
    tier(walls, coral, 0.06, 0.405, 0.387, 0.35);
    tier(walls, ivory, 0.405, 0.764, 0.35, 0.31);
    tier(walls, coral, 0.764, 0.888, 0.31, 0.302);

    // 拱门和圆舷窗共用塔身的斜度。
    function mount(part: BufferGeometry, y: number) {
        part.rotateX(-0.1)
            .translate(0, y, 0.403 - y * 0.1)
            .rotateY(0.24)
            .translate(towerX, 0, towerZ);
    }
    mount(metal.box(iron, 0.218, 0.247, 0.054), -0.208);
    mount(metal.drum(iron, 0.109, 0.052, 0.109, 24).rotateX(Math.PI / 2), -0.089);
    mount(walls.box(0x914523, 0.16, 0.216, 0.036).translate(0, 0, 0.021), -0.207);
    mount(metal.paint(new SphereGeometry(0.017, 8, 5), brass).translate(0.046, 0, 0.045), -0.208);
    for (const y of [0.236, 0.593]) {
        mount(metal.drum(iron, 0.102, 0.05, 0.102, 24).rotateX(Math.PI / 2), y);
        mount(metal.paint(new TorusGeometry(0.08, 0.014, 6, 24), brass).translate(0, 0, 0.033), y);
        mount(
            glass
                .drum(0xffffff, 0.069, 0.042, 0.069, 24)
                .rotateX(Math.PI / 2)
                .translate(0, 0, 0.009),
            y
        );
        mount(metal.box(iron, 0.145, 0.014, 0.015).translate(0, 0, 0.035), y);
    }
    mount(
        glass
            .drum(0xffffff, 0.053, 0.045, 0.053, 18)
            .rotateX(Math.PI / 2)
            .translate(0, 0, 0.013),
        -0.066
    );

    // 外挑的检修平台、铁栏杆、灯室的深色竖框。
    tier(metal, iron, 0.854, 0.948, 0.32, 0.47);
    tier(metal, iron, 0.948, 0.987, 0.472);
    tier(metal, brass, 0.987, 1.007, 0.463);
    tier(metal, iron, 1.007, 1.069, 0.322);
    for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        metal
            .drum(iron, 0.012, 0.17, 0.012, 6)
            .translate(0.449 * Math.sin(a) + towerX, 1.084, 0.449 * Math.cos(a) + towerZ);
        metal
            .drum(iron, 0.017, 0.31, 0.017, 7)
            .translate(0.277 * Math.sin(a) + towerX, 1.218, 0.277 * Math.cos(a) + towerZ);
    }
    for (const y of [1.084, 1.167]) {
        metal
            .paint(new TorusGeometry(0.449, 0.012, 6, 36), iron)
            .rotateX(Math.PI / 2)
            .translate(towerX, y, towerZ);
    }
    tier(metal, iron, 1.365, 1.41, 0.332);
    tier(metal, coral, 1.41, 1.54, 0.344, 0.103);
    tier(metal, brass, 1.54, 1.58, 0.082, 0.029);
    metal.paint(new SphereGeometry(0.044, 12, 8), brass).translate(towerX, 1.606, towerZ);
}

function addLanding(walls: Parts, metal: Parts, wood: Parts) {
    const x = towerX + 0.122;
    for (let i = 0; i < 8; i++) {
        walls.box(0xc3b19a, 0.323, 0.084, 0.145).translate(x, -0.337 - 0.055 * i, 0.218 + i * 0.084);
    }
    for (let i = 0; i < 5; i++) {
        wood.box(i % 2 ? 0xd78947 : 0xc97b43, 0.445, 0.047, 0.082).translate(x, -0.769, 0.91 + i * 0.091);
    }
    for (const side of [-1, 1]) {
        wood.box(oak, 0.049, 0.062, 0.741).translate(x + 0.154 * side, -0.819, 0.966);
        for (const z of [0.906, 1.259]) {
            const px = x + side * 0.199;
            wood.drum(0x8f512c, 0.044, 0.399, 0.044, 10).translate(px, -0.805, z);
            metal.drum(brass, 0.046, 0.036, 0.046, 10).translate(px, -0.653, z);
        }
    }
}

function addCottage(walls: Parts, metal: Parts, glass: Parts) {
    const x = -0.39;
    const z = -0.197;
    walls.box(ivory, 0.615, 0.56, 0.637).translate(x, -0.29, z);
    walls
        .drum(ivory, 0.355, 0.637, 0.355, 3)
        .rotateX(-Math.PI / 2)
        .scale(1, 0.54, 1)
        .translate(x, 0.085, z);
    walls.box(0xc65538, 0.116, 0.39, 0.125).translate(x + 0.17, 0.206, z - 0.144);
    metal.box(iron, 0.15, 0.047, 0.154).translate(x + 0.17, 0.416, z - 0.144);
    for (const side of [-1, 1]) {
        walls
            .box(oak, 0.546, 0.059, 0.774)
            .rotateZ(-side * 0.75)
            .translate(x + side * 0.191, 0.073, z);
        for (let i = 0; i < 5; i++) {
            const offset = 0.045 + 0.077 * i;
            walls
                .box(i % 2 ? 0xc94628 : 0xe05630, 0.121, 0.047, 0.789)
                .rotateZ(-side * 0.83)
                .translate(x + side * offset, 0.289 - 0.936 * offset, z);
        }
    }
    walls
        .drum(coral, 0.036, 0.794)
        .rotateX(Math.PI / 2)
        .translate(x, 0.304, z);
    metal.box(iron, 0.154, 0.32, 0.061).translate(x - 0.119, -0.279, z + 0.326);
    glass.box(0xffffff, 0.101, 0.103, 0.031).translate(x - 0.119, -0.203, z + 0.355);
    glass
        .drum(0xffffff, 0.046, 0.044)
        .rotateX(Math.PI / 2)
        .translate(x, 0.079, z + 0.331);
    metal.paint(new TorusGeometry(0.055, 0.013, 6, 16), iron).translate(x, 0.079, z + 0.348);
    glass.box(0xffffff, 0.14, 0.144, 0.035).translate(x + 0.117, -0.196, z + 0.332);
    walls.box(oak, 0.217, 0.032, 0.1).translate(x + 0.117, -0.274, z + 0.349);
    metal.box(iron, 0.014, 0.151, 0.032).translate(x + 0.117, -0.196, z + 0.344);
    metal.box(iron, 0.151, 0.014, 0.032).translate(x + 0.117, -0.196, z + 0.344);
    for (const side of [-1, 1]) {
        metal.box(iron, 0.026, 0.18, 0.054).translate(x + 0.117 + side * 0.082, -0.196, z + 0.332);
        glass.box(0xffffff, 0.035, 0.154, 0.115).translate(x + 0.31, -0.196, z + side * 0.141);
    }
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

    plank(-0.18, 0.23, 0.61, 0.83, 0x6b2716);
    plank(0.05, 0.073, 0.83, 0.876, 0x1a364a);
    plank(0.123, 0.07, 0.876, 0.915, 0x1b485b);
    plank(0.193, 0.073, 0.915, 0.958, 0x235567);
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
        const y = 0.187 + lift(u);
        fittings
            .drum(brass, 0.086, 0.074, 0.086, 16)
            .rotateX(Math.PI / 2)
            .translate(x, y, z + 0.008);
        fittings.paint(new TorusGeometry(0.068, 0.01, 5, 20), 0xffda85).translate(x, y, z + 0.048);
        lights
            .drum(0xffffff, 0.058, 0.048, 0.058, 12)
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

    panel(-1, 0, 0.065, 0xe99832);
    panel(-1, 0.065, 0.64, ivory);
    panel(-1, 0.64, 0.705, coral);
    panel(-1, 0.705, 1, ivory);
    panel(1, 0, 0.063, 0xe99832);
    panel(1, 0.063, 1, ivory);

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

export function createPlayground(surfaces: IslandSurfaces) {
    const group = new Group();
    const paint = new MeshStandardMaterial({
        vertexColors: true,
        side: DoubleSide,
        roughness: 0.91,
        bumpMap: grain,
        bumpScale: 0.009,
    });
    const water = createLagoon();
    const walls = createParts();
    const wood = createParts();
    const metal = createParts();
    const windows = createParts();
    addTower(walls, metal, windows);
    addLanding(walls, metal, wood);
    addCottage(walls, metal, windows);
    const lantern = new Mesh(
        new CylinderGeometry(0.244, 0.244, 0.31, 12),
        new MeshStandardMaterial({
            color: 0x799ca7,
            emissive: 0xffac38,
            roughness: 0.16,
            metalness: 0.24,
        })
    );
    lantern.position.set(towerX, 1.218, towerZ);

    const vessel = new Group();
    vessel.scale.setScalar(vesselScale);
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

    group.add(
        ...createHeadland(surfaces),
        walls.assemble(surfaces.plaster),
        wood.assemble(surfaces.beams),
        metal.assemble(brassTrim),
        windows.assemble(glass),
        lantern,
        water.mesh,
        vessel
    );

    function update(time: number, night: number) {
        const phase = 4.3 * vesselX + 2.4 * vesselZ + 1.75 * time;
        const chop = -3.3 * vesselX + 9.1 * vesselZ - 2.15 * time + Math.sin(phase);
        vessel.position.set(vesselX, seaLevel + 0.019 * Math.sin(phase) + 0.009 * Math.sin(chop), vesselZ);
        vessel.rotation.set(0.042 * Math.sin(1.41 * time), heading, 0.026 * Math.cos(phase));
        glass.emissiveIntensity = 1.65 * night;
        lantern.material.emissiveIntensity = 0.84 + night * (1.73 + 2.76 * Math.cos(0.86 * time) ** 8);
        water.uniforms.beacon.value = lantern.material.emissiveIntensity;
        water.uniforms.time.value = time;
        water.uniforms.night.value = night;

        // 沿垂直帆面的方向改变鼓起程度，让帆角始终连在桅杆和支索上。
        sails.scale.z = 1 + 0.115 * Math.sin(time * 1.4) + 0.048 * Math.sin(time * 3.7);
        sails.material.emissiveIntensity = 0.09 - 0.063 * night;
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
