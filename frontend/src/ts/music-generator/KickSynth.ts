import type { Instrument, GenerativeStrategy, GenerationContext, GeneratedNote } from './types';

export class KickSynth implements Instrument {
    private audioContext: AudioContext;
    private outputNode: AudioNode;

    constructor(audioContext: AudioContext, outputNode?: AudioNode) {
        this.audioContext = audioContext;
        this.outputNode = outputNode || audioContext.destination;
    }

    public playNote(note: string, startTime: number): void {
        if (note === "REST") return;

        const osc = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();

        osc.type = 'sine';

        // ピッチエンベロープ
        osc.frequency.setValueAtTime(150, startTime);
        osc.frequency.setTargetAtTime(40, startTime, 0.05);

        // 音量エンベロープ
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(1.0, startTime + 0.01);
        gain.gain.setTargetAtTime(0, startTime + 0.01, 0.1); // 滑らかに消音

        osc.connect(gain);
        gain.connect(this.outputNode);

        osc.start(startTime);

        // 確実に音が消えるタイミング(0.6秒後)で停止
        osc.stop(startTime + 0.6);
    }

    public stopAll(): void {}
}

export class SteadyBeatStrategy implements GenerativeStrategy {
    public generateNext(context: GenerationContext): GeneratedNote {
        const chaos = context.emotionValue < 0 ? Math.random() : 1.0;
        const note = chaos > 0.3 ? "KICK" : "REST";
        return { note: note, durationSec: 1.0 };
    }
}