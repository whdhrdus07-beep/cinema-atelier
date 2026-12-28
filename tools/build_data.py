#!/usr/bin/env python3
"""_tmp/structure.json + _tmp/lessons_deep.json → data/cinema-index.js, data/deep/*.js
- 모든 17파트의 장·레슨 구조와 레슨 섹션 본문을 앱이 바로 읽는 JS 파일로 저장한다.
- 섹션 제목이 비어 있는 파트(P13~P15 등)는 레슨 81개 본문의 공통 접두사를 찾아 제목으로 승격한다.
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STRUCT = os.path.join(ROOT, '_tmp', 'structure.json')
DEEP = os.path.join(ROOT, '_tmp', 'lessons_deep.json')
DATA = os.path.join(ROOT, 'data')
DEEP_DIR = os.path.join(DATA, 'deep')

META = {
    'p01': {'icon': '🎞️', 'title': '영화 언어와 시각적 연출 문법', 'short': '쇼트·씬·시퀀스의 위계부터 프레이밍·시점·연속성·AI 검증까지 — 연출 의사결정의 기본 문법.', 'group': 'core'},
    'p02': {'icon': '🖼️', 'title': '샷 구성과 영화적 프레이밍', 'short': '샷 크기·화면 경계·깊이·시선·다인물 배치 — 같은 장면을 프레임 안에 고정하는 법.', 'group': 'core'},
    'p03': {'icon': '🎥', 'title': '카메라 무브먼트와 촬영 물리', 'short': '팬·틸트·돌리·트래킹·크레인 — 카메라 이동의 물리 경로와 서사적 동기.', 'group': 'core'},
    'p04': {'icon': '🔭', 'title': '렌즈와 원근', 'short': '초점거리·화각·센서·원근·심도 — 렌즈가 공간을 투영하는 방식.', 'group': 'core'},
    'p05': {'icon': '🚶', 'title': '블로킹과 스테이징', 'short': '배우의 동선·공간 좌표·다인물 블로킹과 커버리지 설계.', 'group': 'core'},
    'p06': {'icon': '🪑', 'title': '미장센', 'short': '공간·소품·색채·의상·조명으로 프레임 안 정보의 위계를 설계한다.', 'group': 'core'},
    'p07': {'icon': '💡', 'title': '영화적 조명', 'short': '조도와 노출·키·필·림·색온도·공간 조명 연속성·AI 조명 블루프린트.', 'group': 'core'},
    'p08': {'icon': '👁️', 'title': '시각적 스토리텔링', 'short': '대사 없이 보여주는 시각 서사 — 정보 공개 순서와 장면의 질문 설계.', 'group': 'core'},
    'p09': {'icon': '🎭', 'title': '연기 연출과 퍼포먼스', 'short': '목표·장애·행동 동사, 경청과 반응, 리액션 숏과 연기 연출.', 'group': 'core'},
    'p10': {'icon': '🧭', 'title': '연속성과 커버리지', 'short': '180도 축·시선·동작 매치·마스터 커버리지·소품 상태 연속성.', 'group': 'core'},
    'p11': {'icon': '✂️', 'title': '영화 편집과 몽타주', 'short': '몽타주 이론·매치컷·시간 생략·J/L 컷·편집 연속성.', 'group': 'core'},
    'p12': {'icon': '🎵', 'title': '리듬과 전환', 'short': '페이싱과 리듬, BPM·박자 정렬, 운동 기반 전환의 문법.', 'group': 'core'},
    'p13': {'icon': '🎬', 'title': '장르 영화 연출', 'short': '장르 문법과 관객의 정서 계약 — 스릴러·공포·액션·미스터리·코미디·판타지·드라마.', 'group': 'core'},
    'p14': {'icon': '🔊', 'title': '사운드 & 비주얼 디렉션', 'short': '다이에제틱/비다이에제틱·폴리·앰비언스·J/L 컷·사운드 브리지와 믹싱.', 'group': 'core'},
    'p15': {'icon': '🎞️', 'title': '롱테이크 안무', 'short': '리그·배우·카메라 블로킹·숨은 컷과 연결 테이크 — 한 호흡의 연출.', 'group': 'core'},
    'p16': {'icon': '🧩', 'title': 'AI 영화 제작 파이프라인', 'short': 'PART 01~15를 하나로 — 8개 승인 게이트 G0~G7, 실패 분류와 최소 수정.', 'group': 'core'},
    'p10e': {'icon': '💔', 'title': '영화적 감정 연출 (전문편)', 'short': '15개 연구장 × 5개 프로토콜(ED-xx-yy) — 관객의 정서를 설계하는 시공간·빛·소리·컷의 순서.', 'group': 'special'},
}

PROMPT_HINT = re.compile(r'프롬프트|PROMPT|복붙|재사용|AI 영상 구현|AI 영상 생성')


def common_prefix(texts, min_len=4, max_len=24):
    texts = [t for t in texts if t]
    if len(texts) < 5:
        return ''
    prefix = texts[0]
    for t in texts[1:]:
        n = 0
        lim = min(len(prefix), len(t), max_len)
        while n < lim and prefix[n] == t[n]:
            n += 1
        prefix = prefix[:n]
        if len(prefix) < min_len:
            return ''
    # 단어 경계에서 자른다: 모든 텍스트에서 prefix 뒤가 공백/구두점이어야 함
    while prefix and not all(len(t) > len(prefix) and t[len(prefix)] in ' \n·:—-' for t in texts):
        prefix = prefix[:-1]
        if len(prefix) < min_len:
            return ''
    return prefix.strip(' ·:-')


def main():
    st = json.load(open(STRUCT, encoding='utf-8'))
    deep_all = json.load(open(DEEP, encoding='utf-8'))
    os.makedirs(DEEP_DIR, exist_ok=True)

    order = ['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08', 'p09', 'p10', 'p11', 'p12', 'p13', 'p14', 'p15', 'p16', 'p10e']
    index = {'order': order, 'parts': {}}
    prompt_count = 0
    for pid in order:
        d = st[pid]
        m = META[pid]
        deep = deep_all[pid]
        lessons = []
        for les in d['lessons']:
            lkey = les.get('code') or str(les['no'])
            entry = {'no': les['no'], 'ch': les['ch'], 'title': les['title'], 'key': lkey}
            if les.get('code'):
                entry['code'] = les['code']
            lessons.append(entry)
        chs = []
        for c in d['chapters']:
            chs.append({'no': c['no'], 'title': c['title'], 'titleEn': c.get('titleEn', '')})
        index['parts'][pid] = {
            'id': pid, 'no': d['no'], 'slug': d['slug'], 'icon': m['icon'], 'title': m['title'],
            'titleEn': d['titleEn'], 'titleKo': d['titleKo'], 'short': m['short'], 'group': m['group'],
            'chapters': chs, 'lessons': lessons, 'deep': True,
            'lessonCount': len(lessons),
        }

        # 섹션 제목 공통 접두사 승격 + 정리
        sec_texts = {}
        for lkey, v in deep.items():
            for k, s in enumerate(v.get('sections', [])):
                if not s.get('heading'):
                    sec_texts.setdefault(k, []).append(s.get('text', ''))
        prefixes = {}
        for k, texts in sec_texts.items():
            p = common_prefix(texts)
            if p:
                prefixes[k] = p
        clean_deep = {}
        for lkey, v in deep.items():
            secs = []
            for k, s in enumerate(v.get('sections', [])):
                raw_lines = [re.sub(r'[ \t]+', ' ', ln).strip() for ln in s.get('text', '').split('\n')]
                text = '\n'.join([ln for ln in raw_lines if ln])
                heading = re.sub(r'\s+', ' ', s.get('heading', '')).strip()
                if not heading and k in prefixes and text.startswith(prefixes[k]):
                    heading = prefixes[k]
                    text = text[len(prefixes[k]):].lstrip(' ·:—-')
                secs.append({'n': s['n'], 'h': heading, 't': text})
                if PROMPT_HINT.search(heading) or PROMPT_HINT.search(text[:40]):
                    pass
            v2 = {'s': secs}
            if v.get('intro'):
                v2['i'] = re.sub(r'\s+', ' ', v['intro']).strip()
            clean_deep[lkey] = v2
        # 프롬프트 섹션 있는 레슨 수
        for lkey, v in clean_deep.items():
            if any(PROMPT_HINT.search(s['h']) or PROMPT_HINT.search(s['t'][:60]) for s in v['s']):
                prompt_count += 1
        js = 'window.CINEMA_DEEP=window.CINEMA_DEEP||{};window.CINEMA_DEEP[%s]=%s;\n' % (
            json.dumps(pid), json.dumps(clean_deep, ensure_ascii=False, separators=(',', ':')))
        with open(os.path.join(DEEP_DIR, pid + '.js'), 'w', encoding='utf-8') as fp:
            fp.write(js)
        print(pid, 'lessons', len(lessons), 'deep', len(clean_deep), 'prefixes', {k: v[:18] for k, v in prefixes.items()})

    js = 'window.CINEMA_INDEX=%s;\n' % json.dumps(index, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(DATA, 'cinema-index.js'), 'w', encoding='utf-8') as fp:
        fp.write(js)
    print('prompt-bearing lessons:', prompt_count)
    print('index size:', len(js.encode()))


if __name__ == '__main__':
    main()
