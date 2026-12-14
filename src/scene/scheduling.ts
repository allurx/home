/*
 * Copyright 2026 allurx
 * SPDX-License-Identifier: Apache-2.0
 */

// 在成批建模之间给浏览器处理输入和绘制的机会。
export function yieldToBrowser() {
    if (typeof scheduler !== "undefined" && typeof scheduler.yield === "function") return scheduler.yield();
    return new Promise<void>((resolve) => setTimeout(resolve, 0));
}
