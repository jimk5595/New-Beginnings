Get-ChildItem -Path 'c:\dev\NewBeginnings\backend\models' -Directory -Force | ForEach-Object { Write-Output $_.Name }
