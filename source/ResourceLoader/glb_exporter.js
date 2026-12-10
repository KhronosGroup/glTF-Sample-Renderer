import { GlbParser, GLB_MAGIC, CHUNK_TYPE_JSON, CHUNK_TYPE_BIN } from "./glb_parser.js";
import { gltfLoader } from "./loader.js";
import { FileResolver } from "./file_resolver.js";
import { ResourceLoaderUtils } from "./loader_utils.js";
import { normalizeSource } from "./thumbnail_loader.js";
import { GLTF_JSON_MEDIA_TYPE, GLTF_BINARY_MEDIA_TYPE, isGlb } from "./external_asset_loader.js";
import { gltfImage } from "../gltf/image.js";
import { parseVersionString, versionAtLeast } from "../gltf/gltf_version.js";

// Packs an asset and everything it references into a single self-contained GLB.
//
// This works on the source files rather than on the loaded document, because loading
// is lossy: images are decoded, meshopt and draco data is expanded, and the JSON itself
// is not kept. The source is read again through the same resolver the loader uses, so
// a dropped asset, a URL and aliases all resolve exactly as they did when loading.
//
// All binary data ends up in one buffer stored in the GLB's binary chunk:
//   - every buffer that has data, at an offset, with bufferViews moved along
//   - every image, `files` entry and external asset that had a uri, in a new bufferView
//
// External assets are packed recursively into GLBs of their own and embedded the same
// way, so the result needs no other file. Their aliases are dropped, because a packed
// child has no uri left for an alias to redirect.
//
// glTF 2.1 assets are written as GLB version 3. glTF 2.0 assets stay in version 2, the
// only container a 2.0 reader understands; external assets cannot occur there.

const PAD_SPACE = 0x20;

// Buffer data, then embedded resources, each aligned for the largest component type.
const DATA_ALIGNMENT = 8;

const MESHOPT_EXTENSIONS = ["EXT_meshopt_compression", "KHR_meshopt_compression"];

const MIME_BY_EXTENSION = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    ktx2: "image/ktx2",
    gltf: GLTF_JSON_MEDIA_TYPE,
    glb: GLTF_BINARY_MEDIA_TYPE,
    bin: "application/octet-stream"
};

function alignUp(value, alignment) {
    return Math.ceil(value / alignment) * alignment;
}

/** Collects binary parts into one buffer, each part aligned. */
class BinaryWriter {
    constructor() {
        this.parts = [];
        this.length = 0;
    }

    append(bytes) {
        const offset = alignUp(this.length, DATA_ALIGNMENT);
        this.parts.push({ offset, bytes });
        this.length = offset + bytes.byteLength;
        return offset;
    }

    toBytes() {
        const result = new Uint8Array(this.length);
        for (const { offset, bytes } of this.parts) {
            result.set(bytes, offset);
        }
        return result;
    }
}

/**
 * Writes a GLB container with a JSON chunk followed by an optional binary chunk.
 *
 * @param {object} json
 * @param {Uint8Array|undefined} bin
 * @param {number} version 2 or 3.
 * @returns {Uint8Array}
 */
function writeGlbContainer(json, bin, version) {
    const alignment = version === 3 ? 8 : 4;
    const headerLength = version === 3 ? 16 : 12;
    const chunkHeaderLength = version === 3 ? 16 : 8;

    const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
    // Chunk lengths include their padding: v2 requires it and v3 allows it.
    const chunks = [{ type: CHUNK_TYPE_JSON, data: jsonBytes, padByte: PAD_SPACE }];
    if (bin !== undefined && bin.byteLength > 0) {
        chunks.push({ type: CHUNK_TYPE_BIN, data: bin, padByte: 0 });
    }

    let total = headerLength;
    for (const chunk of chunks) {
        chunk.length = alignUp(chunk.data.byteLength, alignment);
        chunk.headerStart = total;
        total += chunkHeaderLength + chunk.length;
    }

    const bytes = new Uint8Array(total);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, GLB_MAGIC, true);
    view.setUint32(4, version, true);
    if (version === 3) {
        view.setBigUint64(8, BigInt(total), true);
    } else {
        view.setUint32(8, total, true);
    }

    for (const chunk of chunks) {
        const start = chunk.headerStart;
        if (version === 3) {
            view.setUint32(start, chunk.type, true);
            view.setUint32(start + 4, 0, true); // plain encoding
            view.setBigUint64(start + 8, BigInt(chunk.length), true);
        } else {
            view.setUint32(start, chunk.length, true);
            view.setUint32(start + 4, chunk.type, true);
        }
        const dataStart = start + chunkHeaderLength;
        bytes.set(chunk.data, dataStart);
        bytes.fill(chunk.padByte, dataStart + chunk.data.byteLength, dataStart + chunk.length);
    }

    return bytes;
}

function guessMimeType(uri, bytes, fallback) {
    if (fallback !== undefined && fallback !== "application/octet-stream") {
        return fallback;
    }
    const byExtension = uri.startsWith("data:")
        ? undefined
        : MIME_BY_EXTENSION[ResourceLoaderUtils.getExtension(uri.split(/[?#]/)[0]) ?? ""];
    if (byExtension !== undefined) {
        return byExtension;
    }
    if (isGlb(bytes)) {
        return GLTF_BINARY_MEDIA_TYPE;
    }
    return gltfImage.sniffMimeType(bytes) ?? fallback ?? "application/octet-stream";
}

function parseDocument(bytes, identity) {
    if (isGlb(bytes)) {
        // A GLB inside a bufferView does not start at offset zero of its ArrayBuffer.
        const parser = new GlbParser(
            bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
        );
        const parsed = parser.extractGlbData();
        if (parsed === undefined) {
            throw new Error(`Could not read the GLB container of ${identity}`);
        }
        return { json: parsed.json, glb: { ...parsed, parser } };
    }
    return { json: JSON.parse(new TextDecoder().decode(bytes)), glb: undefined };
}

class GlbExporter {
    constructor() {
        // Packed bytes per source identity, so a child referenced from several places
        // is packed once. Like the loader, the identity decides; aliases do not.
        this.packed = new Map();
    }

    /**
     * @param {(string|ArrayBuffer|Blob|Array)} source Same forms as ResourceLoader.loadGltf.
     * @param {Array} [droppedFiles] `[path, File]` pairs accompanying a dropped asset.
     * @returns {Promise<Uint8Array>}
     */
    async export(source, droppedFiles = undefined) {
        const normalized = await normalizeSource(source);
        if (normalized === undefined) {
            throw new Error("Cannot export an asset from this kind of source");
        }
        const { data, path } = normalized;
        const resolver = new FileResolver({
            baseUri: ResourceLoaderUtils.getContainingFolder(path),
            droppedFiles,
            localOnly: typeof source !== "string",
            referrer: path
        });
        return this.pack(new Uint8Array(data), path, resolver, new Set([path]));
    }

    async pack(bytes, identity, resolver, ancestry) {
        const { json: sourceJson, glb } = parseDocument(bytes, identity);
        const json = structuredClone(sourceJson);
        const writer = new BinaryWriter();

        // Original data of every buffer, before anything is moved. `files` entries and
        // aliases that point at bufferViews read from here.
        const bufferData = await Promise.all(
            (json.buffers ?? []).map((buffer, index) =>
                this.readBuffer(buffer, index, glb, resolver)
            )
        );
        const sourceBufferViews = structuredClone(json.bufferViews ?? []);
        const readBufferView = (index) => {
            const view = sourceBufferViews[index];
            const data = view === undefined ? undefined : bufferData[view.buffer];
            if (data === undefined) {
                throw new Error(`bufferView ${index} of ${identity} has no data`);
            }
            const offset = view.byteOffset ?? 0;
            return data.subarray(offset, offset + view.byteLength);
        };

        this.mergeBuffers(json, bufferData, writer);

        const embed = (data) => {
            json.bufferViews ??= [];
            json.bufferViews.push({
                buffer: 0,
                byteOffset: writer.append(data),
                byteLength: data.byteLength
            });
            return json.bufferViews.length - 1;
        };

        for (const image of json.images ?? []) {
            if (image.uri === undefined) {
                continue;
            }
            const resolved = await resolver.resolve(image.uri);
            image.mimeType ??= guessMimeType(image.uri, resolved.bytes, resolved.mimeType);
            image.bufferView = embed(resolved.bytes);
            delete image.uri;
        }

        await this.packFiles({
            json,
            sourceFiles: sourceJson.files ?? [],
            identity,
            resolver,
            ancestry,
            readBufferView,
            embed
        });

        const usedBuffer0 = writer.length > 0;
        this.finishBuffers(json, usedBuffer0, writer.length);

        const version = parseVersionString(json.asset?.version);
        const containerVersion = version !== undefined && versionAtLeast(version, 2, 1) ? 3 : 2;
        if (containerVersion === 3 && usedBuffer0) {
            json.buffers[0].chunk = 1;
        }
        return writeGlbContainer(
            json,
            usedBuffer0 ? writer.toBytes() : undefined,
            containerVersion
        );
    }

    /** @returns {Promise<Uint8Array|undefined>} undefined for a buffer without data. */
    async readBuffer(buffer, index, glb, resolver) {
        if (buffer.uri !== undefined) {
            return (await resolver.resolve(buffer.uri)).bytes;
        }
        const chunk = gltfLoader.resolveBufferChunk(undefined, buffer, index, glb);
        if (chunk !== undefined) {
            // A chunk may carry padding past the buffer's declared length.
            const length = Math.min(buffer.byteLength ?? chunk.length, chunk.length);
            return new Uint8Array(glb.parser.data, chunk.start, length);
        }
        // A meshopt fallback buffer legitimately has no data.
        return undefined;
    }

    // Moves every buffer that has data into buffer 0 and repoints the bufferViews.
    // Buffers without data are kept as they are, after it.
    mergeBuffers(json, bufferData, writer) {
        if (json.buffers === undefined) {
            return;
        }
        const buffers = [{}];
        const placement = json.buffers.map((buffer, index) => {
            const data = bufferData[index];
            if (data !== undefined) {
                return { buffer: 0, offset: writer.append(data) };
            }
            const kept = { ...buffer };
            delete kept.chunk;
            buffers.push(kept);
            return { buffer: buffers.length - 1, offset: 0 };
        });

        const relocate = (holder) => {
            const target = placement[holder.buffer];
            if (target === undefined) {
                return;
            }
            holder.buffer = target.buffer;
            holder.byteOffset = (holder.byteOffset ?? 0) + target.offset;
        };
        for (const view of json.bufferViews ?? []) {
            relocate(view);
            for (const name of MESHOPT_EXTENSIONS) {
                if (view.extensions?.[name] !== undefined) {
                    relocate(view.extensions[name]);
                }
            }
        }
        json.buffers = buffers;
    }

    // Buffer 0 is the merged one. Drop it again when nothing ended up in it.
    finishBuffers(json, usedBuffer0, byteLength) {
        if (usedBuffer0) {
            json.buffers ??= [{}];
            json.buffers[0] = { byteLength };
            return;
        }
        if (json.buffers === undefined) {
            return;
        }
        json.buffers.shift();
        const shift = (holder) => {
            holder.buffer -= 1;
        };
        for (const view of json.bufferViews ?? []) {
            shift(view);
            for (const name of MESHOPT_EXTENSIONS) {
                if (view.extensions?.[name] !== undefined) {
                    shift(view.extensions[name]);
                }
            }
        }
        if (json.buffers.length === 0) {
            delete json.buffers;
        }
    }

    async packFiles({ json, sourceFiles, identity, resolver, ancestry, readBufferView, embed }) {
        const files = json.files ?? [];
        const externalFiles = new Set((json.externalAssets ?? []).map((asset) => asset.file));

        // Reads a `files` entry as the loader would, from the unmodified source JSON.
        const readFile = async (index) => {
            const file = sourceFiles[index];
            if (file.bufferView !== undefined) {
                return {
                    bytes: readBufferView(file.bufferView),
                    mimeType: file.mimeType,
                    identity: `${identity}#bufferView:${file.bufferView}`
                };
            }
            const resolved = await resolver.resolve(file.uri);
            return { ...resolved, mimeType: file.mimeType ?? resolved.mimeType };
        };

        for (const [index, file] of files.entries()) {
            const isExternalAsset =
                externalFiles.has(index) &&
                (file.mimeType === GLTF_JSON_MEDIA_TYPE ||
                    file.mimeType === GLTF_BINARY_MEDIA_TYPE);

            if (isExternalAsset) {
                const source = await readFile(index);
                if (ancestry.has(source.identity)) {
                    throw new Error(
                        `Cyclical external asset reference: ${[...ancestry, source.identity].join(" -> ")}`
                    );
                }
                const childResolver = this.childResolver(resolver, sourceFiles, index, readFile);
                let packed = this.packed.get(source.identity);
                if (packed === undefined) {
                    packed = this.pack(
                        source.bytes,
                        source.identity,
                        childResolver,
                        new Set(ancestry).add(source.identity)
                    );
                    this.packed.set(source.identity, packed);
                }
                file.bufferView = embed(await packed);
                file.mimeType = GLTF_BINARY_MEDIA_TYPE;
                delete file.uri;
                delete file.aliases;
                continue;
            }

            delete file.aliases;
            if (file.uri !== undefined) {
                const resolved = await resolver.resolve(file.uri);
                file.mimeType ??= guessMimeType(file.uri, resolved.bytes, resolved.mimeType);
                file.bufferView = embed(resolved.bytes);
                delete file.uri;
            }
        }
    }

    // Matches ExternalAssetLoader: aliases belong to the `files` entry, and an embedded
    // child borrows its parent's base URI.
    childResolver(resolver, sourceFiles, index, readFile) {
        const file = sourceFiles[index];
        let aliases = undefined;
        if (file.aliases !== undefined && file.aliases.length > 0) {
            aliases = new Map();
            for (const alias of file.aliases) {
                if (sourceFiles[alias.file] !== undefined) {
                    aliases.set(alias.alias, () => readFile(alias.file));
                }
            }
        }
        return file.uri !== undefined
            ? resolver.forLocation(file.uri, aliases)
            : resolver.forEmbedded(aliases);
    }
}

/**
 * Packs an asset and everything it references into one GLB.
 *
 * @param {(string|ArrayBuffer|Blob|Array)} source Same forms as ResourceLoader.loadGltf.
 * @param {Array} [droppedFiles] `[path, File]` pairs accompanying a dropped asset.
 * @returns {Promise<Uint8Array>}
 */
function exportGlb(source, droppedFiles = undefined) {
    return new GlbExporter().export(source, droppedFiles);
}

export { exportGlb, writeGlbContainer };
