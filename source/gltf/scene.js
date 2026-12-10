import { mat4, quat, vec3 } from "gl-matrix";
import { GltfObject } from "./gltf_object";

// The roots of the scene an external asset instance contributes at a node, or an empty
// list when the node instantiates nothing. A child document contributes its default scene.
function externalAssetRoots(node) {
    const instance = node.externalAssetInstance;
    if (instance === undefined) {
        return [];
    }
    const scene = instance.scenes[instance.scene ?? 0];
    if (scene === undefined) {
        return [];
    }
    return scene.nodes.map((index) => instance.nodes[index]);
}

// Sets a node's local translation and rotation so that, under the given parent
// transform, the node sits at the world pose. Written as runtime values, like an
// animation's, so the authored values remain for a reset.
function setLocalFromWorldPose(node, pose, parentTransform, parentRotation) {
    const parentInverse = mat4.invert(mat4.create(), parentTransform);
    if (parentInverse === null) {
        return;
    }
    const translation = vec3.transformMat4(vec3.create(), pose.position, parentInverse);
    const rotation = quat.multiply(
        quat.create(),
        quat.invert(quat.create(), parentRotation),
        pose.rotation
    );
    quat.normalize(rotation, rotation);
    node.animatedPropertyObjects.translation.animate(translation);
    node.animatedPropertyObjects.rotation.animate(rotation);
}

class gltfScene extends GltfObject {
    static animatedProperties = [];
    static readOnlyAnimatedProperties = ["nodes"];
    constructor(nodes = [], name = undefined) {
        super();
        this.nodes = nodes;
        this.name = name;
    }

    initGl(gltf, webGlContext) {
        super.initGl(gltf, webGlContext);
    }

    /**
     * Recomputes every node's world transform from the local transforms.
     *
     * `worldPoses` optionally maps nodes to a world pose `{ position, rotation }`
     * that the node should take on, such as a rigid body's simulated pose. Such a
     * node's local translation and rotation are set (as runtime values) so that
     * its world transform matches the pose under its parent as it is now; its
     * scale is kept. Parents are resolved before their children, so a pose is
     * met even when an ancestor moved in the same pass.
     */
    applyTransformHierarchy(gltf, rootTransform = mat4.create(), worldPoses = undefined) {
        function applyTransform(gltf, node, parentTransform, parentRotation) {
            const pose = worldPoses?.get(node);
            if (pose !== undefined) {
                setLocalFromWorldPose(node, pose, parentTransform, parentRotation);
            }

            const previousWorld = node.instanceMatrices ? mat4.clone(node.worldTransform) : null;
            mat4.multiply(node.worldTransform, parentTransform, node.getLocalTransform());
            mat4.invert(node.inverseWorldTransform, node.worldTransform);
            quat.multiply(node.worldQuaternion, parentRotation, node.rotation);
            mat4.getScaling(node.worldScale, node.worldTransform);

            // Instanced transforms are only rebuilt when the node moved.
            if (
                node.instanceMatrices &&
                (node.instanceWorldTransforms === undefined ||
                    !mat4.exactEquals(previousWorld, node.worldTransform))
            ) {
                node.instanceWorldTransforms = node.instanceMatrices.map((instanceTransform) =>
                    mat4.multiply(mat4.create(), node.worldTransform, instanceTransform)
                );
            }

            for (const child of node.children) {
                applyTransform(gltf, gltf.nodes[child], node.worldTransform, node.worldQuaternion);
            }

            // An instantiated external asset hangs below the node, so its roots continue
            // the transform chain from there.
            for (const root of externalAssetRoots(node)) {
                applyTransform(
                    node.externalAssetInstance,
                    root,
                    node.worldTransform,
                    node.worldQuaternion
                );
            }
        }
        for (const node of this.nodes) {
            applyTransform(gltf, gltf.nodes[node], rootTransform, quat.create());
        }
    }

    gatherNodes(gltf, enabledExtensions) {
        const nodes = [];
        const selectableNodes = [];
        const hoverableNodes = [];

        function gatherNode(nodeIndex, visible, selectable, hoverable) {
            const node = gltf.nodes[nodeIndex];
            visitNode(node, visible, selectable, hoverable);
        }

        function visitNode(node, visible, selectable, hoverable) {
            const nodeVisible =
                node.visibilityOverride !== undefined ? node.visibilityOverride : node.visible;
            const isVisible =
                !enabledExtensions.KHR_node_visibility || (nodeVisible !== false && visible);
            if (isVisible) {
                nodes.push(node);
            } else {
                visible = false;
            }
            if (
                !enabledExtensions.KHR_node_selectability ||
                (node.extensions?.KHR_node_selectability?.selectable !== false && selectable)
            ) {
                // Visibility does not affect selectability (KHR_node_visibility), so
                // hidden nodes are picked too: the selection ray applies to the first
                // selectable object "regardless of the opacity, visibility, or
                // appearance" (KHR_node_selectability).
                selectableNodes.push(node);
            } else {
                selectable = false;
            }
            if (
                !enabledExtensions.KHR_node_hoverability ||
                (node.extensions?.KHR_node_hoverability?.hoverable !== false && hoverable)
            ) {
                // Likewise for hovering (KHR_node_hoverability).
                hoverableNodes.push(node);
            } else {
                hoverable = false;
            }

            // recurse into children
            for (const child of node.children) {
                visitNode(node.ownerDocument.nodes[child], visible, selectable, hoverable);
            }

            // An instantiated external asset inherits the state of the node holding it.
            for (const root of externalAssetRoots(node)) {
                visitNode(root, visible, selectable, hoverable);
            }
        }

        for (const node of this.nodes) {
            gatherNode(node, true, true, true);
        }

        return {
            nodes: nodes,
            selectableNodes: selectableNodes,
            hoverableNodes: hoverableNodes
        };
    }

    includesNode(gltf, nodeIndex) {
        let children = [...this.nodes];
        while (children.length > 0) {
            const childIndex = children.pop();

            if (childIndex === nodeIndex) {
                return true;
            }

            children = children.concat(gltf.nodes[childIndex].children);
        }

        return false;
    }
}

export { gltfScene };
