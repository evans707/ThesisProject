export interface Instrument {
    playNote(note: string, startTime: number, durationSec: number): void;
    stopAll(): void;
}

export type GeneratedNote = {
    note: string;
    durationSec: number;
};

export type GenerationContext = {
    emotionValue: number;
    lastNote: string;
    lowerVoiceNote?: string;
    rootNote?: string;
    currentKey: string;
};

export interface GenerativeStrategy {
    generateNext(context: GenerationContext): GeneratedNote;
}