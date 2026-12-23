# 🏠 NAS 앱 폴더 → 이 PC 사본 (2026-12-23). NAS 는 읽기만 한다. 회사(또는 VPN)에서 나가기 전에 한 번 돌린다.
#   pwsh -File tools/nas-mirror.ps1            (사본 자리는 nas_offline.json 의 mirror)
$ErrorActionPreference = 'Stop'
$base = Split-Path $PSScriptRoot -Parent
$doc  = (Get-Content (Join-Path $base 'docstore_config.json') -Raw -Encoding utf8 | ConvertFrom-Json).root
$dst  = (Get-Content (Join-Path $base 'nas_offline.json') -Raw -Encoding utf8 | ConvertFrom-Json).mirror
if (-not $doc -or -not $dst) { Write-Output '설정이 없습니다(docstore_config.json · nas_offline.json)'; exit 1 }
$src = Split-Path $doc -Parent
if (-not (Test-Path $src)) { Write-Output 'NAS 에 닿지 않습니다 — 사본은 그대로 둡니다.'; exit 1 }
$t = Get-Date
# /MIR 은 쓰지 않는다: NAS 에서 지워진 것도 사본엔 남긴다(집에서 만든 파일이 사라지지 않게)
robocopy $src $dst /E /COPY:DAT /DCOPY:DAT /FFT /MT:16 /R:1 /W:1 /XD '.ganttput-*' '#recycle' '@eaDir' /NFL /NDL /NP /NC /NJH
$rc = $LASTEXITCODE
if ($rc -ge 8) { Write-Output "일부를 복사하지 못했습니다(robocopy $rc)"; exit $rc }
$side = $dst + '_변경분'
New-Item -ItemType Directory -Force $side | Out-Null
$t.ToString('yyyy-MM-dd HH:mm') | Set-Content (Join-Path $side 'mirror_at.txt') -Encoding utf8
Write-Output ("사본 완료 — {0:N0}초" -f ((Get-Date) - $t).TotalSeconds)
exit 0
