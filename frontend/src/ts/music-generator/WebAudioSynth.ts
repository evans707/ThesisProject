import type { Instrument } from './types';

export class WebAudioSynth implements Instrument {
    private audioContext: AudioContext;
    private activeGains: Set<GainNode> = new Set();
    private outputNode: AudioNode;

    constructor(audioContext: AudioContext, outputNode?: AudioNode) {
        this.audioContext = audioContext;
        this.outputNode = outputNode || audioContext.destination;
    }

    private getFreq(noteString: string): number {
        const match = noteString.match(/^([A-G][#b]?)(-?\d+)$/);
        if (!match) return 440;
        let noteName = match[1];
        if (noteName === "Db") noteName = "C#"; if (noteName === "Eb") noteName = "D#";
        if (noteName === "Gb") noteName = "F#"; if (noteName === "Ab") noteName = "G#"; if (noteName === "Bb") noteName = "A#";
        const noteMap: any = { "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11 };
        const midiNumber = noteMap[noteName] + (parseInt(match[2], 10) + 1) * 12;
        return 440 * Math.pow(2, (midiNumber - 69) / 12);
    }

    public playNote(note: string, startTime: number, durationSec: number): void {
        if (note === "REST") return;
        const freq = this.getFreq(note);

        const oscBody = this.audioContext.createOscillator();
        const oscTine = this.audioContext.createOscillator();
        oscBody.type = 'sine';
        oscTine.type = 'triangle';
        oscBody.frequency.value = freq;
        oscTine.frequency.value = freq * 2;

        const filter = this.audioContext.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3000, startTime);
        // ★修正: 衝突を防ぐため、滑らかに目標値に近づく setTargetAtTime を使用
        filter.frequency.setTargetAtTime(400, startTime, 0.1);

        const gain = this.audioContext.createGain();

        // --- ★ノイズを絶対に起こさないADSRエンベロープ ---
        // 1. Attack (立ち上がり)
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.4, startTime + 0.02);

        // 2. Decay (減衰) -> Sustain (保持)
        // 0.02秒後から、0.1という目標値に向かって滑らかに減衰させる
        gain.gain.setTargetAtTime(0.1, startTime + 0.02, 0.1);

        // 3. Release (離鍵)
        const stopTime = startTime + durationSec;
        // 【最重要】stopTimeの瞬間の音量カーブを「そのまま固定(Hold)」する
        gain.gain.cancelAndHoldAtTime(stopTime);
        // 固定した現在地から、0.1秒かけて完全にゼロにする
        gain.gain.linearRampToValueAtTime(0, stopTime + 0.1);

        oscBody.connect(filter);
        oscTine.connect(filter);
        filter.connect(gain);
        gain.connect(this.outputNode);

        oscBody.start(startTime);
        oscTine.start(startTime);

        // 4. 音が完全にゼロになった「後」にオシレーターを止める
        oscBody.stop(stopTime + 0.2);
        oscTine.stop(stopTime + 0.2);

        this.activeGains.add(gain);
        setTimeout(() => this.activeGains.delete(gain), (durationSec + 1.0) * 1000);
    }

    public stopAll(): void {
        const now = this.audioContext.currentTime;
        this.activeGains.forEach(gain => {
            gain.gain.cancelAndHoldAtTime(now);
            gain.gain.linearRampToValueAtTime(0, now + 0.1);
        });
    }
}