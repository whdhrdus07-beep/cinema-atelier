#!/usr/bin/env python3
"""레슨 페이지 본문을 섹션(01·02… 또는 이름 라벨)으로 나눠 `_tmp/lessons_deep.json`에 저장."""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINES_DIR = os.path.join(ROOT, '_tmp', 'lines')
STRUCT = os.path.join(ROOT, '_tmp', 'structure.json')
OUT = os.path.join(ROOT, '_tmp', 'lessons_deep.json')

FILE_BY_PID = {
    'p01': 'PART01_FILM_LANGUAGE', 'p02': 'PART02_SHOT_COMPOSITION', 'p03': 'PART03_CAMERA_MOVEMENT',
    'p04': 'PART04_LENS_PERSPECTIVE', 'p05': 'PART05_BLOCKING_STAGING', 'p06': 'PART06_MISE_EN_SCENE',
    'p07': 'PART07_CINEMATIC_LIGHTING', 'p08': 'PART08_VISUAL_STORYTELLING', 'p09': 'PART09_ACTING_DIRECTION',
    'p10': 'PART10_CONTINUITY_COVERAGE', 'p10e': 'PART10_EMOTIONAL_DIRECTION', 'p11': 'PART11_FILM_EDITING_MONTAGE',
    'p12': 'PART12_RHYTHM_TRANSITION', 'p13': 'PART13_GENRE_DIRECTION', 'p14': 'PART14_SOUND_VISUAL_DIRECTION',
    'p15': 'PART15_LONG_TAKE_CHOREOGRAPHY', 'p16': 'PART16_AI_PRODUCTION_PIPELINE',
}

BARE_STYLE = {'p01', 'p02', 'p03'}

P08_LABELS = ['CORE PRINCIPLE', 'ORIGINAL FILM LAB SCENE', 'BLOCKING & PHYSICAL EVIDENCE',
              'SHOT ORDER & EDITORIAL LOGIC', 'DIRECTOR’S DECISION', 'AI VIDEO PROMPT', 'FAILURE ANALYSIS']
P16_LABELS = ['연구 과제', '독립 실험 장면', '연출·기술 계약', '복사·수정 가능한 실행 프롬프트',
              '실패 가설과 최소 수정', 'A/B 비교 및 승인 질문']


def is_label_line(t):
    if not t:
        return False
    if len(t) > 26:
        return False
    if t.endswith(('.', ':', '!', '?')):
        return False
    if t.startswith(('•', '-', '*', '□')):
        return False
    return True


def body_start_index(lines, header_idx, pid, num):
    """헤더(＋레슨번호＋제목 줄들) 다음, 첫 섹션 마커 위치를 찾는다."""
    cands = []
    for i in range(header_idx + 1, min(len(lines), header_idx + 12)):
        t = lines[i].strip()
        if not t:
            continue
        if pid == 'p08' and any(lb in t for lb in P08_LABELS):
            return i
        if pid == 'p16' and t.startswith('연구 과제'):
            return i
        if pid == 'p10e':
            if re.match(r'^0?1\.\s*', t):
                return i
            continue
        # 일반 부품: 점이 붙은 '01.'는 레슨 제목 줄이므로 제외
        if re.match(r'^01\.', t):
            continue
        if re.match(r'^01(\s+\S.*)?$', t):
            cands.append(i)
    if cands:
        return cands[-1]
    return header_idx + 3


def parse_numbered(lines, start, pid):
    sections = []
    cur = None
    expected = 1
    for raw in lines[start:]:
        t = raw.strip()
        if not t:
            continue
        if pid == 'p10e':
            m = re.match(r'^0(\d)\.\s*(.*)$', t)
        else:
            if re.match(r'^0?\d{1,2}\.', t):
                m = None
            else:
                m = re.match(r'^0(\d)(?:\s+(.*))?$', t)
        if m and int(m.group(1)) == expected and expected <= 9:
            rest = (m.group(2) or '').strip()
            # '01. ...' 소수점·페이지 번호 오인 방지: rest가 비었거나 라벨처럼
            cur = {'n': f'{expected:02d}', 'heading': '', 'lines': []}
            sections.append(cur)
            expected += 1
            if rest:
                # 짧으면 라벨, 길면 본문 시작
                if ('/' in rest and len(rest) <= 44) or (rest.isascii() and rest.upper() == rest) or len(rest) <= 20:
                    cur['heading'] = rest
                else:
                    cur['lines'].append(rest)
            continue
        if cur is not None:
            cur['lines'].append(t)
    # bare style: heading 비어 있으면 lines 앞쪽에서 라벨 줄 추출
    if pid in BARE_STYLE:
        for sec in sections:
            lab = []
            while sec['lines'] and len(lab) < 2 and is_label_line(sec['lines'][0]):
                lab.append(sec['lines'].pop(0))
            sec['heading'] = ' '.join(lab).replace(' · ', ' · ').strip()
    for sec in sections:
        text = ''
        for ln in sec['lines']:
            if ln.startswith('• '):
                text += ('\n' if text else '') + ln
            elif re.match(r'^[1-9]$', ln):
                text += ('\n' if text else '') + ln + '. '
            elif re.match(r'^[A-Z][A-Z0-9 /&\-_]{1,26}:', ln) or re.match(r'^[0-9]{1,2}[–-][0-9]{1,2}\s?초', ln):
                text += ('\n' if text else '') + ln
            else:
                if text and not text.endswith((' ', '\n')):
                    text += ' ' + ln
                else:
                    text += ln
        text = re.sub(r'[ \t]+', ' ', text).strip()
        sec['text'] = text
        sec.pop('lines', None)
    return brown(sections)


def brown(sections):
    out = []
    for s in sections:
        h = s.get('heading', '').strip()
        h = re.sub(r'\s+', ' ', h)
        out.append({'n': s['n'], 'heading': h, 'text': s.get('text', '').strip()})
    return out


def parse_keyword(lines, start, labels, first_prefix):
    body = ' '.join(lines[start:])
    body = re.sub(r'\s+', ' ', body).strip()
    idxs = []
    for lb in labels:
        p = body.find(lb)
        if p >= 0:
            idxs.append((p, lb))
    idxs.sort()
    # first_prefix(연구 과제)가 본문 맨 앞에 붙어 있는 경우 포함
    if not idxs or idxs[0][0] > 0:
        # 첫 라벨 앞 내용이 있으면 버리지 않고 첫 섹션으로
        pass
    sections = []
    for k, (p, lb) in enumerate(idxs):
        end = idxs[k + 1][0] if k + 1 < len(idxs) else len(body)
        seg = body[p + len(lb):end].strip(' /·→-')
        seg = re.sub(r'\s•\s', '\n• ', seg)
        if seg.startswith('• '):
            pass
        sections.append({'n': f'{k + 1:02d}', 'heading': lb, 'text': seg.strip()})
    return sections


def main():
    st = json.load(open(STRUCT, encoding='utf-8'))
    out = {}
    report = []
    for pid, d in st.items():
        pages = json.load(open(os.path.join(LINES_DIR, FILE_BY_PID[pid] + '.json'), encoding='utf-8'))
        deep = {}
        for les in d['lessons']:
            lkey = les.get('code') or str(les['no'])
            pg = pages[les['page'] - 1]
            # 헤더 줄 찾기
            hidx = None
            for k in range(min(8, len(pg))):
                if pid == 'p10e':
                    if re.match(r'^ED-\d{2}-\d{2}\b', pg[k].strip()):
                        hidx = k; break
                elif re.search(r'\bLESSON\s+\d', pg[k]):
                    hidx = k; break
            if hidx is None:
                deep[lkey] = {'sections': []}
                continue
            start = body_start_index(pg, hidx, pid, les['no'])
            if pid == 'p08':
                secs = parse_keyword(pg, start, P08_LABELS, 'CORE PRINCIPLE')
            elif pid == 'p16':
                secs = parse_keyword(pg, start, P16_LABELS, '연구 과제')
            else:
                secs = parse_numbered(pg, start, pid)
                if pid == 'p10e':
                    # 제목 다음, 첫 섹션(01.) 앞의 요약문을 도입부로 보관
                    intro = [pg[k] for k in range(hidx + 2, start) if k < len(pg)]
                    if intro:
                        deep.setdefault(lkey, {})['intro'] = ' '.join(intro).strip()
            deep.setdefault(lkey, {})['sections'] = secs
        out[pid] = deep
        counts = {}
        for no, v in deep.items():
            counts[len(v.get('sections', []))] = counts.get(len(v.get('sections', [])), 0) + 1
        report.append((pid, dict(sorted(counts.items()))))
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
    for r in report:
        print(r)
    # 샘플
    for pid, no in [('p01', '1'), ('p02', '1'), ('p04', '1'), ('p08', '1'), ('p10', '1'), ('p10e', 'ED-01-01'), ('p16', '1'), ('p14', '1'), ('p13', '1')]:
        v = out[pid][no]
        print('=====', pid, no, 'intro=', v.get('intro', '')[:80])
        for s in v['sections'][:4]:
            print('  ', s['n'], '|', s['heading'][:60], '|', s['text'][:80])


if __name__ == '__main__':
    main()
