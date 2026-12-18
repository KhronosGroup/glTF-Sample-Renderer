import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { NvidiaPhysicsInterface } from "../../source/PhysicsEngines/PhysX.js";

vi.mock("physx-js-webidl/physx-js-webidl.wasm", () => ({ default: undefined }));

// These run the real engine: what matters is the space PhysX returns a cooked hull in,
// which a stand-in could only assume.
describe("convex hull extraction", () => {
    let engine;

    beforeAll(async () => {
        const wasm = readFileSync(
            fileURLToPath(import.meta.resolve("physx-js-webidl/physx-js-webidl.wasm"))
        );
        vi.stubGlobal(
            "fetch",
            async () => new Response(wasm, { headers: { "Content-Type": "application/wasm" } })
        );
        vi.stubGlobal("window", globalThis);

        // The module is built for browsers only and refuses to start when it sees Node. It
        // looks once, synchronously, so `process` only has to be hidden for the call itself.
        const nodeProcess = globalThis.process;
        engine = new NvidiaPhysicsInterface();
        let initialized;
        try {
            globalThis.process = undefined;
            initialized = engine.initializeEngine();
        } finally {
            globalThis.process = nodeProcess;
        }
        await initialized;
    });

    afterAll(() => {
        vi.unstubAllGlobals();
    });

    function boxMesh(min, max) {
        const positions = [];
        for (const x of [min[0], max[0]]) {
            for (const y of [min[1], max[1]]) {
                for (const z of [min[2], max[2]]) {
                    positions.push(x, y, z);
                }
            }
        }
        const gltf = {
            accessors: [
                { count: 8, getNormalizedDeinterlacedView: () => new Float32Array(positions) }
            ]
        };
        return { gltf, mesh: { primitives: [{ attributes: { POSITION: 0 } }] } };
    }

    function boundsOf(positions) {
        const axis = (k) => Array.from(positions).filter((_, i) => i % 3 === k);
        return {
            min: [0, 1, 2].map((k) => Math.min(...axis(k))),
            max: [0, 1, 2].map((k) => Math.max(...axis(k)))
        };
    }

    it.each([
        ["centred on the origin", [-0.5, -1, -0.25], [0.5, 1, 0.25]],
        ["away from the origin", [-0.5, -1, 0], [0.5, 0, 0.25]]
    ])("keeps the hull in the space of a mesh %s", (_, min, max) => {
        const { gltf, mesh } = boxMesh(min, max);

        const geometry = engine.createConvexMesh(gltf, mesh);
        const drawn = boundsOf(geometry.debugConvexHull.positions);
        const simulated = geometry.convexMesh.getLocalBounds();

        for (const [k, axis] of ["x", "y", "z"].entries()) {
            expect(drawn.min[k]).toBeCloseTo(min[k], 5);
            expect(drawn.max[k]).toBeCloseTo(max[k], 5);
            expect(simulated.minimum[axis]).toBeCloseTo(min[k], 5);
            expect(simulated.maximum[axis]).toBeCloseTo(max[k], 5);
        }
    });
});
