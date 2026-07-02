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

    // ★追加：指定されたキー（メジャースケール）に属する音かどうかを判定する
    private isNoteInKey(midi: number, keyStr: string): boolean {
        const keyMidi = this.getMidi(keyStr + "0") % 12;
        const normalizedMidi = (midi - keyMidi + 120) % 12;
        const majorScaleIntervals = [0, 2, 4, 5, 7, 9, 11]; // メジャースケールの構成音
        return majorScaleIntervals.includes(normalizedMidi);
    }

    private mixProbabilities(weights: number[], influence: number): number[] {
        const norm = (influence + 1) / 2; // 0(カオス) 〜 1(厳密)
        return weights.map(strictWeight => {
            const chaosWeight = 10; // カオス時の基本重み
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
        return 0; // fallback
    }

    public generateNext(context: GenerationContext): GeneratedNote {
        const rootMidi = context.rootNote ? this.getMidi(context.rootNote) : 60;
        const myPrevMidi = this.getMidi(context.lastNote);
        const normEmotion = (context.emotionValue + 1) / 2; // 0.0 〜 1.0

        const noteWeights = this.availableNotes.map(note => {
            const myMidi = this.getMidi(note);
            const isInKey = this.isNoteInKey(myMidi, context.currentKey);
            let intervalWeight = 0;

            // 1. ルート音からの相対的な度数（インターバル）を評価
            if (this.voiceRole === "root") {
                const diff = Math.abs(myMidi - myPrevMidi);
                if (diff === 0) intervalWeight = 2;
                else if (diff <= 5) intervalWeight = 10; // ベースはあまり大きく飛ばない
                else intervalWeight = 2;
            } else {
                const intervalClass = (myMidi - rootMidi + 120) % 12;
                if (this.voiceRole === "third") {
                    if (intervalClass === 3 || intervalClass === 4) intervalWeight = 10; // 長短3度
                } else if (this.voiceRole === "seventh") {
                    if (intervalClass === 10 || intervalClass === 11) intervalWeight = 10; // 長短7度
                    if (intervalClass === 9) intervalWeight = 5; // 6th
                } else if (this.voiceRole === "tension") {
                    if (intervalClass === 2 || intervalClass === 5 || intervalClass === 9) intervalWeight = 10; // 9th, 11th, 13th
                }
            }

            // 2. ★キー（調性）によるフィルタリング
            if (isInKey) {
                // キーに合っている音は、ポジティブになるほどボーナスを得る
                intervalWeight += 10 * normEmotion;
            } else {
                // キーから外れた音は、ポジティブになるほど重みが 0 に近づく（完全シャットアウト）
                intervalWeight *= (1 - normEmotion);
            }

            return intervalWeight;
        });

        const finalWeights = this.mixProbabilities(noteWeights, context.emotionValue);
        const nextNote = this.availableNotes[this.weightedRandom(finalWeights)];

        return { note: nextNote, durationSec: 2.0 }; // コードは全音符固定
    }
}