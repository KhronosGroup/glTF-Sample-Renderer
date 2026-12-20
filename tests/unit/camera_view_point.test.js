import { describe, expect, test } from "vitest";
import { mat4, vec4 } from "gl-matrix";
import { gltfCamera } from "../../source/gltf/camera.js";
import { UserCamera } from "../../source/gltf/user_camera.js";

// Where the shaders see the viewer relative to a point in world space.
function viewDirection(viewPoint, position) {
    return position.map((p, i) => viewPoint[i] - p * viewPoint[3]);
}

const rotation = [0, Math.SQRT1_2, 0, Math.SQRT1_2]; // 90° around Y: looks along -X

function nodeCamera(type) {
    const camera = new gltfCamera();
    camera.type = type;
    camera.node = 0;
    const worldTransform = mat4.fromRotationTranslation(mat4.create(), rotation, [5, 1, 2]);
    const gltf = { nodes: [{ camera: 0, worldTransform, worldQuaternion: rotation }] };
    return { camera, gltf };
}

describe("camera view point", () => {
    test("is the position of a perspective camera", () => {
        const { camera, gltf } = nodeCamera("perspective");
        expect([...camera.getViewPoint(gltf)]).toEqual([5, 1, 2, 1]);
    });

    test("is the same direction everywhere for an orthographic camera", () => {
        const { camera, gltf } = nodeCamera("orthographic");
        const viewPoint = camera.getViewPoint(gltf);
        for (const position of [
            [0, 0, 0],
            [-3, 7, 4]
        ]) {
            const direction = viewDirection(viewPoint, position);
            [1, 0, 0].forEach((value, i) => expect(direction[i]).toBeCloseTo(value));
        }
    });

    test("points against the view axis of the user camera", () => {
        const camera = new UserCamera();
        camera.type = "orthographic";
        camera.transform = mat4.fromRotationTranslation(mat4.create(), rotation, [5, 1, 2]);
        const inView = vec4.transformMat4(
            vec4.create(),
            camera.getViewPoint(),
            camera.getViewMatrix()
        );
        [0, 0, 1, 0].forEach((value, i) => expect(inView[i]).toBeCloseTo(value));
    });
});

describe("environment projection", () => {
    test("shows an orthographic camera's background in perspective", () => {
        const { camera } = nodeCamera("orthographic");
        const projection = camera.getEnvironmentProjectionMatrix(2);
        const scale = 1 / Math.tan(camera.perspective.yfov / 2);
        expect(projection[5]).toBeCloseTo(scale);
        expect(projection[0]).toBeCloseTo(scale / 2);
        expect(projection[11]).toBe(-1);
    });

    test("is the projection of a perspective camera", () => {
        const { camera } = nodeCamera("perspective");
        expect(camera.getEnvironmentProjectionMatrix(2)).toEqual(camera.getProjectionMatrix(2));
    });
});
