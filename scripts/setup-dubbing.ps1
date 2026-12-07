param(
    [string]$RuntimeDirectory = (Join-Path $env:APPDATA 'MediaFlow Studio AI/dubbing-runtime')
)

$ErrorActionPreference = 'Stop'
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$revision = '5e4b520355a5540b3516a5e219af4607fafde54b'
$root = Split-Path -Parent $PSScriptRoot
$runtime = [IO.Path]::GetFullPath($RuntimeDirectory)
$upstream = Join-Path $runtime 'upstream'
$ready = Join-Path $runtime "ready-$revision"
New-Item -ItemType Directory -Force -Path $runtime | Out-Null

function Check-Step([string]$Step) {
    if ($LASTEXITCODE -ne 0) { throw "$Step failed with exit code $LASTEXITCODE" }
}

if (!(Test-Path -LiteralPath $upstream)) {
    git clone --depth 1 --branch v0.28.1 --filter=blob:none --sparse https://github.com/codertapsu/multilingual-dubbed-video $upstream
    Check-Step 'Clone VideoDubber'
    git -C $upstream sparse-checkout set workers/translation-worker workers/tts-engine-neural
    Check-Step 'Select VideoDubber workers'
}
$head = git -C $upstream rev-parse HEAD
Check-Step 'Read VideoDubber revision'
if ($head -ne $revision) { throw "Unexpected VideoDubber revision: $head" }
if (git -C $upstream status --porcelain --untracked-files=no) { throw 'The VideoDubber checkout contains modified files.' }

$uvCommand = Get-Command uv -ErrorAction SilentlyContinue
if ($uvCommand) {
    $uv = $uvCommand.Source
} else {
    $bootstrap = Join-Path $runtime 'bootstrap'
    $uv = Join-Path $bootstrap 'bin/uv.exe'
    if (!(Test-Path -LiteralPath $uv)) {
        python -m pip install --disable-pip-version-check --target $bootstrap 'uv==0.13.12'
        Check-Step 'Install uv'
    }
}

$python = Join-Path $runtime 'Scripts/python.exe'
if (!(Test-Path -LiteralPath $python)) {
    # The source checkout already exists in the runtime folder.
    & $uv venv --allow-existing --python 3.12.16 $runtime
    Check-Step 'Create Python 3.12.16 environment'
}
& $python -c 'import sys; assert sys.version_info[:3] == (3,12,16)'
Check-Step 'Verify Python version'
& $uv pip install --python $python --no-deps -r (Join-Path $root 'workers/dubbing/requirements-win-x64.lock')
Check-Step 'Install pinned Python dependencies'
& $uv pip check --python $python
Check-Step 'Check Python dependencies'
& $python -I -X utf8 (Join-Path $root 'workers/dubbing/provision.py') $runtime
Check-Step 'Verify and prepare models'

$scratch = Join-Path $runtime 'self-test'
$fixture = Join-Path $root 'tests/fixtures/dubbing-smoke.en.srt'
$request = @{ runtime = $runtime; work = $scratch; subtitles = $fixture; language = 'en' } | ConvertTo-Json -Compress
$request | & $python -I -X utf8 (Join-Path $root 'workers/dubbing/worker.py')
Check-Step 'Run offline EN to VI dubbing smoke test'
New-Item -ItemType File -Force -Path $ready | Out-Null
Write-Output "VideoDubber ready: $runtime"
