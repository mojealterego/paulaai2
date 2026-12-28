import test from "node:test";
import assert from "node:assert/strict";
import { routeModel, detectMediaIntent } from "../src/lib/modelRouter.js";

test("ordinary chat uses the fast P17 task", () => {
  assert.deepEqual(routeModel({ content: "Cześć Paula" }), {
    task: "fast",
    label: "P17 · Nemotron Fast",
    webSearch: false,
  });
});

test("analysis-heavy requests use the deep P17 task", () => {
  assert.deepEqual(routeModel({ content: "Przeanalizuj ten algorytm" }), {
    task: "deep",
    label: "P17 · Nemotron Deep",
    webSearch: false,
  });
});

test("current-information requests remain on the existing web-search integration", () => {
  assert.deepEqual(routeModel({ content: "Jaka jest dzisiaj pogoda?" }), {
    task: null,
    label: "Wyszukiwanie w sieci",
    webSearch: true,
  });
});

test("image requests remain on the existing vision integration", () => {
  assert.deepEqual(routeModel({ content: "Co jest na tym zdjęciu?", hasImage: true }), {
    task: null,
    label: "Analiza obrazu",
    webSearch: false,
  });
});

test("media intent detection is independent of model routing", () => {
  assert.equal(detectMediaIntent("/foto portret"), "photo");
  assert.equal(detectMediaIntent("Nagraj krótkie wideo"), "video");
  assert.equal(detectMediaIntent("Porozmawiajmy"), null);
});
