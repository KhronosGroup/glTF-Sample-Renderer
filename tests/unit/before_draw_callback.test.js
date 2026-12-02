import { describe, expect, it, vi } from "vitest";

// GltfView's imports pull in the WebGL renderer and the physics and resource
// loading stacks (with their wasm); renderFrame needs none of them here.
vi.mock("../../source/GltfState/gltf_state.js", () => ({ GltfState: class {} }));
vi.mock("../../source/Renderer/renderer.js", () => ({ gltfRenderer: class {} }));
vi.mock("../../source/ResourceLoader/resource_loader.js", () => ({ ResourceLoader: class {} }));

import { GltfView } from "../../source/GltfView/gltf_view.js";

// renderFrame with the WebGL renderer stubbed out, recording the order of the
// steps the callback has to sit between.
function renderFrameSteps({ physics = false } = {}) {
    const steps = [];
    const view = Object.create(GltfView.prototype);
    view._animate = () => steps.push("animate");
    view.renderer = {
        init() {},
        resize() {},
        clearFrame() {},
        drawScene: () => steps.push("draw")
    };
    const state = {
        renderingParameters: {},
        sceneIndex: 0,
        gltf: {
            scenes: [{ applyTransformHierarchy: () => steps.push("transforms") }],
            resetAllDirtyFlags() {}
        },
        graphController: { playing: true, simulateTick: () => steps.push("interactivity") },
        physicsController: {
            playing: physics,
            enabled: physics,
            simulateStep: () => steps.push("physics")
        },
        beforeDrawCallback: (received) => {
            expect(received).toBe(state);
            steps.push("beforeDraw");
        }
    };
    view.renderFrame(state, 1, 1);
    return steps;
}

describe("GltfState.beforeDrawCallback", () => {
    it("runs after the scene is updated and before it is drawn", () => {
        expect(renderFrameSteps()).toEqual([
            "animate",
            "interactivity",
            "transforms",
            "beforeDraw",
            "draw"
        ]);
    });

    it("runs after the physics step", () => {
        expect(renderFrameSteps({ physics: true })).toEqual([
            "animate",
            "interactivity",
            "transforms",
            "physics",
            "beforeDraw",
            "draw"
        ]);
    });
});
