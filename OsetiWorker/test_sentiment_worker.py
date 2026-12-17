import unittest
from unittest.mock import MagicMock, patch
import sentiment_worker


class TestSentimentWorker(unittest.TestCase):

    def test_positive_text(self):
        """ポジティブな文章で正の感情値 (0.0 < e <= 1.0) が算出されるか"""
        text = "今日は天気が良くて最高に楽しい一日だった！"
        score = sentiment_worker.compute_emotion_value(text)
        print(f"\n[Positive] '{text}' -> {score}")
        self.assertGreater(score, 0.0)
        self.assertLessEqual(score, 1.0)

    def test_negative_text(self):
        """ネガティブな文章で負の感情値 (-1.0 <= e < 0.0) が算出されるか"""
        text = "課題が終わらなくて本当に辛いし最悪な気分だ。"
        score = sentiment_worker.compute_emotion_value(text)
        print(f"\n[Negative] '{text}' -> {score}")
        self.assertLess(score, 0.0)
        self.assertGreaterEqual(score, -1.0)

    def test_empty_and_neutral_text(self):
        """空文字・空白・中立文が範囲内の妥当な値を返すか"""
        self.assertEqual(sentiment_worker.compute_emotion_value(""), 0.0)
        self.assertEqual(sentiment_worker.compute_emotion_value("   "), 0.0)

        neutral_text = "机の上にペンが置いてある。"
        score = sentiment_worker.compute_emotion_value(neutral_text)
        print(f"\n[Neutral] '{neutral_text}' -> {score}")
        self.assertGreaterEqual(score, -1.0)
        self.assertLessEqual(score, 1.0)

    @patch.object(sentiment_worker.analyzer, "analyze")
    def test_score_clamping(self, mock_analyze):
        """oseti が範囲外の値を返しても [-1.0, 1.0] にクランプされるか"""
        mock_analyze.return_value = [1.8, 1.4]
        self.assertEqual(sentiment_worker.compute_emotion_value("ダミー"), 1.0)

        mock_analyze.return_value = [-1.5, -2.0]
        self.assertEqual(sentiment_worker.compute_emotion_value("ダミー"), -1.0)

    @patch("sentiment_worker.time.sleep", side_effect=KeyboardInterrupt)
    @patch("sentiment_worker.requests.post")
    def test_main_loop_sends_valid_post(self, mock_post, _mock_sleep):
        """Spring Boot へ正しいURL・ヘッダー・JSON形式でPOST送信されるか"""
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_post.return_value = mock_response

        # time.sleep で KeyboardInterrupt を発生させ、無限ループを1サイクルだけ実行
        with self.assertRaises(KeyboardInterrupt):
            sentiment_worker.main()

        mock_post.assert_called_once()
        args, kwargs = mock_post.call_args

        self.assertEqual(args[0], sentiment_worker.SPRING_BOOT_ENDPOINT)
        self.assertEqual(kwargs["headers"]["X-Internal-Token"], sentiment_worker.INTERNAL_API_KEY)
        self.assertIn("emotionValue", kwargs["json"])
        self.assertIn("sourceText", kwargs["json"])
        self.assertGreaterEqual(kwargs["json"]["emotionValue"], -1.0)
        self.assertLessEqual(kwargs["json"]["emotionValue"], 1.0)


if __name__ == "__main__":
    unittest.main(verbosity=2)