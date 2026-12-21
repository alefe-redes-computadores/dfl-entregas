#!/usr/bin/env python3
"""Gate fail-closed de configuração para candidatas operacionais do APK DFL Entregas.

Regra: qualquer build fora de main/master deve incorporar exatamente o perfil em
config/apk-operational-profile.json (Epoch1, FIN01 e origem de produção). Builds
de main/master seguem as variáveis do repositório e não passam por este gate.

Comandos:
  prepare               valida o ambiente antes do build e grava public/dfl-build-profile.json
  verify-out <dir>      confere o export estático (perfil gravado e marcadores compilados)
  verify-apk <arquivo>  confere o APK final (perfil gravado no pacote e marcadores nos bundles)
"""
import json, os, pathlib, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
PROFILE = json.loads((ROOT / 'config' / 'apk-operational-profile.json').read_text(encoding='utf-8'))
MARKERS = PROFILE['markers']
PROFILE_NAME = 'dfl-build-profile.json'


def is_candidate():
    ref = os.environ.get('GITHUB_REF', '')
    return ref not in ('refs/heads/main', 'refs/heads/master')


def effective_from_env():
    return {
        'financial_epoch1': os.environ.get('NEXT_PUBLIC_DFL_FINANCIAL_EPOCH1', ''),
        'site_cash_pix_v1': os.environ.get('NEXT_PUBLIC_DFL_SITE_CASH_PIX_V1_ENABLED', ''),
        'server_origin': os.environ.get('NEXT_PUBLIC_DFL_SERVER_ORIGIN', ''),
    }


def expected():
    return {k: PROFILE[k] for k in ('financial_epoch1', 'site_cash_pix_v1', 'server_origin')}


def diff(actual, want):
    return [f"{k}: esperado {want[k]!r}, obtido {actual.get(k)!r}" for k in want if actual.get(k) != want[k]]


def fail(msg):
    print(f"GATE OPERACIONAL FALHOU: {msg}", file=sys.stderr)
    sys.exit(1)


def scan_bundles(chunks):
    """chunks: iterable de (nome, bytes). Retorna quais marcadores existem."""
    found = {'epoch1_present': False, 'fin01_on_present': False, 'fin01_off_absent_violation': False}
    for _, data in chunks:
        text = data.decode('utf-8', errors='ignore')
        if MARKERS['epoch1_present'] in text:
            found['epoch1_present'] = True
        if MARKERS['fin01_on_present'] in text:
            found['fin01_on_present'] = True
        if MARKERS['fin01_off_absent'] in text:
            found['fin01_off_absent_violation'] = True
    return found


def check_markers(found, want):
    problems = []
    epoch_on = want['financial_epoch1'] == 'true'
    fin_on = want['site_cash_pix_v1'] == 'true'
    if found['epoch1_present'] != epoch_on:
        problems.append(f"marcador Epoch1 presente={found['epoch1_present']}, esperado={epoch_on}")
    if fin_on and not found['fin01_on_present']:
        problems.append('marcador FIN01 ligado ausente no bundle')
    if not fin_on and (found['fin01_on_present'] or found['fin01_off_absent_violation']):
        problems.append('marcador FIN01 ligado presente em build com FIN01 desligado')
    return problems


def cmd_prepare():
    want = expected()
    if is_candidate():
        problems = diff(effective_from_env(), want)
        if problems:
            fail('ambiente da candidata incompatível com a produção: ' + '; '.join(problems))
        print('Gate pré-build: ambiente da candidata igual ao perfil operacional.')
    else:
        print('Gate pré-build: build de main/master, perfil do repositório não aplicado.')
        return
    target = ROOT / 'public' / PROFILE_NAME
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({**want, 'built_from': os.environ.get('GITHUB_SHA', '')}, indent=2) + '\n', encoding='utf-8')
    print(f'Perfil gravado em {target.relative_to(ROOT)}')


def cmd_verify_out(out_dir):
    out = pathlib.Path(out_dir)
    if is_candidate():
        profile = json.loads((out / PROFILE_NAME).read_text(encoding='utf-8'))
        problems = diff(profile, expected())
        if problems:
            fail('perfil gravado no export incompatível: ' + '; '.join(problems))
        chunks = ((str(p), p.read_bytes()) for p in out.rglob('*.js'))
        problems = check_markers(scan_bundles(chunks), expected())
        if problems:
            fail('bundles do export incompatíveis: ' + '; '.join(problems))
    print('Gate export: perfil e marcadores conferidos.')


def cmd_verify_apk(apk):
    if not is_candidate():
        print('Gate APK: build de main/master, perfil do repositório não aplicado.')
        return
    with zipfile.ZipFile(apk) as z:
        names = z.namelist()
        profile_entry = 'assets/public/' + PROFILE_NAME
        if profile_entry not in names:
            fail('APK sem perfil operacional embutido')
        profile = json.loads(z.read(profile_entry).decode('utf-8'))
        problems = diff(profile, expected())
        if problems:
            fail('perfil embutido no APK incompatível: ' + '; '.join(problems))
        chunks = ((n, z.read(n)) for n in names if n.startswith('assets/public/') and n.endswith('.js'))
        problems = check_markers(scan_bundles(chunks), expected())
        if problems:
            fail('bundles do APK incompatíveis: ' + '; '.join(problems))
    print('Gate APK: perfil embutido e marcadores conferidos no artefato final.')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        fail('uso: prepare | verify-out <dir> | verify-apk <arquivo>')
    cmd = sys.argv[1]
    if cmd == 'prepare':
        cmd_prepare()
    elif cmd == 'verify-out':
        cmd_verify_out(sys.argv[2])
    elif cmd == 'verify-apk':
        cmd_verify_apk(sys.argv[2])
    else:
        fail(f'comando desconhecido: {cmd}')
