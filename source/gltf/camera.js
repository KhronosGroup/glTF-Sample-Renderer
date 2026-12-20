import { mat4, quat, vec3, vec4 } from "gl-matrix";
import { GltfObject } from "./gltf_object.js";

class gltfCamera extends GltfObject {
    static animatedProperties = [];
    constructor() {
        super();
        this.name = undefined;
        this.node = undefined;
        this.type = "perspective";
        this.perspective = new PerspectiveCamera();
        this.orthographic = new OrthographicCamera();
    }

    fromJson(json) {
        super.fromJson(json);

        if (json.perspective !== undefined) {
            this.perspective = new PerspectiveCamera();
            this.perspective.fromJson(json.perspective);
        }
        if (json.orthographic !== undefined) {
            this.orthographic = new OrthographicCamera();
            this.orthographic.fromJson(json.orthographic);
        }
    }

    initGl(gltf, webGlContext) {
        super.initGl(gltf, webGlContext);
    }

    sortPrimitivesByDepth(gltf, drawables) {
        // Precompute the distances to avoid their computation during sorting.
        for (const drawable of drawables) {
            const modelView = mat4.create();
            mat4.multiply(modelView, this.getViewMatrix(gltf), drawable.node.worldTransform);

            // Transform primitive centroid to find the primitive's depth.
            const pos = vec3.transformMat4(
                vec3.create(),
                vec3.clone(drawable.primitive.centroid),
                modelView
            );

            drawable.depth = pos[2];
        }

        // 1. Remove primitives that are behind the camera.
        //    --> They will never be visible and it is cheap to discard them here.
        // 2. Sort primitives so that the furthest nodes are rendered first.
        //    This is required for correct transparency rendering.
        return drawables.sort((a, b) => a.depth - b.depth);
    }

    getProjectionMatrix(aspectRatio) {
        const projection = mat4.create();

        if (this.type === "perspective") {
            mat4.perspective(
                projection,
                this.perspective.yfov,
                aspectRatio,
                this.perspective.znear,
                this.perspective.zfar
            );
        } else if (this.type === "orthographic") {
            const znear = this.orthographic.znear;
            const zfar = this.orthographic.zfar;
            projection[0] = 1.0 / this.orthographic.xmag;
            projection[5] = 1.0 / this.orthographic.ymag;
            projection[10] = 2.0 / (znear - zfar);
            projection[14] = (zfar + znear) / (znear - zfar);
        }

        return projection;
    }

    // The projection for the environment background. The parallel rays of an orthographic
    // camera would all hit the same point of the infinitely distant environment, so its
    // background is shown in perspective instead.
    getEnvironmentProjectionMatrix(aspectRatio) {
        if (this.type === "orthographic") {
            // The depth range is irrelevant, the background is drawn at the far plane.
            return mat4.perspective(mat4.create(), this.perspective.yfov, aspectRatio, 0.1, 1);
        }
        return this.getProjectionMatrix(aspectRatio);
    }

    getNearPlaneForPixel(x, y, width, height) {
        let subRight, subTop, subLeft, subBottom;
        if (this.type === "perspective") {
            const aspectRatio = width / height;
            const top = Math.tan(this.perspective.yfov / 2) * this.perspective.znear;
            const bottom = -top;
            const left = bottom * aspectRatio;
            const right = top * aspectRatio;
            const computedWidth = Math.abs(right - left);
            const computedHeight = Math.abs(top - bottom);

            const subWidth = computedWidth / width;
            const subHeight = computedHeight / height;
            subLeft = left + x * subWidth;
            subBottom = bottom + y * subHeight;
            subRight = subLeft + subWidth;
            subTop = subBottom + subHeight;
        } else if (this.type === "orthographic") {
            subLeft = -this.orthographic.xmag + ((2 * this.orthographic.xmag) / width) * x;
            subRight = subLeft + (2 * this.orthographic.xmag) / width;
            subBottom = -this.orthographic.ymag + ((2 * this.orthographic.ymag) / height) * y;
            subTop = subBottom + (2 * this.orthographic.ymag) / height;
        }
        return { left: subLeft, bottom: subBottom, right: subRight, top: subTop };
    }

    getProjectionMatrixForPixel(x, y, width, height) {
        const projection = mat4.create();

        const nearPlane = this.getNearPlaneForPixel(x, y, width, height);

        if (this.type === "perspective") {
            mat4.frustum(
                projection,
                nearPlane.left,
                nearPlane.right,
                nearPlane.bottom,
                nearPlane.top,
                this.perspective.znear,
                this.perspective.zfar
            );
        } else if (this.type === "orthographic") {
            mat4.ortho(
                projection,
                nearPlane.left,
                nearPlane.right,
                nearPlane.bottom,
                nearPlane.top,
                this.orthographic.znear,
                this.orthographic.zfar
            );
        }

        return projection;
    }

    getViewMatrix(gltf) {
        let result = mat4.create();
        mat4.invert(result, this.getTransformMatrix(gltf));
        return result;
    }

    getTarget(gltf) {
        const target = vec3.create();
        const position = this.getPosition(gltf);
        const lookDirection = this.getLookDirection(gltf);
        vec3.add(target, lookDirection, position);
        return target;
    }

    getPosition(gltf) {
        const position = vec3.create();
        const node = this.getNode(gltf);
        mat4.getTranslation(position, node.worldTransform);
        return position;
    }

    // The point the scene is viewed from in homogeneous coordinates: the position
    // (w = 1), or for an orthographic camera, whose view rays are all parallel, the
    // direction towards the viewer (w = 0).
    getViewPoint(gltf) {
        if (this.type === "orthographic") {
            const [x, y, z] = this.getLookDirection(gltf);
            return vec4.fromValues(-x, -y, -z, 0);
        }
        const [x, y, z] = this.getPosition(gltf);
        return vec4.fromValues(x, y, z, 1);
    }

    getLookDirection(gltf) {
        const direction = vec3.create();
        const rotation = this.getRotation(gltf);
        vec3.transformQuat(direction, vec3.fromValues(0, 0, -1), rotation);
        return direction;
    }

    getRotationMatrix(gltf) {
        const node = this.getNode(gltf);
        return node.worldRotation;
    }

    getRotation(gltf) {
        const node = this.getNode(gltf);
        return node.worldQuaternion;
    }

    setNode(gltf, nodeIndex) {
        if (
            nodeIndex === undefined ||
            nodeIndex < 0 ||
            nodeIndex >= gltf.nodes.length ||
            gltf.nodes[nodeIndex].camera === undefined
        ) {
            throw new Error("Invalid camera node index");
        }
        this.node = nodeIndex;
    }

    getNode(gltf) {
        if (
            this.node === undefined ||
            this.node < 0 ||
            this.node >= gltf.nodes.length ||
            gltf.nodes[this.node].camera === undefined
        ) {
            throw new Error("Camera node is not defined");
        }
        return gltf.nodes[this.node];
    }

    getTransformMatrix(gltf) {
        const node = this.getNode(gltf);
        if (node === undefined || node.worldTransform === undefined) {
            return mat4.create();
        }

        // Compose transform from rotation and position as we want to ignore scale
        return mat4.fromRotationTranslationScale(
            mat4.create(),
            this.getRotation(gltf),
            this.getPosition(gltf),
            vec3.fromValues(1, 1, 1)
        );
    }

    // Returns a JSON object describing the user camera's current values.
    getDescription(gltf) {
        const asset = {
            generator: "gltf-sample-renderer",
            version: "2.0"
        };

        const camera = {
            type: this.type
        };

        if (this.name !== undefined) {
            camera["name"] = this.name;
        }

        if (this.type === "perspective") {
            camera["perspective"] = {};
            // Only include the aspect ratio if it was explicitly set: the user
            // camera auto-fits its aspect ratio to the viewport unless "enforce
            // aspect ratio" is on, and a glTF camera node only carries one when
            // it was authored. Avoid baking the viewport ratio into the export.
            if (this.enforceAspectRatio !== false && this.perspective.aspectRatio) {
                camera["perspective"]["aspectRatio"] = this.perspective.aspectRatio;
            }
            camera["perspective"]["yfov"] = this.perspective.yfov;
            if (this.perspective.zfar && this.perspective.zfar != Infinity) {
                camera["perspective"]["zfar"] = this.perspective.zfar;
            }
            camera["perspective"]["znear"] = this.perspective.znear;
        } else if (this.type === "orthographic") {
            camera["orthographic"] = {};
            camera["orthographic"]["xmag"] = this.orthographic.xmag;
            camera["orthographic"]["ymag"] = this.orthographic.ymag;
            camera["orthographic"]["zfar"] = this.orthographic.zfar;
            camera["orthographic"]["znear"] = this.orthographic.znear;
        }

        const mat = this.getTransformMatrix(gltf);

        // Decompose the transform into translation/rotation/scale so the export
        // is human-readable rather than a raw 16-number matrix.
        const translation = vec3.create();
        const rotation = quat.create();
        const scale = vec3.create();
        mat4.getTranslation(translation, mat);
        mat4.getRotation(rotation, mat);
        mat4.getScaling(scale, mat);

        const node = {
            camera: 0,
            // prettier-ignore
            translation: [translation[0], translation[1], translation[2]],
            // prettier-ignore
            rotation: [rotation[0], rotation[1], rotation[2], rotation[3]]
        };
        // The glTF default scale is 1, so omit it when the transform is rigid.
        const isUnitScale =
            Math.abs(scale[0] - 1) < 1e-6 &&
            Math.abs(scale[1] - 1) < 1e-6 &&
            Math.abs(scale[2] - 1) < 1e-6;
        if (!isUnitScale) {
            node["scale"] = [scale[0], scale[1], scale[2]];
        }

        if (this.node !== undefined && gltf.nodes[this.node].name !== undefined) {
            node["name"] = gltf.nodes[this.node].name;
        }

        return {
            asset: asset,
            cameras: [camera],
            nodes: [node]
        };
    }
}

class PerspectiveCamera extends GltfObject {
    static animatedProperties = ["yfov", "aspectRatio", "znear", "zfar"];
    constructor() {
        super();
        this.yfov = (45 * Math.PI) / 180;
        this.aspectRatio = undefined;
        this.znear = 0.01;
        this.zfar = Infinity;
    }
}

class OrthographicCamera extends GltfObject {
    static animatedProperties = ["xmag", "ymag", "znear", "zfar"];
    constructor() {
        super();
        this.xmag = 1;
        this.ymag = 1;
        this.znear = 0.01;
        this.zfar = Infinity;
    }
}

export { gltfCamera };
