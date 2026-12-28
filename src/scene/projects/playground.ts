/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    BufferAttribute,
    BufferGeometry,
    DoubleSide,
    Euler,
    Float32BufferAttribute,
    Group,
    Mesh,
    Quaternion,
    ShaderMaterial,
    Vector3,
} from "three";
import type { OrthographicCamera } from "three";
import { createOcean } from "./playground/ocean";
import { createShip } from "./playground/ship";

// 在正交视图里保留一部分俯视角，让转弯时也能看清机身和双翼。
function createFlight() {
    const ship = createShip();
    const position = new Vector3();
    const pose = new Quaternion();
    const turn = new Euler(0, 0, 0, "ZYX");

    function orbit(angle: number) {
        const c = Math.cos(angle),
            s = Math.sin(angle);
        const dx = 3.06 * c,
            dy = -0.96 * s - 0.51 * c;
        position.set(3.06 * s, 0.96 * c - 0.51 * s, 2.82 * c);
        const bank = 0.86 + 0.12 * s;
        turn.set(bank, Math.atan2(1.03 * s, Math.hypot(dx, dy)), Math.atan2(dy, dx));
        pose.setFromEuler(turn);
        return 0.326 + 0.047 * c;
    }

    // 逐点回溯两个喷口的历史位置，暂停、恢复和减少动态效果下都能绘出完整尾迹。
    const count = 48;
    const points = new BufferAttribute(new Float32Array((count + 1) * 12), 3);
    const uv = [],
        indices = [];
    for (let i = 0; i <= count; i++) {
        for (let j = 0; j < 2; j++) {
            uv.push(i / count, -1, i / count, 1);
            const k = i * 4 + j * 2;
            if (i) indices.push(k - 4, k - 3, k, k, k - 3, k + 1);
        }
    }
    const ribbon = new BufferGeometry();
    ribbon.setAttribute("position", points);
    ribbon.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    ribbon.setIndex(indices);
    const wake = new Mesh(
        ribbon,
        new ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
            forceSinglePass: true,
            vertexShader: `
            varying vec2 plume;
            void main(){
                plume=uv;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
            fragmentShader: `
            varying vec2 plume;
            void main(){
                float age=plume.x;
                float d=plume.y*plume.y;
                float fade=smoothstep(0.,.108,age)*(1.-smoothstep(.06,.95,age));
                vec3 color=mix(vec3(.0,.86,1.8),vec3(.27,.093,1.),smoothstep(.09,.57,age));
                color+=vec3(.57,1.28,1.47)*exp(-88.*d);
                gl_FragColor=vec4(color,fade*(.67*exp(-29.*d)+.29*exp(-4.*d)));
                #include <colorspace_fragment>
            }`,
        })
    );
    wake.frustumCulled = false;
    const edge = new Vector3(),
        nozzle = new Vector3();
    function update(time: number) {
        const angle = time * 0.207 - 0.89;
        ship.mesh.scale.setScalar(orbit(angle));
        ship.mesh.position.copy(position);
        ship.mesh.quaternion.copy(pose);
        ship.update(time);

        for (let i = 0; i <= count; i++) {
            const age = i / count;
            const size = orbit(angle - 1.14 * age);
            edge.set(0, 0.11 - age * 0.061, 0).applyQuaternion(pose);
            for (let j = 0; j < 2; j++) {
                nozzle
                    .set(-2.05 - 0.71 * Math.sin(age * Math.PI), 0, (j ? 0.68 : -0.68) * (1 - age))
                    .multiplyScalar(size)
                    .applyQuaternion(pose)
                    .add(position);
                const k = 4 * i + 2 * j;
                points.setXYZ(k, nozzle.x - edge.x, nozzle.y - edge.y, nozzle.z - edge.z);
                points.setXYZ(k + 1, nozzle.x + edge.x, nozzle.y + edge.y, nozzle.z + edge.z);
            }
        }
        points.needsUpdate = true;
    }
    return { craft: ship.mesh, wake, update };
}

export function createPlayground(camera: OrthographicCamera) {
    const group = new Group(),
        frame = new Group(),
        system = new Group();
    // 飞船的轨道和星球的偏移都按画面上的方向计算。
    frame.quaternion.copy(camera.quaternion);
    group.add(frame);
    frame.add(system);
    const ocean = createOcean();
    const flight = createFlight();
    system.add(ocean.mesh, flight.craft, flight.wake);

    function update(time: number, night: number) {
        flight.update(time);
        system.position.set(-0.335 * flight.craft.position.x, -0.044 - 0.074 * flight.craft.position.y, 0);
        ocean.update(time, night);
    }
    return { group, update };
}
