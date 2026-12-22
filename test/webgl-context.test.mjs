import test from "node:test";
import assert from "node:assert/strict";

const defined = new Map();

globalThis.HTMLElement = class {
  attachShadow() { return {}; }
  addEventListener() {}
};
globalThis.customElements = { define: (name, cls) => defined.set(name, cls) };
globalThis.document = { createElement: (tag) => ({ tag }) };
globalThis.window = {
  location: { pathname: "/lovelace/home" },
  addEventListener() {},
  customCards: [],
};

await import("../src/Home-Assistant-3D-Floorplan.js");
const Card = defined.get("home-assistant-3d-floorplan");

function makeCard(isConnected) {
  const card = Object.create(Card.prototype);
  Object.defineProperty(card, "isConnected", { value: isConnected });
  card._config = { model: "/local/home.glb" };
  card.shadowRoot = { querySelector: () => null };
  return card;
}

function makeRenderer(contextLost) {
  const calls = [];
  return {
    calls,
    dispose: () => calls.push("dispose"),
    forceContextLoss: () => calls.push("forceContextLoss"),
    getContext: () => ({ isContextLost: () => contextLost }),
    domElement: { remove: () => calls.push("remove") },
  };
}

test("a detached card defers rendering instead of rebuilding the viewer", () => {
  const card = makeCard(false);
  let disposed = 0;
  card._disposeModelViewer = () => { disposed += 1; };
  card._render();
  card._render();
  assert.equal(disposed, 0);
  assert.equal(card._renderWhenConnected, true);
});

test("a deferred render runs once the card is connected", () => {
  const card = makeCard(true);
  let renders = 0;
  card._render = () => { renders += 1; };
  card._renderWhenConnected = true;
  card._recoverModelViewer();
  assert.equal(renders, 1);
});

test("disposing the viewer releases its WebGL context", () => {
  const card = makeCard(true);
  const renderer = makeRenderer(false);
  card._modelViewer = { renderer };
  card._disposeModelViewer({ preserveCamera: true });
  assert.deepEqual(renderer.calls, ["dispose", "forceContextLoss", "remove"]);
  assert.equal(card._modelViewer, null);
});

test("disposing the viewer leaves an already lost context alone", () => {
  const card = makeCard(true);
  const renderer = makeRenderer(true);
  card._modelViewer = { renderer };
  card._disposeModelViewer({ preserveCamera: true });
  assert.deepEqual(renderer.calls, ["dispose", "remove"]);
});
