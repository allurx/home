/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

import { readFileSync } from "node:fs";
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

export default mergeConfig(
    base,
    defineConfig({
        input: ["index.html", "404.html"],
        plugins: [projectLicense(), thirdPartyLicenses],
    })
);
