import { describe, expect, it } from "vitest";
import { quat } from "gl-matrix";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { glTF } from "../../source/gltf/gltf.js";
import { gltfLight } from "../../source/gltf/light.js";
import { PhysicsUtils } from "../../source/gltf/physics_utils.js";

installWebGlConstants();

function documentOf(nodes) {
    const gltf = new glTF("test.gltf");
    gltf.fromJson({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes });
    gltf.addNodeMetaInformation();
    gltf.scenes[0].applyTransformHierarchy(gltf);
    return gltf;
}

const QUARTER_TURN_Y = Array.from(quat.setAxisAngle(quat.create(), [0, 1, 0], Math.PI / 2));

describe("PhysicsUtils.calculateScaleAndAxis", () => {
    it("leaves the ancestors' scales untouched", () => {
        const gltf = documentOf([
            { scale: [2, 1, 1], children: [1] },
            { scale: [3, 1, 1], children: [2] },
            { rotation: QUARTER_TURN_Y }
        ]);

        PhysicsUtils.calculateScaleAndAxis(gltf.nodes[2]);

        expect(Array.from(gltf.nodes[0].scale)).toEqual([2, 1, 1]);
        expect(Array.from(gltf.nodes[1].scale)).toEqual([3, 1, 1]);
    });

    it("reports a different axis when only a rotation below a scale changes", () => {
        const gltf = documentOf([{ scale: [2, 1, 1], children: [1] }, {}]);
        const child = gltf.nodes[1];
        const before = PhysicsUtils.calculateScaleAndAxis(child).scaleAxis;

        child.animatedPropertyObjects.rotation.animate(quat.clone(QUARTER_TURN_Y));

        expect(quat.exactEquals(before, PhysicsUtils.calculateScaleAndAxis(child).scaleAxis)).toBe(
            false
        );
    });
});

describe("gltfLight.toUniform", () => {
    it("treats a light without a node as untransformed", () => {
        const uniform = new gltfLight().toUniform(undefined);

        expect(Array.from(uniform.position)).toEqual([0, 0, 0]);
        expect(Array.from(uniform.direction).map((v) => v + 0)).toEqual([0, 0, -1]);
    });
});
