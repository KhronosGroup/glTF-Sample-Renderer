import { expect, it, vi } from "vitest";

// Preparing draw groups needs neither the physics engine nor a WebGL context.
vi.mock("../../source/GltfState/gltf_state.js", () => ({ GltfState: class {} }));
import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { glTF } from "../../source/gltf/gltf.js";
import { gltfRenderer } from "../../source/Renderer/renderer.js";

installWebGlConstants();

it("keeps skin zero out of a batch of unskinned instances", () => {
    const gltf = new glTF("instancing.gltf");
    gltf.fromJson({
        asset: { version: "2.0" },
        scenes: [{ nodes: [0, 1, 2, 3] }],
        nodes: [{ mesh: 0 }, { mesh: 0, skin: 0 }, { mesh: 0 }, {}],
        meshes: [
            {
                primitives: [
                    { material: 0, attributes: { POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2 } }
                ]
            }
        ],
        materials: [{}],
        skins: [{ joints: [3] }]
    });
    const renderer = Object.create(gltfRenderer.prototype);
    renderer.maxVertAttributes = 16;
    renderer.prepareScene({ gltf, renderingParameters: { enabledExtensions: {} } }, gltf.scenes[0]);
    expect([...renderer.instancedNodes].map((node) => node.gltfObjectIndex)).toEqual([0, 2]);
});
