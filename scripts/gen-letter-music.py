#!/usr/bin/env python3
"""Nhạc nền không lời cho thiệp thư tay: public/nhac-thu/*.mp3

Giai điệu thuộc phạm vi công cộng (tác giả mất đã hơn 70 năm hoặc dân ca) hoặc tự viết cho Amoframe; phần đệm viết ở đây.
Tiếng nhạc cụ: FluidR3 GM (giấy phép MIT). Cần: apt install fluidsynth fluid-soundfont-gm ffmpeg
Chạy: python3 scripts/gen-letter-music.py [ten-bai ...]

Cách ghi: "C5:1 D:.5 r" = nốt + quãng tám + số phách; bỏ quãng tám / số phách thì giữ như nốt trước; "|" là vạch nhịp (được kiểm tra).
Đổi một bài đã lên web phải đổi tên file (trình duyệt giữ bản cũ 30 ngày).
"""
import os, random, re, struct, subprocess, sys, tempfile

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "nhac-thu")
SF = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
PC = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
QUAL = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "m7": (0, 3, 7, 10), "M7": (0, 4, 7, 11), "sus": (0, 5, 7), "5": (0, 7, 14), "add9": (0, 4, 7, 14)}
PIANO, EP, CELESTA, GLOCK, BOX, VIBES, DULCIMER, GUITAR, BASS, PIZZ, HARP, STRINGS, PAD, FLUTE, SHAKU, KOTO = 0, 4, 8, 9, 10, 11, 15, 24, 32, 45, 46, 48, 89, 73, 77, 107


def pitch(name, octave):
    return PC[name[0]] + {"#": 1, "b": -1}.get(name[1:2], 0) + 12 * (octave + 1)


def melody(src, meter, pickup=0.0, shift=0):
    """Trả [(phách, độ dài, cao độ)], tổng số phách; báo lỗi nếu ô nhịp nào thiếu hay thừa phách"""
    out, t, octave, dur = [], 0.0, 5, 1.0
    for i, bar in enumerate(src.split("|")):
        start = t
        for tok in bar.split():
            m = re.fullmatch(r"(r|[A-G][#b]?)(\d)?(?::([\d.]+))?", tok)
            assert m, f"nốt lạ {tok!r}"
            octave = int(m[2]) if m[2] else octave
            dur = float(m[3]) if m[3] else dur
            if m[1] != "r":
                out.append((t, dur, pitch(m[1], octave) + shift))
            t += dur
        want = pickup if i == 0 and pickup else meter
        assert abs(t - start - want) < 1e-6, f"ô {i} có {t - start} phách, cần {want}: {bar}"
    return out, t


def chords(src, meter, start=0.0):
    """"G C/E | Am D7": các hợp âm trong một ô chia đều nhau. Trả [(phách, độ dài, nốt trầm, các nốt)]"""
    out, t = [], start
    for bar in src.split("|"):
        names = bar.split()
        for n in names:
            m = re.fullmatch(r"([A-G][#b]?)(\w*)(?:/([A-G][#b]?))?", n)
            root = pitch(m[1], 3)
            bass = pitch(m[3] or m[1], 2)
            out.append((t, meter / len(names), bass if bass >= 40 else bass + 12, [voice(root + x) for x in QUAL[m[2]]]))
            t += meter / len(names)
    return out


def voice(p):
    """Giữ phần đệm trong khoảng G3–F#4 để không đè lên giai điệu"""
    while p < 55:
        p += 12
    while p > 66:
        p -= 12
    return p


class Song:
    def __init__(self, bpm, meter):
        self.bpm, self.meter, self.notes, self.rng = bpm, meter, [], random.Random(7)

    def add(self, prog, t, dur, p, vel, pan=64):
        """prog = "drum" là bộ gõ. Lệch nhịp và lực rất nhẹ cho giống người chơi"""
        t = max(0, t + self.rng.gauss(0, 0.008))
        self.notes.append((t, dur, prog, p, max(12, min(120, int(vel + self.rng.gauss(0, 3)))), pan))

    def tune(self, prog, notes, at=0.0, vel=84, up=0, legato=1.0, pan=70):
        for t, d, p in notes:
            beat = (t % self.meter) < 0.01
            self.add(prog, at + t, d * legato, p + up, vel + (5 if beat else 0), pan)

    def back(self, style, prog, chs, at=0.0, vel=52, pan=54):
        for t, d, bass, ns in chs:
            ns = sorted(set(ns))
            t += at
            if style == "arp":  # rải nốt móc đơn
                seq = [bass] + ns + ns[-2:0:-1]
                for k in range(int(d * 2)):
                    self.add(prog, t + k / 2, 1.6, seq[k % len(seq)], vel + (6 if k == 0 else 0), pan)
            elif style == "arp16":
                seq = [bass, ns[0], ns[1], ns[-1]] + [ns[1], ns[-1], ns[0], ns[1]]
                for k in range(int(d * 4)):
                    self.add(prog, t + k / 4, 1.0, seq[k % len(seq)], vel + (6 if k % 4 == 0 else 0), pan)
            elif style == "waltz":
                self.add(prog, t, min(d, 2.6), bass, vel + 6, pan)
                for b in range(1, int(d)):
                    for n in ns:
                        self.add(prog, t + b, 0.7, n, vel - 8, pan)
            elif style == "oom":  # trầm - hợp âm
                for b in range(int(d)):
                    if b % 2 == 0:
                        self.add(prog, t + b, 0.8, bass, vel + 6, pan)
                    else:
                        for n in ns:
                            self.add(prog, t + b, 0.5, n, vel - 6, pan)
            elif style == "strum":
                for b, v in ((0, 6), (1, -2), (1.5, -10), (2.5, -8), (3, 0), (3.5, -10)):
                    if b < d:
                        for i, n in enumerate([bass] + ns if b == 0 else ns):
                            self.add(prog, t + b + i * 0.018, 0.9, n, vel + v, pan)
            elif style == "pad":
                for n in ns:
                    self.add(prog, t, d * 1.02, n, vel, pan)
            elif style == "low":
                self.add(prog, t, d, bass, vel, pan)

    def drum(self, pattern, bars, at=0.0):
        """pattern: [(phách, nốt GM, lực)] lặp mỗi ô"""
        for b in range(bars):
            for t, n, v in pattern:
                self.add("drum", at + b * self.meter + t, 0.2, n, v)

    def midi(self):
        progs = [p for p in dict.fromkeys(n[2] for n in self.notes) if p != "drum"]
        free = [c for c in range(16) if c != 9]
        chan = {"drum": 9, **{p: free[i] for i, p in enumerate(progs)}}
        ev = [(0, 0, bytes([0xC0 | chan[p], p])) for p in progs]
        ev += [(0, 0, bytes([0xB0 | chan[p], 91, 70])) for p in progs]
        pans = {}
        for t, d, prog, p, v, pan in self.notes:
            c = chan[prog]
            if c not in pans and prog != "drum":
                pans[c] = 1
                ev.append((0, 0, bytes([0xB0 | c, 10, pan])))
            a, b = round(t * 480), round((t + d) * 480)
            ev += [(a, 2, bytes([0x90 | c, p, v])), (max(b, a + 20), 1, bytes([0x80 | c, p, 0]))]
        ev.sort(key=lambda e: e[:2])
        data, last = bytearray(b"\x00\xff\x51\x03" + struct.pack(">I", round(6e7 / self.bpm))[1:]), 0
        for t, _, msg in ev:
            data += vlq(t - last) + msg
            last = t
        data += b"\x00\xff\x2f\x00"
        return b"MThd" + struct.pack(">IHHH", 6, 0, 1, 480) + b"MTrk" + struct.pack(">I", len(data)) + bytes(data)


def vlq(n):
    out = [n & 0x7F]
    while n := n >> 7:
        out.append(0x80 | n & 0x7F)
    return bytes(reversed(out))


# ---------------------------------------------------------------- các bài

def canon():
    """Pachelbel, Canon cung Rê trưởng (bản rút gọn)"""
    s = Song(66, 4)
    ch = chords("D A | Bm F#m | G D | G A", 4)
    v = [
        "F#5:2 E | D C# | B4 A | B C#5",
        "D5:1 F# A G | F# D F# E | D B4 D5 A | G B A G",
        "D5:.5 C# D D4 C# A E F# | D D5 C# B4 C#5 F# A B | G F# E G F# E D C# | B4 A G F# E G F# E",
        "A5:.5 F#:.25 G A:.5 F#:.25 G A A4 B C#5 D E F# G | F#:.5 D:.25 E F#:.5 F#4:.25 G A B A G A F# G A | G:.5 B:.25 A G:.5 F#:.25 E F# E D E F# G A B | G:.5 B:.25 A B:.5 C#5:.25 D A4 B C#5 D E F# G A",
    ]
    for i, m in enumerate(v):
        at = i * 16
        s.back("arp", PIANO, ch, at, 46)
        s.back("pad", STRINGS, ch, at, 30 + i * 3, 80)
        s.tune(PIANO, melody(m, 4)[0], at, 74)
        if i == 1:
            s.tune(STRINGS, melody(v[0], 4)[0], at, 44)
    s.back("pad", STRINGS, chords("D", 4), 64, 34)
    s.tune(PIANO, [(0, 4, 74), (0.05, 4, 78), (0.1, 4, 62), (0.15, 4, 50)], 64, 62)
    return s


def elise():
    """Beethoven, Für Elise (đoạn đầu)"""
    s = Song(62, 1.5)
    a = "E5:.25 D# | E D# E B4 D5 C | A4:.5 r:.25 C4 E A | B:.5 r:.25 E G# B | C5:.5 r:.25 E4 E5 D# | E D# E B4 D5 C | A4:.5 r:.25 C4 E A | B:.5 r:.25 E C5 B4 | A:1.5"
    b = "r:.75 B4:.25 C5 D | E:.75 G4:.25 F5 E | D:.75 F4:.25 E5 D | C:.75 E4:.25 D5 C | B4:.5 E:.25 E5 E4 E5 | E:.25 D# E D# E D# | E D# E B4 D5 C | A4:.5 r:.25 C4 E A | B:.5 r:.25 E G# B | C5:.5 r:.25 E4 E5 D# | E D# E B4 D5 C | A4:.5 r:.25 C4 E A | B:.5 r:.25 E C5 B4 | A:1.5"
    am, e, c, g = (45, 52, 57), (40, 52, 56), (48, 55, 60), (43, 55, 59)
    la = [None, am, e, am, None, am, e, am]
    lb = [None, c, g, am, e, None, None, am, e, am, None, am, e, am]
    t = 0.0
    for k, (src, left, pick) in enumerate([(a, la, 0.5), (a, la, 0.5), (b, lb, 0), (a, la, 0.5), (b, lb, 0)]):
        ns, end = melody(src, 1.5, pick)
        # Lấy đà nằm chung vào ô cuối của đoạn trước
        at = t - pick if t else 0
        s.tune(PIANO, ns, at, 70 if k % 2 == 0 else 62, legato=1.4)
        for i, x in enumerate(left):
            if x:
                for j, p in enumerate(x):
                    s.add(PIANO, at + pick + i * 1.5 + j * 0.25, 1.2, p, 50, 54)
        t = at + end
    return s


def satie():
    """Satie, Gymnopédie số 1 (đoạn đầu)"""
    s = Song(76, 3)
    for i in range(24):
        bass, ns = ((43, (59, 62, 66)) if i % 2 == 0 else (38, (57, 61, 66)))
        s.add(PIANO, i * 3, 3, bass, 50)
        for n in ns:
            s.add(PIANO, i * 3 + 1, 2, n, 38)
            s.add(PAD, i * 3, 3.1, n, 20, 84)
    m = "r:1 F#5 A | G F# C# | B4 C#5 D | A4:3 | F#:3 | F# | r | r | r:1 F#5 A | G F# C# | B4 C#5 D | A4:3 | C#5 | F# | r:1 F# A | G F# C# | B4 C#5 D | A4:3 | F# | F#"
    s.tune(PIANO, melody(m, 3)[0], 12, 72)
    s.add(PIANO, 72, 4, 38, 46), s.add(PIANO, 72, 4, 57, 40), s.add(PIANO, 72, 4, 66, 44)
    return s


def minuet():
    """Petzold (trong tập nhạc Anna Magdalena Bach), Minuet cung Son trưởng"""
    s = Song(112, 3)
    a = "D5:1 G4:.5 A B C5 | D:1 G4 G | E5 C:.5 D E F# | G:1 G4 G | C5 D:.5 C B4 A | B:1 C5:.5 B4 A G | {} | D5:1 G4:.5 A B C5 | D:1 G4 G | E5 C:.5 D E F# | G:1 G4 G | C5 D:.5 C B4 A | B:1 C5:.5 B4 A G | A:1 B:.5 A G F# | G:3"
    a = a.format("F#:1 G:.5 A B G | A:3")
    b = "B5:1 G:.5 A B G | A:1 D:.5 E F# D | G:1 E:.5 F# G D | C#:1 B4:.5 C#5 A4:1 | A:.5 B C#5 D E F# | G:1 F# E | F# A4 C#5 | D:3 | D:1 G4:.5 F# G:1 | E5 G4:.5 F# G:1 | D5 C B4 | A:.5 G F# G A:1 | D:.5 E F# G A B | C5:1 B4 A | B:.5 D5 G4:1 F# | G:3"
    ca = chords("G | G | C | G | Am | G | D | D | G | G | C | G | Am | G | D | G", 3)
    cb = chords("G | D | Em | A | A | Em | D | D | G | C | G | D | D | Am | D | G", 3)
    s.tune(BOX, melody(a, 3)[0], 0, 84, 12), s.back("waltz", HARP, ca, 0, 50)
    s.tune(PIANO, melody(b, 3)[0], 48, 76), s.back("waltz", HARP, cb, 48, 52), s.back("pad", STRINGS, cb, 48, 26)
    return s


def greensleeves():
    """Dân ca Anh, Greensleeves"""
    s = Song(66, 3)
    m = "A4:.5 | C5:1 D:.5 E:.75 F:.25 E:.5 | D:1 B4:.5 G:.75 A:.25 B:.5 | C5:1 A4:.5 A:.75 G#:.25 A:.5 | B:1 G#:.5 E:1 A:.5 | C5:1 D:.5 E:.75 F:.25 E:.5 | D:1 B4:.5 G:.75 A:.25 B:.5 | C5:.75 B4:.25 A:.5 G#:.75 F#:.25 G#:.5 | A:3 | G5:1.5 G:.75 F#:.25 E:.5 | D:1 B4:.5 G:.75 A:.25 B:.5 | C5:1 A4:.5 A:.75 G#:.25 A:.5 | B:1 G#:.5 E:1.5 | G5:1.5 G:.75 F#:.25 E:.5 | D:1 B4:.5 G:.75 A:.25 B:.5 | C5:.75 B4:.25 A:.5 G#:.75 F#:.25 G#:.5 | A:3"
    ch = chords("Am | G | Am | E | Am | G | Am E | Am | C | G | Am | E | C | G | Am E | Am", 3, 0.5)
    ns = melody(m, 3, 0.5)[0]
    s.tune(FLUTE, ns, 0, 70), s.back("arp", HARP, ch, 0, 56), s.back("pad", STRINGS, ch, 0, 26)
    return s


def lullaby():
    """Brahms, Khúc hát ru"""
    s = Song(76, 3)
    m = "A4:.5 A | C5:1.5 A4:.5 A:1 | C5:2 A4:.5 C5 | F:1 E:1.5 D:.5 | D:1 C G4:.5 A | Bb:1.5 G:.5 G:.5 A | Bb:2 G:.5 Bb | E5 D C:1 E | F:2 F4:.5 F | F5:2 D:.5 Bb4 | C5:2 A4:.5 F | G:1 A Bb | A:2 F:.5 F | F5:2 D:.5 Bb4 | C5:2 A4:.5 F | A:1.5 G:.5 G:1 | F:2"
    m = m.rsplit("|", 1)[0] + "| F:3"
    ch = chords("F | F | F | F | C7 | C7 | C7 | F | Bb | F | C7 | F | Bb | F | C7 | F", 3, 1)
    ns = melody(m, 3, 1)[0]
    s.tune(BOX, ns, 0, 86, 12), s.back("arp", HARP, ch, 0, 48)
    s.tune(VIBES, ns, 48, 70), s.back("arp", HARP, ch, 48, 48), s.back("pad", STRINGS, ch, 48, 26)
    return s


def birthday():
    """Hai chị em Hill, Happy Birthday (1893)"""
    s = Song(104, 3)
    m = "C5:.75 C:.25 | D:1 C F | E:2 C:.75 C:.25 | D:1 C G | F:2 C:.75 C:.25 | C6:1 A5 F | E D Bb:.75 Bb:.25 | A:1 F G | F:3"
    ch = chords("F | C7 | C7 | F | F | Bb | F F C7 | F", 3, 1)
    mid = "r:1 | A5:1.5 G:.5 F:1 | Bb:1.5 A:.5 G:1 | A:.5 G F E D C | D:2 E:1 | F:1.5 G:.5 A:1 | Bb:1 A G | A:.5 C6 Bb5 A G E | F:3"
    cm = chords("F | Gm | Dm | Bb C7 C7 | F | Gm | C7 | F", 3, 1)
    ns, md = melody(m, 3, 1)[0], melody(mid, 3, 1)[0]
    shaker = [(0, 42, 30), (1, 54, 34), (2, 54, 26)]
    s.tune(BOX, ns, 0, 88, 12), s.back("waltz", PIZZ, ch, 0, 58)
    s.tune(PIANO, ns, 24, 82), s.back("waltz", GUITAR, ch, 24, 56), s.back("pad", STRINGS, ch, 24, 28), s.drum(shaker, 8, 25)
    s.tune(GLOCK, md, 48, 66), s.back("waltz", GUITAR, cm, 48, 56), s.back("pad", STRINGS, cm, 48, 28), s.drum(shaker, 8, 49)
    s.tune(PIANO, ns, 72, 86), s.tune(GLOCK, ns, 72, 54, 12), s.back("waltz", GUITAR, ch, 72, 58), s.back("pad", STRINGS, ch, 72, 32), s.drum(shaker, 8, 73)
    return s


def party():
    """Tự viết: Bong bóng bay, vui, guitar và chuông"""
    s = Song(112, 4)
    a = "E5:.5 G G:1 E:.5 D C:1 | D:.5 E D B4 G:2 | A:.5 C5 C:1 E:.5 D C:1 | A4:.5 C5 F E D:2 | E:.5 G G:1 A:.5 G E:1 | D:.5 E G E D:2 | F:.5 E D C A4:1 B | C5:3 r:1"
    b = "A5:1 G:.5 E G:2 | F:1 E:.5 D E:2 | A4:.5 C5 E:1 D:.5 C D:1 | G4:.5 B D5 E D:2 | A5:1 G:.5 E G:2 | F:1 E:.5 D C:2 | D:.5 E F D G:1 F:.5 D | C:3 r:1"
    ca, cb = "C | G | Am | F G | C | G | F G | C", "Am C | F C | F | G | Am C | F C | F G | C"
    kit = [(0, 36, 50), (1, 39, 34), (2, 36, 44), (3, 39, 36)] + [(x / 2, 70, 28) for x in range(8)]
    for i, (m, c, p) in enumerate([(a, ca, GLOCK), (b, cb, PIANO), (a, ca, GLOCK)]):
        at, ch = i * 32, chords(c, 4)
        s.tune(p, melody(m, 4)[0], at, 72), s.back("strum", GUITAR, ch, at, 56), s.back("low", BASS, ch, at, 62)
        if i == 2:
            s.tune(PIANO, melody(m, 4)[0], at, 64)
        s.drum(kit, 8 if i < 2 else 7, at)
    return s


def jingle():
    """Pierpont, Jingle Bells (1857)"""
    s = Song(168, 4)
    v = "D4:1 B A G | D:3 D:.5 D | D:1 B A G | E:4 | E:1 C5 B4 A | F#:4 | D5:1 D C A4 | B:4 | D4:1 B A G | D:4 | D:1 B A G | E:3 E:1 | E C5 B4 A | D5 D D D | E D C A4 | G:2 D5:2"
    c = "B4:1 B B:2 | B:1 B B:2 | B:1 D5 G4:1.5 A:.5 | B:4 | C5:1 C C:1.5 C:.5 | C:1 B4 B B:.5 B | B:1 A A B | A:2 D5 | B4:1 B B:2 | B:1 B B:2 | B:1 D5 G4:1.5 A:.5 | B:4 | C5:1 C C:1.5 C:.5 | C:1 B4 B B:.5 B | D5:1 D C A4 | G:4"
    cv = chords("G | G | G | C | C | D7 | D7 | G | G | G | G | C | C | D7 | D7 | G", 4)
    cc = chords("G | G | G | G | C | G | A7 | D7 | G | G | G | G | C | G | D7 | G", 4)
    bells = [(x, 54, 34 if x % 2 == 0 else 24) for x in range(4)]
    s.drum(bells, 16 * 3 + 1)
    s.tune(BOX, melody(c, 4)[0], 4, 84, 12), s.back("oom", PIZZ, cc, 4, 60)
    s.tune(PIANO, melody(v, 4)[0], 68, 78, 12), s.back("oom", PIZZ, cv, 68, 60), s.back("pad", STRINGS, cv, 68, 26)
    s.tune(PIANO, melody(c, 4)[0], 132, 80, 12), s.tune(GLOCK, melody(c, 4)[0], 132, 58, 12), s.back("oom", PIZZ, cc, 132, 62), s.back("pad", STRINGS, cc, 132, 30)
    return s


def silent():
    """Gruber, Đêm thánh vô cùng (1818)"""
    s = Song(84, 3)
    m = "G4:1.5 A:.5 G:1 | E:3 | G:1.5 A:.5 G:1 | E:3 | D5:2 D:1 | B4:3 | C5:2 C:1 | G4:3 | A:2 A:1 | C5:1.5 B4:.5 A:1 | G:1.5 A:.5 G:1 | E:3 | A:2 A:1 | C5:1.5 B4:.5 A:1 | G:1.5 A:.5 G:1 | E:3 | D5:2 D:1 | F:1.5 D:.5 B4:1 | C5:3 | E:3 | C:1.5 G4:.5 E:1 | G:1.5 F:.5 D:1 | C:3 | C:3"
    ch = chords("C | C | C | C | G | G | C | C | F | F | C | C | F | F | C | C | G7 | G7 | C | C | C | G7 | C | C", 3)
    s.tune(BOX, melody(m, 3)[0], 0, 84, 12), s.tune(PIANO, melody(m, 3)[0], 0, 52), s.back("arp", HARP, ch, 0, 50), s.back("pad", STRINGS, ch, 0, 28)
    return s


def wewish():
    """Dân ca Anh, We Wish You a Merry Christmas"""
    s = Song(152, 3)
    m = "D4:1 | G G:.5 A G F# | E:1 E E | A A:.5 B A G | F#:1 D D | B B:.5 C5 B4 A | G:1 E D:.5 D | E:1 A F# | G:2 D:1 | G G G | F#:2 F#:1 | G F# E | D:2 A:1 | B A:.5 A G G | D5:1 D4 D:.5 D | E:1 A F# | G:3"
    ch = chords("G | C | A7 | D | B7 | Em | C D7 D7 | G | G | D | A7 | D | G | D7 | C D7 D7 | G", 3, 1)
    ns = melody(m, 3, 1)[0]
    bells = [(0, 54, 34), (1, 54, 22), (2, 54, 22)]
    s.tune(BOX, ns, 0, 84, 12), s.back("waltz", PIZZ, ch, 0, 60), s.drum(bells, 16, 1)
    s.tune(PIANO, ns, 48, 82, 12), s.back("waltz", PIZZ, ch, 48, 60), s.back("pad", STRINGS, ch, 48, 30), s.drum(bells, 16, 49)
    s.tune(PIANO, ns, 96, 82, 12), s.tune(GLOCK, ns, 96, 60, 12), s.back("waltz", GUITAR, ch, 96, 60), s.back("pad", STRINGS, ch, 96, 32), s.drum(bells, 16, 97)
    return s


def tannenbaum():
    """Dân ca Đức, O Tannenbaum"""
    s = Song(92, 3)
    a = "F:.75 F:.25 F:1 G | A:.75 A:.25 A:1.5 A:.5 | G A Bb:1 E | G F "
    m = "C4:1 | " + a + "C4 | " + a + "C5:.5 C | A4:1 D5:1.5 C:.5 | C Bb4 Bb:1 Bb:.5 Bb | G:1 C5:1.5 Bb4:.5 | Bb A A:1 C4 | " + a + "r"
    ch = chords("F | F | C7 | F | F | F | C7 | F | F | Gm | C7 | F | F | F | C7 | F", 3, 1)
    ns = melody(m, 3, 1)[0]
    s.tune(BOX, ns, 0, 84, 24), s.back("arp", HARP, ch, 0, 50)
    s.tune(PIANO, ns, 48, 74, 12), s.back("arp", HARP, ch, 48, 50), s.back("pad", STRINGS, ch, 48, 30)
    return s


def auld():
    """Dân ca Scotland, Auld Lang Syne"""
    s = Song(88, 4)
    m = "C4:1 | F:1.5 E:.5 F:1 A | G:1.5 F:.5 G:1 A | F:1.5 F:.5 A:1 C5 | D:3 D:1 | C:1.5 A4:.5 A:1 F | G:1.5 F:.5 G:1 A | F:1.5 D:.5 D:1 C | F:3 D5:1 | C:1.5 A4:.5 A:1 F | G:1.5 F:.5 G:1 D5 | C:1.5 A4:.5 A:1 C5 | D:3 D:1 | C:1.5 A4:.5 A:1 F | G:1.5 F:.5 G:1 A | F:1.5 D:.5 D:1 C | F:4"
    ch = chords("F | C | F | Bb | F | C | Bb C | F | F | C | F | Bb | F | C | Bb C | F", 4, 1)
    ns = melody(m, 4, 1)[0]
    s.tune(PIANO, ns, 0, 76, 12), s.back("arp", GUITAR, ch, 0, 54), s.back("pad", STRINGS, ch, 0, 30)
    return s


def guitar():
    """Tự viết: Nắng sớm, guitar mộc"""
    s = Song(84, 4)
    a = "r:.5 B4 D5 E D:2 | r:.5 A4 D5 E D:1 B4 | r:.5 G B D5 B4:2 | r:.5 G A B A:2 | r:.5 B D5 E G:1.5 F#:.5 | E:.5 D B4 A D5:2 | C:.5 B4 A G E:1 A | G:4"
    b = "E5:1.5 D:.5 B4:1 G | A:1.5 B:.5 D5:2 | E:1.5 D:.5 G:1 E | D:4 | E:1.5 D:.5 B4:1 G | A:.5 B D5 E D:2 | C:.5 B4 A G A:1 B | G:4"
    ca, cb = "G | D/F# | Em | C | G | Em D | C D | G", "C | G | Am | D | C | G D | C D | G"
    for i, (m, c, p) in enumerate([(a, ca, GUITAR), (b, cb, PIANO), (a, ca, PIANO)]):
        ch = chords(c, 4)
        s.back("arp", GUITAR, ch, i * 32, 52), s.tune(p, melody(m, 4)[0], i * 32, 76), i and s.back("pad", STRINGS, ch, i * 32, 28)
    return s


def stars():
    """Tự viết: Đêm nhiều sao, piano điện chậm"""
    s = Song(70, 4)
    a = "r:.5 E5 G A G:1 E | r:.5 D E G E:1 D | r:.5 C D E A4:1 C5 | B4:.5 C5 D:3 | r:.5 E G A C6:1 B5 | A:.5 G E D E:2 | F:.5 E D C D:1 E | C:4"
    ca = "FM7 | Em7 | Dm7 | G7 | FM7 | Am7 | Dm7 G7 | CM7"
    b = "A5:1.5 G:.5 E:2 | G:1.5 E:.5 D:2 | F:1 E:.5 D C:1 A4 | D5:4 | A:1.5 G:.5 E:2 | C6:1 B5:.5 A G:2 | F:.5 E D C E:1 D | C:4"
    kit = [(0, 36, 36), (1, 37, 22), (2.5, 36, 26), (3, 37, 24)] + [(x / 2, 42, 14) for x in range(8)]
    for i, (m, c, p) in enumerate([(a, ca, EP), (b, "FM7 | CM7 | Dm7 | G7 | FM7 | Am7 | Dm7 G7 | CM7", VIBES)]):
        ch = chords(c, 4)
        s.back("arp", EP, ch, i * 32, 48), s.back("pad", PAD, ch, i * 32, 26), s.back("low", BASS, ch, i * 32, 50), s.tune(p, melody(m, 4)[0], i * 32, 74), s.drum(kit, 7 if i else 8, i * 32)
    return s


def waltz():
    """Tự viết: Vòng xoay nhỏ, hộp nhạc nhịp ba"""
    s = Song(116, 3)
    a = "G5:2 E:1 | C:2 D:1 | E:1 F E | D:3 | F:2 D:1 | B4:2 C5:1 | D:1 E D | C:3 | G:2 E:1 | C6:2 B5:1 | A:1 G F | E:3 | F:1 A G | F E D | E D B4 | C5:3"
    b = "A5:1 C6 A5 | G:2 E:1 | F:1 A F | E:3 | D:1 F A | G:2 E:1 | F:1 E D | G:3 | A:1 C6 A5 | G:2 E:1 | F:1 A F | E:3 | D:1 E F | A G F | E G B4 | C5:3"
    ca = "C | Am | C | G | Dm | G7 | G7 | C | C | Am | F | C | Dm | F | G7 | C"
    cb = "F | C | Dm | Am | Dm | C | Dm | G | F | C | Dm | Am | Dm | F | G7 | C"
    for i, (m, c) in enumerate([(a, ca), (b, cb)]):
        ch = chords(c, 3)
        s.tune(BOX, melody(m, 3)[0], i * 48, 86), s.back("waltz", HARP, ch, i * 48, 50), i and s.back("pad", STRINGS, ch, i * 48, 28)
    s.tune(BOX, melody(a, 3)[0], 96, 80), s.tune(PIANO, melody(a, 3)[0], 96, 64), s.back("waltz", HARP, chords(ca, 3), 96, 52), s.back("pad", STRINGS, chords(ca, 3), 96, 30)
    return s


TET_A = "G5:.5 A G E D:1 E | G:.5 E D C D:2 | E:.5 G A C6 A5:1 G | A:.5 G E G A:2 | C6:.5 A5 G A G:1 E | D:.5 E G E D:1 C | A4:.5 C5 D E G:1 E:.5 D | C:4"
TET_B = "C6:1 A5:.5 C6 G5:2 | A:.5 G E D E:2 | G:1 E:.5 G D:2 | C:.5 D E G D:2 | C6:1 A5:.5 C6 G5:2 | E:.5 G A G C6:2 | A5:.5 G E D E:1 D | C:4"


def xuan():
    """Tự viết: Xuân sang, ngũ cung, đàn tranh và sáo"""
    s = Song(108, 4)
    ca, cb = chords("C | G5 | Am | F5 | Am | G5 | F5 G5 | C", 4), chords("Am | C | C | G5 | Am | F5 | F5 G5 | C", 4)
    kit = [(0, 36, 40), (1, 76, 30), (2, 77, 26), (2.5, 76, 24), (3, 76, 28)]
    for i, (m, ch, p) in enumerate([(TET_A, ca, KOTO), (TET_B, cb, FLUTE), (TET_A, ca, FLUTE)]):
        at, ns = i * 32, melody(m, 4)[0]
        s.tune(p, ns, at, 78), s.back("arp", DULCIMER if i == 1 else HARP, ch, at, 46), s.back("low", BASS, ch, at, 52), s.drum(kit, 7 if i == 2 else 8, at)
        if i == 2:
            s.tune(KOTO, ns, at, 62)
    return s


def tra():
    """Tự viết: Trà xuân, ngũ cung chậm, đàn tranh"""
    s = Song(66, 4)
    m = "E5:1.5 G:.5 A:2 | G:.5 E D:1 E:2 | D:1.5 E:.5 G:1 E:.5 D | C:1 A4 D5:2 | E:1.5 G:.5 A:1 C6 | A5:.5 G E:1 G:2 | A:.5 G E D C:1 D:.5 E | C:4"
    n = "A4:1 C5:.5 D E:2 | G:1 E:.5 D E:2 | A:1.5 G:.5 E:1 D | E:4 | C6:1 A5:.5 G A:2 | G:1 E:.5 D C:2 | D:1 E:.5 G D:1 A4 | C5:4"
    ca, cb = chords("Am | C | G5 | F5 | Am | C | F5 G5 | C", 4), chords("Am | C | Am | Am | F5 | C | G5 | C", 4)
    s.tune(KOTO, melody(m, 4)[0], 0, 78), s.back("arp", HARP, ca, 0, 44), s.back("pad", STRINGS, ca, 0, 24)
    s.tune(FLUTE, melody(n, 4)[0], 32, 66), s.back("arp", KOTO, cb, 32, 46), s.back("pad", STRINGS, cb, 32, 26)
    return s


def hoi():
    """Tự viết: Hội xuân, ngũ cung nhanh, trống và sáo"""
    s = Song(132, 4)
    a = "C5:.5 D E G A:1 G | E:.5 G A G E:1 D | C:.5 D E G A:1 C6 | A5:.5 G E G A:2 | C6:.5 C D C A5:1 G | A:.5 G E D E:1 G | D:.5 E G E D:1 A4 | C5:2 G5:1 C6"
    ca = chords("C | C | Am | F5 | Am | C | G5 | C", 4)
    cb = chords("Am | C | C | G5 | Am | F5 | F5 G5 | C", 4)
    kit = [(0, 41, 62), (1, 43, 40), (1.5, 43, 36), (2, 41, 54), (3, 43, 44), (3.5, 43, 34), (0, 80, 24), (2, 80, 20), (1, 76, 30), (3, 76, 30)]
    s.drum(kit, 1)
    for i, (m, ch, p) in enumerate([(a, ca, FLUTE), (TET_B, cb, KOTO), (a, ca, FLUTE), (TET_A, ca, FLUTE)]):
        at, ns = 4 + i * 32, melody(m, 4)[0]
        s.tune(p, ns, at, 80), s.back("oom", DULCIMER, ch, at, 50), s.back("low", BASS, ch, at, 58), s.drum(kit, 8, at)
        if i > 1:
            s.tune(KOTO, ns, at, 62)
    return s


def phuong():
    """Tự viết: Mùa phượng, guitar mộc chậm, bâng khuâng"""
    s = Song(76, 4)
    a = "r:.5 E5 D C E:2 | r:.5 D C B4 D5:2 | r:.5 C B4 A C5:1.5 E:.5 | G:1 F:.5 E D:2 | r:.5 E D C G:2 | r:.5 A G E G:1.5 E:.5 | F:.5 E D C D:1 E:.5 D | C:4"
    b = "A5:1.5 G:.5 E:1 G | F:.5 E D E F:2 | G:1.5 F:.5 E:1 C | D:.5 E D B4 G:2 | A5:1.5 G:.5 E:1 C6 | B5:.5 A G E G:2 | F:.5 E D C A4:1 B | C5:4"
    ca, cb = "C | G/B | Am | G | C | Am | F G | C", "F | Dm | C | G | F C | Em | Dm G | C"
    for i, (m, c, p) in enumerate([(a, ca, GUITAR), (b, cb, PIANO), (a, ca, FLUTE)]):
        at, ch = i * 32, chords(c, 4)
        s.back("arp", GUITAR, ch, at, 50), s.tune(p, melody(m, 4)[0], at, 74), i and s.back("pad", STRINGS, ch, at, 28)
        if i == 2:
            s.tune(PIANO, melody(m, 4)[0], at, 50)
    return s


def tan_truong():
    """Tự viết: Tan trường, vui và nhẹ, guitar quạt, chuông và vỗ tay"""
    s = Song(116, 4)
    a = "G5:.5 E G A G:1 E | F:.5 D F G F:1 D | E:.5 C E G A:1 G:.5 E | D:3 r:1 | G:.5 E G A G:1 C6 | A5:.5 F A B C6:1 A5 | G:.5 F E D E:1 D | C:3 r:1"
    b = "A5:1 A:.5 G A:1 C6 | G5:1 G:.5 E G:2 | F:1 F:.5 E F:1 A | G:3 r:1 | A:1 A:.5 G A:1 C6 | B5:.5 A G E G:2 | F:.5 E D F E:1 D | C:3 r:1"
    ca, cb = "C | Dm | C Am | G | C | F | C G | C", "F | C | Dm | G | F | Em | Dm G | C"
    kit = [(0, 36, 48), (1, 39, 34), (2, 36, 42), (2.5, 36, 30), (3, 39, 36)] + [(x / 2, 70, 26) for x in range(8)]
    for i, (m, c, p) in enumerate([(a, ca, GLOCK), (b, cb, FLUTE), (a, ca, PIANO)]):
        at, ch = i * 32, chords(c, 4)
        s.tune(p, melody(m, 4)[0], at, 72), s.back("strum", GUITAR, ch, at, 54), s.back("low", BASS, ch, at, 60), s.drum(kit, 7 if i == 2 else 8, at)
        if i:
            s.back("pad", STRINGS, ch, at, 26)
        if i == 2:
            s.tune(GLOCK, melody(m, 4)[0], at, 52)
    return s


def ram():
    """Tự viết: Rằm tháng Tám, ngũ cung tươi vui, trống rước đèn, sáo và đàn tranh"""
    s = Song(120, 4)
    a = "G5:1 E:.5 G A:1 G | E:.5 D C D E:2 | G:1 A:.5 G E:1 D | C:.5 D E G D:2 | G:1 E:.5 G A:1 C6 | A5:.5 G E G A:2 | C6:.5 A5 G E D:1 E | C:3 r:1"
    b = "A5:1 C6:.5 A5 G:1 E | G:.5 A G E D:2 | E:1 G:.5 E D:1 C | D:.5 E G A G:2 | C6:1 A5:.5 C6 D:1 C | A5:.5 G A C6 A5:2 | G:.5 E G A D:1 E | C:3 r:1"
    ca, cb = "C | Am | C | G5 | C | F5 | Am G5 | C", "F5 | G5 | C | G5 | F5 | Am | G5 | C"
    kit = [(0, 41, 60), (1, 43, 40), (1.5, 43, 34), (2, 41, 54), (2.5, 41, 34), (3, 43, 46), (0, 76, 26), (1, 76, 22), (2, 76, 26), (3, 76, 22)]
    s.drum(kit, 1)
    for i, (m, c, p) in enumerate([(a, ca, FLUTE), (b, cb, KOTO), (a, ca, GLOCK)]):
        at, ns, ch = 4 + i * 32, melody(m, 4)[0], chords(c, 4)
        s.tune(p, ns, at, 76), s.back("oom", HARP, ch, at, 48), s.back("low", BASS, ch, at, 56), s.drum(kit, 7 if i == 2 else 8, at)
        if i == 2:
            s.tune(FLUTE, ns, at, 64)
    return s


def long_me():
    """Tự viết: Lời ru của mẹ, nhịp võng ba phách, ngũ cung thứ, sáo trúc và đàn hạc"""
    s = Song(72, 3)
    a = "A4:1 C5:.5 D E:1 | G:1.5 E:.5 D:1 | E:1 D:.5 C A4:1 | D5:3 | E:1 G:.5 A G:1 | E:1.5 D:.5 C:1 | D:.5 E D C A4:1 | A4:3"
    b = "A5:1.5 G:.5 E:1 | G:1 E:.5 D E:1 | C6:1 A5:.5 G A:1 | G:3 | A:1 G:.5 E D:1 | E:1.5 G:.5 D:1 | C:.5 D E D C:1 | A4:3"
    ca, cb = "Am | C | Am | G5 | C | Am | G5 | Am", "F | C | F | C | Am | G5 | F5 G5 | Am"
    for i, (m, c, p) in enumerate([(a, ca, SHAKU), (b, cb, FLUTE), (a, ca, PIANO)]):
        at, ch = i * 24, chords(c, 3)
        s.back("arp", HARP, ch, at, 46), s.back("pad", STRINGS, ch, at, 28), s.tune(p, melody(m, 3)[0], at, 72)
        if i == 2:
            s.tune(FLUTE, melody(m, 3)[0], at, 46)
    return s


def thay_co():
    """Tự viết: Bảng đen phấn trắng, piano ấm, biết ơn"""
    s = Song(84, 4)
    a = "E5:1 G:.5 E C:1 D | E:1.5 D:.5 B4:2 | C5:1 E:.5 C A4:1 C5 | B4:.5 C5 D E D:2 | F:1 A:.5 F C:1 F | E:1.5 D:.5 C:2 | D:.5 E F E D:1 B4 | C5:4"
    b = "G5:1 A:.5 G E:1 G | F:1 E:.5 D F:2 | A:1 B:.5 A G:1 E | D:.5 E F G G:2 | C6:1 B5:.5 A G:1 E | F:1 A:.5 G E:2 | D:.5 E F D E:1 D | C:4"
    ca, cb = "C | Em | Am | G | F | C | Dm G | C", "C | Dm | F C | G | Am Em | F C | Dm G | C"
    for i, (m, c, p) in enumerate([(a, ca, PIANO), (b, cb, FLUTE), (a, ca, PIANO)]):
        at, ch = i * 32, chords(c, 4)
        s.back("arp", PIANO if i != 1 else GUITAR, ch, at, 46), s.tune(p, melody(m, 4)[0], at, 78), s.back("low", BASS, ch, at, 44)
        i and s.back("pad", STRINGS, ch, at, 30)
        if i == 2:
            s.tune(CELESTA, melody(m, 4)[0], at, 48)
    return s


SONGS = {
    "canon": canon, "elise": elise, "gymnopedie": satie, "minuet": minuet, "greensleeves": greensleeves, "ru": lullaby,
    "sinh-nhat": birthday, "bong-bong": party, "jingle": jingle, "dem-thanh": silent, "merry": wewish, "tannenbaum": tannenbaum,
    "auld": auld, "nang-som": guitar, "nhieu-sao": stars, "vong-xoay": waltz, "xuan-sang": xuan, "tra-xuan": tra, "hoi-xuan": hoi,
    "mua-phuong": phuong, "tan-truong": tan_truong,
    "ram-trung-thu": ram, "long-me": long_me, "thay-co": thay_co,
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or SONGS:
        with tempfile.TemporaryDirectory() as d:
            mid, wav = f"{d}/a.mid", f"{d}/a.wav"
            with open(mid, "wb") as f:
                f.write(SONGS[name]().midi())
            subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.7", "-R", "1", "-C", "0", "-r", "44100", "-F", wav, SF, mid], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            trim = "silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse"
            mp3 = os.path.join(OUT, f"{name}.mp3")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af", f"{trim},loudnorm=I=-18:TP=-2:LRA=9,apad=pad_dur=1.2", "-ar", "44100", "-b:a", "80k", "-map_metadata", "-1", mp3], check=True)
            sec = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3]))
            print(f"{name:14} {sec:5.1f}s {os.path.getsize(mp3) // 1024} KB", flush=True)
