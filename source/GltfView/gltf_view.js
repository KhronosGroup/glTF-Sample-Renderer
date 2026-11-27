import { GltfState } from "../GltfState/gltf_state.js";
import { gltfRenderer } from "../Renderer/renderer.js";
import { GL } from "../Renderer/webgl.js";
import { ResourceLoader } from "../ResourceLoader/resource_loader.js";
import { instantiatedDocuments } from "../gltf/clone_document.js";
import { gltfScene } from "../gltf/scene.js";

/**
 * GltfView represents a view on a gltf, e.g. in a canvas
 */
class GltfView {
    /**
     * GltfView representing one WebGl 2.0 context or in other words one
     * 3D rendering of the Gltf.
     * You can create multiple views for example when multiple canvases should
     * be shown on the same webpage.
     * @param {*} context WebGl 2.0 context. Get it from a canvas with `canvas.getContext("webgl2")`
     */
    constructor(context) {
        this.context = context;
        this.renderer = new gltfRenderer(this.context);
        this.lastFrameTime = undefined;
    }

    /**
     * createState constructs a new GltfState for the GltfView. The resources
     * referenced in a gltf state can directly be stored as resources on the WebGL
     * context of GltfView, therefore GltfStates cannot not be shared between
     * GltfViews.
     * @returns {GltfState} GltfState
     */
    createState() {
        return new GltfState(this);
    }

    /**
     * createResourceLoader creates a resource loader with which glTFs and
     * environments can be loaded for the view
     * @param {Object} [externalDracoLib] optional object of an external Draco library, e.g. from a CDN
     * @param {Object} [externalKtxLib] optional object of an external KTX library, e.g. from a CDN
     * @param {string} [libPath] optional path to the libraries. Used to define the path to the WASM files on repackaging
     * @returns {ResourceLoader} ResourceLoader
     */
    createResourceLoader(
        externalDracoLib = undefined,
        externalKtxLib = undefined,
        libPath = undefined
    ) {
        let resourceLoader = new ResourceLoader(this, libPath);
        resourceLoader.initKtxLib(externalKtxLib);
        resourceLoader.initDracoLib(externalDracoLib);
        return resourceLoader;
    }

    /**
     * renderFrame to the context's default frame buffer
     * Call this function in the javascript animation update loop for continuous rendering to a canvas
     * @param {*} state GltfState that is be used for rendering
     * @param {*} width of the viewport
     * @param {*} height of the viewport
     */
    renderFrame(state, width, height) {
        const lastFrameTime =
            this.lastFrameTime === undefined ? performance.now() : this.lastFrameTime;
        this.lastFrameTime = performance.now();
        const currentFrameTime = performance.now();
        this.renderer.init(state);
        this._animate(state);

        this.renderer.resize(width, height);

        this.renderer.clearFrame(state.renderingParameters.clearColor);

        if (state.gltf === undefined) {
            return;
        }

        // A sceneless asset (e.g. a behaviour-only document) still gets an empty
        // scene so the background is rendered instead of a black canvas.
        const scene = state.gltf.scenes[state.sceneIndex] ?? new gltfScene();

        if (state.graphController?.playing) {
            state.graphController.simulateTick();
        }

        scene.applyTransformHierarchy(state.gltf);
        if (state.physicsController.playing && state.physicsController.enabled) {
            state.physicsController.simulateStep(state, (currentFrameTime - lastFrameTime) / 1000);
        }

        this.renderer.drawScene(state, scene);

        // We do not want to reset the dirty flags when the physics simulation is paused, since changes from interactivity would not be applied after resuming the simulation.
        if (
            (state.physicsController.playing && state.physicsController.enabled) ||
            !state.physicsController.enabled
        ) {
            state.gltf.resetAllDirtyFlags();
        }
    }

    /**
     * gatherStatistics collects information about the GltfState such as the number of
     * rendered meshes or triangles
     * @param {*} state GltfState about which the statistics should be collected
     * @returns {Object} an object containing statistics information
     */
    gatherStatistics(state) {
        if (state.gltf === undefined) {
            return {
                meshCount: 0,
                faceCount: 0,
                opaqueMaterialsCount: 0,
                transparentMaterialsCount: 0
            };
        }

        // gather information from the active scene
        const scene = state.gltf.scenes[state.sceneIndex];
        if (scene === undefined) {
            return {
                meshCount: 0,
                faceCount: 0,
                opaqueMaterialsCount: 0,
                transparentMaterialsCount: 0
            };
        }
        const nodes = scene.gatherNodes(
            state.gltf,
            state.renderingParameters.enabledExtensions
        ).nodes;
        // Nodes can come from instantiated external assets, so every index has to be
        // resolved against the document that declared it.
        const documentOf = (node) => node.ownerDocument ?? state.gltf;
        const activePrimitives = nodes
            .filter((node) => node.mesh !== undefined)
            .flatMap((node) =>
                documentOf(node).meshes[node.mesh].primitives.map((primitive) => {
                    return { gltf: documentOf(node), primitive };
                })
            )
            .filter(({ primitive }) => primitive.material !== undefined);
        const activeMeshes = nodes
            .filter((node) => node.mesh !== undefined)
            .map((node) => documentOf(node).meshes[node.mesh]);
        const activeMaterials = [
            ...new Set(
                activePrimitives.map(({ gltf, primitive }) => gltf.materials[primitive.material])
            )
        ];
        const opaqueMaterials = activeMaterials.filter(
            (material) => material.alphaMode !== "BLEND"
        );
        const transparentMaterials = activeMaterials.filter(
            (material) => material.alphaMode === "BLEND"
        );
        const faceCount = activePrimitives
            .map(({ gltf, primitive }) => {
                let vertexCount = 0;
                if (primitive.indices !== undefined) {
                    vertexCount = gltf.accessors[primitive.indices].count;
                } else {
                    vertexCount = gltf.accessors[primitive.attributes["POSITION"]].count;
                }
                if (vertexCount === 0) {
                    return 0;
                }

                // convert vertex count to point, line or triangle count
                switch (primitive.mode) {
                    case GL.POINTS:
                        return vertexCount;
                    case GL.LINES:
                        return vertexCount / 2;
                    case GL.LINE_LOOP:
                        return vertexCount;
                    case GL.LINE_STRIP:
                        return vertexCount - 1;
                    case GL.TRIANGLES:
                        return vertexCount / 3;
                    case GL.TRIANGLE_STRIP:
                    case GL.TRIANGLE_FAN:
                        return vertexCount - 2;
                }
            })
            .reduce((acc, faceCount) => acc + faceCount, 0);

        // assemble statistics object
        return {
            meshCount: activeMeshes.length,
            faceCount: faceCount,
            opaqueMaterialsCount: opaqueMaterials.length,
            transparentMaterialsCount: transparentMaterials.length
        };
    }

    _animate(state) {
        if (state.gltf === undefined) {
            return;
        }
        const t = state.animationTimer.elapsedSec();
        this._animateRoot(state, t);

        // An instantiated external asset has no entry in the animation UI, so everything
        // it declares runs on the shared clock. Each instance owns its animation objects,
        // so two instances of one asset hold independent state even in lockstep here.
        for (const document of instantiatedDocuments(state.gltf)) {
            for (const animation of document.animations ?? []) {
                animation.advance(document, t);
            }
        }
    }

    _animateRoot(state, t) {
        if (state.gltf.animations === undefined) {
            return;
        }
        let disabledAnimations = [];
        let enabledAnimations = [];

        if (
            state.gltf?.extensions?.KHR_interactivity !== undefined &&
            state.renderingParameters.enabledExtensions.KHR_interactivity
        ) {
            if (state.graphController.playing) {
                for (const animation of state.gltf.animations) {
                    if (animation.createdTimestamp !== undefined) {
                        enabledAnimations.push(animation);
                    }
                }
            }
        } else if (state.animationIndices !== undefined) {
            disabledAnimations = state.gltf.animations.filter((anim, index) => {
                return false === state.animationIndices.includes(index);
            });
            enabledAnimations = state.animationIndices
                .map((index) => {
                    return state.gltf.animations[index];
                })
                .filter((animation) => animation !== undefined);
            for (const animation of enabledAnimations) {
                if (animation.createdTimestamp !== undefined) {
                    animation.reset();
                }
            }
        }

        for (const disabledAnimation of disabledAnimations) {
            disabledAnimation.advance(state.gltf, undefined);
        }

        for (const animation of enabledAnimations) {
            animation.advance(state.gltf, t);
        }
    }
}

export { GltfView };
