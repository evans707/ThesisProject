import type { GenerativeStrategy, GenerationContext, GeneratedNote } from './types';

export class CounterpointStrategy implements GenerativeStrategy {
    private baseWeights: number[];
    private availableNotes: string[];
    private durations = [2.0, 1.0, 0.5, 0.25];

    constructor(rangeMin: string, rangeMax: string, baseWeights: number[]) {
        this.baseWeights = baseWeights;
        this.availableNotes = this.generateChromaticRange(rangeMin, rangeMax);
    }

    private getMidi(noteStr: string): number {
        if (!noteStr) return 60;
        const match = noteStr.match(/^([A-G][#b]?)(-?\d+)$/);
        if (!match) return 60;

        let noteName = match[1];
        const octave = parseInt(match[2], 10);

        if (noteName === "Db") noteName = "C#";
        if (noteName === "Eb") noteName = "D#";
        if (noteName === "Gb") noteName = "F#";
        if (noteName === "Ab") noteName = "G#";
        if (noteName === "Bb") noteName = "A#";

        const noteMap: { [key: string]: number } = {
            "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11
        };
        return noteMap[noteName] + (octave + 1) * 12;
    }

    private midiToNote(midi: number): string {
        const keys = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
        const octave = Math.floor(midi / 12) - 1;
        const noteName = keys[midi % 12];
        return `${noteName}${octave}`;
    }

    private generateChromaticRange(min: string, max: string): string[] {
        const minMidi = this.getMidi(min);
        const maxMidi = this.getMidi(max);
        const notes: string[] = [];
        for (let m = minMidi; m <= maxMidi; m++) {
            notes.push(this.midiToNote(m));
        }
        return notes;
    }

    private mixProbabilities(weights: number[], influence: number): number[] {
        const norm = (influence + 1) / 2;
        const maxW = Math.max(...weights) || 1;
        return weights.map(w => {
            const randomPart = maxW / 2;
            return (w * norm) + (randomPart * (1 - norm)) + 0.1;
        });
    }

    private weightedRandom(weights: number[]): number {
        const total = weights.reduce((a, b) => a + b, 0);
        let r = Math.random() * total;
        for (let i = 0; i < weights.length; i++) {
            if (r < weights[i]) return i;
            r -= weights[i];
        }
        return 0;
    }

    public generateNext(context: GenerationContext): GeneratedNote {
        const durationWeights = this.mixProbabilities(this.baseWeights, context.emotionValue);
        const durationSec = this.durations[this.weightedRandom(durationWeights)];

        const myPrevMidi = this.getMidi(context.lastNote);
        const lowerMidi = context.lowerVoiceNote ? this.getMidi(context.lowerVoiceNote) : null;

        const noteWeights = this.availableNotes.map(note => {
            const myNextMidi = this.getMidi(note);
            let weight = 1

            const horizontalDiff = Math.abs(myNextMidi - myPrevMidi);

            if (horizontalDiff === 0) {
                weight += 0;
            } else if (horizontalDiff === 1 || horizontalDiff === 2) {
                weight += 8;
            } else if (horizontalDiff === 3 || horizontalDiff === 4) {
                weight += 5;
            } else if (horizontalDiff === 6 || horizontalDiff === 10 || horizontalDiff === 11) {
                weight += 4;
            } else {
                weight += 2;
            }

            if (lowerMidi !== null) {
                const verticalDiff = Math.abs(myNextMidi - lowerMidi);
                const intervalClass = verticalDiff % 12;

                if ([3, 4, 5, 7, 8, 9].includes(intervalClass)) {
                    weight += 6;
                }
                else if (intervalClass === 0) {
                    weight += 3;
                }
                else if ([1, 2, 6, 10, 11].includes(intervalClass)) {
                    weight += 4;
                }

                if (lowerMidi >= 60 && myNextMidi < myPrevMidi) weight += 5;
                if (lowerMidi < 60 && myNextMidi > myPrevMidi) weight += 5;
            }

            return weight;
        });

        const finalNoteWeights = this.mixProbabilities(noteWeights, context.emotionValue);
        const nextNote = this.availableNotes[this.weightedRandom(finalNoteWeights)];

        return { note: nextNote, durationSec };
    }
}