import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { exportGlb } from "../../source/ResourceLoader/glb_exporter.js";
import { GlbParser } from "../../source/ResourceLoader/glb_parser.js";
import { gltfLoader } from "../../source/ResourceLoader/loader.js";
import { writeGlb, jsonChunk, binChunk } from "../helpers/glb_writer.js";

// The exporter reads the source again through the loader's own resolver, so these
// tests drop files the same way the viewer does and read the result back with the
// loader's own GLB parser and chunk binding.

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

let errorSpy;
beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
    errorSpy.mockRestore();
});

const bytesOf = (...values) => new Uint8Array(values);
const jsonFile = (path, json) => [path, new File([JSON.stringify(json)], path)];
const binaryFile = (path, bytes) => [path, new File([bytes], path)];

/** Parses an exported GLB and gives access to the bytes of its bufferViews. */
function read(bytes) {
    const parser = new GlbParser(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    );
    const glb = parser.extractGlbData();
    expect(glb).toBeDefined();
    const { json } = glb;
    const buffers = (json.buffers ?? []).map((buffer, index) => {
        const chunk = gltfLoader.resolveBufferChunk(undefined, buffer, index, { ...glb, parser });
        return chunk === undefined ? undefined : new Uint8Array(parser.getBufferFromChunk(chunk));
    });
    const view = (index) => {
        const bufferView = json.bufferViews[index];
        const offset = bufferView.byteOffset ?? 0;
        return buffers[bufferView.buffer].subarray(offset, offset + bufferView.byteLength);
    };
    return { version: glb.version, json, chunks: glb.chunks, buffers, view };
}

async function exportDropped(mainFile, files) {
    return exportGlb(mainFile, files);
}

describe("exportGlb", () => {
    it("packs a glTF 2.0 asset with external buffers and images into a GLB v2", async () => {
        const main = jsonFile("model.gltf", {
            asset: { version: "2.0" },
            buffers: [
                { uri: "a.bin", byteLength: 4 },
                { uri: "data:application/octet-stream;base64,BQYH", byteLength: 3 }
            ],
            bufferViews: [
                { buffer: 0, byteOffset: 1, byteLength: 3 },
                { buffer: 1, byteLength: 3 }
            ],
            images: [{ uri: "textures/color.png" }]
        });
        const files = [
            main,
            binaryFile("a.bin", bytesOf(1, 2, 3, 4)),
            binaryFile("textures/color.png", PNG)
        ];

        const result = read(await exportDropped(main, files));

        expect(result.version).toBe(2);
        expect(result.chunks.length).toBe(2);
        expect(result.json.buffers).toEqual([{ byteLength: result.json.buffers[0].byteLength }]);
        expect(result.json.buffers[0].chunk).toBeUndefined();
        expect([...result.view(0)]).toEqual([2, 3, 4]);
        expect([...result.view(1)]).toEqual([5, 6, 7]);

        const image = result.json.images[0];
        expect(image.uri).toBeUndefined();
        expect(image.mimeType).toBe("image/png");
        expect([...result.view(image.bufferView)]).toEqual([...PNG]);
    });

    it("keeps the data of a GLB v2 source", async () => {
        const glb = writeGlb({
            version: 2,
            chunks: [
                jsonChunk({
                    asset: { version: "2.0" },
                    buffers: [{ byteLength: 5 }],
                    bufferViews: [{ buffer: 0, byteOffset: 2, byteLength: 3 }]
                }),
                binChunk(bytesOf(9, 8, 7, 6, 5))
            ]
        });

        const result = read(await exportGlb(glb));

        expect(result.version).toBe(2);
        expect([...result.view(0)]).toEqual([7, 6, 5]);
    });

    it("writes glTF 2.1 assets as GLB v3 with the buffer bound to its chunk", async () => {
        const main = jsonFile("model.gltf", {
            asset: { version: "2.1" },
            buffers: [{ uri: "a.bin", byteLength: 2 }],
            bufferViews: [{ buffer: 0, byteLength: 2 }]
        });

        const result = read(await exportDropped(main, [main, binaryFile("a.bin", bytesOf(1, 2))]));

        expect(result.version).toBe(3);
        expect(result.json.buffers[0].chunk).toBe(1);
        expect([...result.view(0)]).toEqual([1, 2]);
    });

    it("embeds external assets as self-contained GLBs and resolves their aliases", async () => {
        const main = jsonFile("scene/main.gltf", {
            asset: { version: "2.1" },
            files: [
                {
                    uri: "parts/child.gltf",
                    mimeType: "model/gltf+json",
                    aliases: [{ alias: "shared.png", file: 1 }]
                },
                { uri: "override.png", mimeType: "image/png" }
            ],
            externalAssets: [{ file: 0 }]
        });
        const files = [
            main,
            jsonFile("scene/parts/child.gltf", {
                asset: { version: "2.1" },
                buffers: [{ uri: "child.bin", byteLength: 2 }],
                bufferViews: [{ buffer: 0, byteLength: 2 }],
                images: [{ uri: "shared.png" }]
            }),
            binaryFile("scene/parts/child.bin", bytesOf(4, 2)),
            binaryFile("scene/override.png", PNG)
        ];

        const result = read(await exportDropped(main, files));

        expect(result.version).toBe(3);
        const [childFile, aliasTarget] = result.json.files;
        expect(childFile.uri).toBeUndefined();
        expect(childFile.aliases).toBeUndefined();
        expect(childFile.mimeType).toBe("model/gltf-binary");
        expect(aliasTarget.uri).toBeUndefined();
        expect([...result.view(aliasTarget.bufferView)]).toEqual([...PNG]);

        const child = read(result.view(childFile.bufferView));
        expect(child.version).toBe(3);
        expect([...child.view(0)]).toEqual([4, 2]);
        // The child's image came through the parent's alias, not from next to the child.
        expect(child.json.images[0].uri).toBeUndefined();
        expect([...child.view(child.json.images[0].bufferView)]).toEqual([...PNG]);
    });

    it("packs an asset referenced twice only once", async () => {
        const main = jsonFile("main.gltf", {
            asset: { version: "2.1" },
            files: [
                { uri: "child.gltf", mimeType: "model/gltf+json" },
                { uri: "child.gltf", mimeType: "model/gltf+json" }
            ],
            externalAssets: [{ file: 0 }, { file: 1 }]
        });
        const child = jsonFile("child.gltf", { asset: { version: "2.1" } });
        const read0 = vi.spyOn(child[1], "arrayBuffer");

        const result = read(await exportDropped(main, [main, child]));

        expect(read0).toHaveBeenCalledTimes(1);
        const [first, second] = result.json.files;
        expect([...result.view(first.bufferView)]).toEqual([...result.view(second.bufferView)]);
    });

    it("rejects cyclical external assets", async () => {
        const asset = (other) => ({
            asset: { version: "2.1" },
            files: [{ uri: other, mimeType: "model/gltf+json" }],
            externalAssets: [{ file: 0 }]
        });
        const main = jsonFile("a.gltf", asset("b.gltf"));
        const files = [main, jsonFile("b.gltf", asset("a.gltf"))];

        await expect(exportDropped(main, files)).rejects.toThrow(/Cyclical/);
    });

    it("keeps meshopt fallback buffers without data and repoints the compressed data", async () => {
        const main = jsonFile("model.gltf", {
            asset: { version: "2.0" },
            buffers: [
                { byteLength: 64, extensions: { EXT_meshopt_compression: { fallback: true } } },
                { uri: "compressed.bin", byteLength: 3 }
            ],
            bufferViews: [
                {
                    buffer: 0,
                    byteLength: 64,
                    extensions: {
                        EXT_meshopt_compression: { buffer: 1, byteOffset: 1, byteLength: 2 }
                    }
                }
            ]
        });
        const files = [main, binaryFile("compressed.bin", bytesOf(7, 8, 9))];

        const result = read(await exportDropped(main, files));

        expect(result.json.buffers).toEqual([
            { byteLength: result.json.buffers[0].byteLength },
            { byteLength: 64, extensions: { EXT_meshopt_compression: { fallback: true } } }
        ]);
        const view = result.json.bufferViews[0];
        expect(view.buffer).toBe(1);
        const compressed = view.extensions.EXT_meshopt_compression;
        expect(compressed.buffer).toBe(0);
        expect([
            ...result.buffers[0].subarray(compressed.byteOffset, compressed.byteOffset + 2)
        ]).toEqual([8, 9]);
    });

    it("writes no binary chunk for an asset without binary data", async () => {
        const main = jsonFile("model.gltf", { asset: { version: "2.0" } });

        const result = read(await exportDropped(main, [main]));

        expect(result.chunks.length).toBe(1);
        expect(result.json.buffers).toBeUndefined();
    });
});
