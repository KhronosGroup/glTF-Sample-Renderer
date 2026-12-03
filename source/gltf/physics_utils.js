import { quat, vec3, mat4 } from "gl-matrix";

class PhysicsUtils {
    /**
     * Returns the cumulative scale and scale axis from the node up to the root,
     * which can be used to properly scale physics shapes
     * @param {gltfNode} node
     * @returns {{scale: vec3, scaleAxis: quat}}
     */
    static calculateScaleAndAxis(node) {
        const scaleFactor = vec3.clone(node.scale);
        let scaleRotation = quat.create();

        let currentNode = node.parentNode;
        const currentRotation = quat.clone(node.rotation);

        while (currentNode !== undefined) {
            if (vec3.equals(currentNode.scale, vec3.fromValues(1, 1, 1)) === false) {
                const localScale = currentNode.scale;
                vec3.transformQuat(localScale, currentNode.scale, scaleRotation);
                vec3.multiply(scaleFactor, scaleFactor, localScale);
                scaleRotation = quat.clone(currentRotation);
            }
            const nextRotation = quat.clone(currentNode.rotation);
            quat.multiply(currentRotation, currentRotation, nextRotation);
            currentNode = currentNode.parentNode;
        }
        return { scale: scaleFactor, scaleAxis: scaleRotation };
    }

    /**
     * Converts triangle strip indices to triangle list indices
     * @param {Uint32Array|Array} stripIndices - The triangle strip indices
     * @returns {Uint32Array} - Triangle list indices
     */
    static convertTriangleStripToTriangles(stripIndices) {
        if (stripIndices.length < 3) {
            return new Uint32Array(0);
        }

        const triangleCount = stripIndices.length - 2;
        const triangleIndices = new Uint32Array(triangleCount * 3);
        let triangleIndex = 0;

        for (let i = 0; i < triangleCount; i++) {
            if (i % 2 === 0) {
                // Even triangle: maintain winding order
                triangleIndices[triangleIndex++] = stripIndices[i];
                triangleIndices[triangleIndex++] = stripIndices[i + 1];
                triangleIndices[triangleIndex++] = stripIndices[i + 2];
            } else {
                // Odd triangle: reverse winding order
                triangleIndices[triangleIndex++] = stripIndices[i];
                triangleIndices[triangleIndex++] = stripIndices[i + 2];
                triangleIndices[triangleIndex++] = stripIndices[i + 1];
            }
        }

        return triangleIndices;
    }

    /**
     * Converts triangle fan indices to triangle list indices
     * @param {Uint32Array|Array} fanIndices - The triangle fan indices
     * @returns {Uint32Array} - Triangle list indices
     */
    static convertTriangleFanToTriangles(fanIndices) {
        if (fanIndices.length < 3) {
            return new Uint32Array(0);
        }

        const triangleCount = fanIndices.length - 2;
        const triangleIndices = new Uint32Array(triangleCount * 3);
        let triangleIndex = 0;

        const centerVertex = fanIndices[0];

        for (let i = 1; i < fanIndices.length - 1; i++) {
            triangleIndices[triangleIndex++] = fanIndices[i];
            triangleIndices[triangleIndex++] = fanIndices[i + 1];
            triangleIndices[triangleIndex++] = centerVertex;
        }

        return triangleIndices;
    }

    /**
     * The transform of `node` relative to its ancestor `ancestor`: the product of
     * the local transforms below `ancestor` down to and including `node`, or the
     * identity when they are the same node. Being built from local values only,
     * it is bit-for-bit stable while those values don't change, so it can be
     * compared to detect that they did. Returns undefined when `ancestor` is not
     * an ancestor of `node` within its document.
     * @param {gltfNode} ancestor
     * @param {gltfNode} node
     * @returns {mat4 | undefined}
     */
    static transformBelow(ancestor, node) {
        const chain = [];
        let current = node;
        while (current !== ancestor) {
            if (current === undefined) {
                return undefined;
            }
            chain.push(current);
            current = current.parentNode;
        }
        const result = mat4.create();
        for (let i = chain.length - 1; i >= 0; i--) {
            mat4.multiply(result, result, chain[i].getLocalTransform());
        }
        return result;
    }

    /**
     * The scales of a node and all its ancestors, in order. Collider geometry is
     * scaled by these (see calculateScaleAndAxis), so comparing this tells whether
     * a collider needs rescaling. Physics never writes scale.
     * @param {gltfNode} node
     * @returns {number[]}
     */
    static scaleChain(node) {
        const scales = [];
        for (let current = node; current !== undefined; current = current.parentNode) {
            scales.push(...current.scale);
        }
        return scales;
    }

    /**
     * Recursively traverses the node hierarchy of a motion to find all colliders and triggers, and applies the custom function to them.
     * The custom function has the following signature:
     * function(gltf, node, collider/trigger, motionNode, worldTransform, isTrigger, ...args)
     * isTrigger indicates whether the current geometry is a trigger or a collider.
     *
     * @param {gltf} gltf
     * @param {gltfNode} node
     * @param {KHR_physics_rigid_bodies_collider | KHR_physics_rigid_bodies_trigger} collider
     * @param {gltfNode} motionNode
     * @param {Function} customFunction
     * @param {Array} args
     */
    static recurseCollider(gltf, node, collider, motionNode, customFunction, args = []) {
        // Do not add other motion bodies' shapes to this actor
        if (node.extensions?.KHR_physics_rigid_bodies?.motion !== undefined) {
            return;
        }

        const computedWorldTransform = node.worldTransform;

        // Found a collider geometry
        if (
            node.extensions?.KHR_physics_rigid_bodies?.collider?.geometry?.mesh !== undefined ||
            node.extensions?.KHR_physics_rigid_bodies?.collider?.geometry?.shape !== undefined
        ) {
            customFunction(
                gltf,
                node,
                node.extensions.KHR_physics_rigid_bodies.collider,
                motionNode,
                computedWorldTransform,
                false,
                ...args
            );
        }

        // Found a trigger
        if (
            node.extensions?.KHR_physics_rigid_bodies?.trigger?.geometry?.mesh !== undefined ||
            node.extensions?.KHR_physics_rigid_bodies?.trigger?.geometry?.shape !== undefined
        ) {
            customFunction(
                gltf,
                node,
                node.extensions.KHR_physics_rigid_bodies.trigger,
                motionNode,
                computedWorldTransform,
                true,
                ...args
            );
        }

        for (const childIndex of node.children) {
            const childNode = gltf.nodes[childIndex];
            this.recurseCollider(gltf, childNode, collider, motionNode, customFunction, args);
        }
    }
}

export { PhysicsUtils };
