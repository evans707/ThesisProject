import type { GenerativeStrategy, GenerationContext, GeneratedNote } from './types';

export class ImpressionistChordStrategy implements GenerativeStrategy {
    private voiceRole: "root" | "third" | "seventh" | "tension";
    private availableNotes: string[];

    constructor(rangeMin: string, rangeMax: string, voiceRole: "root" | "third" | "seventh" | "tension") {
        this.voiceRole = voiceRole;
        this.availableNotes = this.generateChromatic(rangeMin, rangeMax);
    }

    private getMidi(noteStr: string): number {
        if (!noteStr || noteStr === "REST") return 60;
        const noteMap: { [key: string]: number } = {
            "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5,
            "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11
        };
        const match = noteStr.match(/^([A-G][#b]?)(-?\d+)$/);
        if (!match) return 60;
        let noteName = match[1];
        if (noteName === "Db") noteName = "C#";
        if (noteName === "Eb") noteName = "D#";
        if (noteName === "Gb") noteName = "F#";
        if (noteName === "Ab") noteName = "G#";
        if (noteName === "Bb") noteName = "A#";
        return noteMap[noteName] + (parseInt(match[2], 10) + 1) * 12;
    }

    private midiToNote(midi: number): string {
        const keys = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
        return `${keys[midi % 12]}${Math.floor(midi / 12) - 1}`;
    }

    private generateChromatic(min: string, max: string): string[] {
        const notes: string[] = [];
        for (let m = this.getMidi(min); m <= this.getMidi(max); m++) {
            notes.push(this.midiToNote(m));
        }
        return notes;
    }

    private getKeyInterval(midi: number, keyStr: string): number {
        const keyMidi = this.getMidi((keyStr || "C") + "0") % 12;
        return (midi - keyMidi + 120) % 12;
    }

    private isNoteInKey(midi: number, keyStr: string): boolean {
        const keyInterval = this.getKeyInterval(midi, keyStr);
        const majorScaleIntervals = [0, 2, 4, 5, 7, 9, 11];
        return majorScaleIntervals.includes(keyInterval);
    }

    private hasSemitoneClash(myMidi: number, rootMidi: number, lowerMidi: number): boolean {
        if (this.voiceRole === "root") return false;
        const rootInterval = (myMidi - rootMidi + 120) % 12;
        const lowerInterval = (myMidi - lowerMidi + 120) % 12;
        return [1, 11].includes(rootInterval) || [1, 11].includes(lowerInterval);
    }

    private blendThreeModes(
        dissonantWeights: number[],
        diatonicWeights: number[],
        consonantWeights: number[],
        emotionValue: number
    ): number[] {
        const e = Math.max(-1, Math.min(1, emotionValue));
        let wNeg = 0;
        let wZero = 0;
        let wPos = 0;

        if (e <= 0) {
            wNeg = -e;
            wZero = 1 + e;
        } else {
            wZero = 1 - e;
            wPos = e;
        }

        return this.availableNotes.map((_, i) => {
            return (dissonantWeights[i] * wNeg) +
                (diatonicWeights[i] * wZero) +
                (consonantWeights[i] * wPos);
        });
    }

    private weightedRandom(weights: number[]): number {
        const total = weights.reduce((a, b) => a + b, 0);
        if (total <= 0) {
            return Math.floor(Math.random() * weights.length);
        }
        let r = Math.random() * total;
        for (let i = 0; i < weights.length; i++) {
            if (r < weights[i]) return i;
            r -= weights[i];
        }
        return 0;
    }

    public generateNext(context: GenerationContext): GeneratedNote {
        const rootMidi = context.rootNote ? this.getMidi(context.rootNote) : 60;
        const lowerMidi = context.lowerVoiceNote ? this.getMidi(context.lowerVoiceNote) : rootMidi;
        const myPrevMidi = this.getMidi(context.lastNote);

        const dissonantWeights: number[] = [];
        const diatonicWeights: number[] = [];
        const consonantWeights: number[] = [];

        for (const note of this.availableNotes) {
            const myMidi = this.getMidi(note);
            const inKey = this.isNoteInKey(myMidi, context.currentKey);
            const keyInterval = this.getKeyInterval(myMidi, context.currentKey);
            const rootInterval = (myMidi - rootMidi + 120) % 12;
            const lowerInterval = (myMidi - lowerMidi + 120) % 12;
            const semitoneClash = this.hasSemitoneClash(myMidi, rootMidi, lowerMidi);

            let dWeight = 1.0;
            if (!inKey) dWeight += 6.0;

            if (this.voiceRole === "root") {
                const diff = Math.abs(myMidi - myPrevMidi) % 12;
                if ([1, 6, 11].includes(diff)) dWeight += 12.0;
                else if ([2, 10].includes(diff)) dWeight += 6.0;
            } else {
                if (semitoneClash || rootInterval === 6 || lowerInterval === 6) {
                    dWeight += 15.0;
                } else if ([2, 10].includes(rootInterval) || [2, 10].includes(lowerInterval)) {
                    dWeight += 8.0;
                }
            }
            dissonantWeights.push(dWeight);

            let zWeight = inKey ? 12.0 : 0.5;
            if (inKey && this.voiceRole === "root") {
                const diff = Math.abs(myMidi - myPrevMidi);
                if (diff <= 7) zWeight += 3.0;
            }

            if (semitoneClash) {
                const exactHalfStep = Math.abs(myMidi - rootMidi) === 1 || Math.abs(myMidi - lowerMidi) === 1;
                zWeight *= exactHalfStep ? 0.005 : 0.03;
            }
            diatonicWeights.push(zWeight);

            let cWeight = 0.0;
            if (inKey) {
                if (this.voiceRole === "root") {
                    if ([0, 5, 7, 9].includes(keyInterval)) cWeight = 14.0;
                    else if ([2, 4].includes(keyInterval)) cWeight = 7.0;
                    else cWeight = 1.0;

                    const diff = Math.abs(myMidi - myPrevMidi);
                    if (diff === 0) cWeight += 2.0;
                    else if (diff <= 5) cWeight += 4.0;
                } else if (this.voiceRole === "third") {
                    if (rootInterval === 4 || rootInterval === 3) cWeight = 15.0;
                    else if (rootInterval === 7) cWeight = 4.0;
                } else if (this.voiceRole === "seventh") {
                    if (rootInterval === 11) cWeight = 14.0;
                    else if (rootInterval === 9) cWeight = 12.0;
                    else if (rootInterval === 10) cWeight = 8.0;
                    else if (rootInterval === 7) cWeight = 6.0;
                } else if (this.voiceRole === "tension") {
                    if (rootInterval === 2) cWeight = 14.0;
                    else if (rootInterval === 7) cWeight = 12.0;
                    else if (rootInterval === 9) cWeight = 10.0;
                    else if (rootInterval === 0) cWeight = 6.0;
                }

                if (this.voiceRole !== "root" && [1, 11].includes(lowerInterval)) {
                    cWeight *= 0.02;
                }
            }
            consonantWeights.push(cWeight);
        }

        const finalWeights = this.blendThreeModes(
            dissonantWeights,
            diatonicWeights,
            consonantWeights,
            context.emotionValue
        );
        const nextNote = this.availableNotes[this.weightedRandom(finalWeights)];

        return { note: nextNote, durationSec: 2.0 };
    }
}