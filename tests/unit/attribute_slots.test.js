import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { gltfPrimitive } from "../../source/gltf/primitive.js";
import {
    textureCoordinateDebugOutputs,
    textureCoordinateDebugSetIndex
} from "../../source/gltf/texcoord_debug_channels.js";

installWebGlConstants();

// glTF 2.1 relaxes the glTF 2.0 rule that TEXCOORD_n and COLOR_n must start at 0 and be
// consecutive. The shaders still declare a fixed number of varyings, so the file's set
// indices are mapped onto contiguous shader slots in ascending order.

let warnSpy;
beforeEach(() => {
    warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
    warnSpy.mockRestore();
});

function primitiveWith(attributes) {
    const primitive = new gltfPrimitive();
    primitive.attributes = attributes;
    primitive.assignIndexedAttributeSlots();
    return primitive;
}

describe("texture coordinate slot assignment", () => {
    it("is the identity for conventional glTF 2.0 attributes", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_0: 1, TEXCOORD_1: 2 });

        expect(primitive.mapTexCoord(0)).toBe(0);
        expect(primitive.mapTexCoord(1)).toBe(1);
    });

    it("maps a set that does not start at zero onto the first slot", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_5: 1 });

        expect(primitive.mapTexCoord(5)).toBe(0);
    });

    it("compacts non-consecutive sets in ascending order", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_1: 1, TEXCOORD_3: 2 });

        expect(primitive.mapTexCoord(1)).toBe(0);
        expect(primitive.mapTexCoord(3)).toBe(1);
    });

    it("assigns slots by index order, not by declaration order", () => {
        const primitive = primitiveWith({ TEXCOORD_7: 1, POSITION: 0, TEXCOORD_2: 2 });

        expect(primitive.mapTexCoord(2)).toBe(0);
        expect(primitive.mapTexCoord(7)).toBe(1);
    });

    it("leaves an undefined texCoord undefined so the uniform stays unset", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_0: 1 });

        expect(primitive.mapTexCoord(undefined)).toBeUndefined();
    });

    it("falls back to the first slot and warns once for a set it does not have", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_0: 1 });

        expect(primitive.mapTexCoord(2)).toBe(0);
        expect(primitive.mapTexCoord(2)).toBe(0);
        expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it("carries more than the two sets glTF 2.0 allowed", () => {
        const primitive = primitiveWith({
            POSITION: 0,
            TEXCOORD_0: 1,
            TEXCOORD_2: 2,
            TEXCOORD_4: 3,
            TEXCOORD_6: 4
        });

        expect([0, 2, 4, 6].map((set) => primitive.mapTexCoord(set))).toEqual([0, 1, 2, 3]);
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it("drops sets beyond the shader's slot budget and says so", () => {
        const attributes = { POSITION: 0 };
        for (let set = 0; set <= gltfPrimitive.maxTexCoordSlots; set++) {
            attributes[`TEXCOORD_${set}`] = set + 1;
        }
        const primitive = primitiveWith(attributes);

        expect(primitive.texCoordSlots.size).toBe(gltfPrimitive.maxTexCoordSlots);
        // The set that did not fit falls back rather than shifting the others along.
        expect(primitive.mapTexCoord(gltfPrimitive.maxTexCoordSlots)).toBe(0);
        expect(primitive.mapTexCoord(gltfPrimitive.maxTexCoordSlots - 1)).toBe(
            gltfPrimitive.maxTexCoordSlots - 1
        );
        expect(warnSpy).toHaveBeenCalled();
    });
});

describe("texture coordinate debug channels", () => {
    const documentWith = (...primitives) => ({ nodes: [], meshes: [{ primitives }] });

    it("names the set the file uses, not the slot it is packed into", () => {
        const gltf = documentWith(primitiveWith({ POSITION: 0, TEXCOORD_5: 1 }));

        // The set lands in slot 0, but calling the channel "Texture Coordinates 0" would
        // name something the author never wrote.
        expect(textureCoordinateDebugOutputs(gltf)).toEqual(["Texture Coordinates 5"]);
    });

    it("offers nothing for an asset with no texture coordinates", () => {
        const gltf = documentWith(primitiveWith({ POSITION: 0 }));

        expect(textureCoordinateDebugOutputs(gltf)).toEqual([]);
    });

    it("lists each set once across primitives, in ascending order", () => {
        const gltf = documentWith(
            primitiveWith({ POSITION: 0, TEXCOORD_3: 1 }),
            primitiveWith({ POSITION: 0, TEXCOORD_3: 1, TEXCOORD_1: 2 })
        );

        expect(textureCoordinateDebugOutputs(gltf)).toEqual([
            "Texture Coordinates 1",
            "Texture Coordinates 3"
        ]);
    });

    it("omits a set dropped for exceeding the slot budget", () => {
        const attributes = { POSITION: 0 };
        for (let set = 0; set <= gltfPrimitive.maxTexCoordSlots; set++) {
            attributes[`TEXCOORD_${set}`] = set + 1;
        }
        const channels = textureCoordinateDebugOutputs(documentWith(primitiveWith(attributes)));

        // Offering it would promise a view the shaders cannot produce.
        expect(channels).not.toContain(`Texture Coordinates ${gltfPrimitive.maxTexCoordSlots}`);
        expect(channels).toHaveLength(gltfPrimitive.maxTexCoordSlots);
    });

    it("round trips a channel name back to its set index", () => {
        expect(textureCoordinateDebugSetIndex("Texture Coordinates 5")).toBe(5);
        expect(textureCoordinateDebugSetIndex("Normal Texture")).toBeUndefined();
        expect(textureCoordinateDebugSetIndex("None")).toBeUndefined();
    });
});

describe("vertex colour slot assignment", () => {
    it("maps the lowest colour set onto the only slot", () => {
        const primitive = primitiveWith({ POSITION: 0, COLOR_2: 1 });

        expect(primitive.colorSlots.get(2)).toBe(0);
    });

    it("keeps only the lowest set when several are present", () => {
        const primitive = primitiveWith({ POSITION: 0, COLOR_1: 1, COLOR_4: 2 });

        expect(primitive.colorSlots.get(1)).toBe(0);
        expect(primitive.colorSlots.has(4)).toBe(false);
        expect(warnSpy).toHaveBeenCalled();
    });
});

describe("primaryTexCoordAttribute", () => {
    // Tangent generation needs the primary set. Under glTF 2.0 that was always
    // TEXCOORD_0, so consumers hardcoded the name; under 2.1 it can be any index.
    it("is TEXCOORD_0 for a conventional primitive", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_0: 1, TEXCOORD_1: 2 });

        expect(primitive.primaryTexCoordAttribute()).toBe("TEXCOORD_0");
    });

    it("is the lowest set when the indices do not start at zero", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_3: 1, TEXCOORD_7: 2 });

        expect(primitive.primaryTexCoordAttribute()).toBe("TEXCOORD_3");
    });

    it("is undefined when the primitive has no texture coordinates", () => {
        const primitive = primitiveWith({ POSITION: 0, NORMAL: 1 });

        expect(primitive.primaryTexCoordAttribute()).toBeUndefined();
    });
});

describe("tangentTexCoordAttribute", () => {
    // The spec generates missing tangents from "the texture coordinates associated
    // with the normal texture", not from whichever set happens to be first.
    const gltfWithNormalTexture = (normalTexture) => ({ materials: [{ normalTexture }] });
    const primitiveWithMaterial = (attributes) => {
        const primitive = primitiveWith(attributes);
        primitive.material = 0;
        return primitive;
    };
    const attributes = { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, TEXCOORD_1: 3 };

    it("uses the normal texture's set", () => {
        const gltf = gltfWithNormalTexture({ texCoord: 1 });

        expect(primitiveWithMaterial(attributes).tangentTexCoordAttribute(gltf)).toBe("TEXCOORD_1");
    });

    it("uses the set chosen by KHR_texture_transform", () => {
        const gltf = gltfWithNormalTexture({
            texCoord: 0,
            extensions: { KHR_texture_transform: { texCoord: 1 } }
        });

        expect(primitiveWithMaterial(attributes).tangentTexCoordAttribute(gltf)).toBe("TEXCOORD_1");
    });

    it("uses the clearcoat normal texture's set without a normal texture", () => {
        const KHR_materials_clearcoat = { clearcoatNormalTexture: { texCoord: 1 } };
        const gltf = { materials: [{ extensions: { KHR_materials_clearcoat } }] };

        expect(primitiveWithMaterial(attributes).tangentTexCoordAttribute(gltf)).toBe("TEXCOORD_1");
    });

    it("prefers the normal texture's set over the clearcoat normal texture's", () => {
        const KHR_materials_clearcoat = { clearcoatNormalTexture: { texCoord: 1 } };
        const gltf = {
            materials: [{ normalTexture: { texCoord: 0 }, extensions: { KHR_materials_clearcoat } }]
        };

        expect(primitiveWithMaterial(attributes).tangentTexCoordAttribute(gltf)).toBe("TEXCOORD_0");
    });

    it("falls back to the primary set without a normal texture", () => {
        const gltf = { materials: [{}] };

        expect(primitiveWithMaterial(attributes).tangentTexCoordAttribute(gltf)).toBe("TEXCOORD_0");
    });

    it("falls back to the primary set when the primitive lacks the normal texture's set", () => {
        const gltf = gltfWithNormalTexture({ texCoord: 5 });

        expect(primitiveWithMaterial(attributes).tangentTexCoordAttribute(gltf)).toBe("TEXCOORD_0");
    });
});

describe("shaderAttributeName", () => {
    it("renames indexed semantics to their slot", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_3: 1, COLOR_2: 2 });

        expect(primitive.shaderAttributeName("TEXCOORD_3")).toBe("TEXCOORD_0");
        expect(primitive.shaderAttributeName("COLOR_2")).toBe("COLOR_0");
    });

    it("leaves unindexed semantics alone", () => {
        const primitive = primitiveWith({ POSITION: 0, NORMAL: 1 });

        expect(primitive.shaderAttributeName("POSITION")).toBe("POSITION");
        expect(primitive.shaderAttributeName("NORMAL")).toBe("NORMAL");
        expect(primitive.shaderAttributeName("JOINTS_0")).toBe("JOINTS_0");
    });

    it("leaves a semantic the primitive does not carry alone", () => {
        const primitive = primitiveWith({ POSITION: 0, TEXCOORD_0: 1 });

        expect(primitive.shaderAttributeName("TEXCOORD_9")).toBe("TEXCOORD_9");
    });
});
