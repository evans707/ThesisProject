import type { GenerativeStrategy, GenerationContext, GeneratedNote } from './types';

export class CounterpointStrategy implements GenerativeStrategy {
    private baseWeights: number[];
    private availableNotes: string[];
    private durations = [2.0, 1.0, 0.5, 0.25]; // 1n, 2n, 4n, 8n

    constructor(rangeMin: string, rangeMax: string, baseWeights: number[]) {
        this.baseWeights = baseWeights;
        // 指定された音域の「すべての半音」を生成する
        this.availableNotes = this.generateChromaticRange(rangeMin, rangeMax);
    }

    // MIDIノート番号への変換（#とbの異名同音も処理）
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

    // MIDIノート番号から文字列への変換（#表記に統一）
    private midiToNote(midi: number): string {
        const keys = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
        const octave = Math.floor(midi / 12) - 1;
        const noteName = keys[midi % 12];
        return `${noteName}${octave}`;
    }

    // 指定範囲のクロマチックスケール（全半音）を配列で生成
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
        const norm = (influence + 1) / 2; // -1.0~1.0 を 0.0~1.0 に変換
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
        // 1. 長さの決定
        const durationWeights = this.mixProbabilities(this.baseWeights, context.emotionValue);
        const durationSec = this.durations[this.weightedRandom(durationWeights)];

        const myPrevMidi = this.getMidi(context.lastNote);
        const lowerMidi = context.lowerVoiceNote ? this.getMidi(context.lowerVoiceNote) : null;

        // 2. 音階の決定（度数ベースの評価ロジック）
        const noteWeights = this.availableNotes.map(note => {
            const myNextMidi = this.getMidi(note);
            let weight = 1; // 基礎点

            // 【評価軸A：水平方向（自身の前の音からの動き）】
            const horizontalDiff = Math.abs(myNextMidi - myPrevMidi);

            if (horizontalDiff === 0) {
                weight += 0; // 同音反復は避ける
            } else if (horizontalDiff === 1 || horizontalDiff === 2) {
                weight += 8; // 順次進行（半音・全音での滑らかな動き）を基本とする
            } else if (horizontalDiff === 3 || horizontalDiff === 4) {
                weight += 5; // 3度の跳躍
            } else if (horizontalDiff === 6 || horizontalDiff === 10 || horizontalDiff === 11) {
                weight += 4; // 無調音楽らしい不協和な跳躍（増4度、短7度、長7度）にボーナス
            } else {
                weight += 2; // その他の跳躍（完全4度、完全5度など）
            }

            // 【評価軸B：垂直方向（下の声部とのハーモニー）】
            if (lowerMidi !== null) {
                const verticalDiff = Math.abs(myNextMidi - lowerMidi);
                const intervalClass = verticalDiff % 12; // オクターブを無視した度数差（0〜11）

                // 伝統的な協和音程（短/長3度、完全4/5度、短/長6度）
                if ([3, 4, 5, 7, 8, 9].includes(intervalClass)) {
                    weight += 6;
                }
                // オクターブ・ユニゾン
                else if (intervalClass === 0) {
                    weight += 3;
                }
                // 無調的な緊張感を生む不協和音程（短/長2度、増4度、短/長7度）
                else if ([1, 2, 6, 10, 11].includes(intervalClass)) {
                    weight += 4;
                }

                // 【評価軸C：対位法的な反行ルール】
                // 下の声部が高い位置(Midi60=C4以上)にいるなら、自分は下がりたい
                if (lowerMidi >= 60 && myNextMidi < myPrevMidi) weight += 5;
                if (lowerMidi < 60 && myNextMidi > myPrevMidi) weight += 5;
            }

            return weight;
        });

        // 感情値による最終的な確率のブレンド（-1.0なら上記の計算を無視して完全ランダムになる）
        const finalNoteWeights = this.mixProbabilities(noteWeights, context.emotionValue);
        const nextNote = this.availableNotes[this.weightedRandom(finalNoteWeights)];

        return { note: nextNote, durationSec };
    }
}