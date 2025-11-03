import { BindingEngine, MockScene } from "../engine";
import { Config } from "../types";

describe("BindingEngine: repeatModule action", () => {
    it("should spawn instances with fixed spacing", () => {
        const config: Config = {
            meta: { id: "test", name: "Test", version: "1.0" },
            assets: [
                {
                    id: "roof_seg",
                    type: "glb",
                    url: "http://example.com/roof_seg.glb",
                },
            ],
            fields: [
                {
                    id: "height",
                    type: "dimension",
                    axes: ["y"],
                    label: "Height",
                    default: 3,
                    min: 2,
                    max: 5,
                },
            ],
            bindings: [
                {
                    fieldId: "height",
                    stages: [{
                        name: 'layout',
                        actions: [
                            {
                                type: "repeatModule",
                                prefabId: "roof_seg",
                                targetContainer: "roof_container",
                                axis: "y",
                                mode: "fixed",
                                moduleLength: 0.2,
                                spacing: 0.1,
                                availableSpanExpr: { var: 'fields.height'},
                                resultKey: "derived.scaleCount",
                            },
                        ],
                    }]
                },
            ],
        };

        const scene = new MockScene(["roof_container"]);
        const engine = new BindingEngine(config, scene);

        engine.updateField("height", 5);

        const instances = Object.values(scene.nodes).filter((node) =>
            node.id.startsWith("roof_seg")
        );
        expect(instances.length).toBe(16);
        expect(engine.derived["derived.scaleCount"]).toBe(16);
        expect((instances[0] as any).parent).toBe("roof_container");
    });

    it("should spawn instances and position them correctly according to the mathematical example", () => {
        const config: Config = {
            meta: { id: "pergola_v2", name: "Pergola Roof", version: "2.0" },
            assets: [{ id: "roof_seg", type: "glb", url: "roof_seg.glb" }],
            fields: [
                {
                    id: "height",
                    type: "dimension",
                    axes: ["y"],
                    label: "Height (m)",
                    default: 3,
                    min: 2,
                    max: 5,
                },
            ],
            bindings: [
                {
                    fieldId: "height",
                    stages: [{
                        name: 'layout',
                        actions: [
                            {
                                type: "repeatModule",
                                prefabId: "roof_seg",
                                targetContainer: "roof_container",
                                axis: "y",
                                mode: "fixed",
                                moduleLength: 0.2,
                                availableSpanExpr: { var: 'fields.height'},
                                resultKey: "derived.scaleCount",
                            },
                        ],
                    }]
                },
            ],
        };

        const scene = new MockScene(["roof_container"]);
        const engine = new BindingEngine(config, scene);

        engine.updateField("height", 5.0);

        const instances = Object.values(scene.nodes).filter((node) =>
            node.id.startsWith("roof_seg")
        );

        expect(instances.length).toBe(25);
        expect(engine.derived["derived.scaleCount"]).toBe(25);
        expect(instances[0].position[1]).toBeCloseTo(-2.4);
        expect(instances[24].position[1]).toBeCloseTo(2.4);
    });

    it("should apply an offset expression", () => {
        const config: Config = {
            meta: { id: "test", name: "Test", version: "1.0" },
            assets: [
                {
                    id: "roof_seg",
                    type: "glb",
                    url: "http://example.com/roof_seg.glb",
                },
            ],
            fields: [
                {
                    id: "height",
                    type: "dimension",
                    axes: ["y"],
                    label: "Height",
                    default: 3,
                    min: 2,
                    max: 5,
                },
            ],
            bindings: [
                {
                    fieldId: "height",
                    stages: [{
                        name: 'layout',
                        actions: [
                            {
                                type: "repeatModule",
                                prefabId: "roof_seg",
                                targetContainer: "roof_container",
                                axis: "y",
                                mode: "fixed",
                                moduleLength: 0.2,
                                spacing: 0.1,
                                availableSpanExpr: { var: 'fields.height'},
                                offsetExpr: 1.0,
                            },
                        ],
                    }]
                },
            ],
        };

        const scene = new MockScene(["roof_container"]);
        const engine = new BindingEngine(config, scene);

        engine.updateField("height", 5);

        const instances = Object.values(scene.nodes).filter((node) =>
            node.id.startsWith("roof_seg")
        );
        expect(instances.length).toBe(16);
        expect(instances[0].position[1]).toBeCloseTo(-1.25);
        expect(instances[15].position[1]).toBeCloseTo(3.25);
    });

    it("should spawn instances with fit spacing", () => {
        const config: Config = {
            meta: { id: "test", name: "Test", version: "1.0" },
            assets: [
                {
                    id: "roof_seg",
                    type: "glb",
                    url: "http://example.com/roof_seg.glb",
                },
            ],
            fields: [
                {
                    id: "height",
                    type: "dimension",
                    axes: ["y"],
                    label: "Height",
                    default: 3,
                    min: 2,
                    max: 5,
                },
            ],
            bindings: [
                {
                    fieldId: "height",
                    stages: [{
                        name: 'layout',
                        actions: [
                            {
                                type: "repeatModule",
                                prefabId: "roof_seg",
                                targetContainer: "roof_container",
                                axis: "y",
                                mode: "fit",
                                moduleLength: 0.2,
                                availableSpanExpr: { var: 'fields.height'},
                            },
                        ],
                    }]
                },
            ],
        };

        const scene = new MockScene(["roof_container"]);
        const engine = new BindingEngine(config, scene);

        engine.updateField("height", 5);

        const instances = Object.values(scene.nodes).filter((node) =>
            node.id.startsWith("roof_seg")
        );
        expect(instances.length).toBe(25);
        expect(instances[0].position[1]).toBeCloseTo(-2.4);
        expect(instances[24].position[1]).toBeCloseTo(2.4);
    });
});
