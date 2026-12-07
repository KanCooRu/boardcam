"""Rebuild the web client with ordinary classic scripts, preserving the classic-script scope."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT / 'dist' / 'client'
AUTHOR = ROOT / 'web'
# Scripts and stylesheets the page loads by address (<script src="./x.js">, <link href="./x.css">) are edited in
# web/client/. The build copies each one to dist/client/ under the same name, so pages, tools and the server see
# the same layout as before. Generated data under dist/client/assets/ (poses, films, views) stays where it is.
LOADED = AUTHOR / 'client'
# Match whole scripts/styles first so HTML-looking markup inside their source stays literal.
TAGS = re.compile(r'<script\b[^>]*>[\s\S]*?</script>|<style\b[^>]*>[\s\S]*?</style>|<link\b[^>]*>', re.I)
INCLUDE = re.compile(r'<!-- include ([\w./-]+) -->')
SRC = re.compile(r'<script src="(\./[^"]+)"></script>\Z')
SHEET = re.compile(r'<link rel="stylesheet" href="(\./[^"]+)">\Z')
HEAD = '</head>'
ROOT_CSS = re.compile(r'<style>([\s\S]*)</style>\Z')
STRICT = re.compile(r'^(?:\s+|//[^\n]*(?:\n|$)|/\*[\s\S]*?\*/)*(?:\x27use strict\x27|"use strict")\s*;')
DATA_DECLARATION = re.compile(r'\s*const\s+[A-Za-z_$][\w$]*\s*=\s*')
DATA_ASSIGNMENT = re.compile(r'\s*Object\.assign\([\w$]+,\s*')


def loaded_file(client, name):
    """A page-loaded script or stylesheet: web/client/ first, then generated files in dist/client/."""
    source = LOADED / name
    return source if source.is_file() else client / name


def loaded_copies():
    return {path.name: path.read_text(encoding='utf-8') for path in sorted(LOADED.iterdir()) if path.is_file()}


def source_page(author):
    def read(match):
        filename = (author / match[1]).resolve()
        if not filename.is_relative_to(author.resolve()):
            raise ValueError('Invalid source include ' + match[1])
        return filename.read_text(encoding='utf-8')
    return INCLUDE.sub(read, (author / 'index.html').read_text(encoding='utf-8'))


def data_script(code):
    """Only literal JSON declarations and static Object.assign tables can adopt strict mode."""
    code = re.sub(r'\A(?:\s+|//[^\n]*(?:\n|$)|/\*[\s\S]*?\*/)*', '', code)
    decoder = json.JSONDecoder()
    while code.strip():
        declaration = DATA_DECLARATION.match(code)
        assignment = DATA_ASSIGNMENT.match(code)
        if not declaration and not assignment:
            return False
        suffix = ');' if assignment else ';'
        try:
            _, end = decoder.raw_decode(code, (declaration or assignment).end())
        except ValueError:
            return False
        rest = code[end:].lstrip()
        if not rest.startswith(suffix):
            return False
        code = rest[len(suffix):]
    return True


def build(page, client):
    files = {}

    def emit(parts, ext):
        code = '\n'.join(parts) + '\n'
        key = hashlib.sha256(code.encode()).hexdigest()[:16]
        name = f'game-bundle-{key}.{ext}'
        files[name] = code
        if ext == 'css':
            return f'<link rel="stylesheet" href="./{name}">'
        return f'<script src="./{name}"></script>'

    def styles(section):
        parts, placeholders = [], []
        output = []

        def flush_styles():
            if not parts:
                return
            output[placeholders[0]] = emit(parts, 'css')
            parts.clear()
            placeholders.clear()

        last = 0
        for match in TAGS.finditer(section):
            output.append(section[last:match.start()])
            last = match.end()
            tag = match[0]
            inline, link = ROOT_CSS.fullmatch(tag), SHEET.fullmatch(tag)
            css = None
            if inline and '#gameBoot{' not in inline[1]:
                css, filename = inline[1], 'page'
            elif link:
                asset = Path(urlsplit(link[1]).path)
                # Relative url() tokens still resolve relative to the same directory.
                if len(asset.parts) == 1:
                    css, filename = loaded_file(client, asset).read_text(encoding='utf-8'), str(asset)
            if css is not None and not re.search(r'@(?:import|namespace|charset)\b', css, re.I):
                parts.append(f'/* {filename} */\n{css}')
                placeholders.append(len(output))
                output.append('')
                continue
            if tag.startswith('<style') or tag.startswith('<link'):
                flush_styles()
            output.append(tag)  # stamped later, with the scripts
        flush_styles()
        output.append(section[last:])
        return ''.join(output)

    head, body = page.split(HEAD, 1)
    page = styles(head) + HEAD + styles(body)
    result, group = [], []

    def stamped(tag):
        # A local script or stylesheet that stays outside the bundles is served with a one-hour cache lifetime.
        # Its address carries a hash of its content, so a changed file is never read from an old cache next
        # to a new page (a hand-written ?v= number is easy to forget).
        ref = SRC.fullmatch(tag) or SHEET.fullmatch(tag)
        if not ref:
            return tag
        asset = (client / urlsplit(ref[1]).path).resolve()
        # (A bundle made here already has its hash in its name.)
        if asset.name in files or not asset.is_relative_to(client.resolve()):
            return tag
        asset = loaded_file(client, asset.relative_to(client.resolve()))
        if not asset.is_file():
            return tag
        key = hashlib.sha256(asset.read_bytes()).hexdigest()[:12]
        return tag.replace(ref[1], './' + urlsplit(ref[1]).path[2:] + '?v=' + key)

    def flush():
        if len(group) == 1:
            result.append(stamped(group[0][0]))
        elif group:
            parts = ['"use strict";']
            for _, name, code in group:
                parts.extend([f'/* {name} */', code, ';'])
            result.append(emit(parts, 'js'))
        group.clear()

    last = 0
    for match in TAGS.finditer(page):
        gap = page[last:match.start()]
        if gap.strip():
            flush()
        result.append(gap)
        last = match.end()
        tag = match[0]
        src = SRC.fullmatch(tag)
        if src:
            name = urlsplit(src[1]).path
            code = loaded_file(client, name).read_text(encoding='utf-8')
            if ('document.currentScript' not in code and
                    (STRICT.match(code) or data_script(code)) and '/unity-battle/' not in name):
                group.append((tag, name, code))
                continue
        flush()
        result.append(stamped(tag))
    flush()
    result.append(page[last:])
    return ''.join(result), files


def write_atomic(path, value):
    tmp = path.with_name(path.name + '.new')
    tmp.write_bytes(value.encode('utf-8'))
    os.replace(tmp, path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--print-source', action='store_true', help='print the original logical scripts and style blocks')
    parser.add_argument('--check', action='store_true', help='verify committed production output')
    parser.add_argument('--source', type=Path, default=AUTHOR)
    parser.add_argument('--output', type=Path, default=CLIENT)
    parser.add_argument('--unpacked', action='store_true', help='emit an unbundled comparison index')
    args = parser.parse_args()
    if args.unpacked and args.output.resolve() == CLIENT:
        parser.error('--unpacked requires an output directory outside dist/client')
    global LOADED
    LOADED = args.source / 'client'
    source = source_page(args.source)
    if args.print_source:
        sys.stdout.buffer.write(source.encode())
        return
    index, files = (source, {}) if args.unpacked else build(source, CLIENT)
    files.update(loaded_copies())
    files['index.html'] = index
    if args.check:
        stale = [name for name, val in files.items() if not (args.output / name).exists() or
                 (args.output / name).read_text(encoding='utf-8') != val]
        if stale:
            raise SystemExit('Rebuild the web client: ' + ', '.join(stale))
    else:
        args.output.mkdir(parents=True, exist_ok=True)
        for name, val in files.items():  # switch the entry only after all hashed files exist
            write_atomic(args.output / name, val)
        for old in args.output.glob('game-bundle-*'):
            if re.fullmatch(r'game-bundle-[0-9a-f]{16}\.(?:css|js)', old.name) and old.name not in files:
                old.unlink()
    scripts = len(re.findall(r'<script src=', index))
    sheets = len(re.findall(r'<link rel="stylesheet"', index))
    print(f'{len(index.encode()):,} bytes HTML, {scripts} external scripts, {sheets} stylesheets')


if __name__ == '__main__':
    main()
