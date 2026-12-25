"""
Self-Hosted Open-Source Voice Engine Worker for VoxDesk.

Real Pipeline:
  - Transport: WebSocket (16kHz PCM16 LE input, 24kHz PCM16 LE output — matches VoxDesk /ws/live)
  - VAD:       Silero VAD (real speech segmentation & barge-in interruption detection)
  - STT:       Faster Whisper (small/medium multilingual: EN / HI / TE)
  - LLM:       Ollama (local REST chat API, e.g. llama3.2:3b or qwen2.5:7b-instruct)
  - TTS:       Piper TTS (ONNX) or Kokoro TTS (resampled cleanly to 24kHz signed 16-bit LE PCM)

NOTE: Live execution requires Python deps (`pip install -r requirements.txt`), Ollama running
(`ollama serve && ollama pull llama3.2:3b`), and a Piper or Kokoro voice model.
On CPU-only laptops, expect noticeably higher latency than an NVIDIA T4/L4 GPU host.
"""

import asyncio
import base64
import io
import json
import os
import time
import wave
from typing import Optional

import httpx
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:3b")
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "small")
WHISPER_DEVICE = os.getenv("WHISPER_DEVICE", "auto")
WHISPER_COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
TTS_ENGINE = os.getenv("TTS_ENGINE", "piper").lower()  # piper | kokoro
PIPER_MODEL_PATH = os.getenv("PIPER_MODEL_PATH", "/models/en_US-lessac-medium.onnx")
KOKORO_VOICE = os.getenv("KOKORO_VOICE", "af_heart")
VAD_THRESHOLD = float(os.getenv("VAD_THRESHOLD", "0.5"))
END_OF_SPEECH_SILENCE_MS = int(os.getenv("END_OF_SPEECH_SILENCE_MS", "650"))
SAMPLE_RATE_IN = 16000
SAMPLE_RATE_OUT = 24000

app = FastAPI(title="VoxDesk Local Voice Engine", version="1.0.0")

_stt_model = None
_vad_model = None
_piper_voice = None
_kokoro_pipeline = None
_load_errors: dict[str, str] = {}


def _try_load_models() -> None:
    global _stt_model, _vad_model, _piper_voice, _kokoro_pipeline

    if _vad_model is None:
        try:
            from silero_vad import load_silero_vad  # type: ignore

            _vad_model = load_silero_vad()
            _load_errors.pop("vad", None)
        except Exception as exc:
            _load_errors["vad"] = str(exc)[:220]

    if _stt_model is None:
        try:
            from faster_whisper import WhisperModel  # type: ignore

            _stt_model = WhisperModel(
                WHISPER_MODEL,
                device=WHISPER_DEVICE,
                compute_type=WHISPER_COMPUTE_TYPE,
            )
            _load_errors.pop("stt", None)
        except Exception as exc:
            _load_errors["stt"] = str(exc)[:220]

    if TTS_ENGINE == "kokoro" and _kokoro_pipeline is None:
        try:
            from kokoro import KPipeline  # type: ignore

            _kokoro_pipeline = KPipeline(lang_code="a")
            _load_errors.pop("tts", None)
        except Exception as exc:
            _load_errors["tts"] = str(exc)[:220]
    elif TTS_ENGINE == "piper" and _piper_voice is None:
        try:
            if not os.path.exists(PIPER_MODEL_PATH):
                raise FileNotFoundError(f"Piper model not found at {PIPER_MODEL_PATH}")
            from piper import PiperVoice  # type: ignore

            _piper_voice = PiperVoice.load(PIPER_MODEL_PATH)
            _load_errors.pop("tts", None)
        except Exception as exc:
            _load_errors["tts"] = str(exc)[:220]


def _resample_pcm16(samples: np.ndarray, src_rate: int, dst_rate: int) -> bytes:
    """Linearly resamples float32 [-1, 1] mono audio to dst_rate signed 16-bit LE PCM."""
    if samples.size == 0:
        return b""
    if src_rate != dst_rate:
        new_len = max(1, int(round(samples.size * dst_rate / src_rate)))
        x_old = np.linspace(0.0, 1.0, samples.size, endpoint=False)
        x_new = np.linspace(0.0, 1.0, new_len, endpoint=False)
        samples = np.interp(x_new, x_old, samples).astype(np.float32)
    clipped = np.clip(samples, -1.0, 1.0)
    return (clipped * 32767.0).astype("<i2").tobytes()


def _speech_probability(pcm16_bytes: bytes) -> float:
    """Scores a 16kHz PCM16 frame using Silero VAD (falls back to RMS energy if VAD unloaded)."""
    if not pcm16_bytes:
        return 0.0
    pcm = np.frombuffer(pcm16_bytes, dtype="<i2").astype(np.float32) / 32768.0
    if _vad_model is not None and pcm.size >= 512:
        try:
            import torch  # type: ignore

            window = pcm[-512:]
            tensor = torch.from_numpy(window)
            return float(_vad_model(tensor, SAMPLE_RATE_IN).item())
        except Exception:
            pass
    rms = float(np.sqrt(np.mean(pcm * pcm))) if pcm.size else 0.0
    return 0.85 if rms > 0.015 else 0.05


def _transcribe_pcm16(pcm16_bytes: bytes, language: Optional[str]) -> str:
    if _stt_model is None:
        raise RuntimeError(f"Faster Whisper not loaded: {_load_errors.get('stt', 'missing dependency')}")
    audio = np.frombuffer(pcm16_bytes, dtype="<i2").astype(np.float32) / 32768.0
    lang_arg = language if language in ("en", "hi", "te") else None
    segments, _info = _stt_model.transcribe(audio, language=lang_arg, beam_size=1, vad_filter=True)
    return " ".join(seg.text.strip() for seg in segments).strip()


def _synthesize_tts_pcm24(text: str) -> bytes:
    clean = text.strip()
    if not clean:
        return b""

    if TTS_ENGINE == "kokoro":
        if _kokoro_pipeline is None:
            raise RuntimeError(f"Kokoro TTS unavailable: {_load_errors.get('tts', 'not loaded')}")
        chunks: list[np.ndarray] = []
        for _gs, _ps, audio in _kokoro_pipeline(clean, voice=KOKORO_VOICE, speed=1.0):
            chunks.append(np.asarray(audio, dtype=np.float32))
        if not chunks:
            return b""
        full = np.concatenate(chunks)
        return _resample_pcm16(full, 24000, SAMPLE_RATE_OUT)

    if _piper_voice is None:
        raise RuntimeError(f"Piper TTS unavailable: {_load_errors.get('tts', 'not loaded')}")
    wav_buf = io.BytesIO()
    with wave.open(wav_buf, "wb") as wf:
        _piper_voice.synthesize(clean, wf)
    wav_buf.seek(0)
    with wave.open(wav_buf, "rb") as rf:
        src_rate = rf.getframerate()
        raw = rf.readframes(rf.getnframes())
    pcm = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    return _resample_pcm16(pcm, src_rate, SAMPLE_RATE_OUT)


async def _generate_llm_reply(system_prompt: str, history: list[dict], user_text: str) -> str:
    messages = (
        [{"role": "system", "content": system_prompt}]
        + history[-12:]
        + [{"role": "user", "content": user_text}]
    )
    async with httpx.AsyncClient(timeout=45.0) as client:
        res = await client.post(
            f"{OLLAMA_URL}/api/chat",
            json={"model": OLLAMA_MODEL, "messages": messages, "stream": False},
        )
        res.raise_for_status()
        data = res.json()
        return str(data.get("message", {}).get("content", "")).strip()


@app.get("/health")
async def health():
    ollama_ok = False
    ollama_models: list[str] = []
    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            resp = await client.get(f"{OLLAMA_URL}/api/tags")
            if resp.status_code == 200:
                ollama_ok = True
                ollama_models = [m.get("name", "") for m in resp.json().get("models", [])][:10]
    except Exception:
        ollama_ok = False

    return JSONResponse(
        {
            "ok": True,
            "pipeline": f"Silero VAD + Faster Whisper ({WHISPER_MODEL}) + Ollama ({OLLAMA_MODEL}) + {TTS_ENGINE.title()} TTS",
            "ollamaReachable": ollama_ok,
            "ollamaModels": ollama_models,
            "vadReady": _vad_model is not None,
            "sttLoaded": _stt_model is not None,
            "ttsReady": (_kokoro_pipeline is not None) if TTS_ENGINE == "kokoro" else (_piper_voice is not None),
            "loadErrors": _load_errors,
            "models": {
                "vad": "silero-vad",
                "stt": f"faster-whisper:{WHISPER_MODEL}",
                "llm": f"ollama:{OLLAMA_MODEL}",
                "tts": TTS_ENGINE,
            },
        }
    )


async def _run_turn(
    ws: WebSocket,
    system_prompt: str,
    history: list[dict],
    user_text: str,
    started_at: float,
) -> None:
    await ws.send_json({"type": "transcript:commit", "role": "user", "text": user_text})
    reply = await _generate_llm_reply(system_prompt, history, user_text)
    history.append({"role": "user", "content": user_text})
    history.append({"role": "assistant", "content": reply})

    server_ms = int((time.monotonic() - started_at) * 1000)
    await ws.send_json({"type": "transcript:commit", "role": "agent", "text": reply})
    await ws.send_json({"type": "latency", "lastMs": server_ms, "avgMs": server_ms, "p95Ms": server_ms})

    pcm24 = await asyncio.to_thread(_synthesize_tts_pcm24, reply)
    chunk_bytes = SAMPLE_RATE_OUT * 2 // 5  # 200 ms frames
    for offset in range(0, len(pcm24), chunk_bytes):
        frame = pcm24[offset : offset + chunk_bytes]
        await ws.send_json({"type": "audio", "data": base64.b64encode(frame).decode("ascii")})
    await ws.send_json({"type": "turn:complete"})


@app.websocket("/ws/voice")
async def ws_voice(ws: WebSocket):
    await ws.accept()
    _try_load_models()

    system_prompt = "You are a helpful, concise customer support voice executive."
    language = "auto"
    history: list[dict] = []
    speech_buffer = bytearray()
    in_speech = False
    last_speech_ts = 0.0
    max_buffer_bytes = SAMPLE_RATE_IN * 2 * 20  # 20s cap

    try:
        while True:
            raw = await ws.receive_text()
            msg = json.loads(raw)
            msg_type = msg.get("type")

            if msg_type == "session:start":
                agent = msg.get("agent") or {}
                system_prompt = agent.get("systemPrompt") or system_prompt
                language = str(msg.get("language") or "auto")
                await ws.send_json(
                    {
                        "type": "session:ready",
                        "sessionId": f"local_{int(time.time())}",
                        "model": f"local:{OLLAMA_MODEL}",
                        "voiceName": TTS_ENGINE,
                        "channel": "browser",
                        "resumed": bool(msg.get("isResume")),
                    }
                )

            elif msg_type == "audio":
                chunk_b64 = msg.get("data", "")
                if not chunk_b64:
                    continue
                frame = base64.b64decode(chunk_b64)
                prob = _speech_probability(frame)
                now = time.monotonic()

                if prob >= VAD_THRESHOLD:
                    if not in_speech:
                        in_speech = True
                        # Signal barge-in interruption to client playback queue
                        await ws.send_json({"type": "interrupted"})
                    last_speech_ts = now
                    speech_buffer.extend(frame)
                    if len(speech_buffer) > max_buffer_bytes:
                        del speech_buffer[: len(speech_buffer) - max_buffer_bytes]
                elif in_speech:
                    speech_buffer.extend(frame)
                    silence_ms = (now - last_speech_ts) * 1000.0
                    if silence_ms >= END_OF_SPEECH_SILENCE_MS:
                        utterance = bytes(speech_buffer)
                        speech_buffer.clear()
                        in_speech = False
                        t0 = time.monotonic()
                        try:
                            text = await asyncio.to_thread(_transcribe_pcm16, utterance, language)
                            if text:
                                await _run_turn(ws, system_prompt, history, text, t0)
                        except Exception as exc:
                            await ws.send_json(
                                {"type": "error", "code": "LOCAL_PIPELINE_ERROR", "message": str(exc)[:220]}
                            )

            elif msg_type == "user:text":
                user_text = str(msg.get("text", "")).strip()
                if not user_text:
                    continue
                t0 = time.monotonic()
                try:
                    await _run_turn(ws, system_prompt, history, user_text, t0)
                except Exception as exc:
                    await ws.send_json(
                        {"type": "error", "code": "LOCAL_PIPELINE_ERROR", "message": str(exc)[:220]}
                    )

            elif msg_type == "session:end":
                await ws.send_json({"type": "session:ended"})
                break
    except WebSocketDisconnect:
        return
