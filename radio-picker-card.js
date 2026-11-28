/*!
 * Radio Picker Card for Home Assistant
 * MIT License. Independent implementation; no code from other cards.
 * Pick a speaker, tap a web radio station, and it plays there. Volume, mute and stop for the chosen speaker.
 */
const CARD_VERSION = "1.0.0";
// Reserved for a future optional supporter tier. Nothing is gated today.
const PRO_ENABLED = false;

const DEFAULTS = { media_content_type: "audio/mp4", show_volume: true, show_mute: true, show_stop: true };
const SVG_NS = "http://www.w3.org/2000/svg";
const PATHS = {
  stop: "M6 6h12v12H6z",
  vol: "M3 9v6h4l5 5V4L7 9H3Zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4Z",
  mute: "M16.5 12A4.5 4.5 0 0 0 14 8v2.2l2.5 2.5V12ZM19 12a7 7 0 0 1-.9 3.4l1.5 1.5A9 9 0 0 0 21 12a9 9 0 0 0-7-8.8v2.1A7 7 0 0 1 19 12ZM4.3 3 3 4.3 7.7 9H3v6h4l5 5v-6.7l4.3 4.3a7 7 0 0 1-2.3 1.3v2.1a9 9 0 0 0 3.7-1.8l2 2 1.3-1.3L4.3 3ZM12 4 9.9 6.1 12 8.2V4Z",
};
function icon(path, size = 22) {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("width", size);
  s.setAttribute("height", size);
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(SVG_NS, "path");
  p.setAttribute("d", path);
  p.setAttribute("fill", "currentColor");
  s.appendChild(p);
  return s;
}
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const CSS = `
:host{display:block}
ha-card,.card{display:block;padding:12px 14px 14px;box-sizing:border-box;background:var(--ha-card-background,var(--card-background-color,#fff));border-radius:var(--ha-card-border-radius,12px);color:var(--primary-text-color,#212121)}
.title{font-size:1.1em;font-weight:500;margin:0 0 8px}
.speakers{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:8px;border-bottom:1px solid var(--divider-color,#e0e0e0)}
.speaker{font:inherit;color:var(--secondary-text-color,#727272);background:transparent;border:0;border-bottom:2px solid transparent;padding:8px 10px;min-height:40px;white-space:nowrap;cursor:pointer}
.speaker.sel{color:var(--primary-color,#03a9f4);border-bottom-color:var(--primary-color,#03a9f4);font-weight:500}
.stations{display:flex;flex-wrap:wrap;gap:6px}
.station{font:inherit;color:inherit;background:var(--secondary-background-color,#eee);border:1px solid var(--divider-color,#ccc);border-radius:18px;padding:8px 14px;min-height:40px;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.station.on{background:var(--primary-color,#03a9f4);color:var(--text-primary-color,#fff);border-color:transparent}
.controls{display:flex;align-items:center;gap:8px;margin-top:12px}
.controls input[type=range]{flex:1;min-width:0;accent-color:var(--primary-color,#03a9f4)}
.ib{display:flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0;border-radius:50%;border:0;background:var(--secondary-background-color,#eee);color:inherit;cursor:pointer}
.ib:disabled,.controls input:disabled{opacity:.4;cursor:default}
button:focus-visible,input:focus-visible{outline:2px solid var(--primary-color,#03a9f4);outline-offset:2px}
.msg{padding:14px;color:var(--error-color,#db4437)}
.note{padding:6px 0;color:var(--secondary-text-color,#727272);font-size:.9em}
`;

function normEntities(list) {
  return list.map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e && typeof e.entity === "string" && e.entity);
}
function normStations(list) {
  return list.map((l) => (l && typeof l === "object" ? { name: String(l.name ?? l.url ?? ""), url: l.url, type: l.media_content_type } : null)).filter((l) => l && typeof l.url === "string" && l.url);
}

export class RadioPickerCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._selected = null;
    this._hass = null;
    this._config = null;
    this._dragging = false;
  }
  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    const c = { ...DEFAULTS, ...config };
    if (!Array.isArray(c.entities) || !c.entities.length) throw new Error("You need to define your media player entities");
    const links = c.links !== undefined ? c.links : c.stations;
    if (!Array.isArray(links) || !links.length) throw new Error("Set `links`: a list of stations with a name and a url");
    this._entities = normEntities(c.entities);
    this._stations = normStations(links);
    if (!this._entities.length) throw new Error("`entities` must be entity ids such as media_player.kitchen");
    if (!this._stations.length) throw new Error("Every station needs a `url`");
    this._config = c;
    this._selected = null;
    this._built = false;
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (!this._built) this._render();
    else this._refresh();
  }
  get hass() { return this._hass; }
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  static getStubConfig() {
    return { entities: ["media_player.living_room"], links: [{ name: "Radio Swiss Jazz", url: "http://stream.srg-ssr.ch/m/rsj/mp3_128" }] };
  }
  static getConfigForm() {
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "entities", selector: { entity: { multiple: true, domain: "media_player" } } },
        { name: "links", selector: { object: {} } },
        { name: "media_content_type", selector: { text: {} } },
        { type: "grid", name: "", schema: [
          { name: "show_volume", selector: { boolean: {} } },
          { name: "show_mute", selector: { boolean: {} } },
          { name: "show_stop", selector: { boolean: {} } },
        ] },
      ],
      computeLabel: (s) => (s.name || "").replace(/_/g, " "),
    };
  }

  _state(id) { return this._hass && this._hass.states ? this._hass.states[id] : undefined; }
  _available() { return this._entities.filter((e) => this._state(e.entity)); }
  _pickDefault() {
    const av = this._available();
    const playing = av.find((e) => this._state(e.entity).state === "playing");
    return (playing || av[0] || {}).entity || null;
  }
  _call(service, data) {
    if (!this._hass || !this._selected) return;
    this._hass.callService("media_player", service, { entity_id: this._selected, ...data });
  }
  _play(st) {
    this._call("play_media", { media_content_id: st.url, media_content_type: st.type || this._config.media_content_type });
  }
  _select(id) {
    this._selected = id;
    this._render();
  }

  _render() {
    const root = this.shadowRoot;
    root.replaceChildren();
    const style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);
    if (!this._config) return;
    const card = document.createElement("ha-card");
    card.classList.add("card");
    root.appendChild(card);
    this._card = card;
    if (!this._hass) return;
    const c = this._config;
    const av = this._available();
    if (c.title) card.appendChild(el("div", "title", c.title));
    if (!av.length) {
      card.appendChild(el("div", "msg", "None of the media players were found in Home Assistant."));
      return;
    }
    this._built = true;
    if (!this._selected || !av.some((e) => e.entity === this._selected)) this._selected = this._pickDefault();
    const missing = this._entities.length - av.length;

    const sp = el("div", "speakers");
    sp.setAttribute("role", "tablist");
    this._speakerBtns = [];
    for (const e of av) {
      const b = el("button", "speaker", e.name || (this._state(e.entity).attributes || {}).friendly_name || e.entity);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.addEventListener("click", () => this._select(e.entity));
      b.dataset.entity = e.entity;
      this._speakerBtns.push(b);
      sp.appendChild(b);
    }
    card.appendChild(sp);

    const list = el("div", "stations");
    this._stationBtns = [];
    for (const st of this._stations) {
      const b = el("button", "station", st.name);
      b.type = "button";
      b.title = st.name;
      b.addEventListener("click", () => this._play(st));
      this._stationBtns.push({ b, st });
      list.appendChild(b);
    }
    card.appendChild(list);

    if (c.show_volume || c.show_mute || c.show_stop) {
      const ctl = el("div", "controls");
      this._mute = this._slider = this._stop = null;
      if (c.show_mute) {
        const m = el("button", "ib");
        m.type = "button";
        m.setAttribute("aria-label", "Mute");
        m.addEventListener("click", () => {
          const s = this._state(this._selected);
          this._call("volume_mute", { is_volume_muted: !(s && s.attributes.is_volume_muted) });
        });
        this._mute = m;
        ctl.appendChild(m);
      }
      if (c.show_volume) {
        const r = el("input");
        r.type = "range";
        r.min = 0; r.max = 100; r.step = 1;
        r.setAttribute("aria-label", "Volume");
        r.addEventListener("pointerdown", () => { this._dragging = true; });
        r.addEventListener("change", () => { this._dragging = false; this._call("volume_set", { volume_level: Number(r.value) / 100 }); });
        this._slider = r;
        ctl.appendChild(r);
      }
      if (c.show_stop) {
        const s = el("button", "ib");
        s.type = "button";
        s.setAttribute("aria-label", "Stop");
        s.appendChild(icon(PATHS.stop));
        s.addEventListener("click", () => this._call("media_stop", {}));
        this._stop = s;
        ctl.appendChild(s);
      }
      card.appendChild(ctl);
    }
    if (missing > 0) card.appendChild(el("div", "note", `${missing} media player${missing > 1 ? "s" : ""} not found and hidden.`));
    this._refresh();
  }

  // Cheap updates on every hass push: no rebuild, so taps and drags are never interrupted.
  _refresh() {
    if (!this._built) return;
    const av = this._available();
    if (!av.length || !av.some((e) => e.entity === this._selected) || av.length !== this._speakerBtns.length) { this._render(); return; }
    const s = this._state(this._selected);
    const attrs = s.attributes || {};
    const playing = s.state === "playing" || s.state === "buffering";
    for (const b of this._speakerBtns) {
      const on = b.dataset.entity === this._selected;
      b.classList.toggle("sel", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    }
    for (const { b, st } of this._stationBtns) {
      const on = playing && attrs.media_content_id === st.url;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (this._slider) {
      const has = typeof attrs.volume_level === "number";
      this._slider.hidden = !has;
      this._slider.disabled = !playing || !!attrs.is_volume_muted;
      if (has && !this._dragging) this._slider.value = Math.round(attrs.volume_level * 100);
    }
    if (this._mute) {
      const has = "is_volume_muted" in attrs;
      this._mute.hidden = !has;
      this._mute.replaceChildren(icon(attrs.is_volume_muted ? PATHS.mute : PATHS.vol));
      this._mute.setAttribute("aria-pressed", attrs.is_volume_muted ? "true" : "false");
    }
    if (this._stop) this._stop.disabled = !playing;
  }
}

if (typeof customElements !== "undefined") {
  if (!customElements.get("radio-picker-card")) customElements.define("radio-picker-card", RadioPickerCard);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "radio-picker-card")) {
    window.customCards.push({ type: "radio-picker-card", name: "Radio Picker Card", description: "Pick a speaker, tap a web radio station and it plays there, with volume, mute and stop.", preview: false });
  }
  console.info(`%c RADIO-PICKER-CARD %c v${CARD_VERSION} `, "color:white;background:#03a9f4;font-weight:700", "color:#03a9f4;background:white");
}
