/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BoxGeometry,
    Color,
    DataTexture,
    Group,
    LatheGeometry,
    LinearFilter,
    LinearMipmapLinearFilter,
    Mesh,
    MeshStandardMaterial,
    PlaneGeometry,
    ShaderMaterial,
    SphereGeometry,
    TorusGeometry,
    Vector2,
    Vector3,
} from "three";
import { createParts } from "../parts";
import { grain } from "../surface";

type Parts = ReturnType<typeof createParts>;

const ivory = 0xf0e7d0;
const sand = 0xa69073;
const cherry = 0xd95039;
const petrol = 0x18797a;
const ink = 0x293242;
const monitorX = -0.19;
const cupX = 1.54;
const cupZ = 0.37;

function lathe(profile: [number, number][], sides = 40) {
    return new LatheGeometry(
        profile.map(([radius, y]) => new Vector2(radius, y)),
        sides
    );
}

function createDesk() {
    // 同一块木料沿切面展开。纹理随木结弯曲，细纤维通过 mipmap 在缩小时平滑过渡。
    const width = 256;
    const height = 128;
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const knot = Math.hypot((x - 69) * 0.29, y - 70);
            const wave = 2.8 * Math.sin(x * 0.049 + y * 0.097) + 0.9 * Math.sin(x * 0.125 - y * 0.16);
            const ring = 1.5 * y + wave + 15 * Math.exp(-knot * 0.098);
            const fiber = 0.08 * Math.sin(ring * 1.85 + Math.sin(x / 6)) + 0.13 * Math.sin(0.31 * ring);
            const tint = 0.805 + fiber - 0.29 * Math.cos(ring * 0.47) ** 12;
            const offset = 4 * (y * width + x);
            data[offset] = 201 * tint;
            data[offset + 1] = 100 * tint ** 1.5;
            data[offset + 2] = 46 * tint ** 2;
            data[offset + 3] = 255;
        }
    }
    const maple = new DataTexture(data, width, height);
    maple.magFilter = LinearFilter;
    maple.minFilter = LinearMipmapLinearFilter;
    maple.generateMipmaps = true;
    maple.needsUpdate = true;

    // 圆角和下缘的倒角接住不同方向的光。
    const slab = lathe(
        [
            [0, -1.1],
            [2.17, -1.1],
            [2.24, -1.065],
            [2.34, -0.94],
            [2.37, -0.82],
            [2.36, -0.74],
            [2.34, -0.71],
            [2.29, -0.68],
            [0, -0.68],
        ],
        64
    ).scale(1, 1, 0.581);
    const p = slab.getAttribute("position");
    const uv = slab.getAttribute("uv");
    for (let i = 0; i < p.count; i++) {
        uv.setXY(i, 0.5 + p.getX(i) * 0.2, 0.6 + 0.23 * p.getZ(i) + (p.getY(i) + 0.68) * 0.54);
    }
    const wood = new MeshStandardMaterial({ map: maple, bumpMap: maple, bumpScale: 0.045, roughness: 0.54 });
    const desk = new Mesh(slab, wood);
    desk.receiveShadow = true;
    return desk;
}

// 保留方盒的索引，用中央一格铺平外壳，各边的细分顶点沿圆角法线展开。
function roundedCase(width: number, height: number, depth: number, radius: number, steps: 3 | 5 = 5) {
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

function addComputer(parts: Parts) {
    const { box, paint } = parts;
    function rounded(tint: number, width: number, height: number, depth: number, radius: number) {
        return paint(roundedCase(width, height, depth, radius), tint);
    }

    // 用分层的圆角外壳和深色内框包住显像管。
    rounded(0x916951, 1.94, 0.23, 1.16, 0.08).translate(monitorX, -0.595, -0.41);
    rounded(0xd3c3a4, 2.07, 2.14, 1.27, 0.18).translate(monitorX, 0.55, -0.5);
    rounded(0x826f5e, 2.089, 2.155, 0.092, 0.045).translate(monitorX, 0.56, -0.135);
    rounded(ivory, 2.17, 2.2, 0.43, 0.15).translate(monitorX, 0.56, 0.07);
    rounded(sand, 1.91, 1.53, 0.32, 0.155).translate(monitorX, 0.765, 0.156);
    rounded(0x182b2b, 1.78, 1.412, 0.31, 0.153).translate(monitorX, 0.765, 0.186);
    box(0x66ebae, 0.13, 0.045, 0.035).translate(monitorX + 0.81, -0.306, 0.296);

    // 软驱、分色铭牌和散热槽。
    box(ink, 0.87, 0.091, 0.035).translate(monitorX + 0.45, -0.134, 0.296);
    box(cherry, 0.224, 0.088, 0.077).translate(monitorX + 0.55, -0.306, 0.303);
    for (const [i, stripe] of [cherry, 0xffac28, 0x49c9ae].entries()) {
        box(stripe, 0.109, 0.222, 0.034)
            .rotateZ(-0.29)
            .translate(monitorX - 0.78 + i * 0.117, -0.236, 0.294);
    }
    for (let i = 0; i < 6; i++) {
        box(0x89654c, 0.027, 0.415, 0.057).translate(monitorX + 1.034, 1.073, -0.94 + i * 0.125);
        box(0x916e56, 0.068, 0.018, 0.437).translate(monitorX + 0.125 * i, 1.617, -0.636);
    }

    // 键床略暗，磨圆的键帽上缘接住光线。
    rounded(sand, 2.044, 0.15, 0.677, 0.07).translate(monitorX, -0.621, 0.853);
    rounded(ivory, 2.064, 0.12, 0.69, 0.053).rotateX(0.12).translate(monitorX, -0.545, 0.85);
    box(0x66594c, 1.963, 0.018, 0.615).rotateX(0.12).translate(monitorX, -0.48, 0.85);
    const key = roundedCase(0.149, 0.091, 0.12, 0.02, 3);
    for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 11; column++) {
            const space = row === 3 && column === 5;
            if (row === 3 && column >= 3 && column <= 7 && !space) continue;
            let tint = row === 3 ? 0xac967a : 0xf3e7d2;
            if (column === 0 && row === 0) tint = cherry;
            if (column === 10 || space) tint = petrol;
            paint(key.clone(), tint)
                .scale(space ? 5.65 : 1, 1, 1)
                .rotateX(0.12)
                .translate(monitorX + (column - 5) * 0.175, -0.422 - row * 0.018, 0.624 + row * 0.15);
        }
    }
}

interface AnimationUniforms {
    time: { value: number };
    night: { value: number };
}

function createScreen(uniforms: AnimationUniforms) {
    // 用发光线段在弧形玻璃内画出字符，反光随观察角度移动。
    const material = new ShaderMaterial({
        uniforms: { ...uniforms },
        vertexShader: `
            varying vec2 point;
            varying vec3 reflection;
            void main() {
                point = position.xy;
                vec3 lens = vec3(point, 0.102 - 0.083 * dot(point, point));
                vec3 normalView = normalize(normalMatrix * vec3(0.5 * point, 1.0));
                reflection = reflect(vec3(0,0,-1), normalView);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(lens,1.0);
            }`,
        fragmentShader: `
            varying vec2 point;
            varying vec3 reflection;
            uniform float time, night;
            float stroke(vec2 p, vec2 a, vec2 b) {
                vec2 d = b-a;
                return length(p-a-clamp(dot(p-a,d)/dot(d,d),0.,1.)*d);
            }
            void main() {
                vec2 edge = max(abs(point)-vec2(0.681,0.48),0.0);
                if(length(edge)>0.15) discard;
                vec2 p = point + vec2(0.07,-0.025);
                float d = min(stroke(abs(p),vec2(0.53,0.),vec2(0.29,0.198)),
                              stroke(p,vec2(-0.102,-0.29),vec2(0.102,0.29)));
                if(cos(3.7*time)>-0.24) d = min(d,stroke(p,vec2(0.596,-0.236),vec2(0.72,-0.236)));
                float aa = max(fwidth(d)*0.65,0.002);
                float phosphor = 1.0-smoothstep(0.048-aa,0.048+aa,d);
                float halo = exp(-d*15.0) * (0.21+0.22*night);
                vec3 glow = vec3(0.18,1.0,0.63)*(phosphor+halo);
                vec3 glass = vec3(0.01,0.042,0.049)*(1.0-dot(point,point));
                float sky = smoothstep(-0.37,0.25,reflection.y-0.23*reflection.x);
                float scan = 1.0-smoothstep(0.006,0.018,fwidth(point.y));
                glow *= 1.0+0.14*sin(point.y*222.)*scan;
                gl_FragColor = vec4(glass + glow + vec3(0.16,0.278,0.30)*sky*(1.0-0.66*night),1.);
                #include <colorspace_fragment>
            }`,
    });
    const screen = new Mesh(new PlaneGeometry(1.68, 1.27, 16, 12), material);
    screen.position.set(monitorX, 0.765, 0.335);
    return screen;
}

function addPlant({ drum, paint }: Parts) {
    const x = -1.809;
    const z = -0.14;
    const pot = lathe([
        [0.25, -0.69],
        [0.273, -0.672],
        [0.351, -0.327],
        [0.398, -0.314],
        [0.4, -0.208],
        [0.376, -0.192],
        [0.339, -0.194],
        [0.332, -0.275],
    ]);
    paint(pot, 0xd06f43).translate(x, 0, z);
    drum(0x4a3124, 0.333, 0.052).translate(x, -0.25, z);

    // 叶片从根部向外展开，中央沿叶脉轻折，两翼在叶尖收拢。
    const base = new Color(0x124934);
    const dye = new Color();
    for (let i = 0; i < 12; i++) {
        const length = 1.265 - i * 0.041;
        const spread = 0.11 + 0.061 * i;
        const leaf = paint(new SphereGeometry(1, 12, 10), 0xffffff);
        const points = leaf.getAttribute("position");
        const colors = leaf.getAttribute("color");
        for (let j = 0; j < points.count; j++) {
            const t = (points.getY(j) + 1) / 2;
            const u = points.getX(j);
            const curl = spread * (0.31 * t + 0.66 * t * t);
            points.setXYZ(
                j,
                u * 0.195 * (1.1 - 0.52 * t),
                length * t * (1 - spread * t * 0.73),
                curl + 0.062 * Math.abs(u) + points.getZ(j) * 0.022
            );
            dye.setHex(i % 3 === 0 ? 0xb8e153 : 0x6ad754).lerp(base, 1 - t);
            dye.multiplyScalar(1.0 + u * 0.3 + (Math.abs(u) < 0.01 ? 0.18 : 0));
            colors.setXYZ(j, dye.r, dye.g, dye.b);
        }
        leaf.computeVertexNormals();
        leaf.rotateY(i * 2.4).translate(x, -0.263, z);
    }
}

function addMug({ drum, paint }: Parts) {
    // 杯壁沿口翻回内部，保留胎体厚度和一圈露白的釉边。
    const saucer = lathe([
        [0, -0.68],
        [0.4, -0.675],
        [0.508, -0.617],
        [0.51, -0.596],
        [0.5, -0.583],
        [0.379, -0.613],
        [0, -0.613],
    ]);
    paint(saucer, 0x329998).translate(cupX, 0, cupZ);
    const cup = lathe([
        [0.23, -0.614],
        [0.265, -0.599],
        [0.296, -0.54],
        [0.329, -0.36],
        [0.351, -0.16],
        [0.362, -0.03],
        [0.354, -0.005],
        [0.326, -0.005],
        [0.32, -0.123],
    ]);
    paint(cup, cherry).translate(cupX, 0, cupZ);
    const rim = cup.getAttribute("color");
    const points = cup.getAttribute("position");
    const uv = cup.getAttribute("uv");
    const glaze = new Color();
    for (let i = 0; i < points.count; i++) {
        const y = points.getY(i);
        const streak = Math.sin(6 * Math.PI * uv.getX(i) + y);
        glaze.setHex(y > -0.02 ? ivory : cherry).multiplyScalar(1.13 + y * 0.94 + 0.083 * streak);
        rim.setXYZ(i, glaze.r, glaze.g, glaze.b);
    }
    paint(new TorusGeometry(0.174, 0.051, 12, 24), cherry).translate(cupX + 0.387, -0.296, cupZ);
    drum(0x391811, 0.325, 0.024, 0.325, 40).translate(cupX, -0.066, cupZ);
    paint(new TorusGeometry(0.313, 0.012, 6, 40), 0xb77843)
        .rotateX(Math.PI / 2)
        .translate(cupX, -0.055, cupZ);

    // 杯身藏着一张笑脸。
    for (const side of [-1, 1]) {
        paint(new SphereGeometry(0.039, 10, 6), ink)
            .scale(1, 1, 0.45)
            .translate(cupX + side * 0.116, -0.255, cupZ + 0.315);
    }
    paint(new TorusGeometry(0.081, 0.019, 6, 12, Math.PI), ink)
        .rotateZ(Math.PI)
        .translate(cupX, -0.319, cupZ + 0.324);
}

function createSteam(uniforms: AnimationUniforms) {
    const vapor = new ShaderMaterial({
        uniforms: { ...uniforms, noiseMap: { value: grain } },
        transparent: true,
        depthWrite: false,
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv=uv;
                vec4 center=modelViewMatrix * vec4(0.,0.,0.,1.);
                center.xy+=position.xy;
                gl_Position=projectionMatrix * center;
            }`,
        fragmentShader: `
            uniform float time, night;
            uniform sampler2D noiseMap;
            varying vec2 vUv;
            void main() {
                float h=vUv.y;
                float up=7.0*h-time*1.93;
                float swirl=texture2D(noiseMap,vec2(vUv.x*0.23,up*0.051)).r-0.85;
                float x=vUv.x-0.5+sin(up)*h*0.145+swirl*h*0.52;
                float width=0.042+0.21*h;
                float spread=0.085+0.062*sin(1.5*up);
                float mist=1.0-smoothstep(0.,width,abs(abs(x)-spread));
                float density=mist*smoothstep(0.0,0.13,h)*(1.0-smoothstep(0.16,0.98,h));
                vec3 color=mix(vec3(0.31,0.32,0.35),vec3(0.87,0.9,1.0),night);
                gl_FragColor=vec4(color,density*(0.54+swirl));
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new Mesh(new PlaneGeometry(1.03, 1.18), vapor);
    mesh.position.set(cupX, 0.529, cupZ);
    return mesh;
}

export function createBlog() {
    const group = new Group();
    const matte = createParts();
    const ceramic = createParts();
    addComputer(matte);
    addPlant(matte);
    addMug(ceramic);
    const housing = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.79,
        map: grain,
        bumpMap: grain,
        bumpScale: 0.027,
    });
    const glaze = new MeshStandardMaterial({ vertexColors: true, roughness: 0.245 });
    const uniforms = { time: { value: 0 }, night: { value: 0 } };
    group.add(
        createDesk(),
        matte.assemble(housing),
        ceramic.assemble(glaze),
        createScreen(uniforms),
        createSteam(uniforms)
    );

    function update(time: number, night: number) {
        uniforms.time.value = time;
        uniforms.night.value = night;
    }

    update(0, 0);
    return { group, update };
}
