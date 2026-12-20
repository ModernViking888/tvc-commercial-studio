"""
使用 edge-tts 按 tvc_config.json 批量录制多声线商业广告旁白（0 积分）

用法：
  python scripts/gen_luxury_vo.py --config ./tvc_config.json --out ./03_audio/vo_takes
"""
import argparse
import asyncio
import json
import os
import edge_tts

DEFAULT_VOICES = [
    {"id": "uk_male", "voice": "en-GB-RyanNeural", "rate": "-11%", "pitch": "-7Hz"},
    {"id": "uk_female", "voice": "en-GB-SoniaNeural", "rate": "-12%", "pitch": "-4Hz"},
    {"id": "us_male", "voice": "en-US-BrianMultilingualNeural", "rate": "-10%", "pitch": "-6Hz"},
]


async def gen_one(out_dir: str, vcfg: dict, line: dict) -> None:
    out_path = os.path.join(out_dir, f"{vcfg['id']}_{line['id']}.mp3")
    comm = edge_tts.Communicate(
        text=line["text"],
        voice=vcfg["voice"],
        rate=vcfg.get("rate", "-10%"),
        pitch=vcfg.get("pitch", "+0Hz"),
    )
    await comm.save(out_path)
    print(f"[vo] saved {os.path.basename(out_path)} ({os.path.getsize(out_path)} B)")


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True, help="项目 tvc_config.json 路径")
    parser.add_argument("--out", default="./03_audio/vo_takes", help="旁白输出目录")
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    vo_cfg = cfg.get("voiceover", {})
    lines = vo_cfg.get("lines", [])
    voices = vo_cfg.get("voices") or DEFAULT_VOICES
    if not lines:
        print("[vo] tvc_config.json 中未配置 voiceover.lines，跳过。")
        return

    os.makedirs(args.out, exist_ok=True)
    tasks = [gen_one(args.out, v, line) for v in voices for line in lines]
    await asyncio.gather(*tasks)


if __name__ == "__main__":
    asyncio.run(main())
