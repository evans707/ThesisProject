import { Track } from './Track';
import { MidiRecorder } from './MidiRecorder';

export class CentralScheduler {
    private audioContext: AudioContext;
    private tracks: Track[];
    private _emotionValue: number = 0.0;
    private _currentKey: string = "C";

    private isPlaying: boolean = false;
    private timerId: number | null = null;
    private nextNoteTimes: number[] = [];

    public readonly recorder: MidiRecorder = new MidiRecorder();

    constructor(audioContext: AudioContext, tracks: Track[]) {
        this.audioContext = audioContext;
        this.tracks = tracks;
    }

    public get emotionValue(): number {
        return this._emotionValue;
    }

    public set emotionValue(val: number) {
        this._emotionValue = val;
        if (this.isPlaying) {
            this.recorder.recordStateChange(this.audioContext.currentTime, this._emotionValue, this._currentKey);
        }
    }

    public get currentKey(): string {
        return this._currentKey;
    }

    public set currentKey(key: string) {
        this._currentKey = key;
        if (this.isPlaying) {
            this.recorder.recordStateChange(this.audioContext.currentTime, this._emotionValue, this._currentKey);
        }
    }

    public start() {
        if (this.isPlaying) return;
        this.isPlaying = true;
        const startTime = this.audioContext.currentTime + 0.1;
        this.nextNoteTimes = this.tracks.map(() => startTime);

        this.recorder.start(
            startTime,
            this.tracks.map(t => t.name),
            this._emotionValue,
            this._currentKey
        );

        this.tick();
    }

    public stop() {
        this.isPlaying = false;
        if (this.timerId) {
            clearTimeout(this.timerId);
            this.timerId = null;
        }
        this.tracks.forEach(track => track.stop());
    }

    private tick() {
        if (!this.isPlaying) return;
        const lookahead = 0.1;

        for (let i = 0; i < this.tracks.length; i++) {
            while (this.nextNoteTimes[i] < this.audioContext.currentTime + lookahead) {
                const rootNote = this.tracks[0].currentNote;
                const lowerNote = i > 0 ? this.tracks[i - 1].currentNote : undefined;

                const generated = this.tracks[i].scheduleNextNote(
                    this.nextNoteTimes[i],
                    this._emotionValue,
                    lowerNote,
                    rootNote,
                    this._currentKey
                );

                this.recorder.recordNote(
                    this.tracks[i].name,
                    generated.note,
                    this.nextNoteTimes[i],
                    generated.durationSec
                );

                this.nextNoteTimes[i] += generated.durationSec;
            }
        }
        this.timerId = window.setTimeout(() => this.tick(), 25);
    }
}