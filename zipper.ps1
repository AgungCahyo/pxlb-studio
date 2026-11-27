param(
    [string]$RepoPath = (Get-Location).Path
)

$RepoPath = (Resolve-Path $RepoPath).Path
$RepoName = Split-Path $RepoPath -Leaf
$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"

$OutputFile = Join-Path `
    (Split-Path $RepoPath -Parent) `
    "$RepoName-$Timestamp.zip"

$ExcludeDirs = @(
    ".git",
    "node_modules",
    ".next",
    ".turbo",
    ".vercel",
    "dist",
    "build",
    "coverage",
    ".cache",
    ".dart_tool",
    ".flutter-plugins",
    "Pods",
    "DerivedData"
)

$ExcludeFiles = @(
    ".DS_Store",
    "Thumbs.db",
    "*.log",
    "*.tmp"
)

Write-Host "Compressing repository: $RepoName" -ForegroundColor Cyan

$Files = Get-ChildItem -Path $RepoPath -Recurse -File -Force |
    Where-Object {
        $RelativePath = $_.FullName.Substring($RepoPath.Length + 1)
        $Parts = $RelativePath -split '[\\/]'

        $ExcludedDirectory = $false

        foreach ($Part in $Parts) {
            if ($ExcludeDirs -contains $Part) {
                $ExcludedDirectory = $true
                break
            }
        }

        $ExcludedFile = $false

        foreach ($Pattern in $ExcludeFiles) {
            if ($_.Name -like $Pattern) {
                $ExcludedFile = $true
                break
            }
        }

        -not $ExcludedDirectory -and -not $ExcludedFile
    }

$Files | ForEach-Object {
    $RelativePath = $_.FullName.Substring($RepoPath.Length + 1)
    $_ | Add-Member -NotePropertyName ArchivePath `
        -NotePropertyValue "$RepoName/$RelativePath" -Force
}

if ($Files.Count -eq 0) {
    Write-Host "No files found." -ForegroundColor Yellow
    exit
}

Compress-Archive `
    -Path ($Files | ForEach-Object {
        $_.FullName
    }) `
    -DestinationPath $OutputFile `
    -CompressionLevel Optimal `
    -Force

Write-Host ""
Write-Host "Compression completed!" -ForegroundColor Green
Write-Host "Output: $OutputFile"
Write-Host "Files: $($Files.Count)"
Write-Host "Size: $([math]::Round((Get-Item $OutputFile).Length / 1MB, 2)) MB"