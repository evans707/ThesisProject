interface RecordedNoteEvent {
    trackName: string;
    note: string;
    startSec: number;
    durationSec: number;
}

interface RecordedMetaEvent {
    timeSec: number;
    text: string;
}

interface MidiRawEvent {
    tick: number;
    order: number;
    bytes: number[];
}

export class MidiRecorder {
    private static readonly TPQN = 480;
    private static readonly BPM = 120;

    private startTimeSec: number | null = null;
    private trackNames: string[] = [];
    private noteEvents: RecordedNoteEvent[] = [];
    private metaEvents: RecordedMetaEvent[] = [];

    public start(startTimeSec: number, trackNames: string[], initialEmotion: number, initialKey: string): void {
        this.startTimeSec = startTimeSec;
        this.trackNames = [...trackNames];
        this.noteEvents = [];
        this.metaEvents = [];
        this.recordStateChange(startTimeSec, initialEmotion, initialKey);
    }

    public recordNote(trackName: string, note: string, timeToPlay: number, durationSec: number): void {
        if (this.startTimeSec === null || note === "REST") return;

        const relativeStart = Math.max(0, timeToPlay - this.startTimeSec);
        this.noteEvents.push({
            trackName,
            note,
            startSec: relativeStart,
            durationSec
        });
    }

    public recordStateChange(currentTimeSec: number, emotionValue: number, currentKey: string): void {
        if (this.startTimeSec === null) return;

        const relativeTime = Math.max(0, currentTimeSec - this.startTimeSec);
        this.metaEvents.push({
            timeSec: relativeTime,
            text: `emotion=${emotionValue.toFixed(2)},key=${currentKey}`
        });
    }

    public getRecordedNoteCount(): number {
        return this.noteEvents.length;
    }

    public hasData(): boolean {
        return this.noteEvents.length > 0;
    }

    private secToTicks(sec: number): number {
        const beatsPerSec = MidiRecorder.BPM / 60;
        return Math.max(0, Math.round(sec * beatsPerSec * MidiRecorder.TPQN));
    }

    private noteToMidi(noteStr: string): { midi: number; isDrum: boolean } {
        if (noteStr === "KICK") {
            return { midi: 36, isDrum: true };
        }

        const noteMap: { [key: string]: number } = {
            "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5,
            "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11
        };
        const match = noteStr.match(/^([A-G][#b]?)(-?\d+)$/);
        if (!match) return { midi: 60, isDrum: false };

        let noteName = match[1];
        if (noteName === "Db") noteName = "C#";
        if (noteName === "Eb") noteName = "D#";
        if (noteName === "Gb") noteName = "F#";
        if (noteName === "Ab") noteName = "G#";
        if (noteName === "Bb") noteName = "A#";

        const octave = parseInt(match[2], 10);
        const rawMidi = noteMap[noteName] + (octave + 1) * 12;
        return {
            midi: Math.max(0, Math.min(127, rawMidi)),
            isDrum: false
        };
    }

    private encodeVLQ(value: number): number[] {
        let v = Math.max(0, Math.round(value));
        const bytes = [v & 0x7F];
        v >>= 7;
        while (v > 0) {
            bytes.unshift((v & 0x7F) | 0x80);
            v >>= 7;
        }
        return bytes;
    }

    private encodeAscii(text: string): number[] {
        const bytes: number[] = [];
        for (let i = 0; i < text.length; i++) {
            bytes.push(text.charCodeAt(i) & 0x7F);
        }
        return bytes;
    }

    private uint32Bytes(value: number): number[] {
        return [
            (value >>> 24) & 0xFF,
            (value >>> 16) & 0xFF,
            (value >>> 8) & 0xFF,
            value & 0xFF
        ];
    }

    private uint16Bytes(value: number): number[] {
        return [
            (value >>> 8) & 0xFF,
            value & 0xFF
        ];
    }

    private wrapTrackChunk(trackBody: number[]): number[] {
        return [
            0x4D, 0x54, 0x72, 0x6B, // "MTrk"
            ...this.uint32Bytes(trackBody.length),
            ...trackBody
        ];
    }

    private buildConductorTrack(): number[] {
        const events: MidiRawEvent[] = [];

        events.push({
            tick: 0,
            order: 0,
            bytes: [0xFF, 0x51, 0x03, 0x07, 0xA1, 0x20]
        });

        events.push({
            tick: 0,
            order: 0,
            bytes: [0xFF, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]
        });

        for (const meta of this.metaEvents) {
            const textBytes = this.encodeAscii(meta.text);
            events.push({
                tick: this.secToTicks(meta.timeSec),
                order: 0,
                bytes: [0xFF, 0x01, ...this.encodeVLQ(textBytes.length), ...textBytes]
            });
        }

        events.sort((a, b) => a.tick - b.tick || a.order - b.order);

        const body: number[] = [];
        let prevTick = 0;
        for (const ev of events) {
            const delta = ev.tick - prevTick;
            body.push(...this.encodeVLQ(delta), ...ev.bytes);
            prevTick = ev.tick;
        }

        body.push(0x00, 0xFF, 0x2F, 0x00);
        return this.wrapTrackChunk(body);
    }

    private buildInstrumentTrack(trackName: string, trackIndex: number): number[] {
        const trackEvents = this.noteEvents.filter(e => e.trackName === trackName);
        const isKickTrack = trackName.toLowerCase().includes("kick");

        const channel = isKickTrack ? 9 : (trackIndex >= 9 ? (trackIndex + 1) % 16 : trackIndex % 16);

        const rawEvents: MidiRawEvent[] = [];

        const nameBytes = this.encodeAscii(trackName);
        rawEvents.push({
            tick: 0,
            order: 0,
            bytes: [0xFF, 0x03, ...this.encodeVLQ(nameBytes.length), ...nameBytes]
        });

        if (!isKickTrack) {
            rawEvents.push({
                tick: 0,
                order: 0,
                bytes: [0xC0 | channel, 4]
            });
        }

        for (const ev of trackEvents) {
            const { midi } = this.noteToMidi(ev.note);
            const startTick = this.secToTicks(ev.startSec);
            const endTick = Math.max(startTick + 1, this.secToTicks(ev.startSec + ev.durationSec));
            const velocity = isKickTrack ? 110 : 85;

            rawEvents.push({
                tick: startTick,
                order: 2,
                bytes: [0x90 | channel, midi, velocity]
            });
            rawEvents.push({
                tick: endTick,
                order: 1,
                bytes: [0x80 | channel, midi, 0x00]
            });
        }

        rawEvents.sort((a, b) => a.tick - b.tick || a.order - b.order);

        const body: number[] = [];
        let prevTick = 0;
        for (const ev of rawEvents) {
            const delta = ev.tick - prevTick;
            body.push(...this.encodeVLQ(delta), ...ev.bytes);
            prevTick = ev.tick;
        }

        body.push(0x00, 0xFF, 0x2F, 0x00);
        return this.wrapTrackChunk(body);
    }

    public buildMidiBinary(): Uint8Array {
        const conductorChunk = this.buildConductorTrack();
        const trackChunks = this.trackNames.map((name, idx) => this.buildInstrumentTrack(name, idx));
        const totalTracks = 1 + trackChunks.length;

        const headerChunk = [
            0x4D, 0x54, 0x68, 0x64,
            0x00, 0x00, 0x00, 0x06,
            0x00, 0x01,
            ...this.uint16Bytes(totalTracks),
            ...this.uint16Bytes(MidiRecorder.TPQN)
        ];

        const allBytes = [
            ...headerChunk,
            ...conductorChunk,
            ...trackChunks.flat()
        ];

        const buffer = new ArrayBuffer(allBytes.length);
        const view = new Uint8Array(buffer);
        view.set(allBytes);
        return view;
    }

    public downloadMidi(filename?: string): void {
        if (!this.hasData()) {
            alert("記録されたノートデータがありません。先に PLAY で音楽を生成してください。");
            return;
        }

        const midiData = this.buildMidiBinary();
        const blob = new Blob([midiData.buffer as ArrayBuffer], { type: 'audio/midi' });
        const url = URL.createObjectURL(blob);

        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
        const downloadName = filename || `generated_music_${timestamp}.mid`;

        const a = document.createElement('a');
        a.href = url;
        a.download = downloadName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
}