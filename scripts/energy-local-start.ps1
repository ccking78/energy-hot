param([switch]$WithoutUpdates)
& (Join-Path $PSScriptRoot 'energy-local-control.ps1') -Action Start -WithoutUpdates:$WithoutUpdates
