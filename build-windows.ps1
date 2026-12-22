$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler)) { throw 'Windows .NET Framework C# compiler not found.' }
& $compiler /nologo /target:exe "/out:$PSScriptRoot\app\desktop-host.exe" "$PSScriptRoot\app\DesktopWatch.cs"
if ($LASTEXITCODE -ne 0) { throw 'Desktop helper compilation failed.' }
& $compiler /nologo /target:winexe "/out:$PSScriptRoot\dairy-launcher.exe" "$PSScriptRoot\Launcher.cs"
if ($LASTEXITCODE -ne 0) { throw 'Launcher compilation failed.' }
Write-Output 'Windows desktop helper and launcher built. Run npm start or dairy-launcher.exe.'
