/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, mergeConfig } from "vite";
import type { Plugin } from "vite";
import base, { projectLicense } from "@allurx/js-config/vite";

// build.license 跳过虚拟模块，无法覆盖 Vite 为动态导入注入的预加载辅助代码。
const thirdPartyLicenses: Plugin = {
    name: "home:third-party-licenses",
    apply: "build",
    generateBundle(_, bundle) {
        const three = readFileSync(new URL("../LICENSE", import.meta.resolve("three")), "utf8");
        const notices = [`Three.js\n\n${three.trimEnd()}`];

        if (Object.values(bundle).some((file) => file.type === "chunk" && file.dynamicImports.length > 0)) {
            // LICENSE.md 后半部分列出 Vite 构建工具自身打包的依赖，不随网页分发。
            const vite = readFileSync(new URL("LICENSE.md", import.meta.resolve("vite/package.json")), "utf8");
            const end = vite.indexOf("\n# Licenses of bundled dependencies");
            if (end < 0) this.error("无法识别 Vite 核心许可的结束位置，请核对已安装版本的 LICENSE.md。");
            notices.push(vite.slice(0, end).trimEnd());
        }

        this.emitFile({ type: "asset", fileName: "THIRD-PARTY-LICENSES.txt", source: notices.join("\n\n") + "\n" });
    },
};

// /assets/* 也会命中 404。只给本次构建生成的带哈希文件设置长期缓存。
const assetCacheHeaders: Plugin = {
    name: "home:asset-cache-headers",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
        const { publicDir, build } = this.environment.config;
        const headers = readFileSync(join(publicDir, "_headers"), "utf8").trimEnd();
        const rules = Object.keys(bundle)
            .filter((path) => path.startsWith(`${build.assetsDir}/`))
            .map((path) => `/${path}\n  Cache-Control: public, max-age=31536000, immutable`);
        this.emitFile({ type: "asset", fileName: "_headers", source: [headers, ...rules].join("\n\n") + "\n" });
    },
};

export default mergeConfig(
    base,
    defineConfig({
        input: ["index.html", "404.html"],
        server: { port: 5174 },
        build: {
            rolldownOptions: {
                output: {
                    codeSplitting: {
                        // 仅修改场景时，浏览器可以复用体积较大的渲染引擎。
                        groups: [{ name: "three", test: /[\\/]node_modules[\\/]three[\\/]/ }],
                    },
                },
            },
        },
        plugins: [projectLicense(), thirdPartyLicenses, assetCacheHeaders],
    })
);
