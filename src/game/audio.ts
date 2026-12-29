export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private music: HTMLAudioElement | null = null;
  private mutedValue = false;

  get muted() {
    return this.mutedValue;
  }

  set muted(value: boolean) {
    this.mutedValue = value;
    if (this.music) this.music.muted = value;
  }

  unlock() {
    this.ensureMusic();
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  playMusic() {
    this.ensureMusic();
    if (!this.music || this.muted) return;
    void this.music.play().catch(() => undefined);
  }

  pauseMusic() {
    this.music?.pause();
  }

  dispose() {
    this.pauseMusic();
    this.music?.removeAttribute("src");
    this.music?.load();
    this.music = null;
    if (this.ctx) void this.ctx.close();
  }

  private ensureMusic() {
    if (this.music) return;
    this.music = new Audio(`${import.meta.env.BASE_URL}bgm.mp3`);
    this.music.loop = true;
    this.music.preload = "auto";
    this.music.volume = 0.24;
    this.music.muted = this.muted;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(Math.max(0.0001, gain), t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private burst(freq: number, dur: number, gain: number) {
    if (!this.ctx || !this.master || !this.noise || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = 0.7;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  lane() {
    this.tone(520, 0.05, "square", 0.04);
  }

  jump() {
    this.tone(280, 0.09, "sine", 0.08);
    this.burst(900, 0.08, 0.05);
  }

  slide() {
    this.burst(240, 0.12, 0.07);
  }

  card(step: number) {
    const f = 640 * 2 ** ((step % 6) / 12);
    this.tone(f, 0.09, "triangle", 0.1);
  }

  die() {
    this.tone(140, 0.28, "sawtooth", 0.08);
    this.burst(180, 0.25, 0.1);
  }

  finale() {
    this.tone(392, 0.18, "triangle", 0.08);
    this.tone(523, 0.28, "triangle", 0.07);
    this.tone(659, 0.4, "sine", 0.06);
  }

  pulse() {
    this.tone(72, 0.08, "sine", 0.05);
  }
}
