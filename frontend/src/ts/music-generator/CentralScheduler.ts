import { Track } from './Track';

export class CentralScheduler {
    private audioContext: AudioContext;
    private tracks: Track[];
    public emotionValue: number = 0.0;
    public currentKey: string = "C"; // ★追加：現在のキー

    private isPlaying: boolean = false;
    private timerId: number | null = null;
    private nextNoteTimes: number[] = [];

    constructor(audioContext: AudioContext, tracks: Track[]) {
        this.audioContext = audioContext;
        this.tracks = tracks;
    }

    public start() {
        if (this.isPlaying) return;
        this.isPlaying = true;
        const now = this.audioContext.currentTime;
        this.nextNoteTimes = this.tracks.map(() => now + 0.1);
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
                const lowerNote = i > 0 ? this.tracks[i-1].currentNote : undefined;

                // ★修正：this.currentKey を渡す
                const duration = this.tracks[i].scheduleNextNote(this.nextNoteTimes[i], this.emotionValue, lowerNote, rootNote, this.currentKey);
                this.nextNoteTimes[i] += duration;
            }
        }
        this.timerId = window.setTimeout(() => this.tick(), 25);
    }
}