import type { GenerativeStrategy, GenerationContext, GeneratedNote } from './types';

export class ImpressionistMelodyStrategy implements GenerativeStrategy {
    private availableNotes: string[];
    private durations = [1.0, 0.5, 0.25]; // 2分, 4分, 8分

    constructor(rangeMin: string, rangeMax: string) {
        this.availableNotes = this.generateChromatic(rangeMin, rangeMax);
        this.availableNotes.push("REST"); // 休符
    }

    private getMidi(noteStr: string): number {
        if (!noteStr || noteStr === "REST") return 60;
        const noteMap: any = { "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11 };
        const match = noteStr.match(/^([A-G][#b]?)(-?\d+)$/);
        if (!match) return 60;
        let noteName = match[1];
        if (noteName === "Db") noteName = "C#"; if (noteName === "Eb") noteName = "D#";
        if (noteName === "Gb") noteName = "F#"; if (noteName === "Ab") noteName = "G#"; if (noteName === "Bb") noteName = "A#";
        return noteMap[noteName] + (parseInt(match[2], 10) + 1) * 12;
    }

    private midiToNote(midi: number): string {
        const keys = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
        return `${keys[midi % 12]}${Math.floor(midi / 12) - 1}`;
    }

    private generateChromatic(min: string, max: string): string[] {
        const notes: string[] = [];
        for (let m = this.getMidi(min); m <= this.getMidi(max); m++) notes.push(this.midiToNote(m));
        return notes;
    }

    // ★追加：指定されたキー（メジャースケール）に属する音かどうかを判定
    private isNoteInKey(midi: number, keyStr: string): boolean {
        if (!keyStr) return true;
        const keyMidi = this.getMidi(keyStr + "0") % 12;
        const normalizedMidi = (midi - keyMidi + 120) % 12;
        const majorScaleIntervals = [0, 2, 4, 5, 7, 9, 11]; // メジャースケール
        return majorScaleIntervals.includes(normalizedMidi);
    }

    private mixProbabilities(weights: number[], influence: number): number[] {
        const norm = (influence + 1) / 2; // 0(カオス) 〜 1(厳密)
        return weights.map(strictWeight => {
            const chaosWeight = 10;
            return Math.max((strictWeight * norm) + (chaosWeight * (1 - norm)), 0.001);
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
        const durationSec = this.durations[Math.floor(Math.random() * this.durations.length)];
        const rootMidi = context.rootNote ? this.getMidi(context.rootNote) : 60;
        const myPrevMidi = this.getMidi(context.lastNote);
        const normEmotion = (context.emotionValue + 1) / 2; // 0.0 〜 1.0

        const noteWeights = this.availableNotes.map(note => {
            if (note === "REST") return 4; // 休符はキーに依存せず一定確率で発生

            const myMidi = this.getMidi(note);
            const isInKey = this.isNoteInKey(myMidi, context.currentKey);
            let weight = 0;

            // 1. メロディの動きやすさ（順次進行を好む）
            const diff = Math.abs(myMidi - myPrevMidi);
            if (diff === 1 || diff === 2) weight += 8;
            else if (diff === 3 || diff === 4) weight += 4;
            else if (diff === 0) weight += 2;

            // 2. ルート音に対する協和性
            const intervalClass = (myMidi - rootMidi + 120) % 12;
            const consonantIntervals = [0, 2, 4, 5, 7, 9, 11]; // メジャー系の響き
            if (consonantIntervals.includes(intervalClass)) {
                weight += 5;
            }

            // 3. ★キー（調性）によるフィルタリング
            if (isInKey) {
                weight += 10 * normEmotion; // キー内の音はポジティブ時にボーナス
            } else {
                weight *= (1 - normEmotion); // キー外の音はポジティブ時に 0（シャットアウト）される
            }

            return weight;
        });

        const finalWeights = this.mixProbabilities(noteWeights, context.emotionValue);
        const nextNote = this.availableNotes[this.weightedRandom(finalWeights)];

        return { note: nextNote, durationSec };
    }
}