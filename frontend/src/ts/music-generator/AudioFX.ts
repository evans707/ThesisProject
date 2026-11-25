export class AudioFX {
    public input: GainNode;
    private output: AudioNode;
    private context: AudioContext;

    constructor(context: AudioContext, destination: AudioNode) {
        this.context = context;
        this.output = destination;

        this.input = context.createGain();
        this.input.gain.value = 1.0;

        const delay = context.createDelay();
        delay.delayTime.value = 0.75;

        const feedback = context.createGain();
        feedback.gain.value = 0.05;

        const delayFilter = context.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.value = 2000;

        this.input.connect(delay);
        delay.connect(delayFilter);
        delayFilter.connect(feedback);
        feedback.connect(delay);

        const convolver = context.createConvolver();
        convolver.buffer = this.createImpulseResponse(1.0, 1.0);

        this.input.connect(this.output);

        const wetGain = context.createGain();
        wetGain.gain.value = 0.5;
        delay.connect(wetGain);
        wetGain.connect(convolver);

        convolver.connect(this.output);
    }

    private createImpulseResponse(duration: number, decay: number): AudioBuffer {
        const sampleRate = this.context.sampleRate;
        const length = sampleRate * duration;
        const impulse = this.context.createBuffer(2, length, sampleRate);

        for (let i = 0; i < 2; i++) {
            const channelData = impulse.getChannelData(i);
            for (let j = 0; j < length; j++) {
                channelData[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / length, decay);
            }
        }
        return impulse;
    }
}