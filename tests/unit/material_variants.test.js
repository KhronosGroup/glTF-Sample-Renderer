import { describe, expect, it } from "vitest";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { glTF } from "../../source/gltf/gltf.js";

installWebGlConstants();

// Variants are selected by name (`GltfState.variant`), so the loader has to leave
// every variant with a name of its own.
function variantNames(variants) {
    const gltf = new glTF("test.gltf");
    gltf.fromJson({
        asset: { version: "2.0" },
        extensionsUsed: ["KHR_materials_variants"],
        extensions: { KHR_materials_variants: { variants } }
    });
    return gltf.extensions.KHR_materials_variants.variants.map((variant) => variant.name);
}

describe("material variant names", () => {
    it("keeps distinct names as they are", () => {
        expect(variantNames([{ name: "Red" }, { name: "Blue" }])).toEqual(["Red", "Blue"]);
    });

    it("names nameless variants after their index", () => {
        expect(variantNames([{}, { name: "Blue" }, {}])).toEqual([
            "Variant 0",
            "Blue",
            "Variant 2"
        ]);
    });

    it("treats an empty name as missing", () => {
        expect(variantNames([{ name: "" }, { name: "Blue" }])).toEqual(["Variant 0", "Blue"]);
    });

    it("makes repeated names unique", () => {
        const names = variantNames([{ name: "Red" }, { name: "Red" }, { name: "Red" }]);
        expect(new Set(names).size).toBe(3);
        expect(names[0]).toBe("Red");
    });

    it("resolves a generated name that clashes with a declared one", () => {
        const names = variantNames([{ name: "Variant 1" }, {}]);
        expect(new Set(names).size).toBe(2);
        expect(names[0]).toBe("Variant 1");
    });
});
