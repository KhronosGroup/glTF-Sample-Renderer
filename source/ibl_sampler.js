import { ShaderCache } from "./Renderer/shader_cache.js";
import iblFiltering from "./shaders/ibl_filtering.frag";
import panoramaToCubeMap from "./shaders/panorama_to_cubemap.frag";
import cubemapDownsample from "./shaders/cubemap_downsample.frag";
import debugOutput from "./shaders/debug.frag";
import fullscreenShader from "./shaders/fullscreen.vert";

class iblSampler {
    constructor(view) {
        this.gl = view.context;

        this.textureSize = 256;
        this.ggxSampleCount = 1024;
        this.lambertianSampleCount = 2048;
        this.sheenSamplCount = 64;
        this.lodBias = 0.0;
        this.lowestMipLevel = 4;
        this.lutResolution = 1024;

        this.scaleValue = 1.0;

        this.mipmapCount = undefined;

        this.lambertianTextureID = undefined;
        this.ggxTextureID = undefined;
        this.sheenTextureID = undefined;

        this.ggxLutTextureID = undefined;
        this.charlieLutTextureID = undefined;

        this.inputTextureID = undefined;
        this.cubemapTextureID = undefined;
        this.framebuffer = undefined;

        this.supportedFormats = ["BYTE"];
        this.preferredFormat = "HALF_FLOAT";

        const shaderSources = new Map();

        shaderSources.set("fullscreen.vert", fullscreenShader);
        shaderSources.set("panorama_to_cubemap.frag", panoramaToCubeMap);
        shaderSources.set("cubemap_downsample.frag", cubemapDownsample);
        shaderSources.set("ibl_filtering.frag", iblFiltering);
        shaderSources.set("debug.frag", debugOutput);

        this.shaderCache = new ShaderCache(shaderSources, view.renderer.webGl);
    }

    prepareTextureData(image) {
        const numPixels = image.dataFloat.length / 3;

        // Peak value, so an out-of-range HDR can be re-scaled rather than clipped.
        let maxValue = 0.0;
        for (let i = 0; i < image.dataFloat.length; i++) {
            maxValue = Math.max(maxValue, image.dataFloat[i]);
        }

        const hasFloat = this.supportedFormats.includes("FLOAT");
        const hasHalfFloat = this.supportedFormats.includes("HALF_FLOAT");

        // 32-bit float holds any HDR range, so it never needs re-scaling. For the
        // smaller formats, re-scale the whole HDR to fit and keep the reciprocal as
        // `scaleValue`, which the renderer applies at the end to restore the absolute
        // brightness. Relative brightness is preserved; only precision is lost.
        this.scaleValue = 1.0;
        if (hasFloat && maxValue > 65504.0) {
            const index = this.supportedFormats.indexOf("HALF_FLOAT");
            if (index !== -1) {
                this.supportedFormats.splice(index, 1);
            }
        } else if (hasHalfFloat && maxValue > 65504.0) {
            this.scaleValue = maxValue / 65504.0;
        } else if (!hasFloat && !hasHalfFloat && maxValue > 1.0) {
            this.scaleValue = maxValue;
        }

        const inv = 1.0 / this.scaleValue;

        if (!hasFloat && !hasHalfFloat) {
            const data = new Uint8Array(numPixels * 4);
            for (let i = 0, src = 0, dst = 0; i < numPixels; i++, src += 3, dst += 4) {
                data[dst] = Math.min(image.dataFloat[src] * inv * 255, 255);
                data[dst + 1] = Math.min(image.dataFloat[src + 1] * inv * 255, 255);
                data[dst + 2] = Math.min(image.dataFloat[src + 2] * inv * 255, 255);
                data[dst + 3] = 255;
            }
            return {
                internalFormat: this.internalFormat(),
                format: this.gl.RGBA,
                type: this.gl.UNSIGNED_BYTE,
                data
            };
        }

        const data = new Float32Array(numPixels * 4);
        for (let i = 0, src = 0, dst = 0; i < numPixels; i++, src += 3, dst += 4) {
            data[dst] = image.dataFloat[src] * inv;
            data[dst + 1] = image.dataFloat[src + 1] * inv;
            data[dst + 2] = image.dataFloat[src + 2] * inv;
            data[dst + 3] = 1.0;
        }
        return {
            internalFormat: this.internalFormat(),
            format: this.gl.RGBA,
            type: this.gl.FLOAT,
            data
        };
    }

    loadTextureHDR(image) {
        let texture = this.prepareTextureData(image);

        const textureID = this.gl.createTexture();
        this.gl.bindTexture(this.gl.TEXTURE_2D, textureID);

        this.gl.texImage2D(
            this.gl.TEXTURE_2D, // target
            0, // level
            texture.internalFormat,
            image.width,
            image.height,
            0, // border
            texture.format, // format of the pixel data
            texture.type, // type of the pixel data
            texture.data
        );

        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.MIRRORED_REPEAT);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.MIRRORED_REPEAT);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);

        return textureID;
    }

    internalFormat() {
        if (this.supportedFormats.includes(this.preferredFormat)) {
            // Try to use preferred format
            if (this.preferredFormat == "FLOAT") return this.gl.RGBA32F;
            if (this.preferredFormat == "HALF_FLOAT") return this.gl.RGBA16F;
            if (this.preferredFormat == "BYTE") return this.gl.RGBA8;
        }
        if (this.supportedFormats.includes("FLOAT")) return this.gl.RGBA32F;
        if (this.supportedFormats.includes("HALF_FLOAT")) return this.gl.RGBA16F;
        if (this.supportedFormats.includes("BYTE")) return this.gl.RGBA8;

        return this.gl.RGBA8; // Fallback
    }

    textureTargetType() {
        if (this.supportedFormats.includes(this.preferredFormat)) {
            // Try to use preferred format
            if (this.preferredFormat == "FLOAT") return this.gl.FLOAT;
            if (this.preferredFormat == "HALF_FLOAT") return this.gl.HALF_FLOAT;
            if (this.preferredFormat == "BYTE") return this.gl.UNSIGNED_BYTE;
        }
        if (this.supportedFormats.includes("FLOAT")) return this.gl.FLOAT;
        if (this.supportedFormats.includes("HALF_FLOAT")) return this.gl.HALF_FLOAT;
        if (this.supportedFormats.includes("BYTE")) return this.gl.UNSIGNED_BYTE;

        return this.gl.UNSIGNED_BYTE; // Fallback
    }

    createCubemapTexture(withMipmaps) {
        const targetTexture = this.gl.createTexture();
        this.gl.bindTexture(this.gl.TEXTURE_CUBE_MAP, targetTexture);

        // Allocate every mip level up front. glGenerateMipmap fills the levels but
        // does not create them, and on Mali GPUs the generated mips are undefined
        // unless each level already exists.
        const levelCount = withMipmaps ? Math.floor(Math.log2(this.textureSize)) + 1 : 1;
        for (let level = 0; level < levelCount; level++) {
            const size = this.textureSize >> level;
            for (let face = 0; face < 6; face++) {
                this.gl.texImage2D(
                    this.gl.TEXTURE_CUBE_MAP_POSITIVE_X + face,
                    level,
                    this.internalFormat(),
                    size,
                    size,
                    0,
                    this.gl.RGBA,
                    this.textureTargetType(),
                    null
                );
            }
        }

        if (withMipmaps) {
            this.gl.texParameteri(
                this.gl.TEXTURE_CUBE_MAP,
                this.gl.TEXTURE_MIN_FILTER,
                this.gl.LINEAR_MIPMAP_LINEAR
            );
        } else {
            this.gl.texParameteri(
                this.gl.TEXTURE_CUBE_MAP,
                this.gl.TEXTURE_MIN_FILTER,
                this.gl.LINEAR
            );
        }

        this.gl.texParameteri(this.gl.TEXTURE_CUBE_MAP, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
        this.gl.texParameteri(
            this.gl.TEXTURE_CUBE_MAP,
            this.gl.TEXTURE_WRAP_S,
            this.gl.CLAMP_TO_EDGE
        );
        this.gl.texParameteri(
            this.gl.TEXTURE_CUBE_MAP,
            this.gl.TEXTURE_WRAP_T,
            this.gl.CLAMP_TO_EDGE
        );

        return targetTexture;
    }

    createLutTexture() {
        const targetTexture = this.gl.createTexture();
        this.gl.bindTexture(this.gl.TEXTURE_2D, targetTexture);

        this.gl.texImage2D(
            this.gl.TEXTURE_2D,
            0,
            this.internalFormat(),
            this.lutResolution,
            this.lutResolution,
            0,
            this.gl.RGBA,
            this.textureTargetType(),
            null
        );

        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
        this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);

        return targetTexture;
    }

    init(panoramaImage) {
        if (
            this.gl.getExtension("EXT_color_buffer_float") &&
            this.gl.getExtension("OES_texture_float_linear")
        ) {
            this.supportedFormats.push("FLOAT");
        }
        if (
            this.gl.getExtension("EXT_color_buffer_float") ||
            this.gl.getExtension("EXT_color_buffer_half_float")
        ) {
            this.supportedFormats.push("HALF_FLOAT");
        }

        this.inputTextureID = this.loadTextureHDR(panoramaImage);

        this.cubemapTextureID = this.createCubemapTexture(true);

        this.framebuffer = this.gl.createFramebuffer();

        this.lambertianTextureID = this.createCubemapTexture(false);
        this.ggxTextureID = this.createCubemapTexture(true);
        this.sheenTextureID = this.createCubemapTexture(true);

        this.mipmapLevels = Math.floor(Math.log2(this.textureSize)) + 1 - this.lowestMipLevel;
    }

    filterAll() {
        this.panoramaToCubeMap();
        this.cubeMapToLambertian();
        this.cubeMapToGGX();
        this.cubeMapToSheen();

        this.sampleGGXLut();
        this.sampleCharlieLut();

        this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    }

    panoramaToCubeMap() {
        for (let i = 0; i < 6; ++i) {
            this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
            this.gl.framebufferTexture2D(
                this.gl.FRAMEBUFFER,
                this.gl.COLOR_ATTACHMENT0,
                this.gl.TEXTURE_CUBE_MAP_POSITIVE_X + i,
                this.cubemapTextureID,
                0
            );

            this.gl.bindTexture(this.gl.TEXTURE_CUBE_MAP, this.cubemapTextureID);

            this.gl.viewport(0, 0, this.textureSize, this.textureSize);

            this.gl.clearColor(1.0, 0.0, 0.0, 0.0);
            this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);

            const vertexHash = this.shaderCache.selectShader("fullscreen.vert", []);
            const fragmentHash = this.shaderCache.selectShader("panorama_to_cubemap.frag", []);

            const shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
            this.gl.useProgram(shader.program);

            //  TEXTURE0 = active.
            this.gl.activeTexture(this.gl.TEXTURE0 + 0);

            // Bind texture ID to active texture
            this.gl.bindTexture(this.gl.TEXTURE_2D, this.inputTextureID);

            // map shader uniform to texture unit (TEXTURE0)
            const location = this.gl.getUniformLocation(shader.program, "u_panorama");
            this.gl.uniform1i(location, 0); // texture unit 0 (TEXTURE0)

            shader.updateUniform("u_currentFace", i);

            //fullscreen triangle
            this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
        }

        this.gl.bindTexture(this.gl.TEXTURE_CUBE_MAP, this.cubemapTextureID);
        this.generateCubemapMips(
            this.cubemapTextureID,
            Math.floor(Math.log2(this.textureSize)) + 1
        );
    }

    // Generates a cubemap's mip chain by repeatedly downsampling level 0.
    // glGenerateMipmap is avoided because it produces undefined mips on some
    // (notably Mali) GPUs when the texture uses a float format.
    generateCubemapMips(cubemap, levelCount) {
        const vertexHash = this.shaderCache.selectShader("fullscreen.vert", []);
        const fragmentHash = this.shaderCache.selectShader("cubemap_downsample.frag", []);
        const shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
        this.gl.useProgram(shader.program);

        const location = this.gl.getUniformLocation(shader.program, "u_cubemap");
        this.gl.uniform1i(location, 0);
        this.gl.activeTexture(this.gl.TEXTURE0);
        this.gl.bindTexture(this.gl.TEXTURE_CUBE_MAP, cubemap);

        for (let level = 1; level < levelCount; level++) {
            const sourceSize = this.textureSize >> (level - 1);
            const size = this.textureSize >> level;
            this.gl.viewport(0, 0, size, size);
            shader.updateUniform("u_sourceLevel", level - 1);
            shader.updateUniform("u_sourceSize", sourceSize);
            for (let face = 0; face < 6; face++) {
                this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
                this.gl.framebufferTexture2D(
                    this.gl.FRAMEBUFFER,
                    this.gl.COLOR_ATTACHMENT0,
                    this.gl.TEXTURE_CUBE_MAP_POSITIVE_X + face,
                    cubemap,
                    level
                );
                shader.updateUniform("u_currentFace", face);
                this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
            }
        }
    }

    applyFilter(
        distribution,
        roughness,
        targetMipLevel,
        targetTexture,
        sampleCount,
        lodBias = 0.0
    ) {
        const currentTextureSize = this.textureSize >> targetMipLevel;

        for (let i = 0; i < 6; ++i) {
            this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
            this.gl.framebufferTexture2D(
                this.gl.FRAMEBUFFER,
                this.gl.COLOR_ATTACHMENT0,
                this.gl.TEXTURE_CUBE_MAP_POSITIVE_X + i,
                targetTexture,
                targetMipLevel
            );

            this.gl.bindTexture(this.gl.TEXTURE_CUBE_MAP, targetTexture);

            this.gl.viewport(0, 0, currentTextureSize, currentTextureSize);

            this.gl.clearColor(1.0, 0.0, 0.0, 0.0);
            this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);

            const vertexHash = this.shaderCache.selectShader("fullscreen.vert", []);
            const fragmentHash = this.shaderCache.selectShader("ibl_filtering.frag", []);

            const shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
            this.gl.useProgram(shader.program);

            //  TEXTURE0 = active.
            this.gl.activeTexture(this.gl.TEXTURE0);

            // Bind texture ID to active texture
            this.gl.bindTexture(this.gl.TEXTURE_CUBE_MAP, this.cubemapTextureID);

            // map shader uniform to texture unit (TEXTURE0)
            const location = this.gl.getUniformLocation(shader.program, "u_cubemapTexture");
            this.gl.uniform1i(location, 0); // texture unit 0

            shader.updateUniform("u_roughness", roughness);
            shader.updateUniform("u_sampleCount", sampleCount);
            shader.updateUniform("u_width", this.textureSize);
            shader.updateUniform("u_lodBias", lodBias);
            shader.updateUniform("u_distribution", distribution);
            shader.updateUniform("u_currentFace", i);
            shader.updateUniform("u_isGeneratingLUT", 0);

            //fullscreen triangle
            this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
        }
    }

    cubeMapToLambertian() {
        this.applyFilter(0, 0.0, 0, this.lambertianTextureID, this.lambertianSampleCount);
    }

    cubeMapToGGX() {
        for (let currentMipLevel = 0; currentMipLevel <= this.mipmapLevels; ++currentMipLevel) {
            const roughness = currentMipLevel / (this.mipmapLevels - 1);
            this.applyFilter(1, roughness, currentMipLevel, this.ggxTextureID, this.ggxSampleCount);
        }
    }

    cubeMapToSheen() {
        for (let currentMipLevel = 0; currentMipLevel <= this.mipmapLevels; ++currentMipLevel) {
            const roughness = currentMipLevel / (this.mipmapLevels - 1);
            this.applyFilter(
                2,
                roughness,
                currentMipLevel,
                this.sheenTextureID,
                this.sheenSamplCount
            );
        }
    }

    sampleLut(distribution, targetTexture, currentTextureSize) {
        this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
        this.gl.framebufferTexture2D(
            this.gl.FRAMEBUFFER,
            this.gl.COLOR_ATTACHMENT0,
            this.gl.TEXTURE_2D,
            targetTexture,
            0
        );

        this.gl.bindTexture(this.gl.TEXTURE_2D, targetTexture);

        this.gl.viewport(0, 0, currentTextureSize, currentTextureSize);

        this.gl.clearColor(1.0, 0.0, 0.0, 0.0);
        this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);

        const vertexHash = this.shaderCache.selectShader("fullscreen.vert", []);
        const fragmentHash = this.shaderCache.selectShader("ibl_filtering.frag", []);

        const shader = this.shaderCache.getShaderProgram(fragmentHash, vertexHash);
        this.gl.useProgram(shader.program);

        //  TEXTURE0 = active.
        this.gl.activeTexture(this.gl.TEXTURE0 + 0);

        // Bind texture ID to active texture
        this.gl.bindTexture(this.gl.TEXTURE_CUBE_MAP, this.cubemapTextureID);

        // map shader uniform to texture unit (TEXTURE0)
        const location = this.gl.getUniformLocation(shader.program, "u_cubemapTexture");
        this.gl.uniform1i(location, 0); // texture unit 0

        shader.updateUniform("u_roughness", 0.0);
        shader.updateUniform("u_sampleCount", 512);
        shader.updateUniform("u_width", 0.0);
        shader.updateUniform("u_lodBias", 0.0);
        shader.updateUniform("u_distribution", distribution);
        shader.updateUniform("u_currentFace", 0);
        shader.updateUniform("u_isGeneratingLUT", 1);

        //fullscreen triangle
        this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
    }

    sampleGGXLut() {
        this.ggxLutTextureID = this.createLutTexture();
        this.sampleLut(1, this.ggxLutTextureID, this.lutResolution);
    }

    sampleCharlieLut() {
        this.charlieLutTextureID = this.createLutTexture();
        this.sampleLut(2, this.charlieLutTextureID, this.lutResolution);
    }

    destroy() {
        this.shaderCache.destroy();
    }
}

export { iblSampler };
