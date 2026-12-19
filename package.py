"""Build one native portable archive on the matching GitHub Actions runner."""
import hashlib
import json
import os
import shutil
import subprocess
import tarfile
import urllib.request
from io import BytesIO
from pathlib import Path

def download(url):
    headers = {'User-Agent': 'Campaign-Desk-packager'}
    if url.startswith('https://api.github.com/') and os.getenv('GH_TOKEN'):
        headers['Authorization'] = 'Bearer ' + os.environ['GH_TOKEN']
    with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=90) as r:
        return r.read()

node = Path(shutil.which('node')).resolve()
platform, arch, version = subprocess.check_output([node,'-p',
    "[process.platform,process.arch,process.version].join(' ')"],text=True).strip().split()
system = {'darwin':'macOS','win32':'Windows','linux':'Linux'}[platform]
name = 'CampaignDesk-'+json.loads(Path('version.json').read_text())['version']+'-'+system+'-'+arch
folder = Path('dist')/name
runtime = folder/'runtime'
runtime.mkdir(parents=True)
for filename in ('Start.sh','Start.cmd','Start.command','README.md','field-key.svg','sector.png','version.json',
                 'launcher.html','index.html','air.mjs','archive.mjs','board.mjs','combat.mjs',
                 'command.mjs','discord.mjs','hosting.mjs','launcher.mjs','ledger.mjs','logistics.mjs',
                 'online.mjs','server.mjs','start.mjs','symbols.mjs','terrain.mjs','theater.mjs','scenarios.mjs','studio.mjs'):
    shutil.copyfile(filename,folder/filename)
for filename in ('Start.sh','Start.command'):
    (folder/filename).chmod(0o755)
shutil.copy2(node,runtime/node.name)
license_file = next((p/'LICENSE' for p in (node.parent,node.parent.parent) if (p/'LICENSE').is_file()),None)
license_text = license_file.read_bytes() if license_file else download(f'https://raw.githubusercontent.com/nodejs/node/{version}/LICENSE')
assert b'Node.js' in license_text
(runtime/'NODE-LICENSE.txt').write_bytes(license_text)
release=json.loads(download('https://api.github.com/repos/cloudflare/cloudflared/releases/latest'))
suffix={'darwin':'.tgz','linux':'','win32':'.exe'}[platform]
asset_name='cloudflared-'+{'win32':'windows'}.get(platform,platform)+'-'+{'x64':'amd64','arm64':'arm64'}[arch]+suffix
asset=next(a for a in release['assets'] if a['name']==asset_name)
data=download(asset['browser_download_url'])
if 'sha256:'+hashlib.sha256(data).hexdigest()!=asset['digest']:
    raise ValueError('Tunnel helper checksum mismatch')
if suffix=='.tgz':
    with tarfile.open(fileobj=BytesIO(data),mode='r:gz') as tf:
        data=tf.extractfile(next(m for m in tf if m.isfile() and Path(m.name).name=='cloudflared')).read()
helper=runtime/('cloudflared.exe' if platform=='win32' else 'cloudflared')
helper.write_bytes(data)
helper.chmod(0o755)
tag=release['tag_name']
(runtime/'CLOUDFLARED-LICENSE.txt').write_bytes(download(f'https://raw.githubusercontent.com/cloudflare/cloudflared/{tag}/LICENSE'))
(runtime/'versions.txt').write_text(f'Node.js {version}\ncloudflared {tag}\n{asset["digest"]}\n')
subprocess.run([helper,'--version'],check=True)
subprocess.run([runtime/node.name,'launcher.test.mjs',str(folder.resolve())],check=True,timeout=45)
archive=shutil.make_archive(str(folder),'zip' if platform=='win32' else 'gztar','dist',name)
print(Path(archive).name,hashlib.sha256(Path(archive).read_bytes()).hexdigest())
with open(os.environ['GITHUB_OUTPUT'],'a') as out:
    print('archive='+archive,file=out)
    print('name='+name,file=out)
