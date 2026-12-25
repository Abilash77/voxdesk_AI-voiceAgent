"""
Optional Pipecat Orchestration Worker for VoxDesk (Self-Hosted Open-Source Stack).

Run on a host with `pipecat-ai[silero,whisper,openai,piper]` and Ollama running:
    python pipecat_worker.py

Uses Ollama's OpenAI-compatible endpoint (`OLLAMA_URL/v1`) so zero paid APIs are called.
"""

import asyncio
import os

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:3b")
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "small")
PIPER_MODEL_PATH = os.getenv("PIPER_MODEL_PATH", "/models/en_US-lessac-medium.onnx")
PORT = int(os.getenv("PIPECAT_PORT", "8082"))


def build_pipecat_pipeline_config() -> dict:
    """Returns validated component wiring for Silero VAD + Faster Whisper + Ollama + Piper."""
    return {
        "transport": {"type": "websocket_server", "host": "0.0.0.0", "port": PORT},
        "vad": {"provider": "silero", "params": {"confidence": 0.6, "stop_secs": 0.65}},
        "stt": {"provider": "faster_whisper", "model": WHISPER_MODEL, "device": os.getenv("WHISPER_DEVICE", "auto")},
        "llm": {
            "provider": "openai_compatible_ollama",
            "base_url": f"{OLLAMA_URL}/v1",
            "api_key": "ollama",
            "model": OLLAMA_MODEL,
        },
        "tts": {"provider": "piper", "model_path": PIPER_MODEL_PATH},
    }


async def main() -> None:
    try:
        from pipecat.audio.vad.silero import SileroVADAnalyzer  # type: ignore
        from pipecat.frames.frames import EndFrame  # type: ignore
        from pipecat.pipeline.pipeline import Pipeline  # type: ignore
        from pipecat.pipeline.runner import PipelineRunner  # type: ignore
        from pipecat.pipeline.task import PipelineTask  # type: ignore
        from pipecat.services.ollama.llm import OLLamaLLMService  # type: ignore
        from pipecat.services.whisper.stt import WhisperSTTService  # type: ignore
        from pipecat.services.piper.tts import PiperTTSService  # type: ignore
        from pipecat.transports.network.websocket_server import (  # type: ignore
            WebsocketServerParams,
            WebsocketServerTransport,
        )
    except ImportError as exc:
        raise SystemExit(
            f"Pipecat dependencies not installed ({exc}). "
            "Install with: pip install 'pipecat-ai[silero,whisper,piper,websocket]'"
        ) from exc

    transport = WebsocketServerTransport(
        host="0.0.0.0",
        port=PORT,
        params=WebsocketServerParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            vad_enabled=True,
            vad_analyzer=SileroVADAnalyzer(),
        ),
    )
    stt = WhisperSTTService(model=WHISPER_MODEL)
    llm = OLLamaLLMService(model=OLLAMA_MODEL, base_url=f"{OLLAMA_URL}/v1")
    tts = PiperTTSService(voice_id=os.path.basename(PIPER_MODEL_PATH))

    pipeline = Pipeline([transport.input(), stt, llm, tts, transport.output()])
    task = PipelineTask(pipeline)
    runner = PipelineRunner()

    @transport.event_handler("on_client_disconnected")
    async def _on_disconnect(_transport, _client):
        await task.queue_frame(EndFrame())

    await runner.run(task)


if __name__ == "__main__":
    asyncio.run(main())
