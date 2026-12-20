"""Exercise the bundled server against a disposable profile and package native outputs."""
from pathlib import Path
import json, os, platform, shutil, subprocess, tempfile, time, urllib.request

release=Path('desktop/target/release').resolve()
system=platform.system()
exe='.exe' if system=='Windows' else ''
host=release/('desk-server'+exe)
with tempfile.TemporaryDirectory(prefix='Desk test ') as data:
    env={**os.environ,'DESK_HOME':data,'DESK_PORT':'18795'}
    subprocess.run([host,'--help'],env=env,check=True)
    p=subprocess.Popen([host,'--local'],env=env)
    try:
        for attempt in range(90):
            if p.poll() is not None: raise RuntimeError('Server stopped')
            try:
                with urllib.request.urlopen('http://127.0.0.1:18795/healthz',timeout=2) as r:
                    assert r.read()==b'ok'
                break
            except OSError:
                time.sleep(0.5)
        else: raise RuntimeError('Host startup timed out')
        assert Path(data,'campaign.sqlite').exists()
        assert b'Campaign desk' in urllib.request.urlopen('http://127.0.0.1:18795/').read()
    finally:
        p.terminate()
        p.wait(timeout=15)
        if system=='Windows': time.sleep(2)
# Require a real WebView to load both the host panel and the game application.
with tempfile.TemporaryDirectory(prefix="Desktop profile ") as profile:
    if system=='Windows':
        binary=release/'campaign-desk.exe'
    elif system=='Linux':
        binary=next((release/'bundle/appimage').glob('*.AppImage'))
    else:
        import plistlib
        contents=next((release/'bundle/macos').glob('*.app'))/'Contents'
        binary=contents/'MacOS'/plistlib.loads((contents/'Info.plist').read_bytes())['CFBundleExecutable']
    cmd=[str(binary)]
    if system=='Linux':
        cmd=['xvfb-run','-a',*cmd]
    result=subprocess.run(cmd,env={**os.environ,'DESK_HOME':profile,'DESK_SELF_TEST':'1',
        'WEBKIT_DISABLE_DMABUF_RENDERER':'1'},check=True,timeout=100)
    assert Path(profile,'desktop-ready').read_text()=='ready'
    assert Path(profile,'campaign.sqlite').exists()
    print('Native host and player WebView checks passed.')
prefix='CampaignDesk-1.0.0-'+system+'-'+platform.machine()
for kind in ['Desktop','Server']:
    target=Path('out')/kind
    target.mkdir(parents=True,exist_ok=True)
    shutil.copy2('desktop/README.md',target/'README.md')
    for note in next(p for p in Path('dist').glob('CampaignDesk-*') if p.is_dir()).joinpath('runtime').glob('*.txt'):
        shutil.copy2(note,target/note.name)
    if kind=='Server':
        shutil.copy2(host,target)
    elif system=='Windows':
        shutil.copy2(release/'campaign-desk.exe',target/'CampaignDesk.exe')
    elif system=='Linux':
        shutil.copy2(next((release/'bundle/appimage').glob('*.AppImage')),target/'CampaignDesk.AppImage')
    else:
        shutil.copytree(next((release/'bundle/macos').glob('*.app')),target/'Campaign Desk.app',symlinks=True)
    shutil.make_archive('out/'+prefix+'-'+kind,'zip' if exe else 'gztar',target)
