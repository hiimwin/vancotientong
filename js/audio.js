/** SFX bus: prefers real WAV fileSlots; synth slots are fallback only. */
export class SfxBus {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.slots = {};
    this.fileBuffers = new Map();
    this.mode = "wav_files";
  }

  async init(manifestAudio = {}) {
    this.slots = manifestAudio.slots || {};
    this.enabled = manifestAudio.enabledDefault !== false;
    this.mode = manifestAudio.mode || "wav_files";
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    // Real WAVs mapped in manifest.audio.fileSlots.paths (primary playback)
    const paths = (manifestAudio.fileSlots && manifestAudio.fileSlots.paths) || {};
    const bust = (url) => {
      if (!url || typeof url !== "string") return url;
      if (/^https?:\/\//i.test(url)) return url;
      const join = url.includes("?") ? "&" : "?";
      return `${url}${join}v=20251210v2`;
    };
    const uniqueUrls = [...new Set(Object.values(paths).filter(Boolean).map(bust))];
    const decoded = new Map();
    await Promise.all(
      uniqueUrls.map(async (url) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          let buf = null;
          try {
            buf = await this.ctx.decodeAudioData(arr.slice(0));
          } catch {
            buf = this._decodeWavPcm16(arr);
          }
          if (buf) decoded.set(url, buf);
        } catch (_) {
          /* missing audio must never crash */
        }
      })
    );
    for (const [id, url] of Object.entries(paths)) {
      const u = bust(url);
      if (decoded.has(u)) this.fileBuffers.set(id, decoded.get(u));
    }
  }

  /** Manual PCM16 WAV decode fallback when decodeAudioData rejects. */
  _decodeWavPcm16(arrayBuffer) {
    if (!this.ctx) return null;
    const view = new DataView(arrayBuffer);
    if (view.byteLength < 44) return null;
    if (view.getUint32(0, false) !== 0x52494646) return null; // RIFF
    if (view.getUint32(8, false) !== 0x57415645) return null; // WAVE
    let offset = 12;
    let sampleRate = 22050;
    let channels = 1;
    let bits = 16;
    let dataOffset = -1;
    let dataSize = 0;
    while (offset + 8 <= view.byteLength) {
      const id = view.getUint32(offset, false);
      const size = view.getUint32(offset + 4, true);
      offset += 8;
      if (id === 0x666d7420) {
        // fmt
        channels = view.getUint16(offset + 2, true);
        sampleRate = view.getUint32(offset + 4, true);
        bits = view.getUint16(offset + 14, true);
      } else if (id === 0x64617461) {
        dataOffset = offset;
        dataSize = size;
        break;
      }
      offset += size + (size & 1);
    }
    if (dataOffset < 0 || bits !== 16) return null;
    const nSamples = Math.floor(dataSize / 2);
    const frames = Math.floor(nSamples / channels);
    const buf = this.ctx.createBuffer(channels, frames, sampleRate);
    for (let ch = 0; ch < channels; ch++) {
      const out = buf.getChannelData(ch);
      for (let i = 0; i < frames; i++) {
        out[i] = view.getInt16(dataOffset + (i * channels + ch) * 2, true) / 32768;
      }
    }
    return buf;
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = !!on;
  }

  play(slotId) {
    if (!this.enabled || !slotId) return;
    this.resume();
    const key = String(slotId).replace(/^slot:/, "");
    if (this.fileBuffers.has(key)) {
      this._playBuffer(this.fileBuffers.get(key));
      return;
    }
    // Synth only as fallback when no WAV for this slot
    const spec = this.slots[key];
    if (!spec || !this.ctx) return;
    this._synth(spec);
  }

  _playBuffer(buf) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.ctx.destination);
    src.start();
  }

  _synth(spec) {
    const t0 = this.ctx.currentTime;
    const dur = Math.max(0.04, spec.dur || 0.12);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;

    const kind = spec.kind || "whoosh";
    if (kind === "whoosh") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(spec.freq || 240, t0);
      osc.frequency.exponentialRampToValueAtTime(80, t0 + dur);
    } else if (kind === "impact") {
      osc.type = "square";
      osc.frequency.setValueAtTime(spec.freq || 120, t0);
      osc.frequency.exponentialRampToValueAtTime(40, t0 + dur);
    } else if (kind === "burst") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(spec.freq || 90, t0);
      osc.frequency.exponentialRampToValueAtTime(35, t0 + dur);
      filter.frequency.value = 900;
    } else {
      osc.type = "triangle";
      osc.frequency.value = spec.freq || 400;
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);

    // Soft noise layer for impact/burst
    if (kind === "impact" || kind === "burst") {
      const nLen = Math.floor(this.ctx.sampleRate * dur);
      const noiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / nLen);
      const noise = this.ctx.createBufferSource();
      const ng = this.ctx.createGain();
      noise.buffer = noiseBuf;
      ng.gain.value = kind === "burst" ? 0.08 : 0.05;
      noise.connect(ng);
      ng.connect(this.ctx.destination);
      noise.start(t0);
    }
  }
}
