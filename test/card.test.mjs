import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
for (const k of ["window", "document", "HTMLElement", "customElements", "CustomEvent", "Event", "KeyboardEvent"]) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
await import("../radio-picker-card.js");
const tick = (ms = 2) => new Promise((r) => setTimeout(r, ms));

const links = [
  { name: "Jazz", url: "http://a/jazz" },
  { name: "News", url: "http://a/news" },
];
const state = (s, attrs = {}) => ({ state: s, attributes: attrs });
const mkHass = (states) => {
  const h = { states, calls: [], callService(domain, service, data) { h.calls.push({ domain, service, data }); } };
  return h;
};
const baseStates = () => ({
  "media_player.kitchen": state("idle", { friendly_name: "Kitchen", volume_level: 0.3, is_volume_muted: false }),
  "media_player.den": state("idle", { friendly_name: "Den", volume_level: 0.5, is_volume_muted: false }),
});
const base = { title: "Radio", entities: ["media_player.kitchen", "media_player.den"], links };
const make = async (config = base, states = baseStates()) => {
  const e = document.createElement("radio-picker-card");
  document.body.appendChild(e);
  e.setConfig(config);
  const h = mkHass(states);
  e.hass = h;
  await tick();
  return { e, h };
};
const q = (e, s) => e.shadowRoot.querySelector(s);
const qa = (e, s) => [...e.shadowRoot.querySelectorAll(s)];

test("registers element and customCards entry", () => {
  assert.ok(customElements.get("radio-picker-card"));
  assert.ok(window.customCards.some((c) => c.type === "radio-picker-card"));
});
test("rejects bad config", () => {
  const e = document.createElement("radio-picker-card");
  assert.throws(() => e.setConfig(null));
  assert.throws(() => e.setConfig({ links }), /media player/);
  assert.throws(() => e.setConfig({ entities: [] , links }), /media player/);
  assert.throws(() => e.setConfig({ entities: ["media_player.a"] }), /links/);
  assert.throws(() => e.setConfig({ entities: ["media_player.a"], links: [{ name: "x" }] }), /url/);
  assert.throws(() => e.setConfig({ entities: [5], links }), /entity ids/);
});
test("renders title, one tab per speaker and one button per station", async () => {
  const { e } = await make();
  assert.equal(q(e, ".title").textContent, "Radio");
  assert.deepEqual(qa(e, ".speaker").map((b) => b.textContent), ["Kitchen", "Den"]);
  assert.deepEqual(qa(e, ".station").map((b) => b.textContent), ["Jazz", "News"]);
});
test("first speaker selected when none is playing", async () => {
  const { e } = await make();
  assert.ok(qa(e, ".speaker")[0].classList.contains("sel"));
});
test("a playing speaker is selected first", async () => {
  const s = baseStates();
  s["media_player.den"] = state("playing", { friendly_name: "Den", media_content_id: "http://a/news", volume_level: 0.5 });
  const { e } = await make(base, s);
  assert.ok(qa(e, ".speaker")[1].classList.contains("sel"));
  assert.ok(qa(e, ".station")[1].classList.contains("on"));
  assert.ok(!qa(e, ".station")[0].classList.contains("on"));
});
test("tapping a station plays it on the selected speaker with default content type", async () => {
  const { e, h } = await make();
  qa(e, ".station")[1].click();
  assert.deepEqual(h.calls.at(-1), { domain: "media_player", service: "play_media", data: { entity_id: "media_player.kitchen", media_content_id: "http://a/news", media_content_type: "audio/mp4" } });
});
test("switching speaker sends the next play to the new speaker", async () => {
  const { e, h } = await make();
  qa(e, ".speaker")[1].click();
  assert.ok(qa(e, ".speaker")[1].classList.contains("sel"));
  qa(e, ".station")[0].click();
  assert.equal(h.calls.at(-1).data.entity_id, "media_player.den");
});
test("media_content_type option and per-station type", async () => {
  const { e, h } = await make({ ...base, media_content_type: "music", links: [{ name: "A", url: "u1" }, { name: "B", url: "u2", media_content_type: "audio/mpeg" }] });
  qa(e, ".station")[0].click();
  assert.equal(h.calls.at(-1).data.media_content_type, "music");
  qa(e, ".station")[1].click();
  assert.equal(h.calls.at(-1).data.media_content_type, "audio/mpeg");
});
test("`stations` is accepted as another name for `links`", async () => {
  const { e } = await make({ entities: ["media_player.kitchen"], stations: links });
  assert.equal(qa(e, ".station").length, 2);
});
test("entity objects with a custom name", async () => {
  const { e } = await make({ entities: [{ entity: "media_player.kitchen", name: "Cooking" }], links });
  assert.equal(q(e, ".speaker").textContent, "Cooking");
});
test("volume slider shows level and commits volume_set on change", async () => {
  const { e, h } = await make();
  const r = q(e, "input[type=range]");
  assert.equal(r.value, "30");
  r.value = "80";
  r.dispatchEvent(new Event("change"));
  assert.deepEqual(h.calls.at(-1).data, { entity_id: "media_player.kitchen", volume_level: 0.8 });
});
test("mid-drag state updates do not move the slider", async () => {
  const { e, h } = await make();
  const r = q(e, "input[type=range]");
  r.dispatchEvent(new Event("pointerdown"));
  r.value = "90";
  h.states["media_player.kitchen"] = state("playing", { friendly_name: "Kitchen", volume_level: 0.1, is_volume_muted: false });
  e.hass = h;
  assert.equal(r.value, "90");
});
test("mute toggles using the current muted state", async () => {
  const s = baseStates();
  s["media_player.kitchen"] = state("playing", { friendly_name: "Kitchen", volume_level: 0.3, is_volume_muted: true });
  const { e, h } = await make(base, s);
  q(e, ".controls .ib").click();
  assert.deepEqual(h.calls.at(-1).data, { entity_id: "media_player.kitchen", is_volume_muted: false });
});
test("stop is disabled when idle and calls media_stop when playing", async () => {
  const { e, h } = await make();
  const stop = qa(e, ".controls .ib").at(-1);
  assert.ok(stop.disabled);
  h.states["media_player.kitchen"] = state("playing", { friendly_name: "Kitchen", media_content_id: "http://a/jazz", volume_level: 0.3, is_volume_muted: false });
  e.hass = h;
  assert.ok(!stop.disabled);
  assert.equal(h.calls.length, 0);
  stop.click();
  assert.deepEqual(h.calls.at(-1), { domain: "media_player", service: "media_stop", data: { entity_id: "media_player.kitchen" } });
});
test("highlight follows state updates without rebuilding the buttons", async () => {
  const { e, h } = await make();
  const btn = qa(e, ".station")[0];
  h.states["media_player.kitchen"] = state("playing", { friendly_name: "Kitchen", media_content_id: "http://a/jazz", volume_level: 0.3 });
  e.hass = h;
  assert.equal(qa(e, ".station")[0], btn);
  assert.ok(btn.classList.contains("on"));
  assert.equal(btn.getAttribute("aria-pressed"), "true");
});
test("speaker without volume support hides slider and mute", async () => {
  const { e } = await make(base, { "media_player.kitchen": state("idle", { friendly_name: "Kitchen" }) });
  assert.ok(q(e, "input[type=range]").hidden);
  assert.ok(q(e, ".controls .ib").hidden);
});
test("show_volume, show_mute, show_stop false remove the controls row", async () => {
  const { e } = await make({ ...base, show_volume: false, show_mute: false, show_stop: false });
  assert.equal(q(e, ".controls"), null);
});
test("missing entities are skipped with a note; none found shows a message", async () => {
  const { e } = await make({ entities: ["media_player.kitchen", "media_player.gone"], links });
  assert.equal(qa(e, ".speaker").length, 1);
  assert.match(q(e, ".note").textContent, /1 media player not found/);
  const m = await make({ entities: ["media_player.gone"], links });
  assert.match(q(m.e, ".msg").textContent, /None of the media players/);
});
test("station names are text, not HTML", async () => {
  const { e } = await make({ entities: ["media_player.kitchen"], links: [{ name: "<img src=x onerror=alert(1)>", url: "u" }] });
  assert.equal(q(e, ".station img"), null);
  assert.equal(q(e, ".station").textContent, "<img src=x onerror=alert(1)>");
});
test("setConfig again resets the selection", async () => {
  const { e } = await make();
  qa(e, ".speaker")[1].click();
  e.setConfig(base);
  e.hass = mkHass(baseStates());
  assert.ok(qa(e, ".speaker")[0].classList.contains("sel"));
});
