import time
import oseti
import requests
import os

SPRING_BOOT_ENDPOINT = "http://127.0.0.1:8080/api/internal/emotion"
INTERNAL_API_KEY = "thesis-secret-token"
INTERVAL_SEC = 2.0

def create_analyzer() -> oseti.Analyzer:
    try:
        import ipadic
        return oseti.Analyzer(mecab_args=ipadic.MECAB_ARGS)
    except ImportError:
        pass

    for rc_path in ("/opt/homebrew/etc/mecabrc", "/usr/local/etc/mecabrc", "/etc/mecabrc"):
        if os.path.exists(rc_path):
            return oseti.Analyzer(mecab_args=f"-r {rc_path}")

    return oseti.Analyzer()


analyzer = create_analyzer()

def fetch_latest_text() -> str:
    sample_texts = [
        "今日は天気が良くて最高に楽しい一日だった！",
        "普通の日常。特に変わったことはない。",
        "課題が終わらなくて本当に辛いし最悪な気分だ。"
    ]
    idx = int(time.time() // 6) % len(sample_texts)
    return sample_texts[idx]

def compute_emotion_value(text: str) -> float:
    if not text or not text.strip():
        return 0.0

    scores = analyzer.analyze(text)
    if not scores:
        return 0.0
    mean_score = sum(scores) / len(scores)

    return round(max(-1.0, min(1.0, mean_score)), 3)

def main():
    print("Sentiment Worker started...")
    while True:
        try:
            text = fetch_latest_text()
            emotion = compute_emotion_value(text)

            payload = {
                "emotionValue": emotion,
                "sourceText": text
            }
            headers = {
                "Content-Type": "application/json",
                "X-Internal-Token": INTERNAL_API_KEY
            }

            res = requests.post(SPRING_BOOT_ENDPOINT, json=payload, headers=headers, timeout=2.0)
            print(f"[SENT] emotion={emotion} (HTTP {res.status_code}) | text={text}")

        except Exception as e:
            print(f"[ERROR] Failed to process or send emotion: {e}")

        time.sleep(INTERVAL_SEC)

if __name__ == "__main__":
    main()