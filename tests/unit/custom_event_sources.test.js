import { describe, expect, it, vi } from "vitest";

import { installWebGlConstants } from "../helpers/webgl_constants.js";
import { GraphController } from "../../source/gltf/interactivity.js";

installWebGlConstants();

// A decorator stand-in that records dispatches and lets a test fire the custom
// event listeners the controller registers on it.
function fakeDecorator() {
    const listeners = new Map();
    return {
        dispatchCustomEvent: vi.fn(),
        addCustomEventListener: (id, callback) => listeners.set(id, callback),
        fire: (id) => listeners.get(id)?.()
    };
}

const GRAPH = { events: [{ id: "ping", name: "Ping" }] };

// Two instances of the same external asset: same name, same event id.
function controllerWithTwinAssets() {
    const controller = new GraphController();
    controller.subControllers = [0, 1].map(() => ({
        decorator: fakeDecorator(),
        name: "Lamp",
        events: GRAPH.events,
        document: { extensions: { KHR_interactivity: { graphs: [GRAPH] } } },
        graphIndex: 0
    }));
    controller.subControllers.forEach((sub, source) =>
        controller.registerCountingListeners(sub.decorator, GRAPH, source)
    );
    return controller;
}

describe("custom events from repeated external assets", () => {
    it("gives each instance its own group source", () => {
        const groups = controllerWithTwinAssets().customEventGroups();
        expect(groups.map((group) => group.source)).toEqual([0, 1]);
        expect(groups.map((group) => group.asset)).toEqual(["Lamp", "Lamp"]);
    });

    it("counts each instance's events separately", () => {
        const controller = controllerWithTwinAssets();
        controller.subControllers[1].decorator.fire("ping");
        controller.subControllers[1].decorator.fire("ping");
        const counts = controller.customEventGroups().map((group) => group.events[0].count);
        expect(counts).toEqual([0, 2]);
    });

    it("dispatches to the instance named by its source", () => {
        const controller = controllerWithTwinAssets();
        controller.dispatchEventOn(1, "ping", { value: 1 });
        const [first, second] = controller.subControllers.map((sub) => sub.decorator);
        expect(first.dispatchCustomEvent).not.toHaveBeenCalled();
        expect(second.dispatchCustomEvent).toHaveBeenCalledWith("ping", { value: 1 });
    });
});
