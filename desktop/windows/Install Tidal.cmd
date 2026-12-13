@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Tidal - Desktop shortcut
set "TIDAL_SOURCE=%~dp0"
echo Installing Tidal for your Windows account...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "try {" ^
  "  $source = $env:TIDAL_SOURCE;" ^
  "  $desktop = [Environment]::GetFolderPath('DesktopDirectory');" ^
  "  $local = [Environment]::GetFolderPath('LocalApplicationData');" ^
  "  if (!$desktop -or !$local) { throw 'Windows could not find your Desktop or local app folder.' };" ^
  "  $folder = Join-Path $local 'Tidal - The Five Isles';" ^
  "  $link = Join-Path $desktop 'Tidal.lnk';" ^
  "  $game = Join-Path $folder 'Tidal.html';" ^
  "  $icon = Join-Path $folder 'Tidal.ico';" ^
  "  foreach ($name in 'Tidal.html','Tidal.ico') {" ^
  "    if (![IO.File]::Exists((Join-Path $source $name))) { throw 'Extract the whole ZIP first. Keep Tidal.html and Tidal.ico beside this installer.' };" ^
  "  };" ^
  "  if ((Test-Path -LiteralPath $link) -or (Test-Path -LiteralPath $folder)) {" ^
  "    throw 'A Tidal shortcut or game folder already exists. Nothing was replaced. See Read me.txt for updates.'" ^
  "  };" ^
  "  $shell = New-Object -ComObject WScript.Shell;" ^
  "  $shortcut = $shell.CreateShortcut($link);" ^
  "  $browser = $null;" ^
  "  foreach ($root in @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $local)) {" ^
  "    if (!$root) { continue };" ^
  "    foreach ($exe in 'Microsoft\Edge\Application\msedge.exe','Google\Chrome\Application\chrome.exe') {" ^
  "      $candidate = Join-Path $root $exe;" ^
  "      if ([IO.File]::Exists($candidate)) { $browser = $candidate; break };" ^
  "    };" ^
  "    if ($browser) { break };" ^
  "  };" ^
  "  [void][IO.Directory]::CreateDirectory($folder);" ^
  "  [IO.File]::Copy((Join-Path $source 'Tidal.html'), $game, $false);" ^
  "  [IO.File]::Copy((Join-Path $source 'Tidal.ico'), $icon, $false);" ^
  "  if ($browser) {" ^
  "    $shortcut.TargetPath = $browser;" ^
  "    $shortcut.Arguments = '--app=' + ([Uri]::new($game)).AbsoluteUri;" ^
  "  } else { $shortcut.TargetPath = $game };" ^
  "  $shortcut.IconLocation = $icon + ',0';" ^
  "  $shortcut.WorkingDirectory = $folder;" ^
  "  $shortcut.Description = 'Play Tidal - Cruise and Fishing offline';" ^
  "  $shortcut.Save();" ^
  "  if (![IO.File]::Exists($link)) { throw 'Windows could not save the shortcut. Open Tidal.html to play.' };" ^
  "  Write-Host 'Ready. Double-click Tidal on your desktop to play.';" ^
  "} catch { Write-Host $_.Exception.Message; exit 1 }"
if errorlevel 1 (
  echo You can also play by opening the extracted Tidal.html directly.
  pause
  exit /b 1
)
pause
exit /b 0
