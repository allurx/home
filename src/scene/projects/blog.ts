/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    Color,
    Euler,
    Group,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    PointLight,
    ShaderMaterial,
    SphereGeometry,
    TorusGeometry,
    Vector2,
} from "three";
import { createParts, lathe, roundedBox } from "../parts";
import { createPrint, grain, type SceneSurfaces } from "../surface";

type Parts = ReturnType<typeof createParts>;

const brass = 0xf7ba68;
const enamel = 0x08685f;
const ivory = 0xf7e9cb;
const cherry = 0xcc411d;
const cupX = 2.036;
const cupZ = 0.416;

function createEditor() {
    const { context, texture } = createPrint(768, 480);
    const background = context.createLinearGradient(0, 0, 768, 480);
    background.addColorStop(0, "#273451");
    background.addColorStop(0.62, "#10182a");
    background.addColorStop(1, "#172539");
    context.fillStyle = background;
    context.fillRect(0, 0, 768, 480);
    context.fillStyle = "#394561";
    context.fillRect(0, 0, 768, 48);
    for (const [i, color] of ["#ff6853", "#ffbd41", "#55de92"].entries()) {
        context.beginPath();
        context.arc(30 + i * 32, 24, 10, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
    }
    context.font = "bold 24px monospace";
    context.fillStyle = "#c8daf5";
    context.fillText("blog.ts", 336, 32);

    const pink = "#ff79aa";
    const aqua = "#70e9ff";
    const green = "#aaf78c";
    const gold = "#ffcf6b";
    const white = "#e1e9ff";
    const lines: [string, string][][] = [
        [
            [pink, "const "],
            [aqua, "post "],
            [pink, "= "],
            [gold, "{"],
        ],
        [
            [aqua, "  title"],
            [white, ": "],
            [green, '"Hello world!"'],
            [white, ","],
        ],
        [
            [aqua, "  tags"],
            [white, ": "],
            [green, '["Code", "Design"]'],
        ],
        [[gold, "}"]],
        [],
        [
            [pink, "async function "],
            [gold, "publish"],
            [white, "() {"],
        ],
        [
            [pink, "  await "],
            [aqua, "blog."],
            [gold, "write"],
            [white, "(post)"],
        ],
        [
            [pink, "  return "],
            [aqua, "post.title"],
        ],
        [[white, "}"]],
    ];
    for (const [index, line] of lines.entries()) {
        const y = 95 + index * 44;
        context.font = "26px monospace";
        context.fillStyle = "#8291ab";
        context.fillText(String(index + 1), 24, y);
        context.font = "bold 39px monospace";
        let x = 73;
        for (const [color, text] of line) {
            context.fillStyle = color;
            context.fillText(text, x, y);
            x += context.measureText(text).width;
        }
    }
    context.fillStyle = "#4698cc";
    context.fillRect(0, 469, 768, 11);
    texture.anisotropy = 4;
    return texture;
}

// 以铰链为原点，屏框、玻璃与光标随屏盖一起后仰。
function createDisplay() {
    const lid = new Group();
    const frame = createParts();
    frame.paint(roundedBox(3.08, 2, 0.095, 0.046), 0x969da7).translate(0, 1, 0);
    frame.paint(roundedBox(3.045, 1.963, 0.035, 0.017), 0x12141c).translate(0, 1, 0.04);
    frame
        .drum(0x263e5a, 0.017, 0.007)
        .rotateX(Math.PI / 2)
        .translate(0, 1.949, 0.058);
    lid.add(frame.assemble(new MeshStandardMaterial({ vertexColors: true, metalness: 0.57, roughness: 0.27 })));

    // 防眩涂层散开灯泡的亮斑。光标单独闪烁，不必重复上传整张屏幕。
    const glass = new MeshStandardMaterial({
        color: 0x060818,
        roughness: 0.365,
        metalness: 0.72,
        emissiveMap: createEditor(),
        emissive: 0xffffff,
    });
    const screen = new Mesh(new PlaneGeometry(2.936, 1.835), glass);
    screen.position.set(0, 1.014, 0.06);
    const cursor = new Mesh(new PlaneGeometry(0.024, 0.136), new MeshBasicMaterial({ color: 0xc5f6ff }));
    cursor.position.set(-1.065, 0.278, 0.064);
    // 把补光放在屏幕后，让键盘接到屏幕的冷光，同时玻璃不会映出自己的光斑。
    const spill = new PointLight(0x75bcff, 0, 2.9);
    spill.position.set(0, 0.74, -0.26);
    lid.add(screen, cursor, spill);
    lid.position.set(0, 0.128, -0.856);
    lid.rotation.x = -0.239;
    return { lid, cursor, glass, spill };
}

function addLaptop(metal: Parts, matte: Parts) {
    // 氧化铝机壳的上沿、触控板和指槽各自接住一道窄高光。
    metal.paint(roundedBox(3.08, 0.118, 2.12, 0.052), 0x696e78).translate(0, 0.059, 0.16);
    metal.paint(roundedBox(3.075, 0.048, 2.114, 0.023), 0x969aa3).translate(0, 0.102, 0.16);
    metal.paint(roundedBox(1.168, 0.022, 0.665, 0.011), 0x424756).translate(0, 0.12, 0.795);
    metal.box(0x828995, 1.135, 0.012, 0.635).translate(0, 0.129, 0.795);
    metal.paint(roundedBox(0.56, 0.04, 0.036, 0.018), 0x484955).translate(0, 0.087, 1.21);
    for (const z of [-0.61, -0.37]) matte.box(0x181821, 0.02, 0.041, 0.145).translate(1.537, 0.068, z);

    matte
        .drum(0x1b1d26, 0.075, 2.58)
        .rotateZ(Math.PI / 2)
        .translate(0, 0.136, -0.82);
    matte.box(0x101016, 2.713, 0.022, 1.027).translate(0, 0.129, -0.168);
}

function createKeyboard() {
    // 在一张图上印字。每颗键帽按自身宽度取样对应的格子，正投影到弧边和上表面。
    const keys = createParts();
    const key = roundedBox(0.163, 0.044, 0.153, 0.016, 3);
    const rows = [
        "esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 • ◦",
        "~ 1 2 3 4 5 6 7 8 9 0 - = del",
        "tab Q W E R T Y U I O P [ ] \\",
        "caps A S D F G H J K L ; ' enter",
        "shift Z X C V B N M , . / shift",
        "fn ctrl alt cmd space cmd alt ← ↑ ↓ →",
    ];
    const widths: Record<string, number> = { del: 2, tab: 2, caps: 2, enter: 2, shift: 2.5, space: 5 };
    const { context, texture } = createPrint(600, 240);
    texture.flipY = false;
    texture.anisotropy = 4;
    context.fillStyle = "#252832";
    context.fillRect(0, 0, 600, 240);
    context.fillStyle = "#e6e9f5";
    context.font = "bold 20px monospace";
    context.textAlign = "center";
    for (const [row, labels] of rows.entries()) {
        let offset = 0;
        for (const label of labels.split(" ")) {
            const width = widths[label] ?? 1;
            const center = offset + width / 2;
            if (label !== "space") context.fillText(label, 40 * center, 40 * row + 26, width * 32);

            const cap = keys.paint(key.clone(), 0xffffff);
            const uv = cap.getAttribute("uv");
            const p = cap.getAttribute("position");
            for (let i = 0; i < p.count; i++) {
                uv.setXY(i, (center + (width * p.getX(i)) / 0.163) / 15, (row + 0.5 + p.getZ(i) / 0.153) / 6);
            }
            cap.scale((width * 0.178 - 0.015) / 0.163, 1, 1).translate(
                (center - 7.5) * 0.178,
                0.157,
                row * 0.167 - 0.584
            );
            offset += width;
        }
    }
    return keys.assemble(new MeshStandardMaterial({ map: texture, roughness: 0.62 }));
}

function addLamp(metal: Parts, ceramic: Parts) {
    const x = -2.04;
    ceramic
        .paint(
            lathe([
                [0, 0],
                [0.4, 0],
                [0.443, 0.023],
                [0.449, 0.081],
                [0.407, 0.123],
                [0.24, 0.164],
                [0, 0.167],
            ]),
            enamel
        )
        .translate(x, 0, 0);
    metal.drum(brass, 0.453, 0.032, 0.453, 40).translate(x, 0.046, 0);
    metal.drum(brass, 0.182, 0.14, 0.125).translate(x, 0.204, 0);

    // 两段平行连杆共用三个带锁紧螺帽的转轴。
    function arm(from: Vector2, to: Vector2) {
        const angle = Math.atan2(from.x - to.x, to.y - from.y);
        for (const offset of [-0.069, 0.069]) {
            metal
                .drum(brass, 0.034, from.distanceTo(to))
                .translate(offset, 0, 0)
                .rotateZ(angle)
                .translate((from.x + to.x) / 2, (from.y + to.y) / 2, 0);
        }
    }
    const foot = new Vector2(x, 0.298);
    const elbow = new Vector2(-2.566, 1.42);
    const head = new Vector2(-2.06, 2.383);
    arm(foot, elbow);
    arm(elbow, head);
    for (const joint of [foot, elbow, head]) {
        ceramic
            .drum(enamel, 0.117, 0.135, 0.117, 24)
            .rotateX(Math.PI / 2)
            .translate(joint.x, joint.y, 0);
        metal
            .drum(brass, 0.073, 0.178, 0.073, 24)
            .rotateX(Math.PI / 2)
            .translate(joint.x, joint.y, 0);
        metal
            .drum(0x93532b, 0.037, 0.215, 0.037, 6)
            .rotateX(Math.PI / 2)
            .translate(joint.x, joint.y, 0);
    }

    // 灯罩的搪瓷外壳、黄铜卷边和暖白内壁沿同一轴线倾斜。
    const shade = lathe([
        [0.56, 0],
        [0.57, 0.027],
        [0.566, 0.064],
        [0.463, 0.32],
        [0.39, 0.419],
        [0.318, 0.48],
        [0.2, 0.51],
        [0, 0.515],
    ]);
    const lining = lathe([
        [0, 0.49],
        [0.204, 0.484],
        [0.352, 0.394],
        [0.44, 0.302],
        [0.545, 0],
    ]);
    const rim = new TorusGeometry(0.552, 0.024, 8, 48).rotateX(Math.PI / 2);
    const socket = metal.drum(brass, 0.176, 0.16, 0.127, 24).translate(0, 0.574, 0);
    const light = new MeshBasicMaterial({ color: 0xffe1a8 });
    const bulb = new Mesh(new SphereGeometry(0.204, 24, 12).translate(0, 0.11, 0), light);
    const mount = new Matrix4()
        .makeTranslation(head.x, head.y, 0)
        .multiply(new Matrix4().makeRotationFromEuler(new Euler(-0.47, 0, 0.59)))
        .multiply(new Matrix4().makeTranslation(0, -0.66, 0));
    for (const part of [
        ceramic.paint(shade, enamel),
        ceramic.paint(lining, ivory),
        metal.paint(rim, brass),
        socket,
        bulb.geometry,
    ]) {
        part.applyMatrix4(mount);
    }
    const glow = new PointLight(0xffaf56, 1, 4.2);
    glow.position.set(0, -0.24, 0).applyMatrix4(mount);
    return { bulb, glow };
}

function addPlant(matte: Parts, ceramic: Parts) {
    const x = 2.068;
    const z = -0.526;
    const pot = lathe(
        [
            [0.256, 0],
            [0.284, 0.024],
            [0.362, 0.445],
            [0.362, 0.489],
            [0.338, 0.5],
            [0.311, 0.489],
            [0.313, 0.405],
        ],
        64
    );
    const points = pot.getAttribute("position");
    const uv = pot.getAttribute("uv");
    for (let i = 0; i < points.count; i++) {
        const groove = 1 + 0.03 * Math.cos(uv.getX(i) * 48 * Math.PI);
        points.setX(i, points.getX(i) * groove);
        points.setZ(i, points.getZ(i) * groove);
    }
    pot.computeVertexNormals();
    ceramic.paint(pot, ivory).translate(x, 0, z);
    matte.drum(0x493427, 0.317, 0.049).translate(x, 0.435, z);

    // 叶片从根部向外展开，中央沿叶脉轻折，两翼在叶尖收拢。
    const base = new Color(0x124934);
    const dye = new Color();
    for (let i = 0; i < 12; i++) {
        const length = 1.36 - i * 0.039 + 0.16 * Math.sin(4.1 * i);
        const spread = 0.11 + 0.058 * i;
        const leaf = matte.paint(new SphereGeometry(1, 12, 10), 0xffffff);
        const points = leaf.getAttribute("position");
        const colors = leaf.getAttribute("color");
        for (let j = 0; j < points.count; j++) {
            const t = (points.getY(j) + 1) / 2;
            const u = points.getX(j);
            const curl = spread * (0.21 * t + 0.77 * t * t);
            points.setXYZ(
                j,
                u * 0.219 * (1.1 - 0.56 * t) + t * t * 0.185 * Math.sin(i * 3.71),
                length * t * (1 - spread * t * 0.68),
                curl + 0.062 * Math.abs(u) + points.getZ(j) * 0.022
            );
            dye.setHex(i % 3 === 0 ? 0xb4d64d : 0x53b35e).lerp(base, 1 - t);
            dye.multiplyScalar(1.0 + u * 0.3 + (Math.abs(u) < 0.01 ? 0.31 : 0));
            colors.setXYZ(j, dye.r, dye.g, dye.b);
        }
        leaf.computeVertexNormals();
        leaf.rotateY(i * 2.4).translate(x, 0.42, z);
    }
}

function addMug({ drum, paint }: Parts) {
    const saucer = lathe([
        [0, 0],
        [0.36, 0],
        [0.474, 0.055],
        [0.478, 0.084],
        [0.46, 0.101],
        [0.32, 0.059],
        [0, 0.059],
    ]);
    paint(saucer, ivory).translate(cupX, 0, cupZ);
    const cup = lathe([
        [0.24, 0.057],
        [0.262, 0.075],
        [0.267, 0.11],
        [0.334, 0.167],
        [0.374, 0.28],
        [0.385, 0.485],
        [0.375, 0.676],
        [0.365, 0.695],
        [0.341, 0.698],
        [0.327, 0.676],
        [0.325, 0.581],
    ]);
    paint(cup, cherry).translate(cupX, 0, cupZ);
    const rim = cup.getAttribute("color");
    const points = cup.getAttribute("position");
    const glaze = new Color();
    for (let i = 0; i < points.count; i++) {
        const h = points.getY(i);
        const flow = 0.07 * Math.cos(17 * Math.atan2(points.getX(i), points.getZ(i)) + h);
        glaze.setHex(h > 0.68 || h < 0.1 ? ivory : cherry).multiplyScalar(0.19 + 1.6 * h + flow);
        rim.setXYZ(i, glaze.r, glaze.g, glaze.b);
    }

    paint(new TorusGeometry(0.178, 0.047, 10, 28), cherry)
        .rotateY(0.35)
        .translate(cupX + 0.386, 0.411, cupZ - 0.141);

    // 杯壁内侧的咖啡油脂聚成薄环，边缘厚薄略有变化。
    const coffee = drum(0x271209, 0.328, 0.027, 0.328, 56);
    const foam = paint(new TorusGeometry(0.306, 0.021, 6, 56), 0xbc7239);
    const crema = foam.getAttribute("position");
    const color = foam.getAttribute("color");
    for (let i = 0; i < crema.count; i++) {
        const a = Math.atan2(crema.getY(i), crema.getX(i));
        const ripple = Math.sin(8 * a + 2 * Math.sin(5 * a)) + 0.53 * Math.cos(a * 17);
        const scale = 1 + 0.032 * ripple;
        color.setXYZ(i, 0.39 + 0.17 * ripple, 0.132 + 0.06 * ripple, 0.026);
        crema.setXYZ(i, crema.getX(i) * scale, crema.getY(i) * scale, crema.getZ(i) * 0.42);
    }
    coffee.translate(cupX, 0.6, cupZ);
    foam.rotateX(Math.PI / 2).translate(cupX, 0.614, cupZ);
}

function createSteam(uniforms: { time: { value: number }; night: { value: number } }) {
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
                float eddy=texture2D(noiseMap,vec2(h*0.17-time*0.04,vUv.x*0.46)).r-0.85;
                float x=vUv.x-0.5+sin(up)*h*0.145+swirl*h*0.52;
                float width=0.042+0.21*h;
                float spread=0.085+0.062*sin(1.5*up)+h*eddy*1.23;
                float mist=1.0-smoothstep(0.,width,abs(abs(x)-spread));
                float density=mist*smoothstep(0.0,0.13,h)*(1.0-smoothstep(0.16,0.98,h));
                vec3 color=mix(vec3(0.86,0.81,0.74),vec3(0.78,0.83,1.0),night);
                gl_FragColor=vec4(color,density*(0.244+swirl+eddy));
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new Mesh(new PlaneGeometry(1.03, 1.18), vapor);
    mesh.position.set(cupX, 1.23, cupZ);
    return mesh;
}

// 木纹沿桌面连续转过封边。
function createDesktop(surfaces: SceneSurfaces) {
    const walnut = createParts();
    const board = walnut.paint(
        lathe(
            [
                [0, -0.17],
                [2.58, -0.17],
                [2.64, -0.158],
                [2.711, -0.106],
                [2.724, -0.068],
                [2.72, -0.034],
                [2.708, -0.012],
                [2.668, 0],
                [0, 0],
            ],
            96
        ),
        0x7b442d
    );
    const positions = board.getAttribute("position");
    const uv = board.getAttribute("uv");
    // 按超椭圆的极径展开圆环，保留桌板上下沿的圆角。
    for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const z = positions.getZ(i);
        const a = Math.atan2(z, x);
        const corner = (Math.cos(a) ** 6 + Math.sin(a) ** 6) ** (-1 / 6);
        positions.setXYZ(i, x * corner, y, z * corner * 0.556);
        uv.setXY(i, z * corner * 0.16 - y * 0.3, x * corner * 0.194);
    }
    board.computeVertexNormals();
    return walnut.assemble(surfaces.beams);
}

export function createBlog(surfaces: SceneSurfaces) {
    const group = new Group();
    const desk = new Group();
    desk.position.y = -1.087;
    group.add(desk);

    const aluminum = createParts();
    const matte = createParts();
    const ceramic = createParts();
    const fittings = createParts();
    addLaptop(aluminum, matte);
    const display = createDisplay();
    const lamp = addLamp(fittings, ceramic);
    addPlant(matte, ceramic);
    addMug(ceramic);

    const uniforms = { time: { value: 0 }, night: { value: 0 } };
    desk.add(
        createDesktop(surfaces),
        aluminum.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                metalness: 0.62,
                roughness: 0.41,
                roughnessMap: grain,
                bumpMap: grain,
                bumpScale: 0.002,
            })
        ),
        fittings.assemble(new MeshStandardMaterial({ vertexColors: true, metalness: 0.76, roughness: 0.26 })),
        ceramic.assemble(
            new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.235,
                roughnessMap: grain,
                bumpMap: grain,
                bumpScale: 0.004,
            })
        ),
        matte.assemble(new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, map: grain })),
        lamp.bulb,
        lamp.glow,
        createKeyboard(),
        display.lid,
        createSteam(uniforms)
    );

    function update(time: number, night: number) {
        uniforms.time.value = time;
        uniforms.night.value = night;
        display.cursor.visible = Math.cos(time * 5.6) >= 0;
        display.glass.emissiveIntensity = 1 + 0.28 * night;
        display.spill.intensity = 0.3 + 0.88 * night;
        lamp.glow.intensity = 2.65 + 8.15 * night;
    }
    update(0, 0);
    return { group, update };
}
