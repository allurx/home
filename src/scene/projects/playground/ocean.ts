/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    MathUtils,
    Mesh,
    RepeatWrapping,
    ShaderMaterial,
    SphereGeometry,
} from "three";

// 沿用 Playground 海面的周期波场。红绿通道存斜率，蓝通道存水下光斑的强度。
function createWaves() {
    const size = 128;
    const mask = size - 1;
    const pixels = new Uint8Array(size * size * 4);
    const density = new Float32Array(size * size);
    const modes = Array.from({ length: 14 }, (_, i) => {
        const a = i * 2.39996;
        const k = 3 + i * 0.39;
        const u = Math.round(k * Math.cos(a));
        const v = Math.round(k * Math.sin(a));
        const wave = Float32Array.from({ length: size }, (_, t) => Math.cos((t * Math.PI * 2) / size + i * 0.61) / k);
        return { u, v, wave };
    });
    const add = (x: number, y: number, weight: number) => {
        const i = (y & mask) * size + (x & mask);
        density[i] = (density[i] ?? 0) + weight;
    };
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            let dx = 0;
            let dy = 0;
            for (const { u, v, wave } of modes) {
                const s = wave[(u * x + v * y) & mask] ?? 0;
                dx += s * u;
                dy += s * v;
            }
            const i = (x + y * size) * 4;
            pixels[i] = MathUtils.clamp(128 + dx * 19, 0, 255);
            pixels[i + 1] = MathUtils.clamp(128 + dy * 19, 0, 255);
            pixels[i + 3] = 255;

            const px = x + dx * 2.15;
            const py = y + dy * 2.15;
            const a = Math.floor(px);
            const b = Math.floor(py);
            const u = px - a;
            const v = py - b;
            add(a, b, (1 - u) * (1 - v));
            add(a + 1, b, u * (1 - v));
            add(a, b + 1, (1 - u) * v);
            add(a + 1, b + 1, u * v);
        }
    }
    for (let i = 0; i < density.length; i++) pixels[i * 4 + 2] = Math.min(255, (density[i] ?? 0) * 45);
    const waves = new DataTexture(pixels, size, size);
    waves.generateMipmaps = true;
    waves.minFilter = LinearMipmapLinearFilter;
    waves.magFilter = LinearFilter;
    waves.wrapS = waves.wrapT = RepeatWrapping;
    waves.needsUpdate = true;
    return waves;
}

export function createOcean() {
    const time = { value: 0 };
    const night = { value: 0 };
    const material = new ShaderMaterial({
        uniforms: { time, night, waves: { value: createWaves() } },
        vertexShader: `
            varying vec3 p, facing;
            void main() {
                p = normal;
                facing = normalMatrix * normal;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            }`,
        fragmentShader: `
            varying vec3 p, facing;
            uniform float time, night;
            uniform sampler2D waves;

            float noise(vec3 v) {
                vec3 cell=floor(v), f=smoothstep(0.,1.,fract(v));
                float n=dot(cell,vec3(1.,57.,113.));
                vec4 xy=n+vec4(0.,1.,57.,58.);
                vec4 layer=mix(fract(sin(xy)*24831.),fract(sin(xy+113.)*24831.),f.z);
                vec2 rows=mix(layer.xz,layer.yw,f.x);
                return mix(rows.x,rows.y,f.y);
            }
            float stars(vec2 uv) {
                vec2 cell=floor(uv);
                vec3 seed=fract(vec3(cell.xyx)*vec3(.11369,.1031,.0973));
                seed+=dot(seed,seed.yzx+19.19);
                seed=fract((seed.xxy+seed.yzz)*seed.zyx);
                vec2 p=fract(uv)-.17-.66*seed.xy;
                float r=dot(p,p);
                return smoothstep(.77,.995,seed.z)*(exp(-r*179.)+.13*exp(-r*20.));
            }
            void main() {
                vec3 n=normalize(facing);
                vec3 v=normalize(p);
                float rim=1.-clamp(n.z,0.,1.);
                vec3 sun=normalize(vec3(.76,.67,.26));
                float light=dot(sun,n);
                float day=smoothstep(-.63,.71,light);
                vec2 flow=vec2(.015,.026)*time;
                vec2 uv=v.xy*vec2(1.62,4.21)-v.z*vec2(.22,.82);
                vec2 slow=texture2D(waves,uv*.41-flow*.51).rg-.5;
                vec3 ripple=texture2D(waves,uv+slow*.18+flow).rgb;
                vec2 fine=texture2D(waves,uv*2.34-flow*1.72).rg-.5;
                vec2 slope=slow*.73+1.1*(ripple.rg-.5)+fine*.85;
                float floorLight=texture2D(waves,v.xy*1.65+slope*.07-flow*.22).b;
                float shoal=noise(v*2.36+slow.x*.37);
                float shallow=smoothstep(.28,.79,shoal);
                vec3 ocean=mix(vec3(.005,.109,.39),vec3(.009,.56,.42),shallow);
                ocean*=max(.34,1.+slope.y*1.07+slow.x*.49);
                ocean+=vec3(.29,.78,.48)*floorLight*floorLight*(shallow+.42);

                // 海流绕着海沟旋转，潮汐裹挟的光点在暗面更明显。
                vec2 basin=v.xy-vec2(-.175,.085);
                float radius=length(basin);
                float angle=4.7*exp(-radius*2.29)-.86*radius-time*.074;
                vec2 eddy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*basin;
                vec3 q=vec3(eddy*vec2(3.38,7.78)+slope*.12,v.z*2.2);
                q.y+=1.36*noise(q*.68+time*.013)+.29*noise(q*1.89);
                float current=.56*noise(q)+.27*noise(q*2.7)+.12*noise(q*6.9)+.05*noise(q*16.1);
                float veil=smoothstep(.48,.74,current);
                ocean=mix(ocean,vec3(.028,.011,.226),smoothstep(.51,.85,radius)*.6);
                ocean+=vec3(.104,.92,.53)*veil;
                vec3 color=ocean*mix(vec3(.15,.26,.72),vec3(.99,1.03,1.),day);
                color=mix(color,vec3(.012,.009,.047)+color*vec3(.087,.21,.54),night);
                color+=vec3(.04,.87,.65)*pow(veil,2.)*(.29+.62*night);
                float shine=max(0.,dot(normalize(n+vec3(slope*.37,0.)),normalize(sun+vec3(0.,0.,1.))));
                color+=mix(vec3(1.,.87,.38),vec3(.19,.87,1.22),night)*pow(shine,44.)*(.21+4.6*ripple.b);
                color+=vec3(.15,.81,1.1)*pow(rim,2.)+vec3(.92,.94,1.)*pow(rim,7.);
                color+=vec3(.64,.9,1.)*smoothstep(.37,.69,slope.y+.21*slow.x)*(1.-veil);

                // 星场在球面开口之后。扭曲半径并改变不同深度的视差，让星点向入口深处收束。
                if(radius<.81 && v.z>0.){
                    float spin=.91*angle-.39*time;
                    vec2 cur=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*basin;
                    vec2 sky=cur*(1.+radius*.92)+.091*(n.xy-v.xy);
                    vec3 cloud=vec3(sky*vec2(2.4,7.1),.05*time);
                    float haze=noise(cloud)*.52+noise(cloud*2.85)*.31+noise(cloud*6.3)*.17;
                    vec3 beyond=mix(vec3(.003,.004,.049),vec3(.21,.024,.59),pow(haze,2.));
                    beyond+=vec3(.096,.45,.88)*pow(smoothstep(.39,.75,haze),3.);
                    float dust=stars(19.*sky+time*.06)+.73*stars(31.*sky.yx-time*.081);
                    beyond+=vec3(1.3,1.67,2.5)*dust;
                    float well=length(basin*(1.+.031*slope));
                    float rings=sin(74.*well-3.*spin+4.3*current);
                    float edge=well-.434+.022*(current-.5)+.009*rings;
                    float arcs=sin(97.*well+cur.y*4.+2.7*time+current*3.);
                    float fade=exp(-abs(edge)*13.);
                    vec3 glow=mix(vec3(.079,.61,1.49),vec3(.88,.24,1.39),.5+.5*sin(cur.x*8.+time*.73));
                    beyond+=glow*fade*(.49+.48*arcs);
                    beyond+=vec3(.103,.18,1.08)*exp(-radius*12.);
                    color=mix(beyond,color,smoothstep(-.01,.068,edge));
                    color+=glow*(.52*fade+1.78*exp(-abs(edge)*103.));
                    color+=vec3(.76,1.22,1.8)*pow(.5+.5*arcs,5.)*fade*(.13+.94*veil);
                }
                gl_FragColor=vec4(color,1.);
                #include <colorspace_fragment>
            }`,
    });
    const mesh = new Mesh(new SphereGeometry(1.66, 96, 64), material);
    return {
        mesh,
        update(seconds: number, darkness: number) {
            mesh.rotation.set(
                0.047 * Math.sin(seconds * 0.43),
                0.14 * Math.sin(seconds * 0.321),
                0.022 * Math.sin(seconds * 0.75)
            );
            time.value = seconds;
            night.value = darkness;
        },
    };
}
