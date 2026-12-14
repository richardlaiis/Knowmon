#!/usr/bin/env python3
"""Builds the Knowmon walkthrough video from the raw recordings in Reports/demo/.

Run from anywhere:  python3 Reports/demo/edit/build.py            (full build)
                    python3 Reports/demo/edit/build.py --reuse    (subtitle / box changes only)
Needs ffmpeg (with libass and libopenh264) and the project's Electron (for the title cards).

Output: Reports/demo/Knowmon-demo.mp4 (subtitles burned in) and Reports/demo/Knowmon-demo.srt.

Everything about the edit lives in TIMELINE below. Each entry is a title card or a clip:
  card(id, seconds)                         a card from cards.html, rendered to edit/cards/<id>.png
  clip(file, start, end, ...)               a piece of a raw recording, times in the recording's own seconds
      speed   play faster (2 = twice as fast); a "×2 加速" badge is shown automatically
      zoom    'tr' top-right, 'br' bottom-right, 'tl' top-left, or (x, y, w, h) in the 1920×1080 recording
      freeze  hold the last frame this many seconds
      label   section label shown at the top left
      subs    [(t0, t1, text, 'bottom' | 'top')]: t0/t1 in recording seconds; a time past `end` runs into the freeze
      boxes   [(t0, t1, (x1, y1, x2, y2))]: highlight rectangles, in recording coordinates
"""
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path

EDIT = Path(__file__).resolve().parent
DEMO = EDIT.parent
REPO = DEMO.parent.parent
WORK = EDIT / 'work'
CARDS = EDIT / 'cards'
OUT_MP4 = DEMO / 'Knowmon-demo.mp4'
OUT_SRT = DEMO / 'Knowmon-demo.srt'
W, H, FPS = 1920, 1080, 30

# Background music at its normal speed. If it's shorter than the video, it starts over: the play is cut at
# MUSIC_LOOP_AT (before the song's own fade-out ending) and crossfaded into the song's start.
# Faded in and out and normalized to MUSIC_LUFS. Set MUSIC = None for a silent video.
MUSIC = DEMO / 'tokyo-music-walker-slowly.mp3'
MUSIC_LUFS = -20        # integrated loudness; lower (e.g. -24) = quieter
MUSIC_LOOP_AT = 236.0   # seconds; this song fades out by itself from about 3:58 to 4:07
MUSIC_CROSSFADE = 3.0
MUSIC_FADE_IN, MUSIC_FADE_OUT = 1.5, 4.0

ZOOMS = {
    'tr': (920, 120, 960, 540),   # Agent / Chat panel, upper part
    'tr2': (920, 200, 960, 540),  # Agent panel, a bit lower (approval card buttons stay above the subtitles)
    'tr3': (920, 250, 960, 540),  # Chat panel, second answer
    'tr0': (920, 60, 960, 540),   # Summary panel
    'br': (920, 540, 960, 540),   # Agent / Chat input box
    'hl': (930, 10, 960, 540),    # Hybrid links panel
    'tl': (0, 100, 960, 540),     # Search panel
}


def card(id, seconds):
    return {'kind': 'card', 'id': id, 'dur': seconds}


def clip(file, start, end, speed=1.0, zoom=None, freeze=0.0, label=None, subs=(), boxes=()):
    return {'kind': 'clip', 'file': file, 'start': start, 'end': end, 'speed': speed,
            'zoom': ZOOMS.get(zoom, zoom) if zoom else None, 'freeze': freeze,
            'label': label, 'subs': list(subs), 'boxes': list(boxes)}


L1 = '① 介面與時間連結'
L2 = '② Agent：完整操作循環'
L3 = '③ 人工核准：拒絕寫入'
L4 = '④ 問答、總結與語意搜尋'
F1, F2, F3, F4, F5 = ('01-interface.mp4', '02-agent-accept-result.mp4', '03-agent-reject.mp4',
                      '04-chat-and-summary.mp4', '05-semantic-search.mp4')

TIMELINE = [
    card('title', 5),
    card('problem', 14),
    card('compare', 13),

    # ---------- 1 Interface ----------
    card('sec1', 3),
    clip(F1, 0.0, 3.0, freeze=2.0, label=L1, subs=[
        (0.0, 5.0, '每篇筆記都是電腦裡的一個 Markdown 檔，可以和 Obsidian 共用。')]),
    clip(F1, 3.0, 8.0, label=L1, subs=[
        (3.0, 8.0, '時間軸依日期排列筆記，可以看事件日期，也可以看實際編寫的時間。')]),
    clip(F1, 8.0, 37.0, speed=1.5, label=L1, subs=[
        (8.0, 15.0, '圖譜：每個點是一篇筆記，線是筆記之間的連結。'),
        (15.0, 26.0, '拖動上方的時間軸，就只顯示某段期間的筆記。'),
        (26.0, 37.0, '線的顏色與樣式代表連結的種類：同一工作時段、同一天、前後篇、語意相近。')]),
    clip(F1, 37.5, 47.0, zoom='hl', label=L1, subs=[
        (37.5, 42.3, '右側的 Hybrid links：不用開圖譜，就能看到這篇筆記的自動連結。', 'top'),
        (42.3, 47.0, '包括同一天的筆記、資料夾裡的前後篇，以及內容相近的筆記和相似度。', 'top')]),
    clip(F1, 53.5, 66.8, speed=1.25, label=L1, subs=[
        (53.5, 66.8, '局部圖譜只顯示和目前這篇筆記有連結的筆記。')]),

    # ---------- 2 Agent: input → processing → approval → output ----------
    card('sec2', 3),
    clip(F2, 0.0, 2.0, label=L2, subs=[
        (0.0, 2.0, '範例任務：整理上個月和跑步有關的筆記。')]),
    clip(F2, 2.0, 7.2, zoom='br', freeze=1.5, label=L2, subs=[
        (2.0, 8.7, '【輸入】在右側的 Agent 分頁，用一句話交代任務，不用指定日期或檔名。', 'top')]),
    clip(F2, 7.2, 11.0, zoom='tr', freeze=3.5, label=L2, subs=[
        (7.2, 10.0, '【處理】Agent 自己決定要搜尋什麼、讀哪些筆記，每一步都即時顯示。'),
        (10.0, 14.5, '模型只說「上個月」，日期範圍 2026-11-01 – 11-30 由程式換算，不讓模型自己算。')],
        boxes=[(10.0, 14.5, (1248, 226, 1600, 251))]),
    clip(F2, 11.0, 15.5, zoom='tr', freeze=4.0, label=L2, subs=[
        (11.0, 13.8, '本片使用雲端模型 Google Gemini；也可以改用電腦上的 Ollama。'),
        (13.8, 19.5, '【人工核准】寫入檔案前，Agent 會停下來，列出新筆記的路徑與內容，可以先修改。')],
        boxes=[(14.2, 19.5, (1243, 290, 1861, 562))]),
    clip(F2, 15.5, 18.5, zoom='tr', label=L2, subs=[
        (15.5, 18.5, '按下 Apply 才會寫入；按 Reject 就什麼都不改。')],
        boxes=[(15.5, 17.2, (1788, 527, 1855, 555))]),
    clip(F2, 18.5, 20.0, zoom='tr', freeze=1.5, label=L2, subs=[
        (18.5, 21.5, '【輸出】Agent 回報完成，附上新筆記的連結。')]),
    clip(F2, 20.0, 28.2, freeze=1.5, label=L2, subs=[
        (20.0, 29.7, '新筆記已寫進「中文」資料夾，是一個普通的 Markdown 檔，並附上來源筆記的連結。')]),

    # ---------- 3 Reject ----------
    card('sec3', 3),
    clip(F3, 0.0, 3.3, zoom='br', freeze=1.5, label=L3, subs=[
        (0.0, 4.8, '再交代一個會修改筆記的任務：幫 2026-11-20 加上「比賽」標籤。', 'top')]),
    clip(F3, 3.3, 7.0, zoom='tr2', freeze=4.0, label=L3, subs=[
        (3.3, 7.0, 'Agent 準備加上標籤，同樣先停下來等使用者確認。'),
        (7.0, 11.0, '卡片列出修改前後的差異：tags 從［日記］變成［日記, 比賽］。')],
        boxes=[(7.0, 11.0, (1249, 521, 1868, 580))]),
    clip(F3, 7.0, 11.0, zoom='tr2', label=L3, subs=[
        (7.0, 11.0, '這次按下 Reject。')],
        boxes=[(8.6, 9.8, (1720, 582, 1788, 610))]),
    clip(F3, 11.0, 16.9, zoom='tr2', freeze=2.0, label=L3, subs=[
        (11.0, 18.9, '修改沒有寫入；Agent 收到「使用者拒絕」，並在回答中說明。')]),

    # ---------- 4 Chat, summary, semantic search ----------
    card('sec4', 3),
    clip(F4, 0.0, 3.0, label=L4, subs=[
        (0.0, 3.0, '問答（Chat）：針對筆記提問，回答附上來源。')]),
    clip(F4, 7.5, 27.5, speed=2.5, zoom='br', label=L4, subs=[
        (7.5, 17.0, '問題中提到「11 月」，輸入框上方立刻顯示換算好的日期範圍。', 'top'),
        (17.0, 27.5, '問題：整理 11 月內和這篇讀書心得語意相關的筆記。', 'top')],
        boxes=[(10.0, 17.0, (1238, 958, 1416, 988))]),
    clip(F4, 27.5, 35.0, zoom='tr', freeze=2.0, label=L4, subs=[
        (27.5, 37.0, '這次卻回答「筆記裡沒有相關內容」；但 11 月其實有相關的筆記（下一題找到的 2026-11-18）。')],
        boxes=[(31.0, 37.0, (1238, 240, 1420, 290))]),
    clip(F4, 36.0, 47.0, speed=2.5, zoom='br', label=L4, subs=[
        (36.0, 47.0, '改問「今年」，日期範圍變成 2026 年全年。', 'top')]),
    clip(F4, 47.0, 56.0, zoom='tr3', freeze=3.0, label=L4, subs=[
        (47.0, 59.0, '這次列出了相關的筆記，每一項都附上可以點開的來源。')]),
    clip(F4, 56.0, 63.5, zoom='tr0', freeze=1.5, label=L4, subs=[
        (56.0, 65.0, '總結（Summary）：一鍵整理這篇筆記的重點，可以切換中文或英文。')]),
    clip(F4, 63.5, 86.3, speed=2.5, label=L4, subs=[
        (63.5, 86.3, '摘要可以複製，貼回筆記裡保存。')]),
    clip(F5, 0.0, 10.8, zoom='tl', freeze=2.5, label=L4, subs=[
        (0.0, 6.0, '語意搜尋：在左側 Search 輸入英文「sports」，選 Hybrid 模式。'),
        (6.0, 13.3, '內容是中文的跑步筆記也找得到，因為比對的是意思，不只是字面。')]),
    clip(F5, 10.8, 12.5, freeze=3.0, label=L4, subs=[
        (10.8, 15.5, '不過排序後段也混入了一些無關的筆記，例如 Welcome。')],
        boxes=[(11.3, 15.5, (58, 645, 486, 1036))]),
    clip(F5, 13.5, 17.0, zoom='tl', freeze=1.5, label=L4, subs=[
        (13.5, 18.5, '改用關鍵字（Keyword）模式就找不到，因為筆記裡沒有「sports」這個字。')]),

    # ---------- 5 Limitations, end ----------
    card('limits', 20),
    card('end', 7),
]

# ---------------------------------------------------------------- helpers


def run(cmd, timeout=900, **kw):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, **kw)
    except subprocess.TimeoutExpired:
        sys.exit(f'command timed out after {timeout}s: {" ".join(map(str, cmd))}')
    if r.returncode != 0:
        sys.exit(f'command failed: {" ".join(map(str, cmd))}\n{r.stderr[-3000:]}')
    return r.stdout


def duration(path):
    out = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'json', str(path)])
    return float(json.loads(out)['format']['duration'])


def out_time(c, t):
    """Recording time t → seconds from the start of this clip's output (times past `end` run into the freeze)."""
    if t <= c['end']:
        return (max(t, c['start']) - c['start']) / c['speed']
    return (c['end'] - c['start']) / c['speed'] + (t - c['end'])


def to_screen(c, x, y):
    if not c['zoom']:
        return x, y
    zx, zy, zw, zh = c['zoom']
    return (x - zx) * W / zw, (y - zy) * H / zh


def width_units(ch):
    return 1.0 if ord(ch) > 0x2E7F else 0.55


def wrap(text, max_units=26.0):
    """Breaks a subtitle into lines of at most max_units, preferring breaks after punctuation."""
    lines, rest = [], text
    while sum(map(width_units, rest)) > max_units:
        units, cut, best = 0.0, 0, None
        for i, ch in enumerate(rest):
            units += width_units(ch)
            if units > max_units:
                break
            cut = i + 1
            if ch in '，。、；：）」』！？' and units > max_units * 0.45:
                best = i + 1
        k = best or cut
        lines.append(rest[:k])
        rest = rest[k:]
    lines.append(rest)
    # Avoid a very short last line: rebalance two lines
    if len(lines) >= 2 and sum(map(width_units, lines[-1])) < 5:
        both = lines[-2] + lines[-1]
        half = len(both) // 2
        lines[-2:] = [both[:half], both[half:]]
    return lines


def ass_time(s):
    s = max(0.0, s)
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    return f'{int(h)}:{int(m):02d}:{sec:05.2f}'


def srt_time(s):
    ms = int(round(max(0.0, s) * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    sec, ms = divmod(ms, 1000)
    return f'{h:02d}:{m:02d}:{sec:02d},{ms:03d}'


def ass_escape(t):
    return t.replace('{', '｛').replace('}', '｝')


ASS_HEADER = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Bottom,Noto Sans CJK TC,50,&H00FFFFFF,&H00FFFFFF,&H28141210,&H00000000,-1,0,0,0,100,100,0,0,3,16,0,2,140,140,56,1
Style: Top,Noto Sans CJK TC,50,&H00FFFFFF,&H00FFFFFF,&H28141210,&H00000000,-1,0,0,0,100,100,0,0,3,16,0,8,140,140,118,1
Style: Label,Noto Sans CJK TC,34,&H00FFFFFF,&H00FFFFFF,&H00DB4B5B,&H00000000,-1,0,0,0,100,100,0,0,3,12,0,7,44,44,30,1
Style: Badge,Noto Sans CJK TC,34,&H00141210,&H00141210,&H0051C4F5,&H00000000,-1,0,0,0,100,100,0,0,3,12,0,9,44,44,30,1
Style: Box,Noto Sans CJK TC,20,&HFF000000,&HFF000000,&H0051C4F5,&H00000000,0,0,0,0,100,100,0,0,1,5,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

# ---------------------------------------------------------------- build


def render_cards():
    ids = sorted({i['id'] for i in TIMELINE if i['kind'] == 'card'})
    electron = REPO / 'node_modules' / '.bin' / 'electron'
    run([str(electron), str(EDIT / 'render-cards.cjs'), *ids], cwd=REPO, timeout=180)


def render_piece(i, item):
    out = WORK / f'{i:02d}.mkv'
    common = ['-an', '-c:v', 'ffv1', '-pix_fmt', 'yuv420p', '-r', str(FPS)]
    if item['kind'] == 'card':
        run(['ffmpeg', '-y', '-v', 'error', '-loop', '1', '-framerate', str(FPS), '-t', str(item['dur']),
             '-i', str(CARDS / f"{item['id']}.png"), '-vf', f'scale={W}:{H},format=yuv420p', *common, str(out)])
        return out
    vf = []
    if item['zoom']:
        x, y, w, h = item['zoom']
        vf.append(f'crop={w}:{h}:{x}:{y},scale={W}:{H}:flags=lanczos')
    vf.append(f"setpts=(PTS-STARTPTS)/{item['speed']}")
    vf.append(f'fps={FPS}')
    if item['freeze'] > 0:
        vf.append(f"tpad=stop_mode=clone:stop_duration={item['freeze']}")
    vf.append('format=yuv420p')
    run(['ffmpeg', '-y', '-v', 'error', '-ss', str(item['start']), '-to', str(item['end']),
         '-i', str(DEMO / item['file']), '-vf', ','.join(vf), *common, str(out)])
    return out


def main():
    for f in {i['file'] for i in TIMELINE if i['kind'] == 'clip'}:
        if not (DEMO / f).exists():
            sys.exit(f'missing recording: {DEMO / f}')
    # --reuse: keep the clips already rendered in work/ (only subtitles and the final encode are redone).
    # Use it after changing subtitles or boxes only; changes to start/end/speed/zoom/freeze or cards need a full build.
    reuse = '--reuse' in sys.argv and WORK.exists()
    if not reuse:
        if WORK.exists():
            shutil.rmtree(WORK)
        WORK.mkdir(parents=True)
    print('rendering cards…')
    render_cards()

    events, srt, offset = [], [], 0.0
    pieces = []
    for i, item in enumerate(TIMELINE):
        piece = WORK / f'{i:02d}.mkv'
        if not (reuse and piece.exists() and item['kind'] == 'clip'):
            piece = render_piece(i, item)
        pieces.append(piece)
        dur = duration(piece)
        if item['kind'] == 'clip':
            if item['label']:
                events.append(f"Dialogue: 1,{ass_time(offset)},{ass_time(offset + dur)},Label,,0,0,0,,{item['label']}")
            if item['speed'] != 1:
                s = f"×{item['speed']:g} 加速"
                speed_end = offset + (item['end'] - item['start']) / item['speed']
                events.append(f'Dialogue: 1,{ass_time(offset)},{ass_time(speed_end)},Badge,,0,0,0,,{s}')
            for sub in item['subs']:
                t0, t1, text = sub[0], sub[1], sub[2]
                style = 'Top' if len(sub) > 3 and sub[3] == 'top' else 'Bottom'
                a, b = offset + out_time(item, t0), min(offset + out_time(item, t1), offset + dur)
                lines = wrap(text)
                body = r'\N'.join(map(ass_escape, lines))
                events.append(f'Dialogue: 2,{ass_time(a)},{ass_time(b)},{style},,0,0,0,,{body}')
                srt.append((a, b, '\n'.join(lines)))
            for t0, t1, (x1, y1, x2, y2) in item['boxes']:
                a, b = offset + out_time(item, t0), min(offset + out_time(item, t1), offset + dur)
                X1, Y1 = to_screen(item, x1, y1)
                X2, Y2 = to_screen(item, x2, y2)
                pad = 8
                X1, Y1, X2, Y2 = int(X1 - pad), int(Y1 - pad), int(X2 + pad), int(Y2 + pad)
                draw = f'm {X1} {Y1} l {X2} {Y1} {X2} {Y2} {X1} {Y2}'
                events.append(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},Box,,0,0,0,,{{\\pos(0,0)\\p1}}{draw}{{\\p0}}')
        print(f'  {i:02d} {item.get("id") or item["file"]:<28} {dur:6.2f}s  at {offset:7.2f}s')
        offset += dur

    ass = EDIT / 'work' / 'subs.ass'
    ass.write_text(ASS_HEADER + '\n'.join(events) + '\n', encoding='utf-8')
    with open(OUT_SRT, 'w', encoding='utf-8') as f:
        for n, (a, b, text) in enumerate(sorted(srt), 1):
            f.write(f'{n}\n{srt_time(a)} --> {srt_time(b)}\n{text}\n\n')

    concat = WORK / 'concat.txt'
    concat.write_text(''.join(f"file '{p.name}'\n" for p in pieces), encoding='utf-8')
    total = offset
    if MUSIC:
        song = duration(MUSIC)
        loop_at = min(MUSIC_LOOP_AT, song)
        copies = 1 if song >= total else 1 + math.ceil((total - song) / (loop_at - MUSIC_CROSSFADE))
        audio_in = [arg for _ in range(copies) for arg in ('-i', str(MUSIC))]
        # Every play but the last is cut at loop_at, then crossfaded into the next play's start
        chain = [f'[{k}:a]atrim=0:{loop_at},asetpts=PTS-STARTPTS[c{k}]' for k in range(1, copies)]
        last = 'c1' if copies > 1 else '1:a'
        for k in range(2, copies + 1):
            nxt = f'c{k}' if k < copies else f'{k}:a'
            chain.append(f'[{last}][{nxt}]acrossfade=d={MUSIC_CROSSFADE}:c1=tri:c2=tri[m{k}]')
            last = f'm{k}'
        chain.append(f'[{last}]atrim=0:{total:.3f},asetpts=PTS-STARTPTS,'
                     f'loudnorm=I={MUSIC_LUFS}:TP=-2:LRA=11,aresample=48000,'
                     f'afade=t=in:d={MUSIC_FADE_IN},afade=t=out:st={total - MUSIC_FADE_OUT:.3f}:d={MUSIC_FADE_OUT}[a]')
        audio_filter = ';'.join(chain)
        print(f'music: {MUSIC.name} ({song:.1f}s), {copies} plays, normal speed')
    else:
        audio_in = ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']
        audio_filter = '[1:a]anull[a]'
    print('encoding final video…')
    run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', str(concat), *audio_in,
         '-filter_complex', f"[0:v]ass={ass.name}[v];{audio_filter}", '-map', '[v]', '-map', '[a]', '-c:v', 'libopenh264', '-rc_mode', 'bitrate', '-b:v', '6M', '-maxrate', '10M', '-pix_fmt', 'yuv420p', '-r', str(FPS),
         '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', str(OUT_MP4)], cwd=WORK)
    print(f'wrote {OUT_MP4} ({duration(OUT_MP4):.1f}s) and {OUT_SRT}')


if __name__ == '__main__':
    main()
