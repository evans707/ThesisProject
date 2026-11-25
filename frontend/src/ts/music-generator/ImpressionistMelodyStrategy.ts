import type { GenerativeStrategy, GenerationContext, GeneratedNote } from './types';

export class ImpressionistMelodyStrategy implements GenerativeStrategy {
    private availableNotes: string[];
    private durations = [1.0, 0.5, 0.25];

    constructor(rangeMin: string, rangeMax: string) {
        this.availableNotes = this.generateChromatic(rangeMin, rangeMax);
        this.availableNotes.push("REST");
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

    private isNoteInKey(midi: number, keyStr: string): boolean {
        const keyMidi = this.getMidi((keyStr || "C") + "0") % 12;
        const normalizedMidi = (midi - keyMidi + 120) % 12;
        const majorScaleIntervals = [0, 2, 4, 5, 7, 9, 11];
        return majorScaleIntervals.includes(normalizedMidi);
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
        const durationWeights = context.emotionValue >= 0
            ? [4 + context.emotionValue * 4, 4, 2 - context.emotionValue]
            : [2, 4, 4 + (-context.emotionValue) * 4];
        const durationSec = this.durations[this.weightedRandom(durationWeights)];

        const rootMidi = context.rootNote ? this.getMidi(context.rootNote) : 60;
        const lowerMidi = context.lowerVoiceNote ? this.getMidi(context.lowerVoiceNote) : rootMidi;
        const myPrevMidi = this.getMidi(context.lastNote);

        const dissonantWeights: number[] = [];
        const diatonicWeights: number[] = [];
        const consonantWeights: number[] = [];

        for (const note of this.availableNotes) {
            if (note === "REST") {
                dissonantWeights.push(6.0);
                diatonicWeights.push(5.0);
                consonantWeights.push(6.0);
                continue;
            }

            const myMidi = this.getMidi(note);
            const inKey = this.isNoteInKey(myMidi, context.currentKey);
            const rootInterval = (myMidi - rootMidi + 120) % 12;
            const lowerInterval = (myMidi - lowerMidi + 120) % 12;
            const stepDiff = Math.abs(myMidi - myPrevMidi);
            const semitoneClash = [1, 11].includes(rootInterval) || [1, 11].includes(lowerInterval);

            let dWeight = 1.0;
            if (!inKey) dWeight += 6.0;

            if (semitoneClash || rootInterval === 6 || lowerInterval === 6) {
                dWeight += 15.0;
            } else if ([2, 10].includes(rootInterval) || [2, 10].includes(lowerInterval)) {
                dWeight += 8.0;
            }

            if (stepDiff === 6 || stepDiff >= 10) {
                dWeight += 5.0;
            }
            dissonantWeights.push(dWeight);

            let zWeight = inKey ? 12.0 : 0.5;
            if (inKey && stepDiff <= 4) {
                zWeight += 4.0;
            }

            if (semitoneClash) {
                const exactHalfStep = Math.abs(myMidi - rootMidi) === 1 || Math.abs(myMidi - lowerMidi) === 1;
                zWeight *= exactHalfStep ? 0.005 : 0.03;
            }
            diatonicWeights.push(zWeight);

            let cWeight = 0.0;
            if (inKey) {
                const pleasantIntervals: { [key: number]: number } = {
                    0: 12.0,
                    2: 10.0,
                    3: 10.0,
                    4: 12.0,
                    5: 5.0,
                    7: 12.0,
                    9: 10.0,
                    11: 9.0
                };
                cWeight = pleasantIntervals[rootInterval] ?? 1.0;

                if (stepDiff === 1 || stepDiff === 2) cWeight += 8.0;
                else if (stepDiff === 3 || stepDiff === 4) cWeight += 5.0;
                else if (stepDiff === 0) cWeight += 2.0;

                if ([1, 11].includes(lowerInterval)) {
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

        return { note: nextNote, durationSec };
    }
}