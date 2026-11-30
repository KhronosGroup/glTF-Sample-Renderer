import { mat4, quat, vec3 } from "gl-matrix";
import { jsToGl, jsToGlSlice } from "./utils.js";
import { GltfObject } from "./gltf_object.js";
import { gltfBoundingVolume } from "./bounding_volume.js";
import { linkPromotedProperty } from "./animatable_property.js";
import { GL } from "../Renderer/webgl.js";

// contain:
// transform
// child indices (reference to scene array of nodes)

class gltfNode extends GltfObject {
    static animatedProperties = ["rotation", "scale", "translation", "weights", "visible"];
    static readOnlyAnimatedProperties = ["camera", "children", "mesh", "skin", "weights"];
    static currentPickingColor = 1;
    constructor() {
        super();
        this.camera = undefined;
        this.children = [];
        this.matrix = undefined;
        this.rotation = jsToGl([0, 0, 0, 1]);
        this.scale = jsToGl([1, 1, 1]);
        this.translation = jsToGl([0, 0, 0]);
        this.visible = true;
        this.name = undefined;
        this.mesh = undefined;
        this.skin = undefined;
        this.weights = undefined;
        this.boundingVolume = undefined;
        this.externalAsset = undefined;
        /** Optional per-target rendering overrides; undefined entries retain the asset/animated weight. */
        this.morphWeightOverrides = undefined;
        /** Scene-tab visibility override; undefined falls back to the animated `visible`. */
        this.visibilityOverride = undefined;

        // non gltf
        this.worldTransform = mat4.create();
        this.worldQuaternion = quat.create();
        this.worldScale = vec3.create();
        this.inverseWorldTransform = mat4.create();
        this.light = undefined;
        this.instanceMatrices = undefined;
        this.instanceWorldTransforms = undefined;
        this.pickingColor = undefined;
        this.parentNode = undefined;
        this.scene = undefined;
        this.ownerDocument = undefined;
        this.physicsTransform = undefined;
        this.scaledPhysicsTransform = undefined;
        // The child document instantiated at this node, one clone per referencing node.
        this.externalAssetInstance = undefined;

        // These are set if this or any parent transform changed
        this.dirtyTransform = true;
        this.dirtyScale = true;
    }

    // eslint-disable-next-line no-unused-vars
    initGl(gltf, webGlContext) {
        if (this.mesh !== undefined) {
            this.pickingColor = gltfNode.currentPickingColor;
            gltfNode.currentPickingColor += 1;
        }
        if (this.extensions?.EXT_mesh_gpu_instancing?.attributes !== undefined) {
            const firstAccessor = Object.values(
                this.extensions?.EXT_mesh_gpu_instancing?.attributes
            )[0];
            const count = gltf.accessors[firstAccessor].count;
            const translationIndex =
                this.extensions?.EXT_mesh_gpu_instancing?.attributes?.TRANSLATION;
            let translationData = undefined;
            if (translationIndex !== undefined) {
                const translationAccessor = gltf.accessors[translationIndex];
                if (translationAccessor.componentType === GL.FLOAT) {
                    translationData = translationAccessor.getDeinterlacedView(gltf);
                } else {
                    console.warn("EXT_mesh_gpu_instancing translation accessor must be a float");
                }
            }
            const rotationIndex = this.extensions?.EXT_mesh_gpu_instancing?.attributes?.ROTATION;
            let rotationData = undefined;
            if (rotationIndex !== undefined) {
                const rotationAccessor = gltf.accessors[rotationIndex];
                if (
                    rotationAccessor.componentType === GL.FLOAT ||
                    (rotationAccessor.normalized &&
                        (rotationAccessor.componentType === GL.BYTE ||
                            rotationAccessor.componentType === GL.SHORT))
                ) {
                    rotationData = rotationAccessor.getNormalizedDeinterlacedView(gltf);
                } else {
                    console.warn(
                        "EXT_mesh_gpu_instancing rotation accessor must be a float, byte normalized, or short normalized"
                    );
                }
            }
            const scaleIndex = this.extensions?.EXT_mesh_gpu_instancing?.attributes?.SCALE;
            let scaleData = undefined;
            if (scaleIndex !== undefined) {
                const scaleAccessor = gltf.accessors[scaleIndex];
                if (scaleAccessor.componentType === GL.FLOAT) {
                    scaleData = scaleAccessor.getDeinterlacedView(gltf);
                } else {
                    console.warn("EXT_mesh_gpu_instancing scale accessor must be a float");
                }
            }
            this.instanceMatrices = [];
            for (let i = 0; i < count; i++) {
                const translation = translationData
                    ? jsToGlSlice(translationData, i * 3, 3)
                    : vec3.create();
                const rotation = rotationData ? jsToGlSlice(rotationData, i * 4, 4) : quat.create();
                const scale = scaleData
                    ? jsToGlSlice(scaleData, i * 3, 3)
                    : vec3.fromValues(1, 1, 1);
                this.instanceMatrices.push(
                    mat4.fromRotationTranslationScale(mat4.create(), rotation, translation, scale)
                );
            }
        }
    }

    fromJson(jsonNode) {
        super.fromJson(jsonNode);
        if (jsonNode.matrix !== undefined) {
            this.applyMatrix(jsonNode.matrix);
        }
        if (jsonNode.boundingVolume !== undefined) {
            this.boundingVolume = new gltfBoundingVolume();
            this.boundingVolume.fromJson(jsonNode.boundingVolume);
        }
        if (jsonNode.camera !== undefined && jsonNode.externalAsset !== undefined) {
            console.warn(`Node "${this.name ?? ""}" declares both a camera and an external asset`);
        }
        if (jsonNode.extensions?.KHR_node_visibility !== undefined) {
            this.extensions.KHR_node_visibility = new KHR_node_visibility();
            this.extensions.KHR_node_visibility.fromJson(jsonNode.extensions.KHR_node_visibility);
        }
        this.promoteVisibility(jsonNode);
        if (jsonNode.extensions?.KHR_node_selectability !== undefined) {
            this.extensions.KHR_node_selectability = new KHR_node_selectability();
            this.extensions.KHR_node_selectability.fromJson(
                jsonNode.extensions.KHR_node_selectability
            );
        }
        if (jsonNode.extensions?.KHR_node_hoverability !== undefined) {
            this.extensions.KHR_node_hoverability = new KHR_node_hoverability();
            this.extensions.KHR_node_hoverability.fromJson(
                jsonNode.extensions.KHR_node_hoverability
            );
        }
        if (jsonNode.extensions?.KHR_physics_rigid_bodies !== undefined) {
            this.extensions.KHR_physics_rigid_bodies = new KHR_physics_rigid_bodies_node();
            this.extensions.KHR_physics_rigid_bodies.fromJson(
                jsonNode.extensions.KHR_physics_rigid_bodies
            );
        }
    }

    getWeights(gltf) {
        const mesh = gltf.meshes[this.mesh];
        const weights =
            this.weights !== undefined && this.weights.length > 0 ? this.weights : mesh.weights;
        if (this.morphWeightOverrides !== undefined) {
            return Array.from(
                { length: mesh.primitives[0]?.targets.length ?? 0 },
                (_, index) => this.morphWeightOverrides[index] ?? weights?.[index] ?? 0
            );
        }
        return weights;
    }

    // KHR_node_visibility became the core `visible` property in glTF 2.1.
    promoteVisibility(jsonNode) {
        const extension = this.extensions?.KHR_node_visibility;
        if (extension === undefined) {
            return;
        }
        if (jsonNode.visible === undefined) {
            this.visible = extension.visible;
        }
        linkPromotedProperty(this, "visible", extension, "visible");
    }

    applyMatrix(matrixData) {
        this.matrix = jsToGl(matrixData);

        mat4.getScaling(this.scale, this.matrix);

        // To extract a correct rotation, the scaling component must be eliminated.
        const mn = mat4.create();
        for (const col of [0, 1, 2]) {
            mn[col] = this.matrix[col] / this.scale[0];
            mn[col + 4] = this.matrix[col + 4] / this.scale[1];
            mn[col + 8] = this.matrix[col + 8] / this.scale[2];
        }
        mat4.getRotation(this.rotation, mn);
        quat.normalize(this.rotation, this.rotation);

        mat4.getTranslation(this.translation, this.matrix);
    }

    getLocalTransform() {
        // Matrices are never animated, so if a matrix is present we can just use it directly
        if (this.matrix !== undefined) {
            return this.matrix;
        }
        return mat4.fromRotationTranslationScale(
            mat4.create(),
            this.rotation,
            this.translation,
            this.scale
        );
    }

    getRenderedWorldTransform() {
        return this.scaledPhysicsTransform ?? this.worldTransform;
    }

    isLocalTransformDirty() {
        for (const prop of ["rotation", "scale", "translation"]) {
            if (this.animatedPropertyObjects[prop].dirty) {
                return true;
            }
        }
        return false;
    }

    clearTransformDirty() {
        for (const prop of ["rotation", "scale", "translation"]) {
            this.animatedPropertyObjects[prop].dirty = false;
        }
        this.dirtyTransform = false;
        this.dirtyScale = false;
    }
}

class KHR_node_visibility extends GltfObject {
    static animatedProperties = ["visible"];
    constructor() {
        super();
        this.visible = true;
    }
}

class KHR_node_selectability extends GltfObject {
    static animatedProperties = ["selectable"];
    constructor() {
        super();
        this.selectable = true;
    }
}

class KHR_node_hoverability extends GltfObject {
    static animatedProperties = ["hoverable"];
    constructor() {
        super();
        this.hoverable = true;
    }
}

class KHR_physics_rigid_bodies_node extends GltfObject {
    static animatedProperties = [];
    constructor() {
        super();
        this.motion = undefined;
        this.collider = undefined;
        this.trigger = undefined;
        this.joint = undefined;
    }
    fromJson(json) {
        super.fromJson(json);

        if (json.motion !== undefined) {
            this.motion = new KHR_physics_rigid_bodies_motion();
            this.motion.fromJson(json.motion);
        }
        if (json.collider !== undefined) {
            this.collider = new KHR_physics_rigid_bodies_collider();
            this.collider.fromJson(json.collider);
        }
        if (json.trigger !== undefined) {
            this.trigger = new KHR_physics_rigid_bodies_trigger();
            this.trigger.fromJson(json.trigger);
        }
        if (json.joint !== undefined) {
            this.joint = new KHR_physics_rigid_bodies_joint();
            this.joint.fromJson(json.joint);
        }
    }
}

class KHR_physics_rigid_bodies_trigger extends GltfObject {
    static animatedProperties = [];
    constructor() {
        super();
        this.geometry = undefined;
        this.nodes = undefined;
        this.collisionFilter = undefined;
    }
}

class KHR_physics_rigid_bodies_collider extends GltfObject {
    static animatedProperties = [];
    constructor() {
        super();
        this.geometry = undefined;
        this.physicsMaterial = undefined;
        this.collisionFilter = undefined;
    }
    fromJson(json) {
        super.fromJson(json);
        if (json.geometry !== undefined) {
            this.geometry = new KHR_physics_rigid_bodies_geometry();
            this.geometry.fromJson(json.geometry);
        }
    }
}

class KHR_physics_rigid_bodies_geometry extends GltfObject {
    static animatedProperties = [];
    constructor() {
        super();
        this.shape = undefined;
    }
}

class KHR_physics_rigid_bodies_motion extends GltfObject {
    static animatedProperties = [
        "isKinematic",
        "mass",
        "centerOfMass",
        "inertiaDiagonal",
        "inertiaOrientation",
        "linearVelocity",
        "angularVelocity",
        "gravityFactor"
    ];
    constructor() {
        super();
        this.isKinematic = false;
        this.mass = undefined;
        this.centerOfMass = undefined;
        this.inertiaDiagonal = undefined;
        this.inertiaOrientation = undefined;
        this.linearVelocity = [0, 0, 0];
        this.angularVelocity = [0, 0, 0];
        this.gravityFactor = 1;

        // Non glTF
        // We need to store the computed velocities on switching between kinematic and dynamic.
        this.computedLinearVelocity = undefined;
        this.computedAngularVelocity = undefined;
    }
}

class KHR_physics_rigid_bodies_joint extends GltfObject {
    static animatedProperties = ["enableCollision"];
    constructor() {
        super();
        this.connectedNode = undefined;
        this.joint = undefined;
        this.enableCollision = false;
    }
}

export { gltfNode };
