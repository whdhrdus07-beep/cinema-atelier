#!/usr/bin/env python3
"""CINEMATIC FILM DIRECTION PDF 17개에서 페이지별 줄을 공백 복원해 뽑는 스크립트.
PDF의 한글 제목은 자간이 다른 폰트로 그려져 get_text()에서 공백이 사라진다.
rawdict의 글자 bbox 사이 간격을 보고 공백을 되살린다.
"""
import json
import os
import glob
import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF_DIR = os.path.join(ROOT, 'pdfs')
OUT_DIR = os.path.join(ROOT, '_tmp', 'lines')


def line_text(line):
    chars = []
    for s in line['spans']:
        for c in s.get('chars', []):
            chars.append((c['bbox'][0], c['bbox'][2], c['bbox'][1], c['bbox'][3], c['c']))
    if not chars:
        return ''
    # 줄 안에서 높이(y)가 다른 조각(위첨자 등)은 무시하고 x 순으로 정렬
    chars.sort(key=lambda t: (t[0], t[1]))
    out = []
    prev_end = None
    prev_space = True
    for x0, x1, y0, y1, c in chars:
        if c.isspace():
            if out and out[-1] != ' ':
                out.append(' ')
            prev_end = x1
            prev_space = True
            continue
        if prev_end is not None and not prev_space and x0 - prev_end > 0.25:
            out.append(' ')
        out.append(c)
        prev_end = x1
        prev_space = False
    return ''.join(out).strip()


def extract(pdf_path):
    doc = pymupdf.open(pdf_path)
    pages = []
    for page in doc:
        dd = page.get_text('rawdict')
        lines = []
        for b in dd['blocks']:
            if b.get('type') != 0:
                continue
            for l in b.get('lines', []):
                t = line_text(l)
                if t:
                    lines.append(t)
        pages.append(lines)
    return pages


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for f in sorted(glob.glob(os.path.join(PDF_DIR, '*.pdf'))):
        name = os.path.splitext(os.path.basename(f))[0]
        out = os.path.join(OUT_DIR, name + '.json')
        if os.path.exists(out):
            continue
        pages = extract(f)
        with open(out, 'w', encoding='utf-8') as fp:
            json.dump(pages, fp, ensure_ascii=False)
        print(f'{name}: {len(pages)} pages')


if __name__ == '__main__':
    main()
