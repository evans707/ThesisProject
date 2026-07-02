import type { Instrument, GenerativeStrategy, GenerationContext } from './types';

export class Track {
    public name: string;
    public currentNote: string;

    private instrument: Instrument;
    private strategy: GenerativeStrategy;

    constructor(name: string, instrument: Instrument, strategy: GenerativeStrategy, initialNote: string) {
        this.name = name;
        this.instrument = instrument;
        this.strategy = strategy;
        this.currentNote = initialNote;
    }

    // ★修正：currentKey を受け取ってContextに渡す
    public scheduleNextNote(timeToPlay: number, emotionValue: number, lowerVoiceNote?: string, rootNote?: string, currentKey: string = "C"): number {
        const context: GenerationContext = { emotionValue, lastNote: this.currentNote, lowerVoiceNote, rootNote, currentKey };
        const result = this.strategy.generateNext(context);

        this.instrument.playNote(result.note, timeToPlay, result.durationSec);

        if (result.note !== "REST") {
            this.currentNote = result.note;
        }

        return result.durationSec;
    }

    public stop() {
        this.instrument.stopAll();
    }
}