export class AudioFX {
    public input: GainNode;
    private output: AudioNode;
    private context: AudioContext;

    constructor(context: AudioContext, destination: AudioNode) {
        this.context = context;
        this.output = destination;

        // エフェクトへの入り口
        this.input = context.createGain();
        this.input.gain.value = 1.0;

        // 1. ピンポン・ディレイ（やまびこ）の構築
        const delay = context.createDelay();
        delay.delayTime.value = 0.75; // 付点8分や2分音符などのタイミングに合わせると心地よい

        const feedback = context.createGain();
        feedback.gain.value = 0.4; // 繰り返しの長さ

        const delayFilter = context.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.value = 2000; // アナログディレイ風に高音を削る

        // ディレイのループ配線: input -> delay -> filter -> feedback -> delay
        this.input.connect(delay);
        delay.connect(delayFilter);
        delayFilter.connect(feedback);
        feedback.connect(delay);

        // 2. リバーブ（残響）の構築
        const convolver = context.createConvolver();
        convolver.buffer = this.createImpulseResponse(3.0, 2.0); // 3秒の深いリバーブ

        // 3. ミキシング（Dry/Wet）
        // 原音(Dry)の経路
        this.input.connect(this.output);

        // ディレイ音(Wet)の経路 -> リバーブへ流し込む
        const wetGain = context.createGain();
        wetGain.gain.value = 0.5;
        delay.connect(wetGain);
        wetGain.connect(convolver);

        // リバーブ音を最終出力へ
        convolver.connect(this.output);
    }

    // 外部ファイルを使わずに、数式でリバーブの空間データ（IR）を生成する関数
    private createImpulseResponse(duration: number, decay: number): AudioBuffer {
        const sampleRate = this.context.sampleRate;
        const length = sampleRate * duration;
        const impulse = this.context.createBuffer(2, length, sampleRate);

        for (let i = 0; i < 2; i++) {
            const channelData = impulse.getChannelData(i);
            for (let j = 0; j < length; j++) {
                // ホワイトノイズに指数関数的な減衰(decay)を掛けて残響の響きをシミュレート
                channelData[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / length, decay);
            }
        }
        return impulse;
    }
}