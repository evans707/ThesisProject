import { CentralScheduler } from './music-generator/CentralScheduler';
import { Track } from './music-generator/Track';
import { WebAudioSynth } from './music-generator/WebAudioSynth';
import { KickSynth, SteadyBeatStrategy } from './music-generator/KickSynth';
import { AudioFX } from './music-generator/AudioFX';
import { ImpressionistChordStrategy } from './music-generator/ImpressionistChordStrategy';
import { ImpressionistMelodyStrategy } from './music-generator/ImpressionistMelodyStrategy';

let scheduler: CentralScheduler | null = null;
let audioContext: AudioContext | null = null;
let statusTimerId: number | null = null;

const playButton = document.getElementById('play-btn') as HTMLButtonElement | null;
const stopButton = document.getElementById('stop-btn') as HTMLButtonElement | null;
const downloadMidiButton = document.getElementById('download-midi-btn') as HTMLButtonElement | null;
const midiStatusDisplay = document.getElementById('midi-status') as HTMLElement | null;
const emotionSlider = document.getElementById('emotion-slider') as HTMLInputElement | null;
const emotionValueDisplay = document.getElementById('emotion-val') as HTMLElement | null;
const keySelect = document.getElementById('key-select') as HTMLSelectElement | null;

function initSystem() {
    if (scheduler) return;

    audioContext = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();

    const masterCompressor = audioContext.createDynamicsCompressor();
    masterCompressor.threshold.value = -20;
    masterCompressor.ratio.value = 10;
    masterCompressor.connect(audioContext.destination);

    const effectsRack = new AudioFX(audioContext, masterCompressor);
    const rhodesSynth = new WebAudioSynth(audioContext, effectsRack.input);
    const kickSynth = new KickSynth(audioContext, masterCompressor);

    const stRoot    = new ImpressionistChordStrategy("C2", "C3", "root");
    const stThird   = new ImpressionistChordStrategy("C3", "C4", "third");
    const stSeventh = new ImpressionistChordStrategy("C4", "C5", "seventh");
    const stTension = new ImpressionistChordStrategy("C5", "C6", "tension");
    const stMelody1 = new ImpressionistMelodyStrategy("C4", "C6");
    const stMelody2 = new ImpressionistMelodyStrategy("C5", "C7");
    const stKick    = new SteadyBeatStrategy();

    const tracks = [
        new Track("Chord-Root", rhodesSynth, stRoot, "C2"),
        new Track("Chord-3rd", rhodesSynth, stThird, "E3"),
        new Track("Chord-7th", rhodesSynth, stSeventh, "B3"),
        new Track("Chord-9th", rhodesSynth, stTension, "D4"),
        new Track("Melody-1", rhodesSynth, stMelody1, "G4"),
        new Track("Melody-2", rhodesSynth, stMelody2, "E5"),
        new Track("Kick", kickSynth, stKick, "KICK")
    ];

    const instance = new CentralScheduler(audioContext, tracks);
    const sliderEl = document.getElementById('emotion-slider') as HTMLInputElement | null;
    const keyEl = document.getElementById('key-select') as HTMLSelectElement | null;

    instance.emotionValue = sliderEl ? parseFloat(sliderEl.value) : 0.0;
    instance.currentKey = keyEl ? keyEl.value : "C";

    scheduler = instance;
}

function updateMidiStatus() {
    if (!midiStatusDisplay || !scheduler) return;
    const count = scheduler.recorder.getRecordedNoteCount();
    midiStatusDisplay.textContent = `記録済みノート数: ${count}`;
}

function syncEmotionValue(rawValue: string) {
    const val = parseFloat(rawValue);
    if (Number.isNaN(val)) return;

    if (emotionValueDisplay) {
        emotionValueDisplay.textContent = val.toFixed(1);
    }
    if (scheduler) {
        scheduler.emotionValue = val;
    }
}

if (emotionSlider) {
    syncEmotionValue(emotionSlider.value);
}

playButton?.addEventListener('click', () => {
    initSystem();
    if (audioContext?.state === 'suspended') audioContext.resume();
    scheduler?.start();

    if (statusTimerId) clearInterval(statusTimerId);
    statusTimerId = window.setInterval(updateMidiStatus, 500);
});

stopButton?.addEventListener('click', () => {
    scheduler?.stop();
    if (statusTimerId) {
        clearInterval(statusTimerId);
        statusTimerId = null;
    }
    updateMidiStatus();
});

downloadMidiButton?.addEventListener('click', () => {
    scheduler?.recorder.downloadMidi();
});

emotionSlider?.addEventListener('input', (e) => {
    syncEmotionValue((e.target as HTMLInputElement).value);
});

keySelect?.addEventListener('change', (e) => {
    if (scheduler) {
        scheduler.currentKey = (e.target as HTMLSelectElement).value;
    }
});

function applyEmotionValue(val: number) {
    if (Number.isNaN(val)) return;
    const clamped = Math.max(-1.0, Math.min(1.0, val));
    const formatted = clamped.toFixed(2);

    if (emotionSlider) {
        emotionSlider.value = formatted;
    }

    if (emotionValueDisplay) {
        if (emotionValueDisplay instanceof HTMLInputElement) {
            emotionValueDisplay.value = formatted;
        } else {
            emotionValueDisplay.textContent = formatted;
        }
    }

    if (scheduler) {
        scheduler.emotionValue = clamped;
    }
}

if (emotionSlider) {
    applyEmotionValue(parseFloat(emotionSlider.value));
}

emotionSlider?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    applyEmotionValue(val);
});

function connectEmotionWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/emotion`;
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        console.log('Emotion WebSocket connected:', wsUrl);
    };

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (typeof data.emotionValue === 'number') {
                applyEmotionValue(data.emotionValue);
            }
        } catch (err) {
            console.error('Failed to parse WebSocket message:', err);
        }
    };

    ws.onclose = () => {
        console.warn('Emotion WebSocket disconnected. Reconnecting in 3s...');
        window.setTimeout(connectEmotionWebSocket, 3000);
    };
}

connectEmotionWebSocket();