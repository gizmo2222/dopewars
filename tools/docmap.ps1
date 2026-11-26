<#
.SYNOPSIS
  Refreshes the line ranges in the CLAUDE.md doc map from dopewars.html and candywars.html.
.DESCRIPTION
  Runs tools\docmap.js. Each doc map row starts at its first key symbol (function, const/let or #id,
  backed up to a section comment just above it) and ends where the next row starts. Exits 1 and
  writes nothing if a row's symbol is no longer in a file.
.PARAMETER Root
  Repo folder holding CLAUDE.md and the two game files. Default: the folder above tools.
.PARAMETER WhatIf
  Report how many rows would change without writing CLAUDE.md.
.EXAMPLE
  powershell -File tools\docmap.ps1 -WhatIf
#>
param(
  [string]$Root = (Split-Path $PSScriptRoot -Parent),
  [switch]$WhatIf
)
$ErrorActionPreference = 'Stop'
$nodeArgs = @((Join-Path $PSScriptRoot 'docmap.js'), '--root', $Root)
if ($WhatIf) { $nodeArgs += '--dry-run' }
& node @nodeArgs
exit $LASTEXITCODE
