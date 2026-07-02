import { CentralScheduler } from './music-generator/CentralScheduler';
import { Track } from './music-generator/Track';
import { WebAudioSynth } from './music-generator/WebAudioSynth';
import { KickSynth, SteadyBeatStrategy } from './music-generator/KickSynth';
import { AudioFX } from './music-generator/AudioFX';
import { ImpressionistChordStrategy } from './music-generator/ImpressionistChordStrategy';
import { ImpressionistMelodyStrategy } from './music-generator/ImpressionistMelodyStrategy';

let scheduler: CentralScheduler | null = null;
let audioContext: AudioContext | null = null;

const playButton = document.getElementById('play-btn') as HTMLButtonElement;
const stopButton = document.getElementById('stop-btn') as HTMLButtonElement;
const emotionSlider = document.getElementById('emotion-slider') as HTMLInputElement;
const keySelect = document.getElementById('key-select') as HTMLSelectElement;

function initSystem() {
    if (scheduler) return;

    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

    // 1. マスターコンプレッサー
    const masterCompressor = audioContext.createDynamicsCompressor();
    masterCompressor.threshold.value = -50;
    masterCompressor.ratio.value = 15;
    masterCompressor.connect(audioContext.destination);

    // 2. 空間系エフェクトラックの作成（出力をコンプレッサーへ）
    const effectsRack = new AudioFX(audioContext, masterCompressor);

    // 3. シンセの作成（出力をエフェクトラックの入り口へ）
    // 和音もメロディも、Rhodes風の同じ音源を使うとまとまりが出ます
    const rhodesSynth = new WebAudioSynth(audioContext, effectsRack.input);

    // キックドラムはリバーブで濁らないよう、直接コンプレッサー(Dry)へ送る
    const kickSynth = new KickSynth(audioContext, effectsRack.input);

    // 4. 頭脳の準備
    const stRoot    = new ImpressionistChordStrategy("C2", "C3", "root");
    const stThird   = new ImpressionistChordStrategy("C3", "C4", "third");
    const stSeventh = new ImpressionistChordStrategy("C4", "C5", "seventh");
    const stTension = new ImpressionistChordStrategy("C5", "C6", "tension");
    const stMelody1 = new ImpressionistMelodyStrategy("C4", "C6");
    const stMelody2 = new ImpressionistMelodyStrategy("C5", "C7");
    const stKick    = new SteadyBeatStrategy();

    // 5. 7トラックの組み立て
    const tracks = [
        new Track("Chord-Root", rhodesSynth, stRoot, "C2"),
        new Track("Chord-3rd", rhodesSynth, stThird, "E3"),
        new Track("Chord-7th", rhodesSynth, stSeventh, "B3"),
        new Track("Chord-9th", rhodesSynth, stTension, "D4"),
        new Track("Melody-1", rhodesSynth, stMelody1, "G4"),
        new Track("Melody-2", rhodesSynth, stMelody2, "E5"),
        new Track("Kick", kickSynth, stKick, "KICK") // キックトラック
    ];

    scheduler = new CentralScheduler(audioContext, tracks);
    scheduler.emotionValue = parseFloat(emotionSlider.value);
    scheduler.currentKey = keySelect.value;
}

playButton?.addEventListener('click', () => {
    initSystem();
    if (audioContext?.state === 'suspended') audioContext.resume();
    scheduler?.start();
});

stopButton?.addEventListener('click', () => scheduler?.stop());

emotionSlider?.addEventListener('input', (e) => {
    if (scheduler) scheduler.emotionValue = parseFloat((e.target as HTMLInputElement).value);
});

keySelect?.addEventListener('change', (e) => {
    if (scheduler) scheduler.currentKey = (e.target as HTMLSelectElement).value;
});