import glob
import os
import re
from collections import Counter
import mido
import numpy as np
import pandas as pd

KEY_TO_SEMITONE = {
    "C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5,
    "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11
}
MAJOR_SCALE = {0, 2, 4, 5, 7, 9, 11}
DISSONANT_INTERVALS = {1, 6, 11}  # 短2度, トライトーン, 長7度


def parse_midi_file(filepath: str) -> dict:
    mid = mido.MidiFile(filepath)
    tpqn = mid.ticks_per_beat
    tempo = 500000  # デフォルト 120 BPM

    emotion_val = None
    key_name = "C"

    # Track 0 からメタ情報（emotion, key, tempo）を取得
    for msg in mid.tracks[0]:
        if msg.type == "set_tempo":
            tempo = msg.tempo
        elif msg.type == "text":
            m = re.search(r"emotion=([-\d.]+),key=([A-G]#?)", msg.text)
            if m and emotion_val is None:
                emotion_val = float(m.group(1))
                key_name = m.group(2)

    key_root = KEY_TO_SEMITONE.get(key_name, 0)
    scale_pcs = {(key_root + interval) % 12 for interval in MAJOR_SCALE}

    all_notes = []          # (start_tick, end_tick, pitch, track_name)
    melody_intervals = []   # メロディの隣接音程差

    # Track 1以降（楽器トラック）を解析
    for track in mid.tracks[1:]:
        track_name = track.name or ""
        if "kick" in track_name.lower():
            continue  # ドラムトラックは除外

        abs_tick = 0
        active_notes = {}
        track_notes = []

        for msg in track:
            abs_tick += msg.time
            if msg.type == "note_on" and msg.velocity > 0:
                active_notes[msg.note] = abs_tick
            elif msg.type == "note_off" or (msg.type == "note_on" and msg.velocity == 0):
                if msg.note in active_notes:
                    start = active_notes.pop(msg.note)
                    track_notes.append((start, abs_tick, msg.note, track_name))

        all_notes.extend(track_notes)

        # メロディトラックの隣接音程跳躍幅を計算
        if "melody" in track_name.lower() and len(track_notes) >= 2:
            track_notes.sort(key=lambda x: x[0])
            for i in range(1, len(track_notes)):
                melody_intervals.append(abs(track_notes[i][2] - track_notes[i - 1][2]))

    if not all_notes:
        return {}

    # 1. スケール内音率
    in_key_count = sum(1 for _, _, pitch, _ in all_notes if (pitch % 12) in scale_pcs)
    scale_adherence = (in_key_count / len(all_notes)) * 100.0

    # 2. ピッチクラス・エントロピー
    pc_counts = Counter(pitch % 12 for _, _, pitch, _ in all_notes)
    total_notes = len(all_notes)
    entropy = -sum(
        (count / total_notes) * np.log2(count / total_notes)
        for count in pc_counts.values()
    )

    # 3. 垂直不協和音程率（4分音符の1/4 = 120 tick 刻みで同時発音スナップショットを取得）
    max_tick = max(end for _, end, _, _ in all_notes)
    step_tick = max(1, tpqn // 4)
    total_pairs = 0
    dissonant_pairs = 0

    for t in range(0, max_tick, step_tick):
        sounding = [pitch for start, end, pitch, _ in all_notes if start <= t < end]
        n = len(sounding)
        if n >= 2:
            for i in range(n):
                for j in range(i + 1, n):
                    interval_class = abs(sounding[i] - sounding[j]) % 12
                    total_pairs += 1
                    if interval_class in DISSONANT_INTERVALS:
                        dissonant_pairs += 1

    dissonance_rate = (dissonant_pairs / total_pairs * 100.0) if total_pairs > 0 else 0.0

    # 4. メロディ平均跳躍幅
    mean_melodic_jump = float(np.mean(melody_intervals)) if melody_intervals else 0.0

    # 5. 音符密度 (notes / sec)
    duration_sec = mido.tick2second(max_tick, tpqn, tempo)
    note_density = total_notes / duration_sec if duration_sec > 0 else 0.0

    return {
        "file": os.path.basename(filepath),
        "emotion": emotion_val,
        "key": key_name,
        "total_notes": total_notes,
        "scale_adherence_pct": round(scale_adherence, 2),
        "dissonance_rate_pct": round(dissonance_rate, 2),
        "pitch_class_entropy": round(float(entropy), 3),
        "mean_melodic_jump": round(mean_melodic_jump, 2),
        "note_density_per_sec": round(note_density, 2),
    }


if __name__ == "__main__":
    # midi_logs フォルダ内の全 .mid ファイルを一括解析
    files = sorted(glob.glob("midi_logs/*.mid"))
    rows = [res for f in files if (res := parse_midi_file(f))]

    df = pd.DataFrame(rows)
    print(df.to_string(index=False))

    # 感情値ごとの平均・標準偏差を集計
    if not df.empty and "emotion" in df.columns:
        print("\n--- 感情値ごとの平均値 ---")
        print(df.groupby("emotion")[[
            "scale_adherence_pct",
            "dissonance_rate_pct",
            "pitch_class_entropy",
            "mean_melodic_jump",
            "note_density_per_sec"
        ]].agg(["mean", "std"]).round(2))

    df.to_csv("midi_analysis_results.csv", index=False)