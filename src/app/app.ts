
import { Component, OnDestroy, signal, computed } from '@angular/core';
import { workout } from './workout';

@Component({
  selector: 'app-root',
  imports: [],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnDestroy {

  readonly workout = workout;
  readonly totalDuration = 90 * 60;

  currentIndex = signal(0);
  remaining = signal(workout[0].duration ?? 0);
  elapsed = signal(0);

  running = signal(false);
  started = signal(false);
  finished = signal(false);
  showFullWorkout = signal(false);
  soundEnabled = signal(true);
  screenAwake = signal(false);

  private timer: ReturnType<typeof setInterval> | null = null;
  private stepEnd = 0;
  private workoutStart = 0;

  private audioContext: AudioContext | null = null;
  private audioOutput: GainNode | null = null;

  private lastBeep = -1;
  private tenSecondWarning = false;

  private wakeLock: WakeLockSentinel | null = null;
  private wakeLockPending = false;

  currentStep = computed(() =>
    this.workout[this.currentIndex()]
  );

  nextStep = computed(() =>
    this.workout[this.currentIndex() + 1] ?? null
  );

  totalRemaining = computed(() =>
    Math.max(0, this.totalDuration - this.elapsed())
  );

  progress = computed(() =>
    Math.min(100, this.elapsed() / this.totalDuration * 100)
  );

  // NÄYTETTÄVÄT HARJOITUKSET

  visibleSteps = computed(() => {
    const index = this.currentIndex();

    const steps = this.workout.map((step, i) => ({
      ...step,
      index: i
    }));

    if (this.showFullWorkout()) {
      return steps;
    }

    return steps.slice(
      Math.max(0, index - 1),
      index + 4
    );
  });

  // TREENIN ALOITUS

  startWorkout() {
    if (this.started()) return;

    this.initAudio();

    this.started.set(true);
    this.workoutStart = Date.now();

    void this.keepScreenAwake();

    this.startStep();

    this.timer = setInterval(() => {
      this.tick();
    }, 100);
  }

  // AJASTIN

  private tick() {
    if (!this.started() || this.finished()) return;

    this.elapsed.set(
      Math.floor((Date.now() - this.workoutStart) / 1000)
    );

    if (!this.running()) return;

    const seconds = Math.max(
      0,
      Math.ceil((this.stepEnd - Date.now()) / 1000)
    );

    this.remaining.set(seconds);

    // Randorin 10 sekunnin varoitus

    if (
      this.currentStep().section === 'Randori' &&
      this.currentStep().duration === 180 &&
      seconds <= 10 &&
      seconds > 3 &&
      !this.tenSecondWarning
    ) {
      this.tenSecondWarning = true;

      this.playKnock();
      this.playKnock(0.22);
      this.playKnock(0.44);
    }

    // Viimeiset kolme sekuntia

    if (
      seconds > 0 &&
      seconds <= 3 &&
      seconds !== this.lastBeep
    ) {
      this.lastBeep = seconds;

      this.playKnock();
    }

    // Erän päättyminen

    if (seconds === 0) {

      this.playBell(0);
      this.playBell(0.35);
      this.playBell(0.70);

      this.advanceStep(false);
    }
  }

  // HARJOITUKSEN ALOITUS

  private startStep(playSound = true) {
    const duration = this.currentStep().duration;

    this.remaining.set(duration ?? 0);
    this.lastBeep = -1;
    this.tenSecondWarning = false;

    if (duration === null) {
      this.running.set(false);
      return;
    }

    this.stepEnd = Date.now() + duration * 1000;
    this.running.set(true);

    if (playSound) {
      this.playBell();
    }
  }

  // TAUKO JA JATKAMINEN

  togglePause() {
    if (!this.started() || this.finished()) return;
    if (this.currentStep().duration === null) return;

    this.initAudio();

    if (this.running()) {

      this.remaining.set(
        Math.max(
          0,
          Math.ceil(
            (this.stepEnd - Date.now()) / 1000
          )
        )
      );

      this.running.set(false);

    } else {

      this.stepEnd =
        Date.now() + this.remaining() * 1000;

      this.running.set(true);

      this.playBell();

      void this.keepScreenAwake();
    }
  }

  // SEURAAVA HARJOITUS

  next() {
    this.initAudio();

    this.advanceStep();
  }

  private advanceStep(playSound = true) {
    if (!this.started() || this.finished()) return;

    this.running.set(false);

    if (this.currentIndex() >= this.workout.length - 1) {
      this.finishWorkout();
      return;
    }

    this.currentIndex.update(index => index + 1);

    this.startStep(playSound);
  }

  // EDELLINEN HARJOITUS

  previous() {
    if (!this.started() || this.finished()) return;
    if (this.currentIndex() === 0) return;

    this.initAudio();

    this.running.set(false);

    this.currentIndex.update(index => index - 1);

    this.startStep();
  }

  // TREENIN PÄÄTTÄMINEN

  finishWorkout() {
    this.running.set(false);
    this.finished.set(true);

    this.clearTimer();

    void this.releaseScreen();

    for (let i = 0; i < 5; i++) {
      this.playBell(i * 0.4);
    }
  }

  // TREENIN NOLLAAMINEN

  resetWorkout() {
    this.clearTimer();

    void this.releaseScreen();

    this.currentIndex.set(0);
    this.remaining.set(this.workout[0].duration ?? 0);
    this.elapsed.set(0);

    this.running.set(false);
    this.started.set(false);
    this.finished.set(false);
    this.showFullWorkout.set(false);

    this.lastBeep = -1;
    this.tenSecondWarning = false;

    // Katkaistaan myös mahdolliset kesken olevat äänet.

    if (this.audioContext) {
      void this.audioContext.close().catch(() => {});

      this.audioContext = null;
      this.audioOutput = null;
    }
  }

  // TREENIOHJELMAN NÄYTTÄMINEN

  toggleWorkoutList() {
    this.showFullWorkout.update(value => !value);
  }

  // ÄÄNIASETUKSET

  toggleSound() {
    this.soundEnabled.update(value => !value);

    if (this.soundEnabled()) {
      this.initAudio();
    }

    if (this.audioContext && this.audioOutput) {
      this.audioOutput.gain.setTargetAtTime(
        this.soundEnabled() ? 0.85 : 0,
        this.audioContext.currentTime,
        0.01
      );
    }

    if (this.soundEnabled()) {
      this.playBell();
    }
  }

  // ÄÄNTEN TESTAAMINEN

  testSound() {
    if (!this.soundEnabled()) return;

    this.initAudio();

    // Erän aloitus

    this.playBell();

    // 10 sekunnin varoitus

    this.playKnock(2);
    this.playKnock(2.22);
    this.playKnock(2.44);

    // Viimeiset kolme sekuntia

    this.playKnock(4);
    this.playKnock(5);
    this.playKnock(6);

    // Erän päättyminen

    this.playBell(7);
    this.playBell(7.35);
    this.playBell(7.70);
  }

  // ÄÄNIMOOTTORIN KÄYNNISTÄMINEN

  private initAudio() {
    try {

      if (!this.audioContext) {
        this.audioContext = new AudioContext();

        this.audioOutput =
          this.audioContext.createGain();

        this.audioOutput.gain.value =
          this.soundEnabled() ? 0.85 : 0;

        const compressor =
          this.audioContext.createDynamicsCompressor();

        compressor.threshold.value = -12;
        compressor.knee.value = 12;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.15;

        this.audioOutput.connect(compressor);
        compressor.connect(
          this.audioContext.destination
        );
      }

      if (this.audioContext.state !== 'running') {
        void this.audioContext.resume().catch(() => {});
      }

    } catch (error) {
      console.warn(
        'Ääntä ei voitu käynnistää',
        error
      );
    }
  }

  // NYRKKEILYKELLO

  private playBell(delay = 0) {
    if (!this.soundEnabled()) return;
    if (!this.audioContext || !this.audioOutput) return;

    const context = this.audioContext;
    const start = context.currentTime + delay;

    const partials = [
      { frequency: 520, volume: 0.30, decay: 1.10 },
      { frequency: 780, volume: 0.23, decay: 0.85 },
      { frequency: 1105, volume: 0.16, decay: 0.65 },
      { frequency: 1450, volume: 0.12, decay: 0.45 },
      { frequency: 2110, volume: 0.08, decay: 0.30 },
      { frequency: 2850, volume: 0.04, decay: 0.15 }
    ];

    for (const partial of partials) {

      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = 'sine';

      oscillator.frequency.value =
        partial.frequency;

      gain.gain.setValueAtTime(
        0.001,
        start
      );

      gain.gain.exponentialRampToValueAtTime(
        partial.volume,
        start + 0.003
      );

      gain.gain.exponentialRampToValueAtTime(
        0.001,
        start + partial.decay
      );

      oscillator.connect(gain);
      gain.connect(this.audioOutput);

      oscillator.start(start);

      oscillator.stop(
        start + partial.decay + 0.01
      );

      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    }

    // Metallisen iskun alkuääni

    this.playImpact(
      start,
      0.035,
      2200,
      0.16
    );
  }

  // PUINEN KOPAUTUS

  private playKnock(delay = 0) {
    if (!this.soundEnabled()) return;
    if (!this.audioContext || !this.audioOutput) return;

    const context = this.audioContext;
    const start = context.currentTime + delay;

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = 'sine';

    oscillator.frequency.setValueAtTime(
      340,
      start
    );

    oscillator.frequency.exponentialRampToValueAtTime(
      160,
      start + 0.09
    );

    gain.gain.setValueAtTime(
      0.001,
      start
    );

    gain.gain.exponentialRampToValueAtTime(
      0.45,
      start + 0.003
    );

    gain.gain.exponentialRampToValueAtTime(
      0.001,
      start + 0.12
    );

    oscillator.connect(gain);
    gain.connect(this.audioOutput);

    oscillator.start(start);
    oscillator.stop(start + 0.13);

    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };

    this.playImpact(
      start,
      0.055,
      850,
      0.35
    );
  }

  // ISKUN LUONNOLLINEN ALKUÄÄNI

  private playImpact(
    start: number,
    duration: number,
    frequency: number,
    volume: number
  ) {
    if (!this.audioContext || !this.audioOutput) return;

    const context = this.audioContext;

    const length = Math.max(
      1,
      Math.floor(context.sampleRate * duration)
    );

    const buffer = context.createBuffer(
      1,
      length,
      context.sampleRate
    );

    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      data[i] =
        (Math.random() * 2 - 1) *
        Math.pow(1 - i / length, 3);
    }

    const source = context.createBufferSource();
    source.buffer = buffer;

    const filter = context.createBiquadFilter();

    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.2;

    const gain = context.createGain();
    gain.gain.value = volume;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.audioOutput);

    source.start(start);

    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  // NÄYTÖN PÄÄLLÄ PITÄMINEN

  private async keepScreenAwake() {
    if (!('wakeLock' in navigator)) return;

    if (document.visibilityState !== 'visible') return;

    if (this.wakeLock && !this.wakeLock.released) return;

    if (this.wakeLockPending) return;

    this.wakeLockPending = true;

    try {

      const lock =
        await navigator.wakeLock.request('screen');

      if (!this.started() || this.finished()) {
        await lock.release();
        return;
      }

      this.wakeLock = lock;
      this.screenAwake.set(true);

      lock.addEventListener('release', () => {

        if (this.wakeLock === lock) {
          this.wakeLock = null;
          this.screenAwake.set(false);
        }

      });

    } catch (error) {

      console.warn(
        'Näyttöä ei voitu pitää päällä',
        error
      );

    } finally {
      this.wakeLockPending = false;
    }
  }

  // NÄYTÖN LUKITUKSEN VAPAUTTAMINEN

  private async releaseScreen() {
    const lock = this.wakeLock;

    this.wakeLock = null;
    this.screenAwake.set(false);

    if (lock && !lock.released) {
      await lock.release().catch(() => {});
    }
  }

  // SOVELLUKSEEN PALAAMINEN

  private visibilityHandler = () => {

    if (
      document.visibilityState === 'visible' &&
      this.started() &&
      !this.finished()
    ) {
      void this.keepScreenAwake();
    }

  };

  constructor() {
    document.addEventListener(
      'visibilitychange',
      this.visibilityHandler
    );
  }

  // AJAN MUOTOILU

  formatTime(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  // AJASTIMEN TYHJENTÄMINEN

  private clearTimer() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy() {
    this.clearTimer();

    void this.releaseScreen();

    document.removeEventListener(
      'visibilitychange',
      this.visibilityHandler
    );

    if (this.audioContext) {
      void this.audioContext.close().catch(() => {});
    }
  }
}
