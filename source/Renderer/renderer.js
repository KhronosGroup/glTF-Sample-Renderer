import { mat4, mat3, vec3, quat, vec4 } from "gl-matrix";
import { ShaderCache } from "./shader_cache.js";
import { GltfState } from "../GltfState/gltf_state.js";
import { gltfWebGl, GL } from "./webgl.js";
import { EnvironmentRenderer } from "./environment_renderer.js";

import pbrShader from "./shaders/pbr.frag";
import pickingShader from "./shaders/picking.frag";
import pickingVertShader from "./shaders/picking.vert";
import brdfShader from "./shaders/brdf.glsl";
import iridescenceShader from "./shaders/iridescence.glsl";
import materialInfoShader from "./shaders/material_info.glsl";
import iblShader from "./shaders/ibl.glsl";
import punctualShader from "./shaders/punctual.glsl";
import primitiveShader from "./shaders/primitive.vert";
import texturesShader from "./shaders/textures.glsl";
import tonemappingShader from "./shaders/tonemapping.glsl";
import shaderFunctions from "./shaders/functions.glsl";
import animationShader from "./shaders/animation.glsl";
import cubemapVertShader from "./shaders/cubemap.vert";
import cubemapFragShader from "./shaders/cubemap.frag";
import debugShapeVertShader from "./shaders/debug_shape.vert";
import debugShapeFragShader from "./shaders/debug_shape.frag";
import scatterShader from "./shaders/scatter.frag";
import transmissionBackfaceShader from "./shaders/transmission_backface.frag";
import simpleFragShader from "./shaders/simple.frag";
import wireframeFragShader from "./shaders/wireframe.frag";
import specularGlossinesShader from "./shaders/specular_glossiness.frag";
import splatVertexShader from "./shaders/splat.vert";
import splatFragmentShader from "./shaders/splat.frag";
import fullscreenVertShader from "./shaders/fullscreen.vert";
import tonemapMainFragShader from "./shaders/tonemap_main.frag";
import splatCompositeFragShader from "./shaders/splat_composite.frag";
import { gltfLight } from "../gltf/light.js";
import { jsToGl } from "../gltf/utils.js";
import { gltfMaterial } from "../gltf/material.js";
import { cullNodes } from "./culling.js";
import { gltfPrimitive } from "../gltf/primitive.js";
import { MAX_TEXCOORD_SLOTS } from "../gltf/attribute_limits.js";
import {
    boundsContain,
    boundsCorners,
    shapeColor,
    shapeGeometry,
    shapeGeometryKey,
    transformedBounds,
    WARNING_COLOR
} from "./debug_geometry.js";
import { getSceneExtents } from "../gltf/gltf_utils.js";
import {
    appendBoxLines,
    createCameraGizmoLines,
    createJointMarkerLines,
    createLightGizmoLines
} from "./gizmo_geometry.js";

const CLIPPING_PLANE_COUNT = 6;

const WORLD_AXES = [
    vec3.fromValues(1.0, 0.0, 0.0),
    vec3.fromValues(0.0, 1.0, 0.0),
    vec3.fromValues(0.0, 0.0, 1.0)
];

// Colors used for the debug gizmos.
const GIZMO_CAMERA_COLOR = vec4.fromValues(0.35, 0.7, 1.0, 1.0);
const GIZMO_JOINT_COLOR = vec4.fromValues(0.3, 0.9, 0.3, 1.0);
const GIZMO_AABB_COLOR = vec4.fromValues(1.0, 0.85, 0.2, 1.0);

/** Range the given box covers when projected onto an arbitrary (unit) axis. */
function extentsAlongAxis(min, max, axis) {
    let lower = Number.POSITIVE_INFINITY;
    let upper = Number.NEGATIVE_INFINITY;
    for (let corner = 0; corner < 8; ++corner) {
        const distance =
            (corner & 1 ? max[0] : min[0]) * axis[0] +
            (corner & 2 ? max[1] : min[1]) * axis[1] +
            (corner & 4 ? max[2] : min[2]) * axis[2];
        lower = Math.min(lower, distance);
        upper = Math.max(upper, distance);
    }
    return [lower, upper];
}

// Pulls the wireframe towards the viewer to avoid z-fighting with the shaded surface.
// Applied as a clip-space depth bias in the shader (see primitive.vert) rather than with
// polygon offset, which is unavailable for line primitives in WebGL2 and unreliable on
// some drivers.
const WIREFRAME_DEPTH_BIAS = 0.000004;
// How far the shaded surface is blended towards white so the black lines stand out.
const WIREFRAME_SURFACE_BRIGHTEN = 0.4;
// Pulls debug shape surfaces towards the viewer so they overlay the geometry they describe
// instead of z-fighting with it. Applied as a clip-space depth bias in the shader rather
// than with polygon offset, which is unreliable for line primitives on some drivers.
const SHAPE_FILL_DEPTH_BIAS = 0.000002;
// The wireframe edges are pulled a little further forward still, so they stay in front of
// the translucent fill rather than z-fighting with it.
const SHAPE_LINE_DEPTH_BIAS = 0.000005;

class gltfRenderer {
    constructor(context) {
        this.shader = undefined; // current shader

        this.currentWidth = 0;
        this.currentHeight = 0;

        this.webGl = new gltfWebGl(context);
        this.initialized = false;
        this.samples = 4;

        // Selection and hover picks being read back from the GPU (see startPixelRead).
        this.pendingSelection = undefined;
        this.pendingHover = undefined;

        // create render target for non transmission materials
        this.opaqueRenderTexture = 0;
        this.opaqueFramebuffer = 0;
        this.opaqueDepthTexture = 0;
        this.pickingIDTexture = 0;
        this.pickingPositionTexture = 0;
        this.pickingDepthTexture = 0;
        this.hoverIDTexture = 0;
        this.hoverDepthTexture = 0;
        this.opaqueFramebufferWidth = 1024;
        this.opaqueFramebufferHeight = 1024;

        // create render target for subsurface scattering
        this.scatterFrontTexture = 0;
        this.scatterDepthTexture = 0;

        const shaderSources = new Map();
        shaderSources.set("primitive.vert", primitiveShader);
        shaderSources.set("pbr.frag", pbrShader);
        shaderSources.set("picking.frag", pickingShader);
        shaderSources.set("picking.vert", pickingVertShader);
        shaderSources.set("material_info.glsl", materialInfoShader);
        shaderSources.set("brdf.glsl", brdfShader);
        shaderSources.set("iridescence.glsl", iridescenceShader);
        shaderSources.set("ibl.glsl", iblShader);
        shaderSources.set("punctual.glsl", punctualShader);
        shaderSources.set("tonemapping.glsl", tonemappingShader);
        shaderSources.set("textures.glsl", texturesShader);
        shaderSources.set("functions.glsl", shaderFunctions);
        shaderSources.set("animation.glsl", animationShader);
        shaderSources.set("scatter.frag", scatterShader);
        shaderSources.set("transmission_backface.frag", transmissionBackfaceShader);
        shaderSources.set("cubemap.vert", cubemapVertShader);
        shaderSources.set("cubemap.frag", cubemapFragShader);
        shaderSources.set("debug_shape.vert", debugShapeVertShader);
        shaderSources.set("debug_shape.frag", debugShapeFragShader);
        shaderSources.set("specular_glossiness.frag", specularGlossinesShader);
        shaderSources.set("simple.frag", simpleFragShader);
        shaderSources.set("wireframe.frag", wireframeFragShader);
        shaderSources.set("splat.vert", splatVertexShader);
        shaderSources.set("splat.frag", splatFragmentShader);
        shaderSources.set("fullscreen.vert", fullscreenVertShader);
        shaderSources.set("tonemap_main.frag", tonemapMainFragShader);
        shaderSources.set("splat_composite.frag", splatCompositeFragShader);

        this.shaderCache = new ShaderCache(shaderSources, this.webGl);

        this.webGl.loadWebGlExtensions();

        this.visibleLights = [];

        this.viewMatrix = mat4.create();
        this.projMatrix = mat4.create();
        this.viewProjectionMatrix = mat4.create();

        this.currentCameraPosition = vec3.create();

        this.lightKey = new gltfLight();
        this.lightFill = new gltfLight();
        this.lightFill.intensity = 0.5;
        const quatKey = quat.fromValues(-0.3535534, -0.353553385, -0.146446586, 0.8535534);
        const quatFill = quat.fromValues(-0.8535534, 0.146446645, -0.353553325, -0.353553444);
        this.lightKey.direction = vec3.create();
        this.lightFill.direction = vec3.create();
        vec3.transformQuat(this.lightKey.direction, [0, 0, -1], quatKey);
        vec3.transformQuat(this.lightFill.direction, [0, 0, -1], quatFill);

        this.maxVertAttributes = undefined;
        this.instanceBuffer = undefined;

        // Plane equations of the clipping cuboid, or undefined while clipping is off.
        this.clippingPlanes = undefined;
        this.clippingExtents = undefined;
        this.clipDistancesEnabled = false;

        this.splatVBO = undefined;
        this.currentSortBuffer = undefined;

        this.mainTexture = undefined;
        this.mainTextureHDR = undefined;
        this.mainDepthTexture = undefined;
        this.mainTonemapTexture = undefined;
        this.mainFramebuffer = undefined;

        this.framebufferFormat = undefined;
        this.framebufferType = undefined;

        // Tracks last value of state.renderingParameters.floatingPointFramebuffer so we
        // only re-attach when the setting actually changes.
        this._floatingPointFramebuffer = undefined;

        // Splat isolation framebuffer: same colour format as mainFramebuffer,
        // shares mainDepthTexture for depth-test (no depth writes).
        this.splatColorTexture = undefined;
        this.splatColorTextureHDR = undefined;
        this.splatFramebuffer = undefined;

        // VBO reused by the light and camera debug gizmos.
        this.debugGizmoBuffer = undefined;
    }

    /////////////////////////////////////////////////////////////////////
    // Render glTF scene graph
    /////////////////////////////////////////////////////////////////////

    // app state
    // prettier-ignore
    init(state)
    {
        const context = this.webGl.context;
        const maxSamples = context.getParameter(context.MAX_SAMPLES);
        const samples = state.internalMSAA < maxSamples ? state.internalMSAA : maxSamples;
        if (!this.initialized){

            context.pixelStorei(GL.UNPACK_COLORSPACE_CONVERSION_WEBGL, GL.NONE);
            context.enable(GL.DEPTH_TEST);
            context.depthFunc(GL.LEQUAL);
            context.colorMask(true, true, true, true);
            context.clearDepth(1.0);

            this.opaqueRenderTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.opaqueRenderTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR_MIPMAP_LINEAR);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight, 0, context.RGBA, context.UNSIGNED_BYTE, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.opaqueDepthTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.opaqueDepthTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D( context.TEXTURE_2D, 0, context.DEPTH_COMPONENT24, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight, 0, context.DEPTH_COMPONENT, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.scatterDepthTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.scatterDepthTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D( context.TEXTURE_2D, 0, context.DEPTH_COMPONENT24, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight, 0, context.DEPTH_COMPONENT, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.scatterInternalFormat = context.supports_EXT_color_buffer_half_float ? context.RGBA16F : context.RGBA;
            this.scatterType = context.supports_EXT_color_buffer_half_float ? context.HALF_FLOAT : context.UNSIGNED_BYTE;
            
            this.scatterFrontTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.scatterFrontTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texImage2D(context.TEXTURE_2D, 0, this.scatterInternalFormat, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight, 0, context.RGBA, this.scatterType, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.scatterFramebuffer = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.scatterFramebuffer);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, this.scatterFrontTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT, context.TEXTURE_2D, this.scatterDepthTexture, 0);
            context.drawBuffers([context.COLOR_ATTACHMENT0]);

            // Colors of the nearest back face of each transmissive volume, sampled by the
            // front faces to tint light again where it leaves the volume. Same size and
            // projection as the transmission framebuffer.
            const createBackfaceTexture = () => {
                const texture = context.createTexture();
                context.bindTexture(context.TEXTURE_2D, texture);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.LINEAR);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
                context.texImage2D(context.TEXTURE_2D, 0, context.RGBA8, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight, 0, context.RGBA, context.UNSIGNED_BYTE, null);
                context.bindTexture(context.TEXTURE_2D, null);
                return texture;
            };
            this.backfaceBaseColorTexture = createBackfaceTexture();
            this.backfaceDiffuseTransmissionTexture = createBackfaceTexture();
            this.backfaceDepthRenderBuffer = context.createRenderbuffer();
            context.bindRenderbuffer(context.RENDERBUFFER, this.backfaceDepthRenderBuffer);
            context.renderbufferStorage(context.RENDERBUFFER, context.DEPTH_COMPONENT16, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight);
            context.bindRenderbuffer(context.RENDERBUFFER, null);

            this.backfaceFramebuffer = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.backfaceFramebuffer);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, this.backfaceBaseColorTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT1, context.TEXTURE_2D, this.backfaceDiffuseTransmissionTexture, 0);
            context.framebufferRenderbuffer(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT, context.RENDERBUFFER, this.backfaceDepthRenderBuffer);
            context.drawBuffers([context.COLOR_ATTACHMENT0, context.COLOR_ATTACHMENT1]);
            context.bindFramebuffer(context.FRAMEBUFFER, null);

            this.pickingIDTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.pickingIDTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D(context.TEXTURE_2D, 0, context.R32UI, 1, 1, 0, context.RED_INTEGER, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.pickingPositionTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.pickingPositionTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D(context.TEXTURE_2D, 0, context.R32UI, 1, 1, 0, context.RED_INTEGER, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.pickingDepthTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.pickingDepthTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D( context.TEXTURE_2D, 0, context.DEPTH_COMPONENT24, 1, 1, 0, context.DEPTH_COMPONENT, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.hoverIDTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.hoverIDTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D(context.TEXTURE_2D, 0, context.R32UI, 1, 1, 0, context.RED_INTEGER, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.hoverDepthTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.hoverDepthTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texImage2D( context.TEXTURE_2D, 0, context.DEPTH_COMPONENT24, 1, 1, 0, context.DEPTH_COMPONENT, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.colorRenderBuffer = context.createRenderbuffer();
            context.bindRenderbuffer(context.RENDERBUFFER, this.colorRenderBuffer);
            context.renderbufferStorageMultisample( context.RENDERBUFFER, samples, context.RGBA8,  this.opaqueFramebufferWidth, this.opaqueFramebufferHeight);

            this.depthRenderBuffer = context.createRenderbuffer();
            context.bindRenderbuffer(context.RENDERBUFFER, this.depthRenderBuffer);
            context.renderbufferStorageMultisample( context.RENDERBUFFER,
                samples,
                context.DEPTH_COMPONENT24, 
                this.opaqueFramebufferWidth,
                this.opaqueFramebufferHeight);
            
            this.pickingFramebuffer = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.pickingFramebuffer);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, this.pickingIDTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT, context.TEXTURE_2D, this.pickingDepthTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT1, context.TEXTURE_2D, this.pickingPositionTexture, 0);
            context.drawBuffers([context.COLOR_ATTACHMENT0, context.COLOR_ATTACHMENT1]);

            this.hoverFramebuffer = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.hoverFramebuffer);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, this.hoverIDTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT, context.TEXTURE_2D, this.hoverDepthTexture, 0);

            this.samples = samples;

            this.opaqueFramebufferMSAA = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.opaqueFramebufferMSAA);
            context.framebufferRenderbuffer(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.RENDERBUFFER, this.colorRenderBuffer);
            context.framebufferRenderbuffer(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT, context.RENDERBUFFER, this.depthRenderBuffer);


            this.opaqueFramebuffer = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.opaqueFramebuffer);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, this.opaqueRenderTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT, context.TEXTURE_2D, this.opaqueDepthTexture, 0);
            context.viewport(0, 0, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight);
            context.bindFramebuffer(context.FRAMEBUFFER, null);

            const quatVertices = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
            this.splatVBO = context.createBuffer();
            context.bindBuffer(context.ARRAY_BUFFER, this.splatVBO);
            context.bufferData(context.ARRAY_BUFFER, quatVertices, context.STATIC_DRAW);
            context.bindBuffer(context.ARRAY_BUFFER, null);

            this.currentSortBuffer = context.createBuffer();

            this.framebufferFormat = context.supports_EXT_color_buffer_half_float
                ? context.RGBA16F : context.RGBA;
            this.framebufferType = context.supports_EXT_color_buffer_half_float
                ? context.HALF_FLOAT : context.UNSIGNED_BYTE;

            const hdrW = Math.max(this.currentWidth,  1);
            const hdrH = Math.max(this.currentHeight, 1);

            // Main color texture
            this.mainTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.mainTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texImage2D(context.TEXTURE_2D, 0, context.RGBA,
                hdrW, hdrH, 0, context.RGBA, context.UNSIGNED_BYTE, null);
            context.bindTexture(context.TEXTURE_2D, null);

            if (context.supports_EXT_color_buffer_half_float) {
                this.mainTextureHDR = context.createTexture();
                context.bindTexture(context.TEXTURE_2D, this.mainTextureHDR);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
                context.texImage2D(context.TEXTURE_2D, 0, context.RGBA16F,
                    hdrW, hdrH, 0, context.RGBA, context.HALF_FLOAT, null);
                context.bindTexture(context.TEXTURE_2D, null);
            }

            // Main depth texture
            this.mainDepthTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.mainDepthTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texImage2D(context.TEXTURE_2D, 0, context.DEPTH_COMPONENT24,
                hdrW, hdrH, 0, context.DEPTH_COMPONENT, context.UNSIGNED_INT, null);
            context.bindTexture(context.TEXTURE_2D, null);

            this.mainFramebuffer = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.mainFramebuffer);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0,
                context.TEXTURE_2D, this.mainTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT,
                context.TEXTURE_2D, this.mainDepthTexture, 0);

            // Tonemap flag texture: R8UI, one flag per pixel.
            // 0 = linear only, 1 = sRGB gamma only, 2 = tonemap + sRGB.
            this.mainTonemapTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.mainTonemapTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texImage2D(context.TEXTURE_2D, 0, context.R8UI,
                hdrW, hdrH, 0, context.RED_INTEGER, context.UNSIGNED_BYTE, null);
            context.bindTexture(context.TEXTURE_2D, null);

            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT1,
                context.TEXTURE_2D, this.mainTonemapTexture, 0);
            context.drawBuffers([context.COLOR_ATTACHMENT0, context.COLOR_ATTACHMENT1]);
            context.bindFramebuffer(context.FRAMEBUFFER, null);

            this.splatColorTexture = context.createTexture();
            context.bindTexture(context.TEXTURE_2D, this.splatColorTexture);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
            context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
            context.texImage2D(context.TEXTURE_2D, 0, context.RGBA,
                hdrW, hdrH, 0, context.RGBA, context.UNSIGNED_BYTE, null);
            context.bindTexture(context.TEXTURE_2D, null);

            if (context.supports_EXT_color_buffer_half_float) {
                this.splatColorTextureHDR = context.createTexture();
                context.bindTexture(context.TEXTURE_2D, this.splatColorTextureHDR);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.NEAREST);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.NEAREST);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
                context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
                context.texImage2D(context.TEXTURE_2D, 0, context.RGBA16F,
                    hdrW, hdrH, 0, context.RGBA, context.HALF_FLOAT, null);
                context.bindTexture(context.TEXTURE_2D, null);
            }

            // Initially attach the LDR colour texture; re-attached together with
            // mainFramebuffer when _floatingPointFramebuffer is resolved.
            this.splatFramebuffer = context.createFramebuffer();
            context.bindFramebuffer(context.FRAMEBUFFER, this.splatFramebuffer);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0,
                context.TEXTURE_2D, this.splatColorTexture, 0);
            context.framebufferTexture2D(context.FRAMEBUFFER, context.DEPTH_ATTACHMENT,
                context.TEXTURE_2D, this.mainDepthTexture, 0);
            context.drawBuffers([context.COLOR_ATTACHMENT0]);
            context.bindFramebuffer(context.FRAMEBUFFER, null);

            this.maxVertAttributes = context.getParameter(context.MAX_VERTEX_ATTRIBS);

            // Every texture coordinate set costs a vertex attribute and a varying, and
            // the rest of the pipeline needs its share of both. Ask for the configured
            // budget but take what the hardware affords, never dropping below the two
            // sets glTF 2.0 assets rely on.
            const RESERVED_VARYINGS = 8;
            const RESERVED_ATTRIBUTES = 8;
            const affordable = Math.min(
                context.getParameter(context.MAX_VARYING_VECTORS) - RESERVED_VARYINGS,
                this.maxVertAttributes - RESERVED_ATTRIBUTES
            );
            gltfPrimitive.maxTexCoordSlots = Math.max(
                2,
                Math.min(MAX_TEXCOORD_SLOTS, affordable)
            );
            if (gltfPrimitive.maxTexCoordSlots < MAX_TEXCOORD_SLOTS) {
                console.warn(
                    `This GPU affords ${gltfPrimitive.maxTexCoordSlots} texture coordinate ` +
                        `sets rather than the ${MAX_TEXCOORD_SLOTS} configured`
                );
            }

            this.initialized = true;

            this.environmentRenderer = new EnvironmentRenderer(this.webGl);
        }
        else {
            if (this.samples != samples)
            {
                this.samples = samples;
                context.bindRenderbuffer(context.RENDERBUFFER, this.colorRenderBuffer);
                context.renderbufferStorageMultisample( context.RENDERBUFFER,
                    samples,
                    context.RGBA8, 
                    this.opaqueFramebufferWidth,
                    this.opaqueFramebufferHeight);
                
                context.bindRenderbuffer(context.RENDERBUFFER, this.depthRenderBuffer);
                context.renderbufferStorageMultisample( context.RENDERBUFFER,
                    samples,
                    context.DEPTH_COMPONENT16, 
                    this.opaqueFramebufferWidth,
                    this.opaqueFramebufferHeight);
            }
        }
    }

    resize(width, height) {
        if (this.currentWidth !== width || this.currentHeight !== height) {
            this.currentHeight = height;
            this.currentWidth = width;
            this.webGl.context.viewport(0, 0, width, height);
            if (this.initialized) {
                this.webGl.context.bindFramebuffer(
                    this.webGl.context.FRAMEBUFFER,
                    this.scatterFramebuffer
                );
                this.webGl.context.bindTexture(
                    this.webGl.context.TEXTURE_2D,
                    this.scatterFrontTexture
                );
                this.webGl.context.texImage2D(
                    this.webGl.context.TEXTURE_2D,
                    0,
                    this.scatterInternalFormat,
                    this.currentWidth,
                    this.currentHeight,
                    0,
                    this.webGl.context.RGBA,
                    this.scatterType,
                    null
                );
                this.webGl.context.bindTexture(
                    this.webGl.context.TEXTURE_2D,
                    this.scatterDepthTexture
                );
                this.webGl.context.texImage2D(
                    this.webGl.context.TEXTURE_2D,
                    0,
                    this.webGl.context.DEPTH_COMPONENT24,
                    this.currentWidth,
                    this.currentHeight,
                    0,
                    this.webGl.context.DEPTH_COMPONENT,
                    this.webGl.context.UNSIGNED_INT,
                    null
                );
                this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, null);
                this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, null);

                // Resize main color texture (always RGBA/UNSIGNED_BYTE).
                this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, this.mainTexture);
                this.webGl.context.texImage2D(
                    this.webGl.context.TEXTURE_2D,
                    0,
                    this.webGl.context.RGBA,
                    this.currentWidth,
                    this.currentHeight,
                    0,
                    this.webGl.context.RGBA,
                    this.webGl.context.UNSIGNED_BYTE,
                    null
                );

                // Resize HDR color texture (RGBA16F/HALF_FLOAT, only when available).
                if (this.mainTextureHDR) {
                    this.webGl.context.bindTexture(
                        this.webGl.context.TEXTURE_2D,
                        this.mainTextureHDR
                    );
                    this.webGl.context.texImage2D(
                        this.webGl.context.TEXTURE_2D,
                        0,
                        this.webGl.context.RGBA16F,
                        this.currentWidth,
                        this.currentHeight,
                        0,
                        this.webGl.context.RGBA,
                        this.webGl.context.HALF_FLOAT,
                        null
                    );
                }

                this.webGl.context.bindTexture(
                    this.webGl.context.TEXTURE_2D,
                    this.mainDepthTexture
                );
                this.webGl.context.texImage2D(
                    this.webGl.context.TEXTURE_2D,
                    0,
                    this.webGl.context.DEPTH_COMPONENT24,
                    this.currentWidth,
                    this.currentHeight,
                    0,
                    this.webGl.context.DEPTH_COMPONENT,
                    this.webGl.context.UNSIGNED_INT,
                    null
                );
                this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, null);

                // Resize tonemap flag texture (R8UI).
                this.webGl.context.bindTexture(
                    this.webGl.context.TEXTURE_2D,
                    this.mainTonemapTexture
                );
                this.webGl.context.texImage2D(
                    this.webGl.context.TEXTURE_2D,
                    0,
                    this.webGl.context.R8UI,
                    this.currentWidth,
                    this.currentHeight,
                    0,
                    this.webGl.context.RED_INTEGER,
                    this.webGl.context.UNSIGNED_BYTE,
                    null
                );
                this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, null);

                // Resize splat isolation colour textures.
                this.webGl.context.bindTexture(
                    this.webGl.context.TEXTURE_2D,
                    this.splatColorTexture
                );
                this.webGl.context.texImage2D(
                    this.webGl.context.TEXTURE_2D,
                    0,
                    this.webGl.context.RGBA,
                    this.currentWidth,
                    this.currentHeight,
                    0,
                    this.webGl.context.RGBA,
                    this.webGl.context.UNSIGNED_BYTE,
                    null
                );
                if (this.splatColorTextureHDR) {
                    this.webGl.context.bindTexture(
                        this.webGl.context.TEXTURE_2D,
                        this.splatColorTextureHDR
                    );
                    this.webGl.context.texImage2D(
                        this.webGl.context.TEXTURE_2D,
                        0,
                        this.webGl.context.RGBA16F,
                        this.currentWidth,
                        this.currentHeight,
                        0,
                        this.webGl.context.RGBA,
                        this.webGl.context.HALF_FLOAT,
                        null
                    );
                }
                this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, null);
            }
        }
    }

    // frame state
    clearFrame(clearColor) {
        // Ensure depth writes are enabled before clearing any depth buffers.
        // Transparent drawables leave depthMask(false); unlike the canvas whose depth is
        // auto-cleared by the browser, mainDepthTexture must be cleared explicitly and
        // clearBufferfv(DEPTH) is masked by depthMask.
        this.webGl.context.depthMask(true);
        // Convert clear color from sRGB to linear since we will always transfer to sRGB by default
        const linearClearColor = clearColor.map((c) => Math.pow(c, 2.2));
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, this.opaqueFramebuffer);
        this.webGl.context.clearColor(...linearClearColor);
        this.webGl.context.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
        this.webGl.context.bindFramebuffer(
            this.webGl.context.FRAMEBUFFER,
            this.opaqueFramebufferMSAA
        );
        this.webGl.context.clearColor(...linearClearColor);
        this.webGl.context.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, this.scatterFramebuffer);
        this.webGl.context.clearColor(0, 0, 0, 0);
        this.webGl.context.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
        // Main framebuffer: clear color (attachment 0) and depth separately,
        // then zero the tonemap flag attachment (attachment 1) via clearBufferuiv.
        if (this.mainFramebuffer) {
            const gl = this.webGl.context;
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.mainFramebuffer);
            // Clear color attachment 0 to the scene background colour.
            gl.clearBufferfv(gl.COLOR, 0, linearClearColor);
            // Clear tonemap flag attachment to 1 (linear to sRGB by default).
            gl.clearBufferuiv(gl.COLOR, 1, new Uint32Array([1, 1, 1, 1]));
            // Clear depth.
            gl.clearBufferfv(gl.DEPTH, 0, new Float32Array([1.0]));
        }
        // The default framebuffer only shows through in the letterbox bars (the
        // tonemap pass covers the whole viewport), so clear it black rather than
        // the background colour.
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, null);
        this.webGl.context.clearColor(0, 0, 0, 1);
        this.webGl.context.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, null);
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, this.pickingFramebuffer);
        this.webGl.context.clearBufferuiv(GL.COLOR, 0, new Uint32Array([0, 0, 0, 0]));
        this.webGl.context.clearBufferuiv(GL.COLOR, 1, new Uint32Array([0, 0, 0, 0]));
        this.webGl.context.clearBufferfv(GL.DEPTH, 0, new Float32Array([1.0]));
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, null);
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, this.hoverFramebuffer);
        this.webGl.context.clearBufferuiv(GL.COLOR, 0, new Uint32Array([0, 0, 0, 0]));
        this.webGl.context.clearBufferfv(GL.DEPTH, 0, new Float32Array([1.0]));
        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, null);
    }

    prepareScene(state, scene) {
        const newNodes = scene.gatherNodes(state.gltf, state.renderingParameters.enabledExtensions);

        // A tree of external assets has one document per instance, and an index only
        // resolves against the document that owns the node holding it.
        const documentOf = (node) => node.ownerDocument ?? state.gltf;
        const materialOf = ({ node, primitive }) => documentOf(node).materials[primitive.material];
        const primitivesOf = (node) =>
            documentOf(node).meshes[node.mesh].primitives.map((primitive, index) => {
                return { node: node, primitive: primitive, primitiveIndex: index };
            });

        this.selectionDrawables = newNodes.selectableNodes
            .filter((node) => node.mesh !== undefined)
            .reduce((accumulator, node) => accumulator.concat(primitivesOf(node)), []);
        this.hoverDrawables = newNodes.hoverableNodes
            .filter((node) => node.mesh !== undefined)
            .reduce((accumulator, node) => accumulator.concat(primitivesOf(node)), []);
        // The nodes a pick can return. Hidden nodes are pickable too, so this is not
        // the same as the drawn nodes.
        this.pickableNodes = [
            ...new Set([...newNodes.selectableNodes, ...newNodes.hoverableNodes])
        ];

        // check if nodes have changed since previous frame to avoid unnecessary updates
        if (
            newNodes.nodes.length === this.nodes?.length &&
            newNodes.nodes.every((element, i) => element === this.nodes[i])
        ) {
            return;
        }
        this.nodes = newNodes.nodes;

        // collect drawables by essentially zipping primitives (for geometry and material)
        // and nodes for the transform
        const drawables = this.nodes
            .filter((node) => node.mesh !== undefined)
            .reduce((accumulator, node) => accumulator.concat(primitivesOf(node)), [])
            .filter(({ primitive }) => primitive.material !== undefined);
        this.drawables = drawables;

        // opaque drawables don't need sorting
        this.opaqueDrawables = drawables.filter(
            (drawable) =>
                materialOf(drawable).alphaMode !== "BLEND" &&
                (materialOf(drawable).extensions === undefined ||
                    materialOf(drawable).extensions.KHR_materials_transmission === undefined) &&
                drawable.primitive.extensions?.KHR_gaussian_splatting === undefined
        );

        let counter = 0;
        this.opaqueDrawables = Object.groupBy(this.opaqueDrawables, (a) => {
            const winding = Math.sign(mat4.determinant(a.node.worldTransform));
            const id = `${documentOf(a.node).documentId}_${a.node.mesh}_${winding}_${a.primitiveIndex}`;
            // Disable instancing for skins, morph targets and if the GPU attributes limit is reached.
            // Additionally we define a new id for each instance of the EXT_mesh_gpu_instancing extension.
            if (
                a.node.skin ||
                a.primitive.targets.length > 0 ||
                a.primitive.glAttributes.length + 4 > this.maxVertAttributes ||
                a.node.instanceMatrices
            ) {
                if (
                    a.node.instanceMatrices &&
                    a.primitive.glAttributes.length + 4 > this.maxVertAttributes
                ) {
                    console.warn(
                        `EXT_mesh_gpu_instancing disabled for mesh ${a.node.mesh} because the GPU vertex attribute limit is reached.`
                    );
                }
                counter++;
                return id + "_" + counter;
            }
            return id;
        });

        // A group with more than one member is drawn as instances in a single call, so
        // its nodes cannot be rejected individually.
        this.instancedNodes = new Set();
        for (const group of Object.values(this.opaqueDrawables)) {
            if (group.length > 1) {
                for (const drawable of group) {
                    this.instancedNodes.add(drawable.node);
                }
            }
        }

        // transparent drawables need sorting before they can be drawn
        this.transparentDrawables = drawables.filter(
            (drawable) =>
                (materialOf(drawable).alphaMode === "BLEND" &&
                    (materialOf(drawable).extensions === undefined ||
                        materialOf(drawable).extensions.KHR_materials_transmission ===
                            undefined)) ||
                drawable.primitive.extensions?.KHR_gaussian_splatting !== undefined
        );

        this.transmissionDrawables = drawables.filter(
            (drawable) =>
                materialOf(drawable).extensions !== undefined &&
                materialOf(drawable).extensions.KHR_materials_transmission !== undefined &&
                drawable.primitive.extensions?.KHR_gaussian_splatting === undefined
        );

        // Volumes whose light leaves through a back face that tints it again.
        this.backfaceDrawables = drawables.filter((drawable) => {
            const extensions = materialOf(drawable).extensions;
            return (
                extensions?.KHR_materials_volume !== undefined &&
                (extensions.KHR_materials_transmission !== undefined ||
                    extensions.KHR_materials_diffuse_transmission !== undefined) &&
                drawable.primitive.extensions?.KHR_gaussian_splatting === undefined
            );
        });

        this.scatterDrawables = drawables.filter(
            (drawable) =>
                materialOf(drawable).extensions !== undefined &&
                materialOf(drawable).extensions.KHR_materials_scatter !== undefined &&
                materialOf(drawable).extensions.KHR_materials_transmission !== undefined &&
                materialOf(drawable).extensions.KHR_materials_volume !== undefined &&
                drawable.primitive.extensions?.KHR_gaussian_splatting === undefined
        );
    }

    // render complete gltf scene with given camera
    /**
     * Derives the world space plane equations of the clipping cuboid from the
     * scene extents, each plane pointing into the half space that is kept.
     * Leaves them undefined when clipping is off or unsupported, which is what
     * the rest of the renderer tests for.
     */
    updateClippingPlanes(state) {
        this.clippingPlanes = undefined;

        const clipping = state.renderingParameters.clipping;
        if (
            !clipping.enabled ||
            !this.webGl.context.supports_WEBGL_clip_cull_distance ||
            state.gltf?.scenes[state.sceneIndex] === undefined
        ) {
            return;
        }

        if (
            this.clippingExtents?.gltf !== state.gltf ||
            this.clippingExtents?.sceneIndex !== state.sceneIndex
        ) {
            const min = vec3.create();
            const max = vec3.create();
            getSceneExtents(state.gltf, state.sceneIndex, min, max);
            this.clippingExtents = { gltf: state.gltf, sceneIndex: state.sceneIndex, min, max };
        }

        // The rows of the view matrix are the camera axes in world space.
        const axes =
            clipping.orientation === GltfState.ClippingOrientations.VIEW_ALIGNED
                ? [
                      vec3.fromValues(this.viewMatrix[0], this.viewMatrix[4], this.viewMatrix[8]),
                      vec3.fromValues(this.viewMatrix[1], this.viewMatrix[5], this.viewMatrix[9]),
                      vec3.fromValues(this.viewMatrix[2], this.viewMatrix[6], this.viewMatrix[10])
                  ]
                : WORLD_AXES;

        this.clippingPlanes = [];
        for (let i = 0; i < axes.length; ++i) {
            const axis = axes[i];
            const [lower, upper] = extentsAlongAxis(
                this.clippingExtents.min,
                this.clippingExtents.max,
                axis
            );
            const span = upper - lower;
            const near = lower + clipping.min[i] * span;
            const far = lower + clipping.max[i] * span;

            this.clippingPlanes.push(vec4.fromValues(axis[0], axis[1], axis[2], -near));
            this.clippingPlanes.push(vec4.fromValues(-axis[0], -axis[1], -axis[2], far));
        }
    }

    setClipDistancesEnabled(enabled) {
        if (this.clipDistancesEnabled === enabled) {
            return;
        }
        const first = this.webGl.context.WEBGL_clip_cull_distance.CLIP_DISTANCE0_WEBGL;
        for (let i = 0; i < CLIPPING_PLANE_COUNT; ++i) {
            if (enabled) {
                this.webGl.context.enable(first + i);
            } else {
                this.webGl.context.disable(first + i);
            }
        }
        this.clipDistancesEnabled = enabled;
    }

    drawScene(state, scene) {
        this.prepareScene(state, scene);

        let currentCamera;

        if (state.cameraNodeIndex === undefined) {
            currentCamera = state.userCamera;
            if (!currentCamera.enforceAspectRatio) {
                currentCamera.perspective.aspectRatio = this.currentWidth / this.currentHeight;
            }
            // The orthographic frustum mirrors the effective perspective aspect ratio, so
            // an enforced ratio (and the default canvas ratio) letterboxes in both modes.
            currentCamera.orthographic.xmag =
                currentCamera.orthographic.ymag * (currentCamera.perspective.aspectRatio ?? 1);
        } else {
            currentCamera = state.gltf.cameras[state.gltf.nodes[state.cameraNodeIndex].camera];
            if (currentCamera === undefined) {
                throw new Error("Camera is misconfigured.");
            }
            currentCamera.setNode(state.gltf, state.cameraNodeIndex);
        }

        let aspectHeight = this.currentHeight;
        let aspectWidth = this.currentWidth;
        let aspectOffsetX = 0;
        let aspectOffsetY = 0;

        // The aspect ratio the projection is authored for. Perspective cameras
        // use their own aspectRatio when defined, orthographic cameras derive it
        // from xmag/ymag, and otherwise the viewport's ratio is used.
        let projectionAspect = aspectWidth / aspectHeight;
        if (currentCamera.type === "perspective") {
            const cameraAspect = currentCamera.perspective.aspectRatio;
            if (cameraAspect > 0) {
                projectionAspect = cameraAspect;
            }
        } else {
            projectionAspect = currentCamera.orthographic.xmag / currentCamera.orthographic.ymag;
        }

        // Letterbox the viewport so the rendered content keeps the projection's
        // aspect ratio regardless of the canvas shape.
        if (projectionAspect > aspectWidth / aspectHeight) {
            aspectHeight = aspectWidth / projectionAspect;
        } else {
            aspectWidth = aspectHeight * projectionAspect;
        }

        if (aspectHeight < this.currentHeight) {
            aspectOffsetY = (this.currentHeight - aspectHeight) / 2;
        }
        if (aspectWidth < this.currentWidth) {
            aspectOffsetX = (this.currentWidth - aspectWidth) / 2;
        }

        this.projMatrix = currentCamera.getProjectionMatrix(projectionAspect);
        this.viewMatrix = currentCamera.getViewMatrix(state.gltf);
        this.currentCameraPosition = currentCamera.getPosition(state.gltf);

        this.visibleLights = this.getVisibleLights(state.gltf, this.nodes);
        if (
            this.visibleLights.length === 0 &&
            !state.renderingParameters.useIBL &&
            state.renderingParameters.useDirectionalLightsWithDisabledIBL
        ) {
            this.visibleLights.push([null, this.lightKey]);
            this.visibleLights.push([null, this.lightFill]);
        }

        mat4.multiply(this.viewProjectionMatrix, this.projMatrix, this.viewMatrix);

        this.cullByBoundingVolume(state);
        this.updateClippingPlanes(state);

        // Update skins. this.nodes spans the whole tree of external assets, where
        // state.gltf would only be the root document. Hidden pickable nodes are
        // drawn in the picking passes, so their skins are kept current too.
        for (const node of new Set([...this.nodes, ...(this.pickableNodes ?? [])])) {
            if (node.mesh !== undefined && node.skin !== undefined) {
                this.updateSkin(state, node);
            }
        }

        const instanceWorldTransforms = [];
        for (const instance of Object.values(this.opaqueDrawables)) {
            let instanceOffset = undefined;
            if (instance.length > 1) {
                instanceOffset = [];
                for (const iDrawable of instance) {
                    instanceOffset.push(iDrawable.node.worldTransform);
                }
            } else if (instance[0].node.instanceMatrices !== undefined) {
                // Set instance matrices for EXT_mesh_gpu_instancing extension
                if (instance[0].primitive.glAttributes.length + 4 <= this.maxVertAttributes) {
                    instanceOffset = instance[0].node.instanceWorldTransforms;
                }
            }
            instanceWorldTransforms.push(instanceOffset);
        }

        const scatterEnabled =
            this.scatterDrawables.length > 0 &&
            state.renderingParameters.enabledExtensions.KHR_materials_scatter &&
            state.renderingParameters.enabledExtensions.KHR_materials_transmission &&
            state.renderingParameters.enabledExtensions.KHR_materials_volume;

        if (scatterEnabled) {
            this.webGl.context.bindFramebuffer(
                this.webGl.context.FRAMEBUFFER,
                this.scatterFramebuffer
            );
            this.webGl.context.viewport(aspectOffsetX, aspectOffsetY, aspectWidth, aspectHeight);

            let counter = 1;
            for (const drawable of this.scatterDrawables) {
                let renderpassConfiguration = {};
                renderpassConfiguration.linearOutput = true;
                renderpassConfiguration.scatter = true;
                renderpassConfiguration.drawID = counter;
                renderpassConfiguration.frameBufferSize = [this.currentWidth, this.currentHeight];
                this.drawPrimitive(
                    state,
                    renderpassConfiguration,
                    drawable.primitive,
                    drawable.node,
                    this.viewProjectionMatrix
                );
                ++counter;
            }
            this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, null);
        }

        const extensions = state.renderingParameters.enabledExtensions;
        const backfaceEnabled =
            this.backfaceDrawables.length > 0 &&
            extensions.KHR_materials_volume &&
            (extensions.KHR_materials_transmission || extensions.KHR_materials_diffuse_transmission);

        // Back faces of transmissive volumes: their colors tint the light a second
        // time where it leaves the volume. Only the nearest back face is kept.
        if (backfaceEnabled) {
            const gl = this.webGl.context;
            const viewport = gl.getParameter(gl.VIEWPORT);
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.backfaceFramebuffer);
            gl.viewport(0, 0, this.opaqueFramebufferWidth, this.opaqueFramebufferHeight);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
            for (const drawable of this.backfaceDrawables) {
                this.drawPrimitive(
                    state,
                    { transmissionBackface: true },
                    drawable.primitive,
                    drawable.node,
                    this.viewProjectionMatrix
                );
            }
            // The environment renderer does not set the cull state, so do not leave it on front faces.
            gl.cullFace(GL.BACK);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
        }
        const backfaceTextures = backfaceEnabled
            ? {
                  transmissionBackfaceBaseColor: this.backfaceBaseColorTexture,
                  transmissionBackfaceDiffuseTransmission: this.backfaceDiffuseTransmissionTexture
              }
            : {};

        let pickingProjection = undefined;
        let pickingViewProjection = mat4.create();

        // Picking results are read back asynchronously (see startPixelRead), so a
        // pick drawn in an earlier frame may be ready now.
        this.collectPicks(state);

        let pickingX = state.selectionPositions[0].x;
        let pickingY = state.selectionPositions[0].y;
        // Kept apart from the hover pass, which may move it to another pixel.
        let selectionProjection = undefined;

        // Draw a 1x1 texture for picking. While a pick is still being read back, a
        // new click waits (triggerSelection stays set) rather than replacing it.
        const drawSelection =
            state.triggerSelection &&
            this.pendingSelection === undefined &&
            pickingX !== undefined &&
            pickingY !== undefined;
        if (drawSelection) {
            pickingProjection = currentCamera.getProjectionMatrixForPixel(
                pickingX - aspectOffsetX,
                this.currentHeight - pickingY - aspectOffsetY,
                aspectWidth,
                aspectHeight
            );
            selectionProjection = pickingProjection;
            mat4.multiply(pickingViewProjection, pickingProjection, this.viewMatrix);
            this.webGl.context.bindFramebuffer(
                this.webGl.context.FRAMEBUFFER,
                this.pickingFramebuffer
            );
            this.webGl.context.viewport(0, 0, 1, 1);

            for (const drawable of this.selectionDrawables) {
                let renderpassConfiguration = {};
                renderpassConfiguration.picking = true;
                this.drawPrimitive(
                    state,
                    renderpassConfiguration,
                    drawable.primitive,
                    drawable.node,
                    pickingViewProjection
                );
            }
        }

        pickingX = state.hoverPositions[0].x;
        pickingY = state.hoverPositions[0].y;

        const needsHover = state.graphController.needsHover();
        // One hover read at a time; until it is back, hover is not redrawn.
        const calcHoverInfo =
            (state.enableHover || needsHover) &&
            this.pendingHover === undefined &&
            pickingX !== undefined &&
            pickingY !== undefined;

        // Draw a 1x1 texture for hover
        if (calcHoverInfo) {
            // We do not need to recalculate the picking projection matrix if selection and hover use the same position
            if (
                pickingProjection === undefined ||
                pickingX !== state.selectionPositions[0].x ||
                pickingY !== state.selectionPositions[0].y
            ) {
                pickingProjection = currentCamera.getProjectionMatrixForPixel(
                    pickingX - aspectOffsetX,
                    this.currentHeight - pickingY - aspectOffsetY,
                    aspectWidth,
                    aspectHeight
                );
                mat4.multiply(pickingViewProjection, pickingProjection, this.viewMatrix);
            }
            this.webGl.context.bindFramebuffer(
                this.webGl.context.FRAMEBUFFER,
                this.hoverFramebuffer
            );
            this.webGl.context.viewport(0, 0, 1, 1);

            for (const drawable of this.hoverDrawables) {
                let renderpassConfiguration = {};
                renderpassConfiguration.picking = true;
                this.drawPrimitive(
                    state,
                    renderpassConfiguration,
                    drawable.primitive,
                    drawable.node,
                    pickingViewProjection
                );
            }
        }

        // If any transmissive drawables are present, render all opaque and transparent drawables into a separate framebuffer.
        if (this.transmissionDrawables.length > 0) {
            // Render transmission sample texture
            this.webGl.context.bindFramebuffer(
                this.webGl.context.FRAMEBUFFER,
                this.opaqueFramebufferMSAA
            );
            this.webGl.context.viewport(
                0,
                0,
                this.opaqueFramebufferWidth,
                this.opaqueFramebufferHeight
            );

            // Render environment for the transmission background
            this.environmentRenderer.drawEnvironmentMap(
                this.webGl,
                this.viewProjectionMatrix,
                state,
                this.shaderCache,
                ["TRANSMISSION_PASS 1"]
            );

            let drawableCounter = 0;
            for (const instance of Object.values(this.opaqueDrawables)) {
                const drawable = instance[0];
                let renderpassConfiguration = {};
                renderpassConfiguration.linearOutput = true;
                renderpassConfiguration.transmission = true;
                renderpassConfiguration.frameBufferSize = [
                    this.opaqueFramebufferWidth,
                    this.opaqueFramebufferHeight
                ];
                const instanceOffset = instanceWorldTransforms[drawableCounter];
                drawableCounter++;

                let sampledTextures = { ...backfaceTextures };
                if (scatterEnabled) {
                    sampledTextures.scatterSampleTexture = this.scatterFrontTexture;
                    sampledTextures.scatterDepthSampleTexture = this.scatterDepthTexture;
                }
                this.drawPrimitive(
                    state,
                    renderpassConfiguration,
                    drawable.primitive,
                    drawable.node,
                    this.viewProjectionMatrix,
                    sampledTextures,
                    instanceOffset
                );
            }

            this.transparentDrawables = currentCamera.sortPrimitivesByDepth(
                state.gltf,
                this.transparentDrawables
            );
            for (const drawable of this.transparentDrawables) {
                let renderpassConfiguration = {};
                renderpassConfiguration.linearOutput = true;
                renderpassConfiguration.transmission = true;
                renderpassConfiguration.frameBufferSize = [
                    this.opaqueFramebufferWidth,
                    this.opaqueFramebufferHeight
                ];
                this.drawPrimitive(
                    state,
                    renderpassConfiguration,
                    drawable.primitive,
                    drawable.node,
                    this.viewProjectionMatrix
                );
            }

            // "blit" the multisampled opaque texture into the color buffer, which adds antialiasing
            this.webGl.context.bindFramebuffer(
                this.webGl.context.READ_FRAMEBUFFER,
                this.opaqueFramebufferMSAA
            );
            this.webGl.context.bindFramebuffer(
                this.webGl.context.DRAW_FRAMEBUFFER,
                this.opaqueFramebuffer
            );
            this.webGl.context.blitFramebuffer(
                0,
                0,
                this.opaqueFramebufferWidth,
                this.opaqueFramebufferHeight,
                0,
                0,
                this.opaqueFramebufferWidth,
                this.opaqueFramebufferHeight,
                this.webGl.context.COLOR_BUFFER_BIT,
                this.webGl.context.NEAREST
            );

            // Create Framebuffer Mipmaps
            this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, this.opaqueRenderTexture);

            this.webGl.context.generateMipmap(this.webGl.context.TEXTURE_2D);
        }

        // Re-attach mainFramebuffer and splatFramebuffer COLOR_ATTACHMENT0 if
        // the floating-point toggle changed.
        const wantFP =
            state.renderingParameters.floatingPointFramebuffer !== false &&
            this.mainTextureHDR !== undefined;
        if (wantFP !== this._floatingPointFramebuffer) {
            this._floatingPointFramebuffer = wantFP;
            const gl = this.webGl.context;
            const colorTex = wantFP ? this.mainTextureHDR : this.mainTexture;
            const splatColorTex = wantFP ? this.splatColorTextureHDR : this.splatColorTexture;
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.mainFramebuffer);
            gl.framebufferTexture2D(
                gl.FRAMEBUFFER,
                gl.COLOR_ATTACHMENT0,
                gl.TEXTURE_2D,
                colorTex,
                0
            );
            if (this.splatFramebuffer) {
                gl.bindFramebuffer(gl.FRAMEBUFFER, this.splatFramebuffer);
                gl.framebufferTexture2D(
                    gl.FRAMEBUFFER,
                    gl.COLOR_ATTACHMENT0,
                    gl.TEXTURE_2D,
                    splatColorTex ?? this.splatColorTexture,
                    0
                );
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        this.webGl.context.bindFramebuffer(this.webGl.context.FRAMEBUFFER, this.mainFramebuffer);
        this.webGl.context.viewport(aspectOffsetX, aspectOffsetY, aspectWidth, aspectHeight);

        // Environment (always linear in this pass)
        this.environmentRenderer.drawEnvironmentMap(
            this.webGl,
            this.viewProjectionMatrix,
            state,
            this.shaderCache,
            ["LINEAR_OUTPUT 1"]
        );

        // Physics debug view
        if (state.physicsController.enabled) {
            const lines = state.physicsController.getDebugLineData();
            if (lines.length !== 0) {
                const vertexShader = "picking.vert";
                const fragmentShader = "simple.frag";
                const fragmentHash = this.shaderCache.selectShader(fragmentShader, []);
                const vertexHash = this.shaderCache.selectShader(vertexShader, []);
                this.shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
                this.webGl.context.useProgram(this.shader.program);
                this.shader.updateUniform("u_ViewProjectionMatrix", this.viewProjectionMatrix);
                this.shader.updateUniform("u_ModelMatrix", mat4.create());
                this.shader.updateUniform("u_Color", vec4.fromValues(1.0, 0.0, 0.0, 1.0));
                const location = this.shader.getAttributeLocation("a_position");
                if (location !== null) {
                    if (this.physicsDebugBuffer === undefined) {
                        this.physicsDebugBuffer = this.webGl.context.createBuffer();
                    }
                    this.webGl.context.bindBuffer(
                        this.webGl.context.ARRAY_BUFFER,
                        this.physicsDebugBuffer
                    );
                    this.webGl.context.bufferData(
                        this.webGl.context.ARRAY_BUFFER,
                        new Float32Array(lines),
                        this.webGl.context.STATIC_DRAW
                    );
                    this.webGl.context.vertexAttribPointer(
                        location,
                        3,
                        this.webGl.context.FLOAT,
                        false,
                        0,
                        0
                    );
                    this.webGl.context.enableVertexAttribArray(location);
                    this.webGl.context.drawArrays(this.webGl.context.LINES, 0, lines.length / 3);
                    this.webGl.context.disableVertexAttribArray(location);
                    this.webGl.context.bindBuffer(this.webGl.context.ARRAY_BUFFER, null);
                }
            }
        }

        let drawableCounter = 0;
        for (const instance of Object.values(this.opaqueDrawables)) {
            const drawable = instance[0];
            let renderpassConfiguration = {};
            renderpassConfiguration.linearOutput = true;
            renderpassConfiguration.frameBufferSize = [this.currentWidth, this.currentHeight];
            const instanceOffset = instanceWorldTransforms[drawableCounter];
            drawableCounter++;
            let sampledTextures = { ...backfaceTextures };
            if (scatterEnabled) {
                sampledTextures.scatterSampleTexture = this.scatterFrontTexture;
                sampledTextures.scatterDepthSampleTexture = this.scatterDepthTexture;
            }
            this.drawPrimitive(
                state,
                renderpassConfiguration,
                drawable.primitive,
                drawable.node,
                this.viewProjectionMatrix,
                sampledTextures,
                instanceOffset
            );
        }

        // Depth-sort transmissive surfaces but never skip them by centroid: a
        // primitive whose centroid is behind the camera can still have part of
        // its geometry in front of it. The GPU clips anything past the near plane.
        this.transmissionDrawables = currentCamera.sortPrimitivesByDepth(
            state.gltf,
            this.transmissionDrawables
        );
        for (const drawable of this.transmissionDrawables) {
            let renderpassConfiguration = {};
            renderpassConfiguration.linearOutput = true;
            renderpassConfiguration.frameBufferSize = [this.currentWidth, this.currentHeight];
            let sampledTextures = { ...backfaceTextures };
            sampledTextures.transmissionSampleTexture = this.opaqueRenderTexture;
            if (scatterEnabled) {
                sampledTextures.scatterSampleTexture = this.scatterFrontTexture;
                sampledTextures.scatterDepthSampleTexture = this.scatterDepthTexture;
            }
            this.drawPrimitive(
                state,
                renderpassConfiguration,
                drawable.primitive,
                drawable.node,
                this.viewProjectionMatrix,
                sampledTextures
            );
        }

        this.transparentDrawables = currentCamera.sortPrimitivesByDepth(
            state.gltf,
            this.transparentDrawables
        );
        this.needsRedraw = false;

        // ── Transparent drawables (non-splat and splat) in depth-sorted order ───
        // Splats are rendered one at a time into the dedicated splatFramebuffer
        // (which shares mainDepthTexture for depth-testing) and
        // immediately composited back into mainFramebuffer before the next
        // drawable is processed.  This preserves correct depth-sorted blending
        // order between splats and regular transparent geometry.
        for (const drawable of this.transparentDrawables) {
            if (
                drawable.primitive.extensions?.KHR_gaussian_splatting !== undefined &&
                state.renderingParameters.enabledExtensions.KHR_gaussian_splatting
            ) {
                if (currentCamera.type !== "perspective") {
                    console.warn("Splat rendering with non-perspective projection is undefined");
                }
                // Isolate this splat in its own framebuffer pass.
                if (this.splatFramebuffer) {
                    const gl = this.webGl.context;

                    // Clear only the colour attachment – depth is shared with
                    // mainFramebuffer and must not be touched here.
                    gl.bindFramebuffer(gl.FRAMEBUFFER, this.splatFramebuffer);
                    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
                    gl.viewport(aspectOffsetX, aspectOffsetY, aspectWidth, aspectHeight);

                    this.drawSplat(
                        state,
                        drawable.primitive,
                        drawable.node,
                        this.projMatrix,
                        this.viewMatrix
                    );

                    // Composite into mainFramebuffer.
                    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mainFramebuffer);
                    gl.viewport(aspectOffsetX, aspectOffsetY, aspectWidth, aspectHeight);
                    this.splatCompositePass(state, drawable.primitive.linear);
                }
            } else {
                let renderpassConfiguration = {};
                renderpassConfiguration.linearOutput = true;
                renderpassConfiguration.frameBufferSize = [this.currentWidth, this.currentHeight];
                this.drawPrimitive(
                    state,
                    renderpassConfiguration,
                    drawable.primitive,
                    drawable.node,
                    this.viewProjectionMatrix
                );
            }
        }

        // Drawn last so shapes overlay the finished image, but still depth-tested against
        // opaque geometry unless the x-ray mode asks otherwise.
        this.drawDebugShapes(state, scene, [
            aspectOffsetX,
            aspectOffsetY,
            aspectWidth,
            aspectHeight
        ]);

        // Debug gizmos for lights and cameras (drawn on top of the scene).
        this.drawDebugGizmos(state);

        // Start reading back the picks drawn above. readPixels into a buffer does
        // not wait for the GPU; the values are collected in a later frame.
        if (drawSelection) {
            state.triggerSelection = false;
            const x = pickingX - aspectOffsetX;
            const y = this.currentHeight - pickingY - aspectOffsetY;
            const nearPlane = currentCamera.getNearPlaneForPixel(
                x + 0.5,
                y + 0.5,
                aspectWidth,
                aspectHeight
            );
            const zNear = currentCamera.perspective?.znear
                ? currentCamera.perspective.znear
                : currentCamera.orthographic.znear;
            // The ray origin is the near plane position of the picked pixel, in world space.
            const rayOrigin = vec3.fromValues(nearPlane.left, nearPlane.bottom, -zNear);
            vec3.transformMat4(rayOrigin, rayOrigin, currentCamera.getTransformMatrix(state.gltf));
            this.pendingSelection = {
                // The picking ID, then the depth (WebGL cannot read a depth buffer).
                read: this.startPixelRead(this.pickingFramebuffer, [
                    this.webGl.context.COLOR_ATTACHMENT0,
                    this.webGl.context.COLOR_ATTACHMENT1
                ]),
                rayOrigin,
                inverseProjection: mat4.invert(mat4.create(), selectionProjection),
                inverseView: mat4.invert(mat4.create(), this.viewMatrix)
            };
        }

        if (calcHoverInfo) {
            this.pendingHover = {
                read: this.startPixelRead(this.hoverFramebuffer, [
                    this.webGl.context.COLOR_ATTACHMENT0
                ])
            };
        }

        // ── Final tonemapping pass → canvas ───────────────────────────────────
        this.tonemapPass(state, aspectOffsetX, aspectOffsetY, aspectWidth, aspectHeight);

        // Ask for another frame while a pick is being read back, so it is collected.
        if (this.pendingSelection !== undefined || this.pendingHover !== undefined) {
            this.needsRedraw = true;
        }
        state.needsRedraw = this.needsRedraw;
    }

    /**
     * Starts reading one 32-bit integer per attachment from pixel (0, 0) of a 1x1
     * framebuffer into a pixel pack buffer, behind a fence. Unlike reading into
     * client memory, this does not make the CPU wait for the GPU to finish the
     * frame; finishPixelRead returns the values once it has.
     * @param {WebGLFramebuffer} framebuffer
     * @param {number[]} attachments
     * @returns {{buffer: WebGLBuffer, sync: WebGLSync, count: number}}
     */
    startPixelRead(framebuffer, attachments) {
        const gl = this.webGl.context;
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, attachments.length * 4, gl.STREAM_READ);
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        attachments.forEach((attachment, index) => {
            gl.readBuffer(attachment);
            gl.readPixels(0, 0, 1, 1, gl.RED_INTEGER, gl.UNSIGNED_INT, index * 4);
        });
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        return { buffer, sync, count: attachments.length };
    }

    /**
     * The values of a read from startPixelRead once the GPU has written them, or
     * undefined while it has not. A finished read's resources are released.
     * @param {{buffer: WebGLBuffer, sync: WebGLSync, count: number}} read
     * @returns {Uint32Array | undefined}
     */
    finishPixelRead(read) {
        const gl = this.webGl.context;
        if (gl.clientWaitSync(read.sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
            return undefined;
        }
        gl.deleteSync(read.sync);
        const values = new Uint32Array(read.count);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, read.buffer);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, values);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.deleteBuffer(read.buffer);
        return values;
    }

    // The pickable node with the given picking ID, if any.
    nodeWithPickingColor(pickingColor) {
        return this.pickableNodes?.find((node) => node.pickingColor === pickingColor);
    }

    /**
     * Delivers the selection and hover picks whose read-back has finished to the
     * interactivity engine and the state's callbacks.
     * @param {GltfState} state
     */
    collectPicks(state) {
        if (this.pendingSelection !== undefined) {
            const values = this.finishPixelRead(this.pendingSelection.read);
            if (values !== undefined) {
                const { rayOrigin, inverseProjection, inverseView } = this.pendingSelection;
                this.pendingSelection = undefined;
                const node = this.nodeWithPickingColor(values[0]);
                const pickingResult = { node, position: undefined, rayOrigin, controller: 0 };
                if (node !== undefined) {
                    // The depth was stored as a uint; map it to [-1, 1] clip space,
                    // then unproject the pixel's centre to world space.
                    const z = (values[1] / 4294967295) * 2.0 - 1.0;
                    const position = vec4.fromValues(0, 0, z, 1);
                    vec4.transformMat4(position, position, inverseProjection);
                    vec4.scale(position, position, 1 / position[3]);
                    vec4.transformMat4(position, position, inverseView);
                    pickingResult.position = vec3.fromValues(position[0], position[1], position[2]);
                }
                state.graphController.receiveSelection(pickingResult);
                state.selectionCallback?.(pickingResult);
            }
        }

        if (this.pendingHover !== undefined) {
            const values = this.finishPixelRead(this.pendingHover.read);
            if (values !== undefined) {
                this.pendingHover = undefined;
                const pickingResult = { node: this.nodeWithPickingColor(values[0]), controller: 0 };
                state.graphController.receiveHover(pickingResult);
                if (state.enableHover && state.hoverCallback) {
                    state.hoverCallback(pickingResult);
                }
            }
        }
    }

    // Draws glTF 2.1 shapes as an overlay: node bounding volumes, and optionally every
    // shape a node references through an extension. Deliberately independent of the
    // physics engines, so shapes are visible whether or not PhysX is loaded.
    drawDebugShapes(state, scene, viewport) {
        const parameters = state.renderingParameters.debugShapes;
        const drawBoundingVolumes =
            parameters?.boundingVolumes === GltfState.BoundingVolumeMode.ALL;
        if (parameters === undefined || (!drawBoundingVolumes && !parameters.allShapes)) {
            return;
        }

        const items = this.collectDebugShapes(state, scene, drawBoundingVolumes);
        if (items.length === 0) {
            return;
        }

        const vertexDefines = this.clippingPlanes !== undefined ? ["USE_CLIPPING 1"] : [];
        const fragmentHash = this.shaderCache.selectShader("debug_shape.frag", []);
        const vertexHash = this.shaderCache.selectShader("debug_shape.vert", vertexDefines);
        const shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
        if (shader === undefined) {
            return;
        }
        const gl = this.webGl.context;
        const location = shader.getAttributeLocation("a_position");
        if (location === null) {
            return;
        }

        // The preceding pass may have left a splat framebuffer bound.
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.mainFramebuffer);
        gl.viewport(...viewport);

        this.shader = shader;
        gl.useProgram(shader.program);
        shader.updateUniform("u_ViewProjectionMatrix", this.viewProjectionMatrix);
        if (this.clippingPlanes !== undefined) {
            shader.updateUniform("u_ClippingPlanes", this.clippingPlanes);
        }

        const style = parameters.style ?? GltfState.DebugShapeStyle.WIREFRAME;
        const drawSolid = style !== GltfState.DebugShapeStyle.WIREFRAME;
        const drawLines = style !== GltfState.DebugShapeStyle.SOLID;

        if (parameters.depthTest === false) {
            gl.disable(gl.DEPTH_TEST);
        } else {
            gl.enable(gl.DEPTH_TEST);
        }
        // Debug shapes never occlude each other or the scene, so depth stays read-only and
        // back faces are kept: the far side of a wireframe box is part of the information.
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.enableVertexAttribArray(location);

        this.setClipDistancesEnabled(this.clippingPlanes !== undefined);

        // Coincident shapes are pulled towards the viewer by a depth bias in the shader
        // (see debug_shape.vert), so they never z-fight with the geometry they describe.
        for (const item of items) {
            const buffers = this.debugShapeBuffers(item.gltf, item.shape);
            if (buffers === undefined) {
                continue;
            }
            shader.updateUniform("u_ModelMatrix", item.transform);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffers.positions);
            gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);

            if (drawSolid && buffers.triCount > 0) {
                shader.updateUniform(
                    "u_Color",
                    vec4.fromValues(item.color[0], item.color[1], item.color[2], 0.25)
                );
                gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.triIndices);
                shader.updateUniform("u_DepthBias", SHAPE_FILL_DEPTH_BIAS);
                gl.drawElements(gl.TRIANGLES, buffers.triCount, buffers.indexType, 0);
            }
            if (drawLines && buffers.lineCount > 0) {
                shader.updateUniform(
                    "u_Color",
                    vec4.fromValues(item.color[0], item.color[1], item.color[2], 1.0)
                );
                gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.lineIndices);
                shader.updateUniform("u_DepthBias", SHAPE_LINE_DEPTH_BIAS);
                gl.drawElements(gl.LINES, buffers.lineCount, buffers.indexType, 0);
            }
        }

        gl.disableVertexAttribArray(location);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
        this.setClipDistancesEnabled(false);
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
    }

    // Pairs each shape reference in the scene with the world transform to draw it at.
    collectDebugShapes(state, scene, drawBoundingVolumes) {
        const parameters = state.renderingParameters.debugShapes;
        const items = [];
        if (this.nodes === undefined) {
            return items;
        }

        const depths = this.nodeHierarchyDepths(state.gltf, scene);
        const colorMode =
            {
                [GltfState.DebugShapeColor.TYPE]: "type",
                [GltfState.DebugShapeColor.DEPTH]: "depth"
            }[parameters.colorMode] ?? "uniform";

        for (const node of this.nodes) {
            // A shape index belongs to the document declaring it, so an external asset
            // brings its own shapes along with its nodes.
            const gltf = node.ownerDocument ?? state.gltf;
            if (gltf.shapes === undefined || gltf.shapes.length === 0) {
                continue;
            }
            const depth = depths.get(node) ?? 0;
            const add = (shape, transform, isBoundingVolume) => {
                if (shape === undefined) {
                    return;
                }
                const encloses =
                    !isBoundingVolume ||
                    parameters.highlightNonEnclosing === false ||
                    this.boundingVolumeEncloses(gltf, node, shape, transform);
                items.push({
                    gltf,
                    shape,
                    transform,
                    color: encloses ? shapeColor(colorMode, shape, depth) : WARNING_COLOR
                });
            };

            if (drawBoundingVolumes && node.boundingVolume !== undefined) {
                add(
                    gltf.shapes[node.boundingVolume.shape],
                    node.boundingVolume.getWorldTransform(node),
                    true
                );
            }
            if (parameters.allShapes) {
                const physics = node.extensions?.KHR_physics_rigid_bodies;
                for (const geometry of [physics?.collider?.geometry, physics?.trigger?.geometry]) {
                    if (geometry?.shape !== undefined) {
                        add(gltf.shapes[geometry.shape], node.worldTransform, false);
                    }
                }
            }
        }
        return items;
    }

    // Depth of every node below the scene, keyed by the node itself. An index would be
    // ambiguous here: node 0 of an instantiated asset is not node 0 of the root.
    nodeHierarchyDepths(gltf, scene) {
        const depths = new Map();
        const visit = (node, depth) => {
            if (node === undefined || depths.has(node)) {
                return;
            }
            depths.set(node, depth);
            const owner = node.ownerDocument ?? gltf;
            for (const child of node.children ?? []) {
                visit(owner.nodes[child], depth + 1);
            }
            const instance = node.externalAssetInstance;
            if (instance !== undefined) {
                const instanceScene = instance.scenes[instance.scene ?? 0];
                for (const root of instanceScene?.nodes ?? []) {
                    visit(instance.nodes[root], depth + 1);
                }
            }
        };
        for (const root of scene.nodes ?? []) {
            visit(gltf.nodes[root], 0);
        }
        return depths;
    }

    // Whether a bounding volume actually bounds its node's mesh. Compared as world-space
    // AABBs, so it is conservative: a volume flagged here is genuinely too small, while a
    // tight volume on a rotated mesh may pass when it should not.
    boundingVolumeEncloses(gltf, node, shape, transform) {
        if (node.mesh === undefined) {
            return true;
        }
        const buffers = this.debugShapeBuffers(gltf, shape);
        if (buffers?.localBounds === undefined) {
            return true;
        }

        const meshCorners = [];
        for (const primitive of gltf.meshes[node.mesh]?.primitives ?? []) {
            const accessor = gltf.accessors[primitive.attributes?.POSITION];
            if (accessor?.min === undefined || accessor.max === undefined) {
                continue;
            }
            meshCorners.push(...boundsCorners({ min: accessor.min, max: accessor.max }));
        }
        if (meshCorners.length === 0) {
            return true;
        }

        return boundsContain(
            transformedBounds(boundsCorners(buffers.localBounds), transform),
            transformedBounds(new Float32Array(meshCorners), node.worldTransform)
        );
    }

    // Uploads and caches the geometry for a shape. The cache key is the shape's current
    // parameters, so an animated shape rebuilds itself and a static one never does.
    debugShapeBuffers(gltf, shape) {
        if (this.debugShapeCache === undefined) {
            this.debugShapeCache = new Map();
        }
        const key = shapeGeometryKey(shape);
        const cached = this.debugShapeCache.get(shape);
        if (cached !== undefined && cached.key === key) {
            return cached.buffers;
        }
        if (cached !== undefined) {
            this.deleteDebugShapeBuffers(cached.buffers);
        }

        const geometry = shapeGeometry(gltf, shape);
        let buffers = undefined;
        if (geometry !== undefined) {
            const gl = this.webGl.context;
            const upload = (target, data) => {
                const buffer = gl.createBuffer();
                gl.bindBuffer(target, buffer);
                gl.bufferData(target, data, gl.STATIC_DRAW);
                return buffer;
            };
            buffers = {
                positions: upload(gl.ARRAY_BUFFER, geometry.positions),
                triIndices: upload(gl.ELEMENT_ARRAY_BUFFER, geometry.triIndices),
                lineIndices: upload(gl.ELEMENT_ARRAY_BUFFER, geometry.lineIndices),
                triCount: geometry.triIndices.length,
                lineCount: geometry.lineIndices.length,
                indexType:
                    geometry.triIndices instanceof Uint32Array
                        ? gl.UNSIGNED_INT
                        : gl.UNSIGNED_SHORT,
                localBounds: transformedBounds(geometry.positions, undefined)
            };
        }
        // Shapes we cannot draw are cached as undefined so they are not retried per frame.
        this.debugShapeCache.set(shape, { key, buffers });
        return buffers;
    }

    deleteDebugShapeBuffers(buffers) {
        if (buffers === undefined) {
            return;
        }
        const gl = this.webGl.context;
        gl.deleteBuffer(buffers.positions);
        gl.deleteBuffer(buffers.triIndices);
        gl.deleteBuffer(buffers.lineIndices);
    }

    // Marks nodes whose bounding volume falls entirely outside the view, so the draw
    // calls below can skip them. Toggleable, because a mis-authored volume hides geometry
    // that should be visible.
    cullByBoundingVolume(state) {
        if (this.nodes === undefined) {
            return;
        }
        if (state.renderingParameters.cullByBoundingVolume === false) {
            for (const node of this.nodes) {
                node.culled = false;
            }
            return;
        }
        cullNodes(this.nodes, this.viewProjectionMatrix, {
            fallbackDocument: state.gltf,
            isInstanced: (node) => this.instancedNodes?.has(node)
        });
    }

    drawSplat(state, primitive, node, projectionMatrix, viewMatrix) {
        if (primitive.skip) return;
        if (node?.culled) return;
        const gltf = node?.ownerDocument ?? state.gltf;
        // Request an async worker sort each frame (no-op if the previous sort
        // has not yet finished or no worker is available).
        const modelViewMatrix = mat4.multiply(mat4.create(), viewMatrix, node.worldTransform);
        primitive.requestSort(node, modelViewMatrix);
        if (primitive.sortPending) {
            this.needsRedraw = true;
        }
        let defines = primitive.defines.slice();
        if (primitive.linear === true) {
            defines.push("LINEAR_OUTPUT 1");
        }
        if (this.clippingPlanes !== undefined) {
            defines.push("USE_CLIPPING 1");
        }

        // Debug views
        if (state.renderingParameters.debugOutput !== GltfState.DebugOutput.NONE) {
            if (
                state.renderingParameters.debugOutput ===
                GltfState.DebugOutput.gaussianSplatting.SH_DEGREE_0
            ) {
                defines = defines.filter(
                    (define) => !define.startsWith("HAS_GAUSSIAN_SPLATTING_DEGREE")
                );
            } else if (
                state.renderingParameters.debugOutput ===
                GltfState.DebugOutput.gaussianSplatting.SH_DEGREE_1
            ) {
                defines = defines.filter(
                    (define) =>
                        define !== "HAS_GAUSSIAN_SPLATTING_DEGREE_2 1" &&
                        define !== "HAS_GAUSSIAN_SPLATTING_DEGREE_3 1"
                );
            } else if (
                state.renderingParameters.debugOutput ===
                GltfState.DebugOutput.gaussianSplatting.SH_DEGREE_2
            ) {
                defines = defines.filter(
                    (define) => define !== "HAS_GAUSSIAN_SPLATTING_DEGREE_3 1"
                );
            }
        }

        const fragmentHash = this.shaderCache.selectShader("splat.frag", defines);
        const vertexHash = this.shaderCache.selectShader("splat.vert", defines);
        if (fragmentHash && vertexHash) {
            this.shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
        }

        if (this.shader === undefined) {
            return;
        }

        this.webGl.context.useProgram(this.shader.program);

        this.webGl.context.uniformMatrix4fv(
            this.shader.getUniformLocation("u_ModelMatrix"),
            false,
            node.worldTransform
        );

        const rotationMatrixInv = mat3.create();
        mat3.fromQuat(rotationMatrixInv, node.worldQuaternion);
        mat3.transpose(rotationMatrixInv, rotationMatrixInv);
        this.shader.updateUniform("u_ModelRotationInv", rotationMatrixInv);

        this.webGl.context.uniformMatrix4fv(
            this.shader.getUniformLocation("u_ViewMatrix"),
            false,
            viewMatrix
        );
        this.webGl.context.uniformMatrix4fv(
            this.shader.getUniformLocation("u_ProjectionMatrix"),
            false,
            projectionMatrix
        );
        this.webGl.context.uniform2i(
            this.shader.getUniformLocation("u_FramebufferSize"),
            this.currentWidth,
            this.currentHeight
        );
        // The projection matrix stores the focal length in the first and second element of the diagonal.
        // We need to convert from NDC space to screen space, which is done by multiplying with the framebuffer dimensions and dividing by 2, since NDC goes from -1 to 1.
        this.webGl.context.uniform2f(
            this.shader.getUniformLocation("u_FocalLength"),
            this.projMatrix[0] * this.currentWidth * 0.5,
            this.projMatrix[5] * this.currentHeight * 0.5
        );
        this.shader.updateUniform("u_TextureWidth", primitive.splatTextureWidth);
        this.shader.updateUniform("u_Camera", this.currentCameraPosition);
        if (this.clippingPlanes !== undefined) {
            this.shader.updateUniform("u_ClippingPlanes", this.clippingPlanes);
        }

        this.webGl.context.enable(GL.BLEND);
        this.webGl.context.blendFuncSeparate(
            GL.ONE,
            GL.ONE_MINUS_SRC_ALPHA,
            GL.ONE,
            GL.ONE_MINUS_SRC_ALPHA
        );
        this.webGl.context.blendEquation(GL.FUNC_ADD);
        this.webGl.context.depthMask(false);

        let textureIndex = 0;

        let location = this.shader.getUniformLocation(primitive.positionTextureInfo.samplerName);
        this.webGl.setTexture(location, gltf, primitive.positionTextureInfo, textureIndex++);

        location = this.shader.getUniformLocation(primitive.rotationTextureInfo.samplerName);
        this.webGl.setTexture(location, gltf, primitive.rotationTextureInfo, textureIndex++);

        location = this.shader.getUniformLocation(primitive.scaleTextureInfo.samplerName);
        this.webGl.setTexture(location, gltf, primitive.scaleTextureInfo, textureIndex++);

        location = this.shader.getUniformLocation(primitive.opacityTextureInfo.samplerName);
        this.webGl.setTexture(location, gltf, primitive.opacityTextureInfo, textureIndex++);

        location = this.shader.getUniformLocation(primitive.shArray.samplerName);
        this.webGl.setTexture(location, gltf, primitive.shArray, textureIndex);

        this.webGl.context.bindBuffer(this.webGl.context.ARRAY_BUFFER, this.splatVBO);
        location = this.shader.getAttributeLocation("a_position");
        this.webGl.context.enableVertexAttribArray(location);
        this.webGl.context.vertexAttribPointer(location, 2, GL.FLOAT, false, 0, 0);
        this.webGl.context.bindBuffer(this.webGl.context.ARRAY_BUFFER, null);

        const sortOrder = primitive.getSortOrder(node);
        this.webGl.context.bindBuffer(this.webGl.context.ARRAY_BUFFER, this.currentSortBuffer);
        this.webGl.context.bufferData(
            this.webGl.context.ARRAY_BUFFER,
            sortOrder,
            this.webGl.context.DYNAMIC_DRAW
        );
        location = this.shader.getAttributeLocation("a_instance_sort_index");
        this.webGl.context.enableVertexAttribArray(location);
        this.webGl.context.vertexAttribIPointer(location, 1, GL.UNSIGNED_INT, 0, 0);
        this.webGl.context.vertexAttribDivisor(location, 1);
        this.webGl.context.bindBuffer(this.webGl.context.ARRAY_BUFFER, null);

        this.setClipDistancesEnabled(this.clippingPlanes !== undefined);

        this.webGl.context.drawArraysInstanced(GL.TRIANGLE_STRIP, 0, 4, sortOrder.length);

        this.setClipDistancesEnabled(false);

        this.webGl.context.vertexAttribDivisor(location, 0);
        this.webGl.context.disableVertexAttribArray(location);
        this.webGl.context.depthMask(true);
    }

    tonemapPass(state, aspectOffsetX, aspectOffsetY, aspectWidth, aspectHeight) {
        const gl = this.webGl.context;

        const fragDefines = [];
        this.pushFragParameterDefines(fragDefines, state);

        const fragHash = this.shaderCache.selectShader("tonemap_main.frag", fragDefines);
        const vertHash = this.shaderCache.selectShader("fullscreen.vert", []);
        if (!fragHash || !vertHash) return;
        const shader = this.shaderCache.getShaderProgram(fragHash, vertHash);
        if (!shader) return;

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(aspectOffsetX, aspectOffsetY, aspectWidth, aspectHeight);

        gl.useProgram(shader.program);
        shader.updateUniform("u_Exposure", state.renderingParameters.exposure);
        shader.updateUniform(
            "u_TextureSize",
            new Float32Array([this.currentWidth, this.currentHeight])
        );

        const hdrLoc = shader.getUniformLocation("u_MainSampler");
        gl.activeTexture(GL.TEXTURE0);
        gl.bindTexture(
            gl.TEXTURE_2D,
            this._floatingPointFramebuffer ? this.mainTextureHDR : this.mainTexture
        );
        gl.uniform1i(hdrLoc, 0);

        const tonemapLoc = shader.getUniformLocation("u_TonemapSampler");
        gl.activeTexture(GL.TEXTURE1);
        gl.bindTexture(GL.TEXTURE_2D, this.mainTonemapTexture);
        gl.uniform1i(tonemapLoc, 1);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.splatVBO);
        const posLoc = shader.getAttributeLocation("a_position");
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, GL.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);
        gl.drawArrays(GL.TRIANGLE_STRIP, 0, 4);

        gl.enable(gl.DEPTH_TEST);
        gl.disableVertexAttribArray(posLoc);
    }

    // Composites the splat isolation framebuffer onto the currently-bound mainFramebuffer.
    splatCompositePass(state, isLinear) {
        const gl = this.webGl.context;

        const fragDefines = [];
        this.pushFragParameterDefines(fragDefines, state);
        if (isLinear) {
            fragDefines.push("LINEAR_OUTPUT 1");
        }
        const fragHash = this.shaderCache.selectShader("splat_composite.frag", fragDefines);
        const vertHash = this.shaderCache.selectShader("fullscreen.vert", []);
        if (!fragHash || !vertHash) return;
        const shader = this.shaderCache.getShaderProgram(fragHash, vertHash);
        if (!shader) return;

        gl.useProgram(shader.program);

        const splatTex = this._floatingPointFramebuffer
            ? this.splatColorTextureHDR
            : this.splatColorTexture;
        const samplerLoc = shader.getUniformLocation("u_SplatSampler");
        gl.activeTexture(GL.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, splatTex ?? this.splatColorTexture);
        gl.uniform1i(samplerLoc, 0);

        shader.updateUniform("u_Exposure", state.renderingParameters.exposure);
        shader.updateUniform(
            "u_TextureSize",
            new Float32Array([this.currentWidth, this.currentHeight])
        );

        // Bind the fullscreen quad VBO (a_position attribute expected by fullscreen.vert).
        gl.bindBuffer(gl.ARRAY_BUFFER, this.splatVBO);
        const posLoc = shader.getAttributeLocation("a_position");
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, GL.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        gl.enable(gl.BLEND);
        this.webGl.context.blendFuncSeparate(
            GL.SRC_ALPHA,
            GL.ONE_MINUS_SRC_ALPHA,
            GL.ONE,
            GL.ONE_MINUS_SRC_ALPHA
        );
        this.webGl.context.blendEquation(GL.FUNC_ADD);

        // No depth test or depth write – this is a pure compositing pass.
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);

        gl.disable(gl.CULL_FACE);
        gl.drawArrays(GL.TRIANGLE_STRIP, 0, 4);

        // Restore state.
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.disableVertexAttribArray(posLoc);
    }

    // vertices with given material
    // prettier-ignore
    drawPrimitive(state, renderpassConfiguration, primitive, node, viewProjectionMatrix, sampledTextures, instanceOffset = undefined)
    {
        if (primitive.skip) return;
        if (node?.culled) return;

        // Every index below belongs to the document that owns this node, which is not the
        // root document once external assets are instantiated.
        const gltf = node?.ownerDocument ?? state.gltf;

        let material;
        // An unset variant matches no name, so the primitive keeps its base material.
        if(primitive.mappings !== undefined && gltf.extensions?.KHR_materials_variants.variants !== undefined)
        {
            const names = gltf.extensions.KHR_materials_variants.variants.map(obj => obj.name);
            const idx = names.indexOf(state.variant);
            let materialIdx = primitive.material;
            primitive.mappings.forEach(element => {
                if(element.variants.indexOf(idx) >= 0)
                {
                    materialIdx = element.material;
                }
            });
            material = gltf.materials[materialIdx];
        }
        else
        {
            material = gltf.materials[primitive.material];
        }

        //select shader permutation, compile and link program.

        let vertDefines = [];
        this.pushVertParameterDefines(
            vertDefines,
            state.renderingParameters,
            gltf,
            node,
            primitive,
            state.renderingParameters.debugOutput
        );
        vertDefines = primitive.defines.concat(vertDefines);
        if (instanceOffset !== undefined) {
            vertDefines.push("USE_INSTANCING 1");
        }
        if (material.textureTransforms.length > 0) {
            for (let i = 0; i < material.textureTransforms.length; i++) {
                if (material.textureTransforms[i] !== undefined && material.textureTransforms[i].key === "Normal") {
                    vertDefines.push("HAS_VERT_NORMAL_UV_TRANSFORM 1");
                    break;
                }
            }
        }

        let fragDefines = material.getDefines(state.renderingParameters).concat(vertDefines);
        if (renderpassConfiguration.linearOutput)
        {
            fragDefines.push("LINEAR_OUTPUT 1");
        }
        if (renderpassConfiguration.transmission)
        {
            fragDefines.push("TRANSMISSION_PASS 1");
        }
        const sampleBackface =
            sampledTextures?.transmissionBackfaceBaseColor !== undefined &&
            fragDefines.includes("MATERIAL_VOLUME 1") &&
            (fragDefines.includes("MATERIAL_TRANSMISSION 1") ||
                fragDefines.includes("MATERIAL_DIFFUSE_TRANSMISSION 1"));
        if (sampleBackface)
        {
            fragDefines.push("TRANSMISSION_BACKFACE 1");
        }
        if (this.drawsWireframe(state, primitive, renderpassConfiguration)) {
            fragDefines.push(`WIREFRAME_BRIGHTEN ${WIREFRAME_SURFACE_BRIGHTEN.toFixed(2)}`);
        }

        // POINTS, LINES, LINE_LOOP, LINE_STRIP
        if (primitive.mode < 4) {
            fragDefines.push("NOT_TRIANGLE 1");
            if (primitive.attributes?.NORMAL !== undefined && primitive.attributes?.TANGENT === undefined) {
                //Points or Lines with NORMAL but without TANGENT attributes SHOULD be rendered with standard lighting but ignoring any normal textures on the material.
                fragDefines = fragDefines.filter(e => e !== "HAS_NORMAL_MAP 1" && e !== "HAS_CLEARCOAT_NORMAL_MAP 1");
            }
        }

        this.pushFragParameterDefines(fragDefines, state);

        // Only the vertex stage clips, so this is pushed after the fragment defines are branched off.
        if (this.clippingPlanes !== undefined)
        {
            vertDefines.push("USE_CLIPPING 1");
        }
        
        const vertexShader = renderpassConfiguration.picking ? "picking.vert" : "primitive.vert";
        // Picking comes first: picking.vert only links with picking.frag, whatever the material.
        let fragmentShader = "pbr.frag";
        if (renderpassConfiguration.picking) {
            fragmentShader = "picking.frag";
        } else if (material.type === "SG") {
            fragmentShader = "specular_glossiness.frag";
        } else if (renderpassConfiguration.scatter) {
            fragmentShader = "scatter.frag";
        } else if (renderpassConfiguration.transmissionBackface) {
            fragmentShader = "transmission_backface.frag";
        }

        const fragmentHash = this.shaderCache.selectShader(fragmentShader, fragDefines);
        const vertexHash = this.shaderCache.selectShader(vertexShader, vertDefines);

        if (fragmentHash && vertexHash)
        {
            this.shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
        }

        if (this.shader === undefined)
        {
            return;
        }

        this.webGl.context.useProgram(this.shader.program);

        if (
            state.renderingParameters.usePunctual &&
            !renderpassConfiguration.picking
        ) {
            this.applyLights();
        }

        if (renderpassConfiguration.scatter) {
            this.webGl.context.uniform1i(this.shader.getUniformLocation("u_MaterialID"), renderpassConfiguration.drawID);
        }

        const worldTransform = node.worldTransform;
      
        const normalMatrix = mat4.create();
        mat4.invert(normalMatrix, node.worldTransform);
        mat4.transpose(normalMatrix, normalMatrix);

        // update model dependant matrices once per node
        this.shader.updateUniform("u_ViewProjectionMatrix", viewProjectionMatrix);
        this.shader.updateUniform("u_ModelMatrix", worldTransform);
        this.shader.updateUniform("u_NormalMatrix", normalMatrix);
        this.shader.updateUniform("u_Exposure", state.renderingParameters.exposure);
        this.shader.updateUniform("u_Camera", this.currentCameraPosition);
        // The channel names a set index in the file, which each primitive resolves against
        // its own slots, so primitives that number their sets differently each show the set
        // the author asked for. -1 when this primitive does not carry it.
        this.shader.updateUniform(
            "u_DebugUVSet",
            primitive.texCoordSlots.get(this.debugUVSetIndex) ?? -1
        );
        if (this.clippingPlanes !== undefined) {
            this.shader.updateUniform("u_ClippingPlanes", this.clippingPlanes);
        }
        if (
            renderpassConfiguration.picking ||
            state.renderingParameters.debugOutput === GltfState.DebugOutput.misc.PICKING_COLOR
        ) {
            this.shader.updateUniform("u_PickingColor", node.pickingColor);
        }

        this.updateAnimationUniforms(state, node, primitive);

        if (mat4.determinant(worldTransform) < 0.0)
        {
            this.webGl.context.frontFace(GL.CW);
        }
        else
        {
            this.webGl.context.frontFace(GL.CCW);
        }

        if (renderpassConfiguration.transmissionBackface)
        {
            this.webGl.context.enable(GL.CULL_FACE);
            this.webGl.context.cullFace(GL.FRONT);
        }
        else if (material.doubleSided || renderpassConfiguration.picking)
        {
            this.webGl.context.disable(GL.CULL_FACE);
            this.webGl.context.cullFace(GL.BACK);
        }
        else
        {
            this.webGl.context.enable(GL.CULL_FACE);
            this.webGl.context.cullFace(GL.BACK);
        }
    
        if (material.alphaMode === 'BLEND' && !renderpassConfiguration.picking && !renderpassConfiguration.transmissionBackface)
        {
            this.webGl.context.enable(GL.BLEND);
            this.webGl.context.blendFuncSeparate(GL.SRC_ALPHA, GL.ONE_MINUS_SRC_ALPHA, GL.ONE, GL.ONE_MINUS_SRC_ALPHA);
            this.webGl.context.blendEquation(GL.FUNC_ADD);
            this.webGl.context.depthMask(false);
        }
        else
        {
            this.webGl.context.disable(GL.BLEND);
            this.webGl.context.depthMask(true);
        }
        

        const drawIndexed = primitive.indices !== undefined;
        if (drawIndexed)
        {
            if (!this.webGl.setIndices(gltf, primitive.indices))
            {
                return;
            }
        }

        let vertexCount = 0;
        for (const attribute of primitive.glAttributes)
        {
            if (renderpassConfiguration.picking && (attribute.attribute !== "POSITION" || attribute.attribute.startsWith("JOINTS") || attribute.attribute.startsWith("WEIGHTS"))) {
                continue;
            }
            const gltfAccessor = gltf.accessors[attribute.accessor];
            vertexCount = gltfAccessor.count;

            const location = this.shader.getAttributeLocation(attribute.name);
            if (location === null)
            {
                continue; // only skip this attribute
            }
            if (!this.webGl.enableAttribute(gltf, location, gltfAccessor))
            {
                return; // skip this primitive
            }
        }

        if (instanceOffset !== undefined) {
            this.enableInstanceAttributes(instanceOffset);
        }

        // Update material uniforms
        material.updateTextureTransforms(this.shader);

        // glTF 2.1 texture coordinate sets need not start at 0 or be consecutive, so a
        // material's texCoord index is translated into the shader slot this primitive
        // actually carries it in.
        const uvSet = (textureInfo) => primitive.mapTexCoord(textureInfo?.texCoord);

        this.shader.updateUniform("u_EmissiveFactor", jsToGl(material.emissiveFactor));
        this.shader.updateUniform("u_AlphaCutoff", material.alphaCutoff);

        this.shader.updateUniform("u_NormalScale", material.normalTexture?.scale);
        this.shader.updateUniform("u_NormalUVSet", uvSet(material.normalTexture));

        this.shader.updateUniform("u_OcclusionStrength", material.occlusionTexture?.strength);
        this.shader.updateUniform("u_OcclusionUVSet", uvSet(material.occlusionTexture));

        this.shader.updateUniform("u_EmissiveUVSet", uvSet(material.emissiveTexture));

        this.shader.updateUniform("u_BaseColorUVSet", uvSet(material.pbrMetallicRoughness?.baseColorTexture));
        
        this.shader.updateUniform("u_MetallicRoughnessUVSet", uvSet(material.pbrMetallicRoughness?.metallicRoughnessTexture));
        this.shader.updateUniform("u_MetallicFactor", material.pbrMetallicRoughness?.metallicFactor);
        this.shader.updateUniform("u_RoughnessFactor", material.pbrMetallicRoughness?.roughnessFactor);
        this.shader.updateUniform("u_BaseColorFactor", jsToGl(material.pbrMetallicRoughness?.baseColorFactor));

        this.shader.updateUniform("u_AnisotropyUVSet", uvSet(material.extensions?.KHR_materials_anisotropy?.anisotropyTexture));

        const factor = material.extensions?.KHR_materials_anisotropy?.anisotropyStrength;
        const rotation = material.extensions?.KHR_materials_anisotropy?.anisotropyRotation;
        const anisotropy =  vec3.fromValues(Math.cos(rotation ?? 0), Math.sin(rotation ?? 0), factor ?? 0.0);
        this.shader.updateUniform("u_Anisotropy", anisotropy);

        this.shader.updateUniform("u_ClearcoatFactor", material.extensions?.KHR_materials_clearcoat?.clearcoatFactor);
        this.shader.updateUniform("u_ClearcoatRoughnessFactor", material.extensions?.KHR_materials_clearcoat?.clearcoatRoughnessFactor);
        this.shader.updateUniform("u_ClearcoatUVSet", uvSet(material.extensions?.KHR_materials_clearcoat?.clearcoatTexture));
        this.shader.updateUniform("u_ClearcoatRoughnessUVSet", uvSet(material.extensions?.KHR_materials_clearcoat?.clearcoatRoughnessTexture));
        this.shader.updateUniform("u_ClearcoatNormalUVSet", uvSet(material.extensions?.KHR_materials_clearcoat?.clearcoatNormalTexture));
        this.shader.updateUniform("u_ClearcoatNormalScale", material.extensions?.KHR_materials_clearcoat?.clearcoatNormalTexture?.scale);

        this.shader.updateUniform("u_Dispersion", material.extensions?.KHR_materials_dispersion?.dispersion);

        this.shader.updateUniform("u_EmissiveStrength", material.emissiveStrength);

        this.shader.updateUniform("u_Ior", material.extensions?.KHR_materials_ior?.ior);

        this.shader.updateUniform("u_IridescenceFactor", material.extensions?.KHR_materials_iridescence?.iridescenceFactor);
        this.shader.updateUniform("u_IridescenceIor", material.extensions?.KHR_materials_iridescence?.iridescenceIor);
        this.shader.updateUniform("u_IridescenceThicknessMaximum", material.extensions?.KHR_materials_iridescence?.iridescenceThicknessMaximum);
        this.shader.updateUniform("u_IridescenceUVSet", uvSet(material.extensions?.KHR_materials_iridescence?.iridescenceTexture));
        this.shader.updateUniform("u_IridescenceThicknessUVSet", uvSet(material.extensions?.KHR_materials_iridescence?.iridescenceThicknessTexture));
        this.shader.updateUniform("u_IridescenceThicknessMinimum", material.extensions?.KHR_materials_iridescence?.iridescenceThicknessMinimum);

        this.shader.updateUniform("u_RetroreflectionFactor", material.extensions?.KHR_materials_retroreflection?.retroreflectionFactor);
        this.shader.updateUniform("u_RetroreflectionUVSet", uvSet(material.extensions?.KHR_materials_retroreflection?.retroreflectionTexture));

        this.shader.updateUniform("u_SheenRoughnessFactor", material.extensions?.KHR_materials_sheen?.sheenRoughnessFactor);
        this.shader.updateUniform("u_SheenColorFactor", jsToGl(material.extensions?.KHR_materials_sheen?.sheenColorFactor));
        this.shader.updateUniform("u_SheenRoughnessUVSet", uvSet(material.extensions?.KHR_materials_sheen?.sheenRoughnessTexture));
        this.shader.updateUniform("u_SheenColorUVSet", uvSet(material.extensions?.KHR_materials_sheen?.sheenColorTexture));
        
        this.shader.updateUniform("u_KHR_materials_specular_specularColorFactor", jsToGl(material.extensions?.KHR_materials_specular?.specularColorFactor));
        this.shader.updateUniform("u_KHR_materials_specular_specularFactor", material.extensions?.KHR_materials_specular?.specularFactor);
        this.shader.updateUniform("u_SpecularUVSet", uvSet(material.extensions?.KHR_materials_specular?.specularTexture));
        this.shader.updateUniform("u_SpecularColorUVSet", uvSet(material.extensions?.KHR_materials_specular?.specularColorTexture));

        this.shader.updateUniform("u_TransmissionFactor", material.extensions?.KHR_materials_transmission?.transmissionFactor);
        this.shader.updateUniform("u_TransmissionUVSet", uvSet(material.extensions?.KHR_materials_transmission?.transmissionTexture));

        this.shader.updateUniform("u_AttenuationColor", jsToGl(material.extensions?.KHR_materials_volume?.attenuationColor));
        this.shader.updateUniform("u_AttenuationDistance", material.extensions?.KHR_materials_volume?.attenuationDistance);
        this.shader.updateUniform("u_ThicknessFactor", material.extensions?.KHR_materials_volume?.thicknessFactor);
        this.shader.updateUniform("u_ThicknessUVSet", uvSet(material.extensions?.KHR_materials_volume?.thicknessTexture));

        this.shader.updateUniform("u_DiffuseTransmissionFactor", material.extensions?.KHR_materials_diffuse_transmission?.diffuseTransmissionFactor);
        this.shader.updateUniform("u_DiffuseTransmissionColorFactor", jsToGl(material.extensions?.KHR_materials_diffuse_transmission?.diffuseTransmissionColorFactor));
        this.shader.updateUniform("u_DiffuseTransmissionUVSet", uvSet(material.extensions?.KHR_materials_diffuse_transmission?.diffuseTransmissionTexture));
        this.shader.updateUniform("u_DiffuseTransmissionColorUVSet", uvSet(material.extensions?.KHR_materials_diffuse_transmission?.diffuseTransmissionColorTexture));

        this.shader.updateUniform("u_DiffuseFactor", jsToGl(material.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseFactor));
        this.shader.updateUniform("u_SpecularFactor", jsToGl(material.extensions?.KHR_materials_pbrSpecularGlossiness?.specularFactor));
        this.shader.updateUniform("u_GlossinessFactor", material.extensions?.KHR_materials_pbrSpecularGlossiness?.glossinessFactor);
        this.shader.updateUniform("u_SpecularGlossinessUVSet", uvSet(material.extensions?.KHR_materials_pbrSpecularGlossiness?.specularGlossinessTexture));
        this.shader.updateUniform("u_DiffuseUVSet", uvSet(material.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture));

        this.shader.updateUniform("u_ScatterStrengthFactor", material.extensions?.KHR_materials_scatter?.scatterStrengthFactor);
        this.shader.updateUniform("u_ScatterStrengthUVSet", material.extensions?.KHR_materials_scatter?.scatterStrengthTexture?.texCoord);
        this.shader.updateUniform("u_ScatterAnisotropy", material.extensions?.KHR_materials_scatter?.scatterAnisotropy);
        this.shader.updateUniform("u_MultiScatterColorFactor", jsToGl(material.extensions?.KHR_materials_scatter?.multiscatterColorFactor));
        this.shader.updateUniform("u_MultiScatterColorUVSet", material.extensions?.KHR_materials_scatter?.multiscatterColorTexture?.texCoord);
    
        let textureIndex = 0;
        for (; textureIndex < material.textures.length; ++textureIndex)
        {
            let info = material.textures[textureIndex];
            const location = this.shader.getUniformLocation(info.samplerName);
            if (!this.webGl.setTexture(location, gltf, info, textureIndex))
            {
                continue;
            }
        }


        textureIndex = this.applyAnimationTextures(state, node, primitive, textureIndex);

        if (!renderpassConfiguration.picking) {
            let textureCount = textureIndex;

            textureCount = this.applyEnvironmentMap(state, textureCount);


            if (state.environment !== undefined)
            {
                this.webGl.setTexture(this.shader.getUniformLocation("u_SheenELUT"), state.environment, state.environment.sheenELUT, textureCount++);
            }

	        if (material.hasScatter && sampledTextures?.scatterSampleTexture !== undefined)
	        {
	            this.webGl.context.activeTexture(GL.TEXTURE0 + textureCount);
	            this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, sampledTextures.scatterSampleTexture);
	            this.webGl.context.uniform1i(this.shader.getUniformLocation("u_ScatterFramebufferSampler"), textureCount);
	            textureCount++;
	
	            this.webGl.context.activeTexture(GL.TEXTURE0 + textureCount);
	            this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, sampledTextures.scatterDepthSampleTexture);
	            this.webGl.context.uniform1i(this.shader.getUniformLocation("u_ScatterDepthFramebufferSampler"), textureCount);
	            textureCount++;

	            this.webGl.context.uniform1f(this.shader.getUniformLocation("u_MinRadius"), gltfMaterial.scatterMinRadius);
	            this.webGl.context.uniform2i(this.shader.getUniformLocation("u_FramebufferSize"), renderpassConfiguration.frameBufferSize[0], renderpassConfiguration.frameBufferSize[1]);
	            this.webGl.context.uniformMatrix4fv(this.shader.getUniformLocation("u_ViewMatrix"),false, this.viewMatrix);
	            this.webGl.context.uniformMatrix4fv(this.shader.getUniformLocation("u_ProjectionMatrix"),false, this.projMatrix);
	
	            this.shader.updateUniformArray("u_ScatterSamples", gltfMaterial.scatterSamples);
	        }
	
	        if (sampleBackface)
	        {
	            const gl = this.webGl.context;
	            gl.activeTexture(GL.TEXTURE0 + textureCount);
	            gl.bindTexture(gl.TEXTURE_2D, sampledTextures.transmissionBackfaceBaseColor);
	            gl.uniform1i(this.shader.getUniformLocation("u_TransmissionBackfaceBaseColorSampler"), textureCount);
	            textureCount++;

	            gl.activeTexture(GL.TEXTURE0 + textureCount);
	            gl.bindTexture(gl.TEXTURE_2D, sampledTextures.transmissionBackfaceDiffuseTransmission);
	            gl.uniform1i(this.shader.getUniformLocation("u_TransmissionBackfaceDiffuseTransmissionSampler"), textureCount);
	            textureCount++;

	            gl.uniformMatrix4fv(this.shader.getUniformLocation("u_ModelMatrix"), false, worldTransform);
	            gl.uniformMatrix4fv(this.shader.getUniformLocation("u_ViewMatrix"), false, this.viewMatrix);
	            gl.uniformMatrix4fv(this.shader.getUniformLocation("u_ProjectionMatrix"), false, this.projMatrix);
	        }

	        if(sampledTextures?.transmissionSampleTexture !== undefined &&
	            state.environment &&
	            state.renderingParameters.enabledExtensions.KHR_materials_transmission)
	        {
	            this.webGl.context.activeTexture(GL.TEXTURE0 + textureCount);
	            this.webGl.context.bindTexture(this.webGl.context.TEXTURE_2D, this.opaqueRenderTexture);
	            this.webGl.context.uniform1i(this.shader.getUniformLocation("u_TransmissionFramebufferSampler"), textureCount);
	
	            this.webGl.context.uniform2i(this.shader.getUniformLocation("u_TransmissionFramebufferSize"), this.opaqueFramebufferWidth, this.opaqueFramebufferHeight);
	
	            this.webGl.context.uniformMatrix4fv(this.shader.getUniformLocation("u_ModelMatrix"),false, worldTransform);
	            this.webGl.context.uniformMatrix4fv(this.shader.getUniformLocation("u_ViewMatrix"),false, this.viewMatrix);
	            this.webGl.context.uniformMatrix4fv(this.shader.getUniformLocation("u_ProjectionMatrix"),false, this.projMatrix);
	        }
	    }

        this.setClipDistancesEnabled(this.clippingPlanes !== undefined);

        if (drawIndexed)
        {
            const indexAccessor = gltf.accessors[primitive.indices];
            if (instanceOffset !== undefined) {
                this.webGl.context.drawElementsInstanced(primitive.mode, indexAccessor.count, indexAccessor.componentType, 0, instanceOffset.length);
            } else {
                this.webGl.context.drawElements(primitive.mode, indexAccessor.count, indexAccessor.componentType, 0);
            }
        }
        else
        {
            if (instanceOffset !== undefined) {
                this.webGl.context.drawArraysInstanced(primitive.mode, 0, vertexCount, instanceOffset.length);
            } else {
                this.webGl.context.drawArrays(primitive.mode, 0, vertexCount);
            }
        }

        // No other pass writes gl_ClipDistance, so leaving these on would clip the
        // background and the fullscreen passes by undefined values.
        this.setClipDistancesEnabled(false);

        for (const attribute of primitive.glAttributes)
        {
            if (renderpassConfiguration.picking && (attribute.attribute !== "POSITION" || attribute.attribute.startsWith("JOINTS") || attribute.attribute.startsWith("WEIGHTS"))) {
                continue;
            }
            const location = this.shader.getAttributeLocation(attribute.name);
            if (location === null)
            {
                continue; // skip this attribute
            }
            this.webGl.context.disableVertexAttribArray(location);
        }
        if (instanceOffset !== undefined) {
            this.disableInstanceAttributes();
        }

        if (this.drawsWireframe(state, primitive, renderpassConfiguration)) {
            this.drawWireframe(state, primitive, node, viewProjectionMatrix, instanceOffset);
        }
    }

    drawsWireframe(state, primitive, renderpassConfiguration) {
        return (
            state.renderingParameters.wireframe &&
            this.webGl.polygonModeExtension !== undefined &&
            primitive.mode >= GL.TRIANGLES &&
            !renderpassConfiguration.picking &&
            !renderpassConfiguration.scatter &&
            !renderpassConfiguration.transmission
        );
    }

    /// Draws the triangle edges of a primitive as black lines on top of the already rendered surface.
    drawWireframe(state, primitive, node, viewProjectionMatrix, instanceOffset = undefined) {
        const gl = this.webGl.context;
        const gltf = node.ownerDocument ?? state.gltf;

        let vertDefines = [];
        this.pushVertParameterDefines(
            vertDefines,
            state.renderingParameters,
            gltf,
            node,
            primitive,
            state.renderingParameters.debugOutput
        );
        vertDefines = primitive.defines.concat(vertDefines);
        if (instanceOffset !== undefined) {
            vertDefines.push("USE_INSTANCING 1");
        }
        if (this.clippingPlanes !== undefined) {
            vertDefines.push("USE_CLIPPING 1");
        }
        vertDefines.push("USE_WIREFRAME 1");

        const vertexHash = this.shaderCache.selectShader("primitive.vert", vertDefines);
        const fragmentHash = this.shaderCache.selectShader("wireframe.frag", []);
        if (!vertexHash || !fragmentHash) {
            return;
        }
        this.shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
        if (this.shader === undefined) {
            return;
        }
        gl.useProgram(this.shader.program);

        const worldTransform = node.worldTransform;
        const normalMatrix = mat4.create();
        mat4.invert(normalMatrix, worldTransform);
        mat4.transpose(normalMatrix, normalMatrix);

        this.shader.updateUniform("u_ViewProjectionMatrix", viewProjectionMatrix);
        this.shader.updateUniform("u_ModelMatrix", worldTransform);
        this.shader.updateUniform("u_NormalMatrix", normalMatrix);
        this.shader.updateUniform("u_WireframeColor", vec4.fromValues(0, 0, 0, 1));
        this.shader.updateUniform("u_DepthBias", WIREFRAME_DEPTH_BIAS);
        if (this.clippingPlanes !== undefined) {
            this.shader.updateUniform("u_ClippingPlanes", this.clippingPlanes);
        }
        this.updateAnimationUniforms(state, node, primitive);
        this.applyAnimationTextures(state, node, primitive, 0);

        let indexAccessor = undefined;
        if (primitive.indices !== undefined) {
            if (!this.webGl.setIndices(gltf, primitive.indices)) {
                return;
            }
            indexAccessor = gltf.accessors[primitive.indices];
        }

        const enabledLocations = [];
        for (const attribute of primitive.glAttributes) {
            const location = this.shader.attributes.get(attribute.name);
            if (location === undefined) {
                continue;
            }
            const gltfAccessor = gltf.accessors[attribute.accessor];
            if (!this.webGl.enableAttribute(gltf, location, gltfAccessor)) {
                enabledLocations.forEach((l) => gl.disableVertexAttribArray(l));
                return;
            }
            enabledLocations.push(location);
        }
        if (instanceOffset !== undefined) {
            this.enableInstanceAttributes(instanceOffset);
        }

        const polygonMode = this.webGl.polygonModeExtension;
        gl.disable(GL.BLEND);
        gl.depthMask(false);
        polygonMode.polygonModeWEBGL(GL.FRONT_AND_BACK, polygonMode.LINE_WEBGL);
        this.setClipDistancesEnabled(this.clippingPlanes !== undefined);

        if (indexAccessor !== undefined) {
            const { count, componentType } = indexAccessor;
            if (instanceOffset !== undefined) {
                gl.drawElementsInstanced(
                    primitive.mode,
                    count,
                    componentType,
                    0,
                    instanceOffset.length
                );
            } else {
                gl.drawElements(primitive.mode, count, componentType, 0);
            }
        } else {
            const vertexCount = gltf.accessors[primitive.attributes.POSITION].count;
            if (instanceOffset !== undefined) {
                gl.drawArraysInstanced(primitive.mode, 0, vertexCount, instanceOffset.length);
            } else {
                gl.drawArrays(primitive.mode, 0, vertexCount);
            }
        }

        this.setClipDistancesEnabled(false);
        polygonMode.polygonModeWEBGL(GL.FRONT_AND_BACK, polygonMode.FILL_WEBGL);
        gl.depthMask(true);
        enabledLocations.forEach((l) => gl.disableVertexAttribArray(l));
        if (instanceOffset !== undefined) {
            this.disableInstanceAttributes();
        }
    }

    enableInstanceAttributes(instanceOffset) {
        const gl = this.webGl.context;
        const location = this.shader.getAttributeLocation("a_instance_model_matrix");
        if (this.instanceBuffer === undefined) {
            this.instanceBuffer = gl.createBuffer();
        }
        gl.bindBuffer(GL.ARRAY_BUFFER, this.instanceBuffer);
        const data = new Float32Array(instanceOffset.length * 16);
        instanceOffset.forEach((element, index) => {
            data.set(element, 16 * index);
        });
        gl.bufferData(GL.ARRAY_BUFFER, data, GL.DYNAMIC_DRAW);
        for (let i = 0; i < 4; i++) {
            gl.enableVertexAttribArray(location + i);
            gl.vertexAttribPointer(location + i, 4, GL.FLOAT, GL.FALSE, 4 * 16, 4 * 4 * i);
            gl.vertexAttribDivisor(location + i, 1);
        }
    }

    disableInstanceAttributes() {
        const gl = this.webGl.context;
        const location = this.shader.getAttributeLocation("a_instance_model_matrix");
        for (let i = 0; i < 4; i++) {
            gl.vertexAttribDivisor(location + i, 0);
            gl.disableVertexAttribArray(location + i);
        }
    }

    /// Binds the morph target and joint textures, starting at the given texture unit. Returns the next free unit.
    applyAnimationTextures(state, node, primitive, textureIndex) {
        const gltf = node.ownerDocument ?? state.gltf;
        if (primitive.morphTargetTextureInfo !== undefined) {
            const location = this.shader.getUniformLocation(
                primitive.morphTargetTextureInfo.samplerName
            );
            this.webGl.setTexture(location, gltf, primitive.morphTargetTextureInfo, textureIndex); // binds texture and sampler
            textureIndex++;
        }

        if (
            state.renderingParameters.skinning &&
            node.skin !== undefined &&
            primitive.hasWeights &&
            primitive.hasJoints
        ) {
            const skin = gltf.skins[node.skin];
            const location = this.shader.getUniformLocation(skin.jointTextureInfo.samplerName);
            this.webGl.setTexture(location, gltf, skin.jointTextureInfo, textureIndex); // binds texture and sampler
            textureIndex++;
        }

        return textureIndex;
    }

    /// Compute a list of lights instantiated by one or more nodes as a list of node-light tuples.
    getVisibleLights(gltf, nodes) {
        let nodeLights = [];

        for (const node of nodes) {
            const lightIndex = node.extensions?.KHR_lights_punctual?.light;
            if (lightIndex === undefined) {
                continue;
            }
            // A light inside an external asset is declared by that asset, not the root.
            const owner = node.ownerDocument ?? gltf;
            const light = owner.extensions?.KHR_lights_punctual?.lights[lightIndex];
            nodeLights.push([node, light]);
        }

        return nodeLights;
    }

    /// Draws wireframe gizmos for cameras, lights, skeletal joints and mesh
    /// bounds, according to the renderingParameters gizmo toggles.
    drawDebugGizmos(state) {
        const gltf = state.gltf;
        const parameters = state.renderingParameters;
        if (
            gltf === undefined ||
            !(
                parameters.cameraGizmos ||
                parameters.lightGizmos ||
                parameters.jointGizmos ||
                parameters.aabbGizmos
            )
        ) {
            return;
        }

        const gizmos = []; // { modelMatrix, color, lines }

        if (parameters.cameraGizmos) {
            for (const node of this.nodes) {
                if (node.camera === undefined) {
                    continue;
                }
                const camera = gltf.cameras[node.camera];
                if (camera !== undefined) {
                    gizmos.push({
                        modelMatrix: node.worldTransform,
                        color: GIZMO_CAMERA_COLOR,
                        lines: createCameraGizmoLines(
                            camera,
                            this.currentWidth / this.currentHeight
                        )
                    });
                }
            }
        }

        if (parameters.lightGizmos) {
            for (const node of this.nodes) {
                const lightIndex = node.extensions?.KHR_lights_punctual?.light;
                if (lightIndex === undefined) {
                    continue;
                }
                const light = gltf.extensions?.KHR_lights_punctual?.lights[lightIndex];
                if (light !== undefined) {
                    const color = light.color ?? [1, 1, 1];
                    gizmos.push({
                        modelMatrix: node.worldTransform,
                        color: vec4.fromValues(color[0], color[1], color[2], 1.0),
                        lines: createLightGizmoLines(light)
                    });
                }
            }
        }

        if (parameters.jointGizmos) {
            this.collectJointGizmos(gltf, gizmos);
        }

        if (parameters.aabbGizmos) {
            this.collectAabbGizmos(gltf, gizmos);
        }

        if (gizmos.length === 0) {
            return;
        }

        const vertexDefines = this.clippingPlanes !== undefined ? ["USE_CLIPPING 1"] : [];
        const fragmentHash = this.shaderCache.selectShader("simple.frag", []);
        const vertexHash = this.shaderCache.selectShader("picking.vert", vertexDefines);
        this.shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
        if (this.shader === undefined) {
            return;
        }

        const gl = this.webGl.context;
        gl.useProgram(this.shader.program);

        const location = this.shader.getAttributeLocation("a_position");
        if (location === null || location < 0) {
            return;
        }

        this.shader.updateUniform("u_ViewProjectionMatrix", this.viewProjectionMatrix);
        this.shader.updateUniform("u_ModelMatrix", mat4.create());
        if (this.clippingPlanes !== undefined) {
            this.shader.updateUniform("u_ClippingPlanes", this.clippingPlanes);
        }

        if (this.debugGizmoBuffer === undefined) {
            this.debugGizmoBuffer = gl.createBuffer();
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, this.debugGizmoBuffer);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);

        // Draw the gizmos on top of the rendered scene so they stay visible.
        gl.disable(gl.DEPTH_TEST);

        // The main framebuffer has two color attachments (colour + tonemap flag),
        // but simple.frag only writes the colour output. Restrict the active draw
        // buffer for this line pass, then restore it below.
        gl.drawBuffers([gl.COLOR_ATTACHMENT0]);

        this.setClipDistancesEnabled(this.clippingPlanes !== undefined);

        for (const gizmo of gizmos) {
            this.shader.updateUniform("u_ModelMatrix", gizmo.modelMatrix);
            this.shader.updateUniform("u_Color", gizmo.color);

            gl.bufferData(gl.ARRAY_BUFFER, gizmo.lines, gl.STATIC_DRAW);
            gl.drawArrays(gl.LINES, 0, gizmo.lines.length / 3);
        }

        this.setClipDistancesEnabled(false);

        gl.disableVertexAttribArray(location);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.enable(gl.DEPTH_TEST);
    }

    /// Collects joint markers and parent-child connection lines for all skins.
    collectJointGizmos(gltf, gizmos) {
        // Skins belong to the document that declares them, so an instantiated external
        // asset contributes its own joints and connections in addition to the root's.
        const documents = new Set([gltf]);
        for (const node of this.nodes ?? []) {
            if (node.ownerDocument !== undefined) {
                documents.add(node.ownerDocument);
            }
        }

        const connections = [];
        const marked = new Set();

        for (const document of documents) {
            if (document.skins === undefined || document.skins.length === 0) {
                continue;
            }

            // Build a child -> parent lookup across this document's node hierarchy.
            const parentOf = new Map();
            for (let i = 0; i < document.nodes.length; ++i) {
                for (const child of document.nodes[i].children) {
                    parentOf.set(child, i);
                }
            }

            for (const skin of document.skins) {
                const joints = new Set(skin.joints);
                if (skin.skeleton !== undefined) {
                    joints.add(skin.skeleton);
                }

                for (const jointIndex of joints) {
                    const joint = document.nodes[jointIndex];
                    const transform = joint.worldTransform;

                    if (!marked.has(joint)) {
                        marked.add(joint);
                        gizmos.push({
                            modelMatrix: transform,
                            color: GIZMO_JOINT_COLOR,
                            lines: createJointMarkerLines()
                        });
                    }

                    const parent = parentOf.get(jointIndex);
                    if (parent !== undefined && joints.has(parent)) {
                        const from = vec3.create();
                        const to = vec3.create();
                        mat4.getTranslation(from, document.nodes[parent].worldTransform);
                        mat4.getTranslation(to, transform);
                        connections.push(from[0], from[1], from[2], to[0], to[1], to[2]);
                    }
                }
            }
        }

        if (connections.length > 0) {
            gizmos.push({
                modelMatrix: mat4.create(),
                color: GIZMO_JOINT_COLOR,
                lines: new Float32Array(connections)
            });
        }
    }

    /// Collects the local-space AABB of every visible mesh node, transformed into
    /// world space by the node's transform so it is not necessarily axis aligned.
    collectAabbGizmos(gltf, gizmos) {
        const min = vec3.create();
        const max = vec3.create();

        for (const node of this.nodes) {
            if (node.mesh === undefined) {
                continue;
            }
            // Mesh and accessor indices resolve against the document that owns the node,
            // not the root document, when the node came from an instantiated external asset.
            const owner = node.ownerDocument ?? gltf;
            const mesh = owner.meshes[node.mesh];
            if (mesh?.primitives === undefined) {
                continue;
            }

            vec3.set(min, Infinity, Infinity, Infinity);
            vec3.set(max, -Infinity, -Infinity, -Infinity);
            let hasBounds = false;

            for (const primitive of mesh.primitives) {
                const positionAttribute = primitive.glAttributes.find(
                    (attribute) => attribute.attribute === "POSITION"
                );
                if (positionAttribute === undefined) {
                    continue;
                }
                const accessor = owner.accessors[positionAttribute.accessor];
                if (accessor?.min === undefined || accessor?.max === undefined) {
                    continue;
                }
                vec3.min(min, min, accessor.min);
                vec3.max(max, max, accessor.max);
                hasBounds = true;
            }

            if (!hasBounds) {
                continue;
            }

            // Draw the box in the mesh's local space and transform it by the node's world
            // transform, so the gizmo is the true (possibly rotated) AABB rather than the
            // axis-aligned bounding box of the transformed corners.
            const lines = [];
            appendBoxLines(lines, min, max);
            gizmos.push({
                modelMatrix: node.worldTransform,
                color: GIZMO_AABB_COLOR,
                lines: new Float32Array(lines)
            });
        }
    }

    updateSkin(state, node) {
        if (state.renderingParameters.skinning && node.ownerDocument.skins !== undefined) {
            const skin = node.ownerDocument.skins[node.skin];
            skin.computeJoints(node.ownerDocument, this.webGl.context);
        }
    }

    pushVertParameterDefines(vertDefines, parameters, gltf, node, primitive, debugOutput) {
        // skinning
        if (
            parameters.skinning &&
            node.skin !== undefined &&
            primitive.hasWeights &&
            primitive.hasJoints
        ) {
            vertDefines.push("USE_SKINNING 1");
        }

        // morphing
        if (parameters.morphing && node.mesh !== undefined && primitive.targets.length > 0) {
            const weights = node.getWeights(gltf);
            if (weights !== undefined && weights.length > 0) {
                vertDefines.push("USE_MORPHING 1");
                vertDefines.push("WEIGHT_COUNT " + weights.length);
            }
        }

        vertDefines.push("DEBUG_VERT_NONE 0");
        vertDefines.push("DEBUG_VERT_TANGENT_W 1");
        if (debugOutput == GltfState.DebugOutput.shading.TANGENTW) {
            vertDefines.push("DEBUG_VERT DEBUG_VERT_TANGENT_W");
        } else {
            vertDefines.push("DEBUG_VERT DEBUG_VERT_NONE");
        }
    }

    updateAnimationUniforms(state, node, primitive) {
        if (
            state.renderingParameters.morphing &&
            node.mesh !== undefined &&
            primitive.targets.length > 0
        ) {
            const weights = node.getWeights(node.ownerDocument ?? state.gltf);
            if (weights !== undefined && weights.length > 0) {
                this.shader.updateUniformArray("u_morphWeights", weights);
            }
        }
    }

    pushFragParameterDefines(fragDefines, state) {
        if (state.renderingParameters.usePunctual) {
            fragDefines.push("USE_PUNCTUAL 1");
            fragDefines.push(`LIGHT_COUNT ${this.visibleLights.length}`);
        }

        if (state.renderingParameters.useIBL && state.environment) {
            fragDefines.push("USE_IBL 1");
        }

        switch (state.renderingParameters.toneMap) {
            case GltfState.ToneMaps.KHR_PBR_NEUTRAL:
                fragDefines.push("TONEMAP_KHR_PBR_NEUTRAL 1");
                break;
            case GltfState.ToneMaps.ACES_NARKOWICZ:
                fragDefines.push("TONEMAP_ACES_NARKOWICZ 1");
                break;
            case GltfState.ToneMaps.ACES_HILL:
                fragDefines.push("TONEMAP_ACES_HILL 1");
                break;
            case GltfState.ToneMaps.ACES_HILL_EXPOSURE_BOOST:
                fragDefines.push("TONEMAP_ACES_HILL_EXPOSURE_BOOST 1");
                break;
            case GltfState.ToneMaps.NONE:
            default:
                fragDefines.push("TONEMAP_NONE 1");
                break;
        }

        let debugOutputMapping = [
            { debugOutput: GltfState.DebugOutput.NONE, shaderDefine: "DEBUG_NONE" },

            {
                debugOutput: GltfState.DebugOutput.shading.WORLDSPACENORMAL,
                shaderDefine: "DEBUG_NORMAL_SHADING"
            },
            {
                debugOutput: GltfState.DebugOutput.generic.NORMAL,
                shaderDefine: "DEBUG_NORMAL_TEXTURE"
            },
            {
                debugOutput: GltfState.DebugOutput.shading.GEOMETRYNORMAL,
                shaderDefine: "DEBUG_NORMAL_GEOMETRY"
            },
            { debugOutput: GltfState.DebugOutput.shading.TANGENT, shaderDefine: "DEBUG_TANGENT" },
            {
                debugOutput: GltfState.DebugOutput.shading.TANGENTW,
                shaderDefine: "DEBUG_TANGENT_W"
            },
            {
                debugOutput: GltfState.DebugOutput.shading.BITANGENT,
                shaderDefine: "DEBUG_BITANGENT"
            },
            { debugOutput: GltfState.DebugOutput.generic.ALPHA, shaderDefine: "DEBUG_ALPHA" },
            {
                debugOutput: GltfState.DebugOutput.generic.OCCLUSION,
                shaderDefine: "DEBUG_OCCLUSION"
            },
            { debugOutput: GltfState.DebugOutput.generic.EMISSIVE, shaderDefine: "DEBUG_EMISSIVE" },
            {
                debugOutput: GltfState.DebugOutput.misc.PICKING_COLOR,
                shaderDefine: "DEBUG_PICKING_COLOR"
            },

            { debugOutput: GltfState.DebugOutput.mr.BASECOLOR, shaderDefine: "DEBUG_BASE_COLOR" },
            { debugOutput: GltfState.DebugOutput.mr.ROUGHNESS, shaderDefine: "DEBUG_ROUGHNESS" },
            { debugOutput: GltfState.DebugOutput.mr.METALLIC, shaderDefine: "DEBUG_METALLIC" },

            {
                debugOutput: GltfState.DebugOutput.clearcoat.CLEARCOAT_FACTOR,
                shaderDefine: "DEBUG_CLEARCOAT_FACTOR"
            },
            {
                debugOutput: GltfState.DebugOutput.clearcoat.CLEARCOAT_ROUGHNESS,
                shaderDefine: "DEBUG_CLEARCOAT_ROUGHNESS"
            },
            {
                debugOutput: GltfState.DebugOutput.clearcoat.CLEARCOAT_NORMAL,
                shaderDefine: "DEBUG_CLEARCOAT_NORMAL"
            },

            {
                debugOutput: GltfState.DebugOutput.sheen.SHEEN_COLOR,
                shaderDefine: "DEBUG_SHEEN_COLOR"
            },
            {
                debugOutput: GltfState.DebugOutput.sheen.SHEEN_ROUGHNESS,
                shaderDefine: "DEBUG_SHEEN_ROUGHNESS"
            },

            {
                debugOutput: GltfState.DebugOutput.specular.SPECULAR_FACTOR,
                shaderDefine: "DEBUG_SPECULAR_FACTOR"
            },
            {
                debugOutput: GltfState.DebugOutput.specular.SPECULAR_COLOR,
                shaderDefine: "DEBUG_SPECULAR_COLOR"
            },

            {
                debugOutput: GltfState.DebugOutput.transmission.TRANSMISSION_FACTOR,
                shaderDefine: "DEBUG_TRANSMISSION_FACTOR"
            },
            {
                debugOutput: GltfState.DebugOutput.volume.VOLUME_THICKNESS,
                shaderDefine: "DEBUG_VOLUME_THICKNESS"
            },
            {
                debugOutput: GltfState.DebugOutput.volume.VOLUME_ATTENUATION_DISTANCE,
                shaderDefine: "DEBUG_VOLUME_ATTENUATION_DISTANCE"
            },
            {
                debugOutput: GltfState.DebugOutput.volume.VOLUME_ATTENUATION_COLOR,
                shaderDefine: "DEBUG_VOLUME_ATTENUATION_COLOR"
            },

            {
                debugOutput: GltfState.DebugOutput.ior.IOR,
                shaderDefine: "DEBUG_IOR"
            },
            {
                debugOutput: GltfState.DebugOutput.dispersion.DISPERSION,
                shaderDefine: "DEBUG_DISPERSION"
            },

            {
                debugOutput: GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_FACTOR,
                shaderDefine: "DEBUG_DIFFUSE_TRANSMISSION_FACTOR"
            },
            {
                debugOutput:
                    GltfState.DebugOutput.diffuseTransmission.DIFFUSE_TRANSMISSION_COLOR_FACTOR,
                shaderDefine: "DEBUG_DIFFUSE_TRANSMISSION_COLOR_FACTOR"
            },

            {
                debugOutput: GltfState.DebugOutput.iridescence.IRIDESCENCE_FACTOR,
                shaderDefine: "DEBUG_IRIDESCENCE_FACTOR"
            },
            {
                debugOutput: GltfState.DebugOutput.iridescence.IRIDESCENCE_THICKNESS,
                shaderDefine: "DEBUG_IRIDESCENCE_THICKNESS"
            },
            {
                debugOutput: GltfState.DebugOutput.iridescence.IRIDESCENCE_IOR,
                shaderDefine: "DEBUG_IRIDESCENCE_IOR"
            },

            {
                debugOutput: GltfState.DebugOutput.retroreflection.RETROREFLECTION_FACTOR,
                shaderDefine: "DEBUG_RETROREFLECTION_FACTOR"
            },

            {
                debugOutput: GltfState.DebugOutput.anisotropy.ANISOTROPIC_STRENGTH,
                shaderDefine: "DEBUG_ANISOTROPIC_STRENGTH"
            },
            {
                debugOutput: GltfState.DebugOutput.anisotropy.ANISOTROPIC_DIRECTION,
                shaderDefine: "DEBUG_ANISOTROPIC_DIRECTION"
            },

            {
                debugOutput: GltfState.DebugOutput.scatter.MULTI_SCATTER_COLOR,
                shaderDefine: "DEBUG_SCATTER_MULTI_SCATTER_COLOR"
            },
            {
                debugOutput: GltfState.DebugOutput.scatter.SCATTER_STRENGTH,
                shaderDefine: "DEBUG_SCATTER_STRENGTH"
            },
            {
                debugOutput: GltfState.DebugOutput.scatter.SCATTER_ANISOTROPY,
                shaderDefine: "DEBUG_SCATTER_ANISOTROPY"
            },
            {
                debugOutput: GltfState.DebugOutput.emissiveStrength.EMISSIVE_STRENGTH,
                shaderDefine: "DEBUG_EMISSIVE_STRENGTH"
            }
        ];

        let mappingCount = 0;
        let mappingFound = false;
        for (let mapping of debugOutputMapping) {
            fragDefines.push(mapping.shaderDefine + " " + mappingCount++);
            if (state.renderingParameters.debugOutput == mapping.debugOutput) {
                fragDefines.push("DEBUG " + mapping.shaderDefine);
                mappingFound = true;
            }
        }

        // Every texture coordinate slot shares one define and picks its set through a
        // uniform, so adding slots does not multiply shader permutations.
        fragDefines.push("DEBUG_UV " + mappingCount);
        this.debugUVSetIndex = GltfState.textureCoordinateDebugSetIndex(
            state.renderingParameters.debugOutput
        );
        if (this.debugUVSetIndex !== undefined) {
            fragDefines.push("DEBUG DEBUG_UV");
            mappingFound = true;
        }

        if (mappingFound == false) {
            // fallback
            fragDefines.push("DEBUG DEBUG_NONE");
        }
    }

    applyLights() {
        const uniforms = [];
        for (const [node, light] of this.visibleLights) {
            uniforms.push(light.toUniform(node));
        }
        if (uniforms.length > 0) {
            this.shader.updateUniform("u_Lights", uniforms);
        }
    }

    applyEnvironmentMap(state, texSlotOffset) {
        const environment = state.environment;
        const useUniform = state.renderingParameters.useUniformEnvironment === true;

        this.shader.updateUniform("u_UseUniformEnvironment", useUniform ? 1 : 0);
        this.shader.updateUniform(
            "u_UniformEnvironmentColor",
            jsToGl(state.renderingParameters.uniformEnvironmentColor)
        );

        let envIntensity = state.renderingParameters.iblIntensity;
        if (environment !== undefined && !useUniform) {
            envIntensity *= environment.iblIntensityScale;
        }
        if (state.renderingParameters.useIBL === false) {
            envIntensity = 0.0;
        }
        this.shader.updateUniform("u_EnvIntensity", envIntensity);

        if (environment === undefined) {
            return texSlotOffset;
        }
        this.webGl.setTexture(
            this.shader.getUniformLocation("u_LambertianEnvSampler"),
            environment,
            environment.diffuseEnvMap,
            texSlotOffset++
        );

        this.webGl.setTexture(
            this.shader.getUniformLocation("u_GGXEnvSampler"),
            environment,
            environment.specularEnvMap,
            texSlotOffset++
        );
        this.webGl.setTexture(
            this.shader.getUniformLocation("u_GGXLUT"),
            environment,
            environment.lut,
            texSlotOffset++
        );

        this.webGl.setTexture(
            this.shader.getUniformLocation("u_CharlieEnvSampler"),
            environment,
            environment.sheenEnvMap,
            texSlotOffset++
        );
        this.webGl.setTexture(
            this.shader.getUniformLocation("u_CharlieLUT"),
            environment,
            environment.sheenLUT,
            texSlotOffset++
        );

        this.shader.updateUniform("u_MipCount", environment.mipCount);

        let rotMatrix4 = mat4.create();
        mat4.rotateY(
            rotMatrix4,
            rotMatrix4,
            (state.renderingParameters.environmentRotation / 180.0) * Math.PI
        );
        let rotMatrix3 = mat3.create();
        mat3.fromMat4(rotMatrix3, rotMatrix4);
        this.shader.updateUniform("u_EnvRotation", rotMatrix3);

        return texSlotOffset;
    }

    destroy() {
        for (const cached of this.debugShapeCache?.values() ?? []) {
            this.deleteDebugShapeBuffers(cached.buffers);
        }
        this.debugShapeCache = undefined;
        this.shaderCache.destroy();
    }
}

export { gltfRenderer };
