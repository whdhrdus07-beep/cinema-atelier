#!/usr/bin/env python3
"""17개 PDF 텍스트(공백 복원 줄)에서 파트/장/레슨 구조를 뽑는다.
`_tmp/lines/*.json` → `_tmp/structure.json`
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINES_DIR = os.path.join(ROOT, '_tmp', 'lines')
OUT = os.path.join(ROOT, '_tmp', 'structure.json')

HANGUL = re.compile(r'[\uac00-\ud7a3]')


def has_han(s):
    return bool(HANGUL.search(s))


def clean(s):
    return re.sub(r'\s+', ' ', s).strip()


def join_fragments(parts):
    """제목이 줄바꿈으로 쪼개진 경우(‘·’·‘-’로 끝나거나 이어짐)를 붙인다."""
    out = ''
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if not out:
            out = p
        elif out.endswith(('·', '-', '/', ':', ',')):
            out = out + ('' if out.endswith(('·', '-', '/')) else ' ') + p
        else:
            out = out + ' ' + p
    return re.sub(r'\s+', ' ', out).strip()


def lesson_header(lines):
    """레슨 페이지면 (local_no, chapter_no, header_idx) 반환."""
    head_idx = None
    for i, l in enumerate(lines[:8]):
        if re.search(r'\bLESSON\s+\d', l):
            head_idx = i
            break
    if head_idx is None:
        return None
    hl = lines[head_idx]
    m = re.search(r'LESSON\s+(\d(?:\s?\d)?)', hl)
    if not m:
        return None
    num = int(m.group(1).replace(' ', ''))
    if not (1 <= num <= 99):
        return None
    head = ' '.join(lines[max(0, head_idx - 1):head_idx + 1])
    cm = re.search(r'CHAPTER\s*0?(\d)', head)
    ch = int(cm.group(1)) if cm else None
    return num, ch, head_idx


def _needs_more(joined):
    if not joined:
        return True
    if not has_han(joined):
        return True
    if joined.endswith(('·', '-', '/', ':', ',')):
        return True
    return False


def title_after_header(lines, header_idx, pid, num):
    cand = [x.strip() for x in lines[header_idx + 1: header_idx + 6]]
    cand = [x for x in cand if x]
    if not cand:
        return ''
    c0 = cand[0]
    rest = None
    m = re.match(r'^0?(\d{1,2})\.?\s+(.+)$', c0)
    if m and int(m.group(1)) == num:
        rest = m.group(2).strip()
    elif re.match(r'^0?\d{1,2}\.?$', c0):
        rest = ''
    if rest is not None:
        parts = [rest] if rest else []
        j = 1
        while j < len(cand) and len(parts) < 3:
            t = cand[j]
            if re.match(r'^0?\d{1,2}\.?$', t):
                j += 1; continue
            if not parts or _needs_more(join_fragments(parts)):
                parts.append(t); j += 1
                if has_han(''.join(parts)) and len(parts) >= 2 and not _needs_more(join_fragments(parts)):
                    break
            else:
                break
        title = join_fragments(parts)
        return clean(title)
    # 번호 없이 바로 제목 (P04~P09)
    parts = [c0]
    j = 1
    while j < len(cand) and _needs_more(join_fragments(parts)) and len(parts) < 3:
        parts.append(cand[j]); j += 1
    return clean(join_fragments(parts))


def parse_chapters_from_chapter_pages(pages):
    chapters = {}
    for i, lines in enumerate(pages):
        if i < 3:
            continue
        head_join = ' '.join(lines[:5])
        if 'CONTENTS' in head_join or '목차' in head_join:
            continue
        m = None
        hidx = None
        for k in range(min(5, len(lines))):
            mm = re.search(r'CHAPTER\s*0?(\d)\b', lines[k])
            if mm:
                m = mm; hidx = k; break
        if not m:
            continue
        if re.search(r'\bLESSON\s+\d', head_join):
            continue
        ch = int(m.group(1))
        if ch in chapters:
            continue
        if len(lines) < 10:
            continue
        after = [clean(x) for x in lines[hidx + 1: hidx + 8] if clean(x)]
        ko_parts = []
        en = ''
        for t in after:
            if not en and t.isascii() and t.upper() == t and len(t) > 3 and not re.search(r'[0-9]', t):
                en = t
                if ko_parts:
                    break
                continue
            if has_han(t):
                if len(t) > 42 or t.endswith('.') or ('다.' in t) or t.startswith('•'):
                    break
                if ko_parts:
                    prev = ko_parts[-1]
                    if not (prev.endswith((':', '·', '-', '/', ',')) or len(t) <= 12):
                        break
                ko_parts.append(t)
                if len(ko_parts) >= 2:
                    break
            else:
                if ko_parts:
                    break
        if not ko_parts:
            continue
        title = join_fragments(ko_parts)
        title = re.sub(r'^0?\d{1,2}\s+', '', title)
        chapters[ch] = {'no': ch, 'title': title, 'titleEn': en}
    return chapters


def parse_emotional(pages):
    lessons = []
    for i, lines in enumerate(pages):
        if i < 5:
            continue
        field = None
        for k in range(0, min(6, len(lines))):
            mm = re.search(r'RESEARCH FIELD\s*0?(\d+)\s*/\s*(.+)$', lines[k])
            if mm:
                field = (int(mm.group(1)), clean(mm.group(2)))
            mc = re.match(r'^(ED-\d{2}-\d{2})\s*(.+)?$', lines[k].strip())
            if mc:
                code = mc.group(1)
                title = clean(mc.group(2) or '')
                j = k + 1
                parts = [title] if title else []
                while j < len(lines) and len(parts) < 3 and _needs_more(join_fragments(parts)):
                    nxt = clean(lines[j])
                    if not nxt or re.match(r'^0?\d{1,2}\.?$', nxt):
                        break
                    parts.append(nxt); j += 1
                lessons.append({'code': code, 'no': int(code.split('-')[2]), 'ch': int(code.split('-')[1]),
                                'title': join_fragments(parts), 'page': i + 1,
                                'field': field[1] if field else ''})
                break
    return lessons


def main():
    ids = {
        'PART01_FILM_LANGUAGE': ('01', 'p01', 'FILM_LANGUAGE', 'FILM LANGUAGE & VISUAL DIRECTING GRAMMAR', '영화 언어와 시각적 연출 문법'),
        'PART02_SHOT_COMPOSITION': ('02', 'p02', 'SHOT_COMPOSITION', 'SHOT COMPOSITION & CINEMATIC FRAMING', '샷 구성과 영화적 프레이밍'),
        'PART03_CAMERA_MOVEMENT': ('03', 'p03', 'CAMERA_MOVEMENT', 'CAMERA MOVEMENT & PHYSICAL CINEMATOGRAPHY', '카메라 무브먼트와 영화 촬영의 물리학'),
        'PART04_LENS_PERSPECTIVE': ('04', 'p04', 'LENS_PERSPECTIVE', 'LENS & PERSPECTIVE', '광학 · 초점거리 · 원근 · 인체 비례 · 공간 투영'),
        'PART05_BLOCKING_STAGING': ('05', 'p05', 'BLOCKING_STAGING', 'BLOCKING & STAGING', '블로킹과 스테이징'),
        'PART06_MISE_EN_SCENE': ('06', 'p06', 'MISE_EN_SCENE', 'MISE-EN-SCÈNE MASTER', '미장센'),
        'PART07_CINEMATIC_LIGHTING': ('07', 'p07', 'CINEMATIC_LIGHTING', 'CINEMATIC LIGHTING', '영화적 조명'),
        'PART08_VISUAL_STORYTELLING': ('08', 'p08', 'VISUAL_STORYTELLING', 'VISUAL STORYTELLING MASTER', '영화의 시각적 스토리텔링과 무대사 서사 연출'),
        'PART09_ACTING_DIRECTION': ('09', 'p09', 'ACTING_DIRECTION', 'ACTING DIRECTION & PERFORMANCE LANGUAGE', '연기 연출과 퍼포먼스 언어'),
        'PART10_CONTINUITY_COVERAGE': ('10', 'p10', 'CONTINUITY_COVERAGE', 'CONTINUITY & COVERAGE', '연속성·촬영 커버리지·편집 가능한 숏 설계'),
        'PART10_EMOTIONAL_DIRECTION': ('10E', 'p10e', 'EMOTIONAL_DIRECTION', 'EMOTIONAL DIRECTION (PROFESSIONAL)', '영화적 감정 연출 전문 기술서'),
        'PART11_FILM_EDITING_MONTAGE': ('11', 'p11', 'FILM_EDITING_MONTAGE', 'FILM EDITING & MONTAGE', '영화 편집과 몽타주'),
        'PART12_RHYTHM_TRANSITION': ('12', 'p12', 'RHYTHM_TRANSITION', 'RHYTHM & TRANSITIONS', '리듬과 전환'),
        'PART13_GENRE_DIRECTION': ('13', 'p13', 'GENRE_DIRECTION', 'GENRE FILM DIRECTION', '장르 영화 연출'),
        'PART14_SOUND_VISUAL_DIRECTION': ('14', 'p14', 'SOUND_VISUAL_DIRECTION', 'SOUND & VISUAL DIRECTION', '사운드 & 비주얼 디렉션'),
        'PART15_LONG_TAKE_CHOREOGRAPHY': ('15', 'p15', 'LONG_TAKE_CHOREOGRAPHY', 'LONG-TAKE CHOREOGRAPHY', '롱테이크 안무'),
        'PART16_AI_PRODUCTION_PIPELINE': ('16', 'p16', 'AI_PRODUCTION_PIPELINE', 'AI FILM PRODUCTION PIPELINE', 'AI 영화 제작 파이프라인'),
    }
    result = {}
    for fname, (no, pid, slug, en, ko) in ids.items():
        pages = json.load(open(os.path.join(LINES_DIR, fname + '.json'), encoding='utf-8'))
        if pid == 'p10e':
            les = parse_emotional(pages)
            fields = {}
            for l in les:
                fields.setdefault(l['ch'], l['field'])
            chapters = [{'no': k, 'title': v, 'titleEn': ''} for k, v in sorted(fields.items())]
            result[pid] = {'id': pid, 'no': no, 'slug': slug, 'titleEn': en, 'titleKo': ko,
                           'chapters': chapters, 'lessons': les, 'special': 'emotional'}
            continue
        raw = {}
        for i, lines in enumerate(pages):
            head5 = ' '.join(lines[:5])
            if 'CONTENTS' in head5 or '목차' in head5 or 'TABLE OF' in head5:
                continue
            h = lesson_header(lines)
            if not h:
                continue
            num, ch, hidx = h
            if len(lines) < 20:
                continue
            key = (ch, num)
            if key in raw:
                continue
            raw[key] = {'local': num, 'ch': ch, 'title': title_after_header(lines, hidx, pid, num), 'page': i + 1}
        locals_ = {k[1] for k in raw}
        reset_mode = max(locals_) <= 9 and len(raw) > 9
        lessons = {}
        for (ch, local), v in raw.items():
            gno = ((ch - 1) * 9 + local) if (reset_mode and ch) else local
            if not v['ch']:
                v['ch'] = (local - 1) // 9 + 1 if not reset_mode else None
            v['no'] = gno
            v.pop('local', None)
            lessons[gno] = v
        if pid == 'p01':
            chapters = {}
            for l in pages[2]:
                mm = re.match(r'^(0[1-9])\s+(.+?)\s*/\s*(.+?)\s*[—–-]\s*레슨', l)
                if mm:
                    chapters[int(mm.group(1))] = {'no': int(mm.group(1)), 'title': clean(mm.group(2)), 'titleEn': clean(mm.group(3))}
            chapters = dict(sorted(chapters.items()))
        else:
            chapters = dict(sorted(parse_chapters_from_chapter_pages(pages).items()))
        for n, l in lessons.items():
            if not l['ch']:
                l['ch'] = (n - 1) // 9 + 1
        ch_list = [{'no': c, 'title': chapters.get(c, {}).get('title', ''),
                    'titleEn': chapters.get(c, {}).get('titleEn', '')} for c in range(1, 10)]
        result[pid] = {'id': pid, 'no': no, 'slug': slug, 'titleEn': en, 'titleKo': ko,
                       'chapters': ch_list,
                       'lessons': [lessons[k] for k in sorted(lessons)]}
    with open(OUT, 'w', encoding='utf-8') as fp:
        json.dump(result, fp, ensure_ascii=False, indent=1)
    for pid, d in result.items():
        missing_ch = [c['no'] for c in d['chapters'] if not c['title']]
        bad_titles = [l['title'] for l in d['lessons'] if not l['title'] or len(l['title']) < 2 or len(l['title']) > 46]
        missing_no = [n for n in range(1, 82) if n not in {l['no'] for l in d['lessons']}] if pid != 'p10e' else [n for n in range(1, 76) if n not in {l['no'] + (l['ch']-1)*5 for l in d['lessons']}]
        print(f'[{pid}] lessons={len(d["lessons"])} missing_no={missing_no[:12]} missing_ch={missing_ch} odd_titles={bad_titles[:5]}')
    print('\n--- chapter titles sample ---')
    for pid, d in result.items():
        print(pid, ' / '.join((c['title'] or '?') for c in d['chapters']))


if __name__ == '__main__':
    main()
