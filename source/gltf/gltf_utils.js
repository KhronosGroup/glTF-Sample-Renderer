import { vec3, mat4 } from "gl-matrix";
import { jsToGl } from "./utils.js";
import { gltfAccessor } from "./accessor.js";
import { GltfObject } from "./gltf_object.js";
import { boundsCorners, shapeBounds, transformedBounds } from "../Renderer/debug_geometry.js";

// The world transforms a node's mesh is drawn at: the node transform itself, or
// one per instance when EXT_mesh_gpu_instancing supplies instance transforms.
function nodeTransforms(node) {
    const base = node.getRenderedWorldTransform();
    if (node.instanceMatrices === undefined || node.instanceMatrices.length === 0) {
        return [base];
    }
    return node.instanceMatrices.map((instanceMatrix) => {
        const transform = mat4.create();
        mat4.multiply(transform, base, instanceMatrix);
        return transform;
    });
}

function getSceneExtents(gltf, sceneIndex, outMin, outMax) {
    for (const i of [0, 1, 2]) {
        outMin[i] = Number.POSITIVE_INFINITY;
        outMax[i] = Number.NEGATIVE_INFINITY;
    }

    const scene = gltf.scenes[sceneIndex];

    // A bounding volume states where geometry may be, not what is drawn, so it only
    // frames the view when the scene has no geometry of its own. A glTF 2.1 scene can
    // consist of nothing but shapes, and framing an empty box leaves it off screen.
    const volumeMin = vec3.fromValues(Infinity, Infinity, Infinity);
    const volumeMax = vec3.fromValues(-Infinity, -Infinity, -Infinity);

    // Nodes are visited as objects rather than indices, because an instantiated external
    // asset brings nodes belonging to a different document and an index would resolve
    // against the wrong one. Without this the camera frames an empty box and the content
    // of every external asset sits off screen.
    let pending = scene.nodes.map((index) => gltf.nodes[index]);
    while (pending.length > 0) {
        const node = pending.pop();
        pending = pending.concat(node.children.map((index) => node.ownerDocument.nodes[index]));

        const instance = node.externalAssetInstance;
        if (instance !== undefined) {
            const instanceScene = instance.scenes[instance.scene ?? 0];
            for (const index of instanceScene?.nodes ?? []) {
                pending.push(instance.nodes[index]);
            }
        }

        const owner = node.ownerDocument ?? gltf;

        const volumeBounds = boundingVolumeWorldBounds(owner, node);
        if (volumeBounds !== undefined) {
            vec3.min(volumeMin, volumeMin, volumeBounds.min);
            vec3.max(volumeMax, volumeMax, volumeBounds.max);
        }

        if (node.mesh === undefined) {
            continue;
        }

        const mesh = owner.meshes[node.mesh];
        if (mesh.primitives === undefined) {
            continue;
        }

        // An instanced node draws its mesh once per instance transform, so its
        // extents must cover every instance rather than just the base transform.
        const transforms = nodeTransforms(node);

        for (const primitive of mesh.primitives) {
            const attribute = primitive.glAttributes.find((a) => a.attribute == "POSITION");
            if (attribute === undefined) {
                continue;
            }

            const accessor = owner.accessors[attribute.accessor];
            for (const transform of transforms) {
                const assetMin = vec3.create();
                const assetMax = vec3.create();
                getExtentsFromAccessor(accessor, transform, assetMin, assetMax);

                for (const i of [0, 1, 2]) {
                    outMin[i] = Math.min(outMin[i], assetMin[i]);
                    outMax[i] = Math.max(outMax[i], assetMax[i]);
                }
            }

            // Also take morph target POSITION deltas into account. Assets may
            // store their "rest" positions entirely in morph targets (with a
            // zeroed base POSITION). Without this, the scene extents collapse
            // to a point and the camera fitting produces a NaN projection.
            if (primitive.targets !== undefined) {
                for (const target of primitive.targets) {
                    if (target.POSITION === undefined) {
                        continue;
                    }
                    const morphAccessor = gltf.accessors[target.POSITION];
                    if (morphAccessor.min === undefined || morphAccessor.max === undefined) {
                        continue;
                    }
                    for (const transform of transforms) {
                        const morphMin = vec3.create();
                        const morphMax = vec3.create();
                        getExtentsFromAccessor(morphAccessor, transform, morphMin, morphMax);

                        for (const i of [0, 1, 2]) {
                            outMin[i] = Math.min(outMin[i], morphMin[i]);
                            outMax[i] = Math.max(outMax[i], morphMax[i]);
                        }
                    }
                }
            }
        }
    }

    if (outMin[0] <= outMax[0]) {
        return;
    }
    if (volumeMin[0] <= volumeMax[0]) {
        vec3.copy(outMin, volumeMin);
        vec3.copy(outMax, volumeMax);
        return;
    }

    // Nothing framable leaves the extents inverted and infinite, which turns the fitted
    // camera distance and clipping planes into NaN and draws nothing at all.
    for (const i of [0, 1, 2]) {
        outMin[i] = -0.5;
        outMax[i] = 0.5;
    }
}

// An infinite plane has no bounds that could be framed, so shapeBounds returns undefined
// and the node is skipped rather than stretching the scene to an arbitrary size.
function boundingVolumeWorldBounds(owner, node) {
    if (node.boundingVolume === undefined) {
        return undefined;
    }
    const shape = owner.shapes?.[node.boundingVolume.shape];
    if (shape === undefined) {
        return undefined;
    }
    const local = shapeBounds(owner, shape);
    if (local === undefined) {
        return undefined;
    }
    return transformedBounds(boundsCorners(local), node.boundingVolume.getWorldTransform(node));
}

function getExtentsFromAccessor(accessor, worldTransform, outMin, outMax) {
    let min = jsToGl(accessor.min);
    let max = jsToGl(accessor.max);

    if (accessor.normalized) {
        min = gltfAccessor.dequantize(min, accessor.componentType);
        max = gltfAccessor.dequantize(max, accessor.componentType);
    }

    // Construct all eight corners from min and max values
    let boxVertices = [
        vec3.fromValues(min[0], min[1], min[2]),
        vec3.fromValues(min[0], min[1], max[2]),
        vec3.fromValues(min[0], max[1], min[2]),
        vec3.fromValues(min[0], max[1], max[2]),

        vec3.fromValues(max[0], min[1], min[2]),
        vec3.fromValues(max[0], min[1], max[2]),
        vec3.fromValues(max[0], max[1], min[2]),
        vec3.fromValues(max[0], max[1], max[2])
    ];

    // Transform all bounding box vertices
    for (let i in boxVertices) {
        vec3.transformMat4(boxVertices[i], boxVertices[i], worldTransform);
    }

    // Create new (axis-aligned) bounding box out of transformed bounding box
    const boxMin = vec3.clone(boxVertices[0]);
    const boxMax = vec3.clone(boxVertices[0]);

    for (let i in boxVertices) {
        for (const component of [0, 1, 2]) {
            boxMin[component] = Math.min(boxMin[component], boxVertices[i][component]);
            boxMax[component] = Math.max(boxMax[component], boxVertices[i][component]);
        }
    }

    const center = vec3.create();
    vec3.add(center, boxMax, boxMin);
    vec3.scale(center, center, 0.5);

    const centerToSurface = vec3.create();
    vec3.sub(centerToSurface, boxMax, center);

    const radius = vec3.length(centerToSurface);

    for (const i of [0, 1, 2]) {
        outMin[i] = center[i] - radius;
        outMax[i] = center[i] + radius;
    }
}

function getAnimatedIndices(gltf, prefix, properties) {
    const checkNodePointer = (pointer, prefix, properties, graphNode = undefined) => {
        if (!pointer.startsWith(prefix)) {
            return undefined;
        }
        let match = undefined;
        for (const property of properties) {
            if (pointer.endsWith("/" + property)) {
                match = property;
                break;
            }
        }
        if (!match) {
            return undefined;
        }
        const indexPart = pointer.substring(prefix.length, pointer.length - ("/" + match).length);
        if (indexPart.startsWith("{") && indexPart.endsWith("}")) {
            // Check in interactivity graph
            if (graphNode === undefined) {
                return undefined;
            }
            const nodeId = indexPart.substring(1, indexPart.length - 1);
            if (graphNode.values[nodeId] !== undefined) {
                return parseInt(graphNode.values[nodeId]);
            }
            // Every node can be animated since it is determined at runtime
            return Infinity;
        }
        return parseInt(indexPart);
    };

    const animatedIndices = new Set();
    let runtimeChanges = false;

    // Check animation channels
    for (const animation of gltf.animations) {
        for (const channel of animation.channels) {
            const target = channel.target;
            if (
                prefix === "/nodes/" &&
                target.node !== undefined &&
                properties.includes(target.path)
            ) {
                animatedIndices.add(target.node);
            }
            const pointer = target.extensions?.KHR_animation_pointer?.pointer;
            if (pointer) {
                const result = checkNodePointer(pointer, prefix, properties);
                if (result !== undefined) {
                    animatedIndices.add(result);
                }
            }
        }
    }

    // Check interactivity graphs
    if (gltf.extensions?.KHR_interactivity?.graphs !== undefined) {
        for (const graph of gltf.extensions.KHR_interactivity.graphs) {
            let pointerSetID = undefined;
            for (const [index, declaration] of graph.declarations.entries()) {
                if (declaration.op === "pointer/set") {
                    pointerSetID = index;
                    break;
                }
            }
            if (pointerSetID === undefined) {
                continue;
            }
            for (const node of graph.nodes) {
                if (node.declaration !== pointerSetID) {
                    continue;
                }
                const pointer = node.configuration.pointer.value[0];
                const result = checkNodePointer(pointer, prefix, properties, node);
                if (result === Infinity) {
                    runtimeChanges = true;
                } else if (result !== undefined) {
                    animatedIndices.add(result);
                }
            }
        }
    }
    return { animatedIndices: animatedIndices, runtimeChanges: runtimeChanges };
}

function getMorphedNodeIndices(gltf) {
    const morphedNodes = new Set();
    const morphedMeshes = new Set();
    for (const mesh of gltf.meshes) {
        if (mesh.primitives === undefined) {
            continue;
        }
        for (const primitive of mesh.primitives) {
            let isMorphed = false;
            if (primitive.targets !== undefined && primitive.targets.length > 0) {
                for (const target of primitive.targets) {
                    if (target.POSITION !== undefined) {
                        isMorphed = true;
                        break;
                    }
                }
            }
            if (isMorphed) {
                morphedMeshes.add(mesh.gltfObjectIndex);
                break;
            }
        }
    }
    for (const node of gltf.nodes) {
        if (node.mesh !== undefined && morphedMeshes.has(node.mesh)) {
            morphedNodes.add(node.gltfObjectIndex);
        }
    }
    return morphedNodes;
}

function recurseAllAnimatedProperties(gltfObject, callable, currentPath = "", visited = new Set()) {
    if (gltfObject === undefined || !(gltfObject instanceof GltfObject)) {
        return;
    }
    // Nodes reference their owner document, parent and scene, and an instantiated
    // external asset references its clone, so the object graph is cyclic. Visit each
    // object once to avoid infinite recursion.
    if (visited.has(gltfObject)) {
        return;
    }
    visited.add(gltfObject);

    // Call for all animated properties of this gltfObject
    for (const property of gltfObject.constructor.animatedProperties) {
        if (gltfObject[property] === undefined) {
            continue;
        }
        callable(currentPath, property, gltfObject, false);
    }

    // Call for all read-only animated properties of this gltfObject
    for (const property of gltfObject.constructor.readOnlyAnimatedProperties) {
        if (gltfObject[property] === undefined) {
            continue;
        }
        callable(currentPath, property, gltfObject, true);
    }

    // Recurse into all GltfObject
    for (const key in gltfObject) {
        if (gltfObject[key] instanceof GltfObject) {
            recurseAllAnimatedProperties(
                gltfObject[key],
                callable,
                currentPath + "/" + key,
                visited
            );
        } else if (Array.isArray(gltfObject[key])) {
            if (gltfObject[key].length === 0 || !(gltfObject[key][0] instanceof GltfObject)) {
                continue;
            }
            for (let i = 0; i < gltfObject[key].length; i++) {
                recurseAllAnimatedProperties(
                    gltfObject[key][i],
                    callable,
                    currentPath + "/" + key + "/" + i,
                    visited
                );
            }
        }
    }

    // Recurse into all extensions
    for (const extensionName in gltfObject.extensions) {
        const extension = gltfObject.extensions[extensionName];
        if (extension instanceof GltfObject) {
            recurseAllAnimatedProperties(
                extension,
                callable,
                currentPath + "/extensions/" + extensionName,
                visited
            );
        }
    }
}

export { getSceneExtents, getAnimatedIndices, getMorphedNodeIndices, recurseAllAnimatedProperties };
