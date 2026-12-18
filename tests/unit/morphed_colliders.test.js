import { describe, expect, it, vi } from "vitest";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { glTF } from "../../source/gltf/gltf.js";
import { NvidiaPhysicsInterface } from "../../source/PhysicsEngines/PhysX.js";

vi.mock("physx-js-webidl", () => ({ default: undefined }));
vi.mock("physx-js-webidl/physx-js-webidl.wasm", () => ({ default: undefined }));

installWebGlConstants();

const POSITIONS = [0, 0, 0, 1, 0, 0, 0, 1, 0];
const OFFSETS = [0, 0, 2, 0, 0, 2, 0, 0, 2];
const MORPHED = [0, 0, 1, 1, 0, 1, 0, 1, 1];

function morphedDocument() {
    const gltf = new glTF("test.gltf");
    gltf.fromJson({
        asset: { version: "2.0" },
        buffers: [{ byteLength: 72 }],
        bufferViews: [
            { buffer: 0, byteOffset: 0, byteLength: 36 },
            { buffer: 0, byteOffset: 36, byteLength: 36 }
        ],
        accessors: [
            { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
            { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" }
        ],
        meshes: [
            {
                weights: [0.5],
                primitives: [{ attributes: { POSITION: 0 }, targets: [{ POSITION: 1 }] }]
            }
        ]
    });
    gltf.buffers[0].buffer = new Float32Array([...POSITIONS, ...OFFSETS]).buffer;
    return gltf;
}

describe("collider vertices of a morphed mesh", () => {
    it("are the same for every collider built from the mesh", () => {
        const gltf = morphedDocument();
        const engine = new NvidiaPhysicsInterface();
        const collect = () =>
            Array.from(engine.collectVerticesAndIndicesFromMesh(gltf, gltf.meshes[0]).vertices);

        expect(collect()).toEqual(MORPHED);
        expect(collect()).toEqual(MORPHED);
    });

    it("leave the mesh's own positions untouched", () => {
        const gltf = morphedDocument();

        new NvidiaPhysicsInterface().collectVerticesAndIndicesFromMesh(gltf, gltf.meshes[0]);

        expect(Array.from(gltf.accessors[0].getNormalizedDeinterlacedView(gltf))).toEqual(
            POSITIONS
        );
        expect(Array.from(new Float32Array(gltf.buffers[0].buffer, 0, 9))).toEqual(POSITIONS);
    });
});
