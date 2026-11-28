export interface AudioWaveformData {
  duration: number;
  sampleRate: number;
  channels: number;
  totalSamples: number;
  bucketCount: number;
  mins: number[];
  maxs: number[];
  rms: number[];
  peakDb: number;
  silenceRatio: number; // fraction [0..1] of buckets below -60 dB
}

export async function extractAudioWaveform(
  source: File | Blob,
  bucketCount: number = 240
): Promise<AudioWaveformData> {
  const buffer = await source.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();

  try {
    const audioBuffer = await audioCtx.decodeAudioData(buffer.slice(0));
    const sampleRate = audioBuffer.sampleRate;
    const channels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const duration = audioBuffer.duration;

    // Mix down channels cleanly for envelope visualization
    const channelArrays: Float32Array[] = [];
    for (let ch = 0; ch < channels; ch++) {
      channelArrays.push(audioBuffer.getChannelData(ch));
    }

    const mins = new Array<number>(bucketCount).fill(0);
    const maxs = new Array<number>(bucketCount).fill(0);
    const rms = new Array<number>(bucketCount).fill(0);

    const samplesPerBucket = Math.max(1, Math.floor(length / bucketCount));
    let globalPeak = 0;
    let silentBuckets = 0;

    for (let b = 0; b < bucketCount; b++) {
      const start = Math.floor((b / bucketCount) * length);
      const end = Math.min(length, Math.max(start + 1, Math.floor(((b + 1) / bucketCount) * length)));
      const step = Math.max(1, Math.floor(samplesPerBucket / 64));

      let minVal = 1;
      let maxVal = -1;
      let sumSq = 0;
      let count = 0;

      for (let i = start; i < end; i += step) {
        let sample = 0;
        for (let ch = 0; ch < channels; ch++) {
          sample += channelArrays[ch][i];
        }
        sample /= channels;

        if (sample < minVal) minVal = sample;
        if (sample > maxVal) maxVal = sample;
        sumSq += sample * sample;
        count++;

        const absVal = Math.abs(sample);
        if (absVal > globalPeak) globalPeak = absVal;
      }

      if (count === 0) {
        minVal = 0;
        maxVal = 0;
      }

      const bucketRms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      mins[b] = minVal;
      maxs[b] = maxVal;
      rms[b] = bucketRms;

      if (bucketRms < 0.001) {
        silentBuckets++;
      }
    }

    const peakDb =
      globalPeak > 1e-6 ? Number((20 * Math.log10(globalPeak)).toFixed(1)) : -96;

    return {
      duration,
      sampleRate,
      channels,
      totalSamples: length * channels,
      bucketCount,
      mins,
      maxs,
      rms,
      peakDb,
      silenceRatio: silentBuckets / bucketCount,
    };
  } finally {
    audioCtx.close().catch(() => {});
  }
}
