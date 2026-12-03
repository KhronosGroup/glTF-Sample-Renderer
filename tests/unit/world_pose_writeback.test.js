import { describe, expect, it } from "vitest";
import { mat4, quat, vec3 } from "gl-matrix";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { glTF } from "../../source/gltf/gltf.js";
import { PhysicsUtils } from "../../source/gltf/physics_utils.js";

installWebGlConstants();

// Physics writes simulated world poses into the nodes' own local transforms
// (KHR_physics_rigid_bodies: "the node's local transform should be updated"),
// through the scene's hierarchy pass.

function documentOf(nodes) {
    const gltf = new glTF("test.gltf");
    gltf.fromJson({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes });
    gltf.addNodeMetaInformation();
    gltf.scenes[0].applyTransformHierarchy(gltf);
    return gltf;
}

function worldPosition(node) {
    return Array.from(mat4.getTranslation(vec3.create(), node.worldTransform));
}

function expectClose(actual, expected) {
    expect(actual.length).toBe(expected.length);
    actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 5));
}

const QUARTER_TURN_Y = quat.setAxisAngle(quat.create(), [0, 1, 0], Math.PI / 2);

describe("writing world poses back into nodes", () => {
    it("sets the local transform relative to the parent", () => {
        const gltf = documentOf([
            { translation: [0, 2, 0], rotation: Array.from(QUARTER_TURN_Y), children: [1] },
            { translation: [1, 0, 0] }
        ]);
        const body = gltf.nodes[1];

        gltf.scenes[0].applyTransformHierarchy(
            gltf,
            undefined,
            new Map([[body, { position: [0, -5, 0], rotation: quat.create() }]])
        );

        expectClose(worldPosition(body), [0, -5, 0]);
        expectClose(Array.from(body.translation), [0, -7, 0]);
        // World rotation identity under a parent turned a quarter around Y.
        expectClose(
            Array.from(body.rotation),
            Array.from(quat.invert(quat.create(), QUARTER_TURN_Y))
        );
    });

    it("keeps the authored values for a reset", () => {
        const gltf = documentOf([{ translation: [0, 2, 0] }]);
        const body = gltf.nodes[0];

        gltf.scenes[0].applyTransformHierarchy(
            gltf,
            undefined,
            new Map([[body, { position: [3, 0, 0], rotation: quat.create() }]])
        );
        body.animatedPropertyObjects.translation.rest();
        body.animatedPropertyObjects.rotation.rest();

        expectClose(Array.from(body.translation), [0, 2, 0]);
    });

    it("keeps the node's scale", () => {
        const gltf = documentOf([{ scale: [2, 2, 2] }]);
        const body = gltf.nodes[0];

        gltf.scenes[0].applyTransformHierarchy(
            gltf,
            undefined,
            new Map([[body, { position: [1, 0, 0], rotation: quat.create() }]])
        );

        expectClose(Array.from(body.scale), [2, 2, 2]);
        expectClose(Array.from(mat4.getScaling(vec3.create(), body.worldTransform)), [2, 2, 2]);
    });

    it("meets a child's pose even when its parent moves in the same pass", () => {
        const gltf = documentOf([{ children: [1] }, { translation: [0, 1, 0] }]);
        const [parent, child] = gltf.nodes;

        gltf.scenes[0].applyTransformHierarchy(
            gltf,
            undefined,
            new Map([
                [parent, { position: [10, 0, 0], rotation: quat.create() }],
                [child, { position: [0, 0, 0], rotation: quat.create() }]
            ])
        );

        expectClose(worldPosition(parent), [10, 0, 0]);
        expectClose(worldPosition(child), [0, 0, 0]);
    });

    it("moves non-simulated descendants along", () => {
        const gltf = documentOf([{ children: [1] }, { translation: [0, 1, 0] }]);
        const [body, attached] = gltf.nodes;

        gltf.scenes[0].applyTransformHierarchy(
            gltf,
            undefined,
            new Map([[body, { position: [5, 0, 0], rotation: quat.create() }]])
        );

        expectClose(worldPosition(attached), [5, 1, 0]);
    });

    it("moves a node authored with a matrix, and returns to the matrix on reset", () => {
        const matrix = Array.from(mat4.fromTranslation(mat4.create(), [0, 4, 0]));
        const gltf = documentOf([{ matrix }]);
        const body = gltf.nodes[0];

        gltf.scenes[0].applyTransformHierarchy(
            gltf,
            undefined,
            new Map([[body, { position: [1, 0, 0], rotation: quat.create() }]])
        );
        expectClose(worldPosition(body), [1, 0, 0]);

        body.animatedPropertyObjects.translation.rest();
        body.animatedPropertyObjects.rotation.rest();
        gltf.scenes[0].applyTransformHierarchy(gltf);
        expectClose(worldPosition(body), [0, 4, 0]);
    });
});

describe("PhysicsUtils.transformBelow", () => {
    it("is the product of the local transforms below the ancestor", () => {
        const gltf = documentOf([
            { translation: [0, 9, 0], children: [1] },
            { translation: [1, 0, 0], children: [2] },
            { translation: [0, 0, 2] }
        ]);
        const [actor, , collider] = gltf.nodes;

        const offset = PhysicsUtils.transformBelow(actor, collider);

        expectClose(Array.from(mat4.getTranslation(vec3.create(), offset)), [1, 0, 2]);
    });

    it("is unaffected by the ancestor moving", () => {
        const gltf = documentOf([{ children: [1] }, { translation: [1, 0, 0] }]);
        const [actor, collider] = gltf.nodes;
        const before = PhysicsUtils.transformBelow(actor, collider);

        actor.animatedPropertyObjects.translation.animate(vec3.fromValues(7, 7, 7));

        expect(mat4.exactEquals(before, PhysicsUtils.transformBelow(actor, collider))).toBe(true);
    });

    it("is undefined for a node outside the ancestor", () => {
        const gltf = documentOf([{ children: [1] }, {}]);
        const [parent, child] = gltf.nodes;

        expect(PhysicsUtils.transformBelow(child, parent)).toBeUndefined();
    });
});
