<#
.SYNOPSIS
  Sets the CSP script-src hash in dopewars.html and candywars.html to the sha256 of each file's inline script.
.DESCRIPTION
  Runs tools\csphash.js. The CSP <meta> allows only the one inline <script>, by its hash, so any edit
  to the script needs a new hash. The text is hashed with CRLF normalised to LF, as the browser does.
  tools\docmap.js runs this too, so "node tools\docmap.js" after an edit keeps the hash current.
.PARAMETER Root
  Repo folder holding the two game files. Default: the folder above tools.
.PARAMETER Check
  Write nothing; exit 1 if either file's hash is stale.
.PARAMETER WhatIf
  Report which files would change without writing them.
.EXAMPLE
  powershell -File tools\csphash.ps1 -Check
#>
param(
  [string]$Root = (Split-Path $PSScriptRoot -Parent),
  [switch]$Check,
  [switch]$WhatIf
)
$ErrorActionPreference = 'Stop'
$nodeArgs = @((Join-Path $PSScriptRoot 'csphash.js'), '--root', $Root)
if ($Check) { $nodeArgs += '--check' }
if ($WhatIf) { $nodeArgs += '--dry-run' }
& node @nodeArgs
exit $LASTEXITCODE
