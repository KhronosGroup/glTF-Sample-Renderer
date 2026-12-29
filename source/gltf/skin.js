import { jsToGlSlice } from "./utils.js";
import { GltfObject } from "./gltf_object.js";
import { mat4 } from "gl-matrix";
import { GL } from "../Renderer/webgl.js";
import { gltfImage } from "./image.js";
import { ImageMimeType } from "./image_mime_type.js";
import { gltfTexture } from "./texture.js";
import { gltfTextureInfo } from "./texture.js";
import { gltfSampler } from "./sampler.js";

// Intersect the first joint's ancestor chain with each remaining chain.
// A joint can itself be the lowest common ancestor, including a skin's only joint.
function commonJointAncestor(nodes, joints) {
    let root = nodes[joints[0]];
    const ancestors = new Set();
    for (let node = root; node; node = node.parentNode) {
        ancestors.add(node);
    }
    for (let i = 1; i < joints.length; ++i) {
        let joint = nodes[joints[i]];
        while (joint && !ancestors.has(joint)) {
            joint = joint.parentNode;
        }
        while (root && root !== joint) {
            ancestors.delete(root);
            root = root.parentNode;
        }
    }
    return root?.gltfObjectIndex;
}

class gltfSkin extends GltfObject {
    static animatedProperties = [];
    static readOnlyAnimatedProperties = ["joints", "skeleton"];
    constructor() {
        super();

        this.name = "";
        this.inverseBindMatrices = undefined;
        this.joints = [];
        this.skeleton = undefined;

        // not gltf
        this.windingNodeIndex = undefined;
        this.jointTextureInfo = undefined;
        this.jointWebGlTexture = undefined;
        this.jointTextureData = undefined;
    }

    initGl(gltf, webGlContext) {
        this.jointWebGlTexture = webGlContext.createTexture();
        webGlContext.bindTexture(webGlContext.TEXTURE_2D, this.jointWebGlTexture);

        // Ensure mipmapping is disabled and the sampler is configured correctly.
        webGlContext.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE);
        webGlContext.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);
        webGlContext.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_R, GL.CLAMP_TO_EDGE);
        webGlContext.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.NEAREST);
        webGlContext.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.NEAREST);

        // Now we add the joints texture as a gltf texture info resource, so that
        // we can just call webGl.setTexture(..., gltfTextureInfo, ...) in the renderer.
        const jointsImage = new gltfImage(
            undefined, // uri
            GL.TEXTURE_2D, // type
            0, // mip level
            undefined, // buffer view
            undefined, // name
            ImageMimeType.GLTEXTURE, // mimeType
            this.jointWebGlTexture // image
        );
        gltf.images.push(jointsImage);

        gltf.samplers.push(
            new gltfSampler(GL.NEAREST, GL.NEAREST, GL.CLAMP_TO_EDGE, GL.CLAMP_TO_EDGE, undefined)
        );

        const jointsTexture = new gltfTexture(
            gltf.samplers.length - 1,
            gltf.images.length - 1,
            GL.TEXTURE_2D
        );
        // The webgl texture is already initialized -> this flag informs
        // webgl.setTexture about this.
        jointsTexture.initialized = true;

        gltf.textures.push(jointsTexture);

        this.jointTextureInfo = new gltfTextureInfo(gltf.textures.length - 1, 0, true);
        this.jointTextureInfo.samplerName = "u_jointsSampler";
        this.jointTextureInfo.generateMips = false;
    }

    getWindingTransform(gltf) {
        // Cache only the index. Animation can change the determinant each frame,
        // and each instance of an external asset has its own transforms.
        this.windingNodeIndex ??= this.skeleton ?? commonJointAncestor(gltf.nodes, this.joints);
        return gltf.nodes[this.windingNodeIndex]?.worldTransform;
    }

    computeJoints(gltf, webGlContext) {
        let ibmAccessorData = null;
        if (this.inverseBindMatrices !== undefined) {
            const ibmAccessor = gltf.accessors[this.inverseBindMatrices];
            if (ibmAccessor.componentType === GL.FLOAT) {
                ibmAccessorData = ibmAccessor.getDeinterlacedView(gltf);
            } else {
                console.warn(
                    "EXT_mesh_gpu_instancing inverseBindMatrices accessor must be a float"
                );
            }
        }

        this.jointMatrices = [];
        this.jointNormalMatrices = [];

        const width = Math.ceil(Math.sqrt(this.joints.length * 8));
        let textureData = new Float32Array(Math.pow(width, 2) * 4);

        let i = 0;
        for (const joint of this.joints) {
            const node = gltf.nodes[joint];

            let jointMatrix = mat4.clone(node.worldTransform);

            if (ibmAccessorData !== null) {
                let ibm = jsToGlSlice(ibmAccessorData, i * 16, 16);
                mat4.mul(jointMatrix, jointMatrix, ibm);
            }

            let normalMatrix = mat4.create();
            mat4.invert(normalMatrix, jointMatrix);
            mat4.transpose(normalMatrix, normalMatrix);

            textureData.set(jointMatrix, i * 32);
            textureData.set(normalMatrix, i * 32 + 16);
            ++i;
        }

        this.jointTextureData = textureData;

        webGlContext.bindTexture(webGlContext.TEXTURE_2D, this.jointWebGlTexture);
        // Set texture format and upload data.
        let internalFormat = webGlContext.RGBA32F;
        let format = webGlContext.RGBA;
        let type = webGlContext.FLOAT;
        let data = textureData;
        webGlContext.texImage2D(
            webGlContext.TEXTURE_2D,
            0, //level
            internalFormat,
            width,
            width,
            0, //border
            format,
            type,
            data
        );
    }
}

export { gltfSkin };
