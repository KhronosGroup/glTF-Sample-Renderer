import { describe, expect, it } from "vitest";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { glTF } from "../../source/gltf/gltf.js";

installWebGlConstants();

// The lowest common ancestor of joints 2, 3 and 5 is the reflected non-joint
// node 1. Its parent 0 is a valid explicit skeleton with the opposite winding.
function hierarchy(skin) {
    const gltf = new glTF("winding.gltf");
    gltf.fromJson({
        asset: { version: "2.0" },
        scenes: [{ nodes: [0] }],
        nodes: [
            { children: [1] },
            { children: [2, 4], scale: [-1, 1, 1] },
            { children: [3], scale: [-1, 1, 1] },
            {},
            { children: [5] },
            {}
        ],
        skins: [skin]
    });
    gltf.scenes[0].applyTransformHierarchy(gltf);
    return gltf;
}

describe("skinned primitive winding", () => {
    it.each([
        [{ joints: [2] }, 2],
        [{ joints: [3, 2] }, 2],
        [{ joints: [3, 2, 5] }, 1],
        [{ joints: [5, 3, 2] }, 1],
        [{ joints: [2, 5], skeleton: 0 }, 0]
    ])("uses the global transform of the winding node for %j", (skin, index) => {
        const gltf = hierarchy(skin);
        expect(gltf.skins[0].getWindingTransform(gltf)).toBe(gltf.nodes[index].worldTransform);
    });

    it("follows changes to the root transform after the first draw", () => {
        const gltf = hierarchy({ joints: [3, 5] });
        const skin = gltf.skins[0];
        expect(skin.getWindingTransform(gltf)[0]).toBe(-1);
        gltf.nodes[1].scale = [1, 1, 1];
        gltf.scenes[0].applyTransformHierarchy(gltf);
        expect(skin.getWindingTransform(gltf)[0]).toBe(1);
    });
});
