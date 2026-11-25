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
        filter.frequency.setTargetAtTime(400, startTime, 0.1);

        const gain = this.audioContext.createGain();

        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.4, startTime + 0.02);

        gain.gain.setTargetAtTime(0.1, startTime + 0.02, 0.1);

        const stopTime = startTime + durationSec;
        gain.gain.cancelAndHoldAtTime(stopTime);
        gain.gain.linearRampToValueAtTime(0, stopTime + 0.1);

        oscBody.connect(filter);
        oscTine.connect(filter);
        filter.connect(gain);
        gain.connect(this.outputNode);

        oscBody.start(startTime);
        oscTine.start(startTime);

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