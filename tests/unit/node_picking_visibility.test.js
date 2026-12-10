import { describe, expect, it } from "vitest";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { glTF } from "../../source/gltf/gltf.js";

installWebGlConstants();

const ALL_EXTENSIONS = {
    KHR_node_visibility: true,
    KHR_node_selectability: true,
    KHR_node_hoverability: true
};

// A root node with one child; `root` and `leaf` hold extra node properties.
function gathered(root = {}, leaf = {}) {
    const gltf = new glTF("test.gltf");
    gltf.fromJson({
        asset: { version: "2.0" },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [
            { name: "root", children: [1], ...root },
            { name: "leaf", mesh: 0, ...leaf }
        ],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }]
    });
    gltf.addNodeMetaInformation();
    const result = gltf.scenes[0].gatherNodes(gltf, ALL_EXTENSIONS);
    const names = (nodes) => nodes.map((node) => node.name);
    return {
        drawn: names(result.nodes),
        selectable: names(result.selectableNodes),
        hoverable: names(result.hoverableNodes)
    };
}

const hidden = { extensions: { KHR_node_visibility: { visible: false } } };

// KHR_node_visibility: "Visibility affects neither cameras, nor node's interactivity
// features such as selectability or hoverability."
describe("picking hidden nodes", () => {
    it("keeps a hidden node selectable and hoverable but does not draw it", () => {
        expect(gathered({}, hidden)).toEqual({
            drawn: ["root"],
            selectable: ["root", "leaf"],
            hoverable: ["root", "leaf"]
        });
    });

    it("keeps the children of a hidden node pickable", () => {
        expect(gathered(hidden)).toEqual({
            drawn: [],
            selectable: ["root", "leaf"],
            hoverable: ["root", "leaf"]
        });
    });

    it("still leaves out nodes that are not selectable or not hoverable", () => {
        const notSelectable = { extensions: { KHR_node_selectability: { selectable: false } } };
        const notHoverable = { extensions: { KHR_node_hoverability: { hoverable: false } } };

        expect(gathered(notSelectable, hidden).selectable).toEqual([]);
        expect(gathered(notHoverable, hidden).hoverable).toEqual([]);
    });
});
