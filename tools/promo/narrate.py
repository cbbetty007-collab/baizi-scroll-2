"""宣传片配音：按时间轴逐句合成（edge-tts 神经语音），拼成一条配音轨，并与配乐混音（人声处配乐自动压低）。

用法：python narrate.py 脚本.json 配乐.wav 输出目录
脚本 JSON：{"voice": "zh-CN-XiaoxiaoNeural", "rate": "-4%", "lines": [[开始秒, 最晚结束秒, "台词"], ...]}
输出：voice.wav（纯配音）、mix.wav（配乐 + 配音，已做响度标准化到 -16 LUFS）
"""
import asyncio
import json
import os
import subprocess
import sys
import wave

import edge_tts
import numpy as np

FFMPEG = 'E:/DevTools/FFmpeg/bin/ffmpeg.exe'
SR = 44100


def read_wav(path):
    out = subprocess.run([FFMPEG, '-v', 'error', '-i', path, '-f', 's16le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(out, np.int16).reshape(-1, 2).astype(np.float32) / 32768


def write_wav(path, x):
    x = np.clip(x, -1, 1)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())


async def tts(text, voice, rate, path):
    # 同一句同一语速已合成过就直接用；网络偶尔超时，重试几次
    key = path + '.txt', f'{voice}|{rate}|{text}'
    if os.path.exists(path) and os.path.exists(key[0]) and open(key[0], encoding='utf-8').read() == key[1]:
        return
    for k in range(6):
        try:
            await edge_tts.Communicate(text, voice, rate=rate).save(path)
            open(key[0], 'w', encoding='utf-8').write(key[1])
            return
        except Exception as e:
            print('  重试', k + 1, type(e).__name__, flush=True)
            await asyncio.sleep(3 + k * 3)
    raise RuntimeError('配音合成失败：' + text)


def main():
    spec = json.load(open(sys.argv[1], encoding='utf-8'))
    music = read_wav(sys.argv[2])
    od = sys.argv[3]; os.makedirs(od, exist_ok=True)
    voice, base_rate = spec['voice'], spec.get('rate', '+0%')
    track = np.zeros_like(music)
    report = []
    for i, (t0, t1, text) in enumerate(spec['lines']):
        rate = base_rate
        for attempt in range(4):
            mp3 = os.path.join(od, f'line{i:02d}.mp3')
            asyncio.run(tts(text, voice, rate, mp3))
            y = read_wav(mp3)
            # 去掉首尾静音
            amp = np.abs(y).max(1); on = np.where(amp > 0.01)[0]
            y = y[max(0, on[0] - 200): on[-1] + 2000] if len(on) else y
            dur = len(y) / SR
            if dur <= (t1 - t0) or attempt == 3: break
            r = int(rate.replace('%', '')) + 6
            rate = f'{r:+d}%'
        i0 = int(t0 * SR); i1 = min(len(track), i0 + len(y))
        track[i0:i1] += y[:i1 - i0] * spec.get('gain', 1.0)
        report.append(f'{t0:6.1f}-{t0 + dur:6.1f}（限 {t1:6.1f}）{"超" if t0 + dur > t1 + 0.05 else "  "} {rate:>5}  {text}')
    print('\n'.join(report))
    write_wav(os.path.join(od, 'voice.wav'), track)
    # 压低配乐：人声包络（平滑）→ 配乐增益 1 → duck
    env = np.abs(track).max(1)
    k = int(SR * 0.25); ker = np.ones(k) / k
    env = np.convolve(env, ker, 'same')
    env = np.clip(env / 0.05, 0, 1)
    # 起落更柔和
    k2 = int(SR * 0.4); env = np.convolve(env, np.ones(k2) / k2, 'same')
    duck = 1 - spec.get('duck', 0.6) * env
    mix = music * duck[:, None] * spec.get('music_gain', 1.0) + track
    tmp = os.path.join(od, 'mix_raw.wav'); write_wav(tmp, mix / max(1.0, np.abs(mix).max()))
    subprocess.run([FFMPEG, '-y', '-v', 'error', '-i', tmp, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', str(SR), os.path.join(od, 'mix.wav')], check=True)
    print('配音与混音完成', od)


if __name__ == '__main__':
    main()
