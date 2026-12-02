import { GraphController } from "../gltf/interactivity.js";
import { UserCamera } from "../gltf/user_camera.js";
import { AnimationTimer } from "./animation_timer.js";
import { PhysicsController } from "./physics_controller.js";
import {
    textureCoordinateDebugOutput,
    textureCoordinateDebugOutputs,
    textureCoordinateDebugSetIndex
} from "../gltf/texcoord_debug_channels.js";

/**
 * GltfState containing a state for visualization in GltfView
 */
class GltfState {
    /**
     * GltfState represents all state that can be visualized in a view. You could have
     * multiple GltfStates configured and switch between them on demand.
     * @param {*} view GltfView to which this state belongs
     */
    constructor(view) {
        /** loaded gltf data @see ResourceLoader.loadGltf */
        this.gltf = undefined;
        /** loaded environment data @see ResourceLoader.loadEnvironment */
        this.environment = undefined;
        /** user camera @see UserCamera, convenient camera controls */
        this.userCamera = new UserCamera();
        /** gltf scene that is visible in the view */
        this.sceneIndex = 0;
        /**
         * index of the camera node that is used to render the view. a
         * value of 'undefined' enables the user camera
         */
        this.cameraNodeIndex = undefined;
        /** indices of active animations */
        this.animationIndices = [];
        /** animation timer allows to control the animation time */
        this.animationTimer = new AnimationTimer();
        /** KHR_materials_variants: the name of the active variant, or undefined for none */
        this.variant = undefined;

        /** the graph controller allows selecting and playing graphs from KHR_interactivity */
        this.graphController = new GraphController();

        /** callback for selection: (selectionInfo : {
         * node,
         * position,
         * rayOrigin,
         * controller }) => {} */
        this.selectionCallback = undefined;

        /** callback for hovering: (hoverInfo : { node, controller }) => {} */
        this.hoverCallback = undefined;

        /** callback run each frame once animations, interactivity and physics have
         * updated the scene, right before it is drawn: (state) => {}. Node world
         * transforms are current here, so e.g. a camera can be moved with a node
         * without trailing it by a frame. */
        this.beforeDrawCallback = undefined;

        /** If the renderer should compute selection information in the next frame. Is automatically reset after the frame is rendered */
        this.triggerSelection = false;
        /** If the renderer should compute hover information in the next frame. */
        this.enableHover = false;

        /* Array of screen positions for selection. Currently only one is supported. */
        this.selectionPositions = [{ x: undefined, y: undefined }];

        /* Array of screen positions for hovering. Currently only one is supported. */
        this.hoverPositions = [{ x: undefined, y: undefined }];

        /* the physics controller allows selecting and controlling different physics engines */
        this.physicsController = new PhysicsController();
        /** Indicates whether the view needs to be redrawn, currently used to indicate new sorting orders for gaussian splatting */
        this.needsRedraw = false;

        /** parameters used to configure the rendering */
        this.renderingParameters = {
            /** morphing between vertices */
            morphing: true,
            /** skin / skeleton */
            skinning: true,
            /** overlay the triangle edges of all meshes as black lines (wireframe), requires WEBGL_polygon_mode */
            wireframe: false,
            /** draw debug gizmos for the scene's lights */
            lightGizmos: false,
            /** draw debug gizmos for the scene's cameras */
            cameraGizmos: false,
            /** draw debug gizmos for skeletal joints */
            jointGizmos: false,
            /** draw debug gizmos for mesh bounds */
            aabbGizmos: false,

            /** enabled extensions */
            enabledExtensions: {
                /** KHR_materials_clearcoat adds a clear coat layer on top of the glTF base material */
                KHR_materials_clearcoat: true,
                /** KHR_materials_sheen adds a sheen layer on top of the glTF base material */
                KHR_materials_sheen: true,
                /** KHR_materials_transmission adds physical-based transparency */
                KHR_materials_transmission: true,
                /** KHR_materials_volume adds support for volumetric materials. Used together with KHR_materials_transmission and KHR_materials_diffuse_transmission */
                KHR_materials_volume: true,
                /** KHR_materials_scatter defines scattering properties for both thin-walled and volumetric materials. Used together with KHR_materials_transmission and optionally KHR_materials_volume */
                KHR_materials_scatter: true,
                /** KHR_materials_ior makes the index of refraction configurable */
                KHR_materials_ior: true,
                /** KHR_materials_specular allows configuring specular color (f0 color) and amount of specular reflection */
                KHR_materials_specular: true,
                /** KHR_materials_iridescence adds a thin-film iridescence effect */
                KHR_materials_iridescence: true,
                /** KHR_materials_diffuse_transmission allows light to pass diffusely through the material */
                KHR_materials_diffuse_transmission: true,
                /** KHR_materials_anisotropy defines microfacet grooves in the surface, stretching the specular reflection on the surface */
                KHR_materials_anisotropy: true,
                /** KHR_materials_dispersion defines configuring the strength of the angular separation of colors (chromatic abberation) */
                KHR_materials_dispersion: true,
                /** KHR_materials_emissive_strength enables emissive factors larger than 1.0 */
                KHR_materials_emissive_strength: true,
                /** KHR_materials_retroreflection adds a retroreflective response to the metallic and dielectric BRDFs */
                KHR_materials_retroreflection: true,
                /** KHR_interactivity enables execution of a behavior graph */
                KHR_interactivity: true,
                /** KHR_node_hoverability enables hovering over nodes */
                KHR_node_hoverability: true,
                /** KHR_node_selectability enables selecting nodes */
                KHR_node_selectability: true,
                /** KHR_node_visibility enables controlling the visibility of nodes */
                KHR_node_visibility: true,
                /** KHR_gaussian_splatting */
                KHR_gaussian_splatting: true
            },
            /** clear color expressed as list of floats in the range [0, 1] */
            clearColor: [0.22, 0.25, 0.29, 1],
            /** exposure factor */
            exposure: 1.0,
            /** KHR_lights_punctual */
            usePunctual: true,
            /** image based lighting */
            useIBL: true,
            /** image based lighting intensity */
            iblIntensity: 1.0,
            /** render the environment map in the background */
            renderEnvironmentMap: true,
            /** apply blur to the background environment map */
            blurEnvironmentMap: true,
            /** illuminate with a uniform color instead of the environment map */
            useUniformEnvironment: false,
            /** the uniform color used when useUniformEnvironment is set */
            uniformEnvironmentColor: [1, 1, 1],
            /** which tonemap to use, use KHR_PBR_NEUTRAL for best color reproduction */
            toneMap: GltfState.ToneMaps.KHR_PBR_NEUTRAL,
            /** render some debug output channes, such as for example the normals */
            debugOutput: GltfState.DebugOutput.NONE,
            /**
             * By default the front face of the environment is +Z (90)
             * Front faces:
             * +X = 0
             * +Z = 90
             * -X = 180
             * -Z = 270
             */
            environmentRotation: 90.0,
            /** If this is set to true, directional lights will be generated if IBL is disabled */
            useDirectionalLightsWithDisabledIBL: false,
            /** MSAA used for cases which are not handled by the browser (e.g. Transmission)*/
            internalMSAA: 4,
            /** Use RGBA16F floating-point main framebuffer instead of RGBA8 */
            floatingPointFramebuffer: true,
            /** skip nodes whose glTF 2.1 bounding volume is outside the view */
            cullByBoundingVolume: true,

            /** debug visualization of glTF 2.1 shapes and bounding volumes */
            debugShapes: {
                /** draw node bounding volumes, see {@link GltfState.BoundingVolumeMode} */
                boundingVolumes: GltfState.BoundingVolumeMode.NONE,
                /** draw every entry of the shapes array at the nodes referencing it */
                allShapes: false,
                /** how shapes are drawn, see {@link GltfState.DebugShapeStyle} */
                style: GltfState.DebugShapeStyle.WIREFRAME,
                /** how shapes are coloured, see {@link GltfState.DebugShapeColor} */
                colorMode: GltfState.DebugShapeColor.UNIFORM,
                /** when false, shapes are drawn through geometry (x-ray) */
                depthTest: true,
                /** flag bounding volumes that fail to enclose their node's geometry */
                highlightNonEnclosing: true
            },

            /**
             * cuboid of six clipping planes that cuts the model open for inspection.
             * Requires WEBGL_clip_cull_distance, which is not available on all
             * browsers/platforms; setting enabled to true has no effect where it
             * is unsupported.
             */
            clipping: {
                /** discard everything outside the cuboid. Requires WEBGL_clip_cull_distance */
                enabled: false,
                /** space the cuboid is aligned to @see GltfState.ClippingOrientations */
                orientation: GltfState.ClippingOrientations.AXIS_ALIGNED,
                /** per axis lower bound of the kept region, as a fraction of the scene extents in [0, 1] */
                min: [0.0, 0.0, 0.0],
                /** per axis upper bound of the kept region, as a fraction of the scene extents in [0, 1] */
                max: [1.0, 1.0, 1.0]
            }
        };

        // retain a reference to the view with which the state was created, so that it can be validated
        this._view = view;
    }
}

/**
 * ToneMaps enum for the different tonemappings that are supported
 * by gltf sample viewer
 */
GltfState.ToneMaps = {
    /** Khronos PBR neutral tone mapping, see https://github.com/KhronosGroup/ToneMapping, https://modelviewer.dev/examples/tone-mapping */
    KHR_PBR_NEUTRAL: "Khronos PBR Neutral",
    /** ACES sRGB RRT+ODT implementation for 3D Commerce based on Stephen Hill's implementation with a exposure factor of 1.0 / 0.6 */
    ACES_HILL_EXPOSURE_BOOST: "ACES Filmic Tone Mapping (Hill - Exposure Boost)",
    /** fast implementation of the ACES sRGB RRT+ODT based on Krzysztof Narkowicz' implementation*/
    ACES_NARKOWICZ: "ACES Filmic Tone Mapping (Narkowicz)",
    /** more accurate implementation of the ACES sRGB RRT+ODT based on Stephen Hill's implementation*/
    ACES_HILL: "ACES Filmic Tone Mapping (Hill)",
    /** Linear mapping, clamped at 1.0 per channel */
    NONE: "None (Linear mapping, clamped at 1.0)"
};

/**
 * Which node bounding volumes the shape debug pass draws
 */
GltfState.BoundingVolumeMode = {
    /** bounding volumes are not drawn */
    NONE: "None",
    /** draw the bounding volume of every node in the scene */
    ALL: "All"
};

/**
 * How the shape debug pass draws a shape
 */
GltfState.DebugShapeStyle = {
    /** edges only */
    WIREFRAME: "Wireframe",
    /** translucent solid surfaces */
    SOLID: "Translucent",
    /** translucent solid surfaces with their edges on top */
    BOTH: "Both"
};

/**
 * How the shape debug pass colours a shape
 */
GltfState.DebugShapeColor = {
    /** one colour for everything */
    UNIFORM: "Uniform",
    /** by depth in the node hierarchy, which makes a bounding volume hierarchy legible */
    DEPTH: "Hierarchy Depth",
    /** by shape type */
    TYPE: "Shape Type"
};

/**
 * ClippingOrientations enum for the space the clipping cuboid is aligned to
 */
GltfState.ClippingOrientations = {
    /** the cuboid is aligned to the world axes */
    AXIS_ALIGNED: "Axis Aligned",
    /** the cuboid is aligned to the camera, so it cuts towards the viewer */
    VIEW_ALIGNED: "View Aligned"
};

/**
 * DebugOutput enum for selecting debug output channels
 * such as "NORMAL"
 */
GltfState.DebugOutput = {
    /** standard rendering - debug output is disabled */
    NONE: "None",

    /** generic debug outputs */
    generic: {
        // Texture coordinate channels are not listed here. They depend on the asset, so
        // they come from textureCoordinateDebugOutputs instead.
        /** output the normal texture value */
        NORMAL: "Normal",
        /** output the alpha value */
        ALPHA: "Alpha",
        /** output the occlusion value */
        OCCLUSION: "Occlusion",
        /** output the emissive value */
        EMISSIVE: "Emissive"
    },

    /** the geometric and shading normal/tangent frame */
    shading: {
        /** output the normal from the TBN*/
        GEOMETRYNORMAL: "Geometry Normal",
        /** output the tangent from the TBN*/
        TANGENT: "Geometry Tangent",
        /** output the bitangent from the TBN */
        BITANGENT: "Geometry Bitangent",
        /** output the tangent w from the TBN (black corresponds to -1; white to 1*/
        TANGENTW: "Geometry Tangent W",
        /** output the world space normals (i.e. with TBN applied) */
        WORLDSPACENORMAL: "Shading Normal"
    },

    /** metallic roughness */
    mr: {
        /** output the base color value */
        BASECOLOR: "Base Color",
        /** output the metallic value from pbr metallic roughness */
        METALLIC: "Metallic",
        /** output the roughness value from pbr metallic roughness */
        ROUGHNESS: "Roughness"
    },

    /** KHR_materials_clearcoat */
    clearcoat: {
        /** output the clearcoat strength */
        CLEARCOAT_FACTOR: "Clearcoat Strength",
        /** output the clearcoat roughness */
        CLEARCOAT_ROUGHNESS: "Clearcoat Roughness",
        /** output the clearcoat normal */
        CLEARCOAT_NORMAL: "Clearcoat Normal"
    },

    /** KHR_materials_sheen */
    sheen: {
        /** output the sheen color*/
        SHEEN_COLOR: "Sheen Color",
        /** output the sheen roughness*/
        SHEEN_ROUGHNESS: "Sheen Roughness"
    },

    /** KHR_materials_specular */
    specular: {
        /** output the specular strength*/
        SPECULAR_FACTOR: "Specular Strength",
        /** output the specular color*/
        SPECULAR_COLOR: "Specular Color"
    },

    /** KHR_materials_transmission */
    transmission: {
        /** output the transmission strength*/
        TRANSMISSION_FACTOR: "Transmission Strength"
    },

    /** KHR_materials_volume */
    volume: {
        /** output the volume thickness */
        VOLUME_THICKNESS: "Thickness",
        /** output the attenuation distance */
        VOLUME_ATTENUATION_DISTANCE: "Attenuation Distance",
        /** output the attenuation color */
        VOLUME_ATTENUATION_COLOR: "Attenuation Color"
    },

    /** KHR_materials_ior */
    ior: {
        /** output the index of refraction */
        IOR: "IOR"
    },

    /** KHR_materials_dispersion */
    dispersion: {
        /** output the dispersion strength */
        DISPERSION: "Dispersion"
    },

    /** KHR_materials_diffuse_tranmission */
    diffuseTransmission: {
        /** output the diffuse tranmission strength */
        DIFFUSE_TRANSMISSION_FACTOR: "Diffuse Transmission Strength",
        /** output the diffuse tranmission color factor */
        DIFFUSE_TRANSMISSION_COLOR_FACTOR: "Diffuse Transmission Color"
    },

    /** KHR_materials_iridescence */
    iridescence: {
        /** output the iridescence strength*/
        IRIDESCENCE_FACTOR: "Iridescence Strength",
        /** output the iridescence thickness*/
        IRIDESCENCE_THICKNESS: "Iridescence Thickness",
        /** output the iridescence index of refraction */
        IRIDESCENCE_IOR: "Iridescence IOR"
    },

    /** KHR_materials_retroreflection */
    retroreflection: {
        /** output the retroreflection strength*/
        RETROREFLECTION_FACTOR: "Retroreflection Strength"
    },

    /** KHR_materials_anisotropy */
    anisotropy: {
        /** output the anisotropy strength */
        ANISOTROPIC_STRENGTH: "Anisotropy Strength",
        /** output the final direction as defined by the anisotropyTexture and rotation */
        ANISOTROPIC_DIRECTION: "Anisotropy Direction"
    },

    scatter: {
        /** output the multi-scatter color */
        MULTI_SCATTER_COLOR: "Multi-Scatter Color",
        /** output the scatter strength (factor times strength texture) */
        SCATTER_STRENGTH: "Scatter Strength",
        /** output the scatter anisotropy */
        SCATTER_ANISOTROPY: "Scatter Anisotropy"
    },

    /** KHR_materials_emissive_strength */
    emissiveStrength: {
        /** output the emissive strength */
        EMISSIVE_STRENGTH: "Emissive Strength"
    },

    gaussianSplatting: {
        /** output the spherical harmonics degree 0 */
        SH_DEGREE_0: "Spherical Harmonics Degree 0",
        /** output the spherical harmonics degree 0-1 */
        SH_DEGREE_1: "Spherical Harmonics Degree 1",
        /** output the spherical harmonics degree 0-2 */
        SH_DEGREE_2: "Spherical Harmonics Degree 2",
        /** output the spherical harmonics degree 0-3 */
        SH_DEGREE_3: "Spherical Harmonics Degree 3"
    },

    /** miscellaneous debug outputs */
    misc: {
        /** color each node with its picking color (used by the picking pass) */
        PICKING_COLOR: "Node ID"
    }
};

// Texture coordinate channels depend on the asset, so they are built from the loaded
// document rather than listed in DebugOutput. See texcoord_debug_channels.js.
GltfState.textureCoordinateDebugOutput = textureCoordinateDebugOutput;
GltfState.textureCoordinateDebugOutputs = textureCoordinateDebugOutputs;
GltfState.textureCoordinateDebugSetIndex = textureCoordinateDebugSetIndex;

export { GltfState };
