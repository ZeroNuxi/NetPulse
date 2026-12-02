# Paths are resolved from this script's own location so the package builds
# from any checkout or folder name, not only the original author's desktop.
$releaseDir = $PSScriptRoot
$src = Split-Path -Parent $releaseDir
$out = Join-Path $releaseDir 'NetPulse.zip'

if (-not (Test-Path $releaseDir)) { New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null }
if (Test-Path $out) { Remove-Item $out -Force }

Add-Type -Assembly 'System.IO.Compression.FileSystem'
$zip = [System.IO.Compression.ZipFile]::Open($out, 'Create')

$excludeDirs  = @('.git', 'release', 'node_modules', 'tests', '.freebuff', '.github')
$excludeFiles = @('verify_netpulse.js', 'package.json', 'package-lock.json', '.gitignore', 'CHANGELOG.md')

Get-ChildItem -Path $src -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($src.Length + 1)

    # Skip if inside an excluded directory
    $skipDir = $false
    foreach ($ex in $excludeDirs) {
        if ($rel -like "$ex\*" -or $rel -like "$ex/*") {
            $skipDir = $true
            break
        }
    }
    if ($skipDir) { return }

    # Skip excluded top-level files
    if ($excludeFiles -contains $_.Name) { return }

    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, $_.FullName, $rel, 'Optimal'
    ) | Out-Null

    Write-Host "  + $rel"
}

$zip.Dispose()
Write-Host "`nDone: $out"
